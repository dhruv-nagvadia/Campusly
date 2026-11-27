import type {
  ApprovalSummaryDto,
  ApprovalsDto,
  ConcessionSummaryDto,
  DelegationDto,
  LinkedApprovalDto,
  MatrixDto,
  MyRequestsDto,
  RequestCanDto,
  RequestDetailDto,
  RequestRowDto,
  RequestTab,
  RequestTypeFilter,
  StructureSummaryDto,
} from '@/api/dto/approvals';
import {
  ACTION_TYPES,
  actionDef,
  actionLabel,
  APPROVER_LABELS,
  checkMatrixRow,
  delegationActive,
  isOpen,
  MAKER_REFUSAL,
  requestNo,
  waitingState,
  type ApproverRole,
  type Band,
  isLeaveAction,
  isPeopleAction,
  STAFF_ATT_ACTIONS,
  unitOf,
  STEP_LABELS,
} from '@/domain/approvals';
import { frcCheck, rupeeText } from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { decideSchema, delegationSchema, matrixSchema, PICK_TODAY_OR_LATER } from '@/lib/validationFees';
import { challengeDto, logEvent, sendMessage } from '../services';
import { id } from '@/lib/ids';
import type { ApprovalRequestRecord, MockDb } from '../db';
import { decide, deciderCheck, matrixOf, otpRequired, reply, startApprovalOtp, withdraw } from '../approvalService';
import { feeAccess, schoolName, schoolsOf, type FeeAcc } from '../feeAccess';
import { classListOf } from '../feeActions';
import { structureTotals } from '../feeService';
import { partsText, spanText, staffName } from '../leaveService';
import { freezeCovering } from '../attendanceService';
import { nameOfStudent } from '../diaryHomeworkService';
import { CATEGORY_LABELS } from '@/domain/diaryNotes';
import { divisionLabelOf } from '../studentRules';
import { payloadOf as marksChangeOf, valueText as marksValueText } from '../marksChange';
import { publishPayloadOf, publishRequestLines, publishRequestProblem } from '../resultPublish';
import { limitRequestLines, limitRequestProblem } from '../resultDesk';
import { dayOf } from '../marksCore';
import { dateLabel } from '@/domain/attendance';
import { monthLabel, MONTH_LOCKED_TEXT } from '@/domain/staffAttendance';
import { lockedMonthOf } from '../staffMonth';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { validate } from './auth';
import { caller, type Caller } from './schools';

/**
 * Flow 11 approvals engine routes: inbox, my requests, request detail and the five actions, OTP, rules and delegation.
 * Contract: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 */

const DAY = 86_400_000;
const NO_ACCESS = 'You do not have access to approvals.';
const CANNOT_APPROVE = 'Your access level cannot approve.';

const FEE_ACTIONS = ['fee_structure', 'structure_revision', 'opening_reversal'];
const CONCESSION_ACTIONS = ['concession', 'concession_end', 'concession_rule'];
const RECEIPT_ACTIONS = ['receipt_cancel', 'refund', 'fine_waiver', 'adhoc_charge'];

const typeMatches = (action: string, type: RequestTypeFilter): boolean =>
  type === 'all' ||
  (type === 'leave' && isLeaveAction(action)) ||
  (type === 'attendance' && (action === 'attendance_correction' || STAFF_ATT_ACTIONS.includes(action))) ||
  (type === 'fees' && FEE_ACTIONS.includes(action)) ||
  (type === 'concessions' && CONCESSION_ACTIONS.includes(action)) ||
  (type === 'receipts' && RECEIPT_ACTIONS.includes(action)) ||
  (type === 'circulars' && action === 'circular') ||
  (type === 'notes' && action === 'student_note') ||
  (type === 'marks' && action === 'marks_change') ||
  (type === 'results' && (action === 'result_publish' || action === 'guardian_result_limit'));

/* ---------- who sees what ---------- */

/** Requests in the caller's scope: a school caller sees their school; a trust caller the schools of their branch access. */
function inScope(c: Caller, r: ApprovalRequestRecord): boolean {
  if (r.orgId !== c.org.id) return false;
  return schoolsOf(c).some((s) => s.id === r.schoolId);
}

/** Whether the person raised the request or is named on any of its steps. */
const hasStake = (c: Caller, r: ApprovalRequestRecord): boolean => r.makerId === c.person.id || !!r.steps?.some((st) => st.personIds.includes(c.person.id)) || !!r.approverIds?.includes(c.person.id);

/** Leave-only people (Coordinator, Section Head) see just their own leave requests. */
const visible = (c: Caller, acc: FeeAcc, r: ApprovalRequestRecord): boolean => !acc.leaveOnly || (isPeopleAction(r.action) && hasStake(c, r));

function stateLabel(db: MockDb, r: ApprovalRequestRecord): string {
  if (r.status === 'Pending') {
    if (r.approverIds && r.approverIds.length > 0) {
      const names = r.approverIds.map((pid) => db.people.find((p) => p.id === pid)?.name ?? '').filter(Boolean);
      return `Needs ${names.length > 2 ? `${names[0]} or ${names.length - 1} more` : names.join(' or ')}`;
    }
    return r.approverRole === 'principal' ? 'Needs Principal' : 'Needs Trustee';
  }
  return r.status;
}

const stepText = (r: ApprovalRequestRecord): string | null => {
  if (!r.steps || r.steps.length < 2 || !isOpen(r.status)) return null;
  return `Step ${(r.stepIndex ?? 0) + 1} of ${r.steps.length}`;
};

function reasonOf(c: Caller, acc: FeeAcc, r: ApprovalRequestRecord, can: RequestCanDto): string | null {
  if (can.decide) return null;
  if (r.status === 'Approved') return 'Already approved';
  if (r.status === 'Rejected') return 'Already rejected';
  if (r.status === 'Withdrawn') return 'Withdrawn';
  if (r.makerId === c.person.id) return MAKER_REFUSAL;
  if (r.status === 'Info requested') return 'Waiting for the maker to reply.';
  if (c.kind === 'trust' && !acc.trusteeApprover) return CANNOT_APPROVE;
  const check = deciderCheck(c.db, c.person, r, c.today);
  if (!check.ok) return r.approverRole === 'trustee' ? 'Needs the Trustee' : (check.reason ?? 'Needs the Principal');
  return null;
}

