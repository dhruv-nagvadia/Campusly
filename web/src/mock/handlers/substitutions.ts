import type {
  ActionResultDto,
  AllowanceDto,
  AllowanceSendResultDto,
  AssignResultDto,
  AutoAssignResultDto,
  CandidatesDto,
  CountsDto,
  ExemptionDto,
  FallbackOptionsDto,
  LogDto,
  LogExportDto,
  MayMarkDto,
  MyProxiesDto,
  OnDutyDto,
  OnDutyListDto,
  RegistersDto,
  RulesDto,
  SheetDto,
  SubHomeDto,
  BoardDto,
} from '@/api/dto/substitutions';
import { addDaysIso } from '@/domain/academic';
import { scopeLabel } from '@/domain/school';
import { monthFirst, monthLabel, monthOf } from '@/domain/staffAttendance';
import { BOARD_DAYS_AHEAD, parseNeedKey, rulesProblems, type ProxyRules } from '@/domain/substitution';
import {
  assignSchema,
  autoAssignSchema,
  cannotTakeSchema,
  exemptionSchema,
  fallbackSchema,
  onDutySchema,
  releaseSchema,
  removeSchema,
  rulesSchema,
} from '@/lib/validationSubstitution';
import { id } from '@/lib/ids';
import type { SchoolRecord, StaffRecord } from '../db';
import { catchUpStaffAttendance } from '../staffAttendanceSeed';
import { ensureStaffAtt } from '../staffAttendanceService';
import { HttpError, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import {
  assignTeacher,
  autoAssign,
  candidateCtx,
  candidatesFor,
  canManageClass,
  cannotTake,
  isChartManager,
  needFor,
  proxyRulesRec,
  refreshRows,
  releaseAll,
  removeRow,
  subAccess,
  type SubAccess,
  type SubX,
} from '../substitutionCore';
import {
  applyFallback,
  boardDto,
  canOf,
  clampDate,
  fallbackOptionsDto,
  homeDto,
  mayMark,
  myProxiesDto,
  periodForKey,
  registerHolders,
} from '../substitutionBoard';
import {
  addOnDuty,
  allowanceDto,
  countsDto,
  exemptionDto,
  logCsv,
  logDto,
  onDutyDto,
  onDutyList,
  removeOnDuty,
  rulesDto,
  sendAllowance,
  sheetDto,
  shareSheet,
} from '../substitutionReports';
import { runProxyClock } from '../substitutionClock';
import { catchUpProxyDemo } from '../substitutionSeed';
import { teachersOf } from '../timetableService';
import { schoolLock } from './academicYears';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13e routes: the board and what the chart managers do on it, My proxies, on duty entries, rules, the sheet, the log and counts, the
 * allowance, and the touch points with student attendance. Contract: src/api/dto/substitutions.ts.
 */

const NO_BOARD = 'Your role cannot open the substitution chart.';
const NO_MANAGE = 'Only the people who run the chart can do this.';
const NO_RULES = 'Only the Principal can change the proxy rules.';
const NO_LOG = 'Your role cannot open the proxy log.';
const NO_STAFF = 'You have no staff record in this school.';
const PAGE = 25;

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: SubAccess;
  staff: StaffRecord | undefined;
  x: SubX;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  ensureStaffAtt(c.db, s, c.today);
  catchUpStaffAttendance({ db: c.db, school: s, now: ctx.now, today: c.today });
  proxyRulesRec(c.db, s);
  const x: SubX = { db: c.db, school: s, now: ctx.now, today: c.today };
  catchUpProxyDemo(x);
  runProxyClock(x);
  const a = subAccess(c, s);
  const staff = a.staffId ? c.db.staff.find((st) => st.id === a.staffId) : undefined;
  return { c, s, a, staff, x };
}

function guard(c: Caller, s: SchoolRecord): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
}

const needBoard = (x: Ctx): void => {
  if (!(isChartManager(x.a) || x.a.trustee)) throw forbidden('NOT_ALLOWED', NO_BOARD);
};
const needManage = (x: Ctx): void => {
  if (x.a.trustee) throw forbidden('READ_ONLY', 'Trustees can read the chart but not change it.');
  if (!isChartManager(x.a)) throw forbidden('NOT_ALLOWED', NO_MANAGE);
};
const needLog = (x: Ctx): void => {
  if (!canOf(x.a, !!x.staff).log) throw forbidden('NOT_ALLOWED', NO_LOG);
};
const needRules = (x: Ctx): void => {
  if (x.a.trustee) throw forbidden('READ_ONLY', 'Trustees can read the rules but not change them.');
  if (!x.a.principal) throw forbidden('NOT_ALLOWED', NO_RULES);
};

