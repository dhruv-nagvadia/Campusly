import type {
  AllowanceDto,
  AllowanceRowDto,
  CountRowDto,
  CountsDto,
  ExemptionDto,
  LogDto,
  LogExportDto,
  LogRowDto,
  OnDutyDto,
  OnDutyListDto,
  ProxyRulesDto,
  RulesDto,
  SheetDto,
  SheetRowDto,
} from '@/api/dto/substitutions';
import { addDaysIso, eachDate } from '@/domain/academic';
import { dateText } from '@/domain/leave';
import { csvCell, monthLabel, monthLast, monthOf } from '@/domain/staffAttendance';
import { slotLabelText, STARTER_NOTE, weekRange, type OnDutyKind } from '@/domain/substitution';
import { rangeText } from '@/domain/timetable';
import { id } from '@/lib/ids';
import { istTime } from './attendanceService';
import type { OnDutyEntryRecord, PersonRecord, ProxyAllowanceRecord, ProxyExemptionRecord, StaffRecord, SubstitutionRecord } from './db';
import { raiseRequest, registerAction } from './approvalService';
import { HttpError } from './http';
import { logEvent } from './services';
import { staffName } from './leaveService';
import { hrPeople, tell } from './staffAttendanceService';
import { boardDto, canOf } from './substitutionBoard';
import {
  designationName,
  divisionLabelOf,
  isExempt,
  personNameOf,
  proxyCounts,
  proxyRulesOf,
  proxyRulesRec,
  reqNo,
  type SubAccess,
  type SubX,
} from './substitutionCore';
import { layoutFor, teachersOf, yearAt, isTeaching } from './timetableService';
import { isTeachingSlot } from '@/domain/timetable';

/**
 * Flow 13e: on duty entries, rules and exemptions, the sheet, the log and counts, and the allowance with its approval.
 * Contract: src/api/dto/substitutions.ts. Brief: sections 3o, 3p, R49, R52, R60.
 */

const teacherPick = (x: SubX): { id: string; name: string; code: string }[] =>
  teachersOf(x.db, x.school.id)
    .map((s) => ({ id: s.id, name: staffName(x.db, s), code: s.id }))
    .sort((a, b) => a.name.localeCompare(b.name));

/* ---------- on duty (screen 22) ---------- */

const periodsText = (p: 'day' | string[]): string => (p === 'day' ? 'Whole day' : p.join(', '));

export function onDutyDto(x: SubX, e: OnDutyEntryRecord): OnDutyDto {
  const st = x.db.staff.find((s) => s.id === e.staffId);
  return {
    id: e.id,
    staffId: e.staffId,
    staffName: st ? staffName(x.db, st) : e.staffId,
    code: e.staffId,
    from: e.from,
    to: e.to,
    rangeText: e.from === e.to ? dateText(e.from) : `${dateText(e.from)} to ${dateText(e.to)}`,
    periods: e.periods,
    periodsText: periodsText(e.periods),
    kind: e.kind,
    reason: e.reason,
    byName: e.by,
    // an entry made by a published exam duty (Flow 15a-3) is changed in Exams, never removed here
    canRemove: e.to >= x.today && !e.examDutyKey,
    ...(e.examDutyKey ? { fromExam: { examId: e.examId ?? '', examName: x.db.exams.find((v) => v.id === e.examId)?.name ?? 'an exam' } } : {}),
  };
}

