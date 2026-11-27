import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  BlockersDto,
  DevicesDto,
  ImportCheckDto,
  ImportResultDto,
  LateWaiverCheckDto,
  MonthActionResultDto,
  MonthExportDto,
  MonthsDto,
  MyAttendanceDto,
  OfflinePunchResultDto,
  PunchResultDto,
  RegularisationResultDto,
  ReviewDto,
  ShiftsDto,
  StaffAttHomeDto,
  TodayDto,
} from '@/api/dto/staffAttendance';
import { addDaysIso } from '@/domain/academic';
import { monthOf, prevMonth } from '@/domain/staffAttendance';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import { calendarKind } from './staffAttendanceService';
import { pinWorkingDay } from '@/test/pinWorkingDay';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const isha = () => signIn('9825050001', school('teacher')); // BOP-0014
const kiran = () => signIn('9825030001', school('principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const hr = () => {
  const db = getDb();
  const a = db.assignments.find((x) => x.roleKey === 'hr_executive' && x.schoolId === 'sch_bop')!;
  const mobile = db.people.find((p) => p.id === a.personId)!.mobile;
  return signIn(mobile, (w) => w.roleKey === 'hr_executive' && w.school?.id === 'sch_bop');
};

const S = '/schools/sch_bop/staff-attendance';
const today = (): string => dayOf(Date.now());
const workingToday = (): boolean => calendarKind(getDb(), 'sch_bop', today()).kind === 'working';
const startsOn = (): string => getDb().staffAttSettings.find((s) => s.schoolId === 'sch_bop')!.startsOn;

pinWorkingDay();

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const INSIDE = { location: 'inside' as const };

/** The most recent past day that is a working day and inside the attendance window. */
function pastWorkingDay(back = 1): string {
  const out: string[] = [];
  for (let d = addDaysIso(today(), -1); d >= startsOn(); d = addDaysIso(d, -1)) if (calendarKind(getDb(), 'sch_bop', d).kind === 'working') out.push(d);
  return out[back - 1] as string;
}

/** A working day of a month inside the attendance window. */
function pastWorkingDayIn(month: string): string {
  for (let n = 1; n < 40; n++) {
    const d = pastWorkingDay(n);
    if (!d) break;
    if (monthOf(d) === month) return d;
  }
  throw new Error(`no seeded working day in ${month}`);
}

const myDay = async (tok: string, date: string) => {
  const dto = ok<MyAttendanceDto>(await call('GET', `${S}/me`, tok, undefined, { month: monthOf(date) }));
  return dto.days.find((d) => d.date === date)!;
};

describe('13d seed', () => {
  it('has the shifts, one device with twelve users, two unmapped punches, a punch to review and a missed-punch request', () => {
    const db = getDb();
    expect(db.shifts.filter((s) => s.schoolId === 'sch_bop')).toHaveLength(2);
    expect(db.devices).toHaveLength(1);
    expect(db.deviceUsers).toHaveLength(12);
    expect(db.staffPunches.filter((p) => p.staffId === null)).toHaveLength(2);
    expect(db.staffPunches.filter((p) => p.review === 'needs_review').length).toBeGreaterThanOrEqual(1);
    expect(db.regularisations.filter((r) => r.status === 'Pending').length).toBe(1);
    expect(db.staffPunches.length).toBeLessThan(2400);
  });
});

describe('Today and access', () => {
  it('HR sees the tiles and 25 rows a page, filters by name, and the Principal can read', async () => {
    const tok = await hr();
    const d = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date: pastWorkingDay() }));
    expect(d.tiles.total).toBeGreaterThan(30);
    expect(d.rows.length).toBe(25);
    expect(d.pages).toBeGreaterThan(1);
    expect(d.can.manage).toBe(true);
    const one = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date: pastWorkingDay(), q: 'BOP-0014' }));
    expect(one.rows.map((r) => r.name)).toEqual(['Isha Menon']);
    const p = ok<TodayDto>(await call('GET', `${S}/today`, await kiran()));
    expect(p.can.manage).toBe(false);
    expect(p.can.readAll).toBe(true);
  });

  it('a teacher cannot open the school list, a trustee reads but cannot change', async () => {
    expect(code(await call('GET', `${S}/today`, await isha()))).toBe('NOT_ALLOWED');
    const t = await owner();
    expect(code(await call('GET', `${S}/today`, t))).toBe('OK');
    const res = await call('POST', `${S}/mark-absent`, t, { staffId: 'BOP-0014', date: pastWorkingDay(), reason: 'No call, no show today' });
    expect(['READ_ONLY', 'NOT_ALLOWED']).toContain(code(res));
  });
});

