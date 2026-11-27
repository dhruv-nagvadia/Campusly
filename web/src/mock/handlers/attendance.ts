import type {
  CorrectionResultDto,
  DailyDto,
  DailyRowDto,
  FreezeDto,
  HistoryDto,
  MonthlyDto,
  MonthlyRowDto,
  RegisterDto,
  RulesDto,
  SaveRegisterResult,
  StudentAttendanceDto,
  StudentCalendarDayDto,
  StudentMonthDto,
  TodayCardDto,
  TodayDto,
} from '@/api/dto/attendance';
import {
  ALERT_BEFORE_CUTOFF_TEXT,
  alertBeforeCutoff,
  ATTENDANCE_GROUP_LABELS,
  attendanceGroupOf,
  CORRECTION_NO_LINES,
  daysCanMiss,
  dateLabel,
  dayMonthLabel,
  exactPercent,
  lostDays,
  monthLabel,
  NO_ACCESS_TEXT,
  NO_MARK_TEXT,
  percentText,
  presentEquivalent,
  rulesProblems,
  SAME_STATUS_TEXT,
  savedMessage,
  stateOf,
  withDefaultRules,
  missText,
  type CorrectionKind,
  type DayStatus,
} from '@/domain/attendance';
import { addDaysIso, countSchoolDays, dayKindOf, eachDate, weekDayName, weekdayOf } from '@/domain/academic';
import { PERIOD_WISE_TEXT, periodWiseFor } from '@/domain/attendancePeriod';
import { classIndex, scopeCovers } from '@/domain/school';
import { classText } from '../studentRules';
import { correctionSchema, freezeSchema, rulesSchema, saveRegisterSchema } from '@/lib/validationAttendance';
import { id } from '@/lib/ids';
import type { AttendanceCorrectionLineRecord, DivisionRecord, MockDb, SchoolRecord } from '../db';
import { raiseRequest } from '../approvalService';
import {
  attendanceAccess,
  awayOn,
  canMarkDivision,
  canReadDaily,
  canReadDivision,
  classOf,
  classTeacherName,
  countsOfRegister,
  currentYear,
  cutoffFor,
  dayStateOf,
  divisionsOfYear,
  emptyCounts,
  historyOf,
  holidayNames,
  istTime,
  labelOf,
  markerKindOf,
  neighbourDay,
  noSchoolReason,
  registerDto,
  registerOf,
  rosterOf,
  rulesRecordOf,
  saveRegister,
  statusByDate,
  tallyOf,
  type AttAccess,
} from '../attendanceService';
import { leaveWaitingFor, registerLeaveCards, studentExtras } from '../attendanceLeaveService';
import { releaseAlerts } from '../attendanceAlertService';
import { followupsToCallFor } from '../followupService';
import { forbidden, HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { schoolLock } from './academicYears';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13b routes: today's cards, the register of a day (read and save), history, corrections, the daily dashboard, rules and freeze,
 * the monthly register and the student's summary. Screen docs b1 to b8; contract src/api/dto/attendance.ts.
 */

const NO_STUDENT = 'This student was not found.';
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: AttAccess;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return { c, s, acc: attendanceAccess(c, s) };
}

function guard(c: Caller, s: SchoolRecord): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
}

function divisionOf(db: MockDb, s: SchoolRecord, divisionId: string | undefined): DivisionRecord {
  const d = db.divisions.find((x) => x.id === divisionId && x.schoolId === s.id);
  if (!d) throw notFound('This division was not found.');
  return d;
}

function yearOfDivision(db: MockDb, d: DivisionRecord) {
  const y = db.academicYears.find((x) => x.id === d.yearId);
  if (!y) throw notFound('This academic year was not found.');
  return y;
}

function registerCtx(x: Ctx, d: DivisionRecord, date: string) {
  const { c, s } = x;
  const year = yearOfDivision(c.db, d);
  const cls = classOf(c.db, d);
  if (!cls) throw notFound('This class was not found.');
  return { db: c.db, school: s, year, division: d, cls, date, today: c.today, nowTime: istTime(c.ctx.now) };
}

const dateParam = (raw: string | undefined, fallback: string): string => {
  if (raw === undefined || raw === '') return fallback;
  if (!isDate(raw)) throw new HttpError(400, 'VALIDATION_ERROR', 'Check the date', { fields: { date: 'Check the date' } });
  return raw;
};

/* ---------- today ---------- */

