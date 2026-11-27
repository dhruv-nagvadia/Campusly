import {
  amountFor,
  concessionsFor,
  inStructure,
  joinedInYear,
  pickCategory,
  planItems,
  rebill,
  siblingBeneficiaries,
  SYSTEM_HEADS,
  type ChildFacts,
  type ConcessionLine,
  type ConcessionType,
  type FeeCategory,
  type HandGrant,
  type HeadAmountFacts,
  type RuleFacts,
} from '@/domain/fees';
import type { ClassKey } from '@/domain/school';
import { instalmentMonths, serviceCharges, yearMonths } from '@/domain/services';
import { id } from '@/lib/ids';
import { matrixOf } from './approvalService';
import { applyFinesFor } from './lateFineService';
import type { AcademicYearRecord, EnrolmentRecord, FeeHeadRecord, FeeItemRecord, FeeStructureRecord, MockDb, ServiceEnrolmentRecord, StudentRecord } from './db';

/**
 * Fee building blocks for the mock handlers (flow 11): who is billed from which structure, the items, the recalculation of
 * unpaid items, concessions and the admission advance. Rules are in src/domain/fees.ts; nothing here knows about HTTP.
 */

/**
 * What every Trust gets before its first fee screen: the main receiving account (from the Trust profile), the three system heads,
 * the five concession rules (switched on, no heads chosen yet) and the default approval matrix. Safe to call again.
 */
export function ensureFeeDefaults(db: MockDb, orgId: string, now: number): void {
  const org = db.orgs.find((o) => o.id === orgId);
  if (!org) return;
  if (!db.feeAccounts.some((a) => a.orgId === orgId)) {
    db.feeAccounts.push({
      id: id('fac'),
      orgId,
      holder: org.name,
      shortName: 'Main account',
      bank: 'State Bank of India',
      accountNo: '30000000000',
      ifsc: 'SBIN0000001',
      pan: org.pan || 'AAAAA0000A',
      prefix: '',
      main: true,
      lastNo: 0,
      active: true,
      createdBy: 'Campusly',
      createdAt: now,
    });
  }
  const main = db.feeAccounts.find((a) => a.orgId === orgId && a.main);
  if (main) {
    for (const h of SYSTEM_HEADS) {
      if (db.feeHeads.some((x) => x.orgId === orgId && x.code === h.code && x.system)) continue;
      db.feeHeads.push({ id: id('fhd'), orgId, name: h.name, code: h.code, type: 'System', billing: 'As charged', accountId: main.id, refundable: false, active: true, system: true, createdBy: 'Campusly', createdAt: now });
    }
  }
  if (!db.concessionRules.some((r) => r.orgId === orgId)) {
    const rule = (type: ConcessionType, percent: number, automatic: boolean, note: string): void => {
      db.concessionRules.push({ id: id('crl'), orgId, type, enabled: true, percent, headIds: [], automatic, note, updatedBy: 'Campusly', updatedAt: now });
    };
    rule('Sibling', 10, true, 'Every child except the eldest in the same school.');
    rule('RTE 12(1)(c)', 100, true, 'Fees are claimed from the State, never charged to the parent.');
    rule('Staff ward', 0, false, 'Needs an approved request; set per child.');
    rule('Merit', 0, false, 'Needs an approved request; set per child.');
    rule('Hardship', 0, false, 'Needs an approved request; set per child.');
  }
  matrixOf(db, orgId);
}

export const BILLED_STATUSES = ['active', 'detained'] as const;
const billed = (status: string): boolean => (BILLED_STATUSES as readonly string[]).includes(status);

export const headOf = (db: MockDb, headId: string): FeeHeadRecord | undefined => db.feeHeads.find((h) => h.id === headId);
export const structureOf = (db: MockDb, structureId: string): FeeStructureRecord | undefined => db.feeStructures.find((s) => s.id === structureId);

export function classKeyOf(db: MockDb, classId: string): ClassKey | undefined {
  return db.classes.find((c) => c.id === classId)?.key;
}

/** The approved structure that covers a class in a year (a class is in one live structure, BR-17-06). */
export function structureForClass(db: MockDb, yearId: string, classId: string): FeeStructureRecord | undefined {
  return db.feeStructures.find((s) => s.yearId === yearId && s.status === 'Approved' && s.classIds.includes(classId));
}