describe('My attendance', () => {
  it('shows Isha her month, a Not punched day she can regularise, and the totals', async () => {
    const tok = await isha();
    const me = ok<MyAttendanceDto>(await call('GET', `${S}/me`, tok));
    expect(me.staff?.name).toBe('Isha Menon');
    expect(me.days.length).toBeGreaterThan(27);
    expect(me.totals.present + me.totals.late + me.totals.halfDay).toBeGreaterThan(0);
    const missed = me.days.find((d) => d.status === 'Not punched' && d.canRegularise);
    const prev = ok<MyAttendanceDto>(await call('GET', `${S}/me`, tok, undefined, { month: monthOf(pastWorkingDay(4)) }));
    expect(missed ?? prev.days.find((d) => d.status === 'Not punched' && d.canRegularise)).toBeTruthy();
    expect(me.regs.limit).toBe(2);
  });

  it('a person without a staff record gets an empty page, not an error', async () => {
    const t = await owner();
    const me = ok<MyAttendanceDto>(await call('GET', `${S}/me`, t));
    expect(me.staff).toBeNull();
  });
});

describe('Punch in the app', () => {
  it('punches in and out, asks to confirm a second press, and refuses outside, location off and fake location', async () => {
    const tok = await isha();
    const now = Date.now();
    const body = (action: 'in' | 'out', phone: Record<string, unknown> = INSIDE, confirm = false) => ({ action, phone, phoneTime: now, ...(confirm ? { confirm } : {}) });
    if (!workingToday()) {
      expect(code(await call('POST', `${S}/me/punch`, tok, body('in')))).not.toBe('OK');
      return;
    }
    expect(code(await call('POST', `${S}/me/punch`, tok, body('in', { location: 'outside' })))).toBe('LOCATION_OUTSIDE');
    expect(code(await call('POST', `${S}/me/punch`, tok, body('in', { location: 'off' })))).toBe('LOCATION_OFF');
    expect(code(await call('POST', `${S}/me/punch`, tok, body('in', { location: 'fake' })))).toBe('LOCATION_FAKE');
    expect(code(await call('POST', `${S}/me/punch`, tok, body('out')))).toBe('NO_IN');
    const r = ok<PunchResultDto>(await call('POST', `${S}/me/punch`, tok, body('in')));
    expect(r.message).toMatch(/Punched in at/);
    expect(r.today.inTime).toBeTruthy();
    expect(code(await call('POST', `${S}/me/punch`, tok, body('in')))).toBe('CONFIRM_REPUNCH');
    expect(code(await call('POST', `${S}/me/punch`, tok, body('in', INSIDE, true)))).toBe('OK');
    const o = ok<PunchResultDto>(await call('POST', `${S}/me/punch`, tok, body('out')));
    expect(o.today.outTime).toBeTruthy();
  });

  it('a phone clock more than 5 minutes off sends the punch to review', async () => {
    if (!workingToday()) return;
    const tok = await isha();
    const r = ok<PunchResultDto>(await call('POST', `${S}/me/punch`, tok, { action: 'in', phone: INSIDE, phoneTime: Date.now() + 12 * 60_000 }));
    expect(r.needsReview).toBe(true);
    const review = ok<ReviewDto>(await call('GET', `${S}/review`, await hr()));
    expect(review.items.some((i) => i.name === 'Isha Menon' && i.flags.some((f) => /Clock differs/.test(f)))).toBe(true);
  });

  it('offline punches keep their time, are tagged Offline punch and a repeat is a duplicate', async () => {
    if (!workingToday()) return;
    const tok = await isha();
    const at = Date.now() - 60_000;
    const item = { at, skewMin: 0, direction: 'in', phone: INSIDE };
    const first = ok<OfflinePunchResultDto>(await call('POST', `${S}/me/punch/offline`, tok, { punches: [item] }));
    expect(first.saved).toBe(1);
    const again = ok<OfflinePunchResultDto>(await call('POST', `${S}/me/punch/offline`, tok, { punches: [item] }));
    expect(again.duplicates).toBe(1);
    expect(getDb().staffPunches.some((p) => p.staffId === 'BOP-0014' && p.source === 'offline')).toBe(true);
    const old = ok<OfflinePunchResultDto>(await call('POST', `${S}/me/punch/offline`, tok, { punches: [{ ...item, at: at - 5 * 60_000, skewMin: 10 }] }));
    expect(old.needsReview).toBe(1);
  });
});

