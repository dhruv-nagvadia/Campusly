import {
  APPROVAL_OTP,
  canAct,
  checkDecider,
  DEFAULT_MATRIX,
  noteLimitsOf,
  hasNoteMax,
  needsOtp,
  nextStatus,
  requestNo,
  routeBand,
  unitOf,
  type ApproverRole,
  type ChainStep,
  type DecisionCheck,
  type HistoryKind,
  type MatrixRow,
} from '@/domain/approvals';
import { maskMobile } from '@/lib/format';
import { id, numericCode } from '@/lib/ids';
import type { ApprovalMatrixRecord, ApprovalRequestRecord, ChallengeRecord, MockDb, PersonRecord } from './db';
import { HttpError, badRequest } from './http';
import { hitHourlyLimit, logEvent, MAX_OTP_PER_HOUR, rate, sendMessage } from './services';

/**
 * The approvals engine of the mock server (SRS phase 21): matrix, requests, maker-checker, OTP, apply-once.
 * Rules are in src/domain/approvals.ts. Each module that needs approval registers an action here (a registry, so later
 * flows add theirs without new screens).
 */

export interface ActionHandler {
  /**
   * Applies the approved change. Called once, inside the approval; throw an HttpError to refuse the approval when the change can
   * no longer be applied (nothing is approved then).
   */
  apply(db: MockDb, req: ApprovalRequestRecord, now: number, actor: PersonRecord): void;
  /** The request was rejected or withdrawn: put the record back (a structure returns to the Accountant). */
  closed?(db: MockDb, req: ApprovalRequestRecord, kind: 'Rejected' | 'Withdrawn', now: number, actor: PersonRecord): void;
}

const handlers = new Map<string, ActionHandler>();
export const registerAction = (action: string, h: ActionHandler): void => {
  handlers.set(action, h);
};

/* ---------- matrix ---------- */

export function matrixOf(db: MockDb, orgId: string): ApprovalMatrixRecord {
  let m = db.approvalMatrices.find((x) => x.orgId === orgId);
  if (!m) {
    m = { orgId, rows: DEFAULT_MATRIX.map((r) => ({ ...r, bands: r.bands.map((b) => ({ ...b })) })), updatedBy: 'Campusly', updatedAt: Date.now() };
    db.approvalMatrices.push(m);
  }
  // rows added by later flows (Flow 13 leave) appear in a Trust that was saved before them
  for (const d of DEFAULT_MATRIX) if (!m.rows.some((r) => r.action === d.action)) m.rows.push({ ...d, bands: d.bands.map((b) => ({ ...b, ...(b.steps ? { steps: [...b.steps] } : {}) })) });
  return m;
}

export const rowOf = (db: MockDb, orgId: string, action: string): MatrixRow | undefined => matrixOf(db, orgId).rows.find((r) => r.action === action);

/* ---------- people ---------- */

const activeNow = (a: { startsOn: string; endsOn?: string }, today: string): boolean => a.startsOn <= today && (!a.endsOn || a.endsOn >= today);

export function isPrincipalOfSchool(db: MockDb, personId: string, schoolId: string, today: string): boolean {
  return db.assignments.some((a) => a.personId === personId && a.roleKey === 'principal' && a.schoolId === schoolId && activeNow(a, today));
}

export function trusteeLevelOf(db: MockDb, personId: string, orgId: string, schoolId: string, today: string): string | undefined {
  const a = db.assignments.find((x) => x.personId === personId && x.kind === 'trust' && x.orgId === orgId && activeNow(x, today));
  if (!a) return undefined;
  const access = a.branchAccess ?? 'all';
  if (access !== 'all' && !access.includes(schoolId)) return undefined;
  return typeof a.level === 'string' ? a.level : undefined;
}

