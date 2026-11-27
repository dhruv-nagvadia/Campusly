import type { AttachmentDto, AudienceType, CircularChannel, CircularInputDto, CircularKind, CircularSentDto, RemindResultDto, RunDueResultDto } from '@/api/dto/communication';
import { CLASS_LABELS, classIndex } from '@/domain/school';
import { requestNo, type ChainStep } from '@/domain/approvals';
import {
  checkAttachments,
  checkReason,
  checkText,
  circularNumber,
  classesText,
  estimateCredits,
  IST_MS,
  joinLabels,
  MSG,
  planSteps,
  reminderBlock,
  TEXTS,
} from '@/domain/communication';
import { approversOf, openRequestOf, raiseRequest, registerAction, withdraw } from './approvalService';
import { guardiansOfFamilies, attemptedIn, deliverToGuardians, openWallet, resolveAudience, rulesOf, creditsRecOf } from './communicationDelivery';
import type { AcademicYearRecord, CircularReadRecord, CircularRecord, MockDb, PersonRecord, SchoolRecord } from './db';
import { HttpError, badRequest, forbidden } from './http';
import { tellStaff } from './attendanceNotify';
import {
  approversFor,
  audienceReason,
  canMarkEmergency,
  canRemindRole,
  canSeeCircular,
  canWithdrawCircular,
  composeReason,
  needsApproval,
  senderRoleText,
  type CirAccess,
  type Approvers,
} from './circularAccess';
import { logEvent } from './services';
import { checkEntryForCircular, linkEntry } from './calendarCore';
import { releaseCalendarDue } from './calendarService';
import { FORM_MSG, formWhatsappText, isFormClosed } from '@/domain/communicationForms';
import { checkFormFields, closeDueForm, newForm, startForm, type FormFields } from './formCore';
import { kindReason } from './formAccess';
import { divisionLabelOf } from './studentRules';

/**
 * Flow 14a-1 server rules of circulars and staff notices (R4 to R8, R10 to R15, R18, R20, R22 to R26, R30, R32): sending, the audience
 * snapshot, delivery steps released by reads and by "Run due steps now", reminders, withdrawing, and the teacher circular approval.
 * The shared delivery engine is `communicationDelivery.ts`; the DTOs are built in `circularViews.ts`.
 */

const HOUR = 3_600_000;
const SAMPLE_PER_RUN = 5;

export interface CirX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: CirAccess;
  now: number;
  today: string;
}

export const dayOf = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);
export const currentYearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
export const circularOf = (db: MockDb, schoolId: string, id: string | undefined): CircularRecord | undefined => db.circulars.find((c) => c.id === id && c.schoolId === schoolId);
export const isStaffNotice = (c: CircularRecord): boolean => c.audience.type === 'staff';
/** Sent and Withdrawn circulars are the ones families and staff can still open. */
export const isOut = (c: CircularRecord): boolean => c.status === 'sent' || c.status === 'withdrawn';

/* ---------- reads (R18) ---------- */

export const readsOf = (db: MockDb, circularId: string): CircularReadRecord[] => db.circularReads.filter((r) => r.circularId === circularId);

export function readFamilySet(db: MockDb, circularId: string): Set<string> {
  const out = new Set<string>();
  for (const r of db.circularReads) if (r.circularId === circularId && r.familyId) out.add(r.familyId);
  return out;
}

/** Families (or staff, for a staff notice) who have read it. */
export function readCountOf(db: MockDb, c: CircularRecord): number {
  const staff = isStaffNotice(c);
  let n = 0;
  for (const r of db.circularReads) if (r.circularId === c.id && (staff ? r.staffId : r.familyId)) n += 1;
  return n;
}

/** Records the first read of a family (or staff member). Returns true when it was new. Opening the list never counts, opening the circular does. */
export function recordRead(db: MockDb, c: CircularRecord, r: { familyId?: string; staffId?: string; guardianId?: string; channel: CircularChannel; at: number }): boolean {
  const dup = db.circularReads.some((x) => x.circularId === c.id && (r.familyId ? x.familyId === r.familyId : !!r.staffId && x.staffId === r.staffId));
  if (dup) return false;
  db.circularReads.push({ circularId: c.id, ...(r.familyId ? { familyId: r.familyId } : {}), ...(r.staffId ? { staffId: r.staffId } : {}), ...(r.guardianId ? { guardianId: r.guardianId } : {}), channel: r.channel, at: r.at });
  return true;
}