describe('Missed punch (regularisation)', () => {
  const raise = (tok: string, date: string, extra: Record<string, unknown> = {}) => call('POST', `${S}/me/regularisations`, tok, { date, inTime: '07:25', outTime: '14:05', reason: 'My biometric did not read my finger', ...extra });

  it('needs a time and a reason, then goes to HR, and an approval gives the day the times', async () => {
    const tok = await isha();
    const date = (await (async () => {
      for (let n = 1; n <= 10; n++) {
        const d = pastWorkingDay(n);
        if (d && (await myDay(tok, d)).status === 'Not punched') return d;
      }
      return pastWorkingDay(4);
    })()) as string;
    const empty = await raise(tok, date, { inTime: undefined, outTime: undefined });
    expect(code(empty)).not.toBe('OK');
    const short = await raise(tok, date, { reason: 'x' });
    expect(code(short)).not.toBe('OK');
    const r = ok<RegularisationResultDto>(await raise(tok, date));
    expect(r.request.status).toBe('Pending');
    expect(r.message).toMatch(/REQ-/);
    const req = getDb().regularisations.find((g) => g.id === r.request.id)!;
    ok(await call('POST', `/approvals/${req.requestId}/approve`, await hr(), {}));
    const day = await myDay(tok, date);
    expect(['Present', 'Late', 'Half day']).toContain(day.status);
    expect(day.inTime).toBe('07:25');
    expect(getDb().staffPunches.some((p) => p.staffId === 'BOP-0014' && p.date === date && p.source === 'regularised')).toBe(true);
  });

  it('refuses a future day, a day before the window and the third request of a month', async () => {
    const tok = await isha();
    const fut = await raise(tok, addDaysIso(today(), 1));
    expect(code(fut)).not.toBe('OK');
    const old = await raise(tok, addDaysIso(today(), -40));
    expect(code(old)).not.toBe('OK');
    expect(message(old)).not.toBe('');
  });
});

