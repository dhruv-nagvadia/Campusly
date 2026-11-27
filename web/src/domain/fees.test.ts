import { describe, expect, it } from 'vitest';
import {
  amountFor,
  checkConcessionDoc,
  checkOpeningRow,
  concessionsFor,
  frcCheck,
  generateInstalments,
  headCodeOk,
  ifscOk,
  increased,
  maskAccountNo,
  panOk,
  pickCategory,
  planItems,
  prefixOk,
  rebill,
  siblingBeneficiaries,
  splitAcross,
  spreadFixed,
  suggestHeadCode,
  toPaise,
  type HeadAmountFacts,
  type RuleFacts,
} from './fees';

const rupees = (n: number) => toPaise(n);

describe('receiving account checks', () => {
  it('accepts a real IFSC and PAN', () => {
    expect(ifscOk('HDFC0001234')).toBe(true);
    expect(ifscOk('hdfc0001234')).toBe(true);
    expect(ifscOk('HDFC1001234')).toBe(false);
    expect(panOk('ABCDE1234F')).toBe(true);
    expect(panOk('ABCDE12345')).toBe(false);
  });
  it('checks the receipt prefix and masks the account number', () => {
    expect(prefixOk('TRN/26')).toBe(true);
    expect(prefixOk('far too long prefix')).toBe(false);
    expect(maskAccountNo('123456789012')).toBe('XXXXXXXX9012');
  });
  it('suggests a three letter head code', () => {
    expect(suggestHeadCode('Tuition fee')).toBe('TUI');
    expect(suggestHeadCode('Lab')).toBe('LAB');
    expect(headCodeOk('TUI')).toBe(true);
    expect(headCodeOk('tui')).toBe(false);
  });
});