/* ---------- audience text ---------- */

export function audienceLabelOf(db: MockDb, type: AudienceType, ids: readonly string[]): string {
  if (type === 'school') return 'All parents';
  if (type === 'staff') return 'All staff';
  if (type === 'class') {
    const labels = ids.map((i) => db.classes.find((c) => c.id === i)).filter((c): c is NonNullable<typeof c> => !!c).sort((a, b) => classIndex(a.key) - classIndex(b.key)).map((c) => CLASS_LABELS[c.key]);
    return classesText(labels);
  }
  return joinLabels(ids.map((i) => divisionLabelOf(db, i) ?? i));
}

/* ---------- going out (R5, R10 to R13) ---------- */

const officePeople = (db: MockDb, schoolId: string): PersonRecord[] => {
  const ids = db.assignments.filter((a) => a.schoolId === schoolId && (a.roleKey === 'administrative_officer' || a.roleKey === 'principal')).map((a) => a.personId);
  return db.people.filter((p) => ids.includes(p.id));
};

/**
 * The circular reaches its audience: the snapshot is taken (D3), the steps are planned from the rules, the app step is done at once and
 * everything due now is released. Used by a direct send and by an approval.
 */
export function goLive(db: MockDb, school: SchoolRecord, c: CircularRecord, now: number, sample: { left: number }): void {
  const rules = rulesOf(db, school.id);
  const aud = resolveAudience(db, school, c.yearId, c.audience);
  c.familyIds = aud.familyIds;
  c.staffIds = aud.staffIds;
  c.guardians = aud.guardians.length;
  c.estimated = estimateCredits(c.guardians, c.channels);
  c.status = 'sent';
  c.sentAt = now;
  startForm(db, school, c);
  const staff = isStaffNotice(c);
  c.steps = planSteps({ channels: c.channels, staff, urgent: c.urgent, emergency: c.emergency, sentAt: now, waitMinutes: rules.waitMinutes, quietFrom: rules.quietFrom, quietTo: rules.quietTo }).map((s) => ({
    key: s.key,
    dueAt: s.dueAt,
    doneAt: s.key === 'app' ? now : null,
    sent: s.key === 'app' ? (staff ? c.staffIds.length : c.familyIds.length) : 0,
    failed: 0,
    held: s.held,
  }));
  c.history.push({ at: now, text: staff ? `Sent to ${c.staffIds.length} staff` : `Sent to ${c.familyIds.length} families` });
  logEvent(c.emergency ? 'circular_sent_emergency' : 'circular_sent', `${c.number} ${c.audienceLabel}, ${staff ? c.staffIds.length : c.familyIds.length} ${staff ? 'staff' : 'families'}`, c.senderPersonId);
  releaseCircular(db, school, c, now, sample);
}

interface Released {
  steps: number;
  whatsapp: number;
  sms: number;
  email: number;
}