/** The Admission fee of the approved structure that covers a class, in rupees (Flow 10 offers use it, Q5). Null when no structure covers the class. */
export function admissionFeeOf(db: MockDb, schoolId: string, yearId: string, classKey: string): { amount: number; structureName: string } | null {
  const cls = db.classes.find((c) => c.schoolId === schoolId && c.yearId === yearId && c.key === classKey);
  const structure = cls && structureForClass(db, yearId, cls.id);
  const head = structure && db.feeHeads.find((h) => h.orgId === structure.orgId && h.name === 'Admission fee' && h.type === 'One-time');
  const row = structure && head && structure.amounts.find((a) => a.headId === head.id && a.category === 'base');
  return structure && row && row.amount > 0 ? { amount: Math.round(row.amount / 100), structureName: structure.name } : null;
}

/** Students enrolled in a year (active or detained), optionally limited to some classes. */
export function billableEnrolments(db: MockDb, schoolId: string, yearId: string, classIds?: readonly string[]): EnrolmentRecord[] {
  return db.enrolments.filter((e) => e.schoolId === schoolId && e.yearId === yearId && billed(e.status) && (!classIds || classIds.includes(e.classId)));
}

/** A child on an Active enrolment of a boarding service is a boarder (flow 11b), in that year or, with no year, in any. */
export function isBoarder(db: MockDb, studentId: string, yearId?: string): boolean {
  return db.serviceEnrolments.some((e) => e.studentId === studentId && e.status === 'Active' && (!yearId || e.yearId === yearId) && db.services.find((x) => x.id === e.serviceId)?.boarding);
}

export function studentCategory(db: MockDb, studentId: string, yearId?: string): FeeCategory {
  const rec = db.feeCategories.find((c) => c.studentId === studentId);
  return pickCategory({ staffWard: !!rec?.staffWard, boarder: isBoarder(db, studentId, yearId) });
}

/** Compulsory total (base amounts, paise) and the all-heads total of the base row. */
export function structureTotals(db: MockDb, s: Pick<FeeStructureRecord, 'amounts'>): { compulsory: number; oneTime: number; base: number } {
  let compulsory = 0;
  let oneTime = 0;
  for (const a of s.amounts) {
    if (a.category !== 'base') continue;
    const type = headOf(db, a.headId)?.type;
    if (type === 'Compulsory') compulsory += a.amount;
    else if (type === 'One-time') oneTime += a.amount;
  }
  return { compulsory, oneTime, base: compulsory + oneTime };
}

/** Heads a structure bills, with the student's category amount applied (a missing category row uses base). */
export function headFacts(db: MockDb, s: FeeStructureRecord, category: FeeCategory): HeadAmountFacts[] {
  const out: HeadAmountFacts[] = [];
  const ids = [...new Set(s.amounts.map((a) => a.headId))];
  for (const headId of ids) {
    const head = headOf(db, headId);
    if (!head || !inStructure(head.type)) continue;
    const amount = amountFor(
      s.amounts.filter((a) => a.headId === headId),
      category,
    );
    if (amount === undefined) continue;
    out.push({ headId, type: head.type, billing: head.billing, amount });
  }
  return out;
}

/** The label of an instalment of a structure ("Q1", "Apr 2027"). Structure items do not store it. */
export const instalmentLabel = (s: FeeStructureRecord | undefined, no: number): string => (no === 0 ? 'Opening balance' : (s?.instalments[no - 1]?.label ?? `Instalment ${no}`));
const laterOf = (a: string, b: string): string => (a > b ? a : b);

export interface BillResult {
  created: number;
  updated: number;
  removed: number;
  credit: number;
}

/**
 * Creates or recalculates the structure items of one student for one year. Unpaid items from `from` (1-based) change to the new
 * figure; an item with money paid is never taken away: a paid amount above the new figure becomes credit (brief section 9).
 */
