import { addDaysIso, eachDate } from '@/domain/academic';
import { id } from '@/lib/ids';
import { monthOf, prevMonth, toMin } from '@/domain/staffAttendance';
import type { MockDb, SchoolRecord, StaffRecord } from './db';
import { dayOf } from './collectionService';
import { awayOn, personOf } from './leaveService';
import { calendarKind, ensureStaffAtt, expectedOn, istMinutes, raiseRegularisation, recordPunch, settingsOf, shiftFor, staffOfSchool, syncLateRule, type SaX } from './staffAttendanceService';

/**
 * Demo data of flow 13d. Demo School Bopal keeps staff attendance from the 10th working day back, or from the last 3 working days of the
 * previous month when that is earlier, so the previous month can be closed in the demo (it is kept open on purpose: its cut-off day has
 * passed). Every staff member with a shift has punches on those days (biometric for the first twelve, app for the rest), a few Late and
 * Half day marks, one teacher with four Late marks (the late rule counts), one Out missing day, one punch waiting for review (phone clock
 * 12 minutes off), two punches of an unmapped device user, one missed-punch request waiting, Isha Menon with one Not punched day to
 * regularise and no punch today (so she can try Punch in), and today's punches up to the time of day.
 *
 * `catchUpStaffAttendance` keeps the demo school alive: when a new day has come, or time has passed today, the punches that the devices
 * and phones would have sent are added (once every 5 minutes at most). Only the demo school is touched; Isha is never punched for today.
 * The seed is kept small: browser storage is limited.
 */

const WINDOW_DAYS = 10;
const PREV_MONTH_DAYS = 3;
const BIOMETRIC_STAFF = 12;
const DEMO_SCHOOL = 'sch_bop';
const DEMO_MOBILE_ISHA = '9825050001';

