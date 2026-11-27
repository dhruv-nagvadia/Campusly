import { describe, expect, it } from 'vitest';
import type { ParentChildDto, ParentLineDto } from '@/api/dto/online';
import { afterToggle, summaryOf, ticksOf } from './ticks';

const line = (itemId: string, due: string, balance: number): ParentLineDto => ({ itemId, head: 'Tuition', period: 'Term', due, amount: balance, concession: 0, paid: 0, balance, overdue: false, fine: false });

const child = (id: string, lines: ParentLineDto[], payable = true): ParentChildDto => ({
  id,
  name: 'Aarav Sharma',
  className: '5-A',
  admissionNo: 'ADM-2026-0142',
  left: false,
  dueNow: 0,
  totalDue: 0,
  credit: 0,
  lines,
  note: null,
  payable,
});

const TODAY = '2026-10-19';

describe('ticks on the parent Fees page', () => {
  it('starts with every line due today or earlier, else the first instalment', () => {
    const due = child('a', [line('1', '2026-09-01', 100_00), line('2', '2026-10-19', 200_00), line('3', '2026-12-01', 300_00)]);
    expect(ticksOf(due, {}, TODAY)).toBe(2);
    const future = child('b', [line('1', '2026-11-01', 100_00), line('2', '2026-11-01', 200_00), line('3', '2027-01-01', 300_00)]);
    expect(ticksOf(future, {}, TODAY)).toBe(2);
  });

  it('ticking a line ticks every line above it, clearing a line clears every line below', () => {
    expect(afterToggle(0, 2)).toBe(3);
    expect(afterToggle(3, 1)).toBe(1);
    expect(afterToggle(1, 0)).toBe(0);
    expect(afterToggle(2, 2)).toBe(3);
  });

  it('a child that cannot be paid online has nothing ticked', () => {
    expect(ticksOf(child('a', [line('1', '2026-09-01', 100_00)], false), { a: 1 }, TODAY)).toBe(0);
  });

  it('sums whole balances of the ticked lines across children', () => {
    const a = child('a', [line('1', '2026-09-01', 100_00), line('2', '2026-12-01', 250_00)]);
    const b = child('b', [line('3', '2026-09-01', 50_00)]);
    const s = summaryOf([a, b], { a: 2, b: 0 }, TODAY);
    expect(s).toEqual({ total: 350_00, children: 1, lines: 2, picks: [{ itemId: '1', balance: 100_00 }, { itemId: '2', balance: 250_00 }] });
    expect(summaryOf([a, b], {}, TODAY).children).toBe(2);
  });
});