export function billStudent(db: MockDb, s: FeeStructureRecord, student: StudentRecord, now: number, from = 1): BillResult {
  const year = db.academicYears.find((y) => y.id === s.yearId);
  const result: BillResult = { created: 0, updated: 0, removed: 0, credit: 0 };
  if (!year) return result;
  const category = studentCategory(db, student.id, s.yearId);
  const planned = planItems(headFacts(db, s, category), s.instalments.length, joinedInYear(student.joinedOn, year.start, year.end));
  const existing = db.feeItems.filter((i) => i.studentId === student.id && i.yearId === s.yearId && i.source === 'structure');
  const keep = new Set<string>();

  for (const p of planned) {
    const due = laterOf(s.instalments[p.instalment - 1]?.due ?? year.start, student.joinedOn);
    const have = existing.find((i) => i.headId === p.headId && i.instalment === p.instalment);
    if (!have) {
      const item: FeeItemRecord = {
        id: id('fit'),
        studentId: student.id,
        yearId: s.yearId,
        headId: p.headId,
        instalment: p.instalment,
        amount: p.amount,
        concession: 0,
        paid: 0,
        due,
        source: 'structure',
        structureId: s.id,
      };
      db.feeItems.push(item);
      keep.add(item.id);
      result.created++;
      continue;
    }
    keep.add(have.id);
    have.structureId = s.id;
    if (p.instalment < from) continue;
    if (have.amount !== p.amount) {
      const r = rebill(p.amount, have.paid);
      have.amount = p.amount;
      if (r.credit > 0) {
        have.paid = p.amount;
        db.feeCredits.push({ id: id('fcr'), studentId: student.id, yearId: s.yearId, amount: r.credit, reason: `Fee structure revised: ${have.label} now costs less than was paid`, at: now });
        result.credit += r.credit;
      }
      result.updated++;
    }
    have.due = due;
  }

  // heads or instalments that are no longer in the plan go, unless money was paid against them
  for (const i of existing) {
    if (keep.has(i.id) || i.instalment < from || i.paid > 0) continue;
    db.feeItems.splice(db.feeItems.indexOf(i), 1);
    result.removed++;
  }
  applyAdvance(db, student.id, s.yearId);
  recalcConcessions(db, student.id, s.yearId);
  billServicesOf(db, student.id, s.yearId, now);
  return result;
}

/**
 * Starts or changes billing for a structure (its approval, or a revision from an instalment). The mock keeps its stored table small:
 * a student's items are created the first time anything needs them (`ensureBilled`), so this only recalculates students who
 * already have items. A real server would write every student's rows in one batch. Returns the students the structure bills.
 */
export function billStructure(db: MockDb, s: FeeStructureRecord, now: number, from = 1): { students: number; updated: number; credit: number } {
  let updated = 0;
  let credit = 0;
  const enrolments = billableEnrolments(db, s.schoolId, s.yearId, s.classIds);
  const has = new Set(db.feeItems.filter((i) => i.yearId === s.yearId && i.source === 'structure').map((i) => i.studentId));
  for (const en of enrolments) {
    if (!has.has(en.studentId)) continue;
    const student = db.students.find((x) => x.id === en.studentId);
    if (!student) continue;
    const r = billStudent(db, s, student, now, from);
    updated += r.updated + r.created + r.removed;
    credit += r.credit;
  }
  return { students: enrolments.length, updated, credit };
}

/** Creates the structure items of a student on first use (the fee plan, a concession, the admission) and brings the late fine up to date. */
export function ensureBilled(db: MockDb, studentId: string, yearId: string, now: number): void {
  if (!db.feeItems.some((i) => i.studentId === studentId && i.yearId === yearId && i.source === 'structure')) {
    const student = db.students.find((s) => s.id === studentId);
    const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId && billed(e.status));
    const s = en && structureForClass(db, yearId, en.classId);
    if (student && s) billStudent(db, s, student, now);
  }
  // every fee screen reads a child through here, so the late fine (Flow 12b) is brought up to date on the way
  applyFinesFor(db, studentId, yearId, now);
}

/** Re-bills one student from the structure of their class now (a class change, a category change). */
export function rebillStudent(db: MockDb, studentId: string, yearId: string, now: number): void {
  const student = db.students.find((s) => s.id === studentId);
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId && billed(e.status));
  if (!student || !en) return;
  const s = structureForClass(db, yearId, en.classId);
  if (s) billStudent(db, s, student, now);
  else recalcConcessions(db, studentId, yearId);
}

/* ---------- optional services (flow 11b) ---------- */

/** The months each instalment covers and its due date: from the child's structure, else month by month on the 10th. */
export function serviceTiming(db: MockDb, studentId: string, year: AcademicYearRecord): { groups: string[][]; dues: string[]; structure: FeeStructureRecord | undefined } {
  const months = yearMonths(year.start, year.end);
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === year.id && billed(e.status));
  const structure = en && structureForClass(db, year.id, en.classId);
  if (structure && structure.instalments.length > 0) return { groups: instalmentMonths(months, structure.instalments.length), dues: structure.instalments.map((i) => i.due), structure };
  return { groups: months.map((m) => [m]), dues: months.map((m) => `${m}-10`), structure: undefined };
}

/**
 * Creates or recalculates the items of one service enrolment, one per instalment, for the whole months from `from` to `to`.
 * Unpaid items change to the new figure; money already paid above it becomes credit. Items of a Requested or Rejected row do not exist.
 */
