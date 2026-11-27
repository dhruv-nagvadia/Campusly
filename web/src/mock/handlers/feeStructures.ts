import type {
  CopyStructuresResultDto,
  FrcLineDto,
  InstalmentDto,
  RevisionEditorDto,
  StructureAmountRowDto,
  StructureCardDto,
  StructureDetailDto,
  StructureEditorDto,
  StructureEventDto,
  StructureYearDto,
  StructuresDto,
  SubmitResultDto,
} from '@/api/dto/fees';
import { requestNo } from '@/domain/approvals';
import {
  frcCheck,
  generateInstalments,
  increased,
  inStructure,
  isEditable,
  isLocked,
  splitAcross,
  type FeeCategory,
  type HeadType,
} from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { id } from '@/lib/ids';
import { copySchema, revisionSchema, structureProblems, structureSchema, type StructureFacts } from '@/lib/validationFees';
import type { AcademicYearRecord, FeeStructureRecord, MockDb, SchoolRecord } from '../db';
import { submitProblem, submitStructure } from '../feeActions';
import { feeAccess, requireFee, type FeeAcc } from '../feeAccess';
import { billableEnrolments, ensureFeeDefaults, structureTotals } from '../feeService';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { rowOf } from './approvals';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 11 (10 to 14): fee structures of a school: list, builder, detail, submit, copy last year and revision.
 * A structure bills nobody until a Trustee approves it (BR-17-01). Approved structures are never edited, only revised (BR-17-04).
 */

const NO_VIEW = 'Your role cannot open fee structures.';
const CLOSED_YEAR = 'This academic year is closed. Fee structures are read only.';

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: FeeAcc;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = feeAccess(c);
  if (!acc.view) throw forbidden('NOT_ALLOWED', NO_VIEW);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  return { c, s, acc };
}

/* ---------- years ---------- */

const yearDto = (y: AcademicYearRecord): StructureYearDto => ({ id: y.id, name: y.name, status: y.status as StructureYearDto['status'] });

function yearsOf(db: MockDb, schoolId: string): AcademicYearRecord[] {
  return db.academicYears.filter((y) => y.schoolId === schoolId).sort((a, b) => b.start.localeCompare(a.start));
}

function pickYear(db: MockDb, schoolId: string, wanted: string | undefined): AcademicYearRecord | undefined {
  const years = yearsOf(db, schoolId);
  return years.find((y) => y.id === wanted) ?? years.find((y) => y.status === 'current') ?? years[0];
}

const yearOpen = (y: AcademicYearRecord | undefined): boolean => !!y && y.status !== 'closed';

/* ---------- builders of the DTOs ---------- */

const classLabel = (db: MockDb, classId: string): string => {
  const k = db.classes.find((x) => x.id === classId)?.key;
  return k ? CLASS_LABELS[k] : '';
};

const instalmentDtos = (s: FeeStructureRecord): InstalmentDto[] => s.instalments.map((i) => ({ no: i.no, label: i.label, months: i.months, due: i.due }));

function frcLine(db: MockDb, s: FeeStructureRecord): FrcLineDto {
  const { compulsory } = structureTotals(db, s);
  const check = frcCheck(s.frcApplies, compulsory, s.frcAmount);
  return { applies: s.frcApplies, amount: s.frcAmount ?? null, order: s.frcOrder ?? null, state: !s.frcApplies ? 'none' : check.ok ? 'within' : 'above', over: check.over };
}

const events = (s: FeeStructureRecord): StructureEventDto[] => [...s.history].sort((a, b) => b.at - a.at).map((h) => ({ at: h.at, by: h.by, text: h.text }));

function openRevision(db: MockDb, s: FeeStructureRecord): FeeStructureRecord | undefined {
  return db.feeStructures.find((x) => x.seriesId === s.seriesId && x.version > s.version && x.status !== 'Approved' && x.status !== 'Superseded');
}

