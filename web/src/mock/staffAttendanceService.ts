import { dayKindOf, eachDate } from '@/domain/academic';
import { type ChainStep } from '@/domain/approvals';
import { dateText } from '@/domain/leave';
import {
  BLOCKER_LABELS,
  csvCell,
  dayStatus,
  daysInMonth,
  DEFAULT_SETTINGS,
  lateDeductionsDue,
  lateRuleText,
  minText,
  monthFirst,
  monthLabel,
  monthLast,
  monthOf,
  MONTH_LOCKED_TEXT,
  NO_LEAVE,
  payrollOf,
  checkPhone,
  punchFlags,
  regProblem,
  REGISTER_CODES,
  STARTER_SHIFTS,
  toMin,
  type BlockerKind,
  type DayFlag,
  type DayLeave,
  type DayResult,
  type PhoneReading,
} from '@/domain/staffAttendance';
import { id } from '@/lib/ids';
import type { AttendanceMonthRecord, MockDb, PersonRecord, PunchDirection, PunchSource, RegularisationRecord, SchoolRecord, ShiftRecord, StaffAttSettingsRecord, StaffPunchRecord, StaffRecord } from './db';
import { raiseRequest, registerAction } from './approvalService';
import { HttpError } from './http';
import { dayOfMs } from './attendanceService';
import { addLedger, balanceRow, categoryOf, leaveYearOn, personOf, reportingHeadOf, staffName, typeOf, activeNow } from './leaveService';
import { lockedOn, monthRecordOf } from './staffMonth';
import { logEvent, sendMessage } from './services';
import { departmentOfId, designationOf } from './staffService';

/**
 * Flow 13d staff attendance on the mock server: the settings and shifts, punches (app, offline, device file, manual, regularised), the status
 * of a day worked out when read (nothing is stored per day), the late rule, regularisation, waivers, the month lock and the payroll summary.
 * Rules are in src/domain/staffAttendance.ts. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 4D and 4E.
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
export const istMinutes = (now: number): number => {
  const d = new Date(now + IST_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const istSeconds = (now: number): number => new Date(now + IST_MS).getUTCSeconds();

export interface SaX {
  db: MockDb;
  school: SchoolRecord;
  now: number;
  today: string;
}

/* ---------- settings and shifts ---------- */

/** The settings of a school, created with the starter values the first time they are read. Attendance is kept from that day. */
export function settingsOf(db: MockDb, school: SchoolRecord, today: string): StaffAttSettingsRecord {
  let r = db.staffAttSettings.find((x) => x.schoolId === school.id);
  if (!r) {
    r = { schoolId: school.id, facts: { ...DEFAULT_SETTINGS, appPunch: { ...DEFAULT_SETTINGS.appPunch } }, startsOn: today, saved: false, updatedBy: 'Campusly', updatedAt: Date.now() };
    db.staffAttSettings.push(r);
  }
  return r;
}

/** Settings and the two starter shifts exist for the school. */
export function ensureStaffAtt(db: MockDb, school: SchoolRecord, today: string): StaffAttSettingsRecord {
  const set = settingsOf(db, school, today);
  if (!db.shifts.some((s) => s.schoolId === school.id)) {
    for (const t of STARTER_SHIFTS) db.shifts.push({ id: id('shf'), schoolId: school.id, name: t.name, category: t.category, staffIds: [], facts: { ...t.facts }, late: { ...t.late }, effectiveFrom: set.startsOn, createdAt: Date.now() });
  }
  return set;
}

/** The shift in force for a person on a date: a shift naming them, else the one for their category; the latest effective date wins (R43). */
export function shiftFor(db: MockDb, st: StaffRecord, date: string): ShiftRecord | null {
  const cat = categoryOf(db, st);
  const live = db.shifts.filter((s) => s.schoolId === st.schoolId && s.effectiveFrom <= date).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.createdAt - a.createdAt);
  return live.find((s) => s.staffIds.includes(st.id)) ?? live.find((s) => s.category === cat && s.staffIds.length === 0) ?? live.find((s) => s.category === cat) ?? null;
}

/* ---------- the calendar and who is expected ---------- */

export interface CalKind {
  kind: 'working' | 'off' | 'holiday' | 'none';
  note: string | null;
}

export function calendarKind(db: MockDb, schoolId: string, date: string): CalKind {
  const y = leaveYearOn(db, schoolId, date);
  if (!y) return { kind: 'none', note: null };
  const k = dayKindOf(date, y.workingDays, y.saturdayRule);
  if (k.kind !== 'working') return { kind: 'off', note: k.label };
  const h = db.holidays.find((x) => x.yearId === y.id && x.date === date);
  return h ? { kind: 'holiday', note: h.name } : { kind: 'working', note: k.half ? 'Half-day Saturday' : null };
}