/** A repeatable number from 0 to 999 for two keys (no random numbers, so the seed is the same every time). */
function pick(a: string, b: string): number {
  let h = 2166136261;
  for (const ch of `${a}|${b}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 1000;
}

interface Specials {
  late4?: string | undefined;
  isha?: string | undefined;
  reviewer?: string | undefined;
  regStaff?: string | undefined;
  outMissing?: string | undefined;
  ishaLateDays: string[];
  yesterday: string;
  outMissingDay: string;
  notPunchedDay: string;
}

interface Plan {
  inMin: number;
  outMin: number;
  roll: number;
}

/** When a person comes and leaves on a date, or null when no shift applies or they are away. */
function planOf(db: MockDb, st: StaffRecord, date: string, away: Map<string, string>, sp: Specials | null): Plan | null {
  const sh = shiftFor(db, st, date);
  if (!sh || !expectedOn(st, date) || away.has(st.personId)) return null;
  const rep = toMin(sh.facts.reportTime);
  const end = toMin(sh.facts.endTime);
  const roll = pick(st.id, date);
  let inMin = rep - 12 + (roll % 20);
  let outMin = end + (pick(date, st.id) % 25);
  const forceLate = !!sp && ((st.id === sp.late4 && roll % 2 === 0) || (st.id === sp.isha && sp.ishaLateDays.includes(date)));
  if (forceLate || (roll >= 940 && roll < 975)) inMin = rep + sh.facts.graceMin + 5 + (roll % 25);
  if (roll >= 975 && roll < 985) inMin = toMin(sh.facts.halfIfFirstAfter) + 20;
  if (outMin <= inMin) outMin = inMin + 360;
  return { inMin, outMin, roll };
}

interface Ctx {
  x: SaX;
  deviceId: string;
  deviceUserOf: Map<string, string>;
}

function punchOf(c: Ctx, st: StaffRecord, date: string, minutes: number, direction: 'in' | 'out', over: { flags?: string[]; review?: 'needs_review' } = {}): void {
  const uid = c.deviceUserOf.get(st.id);
  recordPunch(c.x, {
    staffId: st.id,
    date,
    minutes,
    seconds: pick(st.id + date, String(minutes)) % 60,
    direction,
    source: uid ? 'biometric' : 'app',
    ...(uid ? { deviceId: c.deviceId, deviceUserId: uid } : { distanceM: 10 + (pick(st.id, date) % 40) }),
    ...(over.flags ? { flags: over.flags } : {}),
    ...(over.review ? { review: over.review } : {}),
  });
}

/** Today, up to the time of day: a few have not come, the rest have punched in at their time and out once their shift is over. Isha is left to the person using the demo. */
function fillToday(c: Ctx, staff: StaffRecord[], ishaId: string | undefined): void {
  const { x } = c;
  const nowMin = istMinutes(x.now);
  if (calendarKind(x.db, x.school.id, x.today).kind !== 'working') return;
  const away = awayOn(x.db, x.school.id, x.today);
  const have = new Map<string, { ins: number; outs: number }>();
  for (const p of x.db.staffPunches) if (p.schoolId === x.school.id && p.date === x.today && p.staffId) have.set(p.staffId, { ins: (have.get(p.staffId)?.ins ?? 0) + (p.direction === 'out' ? 0 : 1), outs: (have.get(p.staffId)?.outs ?? 0) + (p.direction === 'out' ? 1 : 0) });
  for (const st of staff) {
    if (st.id === ishaId) continue;
    const plan = planOf(x.db, st, x.today, away, null);
    if (!plan || (plan.roll >= 930 && plan.roll < 960)) continue;
    const h = have.get(st.id) ?? { ins: 0, outs: 0 };
    if (h.ins === 0 && h.outs === 0) {
      if (plan.inMin > nowMin) continue;
      punchOf(c, st, x.today, plan.inMin, 'in');
      h.ins = 1;
    }
    if (h.outs === 0 && h.ins > 0 && plan.outMin <= nowMin) punchOf(c, st, x.today, plan.outMin, 'out');
  }
}

/** A whole working day for everybody who has no punch on it yet. */
function fillDay(c: Ctx, staff: StaffRecord[], date: string): void {
  const { x } = c;
  if (calendarKind(x.db, x.school.id, date).kind !== 'working') return;
  const away = awayOn(x.db, x.school.id, date);
  const done = new Set(x.db.staffPunches.filter((p) => p.schoolId === x.school.id && p.date === date && p.staffId).map((p) => p.staffId));
  for (const st of staff) {
    if (done.has(st.id)) continue;
    const plan = planOf(x.db, st, date, away, null);
    if (!plan) continue;
    punchOf(c, st, date, plan.inMin, 'in');
    punchOf(c, st, date, plan.outMin, 'out');
  }
}

/** Everybody of the school: `planOf` leaves out the days a person had not joined or had left. */
const demoStaff = (db: MockDb, school: SchoolRecord): StaffRecord[] => staffOfSchool(db, school.id);

export function seedStaffAttendance(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  if (!school) return;
  const today = dayOf(now);
  const everyone = demoStaff(db, school);
  const staff = everyone.filter((s) => s.status !== 'left' && expectedOn(s, today));
  if (staff.length === 0) return;

  // the last working days before today, back to 10 days and to the last 3 working days of the previous month
  const prev = prevMonth(monthOf(today));
  const days: string[] = [];
  let prevCount = 0;
  for (let d = addDaysIso(today, -1); (days.length < WINDOW_DAYS || prevCount < PREV_MONTH_DAYS) && d >= addDaysIso(today, -60); d = addDaysIso(d, -1)) {
    if (calendarKind(db, school.id, d).kind !== 'working') continue;
    days.unshift(d);
    if (monthOf(d) === prev) prevCount += 1;
  }
  if (days.length === 0) return;
  const first = days[0] as string;

  const set = settingsOf(db, school, today);
  set.startsOn = first;
  set.saved = true;
  set.updatedBy = 'Campusly';
  ensureStaffAtt(db, school, today);
  const x: SaX = { db, school, now, today };

  // one eSSL device at the gate; the first twelve staff are enrolled on it
  const deviceId = id('dev');
  db.devices.push({ id: deviceId, schoolId: school.id, name: 'Main gate', brand: 'eSSL', model: 'K30 Pro', serial: 'ESSL-BOP-0412', location: 'Main gate, ground floor', lastImportAt: now - 14 * 3_600_000, status: 'Active' });
  const ordered = [...staff].sort((a, b) => a.id.localeCompare(b.id));
  const deviceUserOf = new Map<string, string>();
  ordered.slice(0, BIOMETRIC_STAFF).forEach((st, i) => {
    const uid = String(101 + i);
    deviceUserOf.set(st.id, uid);
    db.deviceUsers.push({ id: id('dvu'), schoolId: school.id, deviceId, deviceUserId: uid, staffId: st.id });
  });
  const c: Ctx = { x, deviceId, deviceUserOf };

  const isha = db.people.find((p) => p.mobile === DEMO_MOBILE_ISHA);
  const ishaStaff = isha ? staff.find((s) => s.personId === isha.id) : undefined;
  const late4 = ordered.find((s) => s.id !== ishaStaff?.id && s.id !== ordered[0]?.id && shiftFor(db, s, today)?.category === 'Teaching');
  const outMissing = ordered.find((s) => s.id !== ishaStaff?.id && s.id !== late4?.id && !deviceUserOf.has(s.id));
  const reviewer = ordered.find((s) => s.id !== ishaStaff?.id && s.id !== late4?.id && s.id !== outMissing?.id && !deviceUserOf.has(s.id));
  const regStaff = ordered.find((s) => s.id !== ishaStaff?.id && s.id !== late4?.id && s.id !== outMissing?.id && s.id !== reviewer?.id && !deviceUserOf.has(s.id));
  const last = days.length;
  const sp: Specials = {
    late4: late4?.id,
    isha: ishaStaff?.id,
    reviewer: reviewer?.id,
    regStaff: regStaff?.id,
    outMissing: outMissing?.id,
    ishaLateDays: [days[last - 9] as string, days[last - 5] as string].filter(Boolean),
    yesterday: days[last - 1] as string,
    outMissingDay: days[Math.max(0, last - 2)] as string,
    notPunchedDay: days[Math.max(0, last - 4)] as string,
  };

  for (const date of days) {
    const away = awayOn(db, school.id, date);
    for (const st of everyone) {
      const plan = planOf(db, st, date, away, sp);
      if (!plan) continue;
      if (st.id === sp.isha && date === sp.notPunchedDay) continue;
      if (st.id === sp.reviewer && date === sp.yesterday) {
        punchOf(c, st, date, plan.inMin, 'in', { review: 'needs_review', flags: ['Clock differs more than 5 minutes'] });
        punchOf(c, st, date, plan.outMin, 'out');
        continue;
      }
      if (st.id === sp.regStaff && date === sp.outMissingDay) continue;
      punchOf(c, st, date, plan.inMin, 'in');
      if (st.id === sp.outMissing && date === sp.outMissingDay) continue;
      punchOf(c, st, date, plan.outMin, 'out');
    }
  }
  fillToday(c, everyone, sp.isha);

  // two punches of a device user nobody has mapped yet
  for (const m of [479, 842]) recordPunch(x, { staffId: null, date: sp.yesterday, minutes: m, seconds: 5, direction: 'unknown', source: 'biometric', deviceId, deviceUserId: '999' });
  db.punchImports.push({ id: id('pim'), schoolId: school.id, deviceId, fileName: 'gate-punches.csv', rows: ordered.length * 2, saved: ordered.length * 2 - 2, unmapped: 2, duplicates: 0, by: 'Campusly', at: now - 14 * 3_600_000 });

  // a missed-punch request waiting for HR
  const person = regStaff ? personOf(db, regStaff.personId) : undefined;
  if (regStaff && person) {
    try {
      raiseRegularisation(x, regStaff, person, { date: sp.outMissingDay, inTime: '07:25', outTime: '14:05', reason: 'Biometric did not read my finger in the morning' });
    } catch {
      // the day may be outside the window on a short month: the request is only demo data
    }
  }

  // late rule of every month in the window; the previous month is kept open so HR can close it in the demo
  const months = [...new Set([...days, today].map(monthOf))];
  for (const m of months) for (const st of everyone) syncLateRule(x, st, m);
  if (days.some((d) => monthOf(d) === prev)) db.attendanceMonths.push({ id: id('amn'), schoolId: school.id, month: prev, status: 'Open', keepOpen: true, reopenedCount: 0 });
  set.demoKey = demoKeyOf(today, now);
}

const demoKeyOf = (today: string, now: number): string => `${today}|${Math.floor(istMinutes(now) / 5)}`;

/**
 * The demo school keeps going without a clock: when a new day has come or minutes have passed, the punches of the devices and phones are
 * added (the same rule as the seed), at most once every 5 minutes. Other schools are never touched.
 */
export function catchUpStaffAttendance(x: SaX): void {
  const { db, school, today, now } = x;
  if (school.id !== DEMO_SCHOOL) return;
  const set = settingsOf(db, school, today);
  const key = demoKeyOf(today, now);
  if (!set.demoKey || set.demoKey === key) return;
  set.demoKey = key;
  const staff = demoStaff(db, school);
  const dev = db.devices.find((d) => d.schoolId === school.id);
  if (!dev || staff.length === 0) return;
  const deviceUserOf = new Map(db.deviceUsers.filter((u) => u.deviceId === dev.id).map((u) => [u.staffId, u.deviceUserId]));
  const c: Ctx = { x, deviceId: dev.id, deviceUserOf };
  const isha = db.people.find((p) => p.mobile === DEMO_MOBILE_ISHA);
  const ishaStaff = isha ? staff.find((s) => s.personId === isha.id) : undefined;
  let lastDate = set.startsOn;
  for (const p of db.staffPunches) if (p.schoolId === school.id && p.date < today && p.date > lastDate) lastDate = p.date;
  const touched = new Set<string>();
  for (const d of eachDate(addDaysIso(lastDate, 1), addDaysIso(today, -1))) {
    if (d < set.startsOn) continue;
    fillDay(c, staff, d);
    touched.add(monthOf(d));
  }
  const before = db.staffPunches.length;
  fillToday(c, staff, ishaStaff?.id);
  if (db.staffPunches.length > before || touched.size > 0) {
    touched.add(monthOf(today));
    for (const m of touched) for (const st of staff) syncLateRule(x, st, m);
  }
}