function cardOf(x: Ctx, s: FeeStructureRecord): StructureCardDto {
  const { db } = x.c;
  const year = db.academicYears.find((y) => y.id === s.yearId);
  const totals = structureTotals(db, s);
  const writable = yearOpen(year) && x.acc.setup;
  const editable = writable && isEditable(s.status);
  const problem = isEditable(s.status) ? submitProblem(db, s) : null;
  const oneTimeHeads = [...new Set(s.amounts.map((a) => db.feeHeads.find((h) => h.id === a.headId)).filter((h) => h?.type === 'One-time').map((h) => h?.name ?? ''))];
  return {
    id: s.id,
    name: s.name,
    yearId: s.yearId,
    yearName: year?.name ?? '',
    classes: s.classIds.map((cid) => ({ id: cid, label: classLabel(db, cid) })),
    status: s.status,
    locked: isLocked(s.status),
    version: s.version,
    plan: s.plan,
    instalments: instalmentDtos(s),
    compulsory: totals.compulsory,
    oneTime: totals.oneTime,
    oneTimeHeads,
    frc: frcLine(db, s),
    billing: s.status === 'Approved' ? billableEnrolments(db, s.schoolId, s.yearId, s.classIds).length : null,
    recent: events(s).slice(0, 3),
    waitingFor: s.status === 'Principal review' ? 'principal' : s.status === 'Trustee approval' ? 'trustee' : null,
    can: { edit: editable, submit: editable, revise: writable && s.status === 'Approved' && !openRevision(db, s) },
    submitReason: editable ? problem : null,
    returnNote: s.status === 'Returned' ? (s.returnNote ?? null) : null,
  };
}

function rowsOf(db: MockDb, s: FeeStructureRecord): StructureAmountRowDto[] {
  const heads = [...new Set(s.amounts.map((a) => a.headId))];
  return heads.flatMap((hid) => {
    const h = db.feeHeads.find((x) => x.id === hid);
    if (!h) return [];
    const of = (cat: FeeCategory): number | null => s.amounts.find((a) => a.headId === hid && a.category === cat)?.amount ?? null;
    const base = of('base') ?? 0;
    const split = h.billing === 'Per instalment' ? splitAcross(base, s.instalments.length) : s.instalments.map((_, i) => (i === 0 ? base : 0));
    return [{ headId: hid, name: h.name, code: h.code, type: h.type, billing: h.billing, base, boarder: of('boarder'), staffWard: of('staff_ward'), split }];
  });
}

function detailOf(x: Ctx, s: FeeStructureRecord): StructureDetailDto {
  const { db } = x.c;
  const card = cardOf(x, s);
  const req = s.requestId ? db.approvalRequests.find((r) => r.id === s.requestId) : undefined;
  const year = db.academicYears.find((y) => y.id === s.yearId);
  const row = req ? rowOf(x.c, x.acc, req) : null;
  return {
    ...card,
    schoolId: s.schoolId,
    schoolName: db.schools.find((z) => z.id === s.schoolId)?.name ?? '',
    rows: rowsOf(db, s),
    categories: [...new Set(s.amounts.map((a) => a.category))].filter((k) => k !== 'base') as FeeCategory[],
    history: events(s),
    versions: db.feeStructures
      .filter((v) => v.seriesId === s.seriesId)
      .sort((a, b) => b.version - a.version)
      .map((v) => ({ id: v.id, version: v.version, status: v.status, at: v.updatedAt })),
    billingClasses: s.status === 'Approved' ? s.classIds.map((cid) => classLabel(db, cid)) : [],
    effectiveFrom: s.effectiveFrom ?? null,
    revisionReason: s.revisionReason ?? null,
    request:
      req && row && (req.status === 'Pending' || req.status === 'Info requested')
        ? { id: req.id, no: requestNo(req.seq), role: req.approverRole, step: req.payload?.step === 'review' ? 'review' : 'approve', canDecide: row.can.decide, needsOtp: row.can.needsOtp, reason: row.reason }
        : null,
    banner: isLocked(s.status) && s.status === 'Approved' ? `Locked for ${year?.name ?? ''}. Changes need a revision approved the same way.` : null,
    preparedBy: s.preparedBy,
    createdAt: s.createdAt,
  };
}

