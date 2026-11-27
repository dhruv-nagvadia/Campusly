import { describe, expect, it } from 'vitest';
import {
  allowancePaise,
  breachText,
  compareRank,
  DEFAULT_PROXY_RULES,
  exceedsPeriodsPerDay,
  limitBreaches,
  longestRun,
  needKeyOf,
  parseNeedKey,
  periodInHalf,
  rankCandidates,
  reasonText,
  rulesProblems,
  slotLabelText,
  weekDatesOf,
  weekRange,
  type ProxyRules,
  type RankFacts,
} from './substitution';

const rules = (patch: Partial<ProxyRules> = {}): ProxyRules => ({ ...DEFAULT_PROXY_RULES, ...patch });
const cand = (patch: Partial<RankFacts>): RankFacts => ({ staffId: 's', code: 'BOP-0001', sameSubject: false, knowsClass: 0, periodsToday: 4, proxiesWeek: 0, proxiesMonth: 0, breaches: [], ...patch });

describe('proxy rules', () => {
  it('starts with 2 a day and 4 a week, allowance off', () => {
    expect(DEFAULT_PROXY_RULES.maxPerDay).toBe(2);
    expect(DEFAULT_PROXY_RULES.maxPerWeek).toBe(4);
    expect(DEFAULT_PROXY_RULES.allowanceMode).toBe('none');
    expect(rulesProblems(DEFAULT_PROXY_RULES)).toEqual({});
  });

  it('refuses a daily limit outside 1 to 8 with the brief copy', () => {
    expect(rulesProblems(rules({ maxPerDay: 0 })).maxPerDay).toBe('Enter a number from 1 to 8');
    expect(rulesProblems(rules({ maxPerDay: 9 })).maxPerDay).toBe('Enter a number from 1 to 8');
    expect(rulesProblems(rules({ maxPerDay: 1.5 })).maxPerDay).toBeDefined();
  });

  it('refuses a weekly limit outside 1 to 40 or below the daily one', () => {
    expect(rulesProblems(rules({ maxPerWeek: 41 })).maxPerWeek).toBe('Enter a number from 1 to 40');
    expect(rulesProblems(rules({ maxPerDay: 5, maxPerWeek: 4 })).maxPerWeek).toMatch(/cannot be less/);
  });

  it('needs a rate when the allowance is on and keeps it at or below 5000', () => {
    expect(rulesProblems(rules({ allowanceMode: 'per_proxy', rate: 0 })).rate).toBeDefined();
    expect(rulesProblems(rules({ allowanceMode: 'per_proxy', rate: 150 }))).toEqual({});
    expect(rulesProblems(rules({ rate: 5001 })).rate).toBe('Enter a number from 0 to 5000');
  });

  it('checks the alert minutes, evening time, merge limit and long leave threshold', () => {
    const p = rulesProblems(rules({ alertMinutes: 0, eveningNotice: '6pm', mergeLimit: 5, longLeaveDays: 1 }));
    expect(Object.keys(p).sort()).toEqual(['alertMinutes', 'eveningNotice', 'longLeaveDays', 'mergeLimit']);
  });
});

