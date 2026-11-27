import { fineAmount } from '@/domain/dues';
import { id } from '@/lib/ids';
import type { FeeItemRecord, MockDb } from './db';

/**
 * Flow 12b: the late fine, charged by the school's rule when a fee screen reads a child (R9; there is no clock in the mock).
 * One fine item (source `fine`, head Late fine) per child per instalment. It only grows (the day count and the cap are in
 * domain/dues.ts), it stops growing once the compulsory fees of that instalment are paid, and it is never charged on a fine.
 * This file must not import feeService or collectionService (feeService calls it from ensureBilled).
 */

const IST_MS = 19_800_000;
const istDay = (now: number): string => new Date(now + IST_MS).toISOString().slice(0, 10);

/** Compulsory structure fees carry a fine; optional services, one-time fees, opening balances and other charges do not. */
const finable = (db: MockDb, i: FeeItemRecord): boolean => i.source === 'structure' && db.feeHeads.find((h) => h.id === i.headId)?.type === 'Compulsory';

function apply(db: MockDb, schoolId: string, yearId: string, studentIds: ReadonlySet<string>, now: number): void {
  const rule = db.fineRules.find((r) => r.schoolId === schoolId);
  if (!rule?.enabled) return;
  const year = db.academicYears.find((y) => y.id === yearId && y.schoolId === schoolId);
  if (!year || year.status !== 'current') return;
  const school = db.schools.find((s) => s.id === schoolId);
  const head = school && db.feeHeads.find((h) => h.orgId === school.orgId && h.code === 'LFN');
  if (!head) return;
  const today = istDay(now);
  const groups = new Map<string, FeeItemRecord[]>();
  for (const i of db.feeItems) {
    if (i.yearId !== yearId || !studentIds.has(i.studentId) || !finable(db, i)) continue;
    const key = `${i.studentId}|${i.instalment}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  for (const list of groups.values()) {
    const first = list[0] as FeeItemRecord;
    const open = list.reduce((n, i) => n + Math.max(0, i.amount - i.concession - i.paid), 0);
    if (open <= 0) continue;
    const due = list.reduce((d, i) => (i.due < d ? i.due : d), first.due);
    const target = fineAmount(rule, due, today);
    if (target <= 0) continue;
    const existing = db.feeItems.find((i) => i.source === 'fine' && i.studentId === first.studentId && i.yearId === yearId && i.instalment === first.instalment);
    if (existing && target <= existing.amount) continue;
    const delta = target - (existing?.amount ?? 0);
    if (existing) existing.amount = target;
    else db.feeItems.push({ id: id('fit'), studentId: first.studentId, yearId, headId: head.id, instalment: first.instalment, label: 'Late fine', amount: target, concession: 0, paid: 0, due, source: 'fine', ...(first.structureId ? { structureId: first.structureId } : {}) });
    db.ledger.push({ id: id('led'), studentId: first.studentId, yearId, at: now, kind: 'Fine', detail: existing ? 'Late fine increased' : 'Late fine', amount: delta, effect: delta, by: 'System' });
  }
}

/** Brings the fine of one child up to date. Does nothing while the school's rule is off or was never set. */
export function applyFinesFor(db: MockDb, studentId: string, yearId: string, now: number): void {
  const st = db.students.find((s) => s.id === studentId);
  if (st) apply(db, st.schoolId, yearId, new Set([studentId]), now);
}

/** Brings the fines of every child of the school up to date (the defaulters list). */
export function applyFinesSchool(db: MockDb, schoolId: string, yearId: string, now: number): void {
  if (!db.fineRules.some((r) => r.schoolId === schoolId && r.enabled)) return;
  apply(db, schoolId, yearId, new Set(db.enrolments.filter((e) => e.schoolId === schoolId && e.yearId === yearId).map((e) => e.studentId)), now);
}
