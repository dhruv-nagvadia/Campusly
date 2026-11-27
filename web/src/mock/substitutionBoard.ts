import type {
  AwayTeacherDto,
  BoardBannerDto,
  BoardDto,
  FallbackOptionDto,
  FallbackOptionsDto,
  MayMarkDto,
  MergeChoiceDto,
  MyProxiesDto,
  MyProxyDto,
  PeriodDto,
  RegisterHolderDto,
  SubCan,
  SubHomeDto,
} from '@/api/dto/substitutions';
import { addDaysIso } from '@/domain/academic';
import { dateText } from '@/domain/leave';
import type { ClassKey } from '@/domain/school';
import {
  BOARD_DAYS_AHEAD,
  DAY_SLOT,
  FALLBACK_HINTS,
  FALLBACK_LABELS,
  FALLBACK_TYPES,
  slotLabelText,
  type FallbackType,
} from '@/domain/substitution';
import { rangeText } from '@/domain/timetable';
import { id as _id } from '@/lib/ids';
import type { PersonRecord, StaffRecord, SubstitutionRecord } from './db';
import { HttpError } from './http';
import { logEvent } from './services';
import { rosterOf, teachersOf as classTeachersOf } from './attendanceService';
import { staffName } from './leaveService';
import { istMinutes, tell, expectedOn } from './staffAttendanceService';
import {
  assertNotLocked,
  isDayLocked,
  awayOnDate,
  candidateCtx,
  candidatesFor,
  canManageClass,
  clashOf,
  designationName,
  divisionLabelOf,
  isChartManager,
  isExempt,
  isLongLeave,
  liveRowFor,
  needFor,
  needText,
  personNameOf,
  proxyCounts,
  proxyRulesOf,
  refreshRows,
  rowKey,
  rowsOn,
  weekMatches,
  type AwayInfo,
  type Need,
  type SubAccess,
  type SubX,
} from './substitutionCore';
import { divisionsOf, yearAt } from './timetableService';

/**
 * Flow 13e: the board of a day, the pieces it is built from (periods, away teachers), fallback cover, My proxies, the Home tiles and the
 * touch points with student attendance. Contract: src/api/dto/substitutions.ts.
 */

export function canOf(a: SubAccess, mine: boolean): SubCan {
  const manage = a.kind === 'school' && (a.manageAll || !!a.scope);
  return {
    manage,
    rules: a.principal,
    onDuty: manage,
    log: manage || a.hr || a.trustee,
    sendAllowance: a.kind === 'school' && (a.manageAll || a.hr),
    mine,
    readOnlyReason: a.trustee ? 'Trustees can read the chart but not change it.' : null,
  };
}

/* ---------- periods ---------- */

interface PeriodSrc {
  key: string;
  divisionId: string;
  divisionLabel: string;
  classKey: ClassKey | null;
  slot: string;
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  subjectId: string | null;
  block: boolean;
  wholeDay: boolean;
  date: string;
}

const hm = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

const srcOfNeed = (n: Need): PeriodSrc => ({ key: n.key, divisionId: n.division.division.id, divisionLabel: n.division.label, classKey: n.division.cls.key, slot: n.slot, start: n.start, end: n.end, startMin: n.startMin, endMin: n.endMin, subjectId: n.subjectId, block: !!n.blockId, wholeDay: n.wholeDay, date: n.date });

function srcOfRow(x: SubX, r: SubstitutionRecord): PeriodSrc {
  const d = x.db.divisions.find((v) => v.id === r.divisionId);
  const cls = d ? x.db.classes.find((k) => k.id === d.classId) : undefined;
  return { key: rowKey(r), divisionId: r.divisionId, divisionLabel: divisionLabelOf(x.db, r.divisionId), classKey: cls?.key ?? null, slot: r.slot, start: r.start, end: r.end, startMin: hm(r.start), endMin: hm(r.end), subjectId: r.subjectId, block: !!r.blockId, wholeDay: r.slot === DAY_SLOT, date: r.date };
}

function coverTextOf(x: SubX, r: SubstitutionRecord): string | null {
  const who = personNameOf(x.db, r.substituteId);
  switch (r.cover) {
    case 'Teacher':
      return who;
    case 'Merge':
      return `Merged with ${r.receivingDivisionId ? divisionLabelOf(x.db, r.receivingDivisionId) : 'another division'}`;
    default:
      return who ? `${r.cover} with ${who}` : r.cover;
  }
}