export function deciderCheck(db: MockDb, person: PersonRecord, req: ApprovalRequestRecord, today: string): DecisionCheck {
  return checkDecider(
    {
      personId: person.id,
      isPrincipalOfSchool: isPrincipalOfSchool(db, person.id, req.schoolId, today),
      isViceOfSchool: db.assignments.some((a) => a.personId === person.id && a.roleKey === 'vice_principal' && a.schoolId === req.schoolId && activeNow(a, today)),
      ...(trusteeLevelOf(db, person.id, req.orgId, req.schoolId, today) ? { trusteeLevel: trusteeLevelOf(db, person.id, req.orgId, req.schoolId, today) as string } : {}),
    },
    { makerId: req.makerId, approverRole: req.approverRole, ...(req.approverIds && req.approverIds.length > 0 ? { approverIds: req.approverIds } : {}) },
    db.delegations.filter((d) => d.orgId === req.orgId),
    today,
  );
}

/** Mobile numbers of the people who can decide a request now (to tell them about it). */
export function approversOf(db: MockDb, req: ApprovalRequestRecord, today: string): PersonRecord[] {
  return db.people.filter((p) => p.id !== req.makerId && deciderCheck(db, p, req, today).ok);
}

/* ---------- raising ---------- */

export interface RaiseInput {
  orgId: string;
  action: string;
  schoolId: string;
  recordKind: string;
  recordId: string;
  /** Paise. */
  amount: number;
  title: string;
  detail: string;
  attachments?: { name: string; size: number }[];
  maker: PersonRecord;
  payload?: Record<string, unknown>;
  /** The role is normally read from the matrix; fixed routes (a structure's two steps) name it. */
  role?: ApproverRole;
  /** A request that is being approved right now and may be followed by this one (a structure's second step). */
  except?: string;
  /** Flow 13: the chain, already resolved to people by the module (leave). The matrix row only gives the step kinds. */
  steps?: ChainStep[];
}

/** The role a step stands for: a reporting head is a person step, whose role is only the fallback label. */
const roleOfStep = (step: ChainStep): ApproverRole => (step.kind === 'trustee' ? 'trustee' : 'principal');

/** Points the request at the step it is on (people or role). */
function aim(req: ApprovalRequestRecord): void {
  const step = req.steps?.[req.stepIndex ?? 0];
  if (!step) return;
  req.approverRole = roleOfStep(step);
  if (step.kind === 'reporting_head' && step.personIds.length > 0) req.approverIds = [...step.personIds];
  else delete req.approverIds;
}

export const openRequestOf = (db: MockDb, recordKind: string, recordId: string): ApprovalRequestRecord | undefined =>
  db.approvalRequests.find((r) => r.recordKind === recordKind && r.recordId === recordId && (r.status === 'Pending' || r.status === 'Info requested'));

export function raiseRequest(db: MockDb, input: RaiseInput, now: number, today: string): ApprovalRequestRecord {
  const open = db.approvalRequests.find((r) => r.recordKind === input.recordKind && r.recordId === input.recordId && r.id !== input.except && (r.status === 'Pending' || r.status === 'Info requested'));
  if (open) throw new HttpError(409, 'REQUEST_OPEN', `This record is already waiting for approval (${requestNo(open.seq)}).`);
  const row = rowOf(db, input.orgId, input.action);
  let role = input.role ?? (row ? routeBand(row.bands, input.amount) : 'principal');
  // a Principal never approves a request they raised: the step goes to a Trustee (brief section 4)
  if (role === 'principal' && !input.steps && isPrincipalOfSchool(db, input.maker.id, input.schoolId, today)) role = 'trustee';
  const chain = input.steps?.map((st) => ({ ...st, personIds: [...st.personIds] }));
  let first = 0;
  while (chain && first < chain.length - 1 && chain[first]?.state === 'Skipped') first++;
  const seq = db.approvalRequests.filter((r) => r.orgId === input.orgId).reduce((n, r) => Math.max(n, r.seq), 0) + 1;
  const req: ApprovalRequestRecord = {
    id: id('req'),
    orgId: input.orgId,
    seq,
    action: input.action,
    schoolId: input.schoolId,
    recordKind: input.recordKind,
    recordId: input.recordId,
    amount: input.amount,
    title: input.title,
    detail: input.detail,
    attachments: input.attachments ?? [],
    makerId: input.maker.id,
    makerName: input.maker.name,
    approverRole: role,
    status: 'Pending',
    ...(chain ? { steps: chain, stepIndex: first } : {}),
    ...(input.payload ? { payload: input.payload } : {}),
    history: [{ id: id('rh'), kind: 'Raised', actorId: input.maker.id, actorName: input.maker.name, at: now }],
    waitingSince: now,
    createdAt: now,
    updatedAt: now,
  };
  aim(req);
  db.approvalRequests.push(req);
  logEvent('approval_raised', `${requestNo(seq)} ${input.title}`, input.maker.id);
  const to = approversOf(db, req, today).find((p) => p.mobile);
  if (to) sendMessage('sms', to.mobile, `${requestNo(seq)}: ${input.title} is waiting for your approval in Campusly.`);
  return req;
}