const fieldsError = (fields: Record<string, string>): HttpError => new HttpError(400, 'VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', { fields });

const scopeText = (a: SubAccess): string => (a.scope ? scopeLabel(a.scope) : 'Whole school');

function keyOf(raw: string): { date: string; divisionId: string; slot: string } {
  const p = parseNeedKey(raw);
  if (!p) throw new HttpError(400, 'VALIDATION_ERROR', 'Pick a period.', { fields: { needKey: 'Pick a period' } });
  return p;
}

/** The need must exist and the caller must run the chart for its class. */
function actOn(x: Ctx, raw: string): ReturnType<typeof needFor> {
  needManage(x);
  const k = keyOf(raw);
  const n = needFor(x.x, raw, k.date);
  if (!canManageClass(x.a, n.need.division.cls.key)) throw forbidden('NOT_ALLOWED', 'This class is outside your scope.');
  return n;
}

/* ---------- the board ---------- */

route('GET', '/schools/:id/substitutions', (ctx) => {
  const x = open(ctx);
  needBoard(x);
  const out: BoardDto = boardDto(x.x, x.a, clampDate(x.x, ctx.query.date), scopeText(x.a), !!x.staff);
  return out;
});

route('GET', '/schools/:id/substitutions/needs/:needKey/candidates', (ctx) => {
  const x = open(ctx);
  needManage(x);
  const raw = ctx.params.needKey ?? '';
  const k = keyOf(raw);
  const { need, derived } = actOn(x, raw);
  const c = candidateCtx(x.x, k.date, derived.away);
  if (!c) throw new HttpError(409, 'NOT_AWAY', 'This day has no timetable.');
  const found = candidatesFor(c, need);
  const row = x.c.db.substitutions.find((r) => r.schoolId === x.s.id && r.status !== 'Removed' && `${r.date}|${r.divisionId}|${r.slot}` === raw);
  const period = periodForKey(x.x, x.a, raw, k.date);
  if (!period) throw new HttpError(409, 'NOT_AWAY', 'This period does not need cover any more.');
  const rules = proxyRulesRec(x.c.db, x.s).rules;
  const st = row?.substituteId ? x.c.db.staff.find((s) => s.id === row.substituteId) : undefined;
  const out: CandidatesDto = {
    period,
    absentName: x.c.db.people.find((p) => p.id === need.absent.personId)?.name ?? need.absent.id,
    candidates: found.list,
    unavailable: found.unavailable,
    current: row ? { substitutionId: row.id, staffId: row.substituteId, name: st ? (x.c.db.people.find((p) => p.id === st.personId)?.name ?? null) : null } : null,
    rules: { maxPerDay: rules.maxPerDay, maxPerWeek: rules.maxPerWeek },
    more: Math.max(0, found.all.length - found.list.length),
  };
  return out;
});

route('POST', '/schools/:id/substitutions/assign', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const b = validate(assignSchema, ctx.body);
  const k = keyOf(b.needKey);
  actOn(x, b.needKey);
  assignTeacher(x.x, { key: b.needKey, substituteId: b.substituteId, ...(b.overrideReason ? { overrideReason: b.overrideReason } : {}), ...(b.confirm ? { confirm: true } : {}), by: x.c.person });
  const period = periodForKey(x.x, x.a, b.needKey, k.date);
  if (!period) throw notFound('This period was not found.');
  const out: AssignResultDto = { message: `${period.substituteName ?? 'The teacher'} will take ${period.divisionLabel} ${period.slotText}.`, period };
  return out;
});

route('POST', '/schools/:id/substitutions/auto-assign', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(autoAssignSchema, ctx.body);
  const r = autoAssign(x.x, b.date, x.c.person, b.needKeys, (n) => canManageClass(x.a, n.division.cls.key));
  const parts = [`${r.assigned} ${r.assigned === 1 ? 'period' : 'periods'} assigned`];
  if (r.noTeacher > 0) parts.push(`${r.noTeacher} with no free teacher`);
  if (r.skipped > 0) parts.push(`${r.skipped} left for you`);
  const out: AutoAssignResultDto = { message: `${parts.join(', ')}.`, assigned: r.assigned, noTeacher: r.noTeacher, skipped: r.skipped, details: r.details };
  return out;
});

