import type { ApproverRole, HistoryKind } from '@/domain/approvals';
import {
  generateInstalments,
  increased,
  toPaise,
  OPENING_HEAD_CODE,
  type FeeCategory,
  type InstalmentPlan,
  type HeadBilling,
  type HeadType,
  type StructureStatus,
} from '@/domain/fees';
import { CLASS_KEYS, type ClassKey } from '@/domain/school';
import { id } from '@/lib/ids';
import type {
  AcademicYearRecord,
  ApprovalRequestRecord,
  FeeHeadRecord,
  FeeStructureRecord,
  MockDb,
  StructureAmountRecord,
  StudentConcessionRecord,
} from './db';
import { addMonths, monthOf } from '@/domain/services';
import { billEnrolment, ensureBilled, ensureFeeDefaults, structureTotals } from './feeService';

/**
 * Demo data of flow 11. Demo Education Trust gets its receiving accounts, fee heads, concession rules and approval matrix. Demo School
 * Bopal gets approved structures for every class of its Current year (all students billed), and for the Upcoming year one structure
 * in each status: Draft, Principal review, Trustee approval, Returned, Approved (after a revision, with the first version Superseded).
 * A few concessions are Approved, Pending, Rejected or waiting for information, with their requests. Students at other schools
 * have nothing yet: their Trust's accounts and rules are made on first use.
 */

const DAY = 86_400_000;
const rs = toPaise;

interface Group {
  name: string;
  keys: ClassKey[];
  plan: InstalmentPlan;
  /** Yearly rupees per head code. */
  amounts: Record<string, number>;
  /** FRC-approved yearly fee (rupees), when the school has an order for these classes. */
  frc?: number;
  /** Extra yearly tuition (rupees) for a boarder: the structure has a Boarder column. */
  boarder?: number;
}

const GROUPS: Group[] = [
  { name: 'Pre-primary (Nursery to Sr KG)', keys: ['nursery', 'jr_kg', 'sr_kg'], plan: 'Quarterly', amounts: { TUI: 36000, ANN: 3000, ADM: 8000, CAU: 5000 } },
  { name: 'Primary (Classes 1 to 5)', keys: ['1', '2', '3', '4', '5'], plan: 'Quarterly', amounts: { TUI: 48000, COM: 4000, ANN: 3500, EXM: 1500, ADM: 10000, CAU: 5000 } },
  { name: 'Middle (Classes 6 to 8)', keys: ['6', '7', '8'], plan: 'Quarterly', amounts: { TUI: 56000, COM: 4800, LAB: 3000, ANN: 4000, EXM: 2000, ADM: 10000, CAU: 5000 }, frc: 72000, boarder: 24000 },
  { name: 'Secondary (Classes 9 and 10)', keys: ['9', '10'], plan: 'Quarterly', amounts: { TUI: 64000, COM: 5000, LAB: 4000, ANN: 4500, EXM: 2500, ADM: 12000, CAU: 5000 }, frc: 82000, boarder: 30000 },
  { name: 'Senior (Classes 11 and 12)', keys: ['11', '12'], plan: 'Half-yearly', amounts: { TUI: 72000, COM: 5000, LAB: 6000, ANN: 5000, EXM: 3000, ADM: 12000, CAU: 5000 }, boarder: 36000 },
];