/** A person is expected on a date when they had joined and had not left. */
export function expectedOn(st: StaffRecord, date: string): boolean {
  if (st.joiningDate > date) return false;
  if (st.status === 'left') return date <= (st.lastWorkingDay ?? st.leftOn ?? date);
  return !st.lastWorkingDay || date <= st.lastWorkingDay;
}

export const staffOfSchool = (db: MockDb, schoolId: string): StaffRecord[] => db.staff.filter((s) => s.schoolId === schoolId);
export const staffOf = (db: MockDb, personId: string, schoolId: string): StaffRecord | undefined => db.staff.find((s) => s.personId === personId && s.schoolId === schoolId);

/** HR Executives of the school today (people). */
export const hrPeople = (db: MockDb, schoolId: string, today: string): string[] => [
  ...new Set(db.assignments.filter((a) => a.roleKey === 'hr_executive' && a.schoolId === schoolId && activeNow(a, today)).map((a) => a.personId)),
];

/* ---------- punches ---------- */

export type PunchIndex = Map<string, StaffPunchRecord[]>;
const keyOf = (staffId: string, date: string): string => `${staffId}|${date}`;

/** Punches of a school grouped by person and date (a range and one person can narrow it). */
export function indexPunches(db: MockDb, schoolId: string, from?: string, to?: string, staffId?: string): PunchIndex {
  const ix: PunchIndex = new Map();
  for (const p of db.staffPunches) {
    if (p.schoolId !== schoolId || !p.staffId || (staffId && p.staffId !== staffId) || (from && p.date < from) || (to && p.date > to)) continue;
    const k = keyOf(p.staffId, p.date);
    const list = ix.get(k);
    if (list) list.push(p);
    else ix.set(k, [p]);
  }
  return ix;
}

const at = (p: StaffPunchRecord): number => p.minutes * 60 + p.seconds;
export const punchesOn = (ix: PunchIndex, staffId: string, date: string): StaffPunchRecord[] => (ix.get(keyOf(staffId, date)) ?? []).slice().sort((a, b) => at(a) - at(b));
/** Punches that count: not waiting for review and not rejected. */
export const countedOn = (ix: PunchIndex, staffId: string, date: string): StaffPunchRecord[] => punchesOn(ix, staffId, date).filter((p) => p.review === 'none' || p.review === 'accepted');

/* ---------- leave of a day ---------- */

export interface LeaveFacts {
  leave: DayLeave;
  code: string | null;
  lwp: boolean;
}

export function leaveOf(db: MockDb, st: StaffRecord, date: string): LeaveFacts {
  let full: DayLeave['full'] = null;
  let half: DayLeave['half'] = null;
  let pending = false;
  let code: string | null = null;
  let lwp = false;
  for (const a of db.leaveApplications) {
    if (a.staffId !== st.id || (a.status !== 'Approved' && a.status !== 'Pending') || a.from > date || (a.endedOn ?? a.to) < date) continue;
    for (const p of a.parts) {
      if (p.from > date || p.to < date) continue;
      if (a.status === 'Pending') {
        pending = true;
        continue;
      }
      const t = typeOf(db, a.schoolId, p.typeCode);
      if (p.half === 'none') {
        full = { code: p.typeCode, onDuty: t?.kind === 'On duty' };
        code = p.typeCode;
        lwp = t?.kind === 'Without pay';
      } else {
        half = { code: p.typeCode };
        code = code ?? p.typeCode;
      }
    }
  }
  return { leave: full || half || pending ? { full, half, pending } : NO_LEAVE, code, lwp };
}

/* ---------- the status of a day ---------- */

export interface DayEval {
  date: string;
  kind: 'working' | 'off' | 'holiday' | 'before' | 'future' | 'none';
  note: string | null;
  res: DayResult;
  shift: ShiftRecord | null;
  leaveCode: string | null;
  lwp: boolean;
  absentMarked: boolean;
  waived: boolean;
  punches: StaffPunchRecord[];
  reviewCount: number;
}

const EMPTY_RES: DayResult = { status: null, lateMin: 0, earlyOutMin: 0, hours: 0, inMin: null, outMin: null, leaveFraction: 0, flags: [] };

export function waivedKeys(db: MockDb, schoolId: string): Set<string> {
  const out = new Set<string>();
  for (const w of db.lateWaivers) if (w.schoolId === schoolId && w.status === 'Approved') for (const m of w.marks) out.add(keyOf(m.staffId, m.date));
  return out;
}