export function periodDto(x: SubX, src: PeriodSrc, row: SubstitutionRecord | undefined, a: SubAccess): PeriodDto {
  const rules = proxyRulesOf(x.db, x.school);
  const state: PeriodDto['state'] = !row ? 'Open' : row.status === 'Needs attention' ? 'Needs attention' : 'Assigned';
  const nowMin = istMinutes(x.now);
  const openSoon = state === 'Open' && src.date === x.today && !src.wholeDay && nowMin >= src.startMin - rules.alertMinutes && nowMin < src.endMin;
  return {
    key: src.key,
    divisionId: src.divisionId,
    divisionLabel: src.divisionLabel,
    slot: src.slot,
    slotText: slotLabelText(src.slot),
    start: src.start,
    end: src.end,
    timeText: rangeText(src.start, src.end),
    subject: src.subjectId ? (x.db.subjects.find((s) => s.id === src.subjectId)?.name ?? null) : null,
    block: src.block,
    state,
    attention: row?.attention ?? null,
    cover: row?.cover ?? null,
    substituteId: row?.substituteId ?? null,
    substituteName: personNameOf(x.db, row?.substituteId),
    receivingLabel: row?.receivingDivisionId ? divisionLabelOf(x.db, row.receivingDivisionId) : null,
    coverText: row ? coverTextOf(x, row) : null,
    substitutionId: row?.id ?? null,
    notified: !!row?.notifiedAt,
    byName: row?.by ?? null,
    late: row?.late ?? false,
    overrideReason: row?.overrideReason ?? null,
    openSoon,
    wholeDay: src.wholeDay,
    canAct: canManageClass(a, src.classKey),
  };
}

const sourceTextOf = (info: AwayInfo): string => {
  const half = info.half === 'first' ? ' · first half' : info.half === 'second' ? ' · second half' : '';
  switch (info.source) {
    case 'Approved leave':
      return `Approved leave${info.code ? ` · ${info.code}` : ''}${half}`;
    case 'Pending leave':
      return `Pending leave${info.code ? ` · ${info.code}` : ''}${half}`;
    case 'On duty':
      return `On duty${info.kind ? ` · ${info.kind}` : ''}${info.slots !== 'day' ? ` · ${info.slots.join(', ')}` : ''}${half}`;
    default:
      return info.source;
  }
};
export { sourceTextOf };

/* ---------- the board (screen 19) ---------- */

export const clampDate = (x: SubX, date: string | undefined): string => {
  const last = addDaysIso(x.today, BOARD_DAYS_AHEAD);
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : x.today;
  return d < x.today ? x.today : d > last ? last : d;
};

