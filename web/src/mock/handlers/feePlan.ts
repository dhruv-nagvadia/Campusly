import type {
  ConcessionSentDto,
  FeeCategoryDto,
  FeeHomeDto,
  OpeningBatchDto,
  OpeningDuesDto,
  OpeningPreviewDto,
  OpeningResultDto,
  OpeningRowDto,
  PlanChipDto,
  PlanInstalmentDto,
  PlanItemDto,
  PlanPendingDto,
  StudentFeePlanDto,
} from '@/api/dto/fees';
import type { PlanServiceDto } from '@/api/dto/services';
import { requestNo } from '@/domain/approvals';
import {
  checkOpeningRow,
  joinedInYear,
  OPENING_HEAD_CODE,
  OPENING_ROWS_MAX,
  OPENING_FILE_ERROR,
  pickCategory,
  rupeeText,
  toPaise,
  CATEGORY_LABELS,
  type ConcessionType,
} from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { feeCategorySchema, openingUploadSchema, PICK_STAFF } from '@/lib/validationFees';
import { id } from '@/lib/ids';
import { REASON_MIN, REASON_ERROR } from '@/domain/fees';
import type { FeeItemRecord, MockDb, SchoolRecord, StudentRecord } from '../db';
import { openRequestOf, raiseRequest } from '../approvalService';
import { feeAccess, headedDepartments, requireFee, schoolsOf, type FeeAcc } from '../feeAccess';
import { creditOf, ensureBilled, ensureFeeDefaults, instalmentLabel, isBoarder, rebillStudent, structureForClass, studentCategory, totalsOf } from '../feeService';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 11 (15, 19, 20, 21): the student fee plan and fee category, opening dues import and the Home counts.
 * Items exist only from an approved structure, an opening import or (later) an approved service or charge (screen 19).
 */

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: FeeAcc;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = feeAccess(c);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  return { c, s, acc };
}

function findStudent(x: Ctx, sid: string | undefined): StudentRecord {
  const st = x.c.db.students.find((s) => s.id === sid && s.schoolId === x.s.id);
  if (!st) throw notFound('This student was not found.');
  return st;
}

const yearStatus = (s: string): 'upcoming' | 'current' | 'closed' => (s === 'closed' ? 'closed' : s === 'upcoming' ? 'upcoming' : 'current');

/* ---------- student fee plan ---------- */

const ruleLabel = (t: ConcessionType): string => (t === 'Merit' ? 'Merit scholarship' : t === 'Hardship' ? 'Hardship support' : t === 'Sibling' ? 'Sibling concession' : t);

function labelsFor(db: MockDb, item: FeeItemRecord, orgId: string): string[] {
  return (item.concessions ?? []).map((l) => {
    if (l.type === 'Sibling' || l.type === 'RTE 12(1)(c)') {
      const rule = db.concessionRules.find((r) => r.orgId === orgId && r.type === l.type);
      return `${ruleLabel(l.type)} ${rule?.percent ?? 0}%`;
    }
    const c = db.concessions.find((k) => k.id === l.concessionId);
    const how = c ? (c.percent !== undefined ? `${c.percent}%` : rupeeText(c.fixed ?? 0)) : '';
    return `${ruleLabel(l.type)} ${how}`.trim();
  });
}

function itemDto(db: MockDb, i: FeeItemRecord, orgId: string): PlanItemDto {
  const head = db.feeHeads.find((h) => h.id === i.headId);
  return {
    id: i.id,
    headName: i.label && i.source === 'opening' ? i.label : (head?.name ?? ''),
    headCode: head?.code ?? '',
    amount: i.amount,
    concession: i.concession,
    concessionLabels: labelsFor(db, i, orgId),
    paid: i.paid,
    balance: i.amount - i.concession - i.paid,
    due: i.due,
  };
}