export function billEnrolment(db: MockDb, e: ServiceEnrolmentRecord, now: number): BillResult {
  const result: BillResult = { created: 0, updated: 0, removed: 0, credit: 0 };
  const service = db.services.find((x) => x.id === e.serviceId);
  const option = service?.options.find((o) => o.id === e.optionId);
  const year = db.academicYears.find((y) => y.id === e.yearId);
  if (!service || !option || !year) return result;
  const live = e.status === 'Active' || e.status === 'Stopped';
  const { groups, dues } = serviceTiming(db, e.studentId, year);
  const charges = live && e.to >= e.from ? serviceCharges({ billing: service.billing, fee: option.fee, from: e.from, to: e.to, groups, dues }) : [];
  const existing = db.feeItems.filter((i) => i.enrolmentId === e.id);
  const keep = new Set<string>();
  const credit = (amount: number): void => {
    db.feeCredits.push({ id: id('fcr'), studentId: e.studentId, yearId: e.yearId, amount, reason: `${service.name}: now costs less than was paid`, at: now });
    result.credit += amount;
  };
  for (const c of charges) {
    const have = existing.find((i) => i.instalment === c.instalment);
    if (!have) {
      db.feeItems.push({ id: id('fit'), studentId: e.studentId, yearId: e.yearId, headId: service.headId, instalment: c.instalment, label: `${service.name} · ${option.label}`, amount: c.amount, concession: 0, paid: 0, due: c.due, source: 'service', enrolmentId: e.id });
      result.created++;
      continue;
    }
    keep.add(have.id);
    have.label = `${service.name} · ${option.label}`;
    if (have.amount !== c.amount) {
      const r = rebill(c.amount, have.paid);
      have.amount = c.amount;
      if (r.credit > 0) {
        have.paid = c.amount;
        credit(r.credit);
      }
      result.updated++;
    }
    if (have.paid === 0) have.due = c.due;
  }
  for (const i of existing) {
    if (keep.has(i.id)) continue;
    if (i.paid > 0) credit(i.paid);
    db.feeItems.splice(db.feeItems.indexOf(i), 1);
    result.removed++;
  }
  return result;
}

/** Re-bills every service enrolment of a student in a year (the structure or the category changed). */
export function billServicesOf(db: MockDb, studentId: string, yearId: string, now: number): void {
  for (const e of db.serviceEnrolments.filter((x) => x.studentId === studentId && x.yearId === yearId)) billEnrolment(db, e, now);
}

/** Money paid before a structure existed (Q5): set against the one-time Admission fee item once it is billed. */
export function applyAdvance(db: MockDb, studentId: string, yearId: string): void {
  const credit = db.feeCredits.find((c) => c.studentId === studentId && c.yearId === yearId && c.kind === 'admission_advance' && c.amount > 0);
  if (!credit) return;
  const item = db.feeItems.find((i) => i.studentId === studentId && i.yearId === yearId && i.source === 'structure' && headOf(db, i.headId)?.type === 'One-time' && i.paid === 0);
  if (!item) return;
  const used = Math.min(item.amount, credit.amount);
  item.paid = used;
  credit.amount -= used;
  if (credit.amount <= 0) db.feeCredits.splice(db.feeCredits.indexOf(credit), 1);
}

/* ---------- concessions on unpaid items ---------- */

export function ruleFacts(db: MockDb, orgId: string): RuleFacts[] {
  return db.concessionRules.filter((r) => r.orgId === orgId).map((r) => ({ type: r.type, percent: r.percent, headIds: r.headIds, enabled: r.enabled }));
}

/** The children of a family enrolled in a year, as facts for the sibling rule. */
export function childrenOf(db: MockDb, familyId: string, yearId: string): ChildFacts[] {
  const out: ChildFacts[] = [];
  for (const st of db.students.filter((x) => x.familyId === familyId)) {
    const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === yearId && billed(e.status));
    const key = en && classKeyOf(db, en.classId);
    if (key) out.push({ studentId: st.id, classKey: key, admissionNo: st.admissionNo, schoolId: st.schoolId });
  }
  return out;
}

export function handGrants(db: MockDb, studentId: string, yearId: string): HandGrant[] {
  return db.concessions
    .filter((c) => c.studentId === studentId && c.yearId === yearId && (c.status === 'Approved' || (c.status === 'Ended' && c.endedFrom && c.endedFrom > 1)))
    .map((c) => ({
      concessionId: c.id,
      type: c.type,
      headIds: c.headIds,
      ...(c.status === 'Ended' && c.endedFrom ? { lastInstalment: c.endedFrom - 1 } : {}),
      ...(c.percent !== undefined ? { percent: c.percent } : {}),
      ...(c.fixed !== undefined ? { fixed: c.fixed } : {}),
    }));
}

/**
 * Recomputes concessions for the student's unpaid structure items only (BR-18-09). An item with money paid keeps what it had.
 */
