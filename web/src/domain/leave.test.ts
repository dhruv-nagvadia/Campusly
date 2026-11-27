import { describe, expect, it } from 'vitest';
import {
  buildChain,
  carryForward,
  countLeave,
  daysText,
  documentNeeded,
  eligibility,
  joinerCredit,
  leaveNo,
  maternityPlan,
  monthlyCredits,
  spansClash,
  splitSuggestion,
  starterPolicy,
  STARTER_TYPES,
  type LeaveCalendar,
  type LeaveTypeFacts,
  type PolicyRow,
  type StaffFacts,
} from './leave';

const cal = (rule: LeaveCalendar['saturdayRule'] = 'all_working', holidays: [string, string][] = []): LeaveCalendar => ({
  workDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  saturdayRule: rule,
  holidays: new Map(holidays),
});
const plain = { sandwich: false, saturdayHalf: false, half: 'none' as const };
const type = (code: string): LeaveTypeFacts => STARTER_TYPES.find((t) => t.code === code) as LeaveTypeFacts;

describe('counting days (R10 to R12)', () => {
  it('counts Thursday to Saturday as 3 days and does not charge the Sunday', () => {
    expect(countLeave('2026-10-22', '2026-10-24', cal(), plain).days).toBe(3);
    expect(countLeave('2026-10-23', '2026-10-26', cal(), plain).days).toBe(3); // Fri, Sat, Mon: the Sunday is not charged
  });

  it('leaves out a Saturday that is a weekly off (4th Saturday)', () => {
    expect(countLeave('2026-10-22', '2026-10-24', cal('second_fourth_off'), plain).days).toBe(2);
  });

  it('counts a half-day Saturday as 0.5 only when the school asks for it', () => {
    expect(countLeave('2026-10-24', '2026-10-24', cal('all_half_day'), plain).days).toBe(1);
    expect(countLeave('2026-10-24', '2026-10-24', cal('all_half_day'), { ...plain, saturdayHalf: true }).days).toBe(0.5);
  });

  it('does not charge holidays and says why', () => {
    const r = countLeave('2026-10-22', '2026-10-23', cal('all_working', [['2026-10-23', 'Diwali']]), plain);
    expect(r.days).toBe(1);
    expect(r.perDate[1]).toEqual({ date: '2026-10-23', value: 0, note: 'Diwali' });
  });

  it('gives zero for a range of only holidays and weekly offs', () => {
    expect(countLeave('2026-10-25', '2026-10-25', cal(), plain).days).toBe(0);
  });

  it('counts a half day as 0.5 on one date', () => {
    expect(countLeave('2026-10-22', '2026-10-22', cal(), { ...plain, half: 'first' }).days).toBe(0.5);
  });

  it('with the sandwich rule charges the off days between the first and the last leave day', () => {
    const on = { ...plain, sandwich: true };
    // Friday 23 to Monday 26: Fri, Sat, Sun (sandwich), Mon
    expect(countLeave('2026-10-23', '2026-10-26', cal(), on).days).toBe(4);
    // a Sunday after the last leave day is never charged
    expect(countLeave('2026-10-23', '2026-10-25', cal(), on).days).toBe(2);
  });

  it('says days in words', () => {
    expect(daysText(1)).toBe('1 day');
    expect(daysText(0.5)).toBe('0.5 day');
    expect(daysText(2.5)).toBe('2.5 days');
  });
});

