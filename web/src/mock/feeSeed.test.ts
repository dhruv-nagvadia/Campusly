import { beforeEach, describe, expect, it } from 'vitest';
import { STRUCTURE_STATUSES } from '@/domain/fees';
import { useFreshMockDb, type MockDb } from './db';
import { ensureBilled, totalsOf } from './feeService';

let db: MockDb;
beforeEach(() => {
  db = useFreshMockDb();
});

describe('flow 11 seed', () => {
  it('has the Trust accounts, heads, rules and matrix', () => {
    expect(db.feeAccounts.filter((a) => a.main)).toHaveLength(1);
    expect(db.feeHeads.filter((h) => h.system).map((h) => h.code).sort()).toEqual(['CHQ', 'LFN', 'OPB']);
    expect(db.concessionRules).toHaveLength(5);
    expect(db.approvalMatrices[0]?.rows.length).toBeGreaterThanOrEqual(10);
  });

  it('gives every class of the Current year an approved structure', () => {
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const classes = db.classes.filter((c) => c.yearId === cur.id);
    for (const c of classes) {
      expect(db.feeStructures.some((s) => s.yearId === cur.id && s.status === 'Approved' && s.classIds.includes(c.id))).toBe(true);
    }
  });

  it('has one structure in every status for the Upcoming year', () => {
    const up = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'upcoming')!;
    const statuses = new Set(db.feeStructures.filter((s) => s.yearId === up.id).map((s) => s.status));
    for (const s of STRUCTURE_STATUSES) expect(statuses.has(s)).toBe(true);
  });

  it('creates items on first use and applies concessions', () => {
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const merit = db.concessions.find((c) => c.status === 'Approved' && c.type === 'Merit')!;
    const items = db.feeItems.filter((i) => i.studentId === merit.studentId && i.yearId === merit.yearId && i.source === 'structure');
    expect(items.length).toBeGreaterThan(0);
    expect(totalsOf(items).concession).toBeGreaterThan(0);
    for (const i of db.feeItems) expect(i.concession).toBeLessThanOrEqual(Math.max(i.amount, 0));
    // anyone else is billed the first time the plan is opened
    const other = db.enrolments.find((e) => e.yearId === cur.id && e.status === 'active' && !db.feeItems.some((i) => i.studentId === e.studentId))!;
    ensureBilled(db, other.studentId, cur.id, Date.now());
    expect(db.feeItems.some((i) => i.studentId === other.studentId && i.source === 'structure')).toBe(true);
  });

  it('keeps request numbers unique and each open record to one request', () => {
    const nos = db.approvalRequests.map((r) => r.seq);
    expect(new Set(nos).size).toBe(nos.length);
    const open = db.approvalRequests.filter((r) => r.status === 'Pending' || r.status === 'Info requested').map((r) => `${r.recordKind}:${r.recordId}`);
    expect(new Set(open).size).toBe(open.length);
  });

  it('stays small enough for browser storage', () => {
    const fees = JSON.stringify({ items: db.feeItems, structures: db.feeStructures, requests: db.approvalRequests });
    expect(fees.length).toBeLessThan(900_000);
  });
});
