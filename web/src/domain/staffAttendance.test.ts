import { describe, expect, it } from 'vitest';
import {
  autoLockDate,
  checkPhone,
  dayStatus,
  distanceM,
  lateDeductionsDue,
  monthLast,
  NO_LEAVE,
  parseDeviceCsv,
  payrollOf,
  punchFlags,
  regProblem,
  settingsProblems,
  shiftProblems,
  DEFAULT_SETTINGS,
  STARTER_SHIFTS,
  toMin,
  type DayInput,
  type ShiftFacts,
} from './staffAttendance';

const shift: ShiftFacts = STARTER_SHIFTS[0]!.facts; // 07:30 to 14:00, grace 10, cut-off 07:45, half 10:30 / 11:30
const base: DayInput = { shift, punches: [], kind: 'working', leave: NO_LEAVE, absentMark: false, isToday: false, isFuture: false, nowMin: 0, punchOutRequired: true };
const day = (over: Partial<DayInput>) => dayStatus({ ...base, ...over });
const m = (t: string): number => toMin(t);

describe('status of a working day (R40, R41)', () => {
  it('is Present up to the reporting time plus grace and Late after it, with the late minutes', () => {
    expect(day({ punches: [m('07:40'), m('14:05')] }).status).toBe('Present');
    const late = day({ punches: [m('07:41'), m('14:05')] });
    expect(late.status).toBe('Late');
    expect(late.lateMin).toBe(11);
  });

  it('is a Half day when the first punch is after 10:30 or the last is before 11:30', () => {
    expect(day({ punches: [m('10:31'), m('14:00')] }).status).toBe('Half day');
    expect(day({ punches: [m('07:30'), m('11:20')] }).status).toBe('Half day');
    expect(day({ punches: [m('07:30'), m('11:40')] }).status).toBe('Present');
  });

  it('keeps Present with Out missing when there is an In and no Out once the day is over', () => {
    const r = day({ punches: [m('07:35')] });
    expect(r.status).toBe('Present');
    expect(r.flags).toContain('Out missing');
    expect(day({ punches: [m('07:35')], isToday: true, nowMin: m('10:00') }).flags).toEqual([]);
    expect(day({ punches: [m('07:35')], isToday: true, nowMin: m('15:00') }).flags).toContain('Out missing');
  });

  it('is Not yet before the cut-off today, Not punched after it and for a past day, Absent when HR marked it', () => {
    expect(day({ isToday: true, nowMin: m('07:40') }).status).toBe('Not yet');
    expect(day({ isToday: true, nowMin: m('07:46') }).status).toBe('Not punched');
    expect(day({}).status).toBe('Not punched');
    expect(day({ absentMark: true }).status).toBe('Absent');
    expect(day({ absentMark: true, punches: [m('07:40'), m('14:00')] }).status).toBe('Present');
  });

  it('puts leave first: On leave, On duty, and Leave pending only while nobody punched', () => {
    expect(day({ leave: { full: { code: 'CL', onDuty: false }, half: null, pending: false } }).status).toBe('On leave');
    expect(day({ leave: { full: { code: 'OD', onDuty: true }, half: null, pending: false } }).status).toBe('On duty');
    expect(day({ leave: { full: { code: 'CL', onDuty: false }, half: null, pending: false }, punches: [m('08:00')] }).flags).toContain('Punched on leave');
    expect(day({ leave: { full: null, half: null, pending: true } }).status).toBe('Leave pending');
    expect(day({ leave: { full: null, half: null, pending: true }, punches: [m('07:35'), m('14:00')] }).status).toBe('Present');
  });

  it('stores a half-day leave next to a present half as Present with a fraction of 0.5', () => {
    const r = day({ leave: { full: null, half: { code: 'CL' }, pending: false }, punches: [m('07:50'), m('11:00')] });
    expect(r.status).toBe('Present');
    expect(r.leaveFraction).toBe(0.5);
  });

  it('shows nothing for a weekly off, a future day and a person with no shift; a punch on a holiday is flagged', () => {
    expect(day({ kind: 'off' }).status).toBeNull();
    expect(day({ kind: 'off', punches: [m('09:00')] }).flags).toEqual(['Worked on holiday']);
    expect(day({ isFuture: true }).status).toBeNull();
    expect(day({ shift: null }).status).toBe('No shift');
  });
});

describe('the late rule (R42) and payroll', () => {
  it('posts one deduction for each group of late marks, and none when the rule only counts', () => {
    expect(lateDeductionsDue(2, { count: 3, effect: 'half_cl' })).toBe(0);
    expect(lateDeductionsDue(3, { count: 3, effect: 'half_cl' })).toBe(1);
    expect(lateDeductionsDue(7, { count: 3, effect: 'half_lwp' })).toBe(2);
    expect(lateDeductionsDue(9, { count: 3, effect: 'count' })).toBe(0);
  });

  it('works out loss of pay and paid days: 2 LWP and 1 Absent in September is 27/30', () => {
    expect(payrollOf({ monthDays: 30, lwpLeave: 2, absent: 1, lateLwp: 0 })).toEqual({ lopDays: 3, paidDays: 27, text: '27/30' });
    expect(payrollOf({ monthDays: 30, lwpLeave: 0, absent: 0, lateLwp: 0.5 }).text).toBe('29.5/30');
  });
});