route('POST', '/schools/:id/substitutions/release', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(releaseSchema, ctx.body);
  refreshRows(x.x, b.date);
  const n = releaseAll(x.x, b.date, b.staffId, x.c.person, (r) => {
    if (r.attention !== 'Teacher has arrived' && r.attention !== 'Leave cancelled') return false;
    const d = x.c.db.divisions.find((v) => v.id === r.divisionId);
    const cls = d ? x.c.db.classes.find((v) => v.id === d.classId) : undefined;
    return canManageClass(x.a, cls?.key ?? null);
  }, b.reason || undefined);
  if (n === 0) throw new HttpError(409, 'NOTHING_TO_RELEASE', 'There are no proxies to release for this teacher.');
  const out: ActionResultDto = { message: `${n} ${n === 1 ? 'proxy' : 'proxies'} released.` };
  return out;
});

route('GET', '/schools/:id/substitutions/options', (ctx) => {
  const x = open(ctx);
  needManage(x);
  const raw = ctx.query.needKey ?? '';
  const k = keyOf(raw);
  actOn(x, raw);
  const out: FallbackOptionsDto = fallbackOptionsDto(x.x, x.a, raw, k.date);
  return out;
});

route('POST', '/schools/:id/substitutions/fallback', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const b = validate(fallbackSchema, ctx.body);
  const k = keyOf(b.needKey);
  actOn(x, b.needKey);
  applyFallback(x.x, { key: b.needKey, type: b.type, ...(b.receivingDivisionId ? { receivingDivisionId: b.receivingDivisionId } : {}), ...(b.supervisorId ? { supervisorId: b.supervisorId } : {}), ...(b.confirm ? { confirm: true } : {}), by: x.c.person });
  const period = periodForKey(x.x, x.a, b.needKey, k.date);
  if (!period) throw notFound('This period was not found.');
  const out: AssignResultDto = { message: `${period.divisionLabel} ${period.slotText}: ${period.coverText ?? b.type}.`, period };
  return out;
});

/* ---------- On duty ---------- */

route('GET', '/schools/:id/substitutions/on-duty', (ctx) => {
  const x = open(ctx);
  needLog(x);
  const out: OnDutyListDto = onDutyList(x.x, x.a);
  return out;
});

route('POST', '/schools/:id/substitutions/on-duty', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(onDutySchema, ctx.body);
  const rec = addOnDuty(x.x, { staffId: b.staffId, from: b.from, to: b.to, periods: b.periods, kind: b.kind, reason: b.reason, by: x.c.person });
  const out: OnDutyDto = onDutyDto(x.x, rec);
  return out;
});

route('DELETE', '/schools/:id/substitutions/on-duty/:oid', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const e = x.c.db.onDutyEntries.find((v) => v.id === ctx.params.oid && v.schoolId === x.s.id && !v.removedAt);
  if (!e) throw notFound('This entry was not found.');
  if (e.examDutyKey) throw new HttpError(409, 'MANAGED_BY_EXAM', 'This entry comes from an exam duty. Change the duty in Exams.');
  if (e.to < x.c.today) throw new HttpError(409, 'ALREADY_ENDED', 'This entry has ended and stays in the record.');
  removeOnDuty(x.x, e, x.c.person);
  const out: ActionResultDto = { message: 'On duty entry removed.' };
  return out;
});

/* ---------- rules and exempt staff ---------- */

route('GET', '/schools/:id/substitutions/rules', (ctx) => {
  const x = open(ctx);
  if (!(isChartManager(x.a) || x.a.trustee || x.a.hr)) throw forbidden('NOT_ALLOWED', NO_BOARD);
  const out: RulesDto = rulesDto(x.x, x.a);
  return out;
});