route('GET', '/schools/:id/attendance/today', (ctx) => {
  const { c, s, acc } = open(ctx);
  const year = currentYear(c.db, s.id);
  const lx = { db: c.db, school: s, person: c.person, acc, today: c.today, now: ctx.now };
  const base = { date: c.today, dateText: dateLabel(c.today), yearName: year?.name ?? null, noSchool: null as string | null, note: null as string | null, cards: [] as TodayCardDto[], leaveWaiting: leaveWaitingFor(lx), followupsToCall: followupsToCallFor(lx) };
  releaseAlerts(c.db, s, ctx.now, 'System', false);
  if (!year) return { ...base, note: 'There is no current academic year.' } satisfies TodayDto;
  if (acc.kind === 'trust') return { ...base, note: 'Trustees read attendance on the Daily attendance screen.' } satisfies TodayDto;
  const noSchool = noSchoolReason(c.db, year, c.today);
  if (noSchool) return { ...base, noSchool } satisfies TodayDto;
  const away = awayOn(c.db, s.id, c.today);
  const cards: TodayCardDto[] = [];
  for (const d of divisionsOfYear(c.db, s.id, year.id)) {
    const cls = classOf(c.db, d);
    if (!cls || !canMarkDivision(acc, d, cls.key)) continue;
    const reg = registerOf(c.db, d.id, c.today);
    const roster = rosterOf(c.db, d, c.today);
    const periodWise = periodWiseFor(rulesRecordOf(c.db, s.id).rules, cls.key);
    cards.push({
      divisionId: d.id,
      label: labelOf(c.db, d),
      classLabel: classText(cls),
      classTeacher: classTeacherName(c.db, d, c.today),
      state: dayStateOf(c.db, d, c.today, reg, away, null),
      counts: reg ? { ...countsOfRegister(reg), total: roster.length, present: roster.length - reg.entries.filter((e) => e.status === 'A' || e.status === 'LV').length } : emptyCounts(roster.length),
      markedBy: reg?.markedBy.name ?? null,
      markedAt: reg ? istTime(reg.markedAt) : null,
      cutoff: cutoffFor(rulesRecordOf(c.db, s.id), cls.key),
      canMark: !periodWise,
      mine: acc.own.has(d.id),
      periodWise,
    });
  }
  let note: string | null = null;
  if (cards.length === 0) note = acc.role === 'teacher' ? 'You are not a class teacher in this school.' : NO_ACCESS_TEXT;
  return { ...base, cards, note } satisfies TodayDto;
});

/* ---------- register ---------- */

function registerResponse(x: Ctx, d: DivisionRecord, date: string): RegisterDto {
  const rc = registerCtx(x, d, date);
  const dto = registerDto({ ...rc, acc: x.acc, away: awayOn(x.c.db, x.s.id, date) });
  return { ...dto, leaves: registerLeaveCards({ db: x.c.db, school: x.s, person: x.c.person, acc: x.acc, today: x.c.today, now: x.c.ctx.now }, d, date) };
}

route('GET', '/schools/:id/attendance/divisions/:did/register', (ctx) => {
  const x = open(ctx);
  const d = divisionOf(x.c.db, x.s, ctx.params.did);
  const cls = classOf(x.c.db, d);
  if (!cls || !canReadDivision(x.acc, d, cls.key)) throw forbidden('NOT_ALLOWED', 'You cannot open the register of this division.');
  const date = dateParam(ctx.query.date, x.c.today);
  const year = yearOfDivision(x.c.db, d);
  if (date < year.start || date > year.end) throw new HttpError(400, 'DATE_OUTSIDE_YEAR', `Choose a date inside ${year.name}.`, { fields: { date: `Choose a date inside ${year.name}.` } });
  return registerResponse(x, d, date);
});

route('PUT', '/schools/:id/attendance/divisions/:did/register', (ctx) => {
  const x = open(ctx);
  const { c, s, acc } = x;
  guard(c, s);
  const d = divisionOf(c.db, s, ctx.params.did);
  const cls = classOf(c.db, d);
  if (!cls) throw notFound('This class was not found.');
  if (!canMarkDivision(acc, d, cls.key)) throw forbidden('NOT_MARKER', acc.kind === 'trust' ? 'Trustees can read attendance but not change it.' : NO_MARK_TEXT(labelOf(c.db, d)));
  const body = validate(saveRegisterSchema, ctx.body);
  if (periodWiseFor(rulesRecordOf(c.db, s.id).rules, cls.key)) throw new HttpError(409, 'PERIOD_WISE', PERIOD_WISE_TEXT(labelOf(c.db, d)));
  const rc = registerCtx(x, d, body.date);
  const { changed } = saveRegister({
    db: c.db,
    school: s,
    year: rc.year,
    division: d,
    cls,
    date: body.date,
    today: c.today,
    now: ctx.now,
    entries: body.entries.map((e) => ({ studentId: e.studentId, status: e.status, remark: e.remark, arrivedAt: e.arrivedAt })),
    clientRequestId: body.clientRequestId,
    actor: { id: c.person.id, name: c.person.name, kind: markerKindOf(acc, d.id) },
  });
  const out = registerResponse(x, d, body.date);
  const message = changed ? savedMessage(labelOf(c.db, d), out.counts) : 'Nothing changed. The register is saved.';
  return { register: out, message } satisfies SaveRegisterResult;
});

