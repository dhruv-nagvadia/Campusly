import { describe, expect, it } from 'vitest';
import { toPaise } from './fees';
import {
  addMonths,
  billingOfHead,
  chargeTotal,
  instalmentMonths,
  monthLabel,
  monthProblem,
  monthsBetween,
  serviceCharges,
  serviceProblems,
  yearMonths,
} from './services';

const rs = toPaise;

describe('months', () => {
  it('counts across a year end', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(monthsBetween('2026-11', '2027-01')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(monthsBetween('2027-02', '2026-11')).toEqual([]);
    expect(monthLabel('2026-04')).toBe('Apr 2026');
  });

  it('lists the months of an academic year', () => {
    const m = yearMonths('2026-04-01', '2027-03-31');
    expect(m).toHaveLength(12);
    expect(m[0]).toBe('2026-04');
    expect(m[11]).toBe('2027-03');
  });

  it('splits a year into the months each instalment covers', () => {
    const m = yearMonths('2026-04-01', '2027-03-31');
    expect(instalmentMonths(m, 4).map((g) => g.length)).toEqual([3, 3, 3, 3]);
    expect(instalmentMonths(m, 2).map((g) => g.length)).toEqual([6, 6]);
    expect(instalmentMonths(m, 1)[0]).toHaveLength(12);
    expect(instalmentMonths(m, 12).every((g) => g.length === 1)).toBe(true);
    // 13 months in 4 instalments: the extra month goes to the last
    const long = monthsBetween('2026-04', '2027-04');
    expect(instalmentMonths(long, 4).map((g) => g.length)).toEqual([3, 3, 3, 4]);
    expect(instalmentMonths(long, 4).flat()).toEqual(long);
  });
});

describe('billing by whole months', () => {
  const groups = instalmentMonths(yearMonths('2026-04-01', '2027-03-31'), 4);
  const dues = ['2026-04-10', '2026-07-10', '2026-10-10', '2027-01-10'];

  it('bills the whole year from the first month', () => {
    const c = serviceCharges({ billing: 'monthly', fee: rs(1200), from: '2026-04', to: '2027-03', groups, dues });
    expect(c.map((x) => x.amount)).toEqual([rs(3600), rs(3600), rs(3600), rs(3600)]);
    expect(chargeTotal(c)).toBe(rs(14400));
  });

  it('bills a November joiner for the months left and moves a due date that is already past', () => {
    const c = serviceCharges({ billing: 'monthly', fee: rs(1000), from: '2026-11', to: '2027-03', groups, dues });
    expect(c.map((x) => [x.instalment, x.months, x.amount])).toEqual([
      [3, 2, rs(2000)],
      [4, 3, rs(3000)],
    ]);
    expect(c[0]?.due).toBe('2026-11-10');
    expect(c[1]?.due).toBe('2027-01-10');
  });

  it('stops after the last month billed', () => {
    const c = serviceCharges({ billing: 'monthly', fee: rs(500), from: '2026-04', to: '2026-08', groups, dues });
    expect(c.map((x) => x.months)).toEqual([3, 2]);
    expect(chargeTotal(c)).toBe(rs(2500));
  });

  it('bills a one-time service once, in the instalment that holds the from month', () => {
    const c = serviceCharges({ billing: 'one-time', fee: rs(2500), from: '2026-08', to: '2027-03', groups, dues });
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ instalment: 2, amount: rs(2500) });
  });

  it('a service bills the way its head does', () => {
    expect(billingOfHead('One-time')).toBe('one-time');
    expect(billingOfHead('Monthly (service)')).toBe('monthly');
  });
});

describe('service form checks', () => {
  const ok = { name: 'School transport', options: [{ label: 'Zone A', fee: rs(1200) }] };

  it('accepts a normal service', () => {
    expect(serviceProblems(ok)).toEqual({});
  });

  it('checks the name', () => {
    expect(serviceProblems({ ...ok, name: '' }).name).toBe('Required');
    expect(serviceProblems({ ...ok, name: 'A' }).name).toBeTruthy();
    expect(serviceProblems({ ...ok, name: 'Bus@Home' }).name).toBeTruthy();
    expect(serviceProblems({ ...ok, name: 'x'.repeat(61) }).name).toBeTruthy();
  });

  it('needs one to eight options with unique labels and whole-rupee fees', () => {
    expect(serviceProblems({ ...ok, options: [] }).options).toBeTruthy();
    expect(serviceProblems({ ...ok, options: Array.from({ length: 9 }, (_, i) => ({ label: `Z${i}`, fee: rs(100) })) }).options).toBeTruthy();
    const p = serviceProblems({ ...ok, options: [{ label: 'Zone A', fee: rs(100) }, { label: 'zone a', fee: rs(100) }, { label: '', fee: 150 }] });
    expect(p['options.1.label']).toBeTruthy();
    expect(p['options.2.label']).toBe('Required');
    expect(p['options.2.fee']).toBeTruthy();
    expect(serviceProblems({ ...ok, options: [{ label: 'Free', fee: 0 }] })['options.0.fee']).toBeTruthy();
  });

  it('checks months against the allowed range', () => {
    expect(monthProblem('2026-10', '2026-10', '2027-03')).toBeNull();
    expect(monthProblem('2026-09', '2026-10', '2027-03')).toContain('Oct 2026');
    expect(monthProblem('2027-04', '2026-10', '2027-03')).toContain('Mar 2027');
    expect(monthProblem('bad', '2026-10', '2027-03')).toBe('Pick a month');
  });
});