/** Releases the steps of one circular that are due. A step that ran out of credits stays open and is tried again at the next release. */
function releaseCircular(db: MockDb, school: SchoolRecord, c: CircularRecord, now: number, sample: { left: number }): Released {
  const out: Released = { steps: 0, whatsapp: 0, sms: 0, email: 0 };
  if (c.status !== 'sent') return out;
  const pending = (k: 'whatsapp' | 'sms' | 'email') => c.steps.find((s) => s.key === k && s.doneAt === null && s.dueAt <= now);
  const wa = pending('whatsapp');
  const sm = pending('sms');
  const em = pending('email');
  if (!wa && !sm && !em) return out;
  const wallet = openWallet(db, school.id);
  const base = { db, school, wallet, sample, ownerId: c.id, title: c.title, body: c.body, now, ...(c.form && c.kind !== 'circular' ? { formText: formWhatsappText(c.kind, c.title, c.form.closesOn) } : {}) };
  let shortTotal = 0;

  if (wa || sm) {
    const credits = creditsRecOf(db, school.id);
    const stuck = (wa ?? sm)?.waitingForCredits && credits.balance <= 0;
    if (!stuck) {
      const read = readFamilySet(db, c.id);
      const tried = attemptedIn(db, c.id, 'wait');
      const to = guardiansOfFamilies(db, c.familyIds.filter((f) => !read.has(f))).filter((g) => !tried.has(g.guardianId));
      const r = deliverToGuardians({ ...base, step: 'wait', mode: wa ? 'whatsapp' : 'sms', smsFallback: !!wa && !!sm, to });
      if (wa) {
        wa.sent += r.whatsapp;
        wa.failed += r.failed;
      }
      if (sm) {
        sm.sent += r.sms;
        if (!wa) sm.failed += r.failed;
      }
      out.whatsapp += r.whatsapp;
      out.sms += r.sms;
      shortTotal += r.short;
      for (const s of [wa, sm]) {
        if (!s) continue;
        if (r.short > 0) s.waitingForCredits = true;
        else {
          s.doneAt = now;
          s.held = false;
          delete s.waitingForCredits;
          out.steps += 1;
        }
      }
    }
  }
  if (em) {
    const tried = attemptedIn(db, c.id, 'first');
    const to = guardiansOfFamilies(db, c.familyIds).filter((g) => g.email && !tried.has(g.guardianId));
    const r = deliverToGuardians({ ...base, step: 'first', mode: 'email', smsFallback: false, to });
    em.sent += r.email;
    em.doneAt = now;
    em.held = false;
    out.email += r.email;
    out.steps += 1;
  }
  c.used += wallet.used;
  wallet.close(`Circular ${c.number}`, now);
  if (shortTotal > 0 && !c.creditsOverTold) {
    c.creditsOverTold = true;
    for (const p of officePeople(db, school.id)) tellStaff(p, TEXTS.creditsOver(shortTotal));
  }
  return out;
}

/**
 * Releases everything that is due in a school: WhatsApp and SMS steps, email held for quiet hours, and the daily reminder to an approver
 * whose request waits (R25, R30). Called by the reads of the circular screens and by "Run due steps now".
 */
export function releaseDue(db: MockDb, school: SchoolRecord, now: number): RunDueResultDto {
  const sample = { left: SAMPLE_PER_RUN };
  const total: Released = { steps: 0, whatsapp: 0, sms: 0, email: 0 };
  const today = dayOf(now);
  for (const c of db.circulars) {
    if (c.schoolId !== school.id) continue;
    closeDueForm(c, now);
    if (c.status === 'sent') {
      const r = releaseCircular(db, school, c, now, sample);
      total.steps += r.steps;
      total.whatsapp += r.whatsapp;
      total.sms += r.sms;
      total.email += r.email;
    } else if (c.status === 'awaiting' && c.requestId) {
      const req = db.approvalRequests.find((r) => r.id === c.requestId);
      if (req && openRequestOf(db, 'circular', c.id) && now - (c.approverRemindedAt ?? req.createdAt) >= 24 * HOUR) {
        c.approverRemindedAt = now;
        for (const p of approversOf(db, req, today)) tellStaff(p, TEXTS.approverReminder(c.audienceLabel, Math.floor((now - req.createdAt) / HOUR)));
      }
    }
  }
  total.steps += releaseCalendarDue(db, school, now);
  if (total.steps === 0 && total.whatsapp + total.sms + total.email === 0) return { message: 'Nothing is due.', steps: 0 };
  const parts = [total.whatsapp ? `${total.whatsapp} WhatsApp` : '', total.sms ? `${total.sms} SMS` : '', total.email ? `${total.email} email` : ''].filter(Boolean);
  logEvent('circular_due_released', `${total.steps} step(s), ${parts.join(', ')}`);
  return { message: `Released ${total.steps} ${total.steps === 1 ? 'step' : 'steps'}${parts.length ? `: ${parts.join(', ')}` : ''}.`, steps: total.steps };
}

/* ---------- writing and sending (R1 to R5, R22) ---------- */

export const sentDto = (db: MockDb, c: CircularRecord): CircularSentDto => {
  const req = c.requestId ? db.approvalRequests.find((r) => r.id === c.requestId) : undefined;
  const staff = isStaffNotice(c);
  return {
    id: c.id,
    number: c.number,
    status: c.status,
    message: c.status === 'awaiting' ? 'Sent for approval' : staff ? `Sent to ${c.staffIds.length} staff` : `Sent to ${c.familyIds.length} families`,
    requestNo: req ? requestNo(req.seq) : null,
  };
};