/* ---------- list ---------- */

route('GET', '/schools/:id/fees/structures', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const years = yearsOf(db, x.s.id);
  const year = pickYear(db, x.s.id, ctx.query.yearId);
  const all = year ? db.feeStructures.filter((s) => s.schoolId === x.s.id && s.yearId === year.id && s.status !== 'Superseded') : [];
  const shown = all.filter((s) => x.acc.viewDraft || s.status === 'Approved').sort((a, b) => a.name.localeCompare(b.name));
  const covered = new Set(db.feeStructures.filter((s) => s.schoolId === x.s.id && year && s.yearId === year.id && s.status === 'Approved').flatMap((s) => s.classIds));
  const missing = year ? db.classes.filter((cl) => cl.yearId === year.id && cl.schoolId === x.s.id && !covered.has(cl.id)).map((cl) => CLASS_LABELS[cl.key]) : [];
  const earlier = year ? years.find((y) => y.id !== year.id && y.start < year.start && db.feeStructures.some((s) => s.yearId === y.id && s.status !== 'Draft')) : undefined;
  const writable = yearOpen(year) && x.acc.setup;
  const dto: StructuresDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    years: years.map(yearDto),
    year: year ? yearDto(year) : null,
    structures: shown.map((s) => cardOf(x, s)),
    missing,
    copyFrom: all.length === 0 && earlier ? { yearId: earlier.id, yearName: earlier.name } : null,
    can: { create: writable, copy: writable },
    readOnlyReason: year?.status === 'closed' ? CLOSED_YEAR : x.acc.setup ? null : x.acc.readOnlyReason,
  };
  return dto;
});

/* ---------- editor ---------- */

function classesFor(db: MockDb, s: SchoolRecord, year: AcademicYearRecord, mine: FeeStructureRecord | undefined): StructureEditorDto['classes'] {
  const taken = new Map<string, string>();
  for (const st of db.feeStructures) {
    if (st.schoolId !== s.id || st.yearId !== year.id || st.status === 'Superseded') continue;
    if (mine && st.seriesId === mine.seriesId) continue;
    for (const cid of st.classIds) taken.set(cid, st.name);
  }
  return db.classes
    .filter((cl) => cl.yearId === year.id && cl.schoolId === s.id)
    .sort((a, b) => CLASS_LABELS[a.key].localeCompare(CLASS_LABELS[b.key], undefined, { numeric: true }))
    .map((cl) => ({ id: cl.id, label: CLASS_LABELS[cl.key], takenBy: taken.get(cl.id) ?? null }));
}

function editorHeads(db: MockDb, orgId: string): StructureEditorDto['heads'] {
  return db.feeHeads
    .filter((h) => h.orgId === orgId && h.active && inStructure(h.type))
    .sort((a, b) => Number(b.type === 'Compulsory') - Number(a.type === 'Compulsory') || a.name.localeCompare(b.name))
    .map((h) => ({ id: h.id, name: h.name, code: h.code, type: h.type, billing: h.billing }));
}

route('GET', '/schools/:id/fees/structure-editor', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  requireFee(x.c, x.s, x.acc.setup);
  const mine = ctx.query.structureId ? db.feeStructures.find((s) => s.id === ctx.query.structureId && s.schoolId === x.s.id) : undefined;
  if (ctx.query.structureId && !mine) throw notFound('This fee structure was not found.');
  const year = mine ? db.academicYears.find((y) => y.id === mine.yearId) : pickYear(db, x.s.id, ctx.query.yearId);
  if (!year) throw badRequest('NO_YEAR', 'Create the academic year first.');
  if (year.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  const plan = mine?.plan ?? 'Quarterly';
  const dto: StructureEditorDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: yearDto(year),
    heads: editorHeads(db, x.c.org.id),
    classes: classesFor(db, x.s, year, mine),
    structure: mine ? detailOf(x, mine) : null,
    defaults: { plan, instalments: generateInstalments(plan, year.start).map((i) => ({ no: i.no, label: i.label, months: i.months, due: i.due })) },
    yearStart: year.start,
    yearEnd: year.end,
  };
  return dto;
});