export function evalDay(x: SaX, ix: PunchIndex, waived: Set<string>, st: StaffRecord, date: string): DayEval {
  const { db } = x;
  const set = settingsOf(db, x.school, x.today);
  const shift = shiftFor(db, st, date);
  const base: DayEval = { date, kind: 'none', note: null, res: EMPTY_RES, shift, leaveCode: null, lwp: false, absentMarked: false, waived: false, punches: [], reviewCount: 0 };
  if (date < set.startsOn) return { ...base, kind: 'before' };
  if (!expectedOn(st, date)) return base;
  const cal = calendarKind(db, st.schoolId, date);
  if (cal.kind === 'none') return base;
  const all = punchesOn(ix, st.id, date);
  const counted = countedOn(ix, st.id, date);
  const reviewCount = all.filter((p) => p.review === 'needs_review').length;
  if (date > x.today) return { ...base, kind: 'future', note: cal.note };
  const lf = leaveOf(db, st, date);
  const absentMarked = db.staffAbsentMarks.some((m) => m.schoolId === st.schoolId && m.staffId === st.id && m.date === date && !m.undoneAt);
  const res = dayStatus({
    shift: shift?.facts ?? null,
    punches: counted.map((p) => p.minutes),
    kind: cal.kind === 'working' ? 'working' : 'off',
    leave: lf.leave,
    absentMark: absentMarked,
    isToday: date === x.today,
    isFuture: false,
    nowMin: istMinutes(x.now),
    punchOutRequired: set.facts.punchOutRequired,
  });
  const flags: DayFlag[] = reviewCount > 0 ? [...res.flags, 'Needs review'] : res.flags;
  return { date, kind: cal.kind, note: cal.note, res: { ...res, flags }, shift, leaveCode: lf.code, lwp: lf.lwp, absentMarked, waived: waived.has(keyOf(st.id, date)), punches: all, reviewCount };
}

export function statusText(e: DayEval): string {
  const s = e.res.status;
  if (!s) return '';
  if (s === 'On leave') return e.leaveCode ? `On leave · ${e.leaveCode}` : 'On leave';
  if (s === 'On duty') return 'On duty';
  if (s === 'Late') return `Late ${e.res.lateMin} min`;
  if (s === 'Not yet') return 'Not in yet';
  if (s === 'No shift') return 'No shift: set one';
  if (s === 'Present' && e.res.leaveFraction === 0.5) return 'Present · half day leave';
  return s;
}

export const calendarCode = (e: DayEval): string => {
  if (e.kind === 'off') return 'WO';
  if (e.kind === 'holiday') return 'HO';
  return e.res.status ? REGISTER_CODES[e.res.status] : '';
};

export const sourceLabelOf = (e: DayEval): StaffPunchRecord['source'] | null => {
  const first = e.punches.find((p) => p.review === 'none' || p.review === 'accepted') ?? e.punches[0];
  return first?.source ?? null;
};

/* ---------- a month of a person ---------- */

export interface MonthTotals {
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  notPunched: number;
  leave: Map<string, number>;
  lwp: number;
  onDuty: number;
  lateMarks: number;
  lateDeductions: number;
  lateLwp: number;
}

export function monthEvals(x: SaX, ix: PunchIndex, waived: Set<string>, st: StaffRecord, month: string): DayEval[] {
  return eachDate(monthFirst(month), monthLast(month)).map((d) => evalDay(x, ix, waived, st, d));
}

export function totalsOf(x: SaX, st: StaffRecord, month: string, days: DayEval[]): MonthTotals {
  const t: MonthTotals = { present: 0, late: 0, halfDay: 0, absent: 0, notPunched: 0, leave: new Map(), lwp: 0, onDuty: 0, lateMarks: 0, lateDeductions: 0, lateLwp: 0 };
  for (const e of days) {
    const s = e.res.status;
    if (s === 'Present') t.present += 1 - e.res.leaveFraction * 0;
    else if (s === 'Late') {
      t.late += 1;
      if (!e.waived) t.lateMarks += 1;
    } else if (s === 'Half day') t.halfDay += 1;
    else if (s === 'Absent') t.absent += 1;
    else if (s === 'Not punched') t.notPunched += 1;
    else if (s === 'On duty') t.onDuty += 1;
    else if (s === 'On leave') {
      const code = e.leaveCode ?? 'LV';
      t.leave.set(code, (t.leave.get(code) ?? 0) + 1);
      if (e.lwp) t.lwp += 1;
    }
    if (e.res.leaveFraction === 0.5 && s !== 'On leave' && e.leaveCode) t.leave.set(e.leaveCode, (t.leave.get(e.leaveCode) ?? 0) + 0.5);
  }
  for (const d of x.db.lateDeductions) {
    if (d.staffId !== st.id || d.month !== month || d.restoredAt) continue;
    t.lateDeductions += 1;
    if (d.effect === 'lwp') t.lateLwp += 0.5;
  }
  return t;
}

/* ---------- messages ---------- */

export function tell(db: MockDb, personId: string | undefined, text: string): void {
  const p = personId ? personOf(db, personId) : undefined;
  if (p?.mobile) sendMessage('whatsapp', p.mobile, text);
}

/* ---------- the late rule (R42) ---------- */