route('PUT', '/schools/:id/substitutions/rules', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needRules(x);
  const b = validate(rulesSchema, ctx.body);
  const next: ProxyRules = { ...b, exemptDesignations: [...new Set(b.exemptDesignations)] };
  const problems = rulesProblems(next);
  if (Object.keys(problems).length > 0) throw fieldsError(problems);
  const rec = proxyRulesRec(x.c.db, x.s);
  rec.rules = next;
  rec.saved = true;
  rec.updatedBy = x.c.person.name;
  rec.updatedAt = x.x.now;
  logEvent('proxy_rules_saved', `${next.maxPerDay} a day, ${next.maxPerWeek} a week`, x.c.person.id);
  const out: RulesDto = rulesDto(x.x, x.a);
  return out;
});

route('GET', '/schools/:id/substitutions/exemptions', (ctx) => {
  const x = open(ctx);
  if (!(isChartManager(x.a) || x.a.trustee || x.a.hr)) throw forbidden('NOT_ALLOWED', NO_BOARD);
  const out: ExemptionDto[] = x.c.db.proxyExemptions.filter((e) => e.schoolId === x.s.id).map((e) => exemptionDto(x.x, e));
  return out;
});

route('POST', '/schools/:id/substitutions/exemptions', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needRules(x);
  const b = validate(exemptionSchema, ctx.body);
  const st = teachersOf(x.c.db, x.s.id).find((t) => t.id === b.staffId);
  if (!st) throw new HttpError(400, 'VALIDATION_ERROR', 'Pick a teaching staff member.', { fields: { staffId: 'Pick a person' } });
  const rec = { id: id('pex'), schoolId: x.s.id, staffId: st.id, reason: b.reason, from: b.from, ...(b.to ? { to: b.to } : {}), by: x.c.person.name, at: x.x.now };
  x.c.db.proxyExemptions.push(rec);
  logEvent('proxy_exemption_added', `${st.id} from ${b.from}`, x.c.person.id);
  const out: ExemptionDto = exemptionDto(x.x, rec);
  return out;
});

route('DELETE', '/schools/:id/substitutions/exemptions/:eid', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needRules(x);
  const i = x.c.db.proxyExemptions.findIndex((e) => e.id === ctx.params.eid && e.schoolId === x.s.id);
  if (i < 0) throw notFound('This exemption was not found.');
  const [gone] = x.c.db.proxyExemptions.splice(i, 1);
  logEvent('proxy_exemption_removed', `${gone?.staffId ?? ''}`, x.c.person.id);
  const out: ActionResultDto = { message: 'Exemption removed.' };
  return out;
});

/* ---------- the sheet, the log, the counts ---------- */

route('GET', '/schools/:id/substitutions/sheet', (ctx) => {
  const x = open(ctx);
  needBoard(x);
  const out: SheetDto = sheetDto(x.x, x.a, clampDate(x.x, ctx.query.date), x.c.person.name);
  return out;
});

route('POST', '/schools/:id/substitutions/sheet/share', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const date = clampDate(x.x, (ctx.body as { date?: string } | null)?.date);
  const n = shareSheet(x.x, date, x.c.person);
  const out: ActionResultDto = { message: n === 0 ? 'No one has a proxy on this day yet.' : `The chart was sent to ${n} ${n === 1 ? 'teacher' : 'teachers'}.` };
  return out;
});

const range = (x: Ctx, q: Record<string, string>): { from: string; to: string } => {
  const ok = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const from = ok(q.from) ? q.from : monthFirst(monthOf(x.c.today));
  const to = ok(q.to) ? q.to : addDaysIso(x.c.today, BOARD_DAYS_AHEAD);
  return { from, to: to < from ? from : to };
};

route('GET', '/schools/:id/substitutions/log', (ctx) => {
  const x = open(ctx);
  needLog(x);
  const r = range(x, ctx.query);
  if (ctx.query.format === 'csv') {
    const out: LogExportDto = logCsv(x.x, { ...r, ...(ctx.query.staffId ? { staffId: ctx.query.staffId } : {}) });
    return out;
  }
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const out: LogDto = logDto(x.x, x.a, { ...r, ...(ctx.query.staffId ? { staffId: ctx.query.staffId } : {}), page }, PAGE);
  return out;
});

route('GET', '/schools/:id/substitutions/counts', (ctx) => {
  const x = open(ctx);
  needLog(x);
  const week = ctx.query.week && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.week) ? ctx.query.week : x.c.today;
  const out: CountsDto = countsDto(x.x, x.a, week);
  return out;
});