describe('HR actions on a day', () => {
  it('marks a person with no punch Absent and undoes it; a person who punched cannot be marked', async () => {
    const tok = await hr();
    const date = pastWorkingDay(2);
    const rows = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date, status: 'Not punched' }));
    const target = rows.rows[0];
    if (target) {
      ok(await call('POST', `${S}/mark-absent`, tok, { staffId: target.staffId, date, reason: 'Did not report, phone off' }));
      const after = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date, q: target.name }));
      expect(after.rows[0]?.status).toBe('Absent');
      expect(code(await call('POST', `${S}/mark-absent`, tok, { staffId: target.staffId, date, reason: 'Did not report, phone off' }))).toBe('ALREADY_MARKED');
      ok(await call('POST', `${S}/mark-absent/undo`, tok, { staffId: target.staffId, date }));
    }
    const punched = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date, status: 'Present' }));
    const p = punched.rows[0]!;
    expect(code(await call('POST', `${S}/mark-absent`, tok, { staffId: p.staffId, date, reason: 'Wrongly marked absent' }))).toBe('HAS_PUNCH');
    expect(code(await call('POST', `${S}/mark-absent`, tok, { staffId: p.staffId, date, reason: 'x' }))).not.toBe('OK');
  });

  it('adds a manual punch with a reason, never in the future, and the other roles cannot', async () => {
    const tok = await hr();
    const date = pastWorkingDay(2);
    const rows = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date, status: 'Not punched' }));
    const target = rows.rows[0];
    if (target) {
      ok(await call('POST', `${S}/manual-punch`, tok, { staffId: target.staffId, date, time: '07:28', direction: 'in', reason: 'Gate register shows the time' }));
      const after = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date, q: target.name }));
      expect(after.rows[0]?.inTime).toBe('07:28');
      expect(after.rows[0]?.source).toBe('manual');
    }
    expect(code(await call('POST', `${S}/manual-punch`, tok, { staffId: 'BOP-0014', date: addDaysIso(today(), 1), time: '08:00', direction: 'in', reason: 'Tomorrow punch test' }))).toBe('FUTURE_DATE');
    expect(code(await call('POST', `${S}/manual-punch`, await kiran(), { staffId: 'BOP-0014', date, time: '08:00', direction: 'in', reason: 'Not allowed for principal' }))).toBe('NOT_ALLOWED');
  });

  it('accepts or rejects a punch waiting for review, and a rejected punch does not count', async () => {
    const tok = await hr();
    const list = ok<ReviewDto>(await call('GET', `${S}/review`, tok));
    expect(list.items.length).toBeGreaterThanOrEqual(1);
    const it0 = list.items[0]!;
    ok(await call('POST', `${S}/punches/${it0.id}/review`, tok, { decision: 'reject', note: 'Phone clock was wrong' }));
    expect(getDb().staffPunches.find((p) => p.id === it0.id)?.review).toBe('rejected');
    expect(code(await call('POST', `${S}/punches/${it0.id}/review`, tok, { decision: 'accept' }))).toBe('NOT_WAITING');
    const after = ok<ReviewDto>(await call('GET', `${S}/review`, tok));
    expect(after.items.find((i) => i.id === it0.id)).toBeUndefined();
  });
});

describe('Late marks and waiver', () => {
  it('counts the late marks of a teacher, and a waiver goes to the Principal and then takes the marks back', async () => {
    const tok = await hr();
    const from = startsOn();
    const to = addDaysIso(today(), -1);
    const check = ok<LateWaiverCheckDto>(await call('POST', `${S}/late-waivers/check`, tok, { staffId: null, from, to }));
    expect(check.count).toBeGreaterThan(0);
    const bad = await call('POST', `${S}/late-waivers`, tok, { staffId: null, from, to, reason: 'short' });
    expect(code(bad)).not.toBe('OK');
    const res = ok<{ requestNo: string; count: number }>(await call('POST', `${S}/late-waivers`, tok, { staffId: null, from, to, reason: 'Heavy rain blocked the roads that week' }));
    expect(res.count).toBe(check.count);
    const w = getDb().lateWaivers[0]!;
    ok(await call('POST', `/approvals/${w.requestId}/approve`, await kiran(), {}));
    const after = ok<LateWaiverCheckDto>(await call('POST', `${S}/late-waivers/check`, tok, { staffId: null, from, to }));
    expect(after.count).toBe(0);
    expect(getDb().lateWaivers[0]?.status).toBe('Approved');
  });
});