describe('the phone (R37, R38)', () => {
  it('allows a punch only inside the campus and says why otherwise', () => {
    expect(checkPhone({ location: 'inside' }, 150).ok).toBe(true);
    const out = checkPhone({ location: 'outside', distanceM: 420 }, 150);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.code).toBe('LOCATION_OUTSIDE');
      expect(out.message).toBe('You are about 420 m from the campus. Punch in works only inside the campus.');
    }
    expect(checkPhone({ location: 'off' }, 150)).toMatchObject({ ok: false, code: 'LOCATION_OFF', message: 'Turn on location to punch in.' });
    expect(checkPhone({ location: 'fake' }, 150)).toMatchObject({ ok: false, code: 'LOCATION_FAKE' });
  });

  it('measures a distance and flags a wrong clock or an old punch', () => {
    expect(distanceM(23.03, 72.465, 23.03, 72.465)).toBe(0);
    const d = distanceM(23.03, 72.465, 23.0338, 72.465);
    expect(d).toBeGreaterThan(400);
    expect(d).toBeLessThan(440);
    expect(punchFlags(4, 0)).toEqual([]);
    expect(punchFlags(6, 0)).toEqual(['Clock differs more than 5 minutes']);
    expect(punchFlags(0, 8)).toEqual(['Older than 7 days']);
  });
});

describe('missed punch (R46)', () => {
  const ok = { date: '2026-10-12', today: '2026-10-14', windowDays: 7, usedThisMonth: 0, limit: 2, locked: false, inTime: '09:30', outTime: null, working: true };
  it('accepts a request inside the window and refuses the others with the agreed words', () => {
    expect(regProblem(ok)).toBeNull();
    expect(regProblem({ ...ok, inTime: null })?.code).toBe('REG_EMPTY');
    expect(regProblem({ ...ok, inTime: '10:00', outTime: '09:00' })?.code).toBe('REG_ORDER');
    expect(regProblem({ ...ok, date: '2026-10-20' })?.code).toBe('REG_FUTURE');
    expect(regProblem({ ...ok, date: '2026-10-01' })?.code).toBe('REG_WINDOW');
    expect(regProblem({ ...ok, locked: true })?.code).toBe('MONTH_LOCKED');
    expect(regProblem({ ...ok, working: false })?.code).toBe('REG_NOT_WORKING');
    expect(regProblem({ ...ok, usedThisMonth: 2 })?.message).toBe('You have used both regularisations for this month. Ask HR.');
  });
});

describe('shifts, settings and months', () => {
  it('checks a shift: the order of the times and the grace', () => {
    expect(shiftProblems({ name: 'Day', ...shift })).toEqual({});
    expect(shiftProblems({ name: 'Day', ...shift, reportTime: '15:00' })).toHaveProperty('reportTime');
    expect(shiftProblems({ name: 'Day', ...shift, cutoffTime: '07:30' })).toHaveProperty('cutoffTime');
    expect(shiftProblems({ name: 'Day', ...shift, graceMin: 61 })).toHaveProperty('graceMin');
    expect(shiftProblems({ name: 'D', ...shift })).toHaveProperty('name');
    expect(shiftProblems({ name: 'Day', ...shift, halfIfLastBefore: '14:30' })).toHaveProperty('halfIfLastBefore');
  });

  it('checks the settings limits', () => {
    expect(settingsProblems(DEFAULT_SETTINGS)).toEqual({});
    expect(settingsProblems({ ...DEFAULT_SETTINGS, radiusM: 40 })).toHaveProperty('radiusM');
    expect(settingsProblems({ ...DEFAULT_SETTINGS, regLimit: 11 })).toHaveProperty('regLimit');
    expect(settingsProblems({ ...DEFAULT_SETTINGS, closeCutoffDay: 29 })).toHaveProperty('closeCutoffDay');
  });

  it('finds the last day of a month and the day it locks by itself', () => {
    expect(monthLast('2026-02')).toBe('2026-02-28');
    expect(monthLast('2026-12')).toBe('2026-12-31');
    expect(autoLockDate('2026-09', 5)).toBe('2026-10-05');
    expect(autoLockDate('2026-12', 5)).toBe('2027-01-05');
  });
});

describe('the device file (R39)', () => {
  it('reads the rows, the optional direction and reports the bad lines', () => {
    const csv = 'Device user ID,Date time,Direction\n12,14/10/2026 07:31:05,In\n12,14/10/2026 14:02:10,Out\n7,14/10/2026 09:00\n,14/10/2026 09:00:00\n7,31/02/2026x\n';
    const r = parseDeviceCsv(csv);
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]).toMatchObject({ deviceUserId: '12', date: '2026-10-14', minutes: 7 * 60 + 31, seconds: 5, direction: 'in' });
    expect(r.rows[2]?.direction).toBe('unknown');
    expect(r.problems.map((p) => p.line)).toEqual([5, 6]);
    expect(r.tooMany).toBe(false);
  });
});