/** Posts or takes back the late-rule deductions of a person's month so they match the late marks that count. */
export function syncLateRule(x: SaX, st: StaffRecord, month: string): void {
  const { db } = x;
  const last = monthLast(month) < x.today ? monthLast(month) : x.today;
  if (last < monthFirst(month)) return;
  const ix = indexPunches(db, st.schoolId, monthFirst(month), last, st.id);
  const waived = waivedKeys(db, st.schoolId);
  const days = eachDate(monthFirst(month), last).map((d) => evalDay(x, ix, waived, st, d));
  const marks = days.filter((e) => e.res.status === 'Late' && !e.waived).length;
  const shift = shiftFor(db, st, last);
  const rule = shift?.late ?? { count: 3, effect: 'count' as const };
  const due = lateDeductionsDue(marks, rule);
  const active = db.lateDeductions.filter((d) => d.staffId === st.id && d.month === month && !d.restoredAt).sort((a, b) => a.n - b.n);
  for (let n = active.length; n < due; n++) {
    const y = leaveYearOn(db, st.schoolId, last);
    const hasCl = rule.effect === 'half_cl' && !!y && balanceRow(db, st.id, 'CL', y.id).balance >= 0.5;
    const row = { id: id('ldd'), schoolId: st.schoolId, staffId: st.id, month, n: n + 1, effect: hasCl ? ('cl' as const) : ('lwp' as const), at: x.now };
    const rec = hasCl && y ? { ...row, ledgerId: addLedger(db, { schoolId: st.schoolId, staffId: st.id, typeCode: 'CL', yearId: y.id, kind: 'Used', days: -0.5, ref: `Late rule ${monthLabel(month)}`, reason: `Late marks reached ${rule.count} in ${monthLabel(month)}`, by: 'System', at: x.now, key: `late:${st.id}:${month}:${n + 1}` }).id } : row;
    db.lateDeductions.push(rec);
    const text = hasCl ? `Late mark number ${(n + 1) * rule.count} this month. Half day CL has been deducted as per school policy.` : `Late mark number ${(n + 1) * rule.count} this month. Half a day of salary will be deducted as per school policy.`;
    tell(db, st.personId, text);
    for (const hr of hrPeople(db, st.schoolId, x.today)) tell(db, hr, `${staffName(db, st)}: ${lateRuleText(marks, rule.effect, rule.count)}`);
    logEvent('staff_late_rule_applied', `${st.id} ${month} deduction ${n + 1}`);
  }
  for (const d of active.slice(due).reverse()) {
    d.restoredAt = x.now;
    if (d.ledgerId) {
      const led = db.leaveLedger.find((l) => l.id === d.ledgerId);
      if (led) addLedger(db, { schoolId: st.schoolId, staffId: st.id, typeCode: led.typeCode, yearId: led.yearId, kind: 'Restored', days: 0.5, ref: led.ref, reason: 'Restored: late marks waived', by: 'System', at: x.now, key: `late-restore:${d.id}` });
    }
    logEvent('staff_late_rule_restored', `${st.id} ${month} deduction ${d.n}`);
  }
}

/* ---------- recording punches ---------- */

export interface PunchInputRec {
  staffId: string | null;
  date: string;
  minutes: number;
  seconds: number;
  direction: PunchDirection;
  source: PunchSource;
  review?: StaffPunchRecord['review'];
  distanceM?: number;
  flags?: string[];
  enteredBy?: string;
  reason?: string;
  deviceId?: string;
  deviceUserId?: string;
  importId?: string;
  regularisationId?: string;
}

export function settingsFacts(db: MockDb, school: SchoolRecord, today: string) {
  return settingsOf(db, school, today).facts;
}

export function assertOpen(x: SaX, date: string): void {
  const set = settingsOf(x.db, x.school, x.today);
  if (lockedOn(x.db, x.school.id, date, x.today, set.facts.closeCutoffDay)) throw new HttpError(409, 'MONTH_LOCKED', MONTH_LOCKED_TEXT(monthOf(date)));
}

export function recordPunch(x: SaX, i: PunchInputRec): StaffPunchRecord {
  const p: StaffPunchRecord = {
    id: id('spn'),
    schoolId: x.school.id,
    staffId: i.staffId,
    date: i.date,
    minutes: i.minutes,
    seconds: i.seconds,
    direction: i.direction,
    source: i.source,
    review: i.review ?? 'none',
    receivedAt: x.now,
    ...(i.deviceId ? { deviceId: i.deviceId } : {}),
    ...(i.deviceUserId ? { deviceUserId: i.deviceUserId } : {}),
    ...(i.distanceM !== undefined ? { distanceM: i.distanceM } : {}),
    ...(i.flags && i.flags.length > 0 ? { flags: i.flags } : {}),
    ...(i.enteredBy ? { enteredBy: i.enteredBy } : {}),
    ...(i.reason ? { reason: i.reason } : {}),
    ...(i.importId ? { importId: i.importId } : {}),
    ...(i.regularisationId ? { regularisationId: i.regularisationId } : {}),
  };
  x.db.staffPunches.push(p);
  return p;
}