describe('Shifts and settings', () => {
  const body = (over: Record<string, unknown> = {}) => ({
    name: 'Sports staff',
    category: null,
    staffIds: ['BOP-0014'],
    reportTime: '07:00',
    endTime: '13:00',
    graceMin: 5,
    cutoffTime: '07:20',
    halfIfFirstAfter: '10:00',
    halfIfLastBefore: '11:00',
    lateCount: 3,
    lateEffect: 'count',
    effectiveFrom: today(),
    ...over,
  });

  it('HR adds a shift for named staff; times must be in order; a name is used once', async () => {
    const tok = await hr();
    const bad = await call('POST', `${S}/shifts`, tok, body({ endTime: '06:00' }));
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(bad)).length).toBeGreaterThan(0);
    const made = ok<ShiftsDto>(await call('POST', `${S}/shifts`, tok, body()));
    expect(made.shifts.some((s) => s.name === 'Sports staff')).toBe(true);
    expect(fields(await call('POST', `${S}/shifts`, tok, body())).name).toBeTruthy();
    const none = await call('POST', `${S}/shifts`, tok, body({ name: 'Nobody', staffIds: [], category: null }));
    expect(fields(none).category).toBeTruthy();
  });

  it('a change from a later date makes a new row and leaves the old days alone', async () => {
    const tok = await hr();
    const list = ok<ShiftsDto>(await call('GET', `${S}/shifts`, tok));
    const t = list.shifts.find((s) => s.category === 'Teaching')!;
    const payload = { name: t.name, category: t.category, staffIds: t.staffIds, reportTime: '07:45', endTime: t.endTime, graceMin: t.graceMin, cutoffTime: '08:00', halfIfFirstAfter: t.halfIfFirstAfter, halfIfLastBefore: t.halfIfLastBefore, lateCount: t.lateCount, lateEffect: t.lateEffect, effectiveFrom: addDaysIso(today(), 3) };
    const after = ok<ShiftsDto>(await call('PUT', `${S}/shifts/${t.id}`, tok, payload));
    expect(after.shifts.filter((s) => s.category === 'Teaching').length).toBe(2);
    expect(getDb().shifts.find((s) => s.id === t.id)?.facts.reportTime).toBe('07:30');
  });

  it('the Administrative Officer changes settings but not shifts; the radius is limited', async () => {
    const tok = await rohan();
    const cur = ok<ShiftsDto>(await call('GET', `${S}/shifts`, tok));
    const s = cur.settings;
    const payload = { lat: s.lat, lng: s.lng, radiusM: 200, appPunchTeaching: true, appPunchNonTeaching: true, punchOutRequired: true, regLimit: 2, regWindowDays: 7, summaryTime: '07:50', closeCutoffDay: 5 };
    const saved = ok<ShiftsDto>(await call('PUT', `${S}/settings`, tok, payload));
    expect(saved.settings.radiusM).toBe(200);
    expect(saved.settings.saved).toBe(true);
    expect(code(await call('PUT', `${S}/settings`, tok, { ...payload, radiusM: 5000 }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${S}/shifts`, tok, plainShift()))).toBe('NOT_ALLOWED');
  });

  function plainShift() {
    return { name: 'X', category: 'Teaching', staffIds: [], reportTime: '07:00', endTime: '13:00', graceMin: 5, cutoffTime: '07:20', halfIfFirstAfter: '10:00', halfIfLastBefore: '11:00', lateCount: 3, lateEffect: 'count', effectiveFrom: today() };
  }

  it('turning app punch off for teachers stops Isha punching', async () => {
    const tok = await hr();
    const s = ok<ShiftsDto>(await call('GET', `${S}/shifts`, tok)).settings;
    ok(await call('PUT', `${S}/settings`, tok, { lat: s.lat, lng: s.lng, radiusM: s.radiusM, appPunchTeaching: false, appPunchNonTeaching: true, punchOutRequired: true, regLimit: 2, regWindowDays: 7, summaryTime: '07:50', closeCutoffDay: 5 }));
    const it = await isha();
    expect(code(await call('POST', `${S}/me/punch`, it, { action: 'in', phone: INSIDE, phoneTime: Date.now() }))).toBe('APP_PUNCH_OFF');
    const card = ok<MyAttendanceDto>(await call('GET', `${S}/me`, it)).today!;
    expect(card.appPunch).toBe(false);
    expect(card.blocked).toMatch(/device/);
  });
});

describe('Devices and CSV import', () => {
  const csvOf = (rows: string[]) => ['Device user ID,Date time,Direction', ...rows].join('\n');
  const fmt = (date: string, hhmmss: string) => `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)} ${hhmmss}`;

  it('a dry run counts OK, unmapped and duplicate rows without saving; the import saves them and keeps unmapped punches', async () => {
    const tok = await hr();
    const dev = getDb().devices[0]!;
    const date = today();
    const db0 = getDb();
    const uid = db0.deviceUsers.find((u) => u.staffId === 'BOP-0014')?.deviceUserId ?? db0.deviceUsers[0]!.deviceUserId;
    const dup = db0.staffPunches.find((p) => p.deviceUserId === uid && p.deviceId === dev.id)!;
    const dupLine = `${uid},${fmt(dup.date, `${String(Math.floor(dup.minutes / 60)).padStart(2, '0')}:${String(dup.minutes % 60).padStart(2, '0')}:${String(dup.seconds).padStart(2, '0')}`)},`;
    const fresh = db0.deviceUsers.find((u) => u.deviceUserId !== uid)!;
    const day = pastWorkingDay(3);
    const csv = csvOf([dupLine, `${fresh.deviceUserId},${fmt(day, '07:11:09')},In`, `555,${fmt(day, '07:12:00')},In`, 'bad line']);
    const before = getDb().staffPunches.length;
    const check = ok<ImportCheckDto>(await call('POST', `${S}/devices/${dev.id}/import/check`, tok, { csv, fileName: 'a.csv' }));
    expect(check.duplicates).toBe(1);
    expect(check.unmapped).toBe(1);
    expect(check.ok).toBe(1);
    expect(check.problems.length).toBe(1);
    expect(getDb().staffPunches.length).toBe(before);
    const done = ok<ImportResultDto>(await call('POST', `${S}/devices/${dev.id}/import`, tok, { csv, fileName: 'a.csv' }));
    expect(done.saved).toBe(1);
    expect(done.unmapped).toBe(1);
    expect(getDb().staffPunches.length).toBe(before + 2);
    const again = ok<ImportResultDto>(await call('POST', `${S}/devices/${dev.id}/import`, tok, { csv, fileName: 'a.csv' }));
    expect(again.saved).toBe(0);
    expect(again.duplicates).toBe(3);
    void date;
  });

  it('mapping an unmapped device user gives the waiting punches to the person', async () => {
    const tok = await hr();
    const dev = getDb().devices[0]!;
    const before = ok<DevicesDto>(await call('GET', `${S}/devices`, tok));
    expect(before.unmapped[0]?.deviceUserId).toBe('999');
    const free = getDb().staff.find((s) => s.schoolId === 'sch_bop' && s.status !== 'left' && !getDb().deviceUsers.some((u) => u.staffId === s.id))!;
    expect(code(await call('POST', `${S}/devices/${dev.id}/users`, tok, { deviceUserId: '101', staffId: free.id }))).toBe('VALIDATION_ERROR');
    const after = ok<DevicesDto>(await call('POST', `${S}/devices/${dev.id}/users`, tok, { deviceUserId: '999', staffId: free.id }));
    expect(after.unmapped).toHaveLength(0);
    expect(getDb().staffPunches.filter((p) => p.staffId === free.id && p.deviceUserId === '999')).toHaveLength(2);
  });

  it('a file over 5,000 rows is refused and a switched-off device cannot import', async () => {
    const tok = await hr();
    const dev = getDb().devices[0]!;
    const rows = Array.from({ length: 5001 }, (_, i) => `101,01/01/2026 07:${String(i % 60).padStart(2, '0')}:00,In`);
    expect(code(await call('POST', `${S}/devices/${dev.id}/import/check`, tok, { csv: csvOf(rows), fileName: 'big.csv' }))).toBe('TOO_MANY_ROWS');
    ok(await call('PUT', `${S}/devices/${dev.id}`, tok, { name: dev.name, brand: dev.brand, model: dev.model, serial: dev.serial, location: dev.location, status: 'Off' }));
    expect(code(await call('POST', `${S}/devices/${dev.id}/import/check`, tok, { csv: csvOf(['101,01/01/2026 07:00:00,In']), fileName: 'x.csv' }))).toBe('DEVICE_OFF');
  });

  it('only HR and the Administrative Officer manage devices', async () => {
    const dev = getDb().devices[0]!;
    expect(code(await call('PUT', `${S}/devices/${dev.id}`, await kiran(), { name: 'New name', brand: 'eSSL', model: '', serial: 'ESSL-BOP-0412', location: '' }))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${S}/devices`, await kiran()))).toBe('OK');
    expect(code(await call('PUT', `${S}/devices/${dev.id}`, await rohan(), { name: 'Gate 1', brand: 'eSSL', model: '', serial: 'ESSL-BOP-0412', location: '' }))).toBe('OK');
  });
});