interface Checked {
  year: AcademicYearRecord;
  audience: { type: AudienceType; ids: string[] };
  channels: CircularChannel[];
  attachments: AttachmentDto[];
  title: string;
  body: string;
  emergency: boolean;
  urgent: boolean;
  kind: CircularKind;
  form: FormFields;
}

/** Every check of a send, in one place: nothing is saved when one fails (R3). Field errors are collected together. */
export function checkInput(x: CirX, input: CircularInputDto): Checked {
  const { db, school, acc } = x;
  const rules = rulesOf(db, school.id);
  const why = composeReason(acc);
  if (why) throw forbidden(acc.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', why);
  if (input.kind !== 'circular' && input.kind !== 'poll' && input.kind !== 'consent') throw badRequest('VALIDATION_ERROR', MSG.kind, { kind: MSG.kind });
  const noKind = kindReason(acc, input.kind);
  if (noKind) throw new HttpError(403, 'KIND_NOT_ALLOWED', noKind, { fields: { kind: noKind } });
  const year = currentYearOf(db, school.id);
  if (!year) throw new HttpError(409, 'YEAR_NOT_CURRENT', 'There is no current academic year. Circulars cannot be sent.');
  const type = input.audience?.type;
  const ids = [...new Set(input.audience?.ids ?? [])];
  if (type !== 'school' && type !== 'class' && type !== 'division' && type !== 'staff' && type !== 'route') throw badRequest('VALIDATION_ERROR', MSG.audience, { audience: MSG.audience });
  if (input.kind !== 'circular' && type === 'staff') throw new HttpError(403, 'AUDIENCE_NOT_ALLOWED', FORM_MSG.parentsOnly, { fields: { audience: FORM_MSG.parentsOnly } });
  const form = checkFormFields(input.kind, input, x.today, year);
  const fields: Record<string, string> = { ...checkText(input.title ?? '', input.body ?? ''), ...form.fields };
  if (type === 'class' || type === 'division') {
    const known = type === 'class' ? db.classes.filter((c) => c.schoolId === school.id && c.yearId === year.id).map((c) => c.id) : db.divisions.filter((d) => d.schoolId === school.id && d.yearId === year.id).map((d) => d.id);
    if (ids.length === 0 || ids.some((i) => !known.includes(i))) fields.audience = MSG.audience;
  }
  const staff = type === 'staff';
  const ticked = (input.channels ?? []).filter((c): c is CircularChannel => c === 'app' || c === 'whatsapp' || c === 'sms' || c === 'email');
  // a staff notice is App only (D9)
  const channels: CircularChannel[] = staff ? ['app'] : [...new Set(ticked)];
  if (channels.length === 0) fields.channels = MSG.channels;
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  const denied = audienceReason(db, acc, rules, type, ids);
  if (denied) throw new HttpError(403, 'AUDIENCE_NOT_ALLOWED', denied, { fields: { audience: denied } });
  const attachments = (input.attachments ?? []).map((a) => ({ name: String(a.name), size: Number(a.size), type: String(a.type ?? '') }));
  const bad = checkAttachments(attachments, rules.maxAttachments, rules.maxFileMb);
  if (bad) throw new HttpError(400, bad.code, bad.message, { fields: { attachments: bad.message } });
  const emergency = !!input.emergency;
  if (emergency && !canMarkEmergency(acc, rules)) throw new HttpError(403, 'EMERGENCY_NOT_ALLOWED', 'Your role cannot mark a circular Emergency.', { fields: { emergency: 'Your role cannot mark a circular Emergency.' } });
  return { year, audience: { type, ids }, channels, attachments, title: input.title.trim(), body: input.body.trim(), emergency, urgent: !!input.urgent, kind: input.kind, form };
}

/** Raises the approval request of a teacher circular and tells the approvers (R22). */
function askApproval(x: CirX, c: CircularRecord, approvers: Approvers): void {
  const { db, school } = x;
  const step: ChainStep = approvers.personIds.length > 0 ? { kind: 'reporting_head', personIds: approvers.personIds, state: 'Waiting' } : { kind: 'principal', personIds: [], state: 'Waiting' };
  const req = raiseRequest(
    db,
    {
      orgId: school.orgId,
      action: 'circular',
      schoolId: school.id,
      recordKind: 'circular',
      recordId: c.id,
      amount: 0,
      title: `Circular to ${c.audienceLabel} parents: ${c.title}`,
      detail: c.body,
      attachments: c.attachments.map((a) => ({ name: a.name, size: a.size })),
      maker: x.person,
      steps: [step],
    },
    x.now,
    x.today,
  );
  c.requestId = req.id;
  c.status = 'awaiting';
  c.history.push({ at: x.now, text: `Sent for approval, ${requestNo(req.seq)}` });
  for (const p of approversOf(db, req, x.today)) tellStaff(p, TEXTS.approver(c.audienceLabel));
  logEvent('circular_approval_requested', `${c.number} ${requestNo(req.seq)}`, x.person.id);
}

/** Send or send for approval (POST), or edit and send again a Returned circular (PUT, `existing`). */
export function sendCircular(x: CirX, input: CircularInputDto, existing?: CircularRecord): CircularSentDto {
  const { db, school, acc } = x;
  if (!existing) {
    const dup = db.circulars.find((c) => c.schoolId === school.id && c.senderPersonId === x.person.id && c.clientRequestId === input.clientRequestId && input.clientRequestId);
    if (dup) return sentDto(db, dup);
  }
  const ck = checkInput(x, input);
  const rules = rulesOf(db, school.id);
  let corrects: CircularRecord | undefined;
  if (input.correctsId) {
    corrects = circularOf(db, school.id, input.correctsId);
    if (!corrects || (corrects.status !== 'sent' && corrects.status !== 'withdrawn') || !canSeeCircular(db, acc, corrects)) throw new HttpError(404, 'NOT_FOUND', 'The circular to correct was not found.');
  }
  const aud = resolveAudience(db, school, ck.year.id, ck.audience);
  if (aud.familyIds.length === 0 && aud.staffIds.length === 0) throw new HttpError(400, 'EMPTY_AUDIENCE', MSG.empty, { fields: { audience: MSG.empty } });
  // the calendar entry named by the composer (14a-3, CR11): same school and year, active, no other circular
  const entry = input.calendarEntryId && !(existing && existing.calendarEntryId === input.calendarEntryId) ? checkEntryForCircular(db, school.id, ck.year.id, input.calendarEntryId, existing?.id) : undefined;
  const now = x.now;
  let c: CircularRecord;
  if (existing) {
    c = existing;
    c.title = ck.title;
    c.body = ck.body;
    c.audience = ck.audience;
    c.audienceLabel = audienceLabelOf(db, ck.audience.type, ck.audience.ids);
    c.channels = ck.channels;
    c.emergency = ck.emergency;
    c.urgent = ck.urgent;
    c.attachments = ck.attachments;
    c.kind = ck.kind;
    const form = newForm(ck.kind, ck.form);
    if (form) c.form = form;
    else delete c.form;
    delete c.returnedReason;
    c.history.push({ at: now, text: 'Edited and sent again' });
  } else {
    const newFormPart = newForm(ck.kind, ck.form);
    const seq = db.circulars.filter((v) => v.schoolId === school.id && v.yearId === ck.year.id).reduce((m, v) => Math.max(m, v.seq), 0) + 1;
    c = {
      id: `cir_${school.code.toLowerCase()}_${ck.year.start.slice(2, 4)}_${String(seq).padStart(4, '0')}`,
      schoolId: school.id,
      yearId: ck.year.id,
      seq,
      number: circularNumber(ck.year.start, seq),
      kind: ck.kind,
      title: ck.title,
      body: ck.body,
      audience: ck.audience,
      audienceLabel: audienceLabelOf(db, ck.audience.type, ck.audience.ids),
      familyIds: [],
      staffIds: [],
      guardians: 0,
      channels: ck.channels,
      emergency: ck.emergency,
      urgent: ck.urgent,
      attachments: ck.attachments,
      senderPersonId: x.person.id,
      senderName: x.person.name,
      senderRole: senderRoleText(db, acc, ck.audience.type, ck.audience.ids),
      status: 'awaiting',
      createdAt: now,
      sentAt: null,
      estimated: 0,
      used: 0,
      steps: [],
      history: [],
      clientRequestId: input.clientRequestId ?? '',
      ...(newFormPart ? { form: newFormPart } : {}),
    };
    if (corrects) c.correctsId = corrects.id;
    db.circulars.push(c);
  }
  if (entry) {
    linkEntry(db, entry, c);
    entry.history.push({ at: now, by: x.person.name, text: `Linked to ${c.number}.`, kind: 'linked' });
  }
  // the count the approver sees; the snapshot is taken again when the circular goes out
  c.familyIds = aud.familyIds;
  c.staffIds = aud.staffIds;
  c.guardians = aud.guardians.length;
  c.estimated = estimateCredits(c.guardians, c.channels);
  if (needsApproval(acc, rules)) {
    askApproval(x, c, approversFor(db, school, rules.approver, ck.audience.ids, x.person.id, x.today));
  } else {
    goLive(db, school, c, now, { left: SAMPLE_PER_RUN });
  }
  return sentDto(db, c);
}

/* ---------- cancel, withdraw (R8, R23) ---------- */

export function cancelCircular(x: CirX, c: CircularRecord): void {
  if (c.status !== 'awaiting' || c.senderPersonId !== x.person.id) throw new HttpError(409, 'NOT_CANCELLABLE', 'Only the writer can draw back a circular that is waiting for approval.');
  const req = c.requestId ? x.db.approvalRequests.find((r) => r.id === c.requestId) : undefined;
  if (!req || !openRequestOf(x.db, 'circular', c.id)) throw new HttpError(409, 'NOT_CANCELLABLE', 'This circular is not waiting for approval any more.');
  // the engine closes the request and calls the hook below, which sets the circular to Cancelled
  withdraw(x.db, req, x.person, 'Drawn back by the writer.', x.now);
}

export function withdrawCircular(x: CirX, c: CircularRecord, reason: string): void {
  if (c.status === 'withdrawn') throw new HttpError(409, 'ALREADY_WITHDRAWN', 'This circular is already withdrawn.');
  if (!canWithdrawCircular(x.acc, c)) throw forbidden('NOT_ALLOWED', c.status === 'sent' ? 'Only the sender, the Principal, the Vice Principal and the Administrative Officer can withdraw a circular.' : 'Only a sent circular can be withdrawn.');
  const err = checkReason(reason);
  if (err) throw badRequest('VALIDATION_ERROR', err, { reason: err });
  c.status = 'withdrawn';
  c.withdrawnReason = reason.trim();
  c.withdrawnBy = x.person.name;
  c.withdrawnAt = x.now;
  c.history.push({ at: x.now, text: `Withdrawn by ${x.person.name}: ${reason.trim()}` });
  logEvent('circular_withdrawn', `${c.number}: ${reason.trim()}`, x.person.id);
}

/* ---------- reminders (R20) ---------- */

export function remindState(db: MockDb, c: CircularRecord, rules: ReturnType<typeof rulesOf>, now: number): { reason: string | null; code: string | null; nextAt: number | null; unread: number } {
  const unread = c.familyIds.length - readFamilySet(db, c.id).size;
  const mine = (n: number) => Math.max(n, 0);
  if (c.status === 'withdrawn') return { reason: 'This circular was withdrawn.', code: 'NOT_REMINDABLE', nextAt: null, unread: mine(unread) };
  if (c.form && isFormClosed(c.form, now)) return { reason: c.kind === 'poll' ? 'This poll is closed.' : 'This form is closed.', code: 'NOT_REMINDABLE', nextAt: null, unread: mine(unread) };
  if (c.status !== 'sent') return { reason: 'Only a sent circular can be reminded.', code: 'NOT_REMINDABLE', nextAt: null, unread: mine(unread) };
  if (isStaffNotice(c)) return { reason: 'A staff notice has no reminders.', code: 'NOT_REMINDABLE', nextAt: null, unread: 0 };
  const done = c.steps.filter((s) => s.key === 'reminder');
  const block = reminderBlock({ sent: done.length, max: rules.maxReminders, lastAt: done.length ? (done[done.length - 1]?.doneAt ?? null) : null, gapHours: rules.reminderGapHours, now });
  if (block) return { reason: block.message, code: block.code, nextAt: block.nextAt ?? null, unread: mine(unread) };
  if (unread <= 0) return { reason: 'Everyone has read this.', code: 'NOBODY_TO_REMIND', nextAt: null, unread: 0 };
  return { reason: null, code: null, nextAt: null, unread };
}

export function remindCircular(x: CirX, c: CircularRecord): RemindResultDto {
  const { db, school, now } = x;
  if (!canRemindRole(x.acc, c, db)) throw forbidden('NOT_ALLOWED', 'Ask the office to send a reminder.');
  const rules = rulesOf(db, school.id);
  const st = remindState(db, c, rules, now);
  if (st.code) throw new HttpError(409, st.code, st.reason ?? 'A reminder cannot be sent now.', st.nextAt ? { details: { nextAt: st.nextAt } } : undefined);
  const read = readFamilySet(db, c.id);
  const to = guardiansOfFamilies(db, c.familyIds.filter((f) => !read.has(f)));
  const wallet = openWallet(db, school.id);
  const r = deliverToGuardians({ db, school, wallet, sample: { left: SAMPLE_PER_RUN }, ownerId: c.id, title: c.title, body: c.body, step: 'reminder', mode: 'reminder', smsFallback: true, to, now });
  const sent = r.whatsapp + r.sms;
  if (sent === 0 && r.short > 0) throw new HttpError(409, 'CREDITS_LOW', 'No message credits are left. Reminders cannot be sent.');
  c.used += wallet.used;
  wallet.close(`Reminder, ${c.number}`, now);
  const n = c.steps.filter((s) => s.key === 'reminder').length + 1;
  c.steps.push({ key: 'reminder', dueAt: now, doneAt: now, sent, failed: r.failed, held: false });
  const how = r.sms === 0 ? 'on WhatsApp' : r.whatsapp === 0 ? 'by SMS' : 'on WhatsApp and SMS';
  const message = `Reminder sent to ${sent} ${how}`;
  c.history.push({ at: now, text: `Reminder ${n} sent to ${sent} ${how}` });
  logEvent('circular_reminded', `${c.number} reminder ${n}: ${sent} sent, ${r.failed} failed, ${r.short} not sent`, x.person.id);
  return { message, guardians: sent, whatsapp: r.whatsapp, sms: r.sms, creditsShort: r.short > 0 };
}

/* ---------- the teacher circular in the approvals engine (R22, R23) ---------- */

const writerOf = (db: MockDb, c: CircularRecord): PersonRecord | undefined => db.people.find((p) => p.id === c.senderPersonId);

registerAction('circular', {
  apply(db, req, now, actor) {
    const c = db.circulars.find((v) => v.id === req.recordId);
    if (!c || c.status !== 'awaiting') throw new HttpError(409, 'NOT_WAITING', 'This circular is not waiting for a decision any more.');
    const school = db.schools.find((s) => s.id === c.schoolId);
    const year = db.academicYears.find((y) => y.id === c.yearId);
    if (!school || school.status === 'archived' || school.status === 'suspended') throw new HttpError(409, 'SCHOOL_LOCKED', 'This school cannot send circulars now.');
    if (!year || year.status !== 'current') throw new HttpError(409, 'YEAR_NOT_CURRENT', 'This academic year is closed. The circular cannot be sent.');
    if (resolveAudience(db, school, c.yearId, c.audience).familyIds.length === 0) throw new HttpError(409, 'EMPTY_AUDIENCE', 'Nobody is in this audience any more. Return the circular.');
    c.history.push({ at: now, text: `Approved by ${actor.name}` });
    goLive(db, school, c, now, { left: SAMPLE_PER_RUN });
    tellStaff(writerOf(db, c), TEXTS.approved);
  },
  closed(db, req, kind, now) {
    const c = db.circulars.find((v) => v.id === req.recordId);
    if (!c) return;
    if (kind === 'Rejected') {
      const note = [...req.history].reverse().find((h) => h.kind === 'Rejected')?.note ?? '';
      c.status = 'returned';
      c.returnedReason = note;
      c.history.push({ at: now, text: `Returned: ${note}` });
      tellStaff(writerOf(db, c), TEXTS.returned(note));
      logEvent('circular_returned', `${c.number}: ${note}`);
    } else {
      c.status = 'cancelled';
      c.history.push({ at: now, text: 'Drawn back by the writer' });
      logEvent('circular_cancelled', c.number, c.senderPersonId);
    }
  },
});