route('GET', '/schools/:id/students/:sid/fee-plan', (ctx) => {
  const x = open(ctx);
  if (!x.acc.plan) throw forbidden('NOT_ALLOWED', 'Your role cannot open student fees.');
  const { db } = x.c;
  const st = findStudent(x, ctx.params.sid);
  const enrolments = db.enrolments.filter((e) => e.studentId === st.id);
  const years = db.academicYears.filter((y) => y.schoolId === x.s.id && enrolments.some((e) => e.yearId === y.id)).sort((a, b) => b.start.localeCompare(a.start));
  const year = years.find((y) => y.id === ctx.query.yearId) ?? years.find((y) => y.status === 'current') ?? years[0];
  const base = {
    studentId: st.id,
    studentName: `${st.firstName} ${st.lastName}`,
    years: years.map((y) => ({ id: y.id, name: y.name, status: yearStatus(y.status) })),
  };
  if (!year) {
    const empty: StudentFeePlanDto = { ...base, className: '', year: null, structure: null, category: 'base', joinedThisYear: false, totals: { amount: 0, concession: 0, paid: 0, balance: 0 }, previous: [], charges: [], fines: [], pending: [], instalments: [], credit: 0, chips: [], warning: null, services: [], can: { grant: false, editCategory: false, enrolService: false, collect: false, charge: false, refund: false, waive: false }, reason: null, readOnly: true };
    return empty;
  }
  const en = enrolments.find((e) => e.yearId === year.id);
  const cls = en && db.classes.find((k) => k.id === en.classId);
  const className = cls ? CLASS_LABELS[cls.key] : '';
  const closed = year.status === 'closed';
  if (!closed) ensureBilled(db, st.id, year.id, ctx.now);
  const structureItems = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'structure');
  const sid = structureItems[0]?.structureId ?? (en ? structureForClass(db, year.id, en.classId)?.id : undefined);
  const structure = sid ? db.feeStructures.find((s) => s.id === sid) : undefined;
  const opening = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'opening');
  const instalments: PlanInstalmentDto[] = [];
  for (const no of [...new Set(structureItems.map((i) => i.instalment))].sort((a, b) => a - b)) {
    const list = structureItems.filter((i) => i.instalment === no);
    const t = totalsOf(list);
    instalments.push({ no, label: instalmentLabel(structure, no), due: structure?.instalments[no - 1]?.due ?? list[0]?.due ?? '', items: list.map((i) => itemDto(db, i, x.c.org.id)), amount: t.amount, concession: t.concession, paid: t.paid, balance: t.balance });
  }
  const serviceItems = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'service');
  const services: PlanServiceDto[] = db.serviceEnrolments
    .filter((e) => e.studentId === st.id && e.yearId === year.id && (e.status === 'Active' || e.status === 'Stopped'))
    .map((e) => {
      const svc = db.services.find((v) => v.id === e.serviceId);
      const t = totalsOf(serviceItems.filter((i) => i.enrolmentId === e.id));
      const mine = x.acc.serviceDo || (!!svc && headedDepartments(x.c, x.s).has(svc.departmentId));
      return { enrolmentId: e.id, serviceId: e.serviceId, serviceName: svc?.name ?? '', optionId: e.optionId, optionLabel: svc?.options.find((o) => o.id === e.optionId)?.label ?? '', fee: svc?.options.find((o) => o.id === e.optionId)?.fee ?? 0, billing: svc?.billing ?? 'monthly', from: e.from, to: e.to, status: e.status, amount: t.amount, paid: t.paid, balance: t.balance, canAct: mine && !closed && e.status === 'Active' };
    })
    .sort((a, b) => a.from.localeCompare(b.from) || a.serviceName.localeCompare(b.serviceName));
  const adhoc = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'adhoc');
  const fineItems = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'fine');
  const all = totalsOf([...structureItems, ...serviceItems, ...opening, ...adhoc, ...fineItems]);
  const pending: PlanPendingDto[] = [
    ...db.approvalRequests
      .filter((r) => r.action === 'adhoc_charge' && r.status === 'Pending' && (r.payload as { studentId?: string } | undefined)?.studentId === st.id && (r.payload as { yearId?: string } | undefined)?.yearId === year.id)
      .map((r) => ({ id: r.id, kind: 'charge' as const, label: r.title, requestNo: requestNo(r.seq) })),
    ...fineItems
      .map((i) => ({ i, no: waiverRequestNo(db, i.id) }))
      .filter((w) => w.no)
      .map((w) => ({ id: w.i.id, kind: 'waiver' as const, label: `Waiver of a late fine requested`, requestNo: w.no ?? '' })),
    ...db.refunds
      .filter((f) => f.studentId === st.id && f.yearId === year.id && (f.status === 'Requested' || f.status === 'Approved'))
      .map((f) => ({ id: f.id, kind: 'refund' as const, label: f.status === 'Approved' ? `Refund ${rupeeText(f.amount)} approved, payment not recorded` : `Refund ${rupeeText(f.amount)} requested`, requestNo: requestNoOf(db, f.requestId) })),
  ];
  const chips: PlanChipDto[] = db.concessions
    .filter((k) => k.studentId === st.id && k.yearId === year.id && k.status === 'Pending')
    .map((k) => ({ id: k.id, label: `${ruleLabel(k.type)} ${k.percent !== undefined ? `${k.percent}%` : rupeeText(k.fixed ?? 0)}`, status: k.status, requestNo: requestNoOf(db, k.requestId) }));
  const noStructure = !!en && !structure;
  const dto: StudentFeePlanDto = {
    ...base,
    className,
    year: { id: year.id, name: year.name, status: yearStatus(year.status) },
    structure: structure ? { id: structure.id, name: structure.name, version: structure.version } : null,
    category: studentCategory(db, st.id, year.id),
    joinedThisYear: joinedInYear(st.joinedOn, year.start, year.end),
    totals: { amount: all.amount, concession: all.concession, paid: all.paid, balance: all.balance },
    previous: opening.map((i) => itemDto(db, i, x.c.org.id)),
    charges: adhoc.map((i) => itemDto(db, i, x.c.org.id)),
    fines: fineItems.map((i) => ({
      id: i.id,
      period: instalmentLabel(structure, i.instalment),
      due: i.due,
      amount: i.amount,
      concession: i.concession,
      paid: i.paid,
      balance: i.amount - i.concession - i.paid,
      waiverRequestNo: waiverRequestNo(db, i.id),
    })),
    pending,
    instalments,
    credit: creditOf(db, st.id, year.id),
    chips,
    services,
    warning: noStructure ? `No approved fee structure for ${className} in ${year.name}. Students can't be billed until a Trustee approves one.` : null,
    can: { grant: x.acc.setup && !closed && !!structure, editCategory: x.acc.category && !closed, enrolService: x.acc.serviceDo && !closed && !!en, collect: x.acc.collect && !closed, charge: x.acc.setup && !closed, refund: x.acc.setup, waive: x.acc.setup && !closed },
    reason: closed ? 'This academic year is closed. Fees are read only.' : null,
    readOnly: closed,
  };
  return dto;
});

