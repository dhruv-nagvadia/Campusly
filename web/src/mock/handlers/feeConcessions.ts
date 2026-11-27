import type {
  ConcessionFormDto,
  ConcessionQuoteDto,
  ConcessionRowDto,
  ConcessionRuleDto,
  ConcessionSentDto,
  ConcessionStudentDto,
  ConcessionsDto,
  EndConcessionFormDto,
} from '@/api/dto/fees';
import { needsOtp, requestNo, routeBand } from '@/domain/approvals';
import { FUND_SOURCES, HAND_TYPES, isAutomatic, rupeeText, type ConcessionType, type HandType } from '@/domain/fees';
import { CLASS_LABELS, type ClassKey } from '@/domain/school';
import { concessionSchema, endConcessionSchema, ruleChangeSchema } from '@/lib/validationFees';
import { id } from '@/lib/ids';
import type { MockDb, SchoolRecord, StudentConcessionRecord } from '../db';
import { openRequestOf, raiseRequest } from '../approvalService';
import { feeAccess, requireFee, schoolsOf, type FeeAcc } from '../feeAccess';
import { ensureBilled, ensureFeeDefaults, instalmentLabel, projectedItems, structureForClass, unpaidFor } from '../feeService';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 11 (16 to 18): concession rules, hand-granted concessions and ending one.
 * A hand-granted concession changes nothing until an approved request exists, on every path (BR-18-07).
 */

const NO_VIEW = 'Your role cannot open concessions.';
const RULE_REASON = 'Set by the Trust';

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

const RULE_LABELS: Record<ConcessionType, string> = {
  Sibling: 'Sibling concession',
  'Staff ward': 'Staff ward',
  'RTE 12(1)(c)': 'RTE 12(1)(c)',
  Merit: 'Merit scholarship',
  Hardship: 'Hardship support',
};
const RULE_HOW: Record<ConcessionType, string> = {
  Sibling: 'Every child except the eldest of the family in the same school. Twins: the earlier admission number is the eldest.',
  'Staff ward': 'For children of staff, with an approved request. Set per child.',
  'RTE 12(1)(c)': 'Children admitted under the RTE quota owe nothing for the covered heads. Replaces the sibling concession.',
  Merit: 'For high marks or achievements, with an approved request. Set per child.',
  Hardship: 'For families in need, with an approved request. Set per child.',
};
const RULE_ORDER: ConcessionType[] = ['Sibling', 'Staff ward', 'RTE 12(1)(c)', 'Merit', 'Hardship'];

function currentYear(db: MockDb, schoolId: string) {
  return db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
}

const studentName = (db: MockDb, studentId: string): string => {
  const st = db.students.find((x) => x.id === studentId);
  return st ? `${st.firstName} ${st.lastName}` : '';
};

function classOf(db: MockDb, studentId: string, yearId: string): { key: ClassKey | null; label: string } {
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);
  const key = en ? (db.classes.find((k) => k.id === en.classId)?.key ?? null) : null;
  return { key, label: key ? CLASS_LABELS[key] : '' };
}

/** A staff ward whose staff member has left (Flow 5 status). */
function staffLeft(db: MockDb, studentId: string): boolean {
  const cat = db.feeCategories.find((c) => c.studentId === studentId);
  const staff = cat?.staffId ? db.staff.find((s) => s.id === cat.staffId) : undefined;
  return !!staff && staff.status === 'left';
}

const valueLabel = (c: StudentConcessionRecord): string => (c.percent !== undefined ? `${c.percent}%` : rupeeText(c.fixed ?? 0));

/* ---------- list ---------- */