describe('instalments', () => {
  it('makes 12, 4, 2 or 1 instalments from the year start', () => {
    expect(generateInstalments('Monthly', '2026-04-01')).toHaveLength(12);
    const q = generateInstalments('Quarterly', '2026-04-01');
    expect(q.map((i) => i.label)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(q.map((i) => i.due)).toEqual(['2026-04-10', '2026-07-10', '2026-10-10', '2027-01-10']);
    expect(generateInstalments('Half-yearly', '2026-04-01').map((i) => i.label)).toEqual(['Term 1', 'Term 2']);
    expect(generateInstalments('Annual', '2026-04-01')).toHaveLength(1);
  });
  it('labels monthly instalments with the month and year across the new year', () => {
    const m = generateInstalments('Monthly', '2026-04-01');
    expect(m[0]?.label).toBe('Apr 2026');
    expect(m[9]?.label).toBe('Jan 2027');
    expect(m[11]?.due).toBe('2027-03-10');
  });
});

describe('splitting amounts', () => {
  it('rounds each share down to Rs 10 and puts the remainder in the last instalment', () => {
    const parts = splitAcross(rupees(10_000), 3);
    expect(parts.map((p) => p / 100)).toEqual([3330, 3330, 3340]);
    expect(parts.reduce((s, p) => s + p, 0)).toBe(rupees(10_000));
  });
  it('keeps one part whole', () => {
    expect(splitAcross(rupees(5000), 1)).toEqual([rupees(5000)]);
  });
});

describe('planning a student bill', () => {
  const heads: HeadAmountFacts[] = [
    { headId: 'tuition', type: 'Compulsory', billing: 'Per instalment', amount: rupees(40_000) },
    { headId: 'annual', type: 'Compulsory', billing: 'Annual', amount: rupees(2_000) },
    { headId: 'admission', type: 'One-time', billing: 'One-time', amount: rupees(10_000) },
  ];
  it('splits per-instalment heads, bills annual in the first, one-time only for new joiners', () => {
    const existing = planItems(heads, 4, false);
    expect(existing.filter((i) => i.headId === 'tuition')).toHaveLength(4);
    expect(existing.find((i) => i.headId === 'annual')?.instalment).toBe(1);
    expect(existing.some((i) => i.headId === 'admission')).toBe(false);
    const joiner = planItems(heads, 4, true);
    expect(joiner.find((i) => i.headId === 'admission')?.amount).toBe(rupees(10_000));
  });
  it('drops a head with no amount', () => {
    expect(planItems([{ headId: 'x', type: 'Compulsory', billing: 'Annual', amount: 0 }], 4, true)).toEqual([]);
  });
});

describe('category', () => {
  it('picks Boarder, then Staff ward, else base', () => {
    expect(pickCategory({ boarder: true, staffWard: true })).toBe('boarder');
    expect(pickCategory({ staffWard: true })).toBe('staff_ward');
    expect(pickCategory({})).toBe('base');
  });
  it('falls back to the base amount when the category has no row', () => {
    const rows = [{ category: 'base' as const, amount: 100 }, { category: 'boarder' as const, amount: 300 }];
    expect(amountFor(rows, 'boarder')).toBe(300);
    expect(amountFor(rows, 'staff_ward')).toBe(100);
  });
});

describe('FRC check', () => {
  it('blocks only when the switch is on and the total is above the limit', () => {
    expect(frcCheck(true, rupees(45_000), rupees(44_000))).toEqual({ ok: false, over: rupees(1000) });
    expect(frcCheck(true, rupees(44_000), rupees(44_000)).ok).toBe(true);
    expect(frcCheck(false, rupees(99_000), undefined).ok).toBe(true);
  });
});

describe('copy and revision', () => {
  it('adds the percent and rounds to Rs 100', () => {
    expect(increased(rupees(40_000), 8)).toBe(rupees(43_200));
    expect(increased(rupees(12_345), 8)).toBe(rupees(13_300));
  });
  it('turns an overpayment into credit', () => {
    expect(rebill(rupees(9000), rupees(10_000))).toEqual({ balance: 0, credit: rupees(1000) });
    expect(rebill(rupees(9000), rupees(4000))).toEqual({ balance: rupees(5000), credit: 0 });
  });
});

describe('sibling concession', () => {
  const kid = (id: string, classKey: 'nursery' | '2' | '5' | '8', admissionNo: string, schoolId = 's1') => ({ studentId: id, classKey, admissionNo, schoolId });
  it('gives every child except the eldest, in the same school', () => {
    const set = siblingBeneficiaries([kid('a', '8', '10'), kid('b', '5', '11'), kid('c', '2', '12')]);
    expect([...set].sort()).toEqual(['b', 'c']);
  });
  it('tells twins apart by the earlier admission number', () => {
    const set = siblingBeneficiaries([kid('a', '5', '200'), kid('b', '5', '150')]);
    expect([...set]).toEqual(['a']);
  });
  it('ignores a sibling in another school', () => {
    expect(siblingBeneficiaries([kid('a', '8', '1', 's1'), kid('b', '5', '2', 's2')]).size).toBe(0);
  });
});

describe('concessions on items', () => {
  const rules: RuleFacts[] = [
    { type: 'Sibling', percent: 10, headIds: ['tuition'], enabled: true },
    { type: 'RTE 12(1)(c)', percent: 100, headIds: ['tuition', 'computer'], enabled: true },
  ];
  const items = [
    { key: 'a', headId: 'tuition', amount: rupees(10_000) },
    { key: 'b', headId: 'transport', amount: rupees(3_000) },
  ];
  it('RTE takes the whole item and nothing is added on top', () => {
    const m = concessionsFor(items, { rte: true, siblingBeneficiary: true, rules, grants: [{ concessionId: 'c1', type: 'Merit', percent: 50, headIds: ['tuition'] }] });
    expect(m.get('a')).toEqual([{ type: 'RTE 12(1)(c)', amount: rupees(10_000) }]);
    expect(m.has('b')).toBe(false);
  });
  it('applies sibling then a hand grant, capped at the item amount', () => {
    const m = concessionsFor(items, { rte: false, siblingBeneficiary: true, rules, grants: [{ concessionId: 'c1', type: 'Merit', percent: 95, headIds: ['tuition'] }] });
    const lines = m.get('a') ?? [];
    expect(lines[0]).toEqual({ type: 'Sibling', amount: rupees(1000) });
    expect(lines[1]?.amount).toBe(rupees(9000));
    expect(lines.reduce((s, l) => s + l.amount, 0)).toBe(rupees(10_000));
  });
  it('ignores a disabled rule', () => {
    const off = rules.map((r) => ({ ...r, enabled: false }));
    expect(concessionsFor(items, { rte: true, siblingBeneficiary: true, rules: off, grants: [] }).size).toBe(0);
  });
  it('spreads a fixed amount in proportion and never over the item', () => {
    expect(spreadFixed([rupees(3000), rupees(1000)], rupees(2000)).map((n) => n / 100)).toEqual([1500, 500]);
    expect(spreadFixed([rupees(500)], rupees(2000))).toEqual([rupees(500)]);
    expect(spreadFixed([100, 100, 100], 100).reduce((s, n) => s + n, 0)).toBe(100);
  });
});

describe('concession documents and opening rows', () => {
  it('accepts pdf, jpg, png up to 5 MB', () => {
    expect(checkConcessionDoc('income.pdf', 1000)).toBeNull();
    expect(checkConcessionDoc('income.docx', 1000)).not.toBeNull();
    expect(checkConcessionDoc('big.png', 6 * 1024 * 1024)).not.toBeNull();
  });
  it('checks an opening dues row', () => {
    const known = new Set(['1001']);
    expect(checkOpeningRow({ admissionNo: '1001', amount: '2,500', belongsTo: '2025-26' }, known)).toBeNull();
    expect(checkOpeningRow({ admissionNo: '1001', amount: '-500', belongsTo: '2025-26' }, known)).toBeNull();
    expect(checkOpeningRow({ admissionNo: '9999', amount: '10', belongsTo: '2025-26' }, known)).toBe('Student not found');
    expect(checkOpeningRow({ admissionNo: '1001', amount: 'abc', belongsTo: '2025-26' }, known)).toBe('Amount must be a number and not zero');
    expect(checkOpeningRow({ admissionNo: '1001', amount: '10', belongsTo: '' }, known)).toBe('Year is required');
  });
});