export function boardDto(x: SubX, a: SubAccess, date: string, scopeText: string, mine: boolean): BoardDto {
  const rules = proxyRulesOf(x.db, x.school);
  const derived = refreshRows(x, date);
  const rows = rowsOn(x.db, x.school.id, date);
  const rowByKey = new Map(rows.map((r) => [rowKey(r), r]));
  const seen = new Set<string>();
  const byAbsent = new Map<string, { info: AwayInfo | undefined; staff: StaffRecord; periods: PeriodDto[] }>();
  const hit = (staffId: string): { info: AwayInfo | undefined; staff: StaffRecord; periods: PeriodDto[] } | null => {
    let e = byAbsent.get(staffId);
    if (!e) {
      const st = x.db.staff.find((s) => s.id === staffId);
      if (!st) return null;
      e = { info: derived.away.get(staffId), staff: st, periods: [] };
      byAbsent.set(staffId, e);
    }
    return e;
  };
  const scoped = (key: ClassKey | null): boolean => (a.scope ? canManageClass(a, key) : true);
  for (const n of derived.needs) {
    seen.add(n.key);
    if (!scoped(n.division.cls.key)) continue;
    hit(n.absent.id)?.periods.push(periodDto(x, srcOfNeed(n), rowByKey.get(n.key), a));
  }
  for (const r of rows) {
    if (seen.has(rowKey(r))) continue;
    const src = srcOfRow(x, r);
    if (!scoped(src.classKey)) continue;
    hit(r.absentStaffId)?.periods.push(periodDto(x, src, r, a));
  }
  const teachers: AwayTeacherDto[] = [...byAbsent.values()]
    .filter((e) => e.periods.length > 0)
    .map((e) => {
      const periods = e.periods.sort((p, q) => p.start.localeCompare(q.start) || p.divisionLabel.localeCompare(q.divisionLabel));
      const info = e.info ?? [...derived.away.values()].find((v) => v.staff.id === e.staff.id);
      const arrived = periods.find((p) => p.attention === 'Teacher has arrived' || p.attention === 'Leave cancelled');
      const long = info ? isLongLeave(x, date, info.until) : false;
      return {
        staffId: e.staff.id,
        name: staffName(x.db, e.staff),
        code: e.staff.id,
        designation: designationName(x.db, e.staff),
        source: info?.source ?? 'Approved leave',
        sourceText: info ? sourceTextOf(info) : (arrived?.attention ?? 'Not away now'),
        leaveUntil: info?.until ?? null,
        leaveUntilText: info?.until ? `On leave until ${dateText(info.until)}` : null,
        longLeave: long,
        periods,
        note: arrived ? `${arrived.attention}: the proxies can be released.` : null,
        canRelease: !!arrived && periods.some((p) => p.canAct),
      };
    })
    .sort((p, q) => p.name.localeCompare(q.name));

  const all = teachers.flatMap((t) => t.periods);
  const covered = all.filter((p) => p.state === 'Assigned').length;
  const soon = all.filter((p) => p.openSoon);
  const banners: BoardBannerDto[] = [];
  if (soon.length > 0) {
    const first = [...soon].sort((p, q) => p.start.localeCompare(q.start))[0];
    banners.push({ kind: 'openSoon', text: `${soon.length} ${soon.length === 1 ? 'period starts' : 'periods start'} within ${rules.alertMinutes} minutes with no one to take ${soon.length === 1 ? 'it' : 'them'}${first ? `: first is ${first.divisionLabel} ${first.slotText} at ${first.start}` : ''}.` });
  }
  for (const t of teachers) {
    if (t.note) banners.push({ kind: t.periods.some((p) => p.attention === 'Leave cancelled') ? 'cancelled' : 'arrived', text: `${t.name}: ${t.note}` });
  }
  const noPeriods = (a.scope ? [] : derived.noPeriods).map((i) => ({ staffId: i.staff.id, name: staffName(x.db, i.staff), sourceText: sourceTextOf(i) }));
  const firstDate = x.today;
  return {
    date,
    dateText: dateText(date),
    firstDate,
    lastDate: addDaysIso(firstDate, BOARD_DAYS_AHEAD),
    dayNote: derived.dayNote,
    locked: isDayLocked(x, date),
    tiles: { away: teachers.length, toCover: all.length, covered, open: all.length - covered, limitText: `${rules.maxPerDay} per day, ${rules.maxPerWeek} per week` },
    teachers,
    banners,
    autoCount: all.filter((p) => p.state === 'Open' && !p.wholeDay && p.canAct).length,
    noPeriods,
    warnings: derived.warnings,
    scopeText,
    can: canOf(a, mine),
  };
}

/* ---------- fallback cover (R56, screen 21) ---------- */

const studentsOf = (x: SubX, divisionId: string, date: string): number => {
  const d = x.db.divisions.find((v) => v.id === divisionId);
  return d ? rosterOf(x.db, d, date).length : 0;
};

function mergeChoices(x: SubX, need: Need, away: Map<string, AwayInfo>): MergeChoiceDto[] {
  const year = yearAt(x.db, x.school.id, need.date);
  const c = candidateCtx(x, need.date, away);
  if (!year) return [];
  const mine = studentsOf(x, need.division.division.id, need.date);
  const out: MergeChoiceDto[] = [];
  for (const info of divisionsOf(x.db, year.id)) {
    if (info.division.id === need.division.division.id || info.cls.id !== need.division.cls.id) continue;
    let teacher: StaffRecord | undefined;
    if (need.wholeDay || info.pre) {
      const t = classTeachersOf(x.db, info.division, need.date).cls;
      if (t && !away.has(t.id)) teacher = t;
    } else if (c) {
      const cell = c.book.ofDivision(info.division.id).find((k) => k.slot === need.slot && k.day === c.day && weekMatches(k.week, c.week) && k.staffId && !away.has(k.staffId));
      teacher = cell?.staffId ? x.db.staff.find((s) => s.id === cell.staffId) : undefined;
    }
    if (!teacher) continue;
    const there = studentsOf(x, info.division.id, need.date);
    out.push({ divisionId: info.division.id, label: info.label, teacherName: staffName(x.db, teacher), students: there, combined: mine + there });
  }
  return out;
}