route('GET', '/schools/:id/fees/concessions', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  const classKey = (ctx.query.classKey || '') as ClassKey | '';
  const enrolments = year ? db.enrolments.filter((e) => e.schoolId === x.s.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained')) : [];
  const inFilter = enrolments.filter((e) => !classKey || db.classes.find((k) => k.id === e.classId)?.key === classKey);
  const totals = new Map<ConcessionType, { students: Set<string>; value: number }>();
  for (const e of inFilter) {
    for (const item of projectedItems(db, e.studentId, e.yearId)) {
      for (const l of item.concessions) {
        const t = totals.get(l.type) ?? { students: new Set<string>(), value: 0 };
        t.students.add(e.studentId);
        t.value += l.amount;
        totals.set(l.type, t);
      }
    }
  }
  const rules: ConcessionRuleDto[] = db.concessionRules
    .filter((r) => r.orgId === x.c.org.id)
    .sort((a, b) => RULE_ORDER.indexOf(a.type) - RULE_ORDER.indexOf(b.type))
    .map((r) => {
      const pending = openRequestOf(db, 'rule', r.id);
      const t = totals.get(r.type);
      return {
        id: r.id,
        type: r.type,
        label: RULE_LABELS[r.type],
        how: RULE_HOW[r.type],
        automatic: r.automatic,
        percent: r.automatic ? r.percent : null,
        headIds: r.headIds,
        headNames: r.headIds.map((h) => db.feeHeads.find((f) => f.id === h)?.name ?? ''),
        enabled: r.enabled,
        students: t?.students.size ?? 0,
        value: t?.value ?? 0,
        pending: pending ? { requestId: pending.id, no: requestNo(pending.seq) } : null,
      };
    });
  const granted: ConcessionRowDto[] = db.concessions
    .filter((c) => c.schoolId === x.s.id && (!year || c.yearId === year.id))
    .filter((c) => !classKey || classOf(db, c.studentId, c.yearId).key === classKey)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((c) => {
      const cls = classOf(db, c.studentId, c.yearId);
      const req = db.approvalRequests.find((r) => r.id === c.requestId);
      const left = c.type === 'Staff ward' && c.status === 'Approved' && staffLeft(db, c.studentId);
      return {
        id: c.id,
        studentId: c.studentId,
        studentName: studentName(db, c.studentId),
        className: cls.label,
        classKey: cls.key,
        type: c.type,
        valueLabel: valueLabel(c),
        value: c.value,
        source: c.source,
        reason: c.reason,
        raisedBy: c.createdBy,
        status: c.status,
        requestId: c.requestId,
        requestNo: req ? requestNo(req.seq) : '',
        canEnd: x.acc.setup && c.status === 'Approved' && !openRequestOf(db, 'concession', c.id),
        staffLeft: left,
      };
    });
  const dto: ConcessionsDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    rules,
    granted,
    staffLeft: granted.filter((g) => g.staffLeft).length,
    classes: db.classes.filter((k) => year && k.yearId === year.id && k.schoolId === x.s.id).map((k) => ({ key: k.key, label: CLASS_LABELS[k.key] })),
    can: { editRules: x.acc.rules && x.c.kind === 'trust', grant: x.acc.setup, end: x.acc.setup },
    ruleReason: x.acc.rules && x.c.kind === 'trust' ? null : RULE_REASON,
    sources: [...FUND_SOURCES],
  };
  return dto;
});

/* ---------- rule changes ---------- */