/** Number of the open waiver request of a fine, if one waits. */
function waiverRequestNo(db: MockDb, itemId: string): string | null {
  const r = db.approvalRequests.find((q) => q.action === 'fine_waiver' && q.recordId === itemId && (q.status === 'Pending' || q.status === 'Info requested'));
  return r ? requestNo(r.seq) : null;
}

function requestNoOf(db: MockDb, requestId: string): string {
  const r = db.approvalRequests.find((q) => q.id === requestId);
  return r ? requestNo(r.seq) : '';
}

/* ---------- fee category ---------- */

function categoryDto(x: Ctx, st: StudentRecord): FeeCategoryDto {
  const { db } = x.c;
  const rec = db.feeCategories.find((c) => c.studentId === st.id);
  const year = db.academicYears.find((y) => y.schoolId === x.s.id && y.status === 'current');
  const staffRec = rec?.staffId ? db.staff.find((s) => s.id === rec.staffId) : undefined;
  const quota = db.applications.some((a) => a.admission?.studentId === st.id && a.quota === 'management');
  return {
    studentId: st.id,
    staffWard: !!rec?.staffWard,
    staffId: rec?.staffId ?? null,
    staffName: staffRec ? (db.people.find((p) => p.id === staffRec.personId)?.name ?? null) : null,
    dayScholar: year && isBoarder(db, st.id, year.id) ? 'Boarder' : 'Day scholar',
    newOrExisting: year && joinedInYear(st.joinedOn, year.start, year.end) ? 'New this year' : 'Existing',
    managementQuota: quota,
    staff: db.staff
      .filter((s) => s.orgId === x.c.org.id && s.status === 'active')
      .map((s) => ({ id: s.id, name: db.people.find((p) => p.id === s.personId)?.name ?? s.id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    can: { edit: x.acc.category },
  };
}

route('GET', '/schools/:id/students/:sid/fee-category', (ctx) => {
  const x = open(ctx);
  if (!x.acc.plan) throw forbidden('NOT_ALLOWED', 'Your role cannot open student fees.');
  return categoryDto(x, findStudent(x, ctx.params.sid));
});

route('PUT', '/schools/:id/students/:sid/fee-category', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.category);
  const { db } = x.c;
  const st = findStudent(x, ctx.params.sid);
  const body = validate(feeCategorySchema, ctx.body);
  if (body.staffWard) {
    const staff = body.staffId ? db.staff.find((s) => s.id === body.staffId && s.orgId === x.c.org.id) : undefined;
    if (!staff || staff.status !== 'active') throw fieldError('staffId', PICK_STAFF);
  }
  const before = db.feeCategories.find((c) => c.studentId === st.id);
  const old = pickCategory({ staffWard: !!before?.staffWard });
  if (before) {
    before.staffWard = body.staffWard;
    if (body.staffWard && body.staffId) before.staffId = body.staffId;
    else delete before.staffId;
    before.updatedBy = x.c.person.name;
    before.updatedAt = ctx.now;
  } else if (body.staffWard) {
    db.feeCategories.push({ studentId: st.id, staffWard: true, ...(body.staffId ? { staffId: body.staffId } : {}), updatedBy: x.c.person.name, updatedAt: ctx.now });
  }
  const next = pickCategory({ staffWard: body.staffWard });
  for (const y of db.academicYears.filter((z) => z.schoolId === x.s.id && z.status !== 'closed')) rebillStudent(db, st.id, y.id, ctx.now);
  logEvent('fee_category_changed', `${st.admissionNo}: ${CATEGORY_LABELS[old]} to ${CATEGORY_LABELS[next]} by ${x.c.person.name}`, x.c.person.id);
  return categoryDto(x, st);
});

/* ---------- opening dues ---------- */

const norm = (v: string): string => v.toLowerCase().replace(/[^a-z0-9]/g, '');

function batchDto(db: MockDb, b: MockDb['openingBatches'][number]): OpeningBatchDto {
  const items = db.feeItems.filter((i) => i.batchId === b.id);
  const req = openRequestOf(db, 'opening_batch', b.id);
  return {
    id: b.id,
    fileName: b.fileName,
    importedAt: b.importedAt,
    importedBy: b.importedBy,
    rows: b.rows.length,
    total: b.rows.reduce((n, r) => n + r.amount, 0),
    status: b.status,
    reversalNo: req ? requestNo(req.seq) : null,
    paidRows: items.filter((i) => i.paid > 0).length,
  };
}

route('GET', '/schools/:id/fees/opening-dues', (ctx) => {
  const x = open(ctx);
  if (!x.acc.view) throw forbidden('NOT_ALLOWED', 'Your role cannot open opening dues.');
  const { db } = x.c;
  const year = db.academicYears.find((y) => y.schoolId === x.s.id && y.status === 'current');
  const dto: OpeningDuesDto = {
    schoolId: x.s.id,
    yearName: year?.name ?? null,
    batches: db.openingBatches.filter((b) => b.schoolId === x.s.id).sort((a, b) => b.importedAt - a.importedAt).map((b) => batchDto(db, b)),
    can: { import: x.acc.setup && !!year },
    reason: !year ? 'Create the current academic year first.' : x.acc.setup ? null : x.acc.readOnlyReason,
  };
  return dto;
});

interface Analysis {
  rows: OpeningRowDto[];
  keep: { studentId: string; admissionNo: string; amount: number; belongsTo: string; remarks: string; replace: boolean }[];
  skipped: number;
}

function analyse(x: Ctx, body: { fileName: string; headers: string[]; rows: (string | null)[][]; replace?: boolean | undefined }): Analysis {
  const { db } = x.c;
  if (!/\.(xlsx|csv)$/i.test(body.fileName)) throw fieldError('fileName', OPENING_FILE_ERROR, 'FILE_TYPE');
  const find = (word: string): number => body.headers.findIndex((h) => h.toLowerCase().includes(word));
  const col = { adm: find('admission'), amount: find('amount'), year: find('year'), remarks: find('remark') };
  const missing = [col.adm < 0 && 'admission number', col.amount < 0 && 'amount', col.year < 0 && 'year'].filter(Boolean);
  if (missing.length > 0) throw badRequest('MISSING_COLUMNS', `The file needs these columns: ${missing.join(', ')}.`);
  const used = body.rows.filter((r) => r.some((cell) => (cell ?? '').trim() !== ''));
  if (used.length === 0) throw badRequest('NO_ROWS', 'The file has no rows.');
  if (used.length > OPENING_ROWS_MAX) throw badRequest('TOO_MANY_ROWS', `The file has more than ${OPENING_ROWS_MAX.toLocaleString('en-IN')} rows.`);
  const students = new Map(db.students.filter((s) => s.schoolId === x.s.id).map((s) => [norm(s.admissionNo), s]));
  const seen = new Set<string>();
  const out: OpeningRowDto[] = [];
  const keep: Analysis['keep'] = [];
  let skipped = 0;
  used.forEach((r, n) => {
    const cell = (i: number): string => (i >= 0 ? (r[i] ?? '').trim() : '');
    const admissionNo = cell(col.adm);
    const st = students.get(norm(admissionNo));
    const row = { admissionNo, amount: cell(col.amount), belongsTo: cell(col.year), remarks: cell(col.remarks) };
    let error: string | null = checkOpeningRow(row, st ? new Set([admissionNo]) : new Set());
    const key = norm(admissionNo);
    if (!error && seen.has(key)) error = 'Duplicate row';
    seen.add(key);
    const existing = st ? db.feeItems.filter((i) => i.studentId === st.id && i.source === 'opening' && db.openingBatches.find((b) => b.id === i.batchId)?.status === 'Imported') : [];
    const duplicate = !error && existing.length > 0;
    const canReplace = duplicate && existing.every((i) => i.paid === 0);
    out.push({ row: n + 2, admissionNo, studentName: st ? `${st.firstName} ${st.lastName}` : null, amount: row.amount, belongsTo: row.belongsTo, error, duplicate, canReplace });
    if (error) return;
    if (duplicate && !(body.replace && canReplace)) {
      skipped++;
      return;
    }
    if (st) keep.push({ studentId: st.id, admissionNo: st.admissionNo, amount: toPaise(Number(row.amount.replace(/,/g, ''))), belongsTo: row.belongsTo, remarks: row.remarks, replace: duplicate });
  });
  return { rows: out, keep, skipped };
}

route('POST', '/schools/:id/fees/opening-dues/preview', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const body = validate(openingUploadSchema, ctx.body);
  const a = analyse(x, body);
  const dto: OpeningPreviewDto = {
    valid: a.keep.length,
    errors: a.rows.filter((r) => r.error).length,
    duplicates: a.rows.filter((r) => r.duplicate).length,
    total: a.keep.reduce((n, k) => n + k.amount, 0),
    rows: a.rows.slice(0, 500),
  };
  return dto;
});

