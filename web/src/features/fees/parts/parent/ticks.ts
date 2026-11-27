import type { ParentChildDto } from '@/api/dto/online';
import { defaultTickCount } from '@/domain/onlinePay';

/**
 * What a parent has ticked on Fees. Lines are paid in the school's order, so the ticked lines of a child are always the first n
 * lines; the page keeps only that n per child (`picked`). A child that was never touched uses the default.
 */
export type TickCounts = Record<string, number>;

/** How many lines of this child are ticked now. A child that cannot be paid online has none. */
export function ticksOf(child: ParentChildDto, picked: TickCounts, today: string): number {
  if (!child.payable) return 0;
  const n = picked[child.id] ?? defaultTickCount(child.lines.map((l) => l.due), today);
  return Math.min(Math.max(n, 0), child.lines.length);
}

/** A click on line `index` (0 based): ticking a line ticks every line above it, clearing a ticked line clears it and every line below. */
export const afterToggle = (current: number, index: number): number => (index < current ? index : index + 1);

export interface PickSummary {
  total: number;
  children: number;
  lines: number;
  /** What the order is made of, in the order the server needs. */
  picks: { itemId: string; balance: number }[];
}

export function summaryOf(children: ParentChildDto[], picked: TickCounts, today: string): PickSummary {
  const out: PickSummary = { total: 0, children: 0, lines: 0, picks: [] };
  for (const child of children) {
    const ticked = child.lines.slice(0, ticksOf(child, picked, today));
    if (ticked.length === 0) continue;
    out.children += 1;
    out.lines += ticked.length;
    for (const l of ticked) {
      out.total += l.balance;
      out.picks.push({ itemId: l.itemId, balance: l.balance });
    }
  }
  return out;
}