route('PATCH', '/fees/concession-rules/:rid', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  if (!acc.view) throw forbidden('NOT_ALLOWED', NO_VIEW);
  if (!(acc.rules && c.kind === 'trust')) throw forbidden('NOT_ALLOWED', RULE_REASON);
  const rule = c.db.concessionRules.find((r) => r.id === ctx.params.rid && r.orgId === c.org.id);
  if (!rule) throw notFound('This rule was not found.');
  const body = validate(ruleChangeSchema, ctx.body);
  const others = c.db.assignments.filter((a) => a.kind === 'trust' && a.orgId === c.org.id && a.personId !== c.person.id && (a.level === 'Owner' || a.level === 'Approver') && c.db.people.find((p) => p.id === a.personId)?.status !== 'invited');
  if (others.length === 0) throw badRequest('NO_OTHER_TRUSTEE', 'Another Trustee must approve this change.');
  const payload: Record<string, unknown> = {};
  const bits: string[] = [];
  if (body.enabled !== undefined && body.enabled !== rule.enabled) {
    payload.enabled = body.enabled;
    bits.push(body.enabled ? 'switch on' : 'switch off');
  }
  if (body.percent !== undefined && rule.automatic && body.percent !== rule.percent) {
    payload.percent = body.percent;
    bits.push(`${rule.percent}% to ${body.percent}%`);
  }
  if (body.headIds && JSON.stringify([...body.headIds].sort()) !== JSON.stringify([...rule.headIds].sort())) {
    if (body.headIds.length === 0) throw fieldError('headIds', 'Pick at least one fee head');
    payload.headIds = body.headIds;
    bits.push('heads changed');
  }
  if (bits.length === 0) throw badRequest('NO_CHANGE', 'Nothing changed.');
  const school = schoolsOf(c)[0];
  if (!school) throw badRequest('NO_SCHOOL', 'Add a school first.');
  const req = raiseRequest(
    c.db,
    {
      orgId: c.org.id,
      action: 'concession_rule',
      schoolId: school.id,
      recordKind: 'rule',
      recordId: rule.id,
      amount: 0,
      title: `${RULE_LABELS[rule.type]}: ${bits.join(', ')}`,
      detail: `Change to the ${RULE_LABELS[rule.type]} rule: ${bits.join(', ')}. Applies from the next unpaid instalment.`,
      maker: c.person,
      payload,
    },
    ctx.now,
    c.today,
  );
  logEvent('concession_rule_requested', `${RULE_LABELS[rule.type]}: ${bits.join(', ')} (${requestNo(req.seq)})`, c.person.id);
  const dto: ConcessionSentDto = { requestId: req.id, requestNo: requestNo(req.seq), role: req.approverRole };
  return dto;
});

/* ---------- grant ---------- */

route('GET', '/schools/:id/fees/concession-form', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const tuition = db.feeHeads.find((h) => h.orgId === x.c.org.id && h.code === 'TUI') ?? db.feeHeads.find((h) => h.orgId === x.c.org.id && h.type === 'Compulsory');
  const dto: ConcessionFormDto = {
    types: HAND_TYPES.filter((t) => db.concessionRules.some((r) => r.orgId === x.c.org.id && r.type === t && r.enabled && !isAutomatic(r.type))),
    heads: db.feeHeads.filter((h) => h.orgId === x.c.org.id && h.active && h.type === 'Compulsory').map((h) => ({ id: h.id, name: h.name })),
    defaultHeadIds: tuition ? [tuition.id] : [],
    sources: [...FUND_SOURCES],
  };
  return dto;
});

route('GET', '/schools/:id/fees/concession-students', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  if (!year) return [];
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  if (q.length < 2) return [];
  const out: ConcessionStudentDto[] = [];
  for (const e of db.enrolments) {
    if (e.schoolId !== x.s.id || e.yearId !== year.id || !(e.status === 'active' || e.status === 'detained')) continue;
    const st = db.students.find((s) => s.id === e.studentId);
    if (!st) continue;
    const name = `${st.firstName} ${st.lastName}`;
    if (!name.toLowerCase().includes(q) && !st.admissionNo.toLowerCase().includes(q)) continue;
    const cls = classOf(db, st.id, year.id);
    out.push({ id: st.id, name, admissionNo: st.admissionNo, className: cls.label, disabled: structureForClass(db, year.id, e.classId) ? null : `No approved fee structure for ${cls.label} in ${year.name}.`, staffWard: !!db.feeCategories.find((c) => c.studentId === st.id)?.staffWard });
    if (out.length >= 20) break;
  }
  return out;
});

function valueOf(db: MockDb, studentId: string, yearId: string, mode: 'percent' | 'fixed', percent: number | undefined, amount: number | undefined, headIds: string[]): number {
  const unpaid = unpaidFor(db, studentId, yearId, headIds);
  if (mode === 'percent') return Math.floor((unpaid * (percent ?? 0)) / 100);
  return Math.min(amount ?? 0, unpaid);
}