/** After punches changed for a person and a date: the late rule of the month is worked out again. */
export function afterChange(x: SaX, staffId: string, date: string): void {
  const st = x.db.staff.find((s) => s.id === staffId);
  if (st) syncLateRule(x, st, monthOf(date));
}

export interface SelfPunch {
  action: 'in' | 'out';
  phone: PhoneReading;
  phoneTime: number;
  confirm: boolean;
}

/** The person presses Punch in or Punch out in the app (R37). Returns the message and whether the punch waits for HR. */
export function selfPunch(x: SaX, st: StaffRecord, i: SelfPunch): { message: string; needsReview: boolean } {
  const { db } = x;
  const set = settingsOf(db, x.school, x.today);
  const cat = categoryOf(db, st);
  if (st.status === 'left' || !expectedOn(st, x.today)) throw new HttpError(403, 'NOT_ALLOWED', 'You cannot punch today.');
  if (!set.facts.appPunch[cat]) throw new HttpError(403, 'APP_PUNCH_OFF', "Your attendance comes from the school's device.");
  assertOpen(x, x.today);
  const check = checkPhone(i.phone, set.facts.radiusM);
  if (!check.ok) {
    if (check.code === 'LOCATION_FAKE') logEvent('staff_punch_fake_location', `${st.id} tried to punch with a fake location`, st.personId, 'failed');
    throw new HttpError(409, check.code, check.message);
  }
  const date = x.today;
  const mine = punchesOn(indexPunches(db, x.school.id, date, date, st.id), st.id, date).filter((p) => p.review !== 'rejected');
  const minutes = istMinutes(x.now);
  const seconds = istSeconds(x.now);
  const lastAt = mine.length > 0 ? at(mine[mine.length - 1] as StaffPunchRecord) : -1;
  if (i.action === 'in') {
    if (mine.length > 0) {
      const quick = at({ minutes, seconds } as StaffPunchRecord) - lastAt <= 60;
      if (quick && !i.confirm) throw new HttpError(409, 'CONFIRM_REPUNCH', 'You just punched in. Press again to confirm.');
      if (!quick) {
        const first = mine[0] as StaffPunchRecord;
        throw new HttpError(409, 'ALREADY_IN', `You punched in at ${minText(first.minutes)}.`);
      }
    }
  } else if (mine.length === 0) {
    throw new HttpError(409, 'NO_IN', 'Punch in first.');
  }
  const skew = Math.round((i.phoneTime - x.now) / 60_000);
  const flags = punchFlags(skew, 0);
  const p = recordPunch(x, { staffId: st.id, date, minutes, seconds, direction: i.action, source: 'app', ...(check.distanceM !== null ? { distanceM: check.distanceM } : {}), flags, review: flags.length > 0 ? 'needs_review' : 'none' });
  afterChange(x, st.id, date);
  logEvent('staff_punch', `${st.id} ${i.action} ${minText(p.minutes)}`, st.personId);
  const word = i.action === 'in' ? 'Punched in' : 'Punched out';
  if (flags.length > 0) return { message: `${word} at ${minText(p.minutes)}. Your phone clock is not right: HR will check this punch.`, needsReview: true };
  return { message: `${word} at ${minText(p.minutes)}.`, needsReview: false };
}

export interface OfflineItem {
  at: number;
  skewMin: number;
  direction: 'in' | 'out';
  phone: PhoneReading;
}

/** Punches kept on a phone with no network are sent now: they keep their time and are tagged Offline punch (R38). */
export function sendOffline(x: SaX, st: StaffRecord, items: OfflineItem[]): { saved: number; duplicates: number; needsReview: number; rejected: number } {
  const { db } = x;
  const set = settingsOf(db, x.school, x.today);
  const out = { saved: 0, duplicates: 0, needsReview: 0, rejected: 0 };
  if (!set.facts.appPunch[categoryOf(db, st)] || st.status === 'left') throw new HttpError(403, 'APP_PUNCH_OFF', "Your attendance comes from the school's device.");
  for (const it of items) {
    const date = dayOfMs(it.at);
    const check = checkPhone(it.phone, set.facts.radiusM);
    const locked = lockedOn(db, x.school.id, date, x.today, set.facts.closeCutoffDay);
    if (!check.ok || locked || date < set.startsOn || date > x.today) {
      out.rejected += 1;
      continue;
    }
    const minutes = istMinutes(it.at);
    const seconds = istSeconds(it.at);
    if (db.staffPunches.some((p) => p.staffId === st.id && p.date === date && p.minutes === minutes && p.seconds === seconds && p.source === 'offline')) {
      out.duplicates += 1;
      continue;
    }
    const ageDays = Math.floor((x.now - it.at) / 86_400_000);
    const flags = punchFlags(it.skewMin, ageDays);
    recordPunch(x, { staffId: st.id, date, minutes, seconds, direction: it.direction, source: 'offline', ...(check.ok && check.distanceM !== null ? { distanceM: check.distanceM } : {}), flags, review: flags.length > 0 ? 'needs_review' : 'none' });
    out.saved += 1;
    if (flags.length > 0) out.needsReview += 1;
    afterChange(x, st.id, date);
  }
  return out;
}