route('GET', '/schools/:id/attendance/divisions/:did/history', (ctx) => {
  const x = open(ctx);
  const d = divisionOf(x.c.db, x.s, ctx.params.did);
  const cls = classOf(x.c.db, d);
  if (!cls || !canReadDivision(x.acc, d, cls.key)) throw forbidden('NOT_ALLOWED', 'You cannot open the register of this division.');
  const date = dateParam(ctx.query.date, x.c.today);
  const reg = registerOf(x.c.db, d.id, date);
  return { items: reg ? historyOf(x.c.db, reg) : [] } satisfies HistoryDto;
});

/* ---------- correction (R12, R13) ---------- */

route('POST', '/schools/:id/attendance/corrections', (ctx) => {
  const x = open(ctx);
  const { c, s, acc } = x;
  guard(c, s);
  const body = validate(correctionSchema, ctx.body);
  const d = divisionOf(c.db, s, body.divisionId);
  const cls = classOf(c.db, d);
  if (!cls) throw notFound('This class was not found.');
  if (!canMarkDivision(acc, d, cls.key)) throw forbidden('NOT_MARKER', acc.kind === 'trust' ? 'Trustees can read attendance but not change it.' : NO_MARK_TEXT(labelOf(c.db, d)));
  const rc = registerCtx(x, d, body.date);
  const { year, date } = rc;
  const label = labelOf(c.db, d);
  const reg = registerOf(c.db, d.id, date);
  const dto = registerDto({ ...rc, acc, away: awayOn(c.db, s.id, date) });
  if (year.status !== 'current') throw new HttpError(409, 'YEAR_CLOSED', 'This academic year is closed. Attendance cannot be changed.');
  if (dto.noSchool) throw new HttpError(409, 'NO_SCHOOL_DAY', `No school on ${dateLabel(date)}: ${dto.noSchool}.`);
  if (dto.future) throw new HttpError(400, 'FUTURE_DATE', 'You cannot correct a future date.');
  if (dto.freezeText) throw new HttpError(409, 'ATTENDANCE_FROZEN', dto.freezeText);
  if (dto.window === 'free' || dto.window === 'same_day' || dto.window === 'direct') {
    throw new HttpError(409, 'NOT_LOCKED', reg ? 'This register can still be changed. Use Submit.' : 'Take the register instead.');
  }
  const openOne = c.db.attendanceCorrections.find((k) => k.divisionId === d.id && k.date === date && c.db.approvalRequests.some((r) => r.id === k.requestId && (r.status === 'Pending' || r.status === 'Info requested')));
  if (openOne) throw new HttpError(409, 'CORRECTION_PENDING', 'A correction for this register is already waiting for approval.');

  const roster = new Map(rosterOf(c.db, d, date).map((r) => [r.student.id, r]));
  const current = new Map((reg?.entries ?? []).map((e) => [e.studentId, e.status as DayStatus]));
  const seen = new Set<string>();
  const lines: AttendanceCorrectionLineRecord[] = [];
  body.lines.forEach((l, n) => {
    const field = `lines.${n}.studentId`;
    if (!roster.has(l.studentId)) throw new HttpError(400, 'STUDENT_NOT_IN_DIVISION', `This student is not in ${label} on ${dateLabel(date)}.`, { fields: { [field]: `This student is not in ${label} on ${dateLabel(date)}.` } });
    if (seen.has(l.studentId)) throw new HttpError(400, 'VALIDATION_ERROR', 'A student is listed twice.', { fields: { [field]: 'A student is listed twice.' } });
    seen.add(l.studentId);
    const from: DayStatus = current.get(l.studentId) ?? 'P';
    if (from === l.newStatus) throw new HttpError(400, 'SAME_STATUS', SAME_STATUS_TEXT, { fields: { [`lines.${n}.newStatus`]: SAME_STATUS_TEXT } });
    lines.push({ studentId: l.studentId, from, to: l.newStatus, ...(l.remark ? { remark: l.remark } : {}) });
  });
  if (lines.length === 0) throw new HttpError(400, 'VALIDATION_ERROR', CORRECTION_NO_LINES);

  const kind: CorrectionKind = reg ? 'change' : 'missed_day';
  const corrId = id('acr');
  const names = lines.map((l) => `${c.db.students.find((st) => st.id === l.studentId)?.firstName ?? ''}`).filter(Boolean).slice(0, 3).join(', ');
  const req = raiseRequest(
    c.db,
    {
      orgId: s.orgId,
      action: 'attendance_correction',
      schoolId: s.id,
      recordKind: 'attendance_correction',
      recordId: corrId,
      amount: 0,
      title: `Attendance correction, ${label}, ${dateLabel(date)}`,
      detail: `${body.reason}${names ? ` (${names}${lines.length > 3 ? ' and more' : ''})` : ''}`,
      maker: c.person,
      payload: { divisionId: d.id, date },
    },
    ctx.now,
    c.today,
  );
  c.db.attendanceCorrections.push({ id: corrId, schoolId: s.id, divisionId: d.id, date, kind, lines, reason: body.reason, requestId: req.id, raisedBy: c.person.id, raisedByName: c.person.name, createdAt: ctx.now });
  logEvent('attendance_correction_requested', `${label} ${date}: ${lines.length} line(s), REQ-${String(req.seq).padStart(4, '0')}`, c.person.id);
  return { requestId: req.id, requestNo: `REQ-${String(req.seq).padStart(4, '0')}`, kind, to: req.approverRole === 'trustee' ? 'a Trustee' : 'the Principal' } satisfies CorrectionResultDto;
});