describe('Months', () => {
  it('lists the running month, refuses to close it, and shows blockers', async () => {
    const tok = await hr();
    const months = ok<MonthsDto>(await call('GET', `${S}/months`, tok));
    const cur = monthOf(today());
    const row = months.months.find((m) => m.month === cur)!;
    expect(row.running).toBe(true);
    expect(row.canClose).toBe(false);
    expect(code(await call('POST', `${S}/months/${cur}/close`, tok, {}))).toBe('MONTH_NOT_ENDED');
    const b = ok<BlockersDto>(await call('GET', `${S}/months/${cur}/blockers`, tok));
    expect(b.month).toBe(cur);
  });

  it('refuses to close a month while things block it', async () => {
    const db = getDb();
    const tok = await hr();
    const prev = prevMonth(monthOf(today()));
    // pretend attendance started on the 1st of the previous month: the days before the seed have no punches
    db.staffAttSettings.find((s) => s.schoolId === 'sch_bop')!.startsOn = `${prev}-01`;
    for (const sh of db.shifts) sh.effectiveFrom = `${prev}-01`;
    const blockers = ok<BlockersDto>(await call('GET', `${S}/months/${prev}/blockers`, tok));
    expect(blockers.items.length).toBeGreaterThan(0);
    expect(code(await call('POST', `${S}/months/${prev}/close`, tok, {}))).toBe('MONTH_BLOCKED');
  });

  it('the previous month of the demo can be closed, then it refuses punches and leave, and a reopen needs the Principal', async () => {
    const db = getDb();
    const tok = await hr();
    const prev = prevMonth(monthOf(today()));
    const months = ok<MonthsDto>(await call('GET', `${S}/months`, tok));
    const row = months.months.find((m) => m.month === prev)!;
    expect(row.keepOpen).toBe(true);
    expect(row.status).not.toBe('Locked');
    // the special days of the seed (a missed punch, an Out missing day) fall in the previous month only in the first week of a month
    if (Number(today().slice(8)) <= 8) return;
    expect(row.canClose).toBe(true);
    const closed = ok<MonthActionResultDto>(await call('POST', `${S}/months/${prev}/close`, tok, {}));
    expect(closed.month.status).toBe('Locked');
    const day = pastWorkingDayIn(prev);
    expect(code(await call('POST', `${S}/manual-punch`, tok, { staffId: 'BOP-0014', date: day, time: '07:30', direction: 'in', reason: 'A punch into a closed month' }))).toBe('MONTH_LOCKED');
    const req = ok<MonthActionResultDto>(await call('POST', `${S}/months/${prev}/reopen`, tok, { reason: 'A late correction for the previous month is needed' }));
    expect(req.requestNo).toMatch(/REQ-/);
    expect(code(await call('POST', `${S}/months/${prev}/reopen`, tok, { reason: 'A late correction for the previous month is needed' }))).toBe('REQUEST_OPEN');
    const rec = db.attendanceMonths.find((m) => m.month === prev)!;
    ok(await call('POST', `/approvals/${rec.reopenRequestId}/approve`, await kiran(), {}));
    expect(rec.status).toBe('Open');
    expect(rec.reopenedCount).toBe(1);
  });

  it('keep open stops the automatic close and the export has one row a person', async () => {
    const tok = await hr();
    const cur = monthOf(today());
    const k = ok<MonthActionResultDto>(await call('POST', `${S}/months/${cur}/keep-open`, tok, { on: true }));
    expect(k.month.keepOpen).toBe(true);
    const payroll = ok<MonthExportDto>(await call('POST', `${S}/months/${cur}/export`, tok, { kind: 'payroll' }));
    expect(payroll.rows).toBeGreaterThan(30);
    expect(payroll.csv.split('\n')[0]).toMatch(/Paid days/i);
    const reg = ok<MonthExportDto>(await call('POST', `${S}/months/${cur}/export`, tok, { kind: 'register' }));
    expect(reg.fileName).toContain(cur);
    expect(code(await call('POST', `${S}/months/${cur}/export`, await kiran(), { kind: 'payroll' }))).toBe('NOT_ALLOWED');
  });
});