/* ---------- blockers and the month rows ---------- */

export interface Blocker {
  kind: BlockerKind;
  staffId: string | null;
  staffName: string;
  date: string;
}

export function blockersOf(x: SaX, month: string): Blocker[] {
  const { db } = x;
  const first = monthFirst(month);
  const last = monthLast(month) < x.today ? monthLast(month) : x.today;
  const out: Blocker[] = [];
  const ix = indexPunches(db, x.school.id, first, monthLast(month));
  const waived = waivedKeys(db, x.school.id);
  for (const st of staffOfSchool(db, x.school.id)) {
    if (last < first) break;
    for (const d of eachDate(first, last)) {
      const e = evalDay(x, ix, waived, st, d);
      if (e.res.status === 'Not punched') out.push({ kind: 'not_punched', staffId: st.id, staffName: staffName(db, st), date: d });
      if (e.res.flags.includes('Out missing')) out.push({ kind: 'out_missing', staffId: st.id, staffName: staffName(db, st), date: d });
    }
  }
  for (const p of db.staffPunches) {
    if (p.schoolId !== x.school.id || p.review !== 'needs_review' || monthOf(p.date) !== month) continue;
    const st = p.staffId ? db.staff.find((s) => s.id === p.staffId) : undefined;
    out.push({ kind: 'needs_review', staffId: p.staffId, staffName: st ? staffName(db, st) : `Device user ${p.deviceUserId ?? ''}`, date: p.date });
  }
  for (const a of db.leaveApplications) {
    if (a.schoolId !== x.school.id || a.status !== 'Pending' || a.to < first || a.from > monthLast(month)) continue;
    const st = db.staff.find((s) => s.id === a.staffId);
    out.push({ kind: 'leave_pending', staffId: a.staffId, staffName: st ? staffName(db, st) : a.staffId, date: a.from < first ? first : a.from });
  }
  for (const r of db.regularisations) {
    if (r.schoolId !== x.school.id || r.status !== 'Pending' || monthOf(r.date) !== month) continue;
    const st = db.staff.find((s) => s.id === r.staffId);
    out.push({ kind: 'regularisation_pending', staffId: r.staffId, staffName: st ? staffName(db, st) : r.staffId, date: r.date });
  }
  return out;
}

export function blockerCounts(list: Blocker[]): { kind: BlockerKind; label: string; count: number }[] {
  const m = new Map<BlockerKind, number>();
  for (const b of list) m.set(b.kind, (m.get(b.kind) ?? 0) + 1);
  return [...m.entries()].map(([kind, count]) => ({ kind, label: BLOCKER_LABELS[kind], count }));
}

/* ---------- regularisation (R46) ---------- */

const reqNo = (seq: number): string => `REQ-${String(seq).padStart(4, '0')}`;
export const regRequestNo = (db: MockDb, r: RegularisationRecord): string => {
  const q = db.approvalRequests.find((v) => v.id === r.requestId);
  return q ? reqNo(q.seq) : '';
};

export function usedRegularisations(db: MockDb, staffId: string, month: string): number {
  return db.regularisations.filter((r) => r.staffId === staffId && monthOf(r.date) === month && (r.status === 'Pending' || r.status === 'Approved')).length;
}

export interface RegInputRec {
  date: string;
  inTime: string | null;
  outTime: string | null;
  reason: string;
}