route('POST', '/schools/:id/fees/opening-dues', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const year = db.academicYears.find((y) => y.schoolId === x.s.id && y.status === 'current');
  if (!year) throw badRequest('NO_CURRENT_YEAR', 'Create the current academic year first.');
  const head = db.feeHeads.find((h) => h.orgId === x.c.org.id && h.code === OPENING_HEAD_CODE && h.system);
  if (!head) throw badRequest('NO_HEAD', 'The opening balance head is missing.');
  const body = validate(openingUploadSchema, ctx.body);
  const a = analyse(x, body);
  if (a.keep.length === 0) throw badRequest('NOTHING_TO_IMPORT', 'There are no valid rows to import.');
  const batchId = id('obt');
  let replaced = 0;
  for (const k of a.keep) {
    if (k.replace) {
      const old = db.feeItems.filter((i) => i.studentId === k.studentId && i.source === 'opening' && i.paid === 0);
      for (const i of old) db.feeItems.splice(db.feeItems.indexOf(i), 1);
      replaced++;
    }
    db.feeItems.push({ id: id('fit'), studentId: k.studentId, yearId: year.id, headId: head.id, instalment: 0, label: `Opening balance ${k.belongsTo}`, amount: k.amount, concession: 0, paid: 0, due: year.start, source: 'opening', batchId });
  }
  db.openingBatches.push({
    id: batchId,
    orgId: x.c.org.id,
    schoolId: x.s.id,
    yearId: year.id,
    fileName: body.fileName,
    rows: a.keep.map((k) => ({ admissionNo: k.admissionNo, studentId: k.studentId, amount: k.amount, belongsTo: k.belongsTo, ...(k.remarks ? { remarks: k.remarks } : {}) })),
    skipped: a.skipped,
    replaced,
    status: 'Imported',
    importedBy: x.c.person.name,
    importedAt: ctx.now,
  });
  logEvent('opening_dues_imported', `${body.fileName}: ${a.keep.length} rows at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  const dto: OpeningResultDto = { batchId, imported: a.keep.length, skipped: a.skipped, replaced, total: a.keep.reduce((n, k) => n + k.amount, 0), fileName: body.fileName };
  return dto;
});

route('POST', '/schools/:id/fees/opening-dues/:bid/reversal', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const batch = db.openingBatches.find((b) => b.id === ctx.params.bid && b.schoolId === x.s.id);
  if (!batch) throw notFound('This import was not found.');
  if (batch.status !== 'Imported') throw badRequest('ALREADY_REVERSED', 'This import was already reversed.');
  const reason = String((ctx.body as { reason?: unknown }).reason ?? '').trim();
  if (reason.length < REASON_MIN) throw fieldError('reason', reason ? REASON_ERROR : 'Required');
  const unpaid = db.feeItems.filter((i) => i.batchId === batch.id && i.paid === 0 && i.amount > 0).reduce((n, i) => n + i.amount, 0);
  const req = raiseRequest(
    db,
    { orgId: x.c.org.id, action: 'opening_reversal', schoolId: x.s.id, recordKind: 'opening_batch', recordId: batch.id, amount: unpaid, title: `Reverse opening dues · ${batch.fileName}`, detail: reason, maker: x.c.person },
    ctx.now,
    x.c.today,
  );
  batch.reversalRequestId = req.id;
  logEvent('opening_dues_reversal_requested', `${requestNo(req.seq)} ${batch.fileName} at ${x.s.name}`, x.c.person.id);
  const dto: ConcessionSentDto = { requestId: req.id, requestNo: requestNo(req.seq), role: req.approverRole };
  return dto;
});

/* ---------- Home ---------- */

route('GET', '/fees/home', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  const schools = schoolsOf(c).filter((s) => !ctx.query.schoolId || s.id === ctx.query.schoolId);
  const ids = new Set(schools.map((s) => s.id));
  const { db } = c;
  let structures: FeeHomeDto['structures'] = null;
  if (acc.viewDraft) {
    const mine = db.feeStructures.filter((s) => ids.has(s.schoolId) && s.status !== 'Superseded');
    const years = db.academicYears.filter((y) => ids.has(y.schoolId) && (y.status === 'current' || y.status === 'upcoming'));
    const covered = new Set(mine.filter((s) => s.status === 'Approved').flatMap((s) => s.classIds));
    structures = {
      approved: mine.filter((s) => s.status === 'Approved').length,
      waiting: mine.filter((s) => s.status === 'Principal review' || s.status === 'Trustee approval').length,
      draft: mine.filter((s) => s.status === 'Draft').length,
      returned: mine.filter((s) => s.status === 'Returned').length,
      missingClasses: db.classes.filter((k) => years.some((y) => y.id === k.yearId) && ids.has(k.schoolId) && !covered.has(k.id)).length,
    };
  }
  const mineReq = db.approvalRequests.filter((r) => r.makerId === c.person.id && ids.has(r.schoolId) && (r.status === 'Pending' || r.status === 'Info requested'));
  const dto: FeeHomeDto = {
    structures,
    myRequests: acc.maker ? { open: mineReq.length, infoRequested: mineReq.filter((r) => r.status === 'Info requested').length } : null,
    concessions: acc.setup ? { pending: db.concessions.filter((k) => ids.has(k.schoolId) && k.status === 'Pending').length } : null,
  };
  return dto;
});