/* ---------- daily dashboard ---------- */

route('GET', '/schools/:id/attendance/daily', (ctx) => {
  const { c, s, acc } = open(ctx);
  if (!canReadDaily(acc)) throw forbidden('NOT_ALLOWED', NO_ACCESS_TEXT);
  const year = currentYear(c.db, s.id);
  const date = dateParam(ctx.query.date, c.today);
  const empty: DailyDto = { date, dateText: dateLabel(date), noSchool: null, tiles: null, rows: [], recent: [], prev: null, next: null, countsOnly: acc.countsOnly, scopeNote: null, canMark: false };
  if (!year) return empty;
  if (date > c.today) throw new HttpError(400, 'FUTURE_DATE', 'You cannot look at a future date.');
  const hol = holidayNames(c.db, year.id);
  const noSchool = noSchoolReason(c.db, year, date, hol);
  const prev = neighbourDay(c.db, year, date, -1, c.today);
  const next = neighbourDay(c.db, year, date, 1, c.today);
  const visible = divisionsOfYear(c.db, s.id, year.id).filter((d) => {
    const cls = classOf(c.db, d);
    return !!cls && (acc.readAll || acc.markAll || acc.countsOnly || (!!acc.scope && scopeCovers(acc.scope, cls.key)));
  });
  const scopeNote = acc.scope && acc.scope.kind !== 'whole' && !acc.markAll ? 'Showing the classes in your scope only.' : null;
  const recentDates = (() => {
    const out: string[] = [];
    let d: string | null = date;
    while (d && out.length < 6) {
      out.unshift(d);
      d = neighbourDay(c.db, year, d, -1, c.today);
    }
    return out;
  })();
  const recent = recentDates.map((dt) => ({ date: dt, label: dayMonthLabel(dt), allMarked: visible.length > 0 && visible.every((d) => !!registerOf(c.db, d.id, dt)) }));
  if (noSchool) return { ...empty, noSchool, recent, prev, next, scopeNote };
  const away = awayOn(c.db, s.id, date);
  const rows: DailyRowDto[] = visible.map((d) => {
    const cls = classOf(c.db, d)!;
    const reg = registerOf(c.db, d.id, date);
    const roster = rosterOf(c.db, d, date);
    const counts = reg ? { ...countsOfRegister(reg), total: roster.length } : emptyCounts(roster.length);
    if (reg) counts.present = roster.length - reg.entries.filter((e) => e.status === 'A' || e.status === 'LV').length;
    return {
      divisionId: d.id,
      label: labelOf(c.db, d),
      classLabel: classText(cls),
      group: attendanceGroupOf(cls.key),
      classTeacher: acc.countsOnly ? null : classTeacherName(c.db, d, date),
      state: dayStateOf(c.db, d, date, reg, away, null),
      markedBy: acc.countsOnly ? null : (reg?.markedBy.name ?? null),
      markedAt: reg ? istTime(reg.markedAt) : null,
      counts,
      canMark: canMarkDivision(acc, d, cls.key),
    };
  });
  const marked = rows.filter((r) => r.state === 'marked' || r.state === 'marked_late');
  const studentsMarked = marked.reduce((n, r) => n + r.counts.total, 0);
  const present = marked.reduce((n, r) => n + r.counts.present, 0);
  const cutoffs = new Set(visible.map((d) => cutoffFor(rulesRecordOf(c.db, s.id), classOf(c.db, d)!.key)));
  return {
    ...empty,
    tiles: {
      presentPercent: studentsMarked > 0 ? percentText((present / studentsMarked) * 100) : '–',
      present,
      studentsMarked,
      absent: marked.reduce((n, r) => n + r.counts.absent, 0),
      late: marked.reduce((n, r) => n + r.counts.late, 0),
      half: marked.reduce((n, r) => n + r.counts.half, 0),
      leave: marked.reduce((n, r) => n + r.counts.leave, 0),
      marked: marked.length,
      divisions: rows.length,
      cutoff: [...cutoffs][0] ?? '10:30',
      notMarked: rows.filter((r) => r.state === 'not_marked' || r.state === 'no_one').map((r) => ({ divisionId: r.divisionId, label: r.label })),
    },
    rows,
    recent,
    prev,
    next,
    scopeNote,
    canMark: rows.some((r) => r.canMark),
  } satisfies DailyDto;
});