/** A missed-punch request: the approver is an HR Executive, else the reporting head; HR's own goes to the Principal (R46). */
export function raiseRegularisation(x: SaX, st: StaffRecord, maker: PersonRecord, i: RegInputRec): RegularisationRecord {
  const { db } = x;
  const set = settingsOf(db, x.school, x.today);
  const cal = calendarKind(db, st.schoolId, i.date);
  const p = regProblem({
    date: i.date,
    today: x.today,
    windowDays: set.facts.regWindowDays,
    usedThisMonth: usedRegularisations(db, st.id, monthOf(i.date)),
    limit: set.facts.regLimit,
    locked: lockedOn(db, st.schoolId, i.date, x.today, set.facts.closeCutoffDay),
    inTime: i.inTime,
    outTime: i.outTime,
    working: cal.kind === 'working' && expectedOn(st, i.date),
  });
  if (p) throw new HttpError(p.code === 'REG_LIMIT' || p.code === 'MONTH_LOCKED' ? 409 : 400, p.code, p.message, p.field ? { fields: { [p.field]: p.message } } : undefined);
  if (db.regularisations.some((r) => r.staffId === st.id && r.date === i.date && r.status === 'Pending')) throw new HttpError(409, 'REG_OPEN', 'You already sent a request for this day.');
  const hr = hrPeople(db, st.schoolId, x.today).filter((pid) => pid !== maker.id);
  let step: ChainStep;
  if (hrPeople(db, st.schoolId, x.today).length > 0) {
    step = hr.length > 0 ? { kind: 'reporting_head', personIds: hr, state: 'Waiting' } : { kind: 'principal', personIds: [], state: 'Waiting' };
  } else {
    const heads = reportingHeadOf(db, st, x.today).filter((pid) => pid !== maker.id);
    step = heads.length > 0 ? { kind: 'reporting_head', personIds: heads, state: 'Waiting' } : { kind: 'principal', personIds: [], state: 'Waiting' };
  }
  const rid = id('reg');
  const req = raiseRequest(
    db,
    {
      orgId: x.school.orgId,
      action: 'regularisation',
      schoolId: x.school.id,
      recordKind: 'regularisation',
      recordId: rid,
      amount: 0,
      title: `Missed punch, ${staffName(db, st)}, ${dateText(i.date)}`,
      detail: i.reason,
      maker,
      steps: [step],
    },
    x.now,
    x.today,
  );
  const rec: RegularisationRecord = { id: rid, schoolId: st.schoolId, staffId: st.id, personId: st.personId, date: i.date, inTime: i.inTime, outTime: i.outTime, reason: i.reason, requestId: req.id, status: 'Pending', createdAt: x.now };
  db.regularisations.push(rec);
  logEvent('staff_regularisation_raised', `${st.id} ${i.date} ${reqNo(req.seq)}`, maker.id);
  return rec;
}

registerAction('regularisation', {
  apply(db, req, now, actor) {
    const r = db.regularisations.find((v) => v.id === req.recordId);
    if (!r) throw new HttpError(409, 'NOT_FOUND', 'This request no longer exists.');
    const school = db.schools.find((s) => s.id === r.schoolId);
    if (!school) throw new HttpError(409, 'NOT_FOUND', 'This school no longer exists.');
    const today = dayOfMs(now);
    const x: SaX = { db, school, now, today };
    assertOpen(x, r.date);
    for (const [time, dir] of [[r.inTime, 'in'], [r.outTime, 'out']] as const) {
      if (!time) continue;
      recordPunch(x, { staffId: r.staffId, date: r.date, minutes: toMin(time), seconds: 0, direction: dir, source: 'regularised', enteredBy: actor.name, reason: r.reason, regularisationId: r.id });
    }
    r.status = 'Approved';
    r.decidedAt = now;
    afterChange(x, r.staffId, r.date);
    tell(db, r.personId, `Your missed punch for ${dateText(r.date)} is approved.`);
    logEvent('staff_regularisation_approved', `${r.staffId} ${r.date}`, actor.id);
  },
  closed(db, req, kind, now) {
    const r = db.regularisations.find((v) => v.id === req.recordId);
    if (!r) return;
    r.status = kind === 'Rejected' ? 'Rejected' : 'Withdrawn';
    r.decidedAt = now;
    if (kind === 'Rejected') tell(db, r.personId, `Your missed punch for ${dateText(r.date)} is rejected.`);
  },
});

/* ---------- late-mark waiver (3l) ---------- */

/** The late marks in a range that no waiver covers yet. */
export function lateMarksIn(x: SaX, staffId: string | null, from: string, to: string): { staffId: string; staffName: string; date: string }[] {
  const { db } = x;
  const last = to > x.today ? x.today : to;
  const ix = indexPunches(db, x.school.id, from, last, staffId ?? undefined);
  const waived = waivedKeys(db, x.school.id);
  const pendingKeys = new Set<string>();
  for (const w of db.lateWaivers) if (w.schoolId === x.school.id && w.status === 'Pending') for (const m of w.marks) pendingKeys.add(keyOf(m.staffId, m.date));
  const out: { staffId: string; staffName: string; date: string }[] = [];
  for (const st of staffOfSchool(db, x.school.id)) {
    if (staffId && st.id !== staffId) continue;
    for (const d of eachDate(from, last)) {
      const e = evalDay(x, ix, waived, st, d);
      if (e.res.status === 'Late' && !e.waived && !pendingKeys.has(keyOf(st.id, d))) out.push({ staffId: st.id, staffName: staffName(db, st), date: d });
    }
  }
  return out;
}