export function slotsOfSchool(x: SubX): string[] {
  const year = yearAt(x.db, x.school.id, x.today);
  if (!year) return [];
  const labels = new Set<string>();
  for (const g of ['primary', 'upper'] as const) for (const d of layoutFor(x.db, year, g, x.today).days) for (const s of d.slots) if (isTeachingSlot(s.type)) labels.add(s.label);
  return [...labels].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function onDutyList(x: SubX, a: SubAccess): OnDutyListDto {
  const items = x.db.onDutyEntries
    .filter((e) => e.schoolId === x.school.id && !e.removedAt && e.to >= addDaysIso(x.today, -30))
    .sort((p, q) => q.from.localeCompare(p.from) || p.staffId.localeCompare(q.staffId))
    .map((e) => onDutyDto(x, e));
  return { items, can: canOf(a, false), teachers: teacherPick(x), slots: slotsOfSchool(x) };
}

export interface OnDutyRec {
  staffId: string;
  from: string;
  to: string;
  periods: 'day' | string[];
  kind: OnDutyKind;
  reason: string;
  by: PersonRecord;
}

export function addOnDuty(x: SubX, i: OnDutyRec): OnDutyEntryRecord {
  const { db } = x;
  const st = db.staff.find((s) => s.id === i.staffId && s.schoolId === x.school.id);
  if (!st || !isTeaching(db, st)) throw new HttpError(400, 'VALIDATION_ERROR', 'Pick a teaching staff member.', { fields: { staffId: 'Pick a teacher' } });
  if (i.from < x.today) throw new HttpError(400, 'PAST_DATE', 'Start from today or a later day.', { fields: { from: 'Start from today or a later day' } });
  if (eachDate(i.from, i.to).length > 60) throw new HttpError(400, 'VALIDATION_ERROR', 'An entry can cover up to 60 days.', { fields: { to: 'An entry can cover up to 60 days' } });
  const year = yearAt(db, x.school.id, i.from);
  if (!year || year.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', 'That academic year is closed.');
  for (const d of eachDate(i.from, i.to)) {
    const leave = db.leaveApplications.find((a) => a.staffId === st.id && a.status === 'Approved' && a.from <= d && (a.endedOn ?? a.to) >= d && a.parts.some((p) => p.from <= d && p.to >= d && p.half === 'none'));
    if (leave) throw new HttpError(409, 'ALREADY_ON_LEAVE', `${staffName(db, st)} is already on approved leave on ${dateText(d)}.`);
  }
  const clash = db.onDutyEntries.find((e) => e.schoolId === x.school.id && e.staffId === st.id && !e.removedAt && e.from <= i.to && i.from <= e.to && (e.periods === 'day' || i.periods === 'day' || e.periods.some((p) => (i.periods as string[]).includes(p))));
  if (clash) throw new HttpError(409, 'OVERLAP', `${staffName(db, st)} already has an On duty entry for these days.`);
  const rec: OnDutyEntryRecord = { id: id('dty'), schoolId: x.school.id, staffId: st.id, from: i.from, to: i.to, periods: i.periods, kind: i.kind, reason: i.reason, by: i.by.name, at: x.now };
  db.onDutyEntries.push(rec);
  logEvent('proxy_on_duty_added', `${st.id} ${i.from} to ${i.to} ${i.kind}`, i.by.id);
  return rec;
}

export function removeOnDuty(x: SubX, e: OnDutyEntryRecord, by: PersonRecord): void {
  e.removedAt = x.now;
  logEvent('proxy_on_duty_removed', `${e.staffId} ${e.from} to ${e.to}`, by.id);
}

/* ---------- rules and exemptions (screen 23) ---------- */

export function exemptionDto(x: SubX, e: ProxyExemptionRecord): ExemptionDto {
  const st = x.db.staff.find((s) => s.id === e.staffId);
  return {
    id: e.id,
    staffId: e.staffId,
    staffName: st ? staffName(x.db, st) : e.staffId,
    code: e.staffId,
    designation: st ? designationName(x.db, st) : '',
    reason: e.reason,
    from: e.from,
    to: e.to ?? null,
    rangeText: e.to ? `${dateText(e.from)} to ${dateText(e.to)}` : `From ${dateText(e.from)}`,
  };
}

export function rulesDto(x: SubX, a: SubAccess): RulesDto {
  const rec = proxyRulesRec(x.db, x.school);
  const r = rec.rules;
  const rules: ProxyRulesDto = { ...r, exemptDesignations: [...r.exemptDesignations] };
  return {
    rules,
    saved: rec.saved,
    starterNote: rec.saved ? null : STARTER_NOTE,
    exemptions: x.db.proxyExemptions
      .filter((e) => e.schoolId === x.school.id && (!e.to || e.to >= x.today))
      .sort((p, q) => p.from.localeCompare(q.from))
      .map((e) => exemptionDto(x, e)),
    designations: [...new Set(x.db.designations.map((d) => d.name))].sort((p, q) => p.localeCompare(q)),
    teachers: teachersOf(x.db, x.school.id).map((s) => ({ id: s.id, name: staffName(x.db, s), code: s.id, designation: designationName(x.db, s) })).sort((p, q) => p.name.localeCompare(q.name)),
    can: canOf(a, false),
    updatedByName: rec.saved ? rec.updatedBy : null,
  };
}

/* ---------- the sheet (screen 24) ---------- */

export function sheetDto(x: SubX, a: SubAccess, date: string, preparedBy: string): SheetDto {
  const b = boardDto(x, a, date, '', false);
  const rows: SheetRowDto[] = b.teachers
    .flatMap((t) => t.periods.map((p) => ({ start: p.start, row: { period: p.slotText, timeText: p.timeText, divisionLabel: p.divisionLabel, subject: p.subject, absentName: t.name, coverText: p.coverText ?? 'Open: no cover yet', substituteName: p.substituteName } })))
    .sort((p, q) => p.start.localeCompare(q.start) || p.row.divisionLabel.localeCompare(q.row.divisionLabel))
    .map((e) => e.row);
  return {
    schoolName: x.school.name,
    date,
    dateText: dateText(date),
    preparedBy,
    rows,
    open: b.tiles.open,
    away: [...b.teachers.map((t) => ({ name: t.name, sourceText: t.sourceText })), ...b.noPeriods.map((n) => ({ name: n.name, sourceText: n.sourceText }))],
    revisedAt: revisedTimeOf(x, date),
    can: b.can,
  };
}

/** The time of the latest change to the date's proxies after the sheet was shared, or null when nothing changed since (or it was never shared). */
function revisedTimeOf(x: SubX, date: string): string | null {
  const sharedAt = proxyRulesRec(x.db, x.school).sheetSharedAt?.[date];
  if (!sharedAt) return null;
  let last = 0;
  for (const row of x.db.substitutions) {
    if (row.schoolId !== x.school.id || row.date !== date) continue;
    for (const t of [row.revisedAt, row.removedAt ?? null, row.notifiedAt]) if (t && t > sharedAt && t > last) last = t;
  }
  return last > 0 ? istTime(last) : null;
}

/** Tells every substitute of the date about their periods; returns how many people were told. */
export function shareSheet(x: SubX, date: string, by: PersonRecord): number {
  const rows = x.db.substitutions.filter((r) => r.schoolId === x.school.id && r.date === date && r.status !== 'Removed' && r.substituteId);
  const people = new Map<string, SubstitutionRecord[]>();
  for (const r of rows) {
    const list = people.get(r.substituteId ?? '');
    if (list) list.push(r);
    else people.set(r.substituteId ?? '', [r]);
  }
  for (const [staffId, list] of people) {
    const st = x.db.staff.find((s) => s.id === staffId);
    if (!st) continue;
    const lines = list.sort((p, q) => p.start.localeCompare(q.start)).map((r) => `${divisionLabelOf(x.db, r.divisionId)} ${slotLabelText(r.slot)} ${rangeText(r.start, r.end)}`);
    tell(x.db, st.personId, `Proxy chart for ${dateText(date)}: ${lines.join('; ')}.`);
    for (const r of list) r.notifiedAt = x.now;
  }
  const rec = proxyRulesRec(x.db, x.school);
  rec.sheetSharedAt = { ...(rec.sheetSharedAt ?? {}), [date]: x.now };
  logEvent('proxy_sheet_shared', `${date}: ${people.size} people`, by.id);
  return people.size;
}

/* ---------- log and counts (screen 25) ---------- */

export function logRowDto(x: SubX, r: SubstitutionRecord): LogRowDto {
  return {
    id: r.id,
    date: r.date,
    dateText: dateText(r.date),
    divisionLabel: divisionLabelOf(x.db, r.divisionId),
    slotText: slotLabelText(r.slot),
    timeText: rangeText(r.start, r.end),
    absentName: personNameOf(x.db, r.absentStaffId) ?? r.absentStaffId,
    source: r.source,
    cover: r.cover,
    substituteName: personNameOf(x.db, r.substituteId),
    status: r.status,
    late: r.late,
    overrideReason: r.overrideReason ?? null,
    byName: r.by,
    removeReason: r.removeReason ?? null,
  };
}

export interface LogQuery {
  from: string;
  to: string;
  staffId?: string;
  page: number;
}

export function logRows(x: SubX, q: Omit<LogQuery, 'page'>): SubstitutionRecord[] {
  return x.db.substitutions
    .filter((r) => r.schoolId === x.school.id && r.date >= q.from && r.date <= q.to && (!q.staffId || r.absentStaffId === q.staffId || r.substituteId === q.staffId))
    .sort((p, s) => s.date.localeCompare(p.date) || s.start.localeCompare(p.start) || p.id.localeCompare(s.id));
}

export function logDto(x: SubX, a: SubAccess, q: LogQuery, pageSize: number): LogDto {
  const all = logRows(x, q);
  const year = yearAt(x.db, x.school.id, q.to);
  return {
    rows: all.slice((q.page - 1) * pageSize, q.page * pageSize).map((r) => logRowDto(x, r)),
    total: all.length,
    page: q.page,
    pageSize,
    from: q.from,
    to: q.to,
    readOnly: year?.status === 'closed',
    can: canOf(a, false),
  };
}

export function logCsv(x: SubX, q: Omit<LogQuery, 'page'>): LogExportDto {
  const rows = logRows(x, q).map((r) => logRowDto(x, r));
  const head = ['Date', 'Class', 'Period', 'Time', 'Absent teacher', 'Reason', 'Cover', 'Substitute', 'Status', 'Assigned late', 'Override reason', 'Assigned by', 'Removed because'];
  const lines = [head.join(',')];
  for (const r of rows) lines.push([r.date, r.divisionLabel, r.slotText, r.timeText, r.absentName, r.source, r.cover, r.substituteName ?? '', r.status, r.late ? 'Yes' : 'No', r.overrideReason ?? '', r.byName, r.removeReason ?? ''].map(csvCell).join(','));
  return { fileName: `proxy-log-${q.from}-to-${q.to}.csv`, csv: lines.join('\n'), rows: rows.length };
}

export function countsDto(x: SubX, a: SubAccess, weekDate: string): CountsDto {
  const rules = proxyRulesOf(x.db, x.school);
  const wk = weekRange(weekDate);
  const rows: CountRowDto[] = teachersOf(x.db, x.school.id).map((st: StaffRecord) => {
    const c = proxyCounts(x.db, x.school.id, st.id, weekDate);
    const today = proxyCounts(x.db, x.school.id, st.id, x.today).today;
    return {
      staffId: st.id,
      name: staffName(x.db, st),
      code: st.id,
      designation: designationName(x.db, st),
      today,
      week: c.week,
      weekLimit: rules.maxPerWeek,
      month: c.month,
      exempt: isExempt(x.db, x.school, st, weekDate),
      weekText: `${c.week} of ${rules.maxPerWeek}`,
      atLimit: c.week >= rules.maxPerWeek,
    };
  });
  rows.sort((p, q) => q.week - p.week || q.month - p.month || p.name.localeCompare(q.name));
  return { week: wk.from, weekText: `${dateText(wk.from)} to ${dateText(wk.to)}`, rows, rules: { maxPerDay: rules.maxPerDay, maxPerWeek: rules.maxPerWeek }, can: canOf(a, false) };
}

/* ---------- the allowance (R60) ---------- */

export function allowanceRecordOf(x: SubX, month: string): ProxyAllowanceRecord | undefined {
  return x.db.proxyAllowances.find((r) => r.schoolId === x.school.id && r.month === month);
}

export function allowanceRows(x: SubX, month: string): { rows: AllowanceRowDto[]; totalPaise: number } {
  const rules = proxyRulesOf(x.db, x.school);
  const by = new Map<string, SubstitutionRecord[]>();
  for (const r of x.db.substitutions) {
    if (r.schoolId !== x.school.id || r.status === 'Removed' || r.cover !== 'Teacher' || !r.substituteId || monthOf(r.date) !== month) continue;
    const list = by.get(r.substituteId);
    if (list) list.push(r);
    else by.set(r.substituteId, [r]);
  }
  const rows: AllowanceRowDto[] = [];
  for (const [staffId, list] of by) {
    const st = x.db.staff.find((s) => s.id === staffId);
    const sorted = list.sort((p, q) => p.date.localeCompare(q.date) || p.start.localeCompare(q.start));
    const paidRows = sorted.slice(Math.min(rules.freePerMonth, sorted.length));
    const amount = rules.allowanceMode === 'per_proxy' ? paidRows.reduce((n, r) => n + (r.ratePaise || rules.rate * 100), 0) : 0;
    rows.push({ staffId, name: st ? staffName(x.db, st) : staffId, code: staffId, periods: sorted.length, free: Math.min(rules.freePerMonth, sorted.length), paid: paidRows.length, amountPaise: amount });
  }
  rows.sort((p, q) => p.name.localeCompare(q.name));
  return { rows, totalPaise: rows.reduce((n, r) => n + r.amountPaise, 0) };
}

export function allowanceBlocked(x: SubX, month: string, totalPaise: number, rec: ProxyAllowanceRecord | undefined): string | null {
  const rules = proxyRulesOf(x.db, x.school);
  if (rec && (rec.status === 'Pending' || rec.status === 'Approved')) return rec.status === 'Pending' ? 'This month is already waiting for approval.' : 'This month is already approved.';
  if (rules.allowanceMode !== 'per_proxy') return 'The proxy allowance is off. The Principal can switch it on in the proxy rules.';
  if (x.today <= monthLast(month)) return 'The month is not over yet.';
  if (totalPaise <= 0) return 'No proxy period is above the free count, so there is nothing to pay.';
  return null;
}

export function allowanceDto(x: SubX, a: SubAccess, month: string): AllowanceDto {
  const rules = proxyRulesOf(x.db, x.school);
  const { rows, totalPaise } = allowanceRows(x, month);
  const rec = allowanceRecordOf(x, month);
  const req = rec?.requestId ? x.db.approvalRequests.find((r) => r.id === rec.requestId) : undefined;
  return {
    month,
    monthText: monthLabel(month),
    mode: rules.allowanceMode,
    rate: rules.rate,
    free: rules.freePerMonth,
    rows,
    totalPaise,
    status: rec?.status ?? 'Not sent',
    requestNo: req ? reqNo(req.seq) : null,
    blocked: allowanceBlocked(x, month, totalPaise, rec),
    can: canOf(a, false),
  };
}

export function sendAllowance(x: SubX, month: string, maker: PersonRecord): { record: ProxyAllowanceRecord; requestNo: string } {
  const { rows, totalPaise } = allowanceRows(x, month);
  const rec0 = allowanceRecordOf(x, month);
  const blocked = allowanceBlocked(x, month, totalPaise, rec0);
  if (blocked) throw new HttpError(409, x.today <= monthLast(month) ? 'MONTH_OPEN' : 'NOT_SENDABLE', blocked);
  const rec: ProxyAllowanceRecord = rec0 ?? { id: id('pal'), schoolId: x.school.id, month, status: 'Draft', rows: [], totalPaise: 0, sentBy: maker.name, sentAt: x.now };
  rec.rows = rows.map((r) => ({ staffId: r.staffId, periods: r.periods, free: r.free, paidPeriods: r.paid, amountPaise: r.amountPaise }));
  rec.totalPaise = totalPaise;
  rec.sentBy = maker.name;
  rec.sentAt = x.now;
  if (!rec0) x.db.proxyAllowances.push(rec);
  const req = raiseRequest(
    x.db,
    {
      orgId: x.school.orgId,
      action: 'proxy_allowance',
      schoolId: x.school.id,
      recordKind: 'proxy_allowance',
      recordId: rec.id,
      amount: 0,
      title: `Proxy allowance, ${monthLabel(month)}`,
      detail: `${rows.length} ${rows.length === 1 ? 'teacher' : 'teachers'}, ${rows.reduce((n, r) => n + r.paid, 0)} paid periods`,
      maker,
      payload: { month, totalPaise },
    },
    x.now,
    x.today,
  );
  rec.status = 'Pending';
  rec.requestId = req.id;
  logEvent('proxy_allowance_sent', `${month} ${reqNo(req.seq)}`, maker.id);
  return { record: rec, requestNo: reqNo(req.seq) };
}

registerAction('proxy_allowance', {
  apply(db, req, now, actor) {
    const rec = db.proxyAllowances.find((r) => r.id === req.recordId);
    if (!rec) throw new HttpError(409, 'NOT_FOUND', 'This allowance no longer exists.');
    rec.status = 'Approved';
    logEvent('proxy_allowance_approved', `${rec.month} ${reqNo(req.seq)}`, actor.id);
    const school = db.schools.find((s) => s.id === rec.schoolId);
    const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
    if (school) for (const hr of hrPeople(db, school.id, today)) tell(db, hr, `Proxy allowance for ${monthLabel(rec.month)} is approved (${reqNo(req.seq)}).`);
  },
  closed(db, req, kind) {
    const rec = db.proxyAllowances.find((r) => r.id === req.recordId);
    if (!rec) return;
    if (kind === 'Rejected') rec.status = 'Rejected';
    else db.proxyAllowances.splice(db.proxyAllowances.indexOf(rec), 1);
  },
});