/* ---------- OTP for an approval ---------- */

/** Whether this approval needs a code: above the OTP limit of the action; the first step of a structure (review) never does. */
export function otpRequired(db: MockDb, req: ApprovalRequestRecord): boolean {
  if (req.payload?.step === 'review') return false;
  if (unitOf(req.action) === 'days') return false;
  const row = rowOf(db, req.orgId, req.action);
  return row ? needsOtp(row.otpAbove, req.amount) : false;
}

const lockKey = (req: ApprovalRequestRecord, personId: string): string => `apvlock:${req.id}:${personId}`;

function assertNotLocked(req: ApprovalRequestRecord, personId: string, now: number): void {
  const r = rate(lockKey(req, personId));
  if (r.blockedUntil && r.blockedUntil > now) {
    throw new HttpError(423, 'OTP_BLOCKED', 'Too many tries. Try again in 15 minutes.', { details: { retryAfterSec: Math.ceil((r.blockedUntil - now) / 1000) } });
  }
}

export function startApprovalOtp(db: MockDb, req: ApprovalRequestRecord, person: PersonRecord, now: number): ChallengeRecord {
  assertNotLocked(req, person.id, now);
  const existing = db.challenges.find((c) => c.kind === 'approval' && c.requestId === req.id && c.personId === person.id);
  if (existing) {
    const wait = existing.lastSentAt + APPROVAL_OTP.resendMs - now;
    if (wait > 0) throw new HttpError(429, 'RESEND_TOO_SOON', 'Wait a moment before asking for another code.', { details: { retryAfterSec: Math.ceil(wait / 1000) } });
  }
  hitHourlyLimit(`otp:${person.mobile}`, MAX_OTP_PER_HOUR, now, 'Too many requests. Try again later.');
  const ch: ChallengeRecord = existing ?? {
    id: id('chl'),
    kind: 'approval',
    requestId: req.id,
    personId: person.id,
    mobile: person.mobile,
    otp: '',
    createdAt: now,
    expiresAt: now,
    lastSentAt: now,
    wrongTries: 0,
  };
  ch.otp = numericCode(APPROVAL_OTP.length);
  ch.expiresAt = now + APPROVAL_OTP.ttlMs;
  ch.lastSentAt = now;
  ch.wrongTries = 0;
  if (!existing) db.challenges.push(ch);
  sendMessage('sms', person.mobile, `${ch.otp} is your Campusly approval code for ${requestNo(req.seq)}. Valid for 5 minutes. Do not share it.`);
  logEvent('approval_otp_sent', `${requestNo(req.seq)} ${maskMobile(person.mobile)}`, person.id);
  return ch;
}