registerAction('late_waiver', {
  apply(db, req, now, actor) {
    const w = db.lateWaivers.find((v) => v.id === req.recordId);
    if (!w) throw new HttpError(409, 'NOT_FOUND', 'This waiver no longer exists.');
    const school = db.schools.find((s) => s.id === w.schoolId);
    if (!school) throw new HttpError(409, 'NOT_FOUND', 'This school no longer exists.');
    const x: SaX = { db, school, now, today: dayOfMs(now) };
    for (const m of w.marks) assertOpen(x, m.date);
    w.status = 'Approved';
    const pairs = new Set(w.marks.map((m) => `${m.staffId}|${monthOf(m.date)}`));
    for (const p of pairs) {
      const [sid, month] = p.split('|') as [string, string];
      const st = db.staff.find((s) => s.id === sid);
      if (st) syncLateRule(x, st, month);
    }
    logEvent('staff_late_waived', `${w.marks.length} marks, ${reqNo(req.seq)}`, actor.id);
    tell(db, db.people.find((p) => p.id === w.createdBy)?.id, `Late marks waived: ${w.marks.length} marks (${reqNo(req.seq)}).`);
  },
  closed(db, req, kind) {
    const w = db.lateWaivers.find((v) => v.id === req.recordId);
    if (w) w.status = kind === 'Rejected' ? 'Rejected' : 'Withdrawn';
  },
});

/* ---------- the month lock and its reopening (R45) ---------- */

export function monthOfRecord(db: MockDb, schoolId: string, month: string): AttendanceMonthRecord {
  let r = monthRecordOf(db, schoolId, month);
  if (!r) {
    r = { id: id('atm'), schoolId, month, status: 'Open', keepOpen: false, reopenedCount: 0 };
    db.attendanceMonths.push(r);
  }
  return r;
}

registerAction('attendance_reopen', {
  apply(db, req, now, actor) {
    const m = db.attendanceMonths.find((v) => v.id === req.recordId);
    if (!m) throw new HttpError(409, 'NOT_FOUND', 'This month no longer exists.');
    m.status = 'Open';
    m.reopenedCount += 1;
    delete m.reopenRequestId;
    m.keepOpen = true;
    logEvent('staff_month_reopened', `${m.month} ${reqNo(req.seq)}`, actor.id);
    const school = db.schools.find((s) => s.id === m.schoolId);
    if (school) for (const hr of hrPeople(db, m.schoolId, dayOfMs(now))) tell(db, hr, `${monthLabel(m.month)} is open again for attendance.`);
  },
  closed(db, req) {
    const m = db.attendanceMonths.find((v) => v.id === req.recordId);
    if (m) delete m.reopenRequestId;
  },
});

/* ---------- the exports (section 6) ---------- */

export function payrollCsv(x: SaX, month: string): { csv: string; rows: number } {
  const { db } = x;
  const ix = indexPunches(db, x.school.id, monthFirst(month), monthLast(month));
  const waived = waivedKeys(db, x.school.id);
  const head = ['Employee code', 'Name', 'Designation', 'Department', 'Days in month', 'Paid days', 'Loss of pay days', 'Present', 'Late marks', 'Late-rule deductions', 'Half days', 'Absent', 'Not punched', 'On duty', 'Leave days', 'Leave without pay'];
  const lines = [head.join(',')];
  let n = 0;
  for (const st of staffOfSchool(db, x.school.id).sort((a, b) => a.id.localeCompare(b.id))) {
    const days = monthEvals(x, ix, waived, st, month);
    if (!days.some((d) => d.res.status)) continue;
    const t = totalsOf(x, st, month, days);
    const pay = payrollOf({ monthDays: daysInMonth(month), lwpLeave: t.lwp, absent: t.absent, lateLwp: t.lateLwp });
    const leave = [...t.leave.values()].reduce((a, b) => a + b, 0);
    lines.push([st.id, staffName(db, st), designationOf(db, st)?.name ?? '', departmentOfId(db, st.departmentId)?.name ?? '', daysInMonth(month), pay.paidDays, pay.lopDays, t.present, t.lateMarks, t.lateDeductions, t.halfDay, t.absent, t.notPunched, t.onDuty, leave, t.lwp].map(csvCell).join(','));
    n += 1;
  }
  return { csv: lines.join('\n'), rows: n };
}

export function registerCsv(x: SaX, month: string): { csv: string; rows: number } {
  const { db } = x;
  const dates = eachDate(monthFirst(month), monthLast(month));
  const ix = indexPunches(db, x.school.id, monthFirst(month), monthLast(month));
  const waived = waivedKeys(db, x.school.id);
  const lines = [['Employee code', 'Name', ...dates.map((d) => d.slice(8))].join(',')];
  let n = 0;
  for (const st of staffOfSchool(db, x.school.id).sort((a, b) => a.id.localeCompare(b.id))) {
    const evs = dates.map((d) => evalDay(x, ix, waived, st, d));
    if (!evs.some((e) => e.res.status)) continue;
    lines.push([st.id, staffName(db, st), ...evs.map((e) => (e.res.status === 'On leave' && e.leaveCode ? e.leaveCode : calendarCode(e)))].map(csvCell).join(','));
    n += 1;
  }
  return { csv: lines.join('\n'), rows: n };
}
