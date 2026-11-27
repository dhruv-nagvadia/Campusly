import type { FeeRowDto, FeesDto } from '@/api/dto/enquiries';
import { CLASS_LABELS } from '@/domain/school';
import { cancelDecisionSchema, cancelRequestSchema } from '@/lib/validationEnquiries';
import { admissionAccess, admissionReason, requireAdmission, settingsOf, type AdmissionAcc } from '../admissionService';
import type { ApplicationRecord, SchoolRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { schoolLock } from './academicYears';
import { caller, findSchool, istDate, type Caller } from './schools';

/**
 * Flow 10 (C): the registration fee list (screen 8) and receipt cancellation.
 * A receipt is never edited or deleted (BR-14-09). A cancellation is asked for with a reason and decided by someone else (Q1).
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C.
 */

const NO_FEES = 'Your role cannot open registration fees.';
const NO_REQUEST = 'Only the Administrative Officer and the Principal can ask to cancel a receipt.';
const NO_DECIDE = 'Only the Accountant or the Principal can decide a cancellation.';
const OWN_REQUEST = 'You asked for this cancellation. Someone else has to decide it.';

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: AdmissionAcc;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return { c, s, a: admissionAccess(c, s) };
}

function needFees(x: Ctx): void {
  if (!x.a.viewFees) throw forbidden('NOT_ALLOWED', NO_FEES);
}

const childOf = (p: ApplicationRecord): string => `${p.firstName} ${p.lastName}`.trim();

function feeRow(x: Ctx, p: ApplicationRecord): FeeRowDto {
  const fee = p.fee;
  if (!fee) throw notFound('This receipt was not found.');
  const lock = schoolLock(x.c, x.s);
  const maker = fee.cancel?.requestedById === x.c.person.id;
  const pending = fee.status === 'cancel_requested';
  let decideReason: string | null = null;
  if (pending && !x.a.approveCancel) decideReason = NO_DECIDE;
  else if (pending && maker) decideReason = OWN_REQUEST;
  return {
    applicationId: p.id,
    applicationNumber: p.number,
    childName: childOf(p),
    classLabel: CLASS_LABELS[p.classKey],
    amount: fee.amount,
    mode: fee.mode,
    reference: fee.reference,
    collectedBy: fee.collectedBy,
    at: fee.at,
    receiptNo: fee.receiptNo,
    status: fee.status,
    quota: p.quota,
    cancel: fee.cancel
      ? {
          requestedBy: fee.cancel.requestedBy,
          reason: fee.cancel.reason,
          at: fee.cancel.at,
          decidedBy: fee.cancel.decidedBy ?? null,
          approved: fee.cancel.approved ?? null,
          decisionNote: fee.cancel.decisionNote ?? null,
        }
      : null,
    canRequest: x.a.requestCancel && !lock && fee.status === 'received',
    canDecide: pending && x.a.approveCancel && !maker && !lock,
    decideReason,
  };
}

route('GET', '/schools/:id/admissions/fees', (ctx) => {
  const x = open(ctx);
  needFees(x);
  const { c, s, a } = x;
  const st = settingsOf(c.db, s);
  const year = c.db.academicYears.find((y) => y.id === st.yearId);
  const apps = c.db.applications.filter((p) => p.schoolId === s.id && p.yearId === st.yearId && p.fee);
  apps.sort((p, q) => (q.fee?.at ?? 0) - (p.fee?.at ?? 0));
  const today = c.today;
  const live = apps.filter((p) => p.fee && p.fee.status !== 'cancelled');
  const sum = (list: ApplicationRecord[]) => ({ amount: list.reduce((n, p) => n + (p.fee?.amount ?? 0), 0), count: list.length });
  const lock = schoolLock(c, s);
  const requestReason = lock ? lock.message : a.requestCancel ? null : NO_REQUEST;
  const dto: FeesDto = {
    schoolId: s.id,
    schoolName: s.name,
    year: year ? { id: year.id, name: year.name } : null,
    counters: {
      today: sum(live.filter((p) => p.fee && istDate(p.fee.at) === today)),
      season: sum(live),
      cash: sum(live.filter((p) => p.fee?.mode === 'Cash')),
      upiCard: sum(live.filter((p) => p.fee?.mode === 'UPI' || p.fee?.mode === 'Card')),
    },
    rows: apps.slice(0, 300).map((p) => feeRow(x, p)),
    total: apps.length,
    pendingCancellations: apps.filter((p) => p.fee?.status === 'cancel_requested').length,
    can: { requestCancel: a.requestCancel && !lock, approveCancel: a.approveCancel && !lock },
    requestReason,
    readOnlyReason: admissionReason(c, s, false),
  };
  return dto;
});