function checkApprovalOtp(db: MockDb, req: ApprovalRequestRecord, person: PersonRecord, challengeId: string | undefined, otp: string | undefined, now: number): void {
  assertNotLocked(req, person.id, now);
  const ch = db.challenges.find((c) => c.id === challengeId && c.kind === 'approval' && c.requestId === req.id && c.personId === person.id);
  if (!ch || !otp) throw badRequest('OTP_REQUIRED', 'Enter the code sent to your mobile.', { otp: 'Enter the code sent to your mobile.' });
  if (ch.expiresAt < now) throw new HttpError(400, 'OTP_EXPIRED', 'This code has expired. Send a new one.');
  if (ch.otp !== otp) {
    ch.wrongTries += 1;
    logEvent('approval_otp_failed', requestNo(req.seq), person.id, 'failed');
    if (ch.wrongTries >= APPROVAL_OTP.maxTries) {
      rate(lockKey(req, person.id)).blockedUntil = now + APPROVAL_OTP.lockMs;
      throw new HttpError(423, 'OTP_BLOCKED', 'Too many tries. Try again in 15 minutes.', { details: { retryAfterSec: APPROVAL_OTP.lockMs / 1000 } });
    }
    throw new HttpError(400, 'OTP_INVALID', 'Incorrect OTP', { details: { triesLeft: APPROVAL_OTP.maxTries - ch.wrongTries } });
  }
  db.challenges.splice(db.challenges.indexOf(ch), 1);
}

/* ---------- deciding ---------- */

/** Index of the last step of a chain request (the one that finishes it). */
const lastStep = (req: ApprovalRequestRecord): number => (req.steps ? req.steps.length - 1 : 0);

const NOTE_REQUIRED = 'Please write a note';
export const noteError = (note: string | undefined, action?: string): string | undefined => {
  const n = (note ?? '').trim();
  const { min, max } = noteLimitsOf(action);
  if (!n) return NOTE_REQUIRED;
  if (n.length < min) return `Write at least ${min} characters.`;
  if (hasNoteMax(action) && n.length > max) return `Write at most ${max} characters.`;
  return undefined;
};

function requireNote(note: string | undefined, action?: string): string {
  const err = noteError(note, action);
  if (err) throw badRequest('VALIDATION_ERROR', err, { note: err });
  return (note ?? '').trim();
}

function refuseIfSettled(req: ApprovalRequestRecord, kind: HistoryKind): void {
  if (canAct(req.status, kind)) return;
  const text =
    req.status === 'Approved' ? 'Already approved' : req.status === 'Rejected' ? 'Already rejected' : req.status === 'Withdrawn' ? 'This request was withdrawn.' : req.status === 'Info requested' ? 'Waiting for the maker to reply.' : 'This request cannot be changed now.';
  throw new HttpError(409, 'ALREADY_DECIDED', text);
}

function push(req: ApprovalRequestRecord, kind: HistoryKind, who: PersonRecord, now: number, extra: { note?: string; onBehalfOf?: string; otpUsed?: boolean } = {}): void {
  req.history.push({ id: id('rh'), kind, actorId: who.id, actorName: who.name, at: now, ...extra });
  req.status = nextStatus(kind, req.status);
  req.updatedAt = now;
  req.waitingSince = now;
}

export interface DecideInput {
  note?: string | undefined;
  challengeId?: string | undefined;
  otp?: string | undefined;
}