route('POST', '/schools/:id/fees/concessions/quote', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const b = ctx.body as { studentId?: string; mode?: 'percent' | 'fixed'; percent?: number; amount?: number; headIds?: string[] };
  const year = currentYear(db, x.s.id);
  if (!year || !b.studentId || !b.headIds?.length) return { value: 0, role: 'principal', needsOtp: false } satisfies ConcessionQuoteDto;
  ensureBilled(db, b.studentId, year.id, ctx.now);
  const value = valueOf(db, b.studentId, year.id, b.mode === 'fixed' ? 'fixed' : 'percent', b.percent, b.amount, b.headIds);
  const row = db.approvalMatrices.find((m) => m.orgId === x.c.org.id)?.rows.find((r) => r.action === 'concession');
  const role = row ? routeBand(row.bands, value) : 'principal';
  return { value, role, needsOtp: row ? needsOtp(row.otpAbove, value) : false } satisfies ConcessionQuoteDto;
});

route('POST', '/schools/:id/fees/concessions', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  if (!year) throw badRequest('NO_CURRENT_YEAR', 'Create the current academic year first.');
  const body = validate(concessionSchema, ctx.body);
  const en = db.enrolments.find((e) => e.studentId === body.studentId && e.schoolId === x.s.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained'));
  const st = en && db.students.find((s) => s.id === body.studentId);
  if (!en || !st) throw fieldError('studentId', 'Pick an active student of this school.');
  const cls = classOf(db, st.id, year.id);
  if (!structureForClass(db, year.id, en.classId)) throw fieldError('studentId', `No approved fee structure for ${cls.label} in ${year.name}.`, 'NO_STRUCTURE');
  const rule = db.concessionRules.find((r) => r.orgId === x.c.org.id && r.type === body.type);
  if (!rule || !rule.enabled || rule.automatic) throw fieldError('type', 'This concession is not available.');
  if (body.type === 'Staff ward' && !db.feeCategories.find((c) => c.studentId === st.id)?.staffWard) throw fieldError('type', "Set the student's fee category to Staff ward first.", 'NOT_STAFF_WARD');
  if (db.concessions.some((c) => c.studentId === st.id && c.yearId === year.id && c.type === body.type && (c.status === 'Pending' || c.status === 'Approved'))) {
    throw fieldError('type', 'This student already has this concession this year. End it first.', 'ALREADY_HAS');
  }
  const heads = db.feeHeads.filter((h) => h.orgId === x.c.org.id && body.headIds.includes(h.id) && h.type === 'Compulsory');
  if (heads.length !== body.headIds.length) throw fieldError('headIds', 'Pick compulsory fee heads only.');
  ensureBilled(db, st.id, year.id, ctx.now);
  const yearly = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id && i.source === 'structure' && body.headIds.includes(i.headId)).reduce((n, i) => n + i.amount, 0);
  if (body.mode === 'fixed' && (body.amount ?? 0) > yearly) throw fieldError('amount', 'The amount is above the yearly total of the chosen heads.');
  const value = valueOf(db, st.id, year.id, body.mode, body.percent, body.amount, body.headIds);
  const cid = id('csn');
  const rec: StudentConcessionRecord = {
    id: cid,
    orgId: x.c.org.id,
    schoolId: x.s.id,
    studentId: st.id,
    yearId: year.id,
    type: body.type as HandType,
    ...(body.mode === 'percent' ? { percent: body.percent as number } : { fixed: body.amount as number }),
    headIds: body.headIds,
    source: body.source,
    ...(body.scheme?.trim() ? { scheme: body.scheme.trim() } : {}),
    ...(body.reference?.trim() ? { reference: body.reference.trim() } : {}),
    reason: body.reason,
    docs: body.docs,
    status: 'Pending',
    requestId: '',
    value,
    createdBy: x.c.person.name,
    createdAt: ctx.now,
  };
  const label = body.mode === 'percent' ? `${body.percent}%` : rupeeText(body.amount ?? 0);
  const req = raiseRequest(
    db,
    {
      orgId: x.c.org.id,
      action: 'concession',
      schoolId: x.s.id,
      recordKind: 'concession',
      recordId: cid,
      amount: value,
      title: `${RULE_LABELS[rec.type]} ${label} · ${st.firstName} ${st.lastName}`,
      detail: body.reason,
      attachments: body.docs,
      maker: x.c.person,
    },
    ctx.now,
    x.c.today,
  );
  rec.requestId = req.id;
  db.concessions.push(rec);
  logEvent('concession_requested', `${requestNo(req.seq)} ${rec.type} for ${st.admissionNo} at ${x.s.name}`, x.c.person.id);
  const dto: ConcessionSentDto = { requestId: req.id, requestNo: requestNo(req.seq), role: req.approverRole };
  return dto;
});