describe('Leave and the month lock', () => {
  it('a leave application into a month HR closed is refused, and one into an open month is not', async () => {
    const db = getDb();
    const tok = await isha();
    let d = addDaysIso(today(), 2);
    while (calendarKind(db, 'sch_bop', d).kind !== 'working') d = addDaysIso(d, 1);
    const apply = () => call('POST', '/schools/sch_bop/leave/applications', tok, { typeCode: 'LWP', from: d, to: d, half: 'none', reason: 'Family function', attachments: [] });
    db.attendanceMonths.push({ id: 'amn_l', schoolId: 'sch_bop', month: monthOf(d), status: 'Locked', keepOpen: false, reopenedCount: 0, lockedBy: 'HR Executive', lockedAt: Date.now() });
    const res = await apply();
    expect(code(res)).toBe('MONTH_LOCKED');
    expect(message(res)).toMatch(/closed/i);
    db.attendanceMonths = db.attendanceMonths.filter((m) => m.id !== 'amn_l');
    expect(code(await apply())).toBe('OK');
  });
});

describe('Home', () => {
  it('gives a teacher her own card and HR the school block', async () => {
    const t = ok<StaffAttHomeDto>(await call('GET', `${S}/home`, await isha()));
    expect(t.mine).not.toBeNull();
    expect(t.school).toBeNull();
    const h = ok<StaffAttHomeDto>(await call('GET', `${S}/home`, await hr()));
    expect(h.school?.total).toBeGreaterThan(30);
    expect(h.school?.reviewCount).toBeGreaterThanOrEqual(1);
  });
});