/** Approve, reject or ask for information. Throws HttpError with the reason when the person may not, or the change cannot be applied. */
export function decide(db: MockDb, req: ApprovalRequestRecord, who: PersonRecord, kind: 'Approved' | 'Rejected' | 'Asked for information', input: DecideInput, now: number, today: string): void {
  const check = deciderCheck(db, who, req, today);
  if (!check.ok) throw new HttpError(403, who.id === req.makerId ? 'MAKER_CHECKER' : 'WRONG_APPROVER', check.reason ?? 'You cannot decide this request.');
  refuseIfSettled(req, kind);
  const onBehalfOf = check.asDelegate && check.onBehalfOf ? (db.people.find((p) => p.id === check.onBehalfOf)?.name ?? undefined) : undefined;
  const extra = onBehalfOf ? { onBehalfOf } : {};

  if (kind === 'Approved') {
    // Flow 13: a step of a chain is done, the request moves on to the next one
    if (req.steps && (req.stepIndex ?? 0) < lastStep(req)) {
      const note = (input.note ?? '').trim();
      const cur = req.steps[req.stepIndex ?? 0] as ChainStep;
      cur.state = 'Approved';
      cur.byName = who.name;
      cur.at = now;
      if (note) cur.note = note;
      let next = (req.stepIndex ?? 0) + 1;
      while (next < lastStep(req) && req.steps[next]?.state === 'Skipped') next++;
      req.stepIndex = next;
      push(req, 'Step approved', who, now, { ...extra, ...(note ? { note } : {}) });
      aim(req);
      logEvent('approval_step_approved', `${requestNo(req.seq)} ${req.title}`, who.id);
      const to = approversOf(db, req, today).find((p) => p.mobile);
      if (to) sendMessage('sms', to.mobile, `${requestNo(req.seq)}: ${req.title}. ${who.name} approved. Waiting for you.`);
      return;
    }
    if (otpRequired(db, req)) checkApprovalOtp(db, req, who, input.challengeId, input.otp, now);
    const note = (input.note ?? '').trim();
    const handler = handlers.get(req.action);
    if (req.appliedAt) throw new HttpError(409, 'ALREADY_DECIDED', 'Already approved');
    handler?.apply(db, req, now, who);
    req.appliedAt = now;
    if (req.steps) {
      const cur = req.steps[req.stepIndex ?? 0];
      if (cur) {
        cur.state = 'Approved';
        cur.byName = who.name;
        cur.at = now;
        if (note) cur.note = note;
      }
    }
    push(req, 'Approved', who, now, { ...extra, ...(note ? { note } : {}), otpUsed: otpRequired(db, req) });
    logEvent('approval_approved', `${requestNo(req.seq)} ${req.title}`, who.id);
    return;
  }
  const note = requireNote(input.note, req.action);
  if (kind === 'Rejected') {
    const cur = req.steps?.[req.stepIndex ?? 0];
    if (cur) {
      cur.state = 'Rejected';
      cur.byName = who.name;
      cur.at = now;
      cur.note = note;
    }
    push(req, 'Rejected', who, now, { ...extra, note });
    handlers.get(req.action)?.closed?.(db, req, 'Rejected', now, who);
    logEvent('approval_rejected', `${requestNo(req.seq)} ${req.title}`, who.id);
    notifyMaker(db, req, `${requestNo(req.seq)} was rejected: ${note}`);
    return;
  }
  push(req, 'Asked for information', who, now, { ...extra, note });
  logEvent('approval_info_asked', `${requestNo(req.seq)} ${req.title}`, who.id);
  notifyMaker(db, req, `${requestNo(req.seq)}: more information needed. ${note}`);
}

function notifyMaker(db: MockDb, req: ApprovalRequestRecord, text: string): void {
  const maker = db.people.find((p) => p.id === req.makerId);
  if (maker?.mobile) sendMessage('sms', maker.mobile, text);
}

function requireMaker(req: ApprovalRequestRecord, who: PersonRecord): void {
  if (who.id !== req.makerId) throw new HttpError(403, 'NOT_MAKER', 'Only the person who raised this request can do this.');
}

export function reply(_db: MockDb, req: ApprovalRequestRecord, who: PersonRecord, note: string | undefined, now: number, attachments: { name: string; size: number }[] = []): void {
  requireMaker(req, who);
  refuseIfSettled(req, 'Replied');
  push(req, 'Replied', who, now, { note: requireNote(note, req.action) });
  req.attachments.push(...attachments);
  logEvent('approval_replied', requestNo(req.seq), who.id);
}

export function withdraw(db: MockDb, req: ApprovalRequestRecord, who: PersonRecord, note: string | undefined, now: number): void {
  requireMaker(req, who);
  refuseIfSettled(req, 'Withdrawn');
  push(req, 'Withdrawn', who, now, { note: requireNote(note, req.action) });
  handlers.get(req.action)?.closed?.(db, req, 'Withdrawn', now, who);
  logEvent('approval_withdrawn', requestNo(req.seq), who.id);
}