function canOf(c: Caller, acc: FeeAcc, r: ApprovalRequestRecord): RequestCanDto {
  const open = isOpen(r.status);
  const decider = open && r.status === 'Pending' && acc.inbox && deciderCheck(c.db, c.person, r, c.today).ok;
  const maker = r.makerId === c.person.id;
  return {
    decide: decider,
    needsOtp: decider && otpRequired(c.db, r),
    withdraw: maker && open,
    reply: maker && r.status === 'Info requested',
  };
}

export function rowOf(c: Caller, acc: FeeAcc, r: ApprovalRequestRecord): RequestRowDto {
  const can = canOf(c, acc, r);
  return {
    id: r.id,
    no: requestNo(r.seq),
    action: r.action,
    actionLabel: actionLabel(r.action),
    title: r.title,
    amount: r.amount,
    schoolId: r.schoolId,
    schoolName: schoolName(c.db, r.schoolId),
    makerName: r.makerName,
    createdAt: r.createdAt,
    status: r.status,
    stateLabel: stateLabel(c.db, r),
    approverRole: r.approverRole,
    stepText: stepText(r),
    waiting: waitingState(r.status, r.waitingSince, c.ctx.now),
    can,
    reason: reasonOf(c, acc, r, can),
  };
}

/* ---------- linked older approvals ---------- */