function findFeeApp(x: Ctx, applicationId: string | undefined): ApplicationRecord {
  const p = x.c.db.applications.find((q) => q.id === applicationId && q.schoolId === x.s.id);
  if (!p || !p.fee) throw notFound('This receipt was not found.');
  return p;
}

route('POST', '/schools/:id/admissions/fees/:aid/cancel-request', (ctx) => {
  const x = open(ctx);
  needFees(x);
  requireAdmission(x.c, x.s, true);
  if (!x.a.requestCancel) throw forbidden('NOT_ALLOWED', NO_REQUEST);
  const p = findFeeApp(x, ctx.params.aid);
  const fee = p.fee as NonNullable<ApplicationRecord['fee']>;
  if (fee.status === 'cancelled') throw badRequest('ALREADY_CANCELLED', 'This receipt is already cancelled.');
  if (fee.status === 'cancel_requested') throw badRequest('ALREADY_REQUESTED', 'A cancellation is already waiting for a decision.');
  const body = validate(cancelRequestSchema, ctx.body);
  fee.status = 'cancel_requested';
  fee.cancel = { requestedBy: x.c.person.name, requestedById: x.c.person.id, reason: body.reason, at: ctx.now };
  p.timeline.push({ at: ctx.now, by: x.c.person.name, text: `Cancellation of receipt ${fee.receiptNo} requested: ${body.reason}` });
  logEvent('reg_fee_cancel_requested', `Receipt ${fee.receiptNo} (${p.number}) at ${x.s.name}: cancellation requested by ${x.c.person.name}`, x.c.person.id);
  return feeRow(x, p);
});

route('POST', '/schools/:id/admissions/fees/:aid/cancel-decision', (ctx) => {
  const x = open(ctx);
  needFees(x);
  requireAdmission(x.c, x.s, true);
  if (!x.a.approveCancel) throw forbidden('NOT_ALLOWED', NO_DECIDE);
  const p = findFeeApp(x, ctx.params.aid);
  const fee = p.fee as NonNullable<ApplicationRecord['fee']>;
  if (fee.status !== 'cancel_requested' || !fee.cancel) throw badRequest('NOT_REQUESTED', 'No cancellation is waiting for a decision on this receipt.');
  // The maker never decides their own request (Q1).
  if (fee.cancel.requestedById === x.c.person.id) throw forbidden('MAKER_CANNOT_DECIDE', OWN_REQUEST);
  const body = validate(cancelDecisionSchema, ctx.body);
  fee.cancel.decidedBy = x.c.person.name;
  fee.cancel.decidedAt = ctx.now;
  fee.cancel.approved = body.approve;
  if (body.note) fee.cancel.decisionNote = body.note;
  fee.status = body.approve ? 'cancelled' : 'received';
  p.timeline.push({ at: ctx.now, by: x.c.person.name, text: body.approve ? `Receipt ${fee.receiptNo} cancelled` : `Cancellation of receipt ${fee.receiptNo} refused${body.note ? `: ${body.note}` : ''}` });
  logEvent(body.approve ? 'reg_fee_cancelled' : 'reg_fee_cancel_refused', `Receipt ${fee.receiptNo} (${p.number}) at ${x.s.name}: ${body.approve ? 'cancelled' : 'cancellation refused'} by ${x.c.person.name}`, x.c.person.id);
  return feeRow(x, p);
});