describe('joiner credit and monthly credit (R4, R9)', () => {
  const start = '2026-04-01';
  const end = '2027-03-31';
  it('pro-rates by the months left, minus one after the 15th', () => {
    expect(joinerCredit(12, '2026-08-20', start, end, true)).toBe(7);
    expect(joinerCredit(12, '2026-08-10', start, end, true)).toBe(8);
    expect(joinerCredit(15, '2026-08-10', start, end, true)).toBe(10);
  });
  it('gives the whole quota to someone who joined before the year or when pro-rata is off', () => {
    expect(joinerCredit(12, '2025-01-01', start, end, true)).toBe(12);
    expect(joinerCredit(12, '2026-08-20', start, end, false)).toBe(12);
  });
  it('gives nothing to someone who joins in the last month after the 15th', () => {
    expect(joinerCredit(12, '2027-03-20', start, end, true)).toBe(0);
  });
  it('monthly credits add up to the quota and the last month takes the rest', () => {
    const c = monthlyCredits(10, 12);
    expect(c).toHaveLength(12);
    expect(c.reduce((a, b) => a + b, 0)).toBe(10);
    expect(monthlyCredits(12, 12).every((x) => x === 1)).toBe(true);
  });
});

describe('carry forward (R5)', () => {
  it('carries up to the limit and lapses the rest', () => {
    expect(carryForward(40, 30, 'Not allowed', 0)).toEqual({ carried: 30, lapsed: 10, encashed: 0 });
    expect(carryForward(5, 0, 'Not allowed', 0)).toEqual({ carried: 0, lapsed: 5, encashed: 0 });
  });
  it('encashes the first N lapsed days at year end', () => {
    expect(carryForward(40, 30, 'At year end', 6)).toEqual({ carried: 30, lapsed: 4, encashed: 6 });
    expect(carryForward(32, 30, 'At year end', 6)).toEqual({ carried: 30, lapsed: 0, encashed: 2 });
  });
  it('carries nothing from a negative or empty balance', () => {
    expect(carryForward(-2, 30, 'Not allowed', 0)).toEqual({ carried: 0, lapsed: 0, encashed: 0 });
  });
});

describe('eligibility (R7, R8, R23)', () => {
  const staff: StaffFacts = { employmentType: 'permanent', joiningDate: '2026-10-25', gender: 'female', status: 'active' };
  const el = starterPolicy('2026-04-01').find((p) => p.typeCode === 'EL' && p.category === 'Non-teaching') as PolicyRow;

  it('makes earned leave wait 240 days after joining and says from when', () => {
    const r = eligibility(type('EL'), el, staff, '2026-12-01');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Earned leave starts 240 days after joining. Eligible from 22 Jun 2027.');
    expect(eligibility(type('EL'), el, staff, '2027-06-22').ok).toBe(true);
  });

  it('keeps part-time staff to the types without a policy row', () => {
    const part: StaffFacts = { ...staff, employmentType: 'part_time', joiningDate: '2020-01-01' };
    const cl = starterPolicy('2026-04-01').find((p) => p.typeCode === 'CL') as PolicyRow;
    expect(eligibility(type('CL'), cl, part, '2026-10-19').ok).toBe(false);
    expect(eligibility(type('OD'), undefined, part, '2026-10-19').ok).toBe(true);
    expect(eligibility(type('LWP'), undefined, part, '2026-10-19').ok).toBe(true);
  });

  it('applies the gender restriction and refuses Left staff', () => {
    expect(eligibility(type('ML'), undefined, { ...staff, gender: 'male' }, '2026-10-19').ok).toBe(false);
    expect(eligibility(type('PL'), undefined, { ...staff, gender: 'female' }, '2026-10-19').ok).toBe(false);
    expect(eligibility(type('ML'), undefined, { ...staff, gender: undefined }, '2026-10-19').ok).toBe(true);
    expect(eligibility(type('CL'), undefined, { ...staff, status: 'left' }, '2026-10-19').reason).toBe('You have left this school.');
  });
});

describe('maternity (R22)', () => {
  it('gives 26 weeks for the first two children and 12 weeks after', () => {
    expect(maternityPlan(0, '2027-01-31')).toEqual({ days: 182, latestFrom: '2026-12-06' });
    expect(maternityPlan(1, '2027-01-31').days).toBe(182);
    expect(maternityPlan(2, '2027-01-31')).toEqual({ days: 84, latestFrom: '2026-12-20' });
  });
});