function supervisorsFor(x: SubX, need: Need, away: Map<string, AwayInfo>, type: FallbackType): { id: string; name: string; designation: string }[] {
  const c = candidateCtx(x, need.date, away);
  if (!c) return [];
  const free = candidatesFor(c, need, false).all;
  const ids = new Set(free.map((k) => k.staffId));
  let list = free.map((k) => ({ id: k.staffId, name: k.name, designation: k.designation }));
  if (type === 'Library') {
    const lib = x.db.staff
      .filter((s) => s.schoolId === x.school.id && s.status === 'active' && designationName(x.db, s) === 'Librarian' && expectedOn(s, need.date) && !away.has(s.id) && !ids.has(s.id) && !clashOf(c, s, need))
      .map((s) => ({ id: s.id, name: staffName(x.db, s), designation: 'Librarian' }));
    list = [...lib, ...list];
  }
  if (type === 'PE or games') {
    const peIds = new Set(x.db.subjects.filter((s) => s.schoolId === x.school.id && s.code === 'PE').map((s) => s.id));
    const isPe = (id: string): boolean => {
      const st = x.db.staff.find((s) => s.id === id);
      return !!st?.subjectIds?.some((sid) => peIds.has(sid));
    };
    list = [...list.filter((k) => isPe(k.id)), ...list.filter((k) => !isPe(k.id))];
  }
  return list.slice(0, 8);
}

export function fallbackOptionsDto(x: SubX, a: SubAccess, key: string, date: string): FallbackOptionsDto {
  const { need, derived } = needFor(x, key, date);
  const rules = proxyRulesOf(x.db, x.school);
  const row = liveRowFor(x.db, x.school.id, key);
  const merges = mergeChoices(x, need, derived.away);
  const options: FallbackOptionDto[] = FALLBACK_TYPES.map((type) => {
    if (type === 'Merge') {
      const over = merges.filter((m) => m.combined > rules.mergeLimit).length;
      return {
        type,
        label: FALLBACK_LABELS[type],
        hint: FALLBACK_HINTS[type],
        available: merges.length > 0,
        warning: merges.length === 0 ? 'No other division of this class has a teacher at this time.' : over > 0 ? `${over === merges.length ? 'Every' : 'Some'} choice goes above the limit of ${rules.mergeLimit} students. You can still confirm it.` : null,
        merges,
        supervisors: [],
      };
    }
    const supervisors = supervisorsFor(x, need, derived.away, type);
    return { type, label: FALLBACK_LABELS[type], hint: FALLBACK_HINTS[type], available: true, warning: supervisors.length === 0 ? 'No one is free to supervise. You can still choose this and name someone later.' : null, merges: [], supervisors };
  });
  return { period: periodDto(x, srcOfNeed(need), row, a), options, mergeLimit: rules.mergeLimit };
}

export interface FallbackRec {
  key: string;
  type: FallbackType;
  receivingDivisionId?: string;
  supervisorId?: string;
  confirm?: boolean;
  by: PersonRecord;
}

export function applyFallback(x: SubX, i: FallbackRec): SubstitutionRecord {
  const date = i.key.split('|')[0] ?? '';
  assertNotLocked(x, date);
  const { need, derived } = needFor(x, i.key, date);
  const rules = proxyRulesOf(x.db, x.school);
  let receiving: string | undefined;
  if (i.type === 'Merge') {
    const choice = mergeChoices(x, need, derived.away).find((m) => m.divisionId === i.receivingDivisionId);
    if (!choice) throw new HttpError(409, 'NO_FALLBACK', 'That division cannot take this class at this time.');
    if (choice.combined > rules.mergeLimit && !i.confirm) throw new HttpError(409, 'TOO_LARGE', `Together that is ${choice.combined} students, above the limit of ${rules.mergeLimit}. Confirm to go ahead.`);
    receiving = choice.divisionId;
  } else if (i.supervisorId) {
    if (!supervisorsFor(x, need, derived.away, i.type).some((s) => s.id === i.supervisorId)) throw new HttpError(409, 'CANDIDATE_BUSY', 'That person is not free at this time. Pick someone else.');
  }
  const existing = liveRowFor(x.db, x.school.id, i.key);
  const row: SubstitutionRecord = existing ?? {
    id: _id('sub'),
    schoolId: x.school.id,
    date,
    divisionId: need.division.division.id,
    slot: need.slot,
    start: need.start,
    end: need.end,
    subjectId: need.subjectId,
    ...(need.blockId ? { blockId: need.blockId } : {}),
    absentStaffId: need.absent.id,
    source: need.info.source,
    cover: i.type,
    substituteId: null,
    status: 'Assigned',
    late: false,
    notifiedAt: null,
    revisedAt: null,
    ratePaise: 0,
    by: i.by.name,
    at: x.now,
  };
  if (!existing) x.db.substitutions.push(row);
  const prev = existing?.substituteId ?? null;
  row.cover = i.type;
  row.substituteId = i.supervisorId ?? null;
  if (receiving) row.receivingDivisionId = receiving;
  else delete row.receivingDivisionId;
  row.ratePaise = 0;
  delete row.cannotTake;
  delete row.attention;
  delete row.overrideReason;
  row.status = 'Assigned';
  row.by = i.by.name;
  row.late = date === x.today && istMinutes(x.now) >= need.startMin;
  row.notifiedAt = x.now;
  if (existing) row.revisedAt = x.now;
  const sup = i.supervisorId ? x.db.staff.find((s) => s.id === i.supervisorId) : undefined;
  if (sup) tell(x.db, sup.personId, `${i.type}: ${needText(need)}, please look after the class.`);
  if (prev && prev !== i.supervisorId) {
    const p = x.db.staff.find((s) => s.id === prev);
    if (p) tell(x.db, p.personId, `Proxy removed: ${needText(need)}.`);
  }
  logEvent('proxy_fallback', `${needText(need)}: ${i.type}`, i.by.id);
  return row;
}