describe('need keys and weeks', () => {
  it('round-trips a need key and refuses a broken one', () => {
    const k = needKeyOf('2026-10-19', 'div_1', 'P3');
    expect(k).toBe('2026-10-19|div_1|P3');
    expect(parseNeedKey(k)).toEqual({ date: '2026-10-19', divisionId: 'div_1', slot: 'P3' });
    expect(parseNeedKey('2026-10-19|div_1')).toBeNull();
    expect(parseNeedKey('x|div_1|P3')).toBeNull();
    expect(parseNeedKey('2026-10-19|a|b|c')).toBeNull();
  });

  it('counts the week from Monday to Saturday', () => {
    expect(weekDatesOf('2026-10-21')).toEqual(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24']);
    expect(weekDatesOf('2026-10-25')[0]).toBe('2026-10-19');
    expect(weekRange('2026-10-19')).toEqual({ from: '2026-10-19', to: '2026-10-24' });
  });

  it('names the special slots', () => {
    expect(slotLabelText('DAY')).toBe('Whole day');
    expect(slotLabelText('REG')).toBe('Registration');
    expect(slotLabelText('P3')).toBe('P3');
  });

  it('splits a day into halves by the middle of the teaching day', () => {
    expect(periodInHalf(8 * 60, 8 * 60, 14 * 60, 'first')).toBe(true);
    expect(periodInHalf(11 * 60, 8 * 60, 14 * 60, 'first')).toBe(false);
    expect(periodInHalf(11 * 60, 8 * 60, 14 * 60, 'second')).toBe(true);
    expect(periodInHalf(10 * 60 + 59, 8 * 60, 14 * 60, 'second')).toBe(false);
  });
});

describe('limits', () => {
  const facts = { proxiesToday: 0, proxiesWeek: 0, periodsToday: 5, maxPeriodsPerDay: 7 };

  it('lets a person take a proxy below both limits', () => {
    expect(limitBreaches(facts, DEFAULT_PROXY_RULES)).toEqual([]);
  });

  it('flags the daily limit when taking one more would pass 2', () => {
    expect(limitBreaches({ ...facts, proxiesToday: 2 }, DEFAULT_PROXY_RULES)).toEqual(['day']);
    expect(limitBreaches({ ...facts, proxiesToday: 1 }, DEFAULT_PROXY_RULES)).toEqual([]);
  });

  it('flags the weekly limit and both together', () => {
    expect(limitBreaches({ ...facts, proxiesWeek: 4 }, DEFAULT_PROXY_RULES)).toEqual(['week']);
    expect(limitBreaches({ ...facts, proxiesToday: 2, proxiesWeek: 4 }, DEFAULT_PROXY_RULES)).toEqual(['day', 'week']);
  });

  it('words the breach with the number', () => {
    expect(breachText('day', DEFAULT_PROXY_RULES)).toBe('Already at the daily limit of 2');
    expect(breachText('week', rules({ maxPerWeek: 6 }))).toBe('Already at the weekly limit of 6');
  });

  it('keeps own periods plus proxies within the periods a day rule', () => {
    expect(exceedsPeriodsPerDay({ ...facts, periodsToday: 6 })).toBe(false);
    expect(exceedsPeriodsPerDay({ ...facts, periodsToday: 7 })).toBe(true);
    expect(exceedsPeriodsPerDay({ ...facts, periodsToday: 5, proxiesToday: 2 })).toBe(true);
  });
});

describe('ranking', () => {
  it('puts the same subject before a class teacher before the lightest day', () => {
    const list = [
      cand({ staffId: 'light', code: 'BOP-0001', periodsToday: 1 }),
      cand({ staffId: 'class', code: 'BOP-0002', knowsClass: 2 }),
      cand({ staffId: 'subject', code: 'BOP-0003', sameSubject: true, periodsToday: 6 }),
    ];
    expect(rankCandidates(list).map((c) => c.staffId)).toEqual(['subject', 'class', 'light']);
  });

  it('prefers a teacher of the class to one who does not, then fewest periods today', () => {
    const a = cand({ staffId: 'a', knowsClass: 1, periodsToday: 5 });
    const b = cand({ staffId: 'b', knowsClass: 0, periodsToday: 1 });
    const c = cand({ staffId: 'c', knowsClass: 1, periodsToday: 3 });
    expect(rankCandidates([a, b, c]).map((x) => x.staffId)).toEqual(['c', 'a', 'b']);
  });

  it('breaks a tie by proxies this week, then this month, then staff code', () => {
    const a = cand({ staffId: 'a', code: 'BOP-0009', proxiesWeek: 1 });
    const b = cand({ staffId: 'b', code: 'BOP-0008', proxiesWeek: 0, proxiesMonth: 3 });
    const c = cand({ staffId: 'c', code: 'BOP-0007', proxiesWeek: 0, proxiesMonth: 1 });
    const d = cand({ staffId: 'd', code: 'BOP-0006', proxiesWeek: 0, proxiesMonth: 1 });
    expect(rankCandidates([a, b, c, d]).map((x) => x.staffId)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('lists people over a limit after everyone else', () => {
    const over = cand({ staffId: 'over', sameSubject: true, breaches: ['day'] });
    const ok = cand({ staffId: 'ok', periodsToday: 6 });
    expect(compareRank(over, ok)).toBeGreaterThan(0);
    expect(rankCandidates([over, ok]).map((x) => x.staffId)).toEqual(['ok', 'over']);
  });

  it('does not change the list it was given', () => {
    const list = [cand({ staffId: 'b', code: 'BOP-0002' }), cand({ staffId: 'a', code: 'BOP-0001' })];
    rankCandidates(list);
    expect(list[0]?.staffId).toBe('b');
  });

  it('writes the reason in one line', () => {
    expect(reasonText(cand({ sameSubject: true, knowsClass: 2, periodsToday: 0, proxiesWeek: 1 }), 'Mathematics')).toBe('Teaches Mathematics · Class teacher of this class · Free all day · 1 proxy this week');
    expect(reasonText(cand({ knowsClass: 1, periodsToday: 3, proxiesWeek: 2 }), null)).toBe('Teaches this class · 3 periods today · 2 proxies this week');
  });

  it('measures the longest run with the new period added', () => {
    expect(longestRun([0, 1, 2], 3)).toBe(4);
    expect(longestRun([0, 1, 3], 2)).toBe(4);
    expect(longestRun([0, 5], 2)).toBe(1);
  });
});

describe('allowance', () => {
  it('is zero when the mode is none', () => {
    expect(allowancePaise(10, rules())).toBe(0);
  });

  it('pays only periods above the free count, in paise', () => {
    const r = rules({ allowanceMode: 'per_proxy', rate: 150, freePerMonth: 2 });
    expect(allowancePaise(2, r)).toBe(0);
    expect(allowancePaise(5, r)).toBe(3 * 150 * 100);
  });
});
