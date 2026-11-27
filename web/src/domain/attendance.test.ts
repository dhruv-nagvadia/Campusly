import { describe, expect, it } from 'vitest';
import {
  attendanceGroupOf,
  countsOf,
  daysCanMiss,
  DEFAULT_RULES,
  exactPercent,
  nextStatus,
  percentText,
  rulesPreview,
  rulesProblems,
  savedMessage,
  stateOf,
  submitLabel,
  windowOf,
  windowText,
  type WindowInput,
} from './attendance';

const rules = DEFAULT_RULES;
const win = (o: Partial<WindowInput>): WindowInput => ({ date: '2026-10-19', today: '2026-10-19', nowTime: '09:00', cutoff: '10:30', approval: true, directDays: 3, frozenUntil: null, daysBack: 0, ...o });

describe('status cycle', () => {
  it('goes Present, Absent, Late, Half day, Present', () => {
    expect(['P', 'A', 'L', 'H'].map((s) => nextStatus(s as 'P'))).toEqual(['A', 'L', 'H', 'P']);
  });
  it('lets a child pre-filled as Leave go to Present first', () => {
    expect(nextStatus('LV')).toBe('P');
  });
});

describe('windows (R10, R11)', () => {
  it('is free until the cut-off and same day after it', () => {
    expect(windowOf(win({ nowTime: '10:29' }))).toBe('free');
    expect(windowOf(win({ nowTime: '10:30' }))).toBe('same_day');
    expect(windowOf(win({ nowTime: '23:59' }))).toBe('same_day');
  });
  it('locks from the next day', () => {
    expect(windowOf(win({ date: '2026-10-18', daysBack: 1 }))).toBe('locked');
  });
  it('allows a direct edit inside the set days when approval is off', () => {
    expect(windowOf(win({ date: '2026-10-16', daysBack: 3, approval: false }))).toBe('direct');
    expect(windowOf(win({ date: '2026-10-15', daysBack: 4, approval: false }))).toBe('locked');
  });
  it('refuses everything on a frozen date, even today', () => {
    expect(windowOf(win({ frozenUntil: '2026-10-19' }))).toBe('frozen');
    expect(windowOf(win({ date: '2026-10-10', daysBack: 9, frozenUntil: '2026-10-12' }))).toBe('frozen');
    expect(windowOf(win({ date: '2026-10-13', daysBack: 6, frozenUntil: '2026-10-12' }))).toBe('locked');
  });
  it('words the window line', () => {
    expect(windowText('free', { cutoff: '10:30', markedAt: '07:52', markedBy: 'Isha Menon' })).toBe('Marked at 07:52 by Isha Menon. You can change it until 10:30.');
    expect(windowText('free', { cutoff: '10:30' })).toBe('Not marked. Cut-off is 10:30.');
  });
});

describe('counts and messages', () => {
  it('counts present as total minus absent and leave, late and half day stay present', () => {
    const c = countsOf(39, [{ status: 'A' }, { status: 'A' }, { status: 'L' }, { status: 'H' }, { status: 'LV' }]);
    expect(c).toEqual({ total: 39, present: 36, absent: 2, late: 1, half: 1, leave: 1 });
    expect(submitLabel(c)).toBe('Submit · 36 present, 2 absent');
  });
  it('says Full attendance with nobody absent', () => {
    expect(savedMessage('5-A', countsOf(39, []))).toBe('Full attendance!');
    expect(savedMessage('5-A', countsOf(39, [{ status: 'A' }, { status: 'A' }]))).toBe('5-A: 37 present, 2 absent.');
  });
});

describe('percentage (R18 to R21)', () => {
  it('matches the worked example of the brief', () => {
    const t = { marked: 92, absent: 6, leave: 3, half: 2, late: 4 };
    expect(percentText(exactPercent(t))).toBe('89.1%');
    expect(percentText(exactPercent(t, true))).toBe('92.3%'); // 85 / 92 = 92.39: the brief shows 92.4 rounded, R19 cuts down
  });
  it('shows a dash with no marked days, never 0 percent', () => {
    expect(percentText(exactPercent({ marked: 0, absent: 0, leave: 0, half: 0, late: 0 }))).toBe('–');
  });
  it('cuts down and never rounds up', () => {
    expect(percentText(74.96)).toBe('74.9%');
    expect(percentText(75)).toBe('75.0%');
    expect(percentText(99.99)).toBe('99.9%');
  });
  it('treats exactly 75 percent as passing and 74 as Below', () => {
    const at = { marked: 100, absent: 25, leave: 0, half: 0, late: 0 };
    const under = { marked: 100, absent: 26, leave: 0, half: 0, late: 0 };
    expect(stateOf(exactPercent(at), 100, rules)).toBe('watch');
    expect(stateOf(exactPercent(under), 100, rules)).toBe('below');
  });
  it('gives the states OK, Watch, Below and shows none before the minimum days', () => {
    expect(stateOf(90, 40, rules)).toBe('ok');
    expect(stateOf(80, 40, rules)).toBe('ok');
    expect(stateOf(79.9, 40, rules)).toBe('watch');
    expect(stateOf(74.9, 40, rules)).toBe('below');
    expect(stateOf(40, 19, rules)).toBeNull();
    expect(stateOf(null, 40, rules)).toBeNull();
  });
  it('counts the days that can still be missed', () => {
    // 220 school days at 75 percent: 55 may be lost in all; 9 lost so far leaves 46 (brief R20)
    expect(daysCanMiss(220, 75, 9)).toBe(46);
    expect(daysCanMiss(220, 75, 60)).toBe(0);
    expect(daysCanMiss(220, 75, 9.5)).toBe(45);
  });
});

describe('rules', () => {
  it('accepts the defaults', () => {
    expect(rulesProblems(rules, '08:00', '14:00')).toEqual({});
  });
  it('keeps the cut-off between the school start and end', () => {
    expect(rulesProblems({ ...rules, cutoff: '07:30' }, '08:00', '14:00').cutoff).toBeDefined();
    expect(rulesProblems({ ...rules, cutoff: '14:00' }, '08:00', '14:00').cutoff).toBeDefined();
    expect(rulesProblems({ ...rules, cutoff: '9:5' }, '08:00', '14:00').cutoff).toBeDefined();
  });
  it('keeps the warn level at or above the minimum and numbers whole', () => {
    expect(rulesProblems({ ...rules, warnPercent: 70 }, '08:00', '14:00').warnPercent).toBeDefined();
    expect(rulesProblems({ ...rules, minPercent: 0 }, '08:00', '14:00').minPercent).toBeDefined();
    expect(rulesProblems({ ...rules, minDays: 4 }, '08:00', '14:00').minDays).toBeDefined();
    expect(rulesProblems({ ...rules, directDays: 31 }, '08:00', '14:00').directDays).toBeDefined();
  });
  it('groups classes', () => {
    expect(attendanceGroupOf('jr_kg')).toBe('pre_primary');
    expect(attendanceGroupOf('5')).toBe('primary');
    expect(attendanceGroupOf('6')).toBe('upper');
    expect(attendanceGroupOf('12')).toBe('upper');
  });
  it('previews the rules in words', () => {
    expect(rulesPreview(rules, 'Primary')).toContain('closes for free edits at 10:30');
  });
});