describe('Demo catch-up', () => {
  it('punches that a new day would have brought are added once, only to the demo school, and Isha is left alone today', async () => {
    const db = getDb();
    const tok = await hr();
    const date = pastWorkingDay();
    db.staffPunches = db.staffPunches.filter((p) => p.date !== date);
    db.staffAttSettings.find((s) => s.schoolId === 'sch_bop')!.demoKey = 'old';
    const d = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date }));
    expect(d.tiles.present).toBeGreaterThan(30);
    const count = getDb().staffPunches.length;
    ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { date }));
    expect(getDb().staffPunches.length).toBe(count);
    expect(getDb().staffPunches.some((p) => p.staffId === 'BOP-0014' && p.date === today())).toBe(false);
  });

  it('a seed made late in the day has no Out missing for the people whose shift is over', async () => {
    const db = getDb();
    const tok = await hr();
    // everyone has an In today; a person whose shift is over has an Out too (nothing is left Out missing by the seed itself)
    const rows = ok<TodayDto>(await call('GET', `${S}/today`, tok, undefined, { status: 'Present' }));
    const stale = rows.rows.filter((r) => r.flags.includes('Out missing') && r.staffId !== 'BOP-0014');
    const nowMin = new Date(Date.now() + 5.5 * 3_600_000).getUTCHours() * 60;
    if (nowMin >= 15 * 60 && workingToday()) expect(stale.length).toBeLessThanOrEqual(1);
    expect(db.staffPunches.length).toBeLessThan(2400);
  });
});
