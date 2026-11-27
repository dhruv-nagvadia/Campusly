import { describe, expect, it } from 'vitest';
import { BUCKETS, defaultFineRule, defaultSteps, fineAmount, fineRuleErrors, inBucket, reminderText, stepLabel, stepToSend, type FineRule } from './dues';

const on = (over: Partial<FineRule> = {}): FineRule => ({ ...defaultFineRule('2026-04-01'), enabled: true, ...over });
const rs = (p: number): string => `Rs ${p / 100}`;

describe('late fine', () => {
  it('is zero when the rule is off, inside the grace days, or before the start date', () => {
    expect(fineAmount(defaultFineRule('2026-04-01'), '2026-06-10', '2026-12-01')).toBe(0);
    expect(fineAmount(on(), '2026-10-10', '2026-10-20')).toBe(0);
    expect(fineAmount(on({ startsOn: '2026-10-15' }), '2026-10-10', '2026-12-31')).toBe(0);
  });
  it('starts the day after due date plus grace', () => {
    expect(fineAmount(on(), '2026-10-10', '2026-10-20')).toBe(0);
    expect(fineAmount(on(), '2026-10-10', '2026-10-21')).toBe(10_000);
  });
  it('charges per month after the grace days, rounding a started month up', () => {
    expect(fineAmount(on(), '2026-10-10', '2026-11-19')).toBe(10_000);
    expect(fineAmount(on(), '2026-10-10', '2026-11-20')).toBe(20_000);
    expect(fineAmount(on(), '2026-10-10', '2026-12-20')).toBe(30_000);
  });
  it('supports a flat amount and a per day amount', () => {
    expect(fineAmount(on({ type: 'Flat per instalment', amount: 50_000 }), '2026-10-10', '2027-03-01')).toBe(50_000);
    expect(fineAmount(on({ type: 'Per day', amount: 5_000 }), '2026-10-10', '2026-10-24')).toBe(20_000);
  });
  it('stops growing at the cap, and has no limit without one', () => {
    expect(fineAmount(on(), '2026-04-10', '2027-03-31')).toBe(100_000);
    expect(fineAmount(on({ cap: null }), '2026-04-10', '2027-03-31')).toBeGreaterThan(100_000);
  });
  it('checks the rule fields', () => {
    expect(fineRuleErrors({ amount: 10_000, graceDays: 10, cap: 100_000, startsOn: '2026-04-01' })).toEqual({});
    expect(fineRuleErrors({ amount: 0, graceDays: 61, cap: -100, startsOn: '' })).toEqual({
      amount: 'Enter an amount from 1 to 10,000.',
      graceDays: 'Grace days must be from 0 to 60.',
      cap: 'The highest fine cannot be below the amount.',
      startsOn: 'Pick a date.',
    });
  });
});

describe('overdue buckets', () => {
  it('puts days in one bucket each', () => {
    const named = BUCKETS.slice(1);
    for (const d of [1, 30, 31, 60, 61, 90, 91]) expect(named.filter((b) => inBucket(d, b)).length).toBe(1);
    expect(inBucket(0, 'All')).toBe(false);
    expect(inBucket(5, 'All')).toBe(true);
  });
});

describe('reminders', () => {
  it('sends the latest step reached, once', () => {
    const steps = defaultSteps();
    expect(stepToSend(steps, '2026-10-10', '2026-10-06', new Set())).toBeNull();
    expect(stepToSend(steps, '2026-10-10', '2026-10-07', new Set())).toBe(-3);
    expect(stepToSend(steps, '2026-10-10', '2026-10-18', new Set([-3, 0, 3]))).toBe(7);
    expect(stepToSend(steps, '2026-10-10', '2026-10-18', new Set([7]))).toBeNull();
    expect(stepToSend(steps, '2026-10-10', '2026-12-30', new Set())).toBe(30);
  });
  it('skips switched off steps', () => {
    const steps = defaultSteps().map((s) => ({ ...s, enabled: s.days === 15 }));
    expect(stepToSend(steps, '2026-10-10', '2026-10-20', new Set())).toBeNull();
    expect(stepToSend(steps, '2026-10-10', '2026-10-25', new Set())).toBe(15);
  });
  it('words the steps and the text', () => {
    expect(stepLabel(-3)).toBe('3 days before due date');
    expect(stepLabel(0)).toBe('On due date');
    expect(stepLabel(7)).toBe('7 days after due date');
    const text = reminderText({ child: 'Aarav', className: 'Class 5', amount: 120_000, oldestDue: '2026-10-10', today: '2026-10-18' }, rs, (d) => d);
    expect(text).toContain('Rs 1200');
    expect(text).toContain('has been due since 2026-10-10');
  });
});