function linkedFor(c: Caller, acc: FeeAcc, type: RequestTypeFilter): LinkedApprovalDto[] {
  if (acc.leaveOnly) return [];
  if (type !== 'all' && type !== 'corrections' && type !== 'admissions' && type !== 'receipts') return [];
  const out: LinkedApprovalDto[] = [];
  const principalOf = (schoolId: string): boolean => c.db.assignments.some((a) => a.personId === c.person.id && a.roleKey === 'principal' && a.schoolId === schoolId);
  for (const s of schoolsOf(c)) {
    const isPrincipal = principalOf(s.id);
    if (type === 'all' || type === 'corrections') {
      for (const k of c.db.studentCorrections.filter((x) => x.schoolId === s.id && x.status === 'pending')) {
        const student = c.db.students.find((x) => x.id === k.studentId);
        out.push({ kind: 'correction', title: `Student record correction${student ? ` · ${student.firstName} ${student.lastName}` : ''}`, schoolId: s.id, schoolName: s.name, raisedBy: k.raisedBy, at: k.raisedAt, href: `/schools/${s.id}/students/corrections`, forYou: isPrincipal && k.raisedByPersonId !== c.person.id });
      }
    }
    if (type === 'all' || type === 'admissions') {
      for (const a of c.db.applications.filter((x) => x.schoolId === s.id && (x.stage === 'awaiting_principal' || x.stage === 'awaiting_trustee'))) {
        const forYou = a.stage === 'awaiting_principal' ? isPrincipal : acc.trusteeApprover;
        out.push({ kind: 'admission', title: `Admission decision · ${a.firstName} ${a.lastName} (${a.number})`, schoolId: s.id, schoolName: s.name, raisedBy: a.createdBy, at: a.createdAt, href: `/schools/${s.id}/admissions/applications/${a.id}`, forYou });
      }
    }
    if (type === 'all' || type === 'receipts') {
      for (const a of c.db.applications.filter((x) => x.schoolId === s.id && x.fee?.status === 'cancel_requested')) {
        const cancel = a.fee?.cancel;
        const accountant = c.assignment.roleKey === 'accountant';
        out.push({ kind: 'receipt_cancel', title: `Cancel receipt ${a.fee?.receiptNo ?? ''} · ${a.firstName} ${a.lastName}`, schoolId: s.id, schoolName: s.name, raisedBy: cancel?.requestedBy ?? '', at: cancel?.at ?? 0, href: `/schools/${s.id}/admissions/fees`, forYou: (isPrincipal || accountant) && cancel?.requestedById !== c.person.id });
      }
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/* ---------- lists ---------- */

function scoped(c: Caller, schoolId: string | undefined, acc: FeeAcc = feeAccess(c)): ApprovalRequestRecord[] {
  return c.db.approvalRequests.filter((r) => inScope(c, r) && (!schoolId || r.schoolId === schoolId) && visible(c, acc, r)).sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Who may open the inbox: the roles of the fee flows, and anyone who raised or may decide a leave request (a reporting head can be any
 * staff member, so the rule is the stake, not the role).
 */
export function inboxAccess(c: Caller): FeeAcc {
  const acc = feeAccess(c);
  if (acc.inbox) return acc;
  if (c.kind === 'school' && c.db.approvalRequests.some((r) => inScope(c, r) && isPeopleAction(r.action) && hasStake(c, r))) return { ...acc, inbox: true, leaveOnly: true };
  return acc;
}

function openInbox(ctx: RequestCtx): { c: Caller; acc: FeeAcc } {
  const c = caller(ctx);
  const acc = inboxAccess(c);
  if (!acc.inbox) throw forbidden('NOT_ALLOWED', NO_ACCESS);
  return { c, acc };
}

route('GET', '/approvals', (ctx) => {
  const { c, acc } = openInbox(ctx);
  const tab = (ctx.query.tab as RequestTab | undefined) === 'others' ? 'others' : 'for-you';
  const type = (ctx.query.type as RequestTypeFilter | undefined) ?? 'all';
  const schoolId = ctx.query.schoolId || undefined;
  const all = scoped(c, schoolId, acc);
  const rows = all.map((r) => ({ r, row: rowOf(c, acc, r) }));
  const forYou = (x: { r: ApprovalRequestRecord; row: RequestRowDto }): boolean => x.row.can.decide;
  const recent = (x: { r: ApprovalRequestRecord }): boolean => !isOpen(x.r.status) && ctx.now - x.r.updatedAt <= 7 * DAY;
  const others = (x: { r: ApprovalRequestRecord; row: RequestRowDto }): boolean => !forYou(x) && (isOpen(x.r.status) || recent(x));
  const linkedAll = linkedFor(c, acc, 'all').filter((l) => !schoolId || l.schoolId === schoolId);
  const linked = linkedFor(c, acc, type).filter((l) => !schoolId || l.schoolId === schoolId);
  const dto: ApprovalsDto = {
    counts: { forYou: rows.filter(forYou).length + linkedAll.filter((l) => l.forYou).length, others: rows.filter(others).length + linkedAll.filter((l) => !l.forYou).length },
    items: rows.filter((x) => (tab === 'for-you' ? forYou(x) : others(x)) && typeMatches(x.r.action, type)).map((x) => x.row),
    linked: linked.filter((l) => (tab === 'for-you' ? l.forYou : !l.forYou)),
    schools: schoolsOf(c).map((s) => ({ id: s.id, name: s.name })),
    delegation: c.kind === 'trust' && acc.owner ? 'trustee' : c.kind === 'school' && acc.principal ? 'principal' : null,
    readOnlyReason: c.kind === 'trust' && !acc.trusteeApprover ? CANNOT_APPROVE : null,
  };
  return dto;
});

const LINKED_LABELS: Record<LinkedApprovalDto['kind'], string> = { correction: 'Record correction', admission: 'Admission', receipt_cancel: 'Receipt cancellation' };

route('GET', '/approvals/summary', (ctx) => {
  const c = caller(ctx);
  const acc = inboxAccess(c);
  if (!acc.inbox) return { forYou: 0, items: [] } satisfies ApprovalSummaryDto;
  const rows = scoped(c, undefined, acc)
    .map((r) => rowOf(c, acc, r))
    .filter((r) => r.can.decide);
  const linked = linkedFor(c, acc, 'all').filter((l) => l.forYou);
  return {
    forYou: rows.length + linked.length,
    items: [
      ...rows.map((r) => ({ id: r.id, no: r.no, title: r.title, stateLabel: r.stateLabel, kind: r.action, kindLabel: r.actionLabel, at: r.createdAt })),
      ...linked.map((l) => ({ id: l.href, no: '', title: l.title, stateLabel: 'Open', kind: l.kind, kindLabel: LINKED_LABELS[l.kind], at: l.at })),
    ].slice(0, 3),
  } satisfies ApprovalSummaryDto;
});

route('GET', '/approvals/mine', (ctx) => {
  const { c, acc } = openInbox(ctx);
  const filter = ctx.query.filter === 'mine' || ctx.query.filter === 'all' ? ctx.query.filter : 'open';
  const all = scoped(c, undefined, acc);
  const mine = all.filter((r) => r.makerId === c.person.id);
  const open = all.filter((r) => isOpen(r.status));
  const linkedMine = linkedFor(c, acc, 'all').filter((l) => l.raisedBy === c.person.name);
  const items = filter === 'all' ? all : filter === 'mine' ? mine : open;
  const dto: MyRequestsDto = {
    items: items.map((r) => rowOf(c, acc, r)),
    linked: filter === 'open' ? [] : linkedMine,
    counts: { open: open.length, mine: mine.length, all: all.length },
  };
  return dto;
});

/* ---------- detail ---------- */

function structureSummary(db: MockDb, r: ApprovalRequestRecord): StructureSummaryDto | null {
  const s = db.feeStructures.find((x) => x.id === r.recordId);
  if (!s) return null;
  const totals = structureTotals(db, s);
  const frc = frcCheck(s.frcApplies, totals.compulsory, s.frcAmount);
  return {
    structureId: s.id,
    name: s.name,
    yearName: db.academicYears.find((y) => y.id === s.yearId)?.name ?? '',
    classes: classListOf(db, s.classIds),
    status: s.status,
    version: s.version,
    plan: s.plan,
    compulsory: totals.compulsory,
    oneTime: totals.oneTime,
    frc: { state: !s.frcApplies ? 'none' : frc.ok ? 'within' : 'above', over: frc.over, amount: s.frcAmount ?? null },
    instalments: s.instalments.map((i) => i.label),
    heads: s.amounts
      .filter((a) => a.category === 'base')
      .map((a) => {
        const h = db.feeHeads.find((x) => x.id === a.headId);
        return { name: h?.name ?? '', type: h?.type ?? '', base: a.amount };
      }),
  };
}

function concessionSummary(db: MockDb, r: ApprovalRequestRecord): ConcessionSummaryDto | null {
  const c = db.concessions.find((x) => x.id === r.recordId);
  if (!c) return null;
  const st = db.students.find((x) => x.id === c.studentId);
  const en = db.enrolments.find((e) => e.studentId === c.studentId && e.yearId === c.yearId);
  const cls = en && db.classes.find((x) => x.id === en.classId);
  return {
    concessionId: c.id,
    studentId: c.studentId,
    studentName: st ? `${st.firstName} ${st.lastName}` : '',
    className: cls ? CLASS_LABELS[cls.key] : '',
    type: c.type,
    percent: c.percent ?? null,
    fixed: c.fixed ?? null,
    heads: c.headIds.map((h) => db.feeHeads.find((x) => x.id === h)?.name ?? ''),
    value: c.value,
    source: c.source,
    scheme: c.scheme ?? null,
    reference: c.reference ?? null,
    reason: c.reason,
    docs: c.docs,
  };
}

function linesFor(db: MockDb, r: ApprovalRequestRecord): { label: string; text: string }[] {
  if (r.action === 'concession_rule') {
    const rule = db.concessionRules.find((x) => x.id === r.recordId);
    const p = r.payload ?? {};
    const lines = [{ label: 'Rule', text: rule?.type ?? '' }];
    if (typeof p.enabled === 'boolean') lines.push({ label: 'Switch', text: p.enabled ? 'On' : 'Off' });
    if (typeof p.percent === 'number') lines.push({ label: 'Percent', text: `${p.percent}%` });
    if (Array.isArray(p.headIds)) lines.push({ label: 'Heads', text: p.headIds.map((h) => db.feeHeads.find((x) => x.id === h)?.name ?? '').join(', ') });
    return lines;
  }
  if (r.action === 'opening_reversal') {
    const b = db.openingBatches.find((x) => x.id === r.recordId);
    return b ? [{ label: 'Import', text: b.fileName }, { label: 'Rows', text: String(b.rows.length) }] : [];
  }
  if (r.action === 'concession_end') {
    return [{ label: 'Ends from instalment', text: String(r.payload?.fromInstalment ?? '') }];
  }
  if (r.action === 'receipt_cancel') {
    const rc = db.receipts.find((x) => x.id === r.recordId);
    const st = rc && db.students.find((s) => s.id === rc.studentId);
    return rc ? [{ label: 'Receipt', text: `${rc.no} · ${rc.mode}` }, { label: 'Student', text: st ? `${st.firstName} ${st.lastName}` : '' }, { label: 'Amount', text: rupeeText(rc.total) }, { label: 'On approval', text: 'The receipt is cancelled and the fees become due again.' }] : [];
  }
  if (r.action === 'refund') {
    const f = db.refunds.find((x) => x.id === r.recordId);
    return f ? [{ label: 'Pay by', text: f.mode }, { label: 'From', text: f.source === 'credit' ? 'Credit' : 'A refundable fee already paid' }, { label: 'Amount', text: rupeeText(f.amount) }] : [];
  }
  if (r.action === 'fine_waiver') {
    const i = db.feeItems.find((x) => x.id === r.recordId);
    const st = i && db.students.find((s) => s.id === i.studentId);
    return i ? [{ label: 'Student', text: st ? `${st.firstName} ${st.lastName}` : '' }, { label: 'Fine charged', text: rupeeText(i.amount) }, { label: 'Still due', text: rupeeText(i.amount - i.concession - i.paid) }, { label: 'Waive', text: rupeeText(Number(r.payload?.amount ?? 0)) }] : [];
  }
  if (r.action === 'attendance_correction') {
    const k = db.attendanceCorrections.find((x) => x.id === r.recordId);
    if (!k) return [];
    const name = (sid: string): string => {
      const st = db.students.find((x) => x.id === sid);
      return st ? `${st.firstName} ${st.lastName}` : sid;
    };
    const word = (v: string): string => (v === 'P' ? 'Present' : v === 'A' ? 'Absent' : v === 'L' ? 'Late' : v === 'H' ? 'Half day' : 'Leave');
    return [
      { label: 'Division', text: divisionLabelOf(db, k.divisionId) ?? '' },
      { label: 'Date', text: dateLabel(k.date) },
      { label: 'Kind', text: k.kind === 'missed_day' ? 'Missed day (no register was taken)' : 'Change of a locked register' },
      ...k.lines.map((l) => ({ label: name(l.studentId), text: `${l.from === 'P' && k.kind === 'missed_day' ? 'Not marked' : word(l.from)} to ${word(l.to)}` })),
    ];
  }
  if (r.action === 'leave' || r.action === 'leave_shorten') {
    const a = db.leaveApplications.find((x) => x.id === r.recordId);
    if (!a) return [];
    const st = db.staff.find((x) => x.id === a.staffId);
    const out = [{ label: 'Staff', text: st ? staffName(db, st) : a.staffId }, { label: 'Leave', text: `${a.no} · ${partsText(a)}` }, { label: 'Dates', text: spanText(a.from, a.endedOn ?? a.to) }];
    if (r.action === 'leave_shorten') out.push({ label: 'Back after', text: String(r.payload?.lastDay ?? '') });
    return out;
  }
  if (r.action === 'regularisation') {
    const g = db.regularisations.find((x) => x.id === r.recordId);
    if (!g) return [];
    const st = db.staff.find((x) => x.id === g.staffId);
    return [
      { label: 'Staff', text: st ? staffName(db, st) : g.staffId },
      { label: 'Day', text: dateLabel(g.date) },
      { label: 'In', text: g.inTime ?? 'Not given' },
      { label: 'Out', text: g.outTime ?? 'Not given' },
    ];
  }
  if (r.action === 'late_waiver') {
    const w = db.lateWaivers.find((x) => x.id === r.recordId);
    if (!w) return [];
    const people = new Set(w.marks.map((m) => m.staffId)).size;
    const out = [{ label: 'Late marks', text: `${w.marks.length} of ${people} ${people === 1 ? 'person' : 'people'}` }];
    for (const m of w.marks.slice(0, 6)) {
      const st = db.staff.find((x) => x.id === m.staffId);
      out.push({ label: st ? staffName(db, st) : m.staffId, text: dateLabel(m.date) });
    }
    if (w.marks.length > 6) out.push({ label: 'And', text: `${w.marks.length - 6} more` });
    return out;
  }
  if (r.action === 'attendance_reopen') return [{ label: 'Month', text: monthLabel(String(r.payload?.month ?? '')) }];
  if (r.action === 'proxy_allowance') {
    const a = db.proxyAllowances.find((x) => x.id === r.recordId);
    if (!a) return [];
    const out = [
      { label: 'Month', text: monthLabel(a.month) },
      { label: 'Total', text: `Rs ${(a.totalPaise / 100).toLocaleString('en-IN')}` },
    ];
    for (const l of a.rows.filter((v) => v.amountPaise > 0).slice(0, 6)) {
      const st = db.staff.find((x) => x.id === l.staffId);
      out.push({ label: st ? staffName(db, st) : l.staffId, text: `${l.paidPeriods} paid of ${l.periods} periods, Rs ${(l.amountPaise / 100).toLocaleString('en-IN')}` });
    }
    return out;
  }
  if (r.action === 'balance_adjustment') {
    const rows = Array.isArray(r.payload?.rows) ? (r.payload.rows as { staffId: string; typeCode: string; days: number; kind: string }[]) : [];
    const out = rows.slice(0, 8).map((l) => {
      const st = db.staff.find((x) => x.id === l.staffId);
      return { label: st ? staffName(db, st) : l.staffId, text: `${l.kind} ${l.typeCode} ${l.days > 0 && l.kind === 'Adjustment' ? '+' : ''}${l.days}` };
    });
    if (rows.length > 8) out.push({ label: 'And', text: `${rows.length - 8} more lines` });
    return out;
  }
  if (r.action === 'circular') {
    const k = db.circulars.find((x) => x.id === r.recordId);
    if (!k) return [];
    const out = [
      { label: 'Number', text: k.number },
      { label: 'To', text: `${k.audienceLabel} parents` },
      { label: 'Families', text: String(k.familyIds.length) },
      { label: 'Channels', text: k.channels.map((ch) => (ch === 'app' ? 'App' : ch === 'whatsapp' ? 'WhatsApp' : ch === 'sms' ? 'SMS' : 'Email')).join(', ') },
    ];
    if (k.urgent) out.push({ label: 'Marked', text: 'Urgent' });
    if (k.correctsId) out.push({ label: 'Corrects', text: db.circulars.find((x) => x.id === k.correctsId)?.number ?? '' });
    return out;
  }
  if (r.action === 'student_note') {
    const k = db.notes.find((x) => x.id === r.recordId);
    if (!k) return [];
    const st = db.students.find((x) => x.id === k.studentId);
    const dv = db.divisions.find((x) => x.id === k.divisionId);
    return [
      { label: 'Student', text: st ? nameOfStudent(st) : '' },
      { label: 'Class', text: divisionLabelOf(db, dv?.id) ?? '' },
      { label: 'Category', text: CATEGORY_LABELS[k.category] },
      { label: 'Written by', text: k.writerName },
      { label: 'Note', text: k.text || (k.voice ? `Voice note, ${k.voice.durationSec} seconds` : '') },
    ];
  }
  if (r.action === 'marks_change') {
    const p = marksChangeOf(r);
    if (!p) return [];
    const ex = db.exams.find((x) => x.id === p.examId);
    const subject = db.subjects.find((x) => x.id === p.subjectId);
    return [
      { label: 'Student', text: p.studentName },
      { label: 'Class', text: divisionLabelOf(db, p.divisionId) ?? '' },
      { label: 'Subject', text: `${subject?.name ?? ''}, ${p.componentName}` },
      { label: 'Exam', text: ex?.name ?? '' },
      { label: 'Old mark', text: marksValueText(p.oldValue) },
      { label: 'New mark', text: marksValueText(p.newValue) },
      { label: 'Asked by', text: r.makerName },
      { label: 'Reason', text: p.reason },
    ];
  }
  if (r.action === 'result_publish') return publishRequestLines(db, r);
  if (r.action === 'guardian_result_limit') return limitRequestLines(db, r);
  if (r.action === 'adhoc_charge') {
    const p = r.payload ?? {};
    return [{ label: 'Fee head', text: db.feeHeads.find((h) => h.id === p.headId)?.name ?? '' }, { label: 'Amount', text: rupeeText(Number(p.amount ?? 0)) }, { label: 'Due date', text: String(p.due ?? '') }];
  }
  return [];
}

function applyProblem(db: MockDb, r: ApprovalRequestRecord): string | null {
  if (!isOpen(r.status)) return null;
  if (r.recordKind === 'structure') {
    const s = db.feeStructures.find((x) => x.id === r.recordId);
    if (!s) return 'This fee structure no longer exists.';
    if (s.status !== 'Principal review' && s.status !== 'Trustee approval') return 'This structure is not waiting for a decision any more.';
  }
  if (r.recordKind === 'concession') {
    const c = db.concessions.find((x) => x.id === r.recordId);
    if (!c) return 'This concession no longer exists.';
    if (r.action === 'concession' && c.status !== 'Pending') return 'This concession is not waiting any more.';
    if (r.action === 'concession_end' && c.status !== 'Approved') return 'This concession has already ended.';
    if (!db.enrolments.some((e) => e.studentId === c.studentId && e.yearId === c.yearId && (e.status === 'active' || e.status === 'detained'))) return 'This student is no longer enrolled.';
  }
  if (r.recordKind === 'opening_batch') {
    const b = db.openingBatches.find((x) => x.id === r.recordId);
    if (!b || b.status !== 'Imported') return 'This import was already reversed.';
  }
  if (r.recordKind === 'receipt') {
    const rc = db.receipts.find((x) => x.id === r.recordId);
    if (!rc || rc.status !== 'Cancel requested') return 'This receipt is not waiting to be cancelled.';
  }
  if (r.recordKind === 'refund') {
    const f = db.refunds.find((x) => x.id === r.recordId);
    if (!f || f.status !== 'Requested') return 'This refund is not waiting any more.';
  }
  if (r.recordKind === 'attendance_correction') {
    const k = db.attendanceCorrections.find((x) => x.id === r.recordId);
    if (!k) return 'This correction no longer exists.';
    const d = db.divisions.find((x) => x.id === k.divisionId);
    if (d && freezeCovering(db, k.schoolId, d.classId, k.date)) return 'Attendance for this date is frozen. Reject the request.';
  }
  if (r.recordKind === 'leave') {
    const a = db.leaveApplications.find((x) => x.id === r.recordId);
    if (!a) return 'This leave no longer exists.';
    if (a.status !== 'Pending') return 'This leave is not waiting for a decision any more.';
    const closed = lockedMonthOf(db, a.schoolId, a.from, a.to);
    if (closed) return MONTH_LOCKED_TEXT(closed);
  }
  if (r.recordKind === 'leave_shorten') {
    const a = db.leaveApplications.find((x) => x.id === r.recordId);
    if (!a || a.status !== 'Approved') return 'This leave is not approved any more.';
  }
  if (r.recordKind === 'regularisation') {
    const g = db.regularisations.find((x) => x.id === r.recordId);
    if (!g) return 'This missed punch no longer exists.';
    if (g.status !== 'Pending') return 'This missed punch is not waiting for a decision any more.';
  }
  if (r.recordKind === 'late_waiver') {
    const w = db.lateWaivers.find((x) => x.id === r.recordId);
    if (!w || w.status !== 'Pending') return 'This waiver is not waiting for a decision any more.';
  }
  if (r.recordKind === 'proxy_allowance') {
    const a = db.proxyAllowances.find((x) => x.id === r.recordId);
    if (!a || a.status !== 'Pending') return 'This allowance is not waiting for a decision any more.';
  }
  if (r.recordKind === 'attendance_month') {
    const m = db.attendanceMonths.find((x) => x.id === r.recordId);
    if (!m || m.status !== 'Locked') return 'This month is not closed any more.';
  }
  if (r.recordKind === 'circular') {
    const k = db.circulars.find((x) => x.id === r.recordId);
    if (!k) return 'This circular no longer exists.';
    if (k.status !== 'awaiting') return 'This circular is not waiting for a decision any more.';
  }
  if (r.recordKind === 'student_note') {
    const k = db.notes.find((x) => x.id === r.recordId);
    if (!k) return 'This note no longer exists.';
    if (k.status !== 'awaiting' || k.requestId !== r.id) return 'This note is not waiting for a decision any more.';
  }
  if (r.recordKind === 'marks_change') {
    const p = marksChangeOf(r);
    const sh = p ? db.markSheets.find((x) => x.id === p.sheetId) : undefined;
    if (!p || !sh) return 'This mark sheet no longer exists.';
    const ex = db.exams.find((x) => x.id === p.examId);
    const locked = !!ex && (ex.stage === 'locked' || ex.stage === 'published' || db.markLocks.some((l) => l.examId === ex.id && l.classId === sh.classId && l.unlockedAt === undefined));
    if (!locked) return 'The class was unlocked. Reject this request and edit the mark directly.';
    const now = sh.values[p.studentId]?.[p.componentId]?.[0] ?? null;
    if (now !== p.oldValue) return 'The mark changed since this request was made. Reject it and ask again.';
  }
  if (r.recordKind === 'result_publish') return publishRequestProblem(db, r, dayOf(Date.now()));
  if (r.recordKind === 'guardian_result_limit') return limitRequestProblem(db, r);
  if (r.recordKind === 'fine') {
    const i = db.feeItems.find((x) => x.id === r.recordId);
    if (!i) return 'This fine no longer exists.';
    if (i.amount - i.concession - i.paid <= 0) return 'This fine is paid now. Reject the request.';
  }
  return null;
}

function recordLink(db: MockDb, r: ApprovalRequestRecord): { href: string | null; label: string | null } {
  if (r.recordKind === 'structure') return { href: `/schools/${r.schoolId}/fees/structures/${r.recordId}`, label: 'Open structure' };
  if (r.recordKind === 'concession') {
    const c = db.concessions.find((x) => x.id === r.recordId);
    return { href: c ? `/schools/${r.schoolId}/students/${c.studentId}?tab=fees` : null, label: 'Open student fee plan' };
  }
  if (r.recordKind === 'rule') return { href: `/schools/${r.schoolId}/fees/concessions`, label: 'Open concessions' };
  if (r.recordKind === 'opening_batch') return { href: `/schools/${r.schoolId}/fees/opening-dues`, label: 'Open opening dues' };
  if (r.recordKind === 'receipt') return { href: `/schools/${r.schoolId}/fees/receipts/${r.recordId}`, label: 'Open receipt' };
  if (r.recordKind === 'refund') {
    const f = db.refunds.find((x) => x.id === r.recordId);
    return { href: f ? `/schools/${r.schoolId}/students/${f.studentId}?tab=fees` : null, label: 'Open student fees' };
  }
  if (r.recordKind === 'fine') {
    const sid = r.payload?.studentId;
    return { href: typeof sid === 'string' ? `/schools/${r.schoolId}/students/${sid}?tab=fees` : null, label: 'Open student fees' };
  }
  if (r.recordKind === 'charge') {
    const sid = r.payload?.studentId;
    return { href: typeof sid === 'string' ? `/schools/${r.schoolId}/students/${sid}?tab=fees` : null, label: 'Open student fees' };
  }
  if (r.recordKind === 'leave' || r.recordKind === 'leave_shorten') return { href: `/schools/${r.schoolId}/leave?open=${r.recordId}`, label: 'Open leave' };
  if (r.recordKind === 'attendance_correction') {
    const k = db.attendanceCorrections.find((x) => x.id === r.recordId);
    return { href: k ? `/schools/${r.schoolId}/attendance/mark/${k.divisionId}?date=${k.date}` : null, label: 'Open register' };
  }
  if (r.recordKind === 'regularisation') {
    const g = db.regularisations.find((x) => x.id === r.recordId);
    return { href: g ? `/schools/${r.schoolId}/staff-attendance?date=${g.date}` : null, label: 'Open that day' };
  }
  if (r.recordKind === 'late_waiver') return { href: `/schools/${r.schoolId}/staff-attendance`, label: 'Open staff attendance' };
  if (r.recordKind === 'attendance_month') return { href: `/schools/${r.schoolId}/staff-attendance/months`, label: 'Open months' };
  if (r.recordKind === 'proxy_allowance') return { href: `/schools/${r.schoolId}/substitutions/log?tab=allowance&month=${String(r.payload?.month ?? '')}`, label: 'Open allowance' };
  if (r.recordKind === 'circular') return { href: `/schools/${r.schoolId}/circulars/${r.recordId}`, label: 'Open circular' };
  if (r.recordKind === 'student_note') return { href: `/schools/${r.schoolId}/diary/notes/${r.recordId}`, label: 'Open note' };
  if (r.recordKind === 'marks_change') return { href: `/schools/${r.schoolId}/exams/marks/sheets/${String(marksChangeOf(r)?.sheetId ?? '')}`, label: 'Open mark sheet' };
  if (r.recordKind === 'result_publish') return { href: `/schools/${r.schoolId}/exams/results${publishPayloadOf(r) ? `?examId=${publishPayloadOf(r)?.examId}` : ''}`, label: 'Open results' };
  if (r.recordKind === 'guardian_result_limit') return { href: `/schools/${r.schoolId}/students/${String(r.payload?.studentId ?? '')}`, label: 'Open student' };
  if (r.recordKind === 'leave_adjust') return { href: `/schools/${r.schoolId}/leave/balances`, label: 'Open leave balances' };
  return { href: null, label: null };
}

function detailOf(c: Caller, acc: FeeAcc, r: ApprovalRequestRecord): RequestDetailDto {
  const question = r.status === 'Info requested' ? ([...r.history].reverse().find((h) => h.kind === 'Asked for information')?.note ?? null) : null;
  const link = recordLink(c.db, r);
  return {
    ...rowOf(c, acc, r),
    chain: r.steps
      ? r.steps.map((st, i) => ({
          kind: st.kind,
          label: STEP_LABELS[st.kind],
          names: st.kind === 'reporting_head' ? st.personIds.map((pid) => c.db.people.find((p) => p.id === pid)?.name ?? '').filter(Boolean) : [STEP_LABELS[st.kind]],
          state: st.state,
          byName: st.byName ?? null,
          at: st.at ?? null,
          note: st.note ?? null,
          current: isOpen(r.status) && i === (r.stepIndex ?? 0),
        }))
      : null,
    detail: r.detail,
    attachments: r.attachments,
    history: [...r.history]
      .reverse()
      .map((h) => ({ id: h.id, kind: h.kind, actorName: h.actorName, note: h.note ?? null, onBehalfOf: h.onBehalfOf ?? null, otpUsed: !!h.otpUsed, at: h.at })),
    structure: r.recordKind === 'structure' ? structureSummary(c.db, r) : null,
    concession: r.recordKind === 'concession' ? concessionSummary(c.db, r) : null,
    lines: linesFor(c.db, r),
    leaveId: r.recordKind === 'leave' || r.recordKind === 'leave_shorten' ? r.recordId : null,
    question,
    cannotApply: applyProblem(c.db, r),
    step: r.payload?.step === 'review' ? 'review' : r.payload?.step === 'approve' ? 'approve' : null,
    recordHref: link.href,
    recordLabel: link.label,
  };
}

function findRequest(c: Caller, rid: string | undefined): ApprovalRequestRecord {
  const r = c.db.approvalRequests.find((x) => x.id === rid || requestNo(x.seq) === rid);
  if (!r || !inScope(c, r)) throw notFound('This request was not found.');
  return r;
}

/* ---------- actions ---------- */

function act(ctx: RequestCtx, kind: 'approve' | 'reject' | 'ask-info' | 'reply' | 'withdraw') {
  const { c, acc } = openInbox(ctx);
  const r = findRequest(c, ctx.params.rid);
  const body = validate(decideSchema, ctx.body ?? {});
  const now = ctx.now;
  // a note to parents is approved or returned; the engine's "Info requested" is not used for it (brief NT5)
  if (kind === 'ask-info' && r.action === 'marks_change') throw new HttpError(409, 'NOT_SUPPORTED', 'A marks change is approved or rejected. Asking for more information is not used.');
  if (kind === 'ask-info' && (r.action === 'result_publish' || r.action === 'guardian_result_limit')) throw new HttpError(409, 'NOT_SUPPORTED', 'A results request is approved or rejected. Asking for more information is not used.');
  if (kind === 'ask-info' && r.action === 'student_note') throw new HttpError(409, 'NOT_SUPPORTED', 'A note to parents is approved or returned. Asking for more information is not used.');
  if (kind === 'approve' && r.action === 'result_publish') {
    // decideSchema strips `publishAt`: read it from the raw body; the action validates it (400 TIME_IN_PAST) before anything changes
    const raw = (ctx.body as { publishAt?: { date?: unknown; time?: unknown } } | undefined)?.publishAt;
    const payload = (r.payload ??= {});
    if (raw && typeof raw.date === 'string' && typeof raw.time === 'string') payload.publishAt = { date: raw.date, time: raw.time };
    else delete payload.publishAt;
  }
  if (kind === 'approve') decide(c.db, r, c.person, 'Approved', body, now, c.today);
  else if (kind === 'reject') decide(c.db, r, c.person, 'Rejected', body, now, c.today);
  else if (kind === 'ask-info') decide(c.db, r, c.person, 'Asked for information', body, now, c.today);
  else if (kind === 'reply') reply(c.db, r, c.person, body.note, now, body.attachments);
  else withdraw(c.db, r, c.person, body.note, now);
  return detailOf(c, acc, r);
}

route('POST', '/approvals/:rid/approve', (ctx) => act(ctx, 'approve'));
route('POST', '/approvals/:rid/reject', (ctx) => act(ctx, 'reject'));
route('POST', '/approvals/:rid/ask-info', (ctx) => act(ctx, 'ask-info'));
route('POST', '/approvals/:rid/reply', (ctx) => act(ctx, 'reply'));
route('POST', '/approvals/:rid/withdraw', (ctx) => act(ctx, 'withdraw'));

route('POST', '/approvals/:rid/otp', (ctx) => {
  const { c } = openInbox(ctx);
  const r = findRequest(c, ctx.params.rid);
  const check = deciderCheck(c.db, c.person, r, c.today);
  if (!check.ok) throw forbidden('NOT_ALLOWED', check.reason ?? CANNOT_APPROVE);
  if (!otpRequired(c.db, r)) throw badRequest('OTP_NOT_NEEDED', 'This request does not need a code.');
  const ch = startApprovalOtp(c.db, r, c.person, ctx.now);
  return challengeDto(ch);
});

/* ---------- approval rules ---------- */

function trusteeApprovers(c: Caller): string[] {
  const names = c.db.assignments
    .filter((a) => a.kind === 'trust' && a.orgId === c.org.id && (a.level === 'Owner' || a.level === 'Approver'))
    .map((a) => c.db.people.find((p) => p.id === a.personId))
    .filter((p): p is NonNullable<typeof p> => !!p && p.status !== 'invited');
  return [...new Set(names.map((p) => p.name))];
}

function matrixDto(c: Caller, acc: FeeAcc): MatrixDto {
  const m = matrixOf(c.db, c.org.id);
  return {
    rows: ACTION_TYPES.map((a) => {
      const row = m.rows.find((r) => r.action === a.key);
      return { action: a.key, label: a.label, live: a.live, fixedRoute: !!a.fixedRoute, bands: row?.bands ?? [{ upTo: null, role: 'principal' }], otpAbove: row?.otpAbove ?? 0, unit: unitOf(a.key) };
    }),
    can: { edit: acc.owner },
    reason: acc.owner ? null : 'Only an Owner can change approval rules.',
    trusteeApprovers: trusteeApprovers(c),
  };
}

route('GET', '/approvals/matrix', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  if (!acc.inbox && !acc.view) throw forbidden('NOT_ALLOWED', NO_ACCESS);
  return matrixDto(c, acc);
});

route('PUT', '/approvals/matrix', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  if (!acc.owner) throw forbidden('OWNER_ONLY', 'Only an Owner can change approval rules.');
  const body = validate(matrixSchema, ctx.body);
  const m = matrixOf(c.db, c.org.id);
  const fields: Record<string, string> = {};
  const next = m.rows.map((r) => ({ ...r, bands: r.bands.map((b) => ({ ...b })) }));
  for (const input of body.rows) {
    const def = actionDef(input.action);
    if (!def) throw badRequest('UNKNOWN_ACTION', 'Unknown approval type.');
    if (def.fixedRoute) continue;
    const bands: Band[] = input.bands.map((b, i, all) => ({ upTo: i === all.length - 1 ? null : b.upTo, role: b.role as ApproverRole, ...(b.steps ? { steps: b.steps } : {}) }));
    const row = { action: input.action, bands, otpAbove: unitOf(input.action) === 'days' ? 0 : input.otpAbove, unit: unitOf(input.action) };
    const problems = checkMatrixRow(row);
    for (const p of problems) fields[`${input.action}.${p.field}${p.index !== undefined ? `.${p.index}` : ''}`] = p.message;
    const at = next.findIndex((r) => r.action === input.action);
    if (at >= 0) next[at] = row;
    else next.push(row);
  }
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  const before = JSON.stringify(m.rows);
  m.rows = next;
  m.updatedBy = c.person.name;
  m.updatedAt = ctx.now;
  logEvent('approval_rules_updated', `Updated approval rules by ${c.person.name} (was ${before.length} chars)`, c.person.id);
  return matrixDto(c, acc);
});

/* ---------- delegation ---------- */

const NOT_TRUSTEE_DELEGATE = 'Only an Owner can set a delegate.';
const NOT_PRINCIPAL_DELEGATE = 'Only the Principal can set a delegate.';

function delegationDto(c: Caller, acc: FeeAcc, scope: 'trustee' | 'principal'): DelegationDto {
  const role: ApproverRole = scope === 'trustee' ? 'trustee' : 'principal';
  const canSet = scope === 'trustee' ? c.kind === 'trust' && acc.owner : c.kind === 'school' && acc.principal;
  const schoolId = c.kind === 'school' ? c.assignment.schoolId : undefined;
  const candidates =
    scope === 'trustee'
      ? c.db.assignments
          .filter((a) => a.kind === 'trust' && a.orgId === c.org.id && a.personId !== c.person.id && (a.level === 'Owner' || a.level === 'Full access' || a.level === 'Approver'))
          .map((a) => ({ a, p: c.db.people.find((x) => x.id === a.personId) }))
          .filter((x): x is { a: typeof x.a; p: NonNullable<typeof x.p> } => !!x.p && x.p.status !== 'invited')
          .map((x) => ({ personId: x.p.id, name: x.p.name, label: String(x.a.level) }))
      : c.db.assignments
          .filter((a) => a.kind === 'school' && a.roleKey === 'vice_principal' && a.schoolId === schoolId && a.personId !== c.person.id)
          .map((a) => c.db.people.find((x) => x.id === a.personId))
          .filter((p): p is NonNullable<typeof p> => !!p)
          .map((p) => ({ personId: p.id, name: p.name, label: 'Vice Principal' }));
  const seen = new Set<string>();
  const unique = candidates.filter((x) => (seen.has(x.personId) ? false : (seen.add(x.personId), true)));
  const d = c.db.delegations.find((x) => x.orgId === c.org.id && x.role === role && x.fromId === c.person.id && (scope === 'trustee' || x.schoolId === schoolId));
  return {
    scope,
    candidates: unique,
    current: d ? { toId: d.toId, toName: c.db.people.find((p) => p.id === d.toId)?.name ?? '', until: d.until, enabled: d.enabled, active: delegationActive({ fromId: d.fromId, toId: d.toId, role: d.role, until: d.until, enabled: d.enabled }, c.today) } : null,
    canSet,
    reason: canSet ? null : scope === 'trustee' ? NOT_TRUSTEE_DELEGATE : NOT_PRINCIPAL_DELEGATE,
  };
}

route('GET', '/approvals/delegation', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  const scope = ctx.query.scope === 'principal' ? 'principal' : 'trustee';
  return delegationDto(c, acc, scope);
});

route('PUT', '/approvals/delegation', (ctx) => {
  const c = caller(ctx);
  const acc = feeAccess(c);
  const body = validate(delegationSchema, ctx.body);
  const info = delegationDto(c, acc, body.scope);
  if (!info.canSet) throw forbidden('NOT_ALLOWED', info.reason ?? NOT_TRUSTEE_DELEGATE);
  if (body.until < c.today) throw badRequest('VALIDATION_ERROR', PICK_TODAY_OR_LATER, { until: PICK_TODAY_OR_LATER });
  const person = info.candidates.find((x) => x.personId === body.toId);
  if (!person) throw badRequest('VALIDATION_ERROR', 'Pick another member.', { toId: 'Pick another member.' });
  const role: ApproverRole = body.scope === 'trustee' ? 'trustee' : 'principal';
  const schoolId = c.kind === 'school' ? c.assignment.schoolId : undefined;
  let d = c.db.delegations.find((x) => x.orgId === c.org.id && x.role === role && x.fromId === c.person.id && (body.scope === 'trustee' || x.schoolId === schoolId));
  if (!d) {
    d = { id: id('dlg'), orgId: c.org.id, role, fromId: c.person.id, toId: body.toId, until: body.until, enabled: body.enabled, createdAt: ctx.now, ...(schoolId ? { schoolId } : {}) };
    c.db.delegations.push(d);
  }
  d.toId = body.toId;
  d.until = body.until;
  d.enabled = body.enabled;
  logEvent('delegation_saved', `${c.person.name} ${body.enabled ? `delegates ${APPROVER_LABELS[role]} approvals to ${person.name} until ${body.until}` : 'turned delegation off'}`, c.person.id);
  const to = c.db.people.find((p) => p.id === body.toId);
  if (to?.mobile && body.enabled) sendMessage('sms', to.mobile, `${c.person.name} asked you to approve ${APPROVER_LABELS[role]} requests until ${body.until}.`);
  return delegationDto(c, acc, body.scope);
});

/* The detail route is last: the fixed paths above (summary, mine, matrix, delegation) must win over :rid. */
route('GET', '/approvals/:rid', (ctx) => {
  const { c, acc } = openInbox(ctx);
  return detailOf(c, acc, findRequest(c, ctx.params.rid));
});