/* ---------- rules and freeze ---------- */

const PRINCIPAL_ONLY_FREEZE = 'Only the Principal can freeze attendance.';
const NO_EDIT_RULES = 'Only the Principal and the Administrative Officer change attendance rules.';

function rulesDto(c: Caller, s: SchoolRecord, acc: AttAccess): RulesDto {
  const rec = rulesRecordOf(c.db, s.id);
  const year = currentYear(c.db, s.id);
  const canEdit = acc.kind === 'school' && (acc.role === 'principal' || acc.role === 'administrative_officer');
  const canFreeze = acc.kind === 'school' && acc.role === 'principal';
  const lock = schoolLock(c, s);
  const classes = year ? c.db.classes.filter((k) => k.yearId === year.id && k.schoolId === s.id).sort((a, b) => classIndex(a.key) - classIndex(b.key)).map((k) => ({ id: k.id, label: classText(k) })) : [];
  const freezes: FreezeDto[] = c.db.attendanceFreezes
    .filter((f) => f.schoolId === s.id)
    .sort((a, b) => b.at - a.at)
    .map((f) => ({ classId: f.classId, classLabel: f.classId ? (classes.find((k) => k.id === f.classId)?.label ?? 'A class') : 'All classes', until: f.until, untilText: dateLabel(f.until), reason: f.reason, byName: f.byName, at: f.at }));
  return {
    schoolStart: s.startTime,
    schoolEnd: s.endTime,
    rules: { ...rec.rules },
    overrides: (['pre_primary', 'primary', 'upper'] as const).map((g) => ({ group: g, label: ATTENDANCE_GROUP_LABELS[g], hint: g === 'pre_primary' ? 'Nursery to Sr KG' : g === 'primary' ? 'Classes 1 to 5' : 'Classes 6 to 12', cutoff: rec.overrides.find((o) => o.group === g)?.cutoff ?? null })),
    freezes,
    classes,
    can: { edit: canEdit && !lock, freeze: canFreeze && !lock },
    readOnlyReason: lock ? lock.message : canEdit ? null : acc.kind === 'trust' ? 'Trustees can read attendance rules but not change them.' : NO_EDIT_RULES,
    freezeReason: lock ? lock.message : canFreeze ? null : PRINCIPAL_ONLY_FREEZE,
    saved: rec.saved,
  };
}

function rulesAccess(x: Ctx): void {
  const ok = x.acc.kind === 'trust' || ['principal', 'administrative_officer', 'vice_principal', 'coordinator'].includes(x.acc.role);
  if (!ok) throw forbidden('NOT_ALLOWED', 'Your role cannot open attendance rules.');
}

route('GET', '/schools/:id/attendance/rules', (ctx) => {
  const x = open(ctx);
  rulesAccess(x);
  return rulesDto(x.c, x.s, x.acc);
});