export function seedFees(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const cur = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const up = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'upcoming');
  if (!school || !cur || !up) return;
  const orgId = school.orgId;
  const person = (pid: string) => db.people.find((p) => p.id === pid);
  const rakesh = person('per_rakesh');
  const kiran = person('per_kiran');
  const harish = person('per_harish');
  const anil = person('per_anil');
  if (!rakesh || !kiran || !harish || !anil) return;
  const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);

  ensureFeeDefaults(db, orgId, now - 300 * DAY);
  const main = db.feeAccounts.find((a) => a.orgId === orgId && a.main);
  if (!main) return;
  const transport = { id: id('fac'), orgId, holder: 'Demo Transport Services', shortName: 'Transport firm', bank: 'HDFC Bank', accountNo: '50200012345678', ifsc: 'HDFC0001234', pan: 'AACFD4321K', prefix: 'TRN', main: false, lastNo: 0, active: true, createdBy: 'Harish Patel', createdAt: now - 250 * DAY };
  const canteen = { id: id('fac'), orgId, holder: 'Sunrise Caterers', shortName: 'Caterer', bank: 'Bank of Baroda', accountNo: '12340100012345', ifsc: 'BARB0BOPALX', pan: 'AAGFS7788Q', prefix: 'CAN', main: false, lastNo: 0, active: true, createdBy: 'Harish Patel', createdAt: now - 250 * DAY };
  db.feeAccounts.push(transport, canteen);

  const head = (code: string, name: string, type: HeadType, billing: HeadBilling, accountId: string, refundable = false): FeeHeadRecord => {
    const h: FeeHeadRecord = { id: id('fhd'), orgId, name, code, type, billing, accountId, refundable, active: true, system: false, createdBy: 'Rakesh Shah', createdAt: now - 280 * DAY };
    db.feeHeads.push(h);
    return h;
  };
  const heads: Record<string, FeeHeadRecord> = {
    TUI: head('TUI', 'Tuition fee', 'Compulsory', 'Per instalment', main.id),
    COM: head('COM', 'Computer fee', 'Compulsory', 'Per instalment', main.id),
    LAB: head('LAB', 'Science lab fee', 'Compulsory', 'Per instalment', main.id),
    ANN: head('ANN', 'Annual charges', 'Compulsory', 'Annual', main.id),
    EXM: head('EXM', 'Examination fee', 'Compulsory', 'Annual', main.id),
    ADM: head('ADM', 'Admission fee', 'One-time', 'One-time', main.id),
    CAU: head('CAU', 'Caution deposit', 'One-time', 'One-time', main.id, true),
    TRA: head('TRA', 'Transport fee', 'Optional service', 'Monthly (service)', transport.id),
    LUN: head('LUN', 'Lunch', 'Optional service', 'Monthly (service)', canteen.id),
    UNI: head('UNI', 'Uniform', 'Ad-hoc', 'As charged', main.id),
    HOS: head('HOS', 'Hostel fee', 'Optional service', 'Monthly (service)', main.id),
    ACT: head('ACT', 'Activity fee', 'Optional service', 'One-time', main.id),
  };
  const opening = db.feeHeads.find((h) => h.orgId === orgId && h.code === OPENING_HEAD_CODE);

  // concession rules: sibling on tuition; RTE on tuition, computer, lab and examination
  for (const r of db.concessionRules.filter((x) => x.orgId === orgId)) {
    if (r.type === 'Sibling') r.headIds = [heads.TUI!.id];
    if (r.type === 'RTE 12(1)(c)') r.headIds = [heads.TUI!.id, heads.COM!.id, heads.LAB!.id, heads.EXM!.id];
    if (r.type === 'Staff ward' || r.type === 'Merit' || r.type === 'Hardship') r.headIds = [heads.TUI!.id];
  }

  // a delegation: the Principal covers a leave with the Vice Principal (ended: shows as "Off")
  const sunita = person('per_sunita');
  if (sunita) db.delegations.push({ id: id('dlg'), orgId, schoolId: school.id, role: 'principal', fromId: kiran.id, toId: sunita.id, until: addDays(today, -9), enabled: true, createdAt: now - 20 * DAY });

  let seq = 0;
  const req = (r: Omit<ApprovalRequestRecord, 'id' | 'orgId' | 'seq' | 'attachments' | 'history' | 'waitingSince' | 'createdAt' | 'updatedAt'> & { history: { kind: HistoryKind; by: { id: string; name: string }; daysAgo: number; note?: string; otpUsed?: boolean }[]; daysAgo: number; attachments?: { name: string; size: number }[] }): ApprovalRequestRecord => {
    seq += 1;
    const history = r.history.map((h) => ({ id: id('rh'), kind: h.kind, actorId: h.by.id, actorName: h.by.name, at: now - h.daysAgo * DAY, ...(h.note ? { note: h.note } : {}), ...(h.otpUsed ? { otpUsed: true } : {}) }));
    const last = history[history.length - 1];
    const { history: _h, daysAgo, attachments, ...rest } = r;
    void _h;
    const rec: ApprovalRequestRecord = { ...rest, id: id('req'), orgId, seq, attachments: attachments ?? [], history, waitingSince: last?.at ?? now - daysAgo * DAY, createdAt: now - daysAgo * DAY, updatedAt: last?.at ?? now - daysAgo * DAY };
    db.approvalRequests.push(rec);
    return rec;
  };

  /* ---------- structures ---------- */

  const classIds = (year: AcademicYearRecord, keys: ClassKey[]): string[] => db.classes.filter((c) => c.yearId === year.id && c.schoolId === school.id && keys.includes(c.key)).map((c) => c.id);
  const makeAmounts = (g: Group, percent: number): StructureAmountRecord[] => {
    const out: StructureAmountRecord[] = [];
    for (const [code, rupees] of Object.entries(g.amounts)) {
      const h = heads[code];
      if (!h) continue;
      const amount = h.type === 'Compulsory' ? increased(rs(rupees), percent) : rs(rupees);
      out.push({ headId: h.id, category: 'base', amount });
      if (code === 'TUI') out.push({ headId: h.id, category: 'staff_ward' as FeeCategory, amount: Math.round(amount / 2 / 10000) * 10000 });
      if (code === 'TUI' && g.boarder) out.push({ headId: h.id, category: 'boarder' as FeeCategory, amount: amount + increased(rs(g.boarder), percent) });
    }
    return out;
  };
  const structure = (year: AcademicYearRecord, g: Group, o: { status: StructureStatus; version?: number; percent: number; seriesId?: string; daysAgo: number; frc?: boolean; effectiveFrom?: number; revisionReason?: string; returnNote?: string; name?: string }): FeeStructureRecord => {
    const sid = id('fst');
    const amounts = makeAmounts(g, o.percent);
    const s: FeeStructureRecord = {
      id: sid,
      orgId,
      schoolId: school.id,
      yearId: year.id,
      name: o.name ?? g.name,
      classIds: classIds(year, g.keys),
      plan: g.plan,
      frcApplies: o.frc ?? !!g.frc,
      ...(g.frc && (o.frc ?? true) ? { frcAmount: increased(rs(g.frc), o.percent), frcOrder: `FRC/${year.name.slice(0, 4)}/BOP/${CLASS_KEYS.indexOf(g.keys[0] ?? 'nursery') + 101}` } : {}),
      status: o.status,
      version: o.version ?? 1,
      seriesId: o.seriesId ?? sid,
      amounts,
      instalments: generateInstalments(g.plan, year.start),
      ...(o.effectiveFrom ? { effectiveFrom: o.effectiveFrom } : {}),
      ...(o.revisionReason ? { revisionReason: o.revisionReason } : {}),
      preparedById: rakesh.id,
      preparedBy: rakesh.name,
      ...(o.returnNote ? { returnNote: o.returnNote } : {}),
      history: [{ at: now - o.daysAgo * DAY, by: rakesh.name, text: o.version && o.version > 1 ? `Revision ${o.version} started` : 'Created' }],
      createdAt: now - o.daysAgo * DAY,
      updatedAt: now - Math.max(0, o.daysAgo - 1) * DAY,
    };
    if (g.frc && s.frcAmount !== undefined) {
      // keep the seeded structures inside the FRC limit
      const { compulsory } = structureTotals(db, { amounts });
      if (compulsory > s.frcAmount) s.frcAmount = compulsory;
    }
    db.feeStructures.push(s);
    return s;
  };
  const amountOf = (s: FeeStructureRecord): number => structureTotals(db, s).compulsory;
  const approve = (s: FeeStructureRecord, daysAgo: number): void => {
    s.status = 'Approved';
    s.approvedAt = now - daysAgo * DAY;
    s.history.push({ at: now - (daysAgo + 2) * DAY, by: rakesh.name, text: 'Submitted for review' }, { at: now - (daysAgo + 1) * DAY, by: kiran.name, text: 'Reviewed and sent to the Trustee' }, { at: now - daysAgo * DAY, by: harish.name, text: 'Approved and locked' });
  };

  // current year: every class has an approved structure
  GROUPS.forEach((g, n) => {
    const s = structure(cur, g, { status: 'Approved', percent: 0, daysAgo: 150 - n });
    approve(s, 140 - n);
    const r1 = req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: s.id, amount: amountOf(s), title: `Review fee structure: ${s.name} · ${cur.name}`, detail: 'Fees for the new year, same as last year.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'principal', status: 'Approved', payload: { step: 'review' }, appliedAt: now - 141 * DAY, daysAgo: 142, history: [{ kind: 'Raised', by: rakesh, daysAgo: 142 }, { kind: 'Approved', by: kiran, daysAgo: 141 }] });
    const r2 = req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: s.id, amount: amountOf(s), title: `Approve fee structure: ${s.name} · ${cur.name}`, detail: 'Fees for the new year, same as last year.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'trustee', status: 'Approved', payload: { step: 'approve' }, appliedAt: now - 140 * DAY, daysAgo: 141, history: [{ kind: 'Raised', by: rakesh, daysAgo: 141 }, { kind: 'Approved', by: harish, daysAgo: 140, otpUsed: true }] });
    void r1;
    s.requestId = r2.id;
  });

  // upcoming year: one structure in each status
  const [pre, primary, middle, secondary, senior] = GROUPS as [Group, Group, Group, Group, Group];
  const sDraft = structure(up, pre, { status: 'Draft', percent: 8, daysAgo: 6 });
  void sDraft;
  const sReview = structure(up, primary, { status: 'Principal review', percent: 8, daysAgo: 4 });
  sReview.history.push({ at: now - 3 * DAY, by: rakesh.name, text: 'Submitted for review' });
  sReview.requestId = req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: sReview.id, amount: amountOf(sReview), title: `Review fee structure: ${sReview.name} · ${up.name}`, detail: 'Eight percent increase on last year. Admission fee unchanged.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'principal', status: 'Pending', payload: { step: 'review' }, daysAgo: 3, history: [{ kind: 'Raised', by: rakesh, daysAgo: 3 }] }).id;

  const sTrustee = structure(up, middle, { status: 'Trustee approval', percent: 8, daysAgo: 8 });
  sTrustee.history.push({ at: now - 6 * DAY, by: rakesh.name, text: 'Submitted for review' }, { at: now - 4 * DAY, by: kiran.name, text: 'Reviewed and sent to the Trustee' });
  req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: sTrustee.id, amount: amountOf(sTrustee), title: `Review fee structure: ${sTrustee.name} · ${up.name}`, detail: 'Eight percent increase; FRC order attached by reference.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'principal', status: 'Approved', payload: { step: 'review' }, appliedAt: now - 4 * DAY, daysAgo: 6, history: [{ kind: 'Raised', by: rakesh, daysAgo: 6 }, { kind: 'Approved', by: kiran, daysAgo: 4, note: 'Checked against the FRC order.' }] });
  sTrustee.requestId = req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: sTrustee.id, amount: amountOf(sTrustee), title: `Approve fee structure: ${sTrustee.name} · ${up.name}`, detail: 'Eight percent increase; FRC order attached by reference.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'trustee', status: 'Pending', payload: { step: 'approve' }, daysAgo: 4, history: [{ kind: 'Raised', by: rakesh, daysAgo: 4 }] }).id;

  const sReturned = structure(up, secondary, { status: 'Returned', percent: 12, daysAgo: 12, returnNote: 'Twelve percent is above what the FRC order allows. Bring it to the approved fee.' });
  sReturned.history.push({ at: now - 10 * DAY, by: rakesh.name, text: 'Submitted for review' }, { at: now - 9 * DAY, by: kiran.name, text: 'Returned: Twelve percent is above what the FRC order allows. Bring it to the approved fee.' });
  req({ action: 'fee_structure', schoolId: school.id, recordKind: 'structure', recordId: sReturned.id, amount: amountOf(sReturned), title: `Review fee structure: ${sReturned.name} · ${up.name}`, detail: 'Twelve percent increase for the board classes.', makerId: rakesh.id, makerName: rakesh.name, approverRole: 'principal', status: 'Rejected', payload: { step: 'review' }, daysAgo: 10, history: [{ kind: 'Raised', by: rakesh, daysAgo: 10 }, { kind: 'Rejected', by: kiran, daysAgo: 9, note: 'Twelve percent is above what the FRC order allows. Bring it to the approved fee.' }] });

  const sOld = structure(up, senior, { status: 'Superseded', percent: 8, daysAgo: 40 });
  approve(sOld, 30);
  sOld.status = 'Superseded';
  const sRevised = structure(up, senior, { status: 'Approved', version: 2, seriesId: sOld.seriesId, percent: 9, daysAgo: 14, effectiveFrom: 2, revisionReason: 'Lab equipment cost went up; Term 2 lab fee raised.' });
  approve(sRevised, 5);
  sRevised.history.push({ at: now - 5 * DAY, by: harish.name, text: 'Version 1 superseded' });

  /* ---------- fee categories (staff ward) ---------- */

  const staffIds = db.staff.filter((s) => s.schoolId === school.id && s.status === 'active').slice(0, 3);
  const bopalStudents = db.students
    .filter((s) => s.schoolId === school.id && s.status === 'active')
    .map((s) => ({ s, en: db.enrolments.find((e) => e.studentId === s.id && e.yearId === cur.id) }))
    .filter((x): x is { s: (typeof db.students)[number]; en: NonNullable<typeof x.en> } => !!x.en)
    .map((x) => ({ s: x.s, key: db.classes.find((c) => c.id === x.en.classId)?.key as ClassKey }))
    .filter((x) => !x.s.rte);
  const inClass = (keys: ClassKey[]) => bopalStudents.filter((x) => keys.includes(x.key)).sort((a, b) => a.s.admissionNo.localeCompare(b.s.admissionNo, undefined, { numeric: true }));
  inClass(['2', '3', '4']).slice(0, staffIds.length).forEach((x, i) => {
    db.feeCategories.push({ studentId: x.s.id, staffWard: true, staffId: staffIds[i]!.id, updatedBy: rakesh.name, updatedAt: now - 60 * DAY });
  });

  /* ---------- concessions and their requests ---------- */

  const picks = [...inClass(['5']), ...inClass(['6']), ...inClass(['7']), ...inClass(['8']), ...inClass(['9'])];
  const tuitionTotal = (key: ClassKey): number => {
    const g = GROUPS.find((x) => x.keys.includes(key));
    return rs(g?.amounts.TUI ?? 0);
  };
  const concession = (n: number, c: Omit<StudentConcessionRecord, 'id' | 'orgId' | 'schoolId' | 'studentId' | 'yearId' | 'docs' | 'createdBy' | 'createdAt' | 'requestId' | 'value'> & { value: number }, daysAgo: number, r: { role: ApproverRole; status: ApprovalRequestRecord['status']; history: Parameters<typeof req>[0]['history']; title: string }): StudentConcessionRecord | undefined => {
    const pick = picks[n];
    if (!pick) return undefined;
    const rec: StudentConcessionRecord = { id: id('csn'), orgId, schoolId: school.id, studentId: pick.s.id, yearId: cur.id, docs: [{ name: 'income-certificate.pdf', size: 312_000 }], createdBy: rakesh.name, createdAt: now - daysAgo * DAY, requestId: '', ...c };
    const request = req({ action: 'concession', schoolId: school.id, recordKind: 'concession', recordId: rec.id, amount: c.value, title: r.title, detail: c.reason, makerId: rakesh.id, makerName: rakesh.name, approverRole: r.role, status: r.status, daysAgo, history: r.history, attachments: [{ name: 'income-certificate.pdf', size: 312_000 }], ...(r.status === 'Approved' ? { appliedAt: now - (daysAgo - 1) * DAY } : {}) });
    rec.requestId = request.id;
    db.concessions.push(rec);
    return rec;
  };
  const nameOf = (n: number): string => {
    const p = picks[n];
    return p ? `${p.s.firstName} ${p.s.lastName}` : 'a student';
  };
  const merit = concession(0, { type: 'Merit', percent: 20, headIds: [heads.TUI!.id], source: 'Trust scholarship fund', reason: 'Topper of Class 4 with 96 percent in the annual examination.', status: 'Approved', value: Math.floor((tuitionTotal(picks[0]?.key ?? '5') * 20) / 100), decidedAt: now - 24 * DAY }, 26, { role: 'principal', status: 'Approved', title: `Concession for ${nameOf(0)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 26 }, { kind: 'Approved', by: kiran, daysAgo: 24 }] });
  void merit;
  concession(1, { type: 'Hardship', fixed: rs(12000), headIds: [heads.TUI!.id], source: 'Welfare fund', reason: 'Father lost his job in March; family income below the school limit.', status: 'Approved', value: rs(12000), decidedAt: now - 18 * DAY }, 21, { role: 'trustee', status: 'Approved', title: `Concession for ${nameOf(1)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 21 }, { kind: 'Approved', by: anil, daysAgo: 18, otpUsed: true }] });
  concession(2, { type: 'Staff ward', percent: 50, headIds: [heads.TUI!.id], source: 'Waived (no fund)', reason: 'Child of the school librarian; the Trust gives a half fee to staff children.', status: 'Pending', value: Math.floor((tuitionTotal(picks[2]?.key ?? '6') * 50) / 100) }, 2, { role: 'trustee', status: 'Pending', title: `Concession for ${nameOf(2)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 2 }] });
  concession(3, { type: 'Merit', percent: 5, headIds: [heads.TUI!.id], source: 'Alumni fund', reason: 'District level chess winner, certificate attached.', status: 'Pending', value: Math.floor((tuitionTotal(picks[3]?.key ?? '6') * 5) / 100) }, 1, { role: 'principal', status: 'Pending', title: `Concession for ${nameOf(3)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 1 }] });
  concession(4, { type: 'Hardship', fixed: rs(4000), headIds: [heads.TUI!.id], source: 'Trust scholarship fund', reason: 'Single parent, two children in the school.', status: 'Pending', value: rs(4000) }, 5, { role: 'principal', status: 'Info requested', title: `Concession for ${nameOf(4)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 5 }, { kind: 'Asked for information', by: kiran, daysAgo: 3, note: 'Please attach the latest income certificate.' }] });
  concession(5, { type: 'Merit', percent: 10, headIds: [heads.TUI!.id], source: 'Trust scholarship fund', reason: 'Good marks in the half-yearly examination.', status: 'Rejected', value: Math.floor((tuitionTotal(picks[5]?.key ?? '6') * 10) / 100), decidedAt: now - 9 * DAY }, 12, { role: 'principal', status: 'Rejected', title: `Concession for ${nameOf(5)}`, history: [{ kind: 'Raised', by: rakesh, daysAgo: 12 }, { kind: 'Rejected', by: kiran, daysAgo: 9, note: 'Marks are below the merit cut-off set for this year.' }] });

  /* ---------- a rule change waiting for another Trustee ---------- */

  const sibling = db.concessionRules.find((r) => r.orgId === orgId && r.type === 'Sibling');
  if (sibling) {
    req({ action: 'concession_rule', schoolId: school.id, recordKind: 'rule', recordId: sibling.id, amount: 0, title: 'Sibling concession: 10% to 12%', detail: 'Raise the sibling concession on tuition from 10 percent to 12 percent from the next instalment.', makerId: person('per_priya')?.id ?? harish.id, makerName: person('per_priya')?.name ?? harish.name, approverRole: 'trustee', status: 'Pending', payload: { percent: 12 }, daysAgo: 1, history: [{ kind: 'Raised', by: person('per_priya') ?? harish, daysAgo: 1 }] });
  }

  /* ---------- billing and opening dues ---------- */

  // items are created when first needed (ensureBilled): here only for students who already have something on their fee plan
  const withPlan = new Set<string>([...db.concessions.map((c) => c.studentId), ...db.feeCategories.map((c) => c.studentId), ...picks.slice(6, 16).map((x) => x.s.id)]);
  for (const studentId of withPlan) ensureBilled(db, studentId, cur.id, now);

  /* ---------- optional services (flow 11b) ---------- */

  const dept = (key: string) => db.departments.find((d) => d.schoolId === school.id && d.templateKey === key) ?? db.departments.find((d) => d.schoolId === school.id && d.templateKey === 'administration');
  const service = (name: string, description: string, deptKey: string, headCode: string, billing: 'monthly' | 'one-time', boarding: boolean, offered: boolean, options: [string, number][]) => {
    const d = dept(deptKey);
    const h = heads[headCode];
    if (!d || !h) return undefined;
    const rec = { id: id('svc'), orgId, schoolId: school.id, name, description, departmentId: d.id, headId: h.id, billing, boarding, offered, options: options.map(([label, fee]) => ({ id: id('sop'), label, fee: rs(fee) })), createdBy: rakesh.name, createdAt: now - 200 * DAY, updatedAt: now - 200 * DAY };
    db.services.push(rec);
    return rec;
  };
  const transportSvc = service('School transport', 'Bus pick-up and drop by zone.', 'transport', 'TRA', 'monthly', false, true, [['Zone A', 1200], ['Zone B', 1500], ['Zone C', 1800]]);
  const lunchSvc = service('Lunch', 'Hot lunch on every school day.', 'administration', 'LUN', 'monthly', false, true, [['Standard meal', 1500]]);
  const hostelSvc = service('Hostel', 'Boarding with meals, for classes 6 and above.', 'hostel', 'HOS', 'monthly', true, true, [['Shared room', 6000], ['Single room', 9000]]);
  const kitSvc = service('Sports kit', 'Track suit and shoes, bought once.', 'administration', 'ACT', 'one-time', false, true, [['Standard kit', 2500]]);
  const libSvc = service('Library membership', 'Borrow up to three books at a time.', 'library', 'ACT', 'one-time', false, true, [['Standard card', 300]]);
  service('Summer camp', 'Two weeks in May.', 'administration', 'ACT', 'one-time', false, false, [['Camp', 3000]]);
  const yearStartMonth = monthOf(cur.start);
  const yearEndMonth = monthOf(cur.end);
  const used = new Set<string>();
  const take = (keys: ClassKey[], n: number) => {
    const out = inClass(keys).filter((x) => !used.has(x.s.id)).slice(0, n);
    for (const x of out) used.add(x.s.id);
    return out;
  };
  const enrol = (svc: typeof transportSvc, studentId: string, optionNo: number, from: string, o: { to?: string; status?: 'Active' | 'Stopped'; reason?: string; previousId?: string } = {}) => {
    const opt = svc?.options[optionNo];
    if (!svc || !opt) return undefined;
    const e: MockDb['serviceEnrolments'][number] = { id: id('sen'), orgId, schoolId: school.id, serviceId: svc.id, optionId: opt.id, studentId, yearId: cur.id, from, to: o.to ?? yearEndMonth, status: o.status ?? 'Active', enteredBy: rakesh.name, enteredAt: now - 120 * DAY, ...(o.reason ? { reason: o.reason, stoppedBy: rakesh.name, stoppedAt: now - 40 * DAY } : {}), ...(o.previousId ? { previousId: o.previousId } : {}) };
    db.serviceEnrolments.push(e);
    billEnrolment(db, e, now);
    return e;
  };
  take(['1', '2', '3'], 3).forEach((x, i) => enrol(transportSvc, x.s.id, [0, 1, 0][i] ?? 0, yearStartMonth));
  take(['4', '5'], 2).forEach((x, i) => enrol(transportSvc, x.s.id, i === 0 ? 2 : 1, addMonths(yearStartMonth, 2)));
  const moved = take(['6'], 1)[0];
  if (moved) {
    const old = enrol(transportSvc, moved.s.id, 0, yearStartMonth, { to: addMonths(yearStartMonth, 4), status: 'Stopped', reason: 'Moved to a nearer stop: changed to Zone B' });
    if (old) enrol(transportSvc, moved.s.id, 1, addMonths(yearStartMonth, 5), { previousId: old.id });
  }
  const dropped = take(['7'], 1)[0];
  if (dropped) enrol(transportSvc, dropped.s.id, 2, yearStartMonth, { to: addMonths(yearStartMonth, 3), status: 'Stopped', reason: 'Family moved to another city.' });
  take(['1', '2', '3', '4'], 4).forEach((x) => enrol(lunchSvc, x.s.id, 0, yearStartMonth));
  take(['8', '9'], 2).forEach((x, i) => enrol(hostelSvc, x.s.id, i, yearStartMonth));
  take(['5', '6'], 1).forEach((x) => enrol(kitSvc, x.s.id, 0, addMonths(yearStartMonth, 1)));
  take(['2', '3', '4'], 2).forEach((x) => enrol(libSvc, x.s.id, 0, yearStartMonth));

  if (opening) {
    const rows = picks.slice(6, 16);
    const batchId = id('obt');
    const amounts = [4500, 1200, 8000, 2750, -1500, 950, 6200, 3300, -800, 5100];
    db.openingBatches.push({
      id: batchId,
      orgId,
      schoolId: school.id,
      yearId: cur.id,
      fileName: 'dues-2025-26.xlsx',
      rows: rows.map((x, i) => ({ admissionNo: x.s.admissionNo, studentId: x.s.id, amount: rs(amounts[i] ?? 1000), belongsTo: '2025-26', remarks: i === 0 ? 'Term 3 pending' : '' })),
      skipped: 0,
      replaced: 0,
      status: 'Imported',
      importedBy: rakesh.name,
      importedAt: now - 70 * DAY,
    });
    rows.forEach((x, i) => {
      db.feeItems.push({ id: id('fit'), studentId: x.s.id, yearId: cur.id, headId: opening.id, instalment: 0, label: 'Opening balance 2025-26', amount: rs(amounts[i] ?? 1000), concession: 0, paid: 0, due: cur.start, source: 'opening', batchId });
    });
  }
}

function addDays(date: string, n: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10);
}