/* ---------- touch points with student attendance (R58) ---------- */

export interface HolderOut {
  holderId: string | null;
  holderName: string | null;
  kind: RegisterHolderDto['holderKind'];
  classTeacherAway: boolean;
}

/** Who holds the register of a division on a date: the class teacher, or the substitute of its first period when the class teacher is away. */
export function registerHolder(x: SubX, divisionId: string, date: string, away?: Map<string, AwayInfo>): HolderOut {
  const d = x.db.divisions.find((v) => v.id === divisionId);
  if (!d) return { holderId: null, holderName: null, kind: 'office', classTeacherAway: false };
  const a = away ?? awayOnDate(x, date);
  const cls = classTeachersOf(x.db, d, date).cls;
  if (cls && !a.has(cls.id)) return { holderId: cls.id, holderName: staffName(x.db, cls), kind: 'class_teacher', classTeacherAway: false };
  const sub = x.db.substitutions
    .filter((r) => r.schoolId === x.school.id && r.date === date && r.divisionId === divisionId && r.status !== 'Removed' && r.cover === 'Teacher' && r.substituteId)
    .sort((p, q) => p.start.localeCompare(q.start))[0];
  if (sub?.substituteId) return { holderId: sub.substituteId, holderName: personNameOf(x.db, sub.substituteId), kind: 'substitute', classTeacherAway: !!cls };
  return { holderId: null, holderName: null, kind: 'office', classTeacherAway: !!cls };
}

export function registerHolders(x: SubX, date: string): RegisterHolderDto[] {
  const year = yearAt(x.db, x.school.id, date);
  if (!year) return [];
  const away = awayOnDate(x, date);
  return divisionsOf(x.db, year.id).map((info) => {
    const h = registerHolder(x, info.division.id, date, away);
    return { divisionId: info.division.id, divisionLabel: info.label, holderId: h.holderId, holderName: h.holderName, holderKind: h.kind, classTeacherAway: h.classTeacherAway };
  });
}

/** May this person take the register of a division for a period? The class teacher when present, the holder when not, or a substitute of that period. */
export function mayMark(x: SubX, staff: StaffRecord | undefined, divisionId: string, date: string, slot?: string): MayMarkDto {
  const h = registerHolder(x, divisionId, date);
  if (!staff) return { may: false, reason: 'You have no staff record in this school.', holderName: h.holderName };
  if (h.holderId === staff.id) return { may: true, reason: h.kind === 'substitute' ? 'You hold this class today because the class teacher is away.' : 'You are the class teacher.', holderName: h.holderName };
  const sub = x.db.substitutions.find((r) => r.schoolId === x.school.id && r.date === date && r.divisionId === divisionId && r.status !== 'Removed' && r.substituteId === staff.id && r.cover === 'Teacher' && (!slot || r.slot === slot));
  if (sub) return { may: true, reason: `You cover ${slotLabelText(sub.slot)} for this class.`, holderName: h.holderName };
  return { may: false, reason: h.holderName ? `${h.holderName} holds this register.` : 'Nobody holds this register. Ask the office.', holderName: h.holderName };
}

/* ---------- My proxies (screen 6) ---------- */

