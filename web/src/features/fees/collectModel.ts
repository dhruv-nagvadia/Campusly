import type { CollectLineDto, CollectStudentDto, PayPreviewDto } from '@/api/dto/collection';
import { chequeProblems, payAll, payUpTo, referenceError, REMARK_MAX, spreadAmount, type LinePay, type OpenLine, type PayMode } from '@/domain/collection';
import { rupeeText, toPaise } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import type { FormErrors } from '../students/forms';

/**
 * Flow 12a, screen 2 (Collect fees): the pure part of the counter. What is ticked, what each line pays, the totals, the groups
 * and the idempotency key. Money is in paise; a typed amount is whole rupees as text.
 */

/** A line of the child (or of a brother or sister) with who it belongs to and its place in the order. */
export interface DeskLine extends CollectLineDto {
  studentId: string;
  studentName: string;
  childIndex: number;
  index: number;
}

/** A ticked line: the rupee text in the Pay now box and the balance that was on screen when it was ticked. */
export interface Pick {
  text: string;
  seen: number;
}
export type Picks = Record<string, Pick>;

export interface LineView {
  line: DeskLine;
  ticked: boolean;
  text: string;
  /** Paise to pay, or null when the box is empty or not a number. */
  pay: number | null;
  /** Shown at once: "Pay no more than Rs <balance>." */
  over: string | null;
  /** Shown after a failed Collect: "Enter an amount." */
  missing: string | null;
}

export interface Group {
  key: string;
  studentId: string;
  title: string;
  views: LineView[];
  balance: number;
  allTicked: boolean;
}

export interface Totals {
  count: number;
  total: number;
  credit: number;
  received: number;
  balance: number;
  after: number;
  perChild: { id: string; name: string; total: number }[];
}

export const deskLines = (children: CollectStudentDto[]): DeskLine[] =>
  children.flatMap((c, childIndex) => c.lines.map((l, index) => ({ ...l, studentId: c.id, studentName: c.name, childIndex, index })));

/** Paise as the text of a Pay now box ("1200"). */
export const payText = (paise: number): string => String(paise / 100);

/** The box text as paise, or null when it is not an amount above zero. */
export function parsePay(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const paise = toPaise(Number(t));
  return paise > 0 ? paise : null;
}

export function viewsOf(lines: DeskLine[], picks: Picks): LineView[] {
  return lines.map((line) => {
    const pick = picks[line.itemId];
    if (!pick) return { line, ticked: false, text: '', pay: null, over: null, missing: null };
    const pay = parsePay(pick.text);
    return {
      line,
      ticked: true,
      text: pick.text,
      pay,
      over: pay !== null && pay > line.balance ? `Pay no more than ${rupeeText(line.balance)}.` : null,
      missing: pay === null ? 'Enter an amount.' : null,
    };
  });
}