export function recalcConcessions(db: MockDb, studentId: string, yearId: string): void {
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return;
  const items = db.feeItems.filter((i) => i.studentId === studentId && i.yearId === yearId && i.source === 'structure' && i.paid === 0);
  if (items.length === 0) return;
  const siblings = siblingBeneficiaries(childrenOf(db, student.familyId, yearId));
  const lines = concessionsFor(
    items.map((i) => ({ key: i.id, headId: i.headId, amount: i.amount, instalment: i.instalment })),
    { rte: student.rte, siblingBeneficiary: siblings.has(student.id), rules: ruleFacts(db, student.orgId), grants: handGrants(db, studentId, yearId) },
  );
  for (const i of items) {
    const l = lines.get(i.id) ?? [];
    if (l.length > 0) i.concessions = l;
    else delete i.concessions;
    i.concession = l.reduce((sum, x) => sum + x.amount, 0);
  }
}

export interface ProjectedItem {
  headId: string;
  instalment: number;
  amount: number;
  paid: number;
  concessions: ConcessionLine[];
}

/**
 * What a student's structure items are, without writing anything: the stored items when they exist, otherwise the plan of the
 * approved structure with concessions applied. Used for counts and values on screens (the "Value this year" of a rule).
 */
export function projectedItems(db: MockDb, studentId: string, yearId: string): ProjectedItem[] {
  const stored = db.feeItems.filter((i) => i.studentId === studentId && i.yearId === yearId && i.source === 'structure');
  if (stored.length > 0) return stored.map((i) => ({ headId: i.headId, instalment: i.instalment, amount: i.amount, paid: i.paid, concessions: i.concessions ?? [] }));
  const student = db.students.find((x) => x.id === studentId);
  const year = db.academicYears.find((y) => y.id === yearId);
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId && billed(e.status));
  const s = en && structureForClass(db, yearId, en.classId);
  if (!student || !year || !s) return [];
  const planned = planItems(headFacts(db, s, studentCategory(db, studentId, yearId)), s.instalments.length, joinedInYear(student.joinedOn, year.start, year.end));
  const siblings = siblingBeneficiaries(childrenOf(db, student.familyId, yearId));
  const lines = concessionsFor(
    planned.map((p, n) => ({ key: String(n), headId: p.headId, amount: p.amount, instalment: p.instalment })),
    { rte: student.rte, siblingBeneficiary: siblings.has(student.id), rules: ruleFacts(db, student.orgId), grants: handGrants(db, studentId, yearId) },
  );
  return planned.map((p, n) => ({ headId: p.headId, instalment: p.instalment, amount: p.amount, paid: 0, concessions: lines.get(String(n)) ?? [] }));
}

/** Recalculates every student of a family (a rule changed, a child left). */
export function recalcFamily(db: MockDb, familyId: string, yearId: string): void {
  for (const st of db.students.filter((x) => x.familyId === familyId)) recalcConcessions(db, st.id, yearId);
}

/** Recalculates unpaid concessions for every student of a Trust (a rule changed). */
export function recalcOrg(db: MockDb, orgId: string): void {
  const years = db.academicYears.filter((y) => y.orgId === orgId && (y.status === 'current' || y.status === 'upcoming'));
  for (const y of years) {
    const seen = new Set<string>();
    for (const i of db.feeItems) {
      if (i.yearId !== y.id || seen.has(i.studentId)) continue;
      seen.add(i.studentId);
      recalcConcessions(db, i.studentId, y.id);
    }
  }
}

/* ---------- totals ---------- */

export interface FeeTotals {
  amount: number;
  concession: number;
  paid: number;
  balance: number;
  credit: number;
}

export function totalsOf(items: readonly FeeItemRecord[], credit = 0): FeeTotals {
  let amount = 0;
  let concession = 0;
  let paid = 0;
  for (const i of items) {
    amount += i.amount;
    concession += i.concession;
    paid += i.paid;
  }
  return { amount, concession, paid, balance: amount - concession - paid, credit };
}

export const creditOf = (db: MockDb, studentId: string, yearId: string): number =>
  db.feeCredits.filter((c) => c.studentId === studentId && c.yearId === yearId && c.kind !== 'admission_advance').reduce((s, c) => s + c.amount, 0);

/** Unpaid amount of the items a concession would touch, for the rupee value of a percent request. */
export function unpaidFor(db: MockDb, studentId: string, yearId: string, headIds: readonly string[]): number {
  return db.feeItems.filter((i) => i.studentId === studentId && i.yearId === yearId && i.paid === 0 && headIds.includes(i.headId)).reduce((s, i) => s + i.amount, 0);
}