route('PUT', '/schools/:id/attendance/rules', (ctx) => {
  const x = open(ctx);
  const { c, s, acc } = x;
  guard(c, s);
  if (!(acc.kind === 'school' && (acc.role === 'principal' || acc.role === 'administrative_officer'))) throw forbidden(acc.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', NO_EDIT_RULES);
  const sent = validate(rulesSchema, ctx.body);
  // the Flow 13c fields are optional on the wire: what is not sent keeps its saved value
  const rec = rulesRecordOf(c.db, s.id);
  const body = { ...sent, rules: withDefaultRules({ ...rec.rules, ...Object.fromEntries(Object.entries(sent.rules).filter(([, v]) => v !== undefined)) }) };
  const fields = rulesProblems(body.rules, s.startTime, s.endTime);
  const overrides: { group: (typeof body.overrides)[number]['group']; cutoff: string }[] = [];
  body.overrides.forEach((o, n) => {
    if (!o.cutoff) return;
    const p = rulesProblems({ ...body.rules, cutoff: o.cutoff }, s.startTime, s.endTime);
    if (p.cutoff) fields[`overrides.${n}.cutoff`] = p.cutoff;
    else overrides.push({ group: o.group, cutoff: o.cutoff });
  });
  if (Object.keys(fields).length > 0) throw new HttpError(400, 'VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', { fields });
  const latest = [body.rules.cutoff, ...overrides.map((o) => o.cutoff)].reduce((m, v) => (v > m ? v : m));
  if (!body.confirm && alertBeforeCutoff(body.rules, latest)) throw new HttpError(409, 'CONFIRM_ALERT_BEFORE_CUTOFF', ALERT_BEFORE_CUTOFF_TEXT);
  rec.rules = { ...body.rules };
  rec.overrides = overrides;
  rec.saved = true;
  rec.updatedBy = c.person.name;
  rec.updatedAt = ctx.now;
  logEvent('attendance_rules_updated', `Cut-off ${rec.rules.cutoff}, minimum ${rec.rules.minPercent} percent, by ${c.person.name}`, c.person.id);
  return rulesDto(c, s, acc);
});

route('PUT', '/schools/:id/attendance/freeze', (ctx) => {
  const x = open(ctx);
  const { c, s, acc } = x;
  guard(c, s);
  if (!(acc.kind === 'school' && acc.role === 'principal')) throw forbidden('NOT_ALLOWED', PRINCIPAL_ONLY_FREEZE);
  const body = validate(freezeSchema, ctx.body);
  const year = currentYear(c.db, s.id);
  if (body.classId !== null && !c.db.classes.some((k) => k.id === body.classId && k.schoolId === s.id)) throw notFound('This class was not found.');
  if (body.clear) {
    const before = c.db.attendanceFreezes.length;
    c.db.attendanceFreezes = c.db.attendanceFreezes.filter((f) => !(f.schoolId === s.id && f.classId === body.classId));
    if (c.db.attendanceFreezes.length !== before) logEvent('attendance_freeze_cleared', body.classId ?? 'All classes', c.person.id);
    return rulesDto(c, s, acc);
  }
  if (body.until > c.today) throw new HttpError(400, 'FUTURE_DATE', 'Choose a date that is today or earlier.', { fields: { until: 'Choose a date that is today or earlier.' } });
  if (year && body.until < year.start) throw new HttpError(400, 'VALIDATION_ERROR', `Choose a date inside ${year.name}.`, { fields: { until: `Choose a date inside ${year.name}.` } });
  const reason = body.reason.trim();
  if (reason.length < 5) throw new HttpError(400, 'VALIDATION_ERROR', 'Write at least 5 characters', { fields: { reason: 'Write at least 5 characters' } });
  c.db.attendanceFreezes = c.db.attendanceFreezes.filter((f) => !(f.schoolId === s.id && f.classId === body.classId));
  c.db.attendanceFreezes.push({ id: id('afz'), schoolId: s.id, classId: body.classId, until: body.until, reason, byName: c.person.name, at: ctx.now });
  logEvent('attendance_freeze_set', `${body.classId ?? 'All classes'} up to ${body.until}: ${reason}`, c.person.id);
  return rulesDto(c, s, acc);
});

/* ---------- monthly register (R18 to R21) ---------- */

const monthOk = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}$/.test(v);