route('GET', '/schools/:id/substitutions/allowance', (ctx) => {
  const x = open(ctx);
  needLog(x);
  const month = ctx.query.month && /^\d{4}-\d{2}$/.test(ctx.query.month) ? ctx.query.month : monthOf(x.c.today);
  const out: AllowanceDto = allowanceDto(x.x, x.a, month);
  return out;
});

route('POST', '/schools/:id/substitutions/allowance/:month/send', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  if (x.a.trustee) throw forbidden('READ_ONLY', 'Trustees can read the allowance but not send it.');
  if (!canOf(x.a, !!x.staff).sendAllowance) throw forbidden('NOT_ALLOWED', 'Only the people who run the chart and HR can send the allowance.');
  const month = ctx.params.month ?? '';
  if (!/^\d{4}-\d{2}$/.test(month)) throw notFound('This month was not found.');
  const r = sendAllowance(x.x, month, x.c.person);
  const out: AllowanceSendResultDto = { message: `Allowance for ${monthLabel(month)} sent as ${r.requestNo}.`, requestNo: r.requestNo };
  return out;
});

/* ---------- mine, Home and the touch points ---------- */

route('GET', '/schools/:id/substitutions/mine', (ctx) => {
  const x = open(ctx);
  if (x.c.kind !== 'school') throw forbidden('NOT_ALLOWED', NO_STAFF);
  const st = x.staff && x.staff.status !== 'left' ? x.staff : undefined;
  const date = clampDate(x.x, ctx.query.date);
  const out: MyProxiesDto = myProxiesDto(x.x, x.a, st, date);
  return out;
});

route('GET', '/schools/:id/substitutions/home', (ctx) => {
  const x = open(ctx);
  const out: SubHomeDto = homeDto(x.x, x.a, x.staff);
  return out;
});

route('GET', '/schools/:id/substitutions/registers', (ctx) => {
  const x = open(ctx);
  if (!(isChartManager(x.a) || x.a.trustee || x.staff)) throw forbidden('NOT_ALLOWED', NO_BOARD);
  const date = ctx.query.date && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date) ? ctx.query.date : x.c.today;
  const out: RegistersDto = { date, items: registerHolders(x.x, date) };
  return out;
});

route('GET', '/schools/:id/substitutions/may-mark', (ctx) => {
  const x = open(ctx);
  if (!x.staff) throw forbidden('NOT_ALLOWED', NO_STAFF);
  const divisionId = ctx.query.divisionId ?? '';
  if (!x.c.db.divisions.some((d) => d.id === divisionId && d.schoolId === x.s.id)) throw notFound('This division was not found.');
  const date = ctx.query.date && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date) ? ctx.query.date : x.c.today;
  const out: MayMarkDto = mayMark(x.x, x.staff, divisionId, date, ctx.query.slot);
  return out;
});

/* ---------- one row: remove, cannot take (last: the :subId path) ---------- */

route('POST', '/schools/:id/substitutions/:subId/remove', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const row = x.c.db.substitutions.find((r) => r.id === ctx.params.subId && r.schoolId === x.s.id && r.status !== 'Removed');
  if (!row) throw notFound('This proxy was not found.');
  const d = x.c.db.divisions.find((v) => v.id === row.divisionId);
  const cls = d ? x.c.db.classes.find((v) => v.id === d.classId) : undefined;
  if (!canManageClass(x.a, cls?.key ?? null)) throw forbidden('NOT_ALLOWED', 'This class is outside your scope.');
  const b = validate(removeSchema, ctx.body);
  removeRow(x.x, row, b.reason, x.c.person);
  const out: ActionResultDto = { message: 'The proxy was removed. The period is open again.' };
  return out;
});

route('POST', '/schools/:id/substitutions/:subId/cannot-take', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const row = x.c.db.substitutions.find((r) => r.id === ctx.params.subId && r.schoolId === x.s.id && r.status !== 'Removed');
  if (!row) throw notFound('This proxy was not found.');
  if (!x.staff || row.substituteId !== x.staff.id || row.cover !== 'Teacher') throw forbidden('NOT_YOURS', 'This proxy is not yours.');
  if (row.date < x.c.today) throw new HttpError(409, 'ALREADY_ENDED', 'This day has passed.');
  const b = validate(cannotTakeSchema, ctx.body);
  cannotTake(x.x, row, b.reason, b.text);
  const out: ActionResultDto = { message: 'The chart managers have been told. They will pick someone else.' };
  return out;
});