/* ---------- save ---------- */

function headTypes(db: MockDb, orgId: string): Map<string, HeadType> {
  return new Map(db.feeHeads.filter((h) => h.orgId === orgId).map((h) => [h.id, h.type]));
}

interface SaveInput extends StructureFacts {
  yearId?: string | undefined;
  frcOrder?: string | undefined;
}

function checkSave(x: Ctx, year: AcademicYearRecord, input: SaveInput, mine: FeeStructureRecord | undefined): void {
  const { db } = x.c;
  const types = headTypes(db, x.c.org.id);
  const problems = structureProblems(input, types, { start: year.start, end: year.end });
  const count = generateInstalments(input.plan, year.start).length;
  if (!problems['dueDates.0'] && input.dueDates.length !== count) problems.dueDates = 'Give a due date for every instalment.';
  const heads = db.feeHeads.filter((h) => h.orgId === x.c.org.id);
  for (const a of input.amounts) {
    const h = heads.find((z) => z.id === a.headId);
    if (!h || !inStructure(h.type)) {
      problems.amounts = 'Only compulsory and one-time heads go in a structure.';
      break;
    }
    if (!h.active && !mine?.amounts.some((m) => m.headId === a.headId)) {
      problems.amounts = `${h.name} is inactive. Make it active first.`;
      break;
    }
  }
  const owned = new Set(db.classes.filter((cl) => cl.yearId === year.id && cl.schoolId === x.s.id).map((cl) => cl.id));
  if (!problems.classIds && input.classIds.some((cid) => !owned.has(cid))) problems.classIds = 'Pick classes of this year.';
  if (!problems.classIds) {
    const taken = classesFor(db, x.s, year, mine).filter((cl) => input.classIds.includes(cl.id) && cl.takenBy);
    if (taken[0]) problems.classIds = `${taken[0].label} is already in ${taken[0].takenBy}.`;
  }
  const keys = Object.keys(problems);
  if (keys.length > 0) throw badRequest('VALIDATION_ERROR', problems[keys[0] as string] ?? 'Check the highlighted fields.', problems);
}

function applyInput(s: FeeStructureRecord, year: AcademicYearRecord, input: SaveInput): void {
  s.name = input.name.trim();
  s.classIds = [...input.classIds];
  s.plan = input.plan;
  s.amounts = input.amounts.filter((a) => a.amount > 0 || a.category === 'base').map((a) => ({ headId: a.headId, category: a.category, amount: a.amount }));
  s.instalments = generateInstalments(input.plan, year.start).map((i, n) => ({ ...i, due: input.dueDates[n] ?? i.due }));
  s.frcApplies = input.frcApplies;
  if (input.frcApplies) {
    if (input.frcAmount !== undefined) s.frcAmount = input.frcAmount;
    const order = (input.frcOrder ?? '').trim();
    if (order) s.frcOrder = order;
    else delete s.frcOrder;
  } else {
    delete s.frcAmount;
    delete s.frcOrder;
  }
}