route('GET', '/schools/:id/attendance/monthly', (ctx) => {
  const { c, s, acc } = open(ctx);
  const year = currentYear(c.db, s.id);
  if (!year) throw new HttpError(409, 'YEAR_NOT_CURRENT', 'There is no current academic year.');
  const readable = divisionsOfYear(c.db, s.id, year.id).filter((d) => {
    const cls = classOf(c.db, d);
    return !!cls && canReadDivision(acc, d, cls.key);
  });
  if (readable.length === 0) throw forbidden('NOT_ALLOWED', 'You cannot open a monthly register.');
  const own = readable.find((d) => acc.own.has(d.id));
  const d = ctx.query.divisionId ? readable.find((x) => x.id === ctx.query.divisionId) : (own ?? readable[0]);
  if (!d) throw forbidden('NOT_ALLOWED', 'You cannot open the register of this division.');
  const cls = classOf(c.db, d)!;
  const rules = rulesRecordOf(c.db, s.id).rules;
  const lastMonth = (c.today < year.end ? c.today : year.end).slice(0, 7);
  let month = monthOk(ctx.query.month) ? ctx.query.month : lastMonth;
  if (month < year.start.slice(0, 7)) month = year.start.slice(0, 7);
  if (month > lastMonth) month = lastMonth;
  const first = `${month}-01`;
  const last = addDaysIso(`${addMonth(month)}-01`, -1);
  const hol = holidayNames(c.db, year.id);
  const dates = eachDate(first, last).filter((dt) => dt <= c.today && dt >= year.start && dt <= year.end && !noSchoolReason(c.db, year, dt, hol));
  const days = dates.map((dt) => ({ date: dt, day: Number(dt.slice(8, 10)), weekday: weekDayName(dt), half: dayKindOf(dt, year.workingDays, year.saturdayRule).kind === 'working' && weekdayOf(dt) === 6 && year.saturdayRule === 'all_half_day' }));
  const students = new Map<string, ReturnType<typeof rosterOf>[number]>();
  for (const dt of dates.length > 0 ? dates : [first]) for (const r of rosterOf(c.db, d, dt)) students.set(r.student.id, r);
  const regs = new Map(c.db.attendanceRegisters.filter((r) => r.divisionId === d.id && r.date.slice(0, 7) === month).map((r) => [r.date, r]));
  const onList = new Map(dates.map((dt) => [dt, new Set(rosterOf(c.db, d, dt).map((r) => r.student.id))]));
  const rows: MonthlyRowDto[] = [...students.values()]
    .sort((a, b) => (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.student.admissionNo.localeCompare(b.student.admissionNo))
    .map((r) => {
      let absent = 0;
      let late = 0;
      let half = 0;
      let leave = 0;
      const cells = dates.map((dt) => {
        if (!onList.get(dt)?.has(r.student.id)) return '-';
        const reg = regs.get(dt);
        if (!reg) return '·';
        const e = reg.entries.find((x) => x.studentId === r.student.id);
        if (!e) return '';
        if (e.status === 'A') absent++;
        else if (e.status === 'L') late++;
        else if (e.status === 'H') half++;
        else leave++;
        return e.status;
      });
      const tally = tallyOf(c.db, r.student, year);
      const p = exactPercent(tally, rules.leaveCountsPresent);
      return { studentId: r.student.id, name: [r.student.firstName, r.student.lastName].join(' '), roll: r.roll, cells, absent, late, half, leave, yearPercent: percentText(p), state: stateOf(p, tally.marked, rules) };
    });
  const principal = c.db.assignments.filter((a) => a.roleKey === 'principal' && a.schoolId === s.id).map((a) => c.db.people.find((p) => p.id === a.personId)?.name).find(Boolean) ?? null;
  const firstMonth = year.start.slice(0, 7);
  return {
    schoolName: s.name,
    divisionId: d.id,
    label: labelOf(c.db, d),
    classLabel: classText(cls),
    classTeacher: classTeacherName(c.db, d, c.today),
    principal,
    month,
    monthText: monthLabel(month),
    days,
    rows,
    markedDays: dates.filter((dt) => regs.has(dt)).length,
    prevMonth: month > firstMonth ? addMonth(month, -1) : null,
    nextMonth: month < lastMonth ? addMonth(month) : null,
    minPercent: rules.minPercent,
    divisions: readable.map((x) => ({ id: x.id, label: labelOf(c.db, x) })),
  } satisfies MonthlyDto;
});

function addMonth(ym: string, step = 1): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + step;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}`;
}

/* ---------- the student's summary (tab B7) ---------- */

route('GET', '/schools/:id/attendance/students/:sid', (ctx) => {
  const { c, s, acc } = open(ctx);
  const st = c.db.students.find((x) => x.id === ctx.params.sid && x.schoolId === s.id);
  if (!st) throw notFound(NO_STUDENT);
  const year = currentYear(c.db, s.id);
  const rules = rulesRecordOf(c.db, s.id).rules;
  const en = year ? c.db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
  const division = en?.divisionId ? c.db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const cls = division ? classOf(c.db, division) : en ? c.db.classes.find((k) => k.id === en.classId) : undefined;
  const allowed =
    acc.readAll ||
    acc.markAll ||
    acc.studentCountsOnly ||
    (!!acc.scope && !!cls && scopeCovers(acc.scope, cls.key)) ||
    (!!division && acc.own.has(division.id));
  if (!allowed) throw forbidden('NOT_ALLOWED', NO_ACCESS_TEXT);
  const countsOnly = acc.studentCountsOnly && !acc.markAll && !acc.readAll;
  const canOpenRegister = !countsOnly && !!division && !!cls && canReadDivision(acc, division, cls.key);
  const empty: StudentAttendanceDto = {
    studentId: st.id,
    studentName: [st.firstName, st.lastName].join(' '),
    yearName: null,
    divisionId: null,
    divisionLabel: null,
    percent: '–',
    state: null,
    stateNote: null,
    markedDays: 0,
    presentEquivalent: 0,
    absent: 0,
    late: 0,
    half: 0,
    leave: 0,
    minPercent: rules.minPercent,
    canMiss: null,
    missText: null,
    calendar: { month: c.today.slice(0, 7), label: monthLabel(c.today.slice(0, 7)), prev: null, next: null, firstWeekday: 0, days: [] },
    byMonth: [],
    countsOnly,
    canOpenRegister,
    leaves: [],
    followup: null,
    explainedDays: [],
  };
  if (!year || !en) return empty;
  const tally = tallyOf(c.db, st, year);
  const p = exactPercent(tally, rules.leaveCountsPresent);
  const state = stateOf(p, tally.marked, rules);
  const hol = holidayNames(c.db, year.id);
  const schoolDays = countSchoolDays(year.start, year.end, year.workingDays, year.saturdayRule, hol.keys());
  const canMiss = daysCanMiss(schoolDays, rules.minPercent, lostDays(tally, rules.leaveCountsPresent));
  const byDate = statusByDate(c.db, st, year);
  const lastMonth = (c.today < year.end ? c.today : year.end).slice(0, 7);
  const firstMonth = (st.joinedOn > year.start ? st.joinedOn : year.start).slice(0, 7);
  let month = monthOk(ctx.query.month) ? ctx.query.month : lastMonth;
  if (month < firstMonth) month = firstMonth;
  if (month > lastMonth) month = lastMonth;
  const first = `${month}-01`;
  const days: StudentCalendarDayDto[] = eachDate(first, addDaysIso(`${addMonth(month)}-01`, -1)).map((dt) => {
    const base = { date: dt, day: Number(dt.slice(8, 10)), weekday: weekDayName(dt), note: null as string | null };
    if (dt > c.today || dt < year.start || dt > year.end) return { ...base, status: 'none' as const };
    const kind = dayKindOf(dt, year.workingDays, year.saturdayRule);
    if (kind.kind !== 'working') return { ...base, status: 'off' as const, note: kind.label };
    if (hol.has(dt)) return { ...base, status: 'holiday' as const, note: hol.get(dt) ?? 'Holiday' };
    const inList = en.divisions.some((sp) => sp.divisionId && (st.joinedOn > sp.from ? st.joinedOn : sp.from) <= dt && (!sp.to || sp.to >= dt));
    if (!inList) return { ...base, status: 'none' as const };
    return { ...base, status: byDate.get(dt) ?? ('unmarked' as const) };
  });
  const months = new Map<string, { marked: number; absent: number; lost: number }>();
  for (const [dt, status] of byDate) {
    const m = dt.slice(0, 7);
    const row = months.get(m) ?? { marked: 0, absent: 0, lost: 0 };
    row.marked += 1;
    if (status === 'A') {
      row.absent += 1;
      row.lost += 1;
    } else if (status === 'H') row.lost += 0.5;
    else if (status === 'LV') row.lost += 1;
    months.set(m, row);
  }
  const byMonth: StudentMonthDto[] = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([m, r]) => ({ month: m, label: monthLabel(m), marked: r.marked, absent: r.absent, percent: r.marked > 0 ? percentText(((r.marked - r.lost) / r.marked) * 100) : '–' }));
  return {
    ...empty,
    yearName: year.name,
    divisionId: division?.id ?? null,
    divisionLabel: division ? labelOf(c.db, division) : null,
    percent: percentText(p),
    state,
    stateNote: state === null ? 'Not enough days yet' : null,
    markedDays: tally.marked,
    presentEquivalent: presentEquivalent(tally, rules.leaveCountsPresent),
    absent: tally.absent,
    late: tally.late,
    half: tally.half,
    leave: tally.leave,
    canMiss: tally.marked > 0 ? canMiss : null,
    missText: tally.marked > 0 ? missText(canMiss, rules.minPercent) : null,
    calendar: { month, label: monthLabel(month), prev: month > firstMonth ? addMonth(month, -1) : null, next: month < lastMonth ? addMonth(month) : null, firstWeekday: weekdayOf(first), days: countsOnly ? [] : days },
    byMonth,
    ...studentExtras({ db: c.db, school: s, person: c.person, acc, today: c.today, now: ctx.now }, st, division?.id ?? null),
  } satisfies StudentAttendanceDto;
});