/** Lines grouped by child, then by instalment; the opening balance group is first because the server sends it first. */
export function groupViews(views: LineView[]): Group[] {
  const groups: Group[] = [];
  for (const v of views) {
    const key = `${v.line.studentId}|${v.line.opening ? 'opening' : v.line.period}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, studentId: v.line.studentId, title: v.line.opening ? 'Opening balance' : v.line.period, views: [], balance: 0, allTicked: true };
      groups.push(g);
    }
    g.views.push(v);
    g.balance += v.line.balance;
    if (!v.ticked) g.allTicked = false;
  }
  return groups;
}

export function totalsOf(views: LineView[], children: { id: string; name: string; credit: number }[], useCredit: boolean): Totals {
  const ticked = views.filter((v) => v.ticked);
  const perChild = children.map((c) => ({ id: c.id, name: c.name, total: ticked.filter((v) => v.line.studentId === c.id).reduce((s, v) => s + (v.pay ?? 0), 0) }));
  const total = perChild.reduce((s, c) => s + c.total, 0);
  // the same share the server makes: each child's own credit, never more than that child pays
  const credit = useCredit ? children.reduce((s, c) => s + Math.min(c.credit, perChild.find((p) => p.id === c.id)?.total ?? 0), 0) : 0;
  const balance = views.reduce((s, v) => s + v.line.balance, 0);
  return { count: ticked.length, total, credit, received: total - credit, balance, after: Math.max(0, balance - total), perChild };
}

/* ---------- quick ways to pick ---------- */

const openOf = (l: DeskLine): OpenLine => ({ id: l.itemId, instalment: l.instalment, opening: l.opening, due: l.due, headOrder: l.childIndex * 1000 + l.index, balance: l.balance });

export function picksFrom(pays: LinePay[], lines: DeskLine[]): Picks {
  const out: Picks = {};
  for (const p of pays) {
    const line = lines.find((l) => l.itemId === p.id);
    if (line) out[p.id] = { text: payText(p.pay), seen: line.balance };
  }
  return out;
}

export const pickAll = (lines: DeskLine[]): Picks => picksFrom(payAll(lines.map(openOf)), lines);
export const pickUpTo = (lines: DeskLine[], instalment: number): Picks => picksFrom(payUpTo(lines.map(openOf), instalment), lines);

/** A typed total spread in the order of the allocation rule. `left` is what no line could take. */
export function pickAmount(lines: DeskLine[], paise: number): { picks: Picks; left: number; covers: { line: DeskLine; pay: number }[] } {
  const { pays, left } = spreadAmount(lines.map(openOf), paise);
  const picks = picksFrom(pays, lines);
  const covers = pays.flatMap((p) => {
    const line = lines.find((l) => l.itemId === p.id);
    return line ? [{ line, pay: p.pay }] : [];
  });
  return { picks, left, covers };
}

/* ---------- text ---------- */

/** "2 receipts will be made: BOP/26/000124 (Main account, ₹ 17,500) and TRN/26/000031 (Transport firm, ₹ 1,200)." */
export function receiptsSentence(p: PayPreviewDto, family: boolean): string {
  const parts = p.receipts.map((r) => `${r.no} (${family ? `${r.studentName}, ` : ''}${r.account}, ${formatPaise(r.total)})`);
  if (parts.length === 0) return '';
  const joined = parts.length === 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
  return `${parts.length} receipt${parts.length === 1 ? '' : 's'} will be made: ${joined}.`;
}

/** "Term 1 tuition (₹ 5,000)" for the lines a typed amount covers; a part paid line says so. */
export const coverText = (c: { line: DeskLine; pay: number }, family: boolean): string =>
  `${family ? `${c.line.studentName}: ` : ''}${c.line.headName}, ${c.line.period} (${formatPaise(c.pay)}${c.pay < c.line.balance ? ', part' : ''})`;

/** A new idempotency key. */
export const newKey = (): string => globalThis.crypto?.randomUUID?.() ?? `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/** "Collect Rs 18,700"; when credit pays everything there is no money to take. */
export const collectLabel = (t: Totals): string => (t.received === 0 && t.credit > 0 ? 'Pay from credit' : `Collect ${rupeeText(t.received)}`);

/* ---------- the money form ---------- */

/** What the cashier types in "Take the money". */
export interface MoneyForm {
  mode: PayMode;
  reference: string;
  chequeNumber: string;
  bank: string;
  chequeDate: string;
  remark: string;
  tendered: string;
}

export const EMPTY_MONEY: MoneyForm = { mode: 'Cash', reference: '', chequeNumber: '', bank: '', chequeDate: '', remark: '', tendered: '' };

/** The same checks the server makes on mode, reference, cheque and remark; `takesMoney` is false when credit pays everything. */
export function moneyErrors(form: MoneyForm, takesMoney: boolean, today: string, received: number): FormErrors {
  const out: FormErrors = {};
  if (form.remark.trim().length > REMARK_MAX) out.remark = `Use ${REMARK_MAX} characters or fewer.`;
  if (!takesMoney) return out;
  if (form.mode === 'Cheque') {
    const p = chequeProblems({ number: form.chequeNumber, bank: form.bank, date: form.chequeDate }, today);
    if (p.number) out.chequeNumber = p.number;
    if (p.bank) out.bank = p.bank;
    if (p.date) out.chequeDate = p.date;
  } else {
    const r = referenceError(form.mode, form.reference);
    if (r) out.reference = r;
  }
  if (form.mode === 'Cash' && form.tendered) {
    const t = parsePay(form.tendered);
    if (t === null) out.tendered = 'Enter the amount received.';
    else if (t < received) out.tendered = `Amount tendered is less than ${rupeeText(received)}.`;
  }
  return out;
}

/** After the lines were loaded again: drop ticks of lines that are gone, and take the new balance where it changed. */
export function rebasePicks(picks: Picks, balances: Map<string, number>): Picks {
  const out: Picks = {};
  for (const [id, pick] of Object.entries(picks)) {
    const balance = balances.get(id);
    if (balance === undefined) continue;
    out[id] = balance === pick.seen ? pick : { text: payText(balance), seen: balance };
  }
  return out;
}