route('POST', '/schools/:id/fees/structures', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const body = validate(structureSchema, ctx.body);
  const year = pickYear(db, x.s.id, body.yearId);
  if (!year) throw badRequest('NO_YEAR', 'Create the academic year first.');
  if (year.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  checkSave(x, year, body, undefined);
  const sid = id('fst');
  const s: FeeStructureRecord = {
    id: sid,
    orgId: x.c.org.id,
    schoolId: x.s.id,
    yearId: year.id,
    name: body.name.trim(),
    classIds: [],
    plan: body.plan,
    frcApplies: false,
    status: 'Draft',
    version: 1,
    seriesId: sid,
    amounts: [],
    instalments: [],
    preparedById: x.c.person.id,
    preparedBy: x.c.person.name,
    history: [{ at: ctx.now, by: x.c.person.name, text: 'Created' }],
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  applyInput(s, year, body);
  db.feeStructures.push(s);
  logEvent('fee_structure_created', `${s.name} (${year.name}) at ${x.s.name}`, x.c.person.id);
  return detailOf(x, s);
});

function findStructure(x: Ctx, sid: string | undefined): FeeStructureRecord {
  const s = x.c.db.feeStructures.find((z) => z.id === sid && z.schoolId === x.s.id);
  if (!s) throw notFound('This fee structure was not found.');
  if (!x.acc.viewDraft && s.status !== 'Approved') throw notFound('This fee structure was not found.');
  return s;
}

route('PUT', '/schools/:id/fees/structures/:sid', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const s = findStructure(x, ctx.params.sid);
  const year = db.academicYears.find((y) => y.id === s.yearId);
  if (!year || year.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  if (!isEditable(s.status)) throw badRequest('LOCKED', s.status === 'Approved' ? `Locked for ${year.name}. Changes need a revision approved the same way.` : 'This structure is waiting for a decision. An approver has to return it first.');
  const revision = s.version > 1;
  const rev = revision ? validate(revisionSchema, ctx.body) : null;
  const body = rev ?? validate(structureSchema, ctx.body);
  checkSave(x, year, body, s);
  applyInput(s, year, body);
  if (rev) {
    s.revisionReason = rev.reason;
    s.effectiveFrom = rev.effectiveFrom;
  }
  s.history.push({ at: ctx.now, by: x.c.person.name, text: 'Edited' });
  s.updatedAt = ctx.now;
  logEvent('fee_structure_edited', `${s.name} at ${x.s.name}`, x.c.person.id);
  return detailOf(x, s);
});

route('GET', '/schools/:id/fees/structures/:sid', (ctx) => {
  const x = open(ctx);
  return detailOf(x, findStructure(x, ctx.params.sid));
});

route('POST', '/schools/:id/fees/structures/:sid/submit', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const s = findStructure(x, ctx.params.sid);
  const year = x.c.db.academicYears.find((y) => y.id === s.yearId);
  if (!year || year.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  const req = submitStructure(x.c.db, s, x.c.person, ctx.now, x.c.today);
  const dto: SubmitResultDto = { requestId: req.id, requestNo: requestNo(req.seq), role: req.approverRole };
  return dto;
});

/* ---------- copy last year ---------- */

route('POST', '/schools/:id/fees/structures/copy', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const body = validate(copySchema, ctx.body);
  const from = db.academicYears.find((y) => y.id === body.fromYearId && y.schoolId === x.s.id);
  const to = db.academicYears.find((y) => y.id === body.toYearId && y.schoolId === x.s.id);
  if (!from || !to) throw notFound('This academic year was not found.');
  if (to.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  if (db.feeStructures.some((s) => s.schoolId === x.s.id && s.yearId === to.id)) throw badRequest('NOT_EMPTY', `${to.name} already has fee structures.`);
  const sources = db.feeStructures.filter((s) => s.schoolId === x.s.id && s.yearId === from.id && s.status !== 'Superseded' && s.status !== 'Draft');
  if (sources.length === 0) throw badRequest('NOTHING_TO_COPY', `${from.name} has no fee structures to copy.`);
  const skipped = new Set<string>();
  let created = 0;
  for (const src of sources) {
    const classIds: string[] = [];
    for (const cid of src.classIds) {
      const old = db.classes.find((k) => k.id === cid);
      const next = old && db.classes.find((k) => k.yearId === to.id && k.schoolId === x.s.id && k.key === old.key && k.board === old.board);
      if (next) classIds.push(next.id);
      else if (old) skipped.add(CLASS_LABELS[old.key]);
    }
    if (classIds.length === 0) continue;
    const sid = id('fst');
    const instalments = generateInstalments(src.plan, to.start);
    const s: FeeStructureRecord = {
      id: sid,
      orgId: src.orgId,
      schoolId: src.schoolId,
      yearId: to.id,
      name: src.name,
      classIds,
      plan: src.plan,
      frcApplies: src.frcApplies,
      ...(src.frcApplies && src.frcAmount !== undefined ? { frcAmount: src.frcAmount } : {}),
      status: 'Draft',
      version: 1,
      seriesId: sid,
      amounts: src.amounts.map((a) => ({ headId: a.headId, category: a.category, amount: db.feeHeads.find((h) => h.id === a.headId)?.type === 'Compulsory' ? increased(a.amount, body.percent) : a.amount })),
      instalments,
      preparedById: x.c.person.id,
      preparedBy: x.c.person.name,
      history: [{ at: ctx.now, by: x.c.person.name, text: `Copied from ${from.name} with ${body.percent}% increase` }],
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
    db.feeStructures.push(s);
    created++;
  }
  logEvent('fee_structures_copied', `${from.name} to ${to.name} with ${body.percent}% at ${x.s.name}: ${created} drafts`, x.c.person.id);
  const dto: CopyStructuresResultDto = { created, skippedClasses: [...skipped] };
  return dto;
});

/* ---------- revision ---------- */

function startableOf(s: FeeStructureRecord, today: string): number[] {
  // working rule: the first instalment not yet due, and every later one
  const nums = s.instalments.filter((i) => i.due >= today).map((i) => i.no);
  return nums.length > 0 ? nums : s.instalments.length > 0 ? [s.instalments[s.instalments.length - 1]?.no ?? 1] : [];
}

route('GET', '/schools/:id/fees/structures/:sid/revision', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const s = findStructure(x, ctx.params.sid);
  if (s.status !== 'Approved') throw badRequest('NOT_APPROVED', 'Only an approved structure can be revised.');
  const draft = openRevision(x.c.db, s);
  const dto: RevisionEditorDto = { approved: detailOf(x, s), startable: startableOf(s, x.c.today), draft: draft ? detailOf(x, draft) : null };
  return dto;
});

route('POST', '/schools/:id/fees/structures/:sid/revision', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const base = findStructure(x, ctx.params.sid);
  const year = db.academicYears.find((y) => y.id === base.yearId);
  if (!year || year.status === 'closed') throw forbidden('YEAR_CLOSED', CLOSED_YEAR);
  if (base.status !== 'Approved') throw badRequest('NOT_APPROVED', 'Only an approved structure can be revised.');
  if (openRevision(db, base)) throw badRequest('REVISION_OPEN', 'This structure already has a revision in progress.');
  const body = validate(revisionSchema, ctx.body);
  if (!startableOf(base, x.c.today).includes(body.effectiveFrom)) throw fieldError('effectiveFrom', 'Pick an instalment that is not yet due.');
  checkSave(x, year, body, base);
  const s: FeeStructureRecord = {
    id: id('fst'),
    orgId: base.orgId,
    schoolId: base.schoolId,
    yearId: base.yearId,
    name: base.name,
    classIds: [...base.classIds],
    plan: base.plan,
    frcApplies: false,
    status: 'Draft',
    version: base.version + 1,
    seriesId: base.seriesId,
    amounts: [],
    instalments: [],
    effectiveFrom: body.effectiveFrom,
    revisionReason: body.reason,
    preparedById: x.c.person.id,
    preparedBy: x.c.person.name,
    history: [{ at: ctx.now, by: x.c.person.name, text: `Revision ${base.version + 1} started: ${body.reason}` }],
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  applyInput(s, year, { ...body, classIds: base.classIds, plan: base.plan });
  db.feeStructures.push(s);
  logEvent('fee_structure_revision_started', `${s.name} version ${s.version} at ${x.s.name}`, x.c.person.id);
  return detailOf(x, s);
});