/* ---------- end ---------- */

function findConcession(x: Ctx, cid: string | undefined): StudentConcessionRecord {
  const c = x.c.db.concessions.find((k) => k.id === cid && k.schoolId === x.s.id);
  if (!c) throw notFound('This concession was not found.');
  return c;
}

/** Instalments of the concession's heads that nothing has been paid against, and what is left of the concession on them. */
function endingOptions(db: MockDb, c: StudentConcessionRecord): { instalments: { no: number; label: string }[]; remaining: number } {
  const items = db.feeItems.filter((i) => i.studentId === c.studentId && i.yearId === c.yearId && i.source === 'structure' && i.paid === 0);
  const nos = [...new Set(items.filter((i) => c.headIds.includes(i.headId)).map((i) => i.instalment))].sort((a, b) => a - b);
  const remaining = items.reduce((n, i) => n + (i.concessions ?? []).filter((l) => l.concessionId === c.id).reduce((m, l) => m + l.amount, 0), 0);
  const structure = items.length > 0 ? db.feeStructures.find((s) => s.id === items[0]?.structureId) : undefined;
  return { instalments: nos.map((no) => ({ no, label: instalmentLabel(structure, no) })), remaining };
}

route('GET', '/schools/:id/fees/concessions/:cid/end', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const c = findConcession(x, ctx.params.cid);
  if (c.status !== 'Approved') throw badRequest('NOT_APPROVED', 'Only an approved concession can be ended.');
  const o = endingOptions(x.c.db, c);
  const dto: EndConcessionFormDto = { studentName: studentName(x.c.db, c.studentId), type: c.type, value: c.value, remaining: o.remaining, instalments: o.instalments };
  return dto;
});

route('POST', '/schools/:id/fees/concessions/:cid/end', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const c = findConcession(x, ctx.params.cid);
  if (c.status !== 'Approved') throw badRequest('NOT_APPROVED', 'Only an approved concession can be ended.');
  const body = validate(endConcessionSchema, ctx.body);
  const o = endingOptions(db, c);
  if (!o.instalments.some((i) => i.no === body.fromInstalment)) throw fieldError('fromInstalment', 'Pick an instalment that is not yet paid.');
  const req = raiseRequest(
    db,
    {
      orgId: x.c.org.id,
      action: 'concession_end',
      schoolId: x.s.id,
      recordKind: 'concession',
      recordId: c.id,
      amount: o.remaining,
      title: `End ${RULE_LABELS[c.type]} · ${studentName(db, c.studentId)}`,
      detail: body.reason,
      maker: x.c.person,
      payload: { fromInstalment: body.fromInstalment, reason: body.reason },
    },
    ctx.now,
    x.c.today,
  );
  logEvent('concession_end_requested', `${requestNo(req.seq)} for ${c.studentId} at ${x.s.name}`, x.c.person.id);
  const dto: ConcessionSentDto = { requestId: req.id, requestNo: requestNo(req.seq), role: req.approverRole };
  return dto;
});