describe('balance check and split (R14)', () => {
  it('splits a short balance into the type and leave without pay', () => {
    expect(splitSuggestion(3, 2)).toEqual({ balanceDays: 2, withoutPayDays: 1 });
    expect(splitSuggestion(2.5, 0)).toEqual({ balanceDays: 0, withoutPayDays: 2.5 });
    expect(splitSuggestion(2, 2)).toBeNull();
  });
  it('asks for a document after the limit of the type', () => {
    expect(documentNeeded(type('SL'), 2)).toBe(false);
    expect(documentNeeded(type('SL'), 3)).toBe(true);
    expect(documentNeeded(type('CL'), 30)).toBe(false);
  });
});

describe('numbers and overlap (R13)', () => {
  it('numbers leave by leave year start', () => {
    expect(leaveNo('2026-04-01', 42)).toBe('LV/26/0042');
  });
  it('lets a first half and a second half share one date but nothing else', () => {
    const a = { from: '2026-10-22', to: '2026-10-22', half: 'first' as const };
    expect(spansClash(a, { ...a, half: 'second' })).toBe(false);
    expect(spansClash(a, { ...a, half: 'first' })).toBe(true);
    expect(spansClash(a, { from: '2026-10-22', to: '2026-10-23', half: 'none' })).toBe(true);
    expect(spansClash(a, { from: '2026-10-23', to: '2026-10-24', half: 'none' })).toBe(false);
  });
});

describe('the chain (R26 to R30)', () => {
  const base = { kinds: ['reporting_head', 'principal'] as const, reportingHeadIds: ['anjali'], principalIds: ['kiran'], makerId: 'isha', makerIsPrincipal: false, trusteeAvailable: true, away: new Map<string, string>() };

  it('goes to the reporting head, then the Principal', () => {
    const r = buildChain(base);
    expect(r.ok && r.steps.map((s) => [s.kind, s.personIds, s.state])).toEqual([
      ['reporting_head', ['anjali'], 'Waiting'],
      ['principal', [], 'Waiting'],
    ]);
  });

  it('sends a Principal to a Trustee in one step, or refuses when there is none', () => {
    const r = buildChain({ ...base, makerId: 'kiran', makerIsPrincipal: true });
    expect(r.ok && r.steps.map((s) => s.kind)).toEqual(['trustee']);
    expect(buildChain({ ...base, makerId: 'kiran', makerIsPrincipal: true, trusteeAvailable: false })).toEqual({ ok: false, error: 'NO_APPROVER' });
  });

  it('merges a reporting head who is the Principal, and never lets the maker approve their own step', () => {
    const a = buildChain({ ...base, reportingHeadIds: ['kiran'] });
    expect(a.ok && a.steps.map((s) => s.kind)).toEqual(['principal']);
    const b = buildChain({ ...base, reportingHeadIds: ['isha', 'anjali'] });
    expect(b.ok && b.steps[0]?.personIds).toEqual(['anjali']);
    const c = buildChain({ ...base, reportingHeadIds: ['isha'] });
    expect(c.ok && c.steps.map((s) => s.kind)).toEqual(['principal']);
  });

  it('skips a reporting head who is on leave, with a note, but never the last step', () => {
    const r = buildChain({ ...base, away: new Map([['anjali', 'Anjali Mehta']]) });
    expect(r.ok && r.steps[0]).toMatchObject({ state: 'Skipped', note: 'Anjali Mehta is on leave' });
    const only = buildChain({ ...base, kinds: ['reporting_head'], away: new Map([['anjali', 'Anjali Mehta']]) });
    expect(only.ok && only.steps[0]?.state).toBe('Waiting');
  });

  it('adds the Trustee step for long leave only when a Trustee can decide', () => {
    const r = buildChain({ ...base, kinds: ['reporting_head', 'principal', 'trustee'] });
    expect(r.ok && r.steps.map((s) => s.kind)).toEqual(['reporting_head', 'principal', 'trustee']);
  });
});