/** What a covering teacher may know about the absence: the kind only, never the leave type or the reason. */
function broadAwayText(info: AwayInfo | undefined): string {
  if (!info) return 'Not away now';
  return info.source === 'Approved leave' || info.source === 'Pending leave' ? 'On leave' : info.source === 'On duty' ? 'On duty' : 'Not in school';
}

export function myProxiesDto(x: SubX, a: SubAccess, staff: StaffRecord | undefined, date: string): MyProxiesDto {
  const rules = proxyRulesOf(x.db, x.school);
  const last = addDaysIso(x.today, BOARD_DAYS_AHEAD);
  const empty: MyProxiesDto = { date, dateText: dateText(date), firstDate: x.today, lastDate: last, today: [], upcoming: [], weekCount: 0, weekLimit: rules.maxPerWeek, weekText: `0 of ${rules.maxPerWeek}`, monthCount: 0, exempt: false, can: canOf(a, !!staff) };
  if (!staff) return empty;
  for (let d = x.today; d <= last; d = addDaysIso(d, 1)) if (x.db.substitutions.some((r) => r.schoolId === x.school.id && r.date === d && r.substituteId === staff.id && r.status !== 'Removed')) refreshRows(x, d);
  const rows = x.db.substitutions.filter((r) => r.schoolId === x.school.id && r.substituteId === staff.id && r.status !== 'Removed' && r.date >= x.today && r.date <= last).sort((p, q) => p.date.localeCompare(q.date) || p.start.localeCompare(q.start));
  const toDto = (r: SubstitutionRecord): MyProxyDto => ({
    substitutionId: r.id,
    date: r.date,
    dateText: dateText(r.date),
    period: periodDto(x, srcOfRow(x, r), r, a),
    absentName: personNameOf(x.db, r.absentStaffId) ?? r.absentStaffId,
    absentText: broadAwayText(awayOnDate(x, r.date).get(r.absentStaffId)),
    state: r.status === 'Needs attention' ? 'Needs attention' : 'Assigned',
    canFlag: r.cover === 'Teacher' && !r.cannotTake && r.date >= x.today,
    cannotTake: r.cannotTake ? (r.cannotTake.reason === 'Other' && r.cannotTake.text ? r.cannotTake.text : r.cannotTake.reason) : null,
    marksRegister: mayMark(x, staff, r.divisionId, r.date, r.slot).may && registerHolder(x, r.divisionId, r.date).holderId === staff.id,
  });
  const counts = proxyCounts(x.db, x.school.id, staff.id, date);
  return {
    ...empty,
    today: rows.filter((r) => r.date === date).map(toDto),
    upcoming: rows.filter((r) => r.date > date).map(toDto),
    weekCount: counts.week,
    weekText: `${counts.week} of ${rules.maxPerWeek}`,
    monthCount: counts.month,
    exempt: isExempt(x.db, x.school, staff, date),
  };
}

/* ---------- Home tiles ---------- */

export function homeDto(x: SubX, a: SubAccess, staff: StaffRecord | undefined): SubHomeDto {
  let chart: SubHomeDto['chart'] = null;
  if (isChartManager(a) || a.trustee) {
    const b = boardDto(x, a, x.today, '', false);
    chart = { away: b.tiles.away, open: b.tiles.open, openSoon: b.teachers.flatMap((t) => t.periods).filter((p) => p.openSoon).length };
  }
  let mine: SubHomeDto['mine'] = null;
  if (staff && staff.status !== 'left' && a.kind === 'school') {
    const rows = x.db.substitutions.filter((r) => r.schoolId === x.school.id && r.substituteId === staff.id && r.status !== 'Removed' && r.date === x.today).sort((p, q) => p.start.localeCompare(q.start));
    const nowMin = istMinutes(x.now);
    const next = rows.find((r) => hm(r.end) > nowMin) ?? null;
    mine = { today: rows.length, next: next ? { timeText: rangeText(next.start, next.end), divisionLabel: divisionLabelOf(x.db, next.divisionId), absentName: personNameOf(x.db, next.absentStaffId) ?? '' } : null };
  }
  return { chart, mine, can: canOf(a, !!staff) };
}


/** The period card of one key as it is now (for an answer after assign, fallback or release). */
export function periodForKey(x: SubX, a: SubAccess, key: string, date: string): PeriodDto | null {
  const derived = refreshRows(x, date);
  const need = derived.needs.find((n) => n.key === key);
  const row = liveRowFor(x.db, x.school.id, key);
  if (need) return periodDto(x, srcOfNeed(need), row, a);
  return row ? periodDto(x, srcOfRow(x, row), row, a) : null;
}
