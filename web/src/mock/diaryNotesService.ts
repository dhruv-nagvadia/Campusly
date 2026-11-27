import type {
  NoteCreateResultDto,
  NoteDecideManyResultDto,
  NoteDecisionInputDto,
  NoteDecisionResultDto,
  NoteEditInputDto,
  NoteEditResultDto,
  NoteInputDto,
  NotePhoneInputDto,
  NotePhoneResultDto,
  NoteReplyDto,
  NoteReplyInputDto,
  NoteReplyResultDto,
  NoteSendResultDto,
  NoteTemplateDto,
  NoteTemplateEditDto,
  NoteTemplateInputDto,
  NoteWithdrawResultDto,
  NotesBlockInputDto,
  NotesBlockResultDto,
  ParentAcknowledgeResultDto,
  ParentReplyResultDto,
} from '@/api/dto/diaryNotes';
import { id } from '@/lib/ids';
import { quietEndAfter, whatsappOutcome } from '@/domain/communication';
import {
  checkBlock,
  checkMessage,
  checkNoteText,
  checkPhoneRemark,
  checkReason,
  checkReply,
  checkTemplateText,
  fillName,
  isCategory,
  isEditable,
  isLanguage,
  NOTE_MSG,
  NOTE_TEXTS,
  needsApproval,
  REPLIES_PER_DAY,
  scriptOf,
  sentMessage,
  shortDayOf,
} from '@/domain/diaryNotes';
import { guardiansOf, isGuardianOf, tellStaff } from './attendanceNotify';
import { labelOf } from './attendanceService';
import { currentYearOf, dayOf } from './circularService';
import { rulesOf as communicationRulesOf } from './communicationDelivery';
import { seedState, type DivisionRecord, type GuardianRecord, type MockDb, type NoteRecord, type NoteReplyRecord, type NoteTemplateRecord, type PersonRecord, type SchoolRecord, type StudentRecord } from './db';
import { isTeacher, type DiaryAccess } from './diaryAccess';
import { CLASS_TEACHERS_ONLY, NOT_A_WRITER, NOT_YOUR_DIVISION, TRUSTEE_NO_NOTES, canEditTemplates, canWithdrawNote, canWriteIn, canPhone, writerRole } from './diaryNotesAccess';
import {
  approverPlan,
  askApproval,
  Calendar,
  closeDelivery,
  currentDivisionOf,
  divisionById,
  guardianById,
  hasOwnAck,
  inQuiet,
  istDay,
  liveRecipients,
  noteLock,
  noteOf,
  openDelivery,
  openRequestOfNote,
  personById,
  phoneAck,
  requestNoOf,
  seenOf,
  sendNote,
  studentNameOf,
  studentOfNote,
  SAMPLE_PER_RUN,
} from './diaryNotesCore';
import { diaryRulesOf, guardianOfParent, Memo, nameOfStudent, type DiaryX } from './diaryHomeworkService';
import { HttpError, forbidden, notFound } from './http';
import { decide, registerAction, withdraw } from './approvalService';
import { logEvent, sendMessage } from './services';

/**
 * Flow 14b-II server rules of notes to parents (NT1 to NT8, PV1 to PV10): writing, editing, sending again, the decision (the approvals
 * engine decides; the note follows), withdrawing, the thread, "Informed by phone", templates, "Do not send notes", the parent's
 * acknowledgement and reply, and the one reminder. Lookups, delivery and approvers are in `diaryNotesCore.ts`, access in `diaryNotesAccess.ts`,
 * DTOs in `diaryNotesViews.ts` and `diaryNotesReports.ts`. The text of a note never goes to WhatsApp or SMS (BR-30-04).
 */

const fail = (code: string, message: string, fields: Record<string, string>): HttpError => new HttpError(400, code, message, { fields });
const yearClosed = (): HttpError => new HttpError(409, 'YEAR_CLOSED', 'This year is closed.');
const firstMessage = (fields: Record<string, string>): string => Object.values(fields)[0] ?? 'Check the highlighted fields.';

function requireLive(db: MockDb, n: NoteRecord): void {
  if (noteLock(db, n)) throw yearClosed();
}

/* ---------- reply helpers (shared with the views) ---------- */

/** A parent's reply that was sent in the branch quiet hours stays hidden from staff until the hours end (PV6, Q26). */
export function replyHeld(db: MockDb, schoolId: string, r: NoteReplyRecord, now: number): boolean {
  if (!r.held) return false;
  const rules = communicationRulesOf(db, schoolId);
  const until = quietEndAfter(r.sentAt, rules.quietFrom, rules.quietTo);
  return until !== null && until > now;
}

export const replyDto = (r: NoteReplyRecord, held: boolean): NoteReplyDto => ({ id: r.id, side: r.side, name: r.name, text: r.text, sentAt: r.sentAt, heldForQuietHours: held });

/** The thread staff see: parent replies still held for the quiet hours are not shown yet. */
export const staffReplies = (db: MockDb, n: NoteRecord, now: number): NoteReplyRecord[] => n.replies.filter((r) => !(r.side === 'parent' && replyHeld(db, n.schoolId, r, now)));

/** The writer answers; when the writer has left the school, the class teacher of the division does (Q28). */
export function canTeacherReply(db: MockDb, acc: DiaryAccess, n: NoteRecord): boolean {
  if (acc.kind !== 'school') return false;
  if (n.writerPersonId === acc.personId) return true;
  const writer = n.writerStaffId ? db.staff.find((s) => s.id === n.writerStaffId) : undefined;
  const gone = !writer || writer.status === 'left';
  return gone && isTeacher(acc) && acc.ownDivisions.has(n.divisionId);
}

/** Why a note takes no reply, or null (NOTE_NOT_REPLYABLE). */
export function notRepliable(db: MockDb, n: NoteRecord): string | null {
  if (n.status === 'withdrawn') return 'This note was withdrawn by the school.';
  if (n.status !== 'sent') return 'Only a note that was sent takes replies.';
  return noteLock(db, n);
}

/* ---------- write (NT1 to NT4) ---------- */

function createdResult(db: MockDb, notes: readonly NoteRecord[]): NoteCreateResultDto {
  const sent = notes.filter((n) => n.status === 'sent').length;
  const awaiting = notes.filter((n) => n.status === 'awaiting').length;
  const first = notes[0];
  let message = sentMessage(sent);
  if (awaiting > 0 && first) {
    const d = divisionById(db, first.divisionId);
    const kind = awaiting > 0 && d ? approverKindOf(db, first) : 'leader';
    message = checkMessage(kind);
  }
  return {
    notes: notes.map((n) => ({ id: n.id, studentId: n.studentId, studentName: studentNameOf(db, n), status: n.status, requestNo: requestNoOf(db, n) })),
    sent,
    awaitingApproval: awaiting,
    message,
  };
}

/** Who checks a note that is waiting, in a word: read back from its open request so a repeat of the call gives the same text. */
function approverKindOf(db: MockDb, n: NoteRecord): 'leader' | 'vice_principal' | 'principal' | 'trustee' {
  const req = n.requestId ? db.approvalRequests.find((r) => r.id === n.requestId) : undefined;
  const step = req?.steps?.[req.stepIndex ?? 0];
  if (step?.kind === 'trustee') return 'trustee';
  if (step?.kind === 'principal') return 'principal';
  const ids = req?.approverIds ?? [];
  const vice = ids.length > 0 && ids.every((i) => db.leaders.some((l) => l.personId === i && l.role === 'vice_principal') && !db.leaders.some((l) => l.personId === i && (l.role === 'coordinator' || l.role === 'section_head')));
  return vice ? 'vice_principal' : 'leader';
}

interface TextChecked {
  text: string;
  language: NoteRecord['language'];
  voice: NoteRecord['voice'];
}

/** Text, voice and language of a note as typed (create and edit). */
function checkContent(input: { category?: unknown; text?: string; language?: unknown; voice?: { name?: string; durationSec?: number } }, maxVoiceSec: number, firstName: string | null): TextChecked {
  const fields: Record<string, string> = {};
  if (!isCategory(input.category)) fields.category = NOTE_MSG.category;
  const voice = input.voice ? { name: String(input.voice.name ?? 'Voice note'), durationSec: Number(input.voice.durationSec) } : undefined;
  Object.assign(fields, checkNoteText(input.text, voice, maxVoiceSec));
  if (input.language !== undefined && !isLanguage(input.language)) fields.language = NOTE_MSG.language;
  if (Object.keys(fields).length > 0) throw fail('VALIDATION_ERROR', firstMessage(fields), fields);
  const raw = (input.text ?? '').trim();
  const text = firstName === null ? raw : fillName(raw, firstName);
  return { text, language: isLanguage(input.language) ? input.language : scriptOf(text), voice: voice ?? null };
}

export function writeNotes(x: DiaryX, input: NoteInputDto): NoteCreateResultDto {
  const { db, school, acc, person } = x;
  if (!isTeacher(acc)) throw forbidden('NOT_ALLOWED', acc.kind === 'trust' ? TRUSTEE_NO_NOTES : NOT_A_WRITER);
  const year = currentYearOf(db, school.id);
  if (!year) throw yearClosed();
  const request = (input.clientRequestId ?? '').trim();
  if (request) {
    const dup = db.notes.filter((n) => n.schoolId === school.id && n.writerPersonId === person.id && n.clientRequestId === request);
    if (dup.length > 0) return createdResult(db, dup);
  }
  const rules = diaryRulesOf(db, school.id);
  const division = db.divisions.find((d) => d.id === input.divisionId && d.schoolId === school.id && d.yearId === year.id);
  if (!division) throw fail('VALIDATION_ERROR', NOTE_MSG.division, { divisionId: NOTE_MSG.division });
  if (!canWriteIn(acc, rules, division.id)) {
    const role = writerRole(acc, division.id);
    throw forbidden('NOT_ALLOWED', role === 'subject_teacher' ? CLASS_TEACHERS_ONLY : NOT_YOUR_DIVISION);
  }
  const ids = [...new Set(input.studentIds ?? [])];
  const fields: Record<string, string> = {};
  if (ids.length === 0) fields.studentIds = NOTE_MSG.students;
  if (!isCategory(input.category)) fields.category = NOTE_MSG.category;
  const voice = input.voice ? { name: String(input.voice.name ?? 'Voice note'), durationSec: Number(input.voice.durationSec) } : undefined;
  Object.assign(fields, checkNoteText(input.text, voice, rules.maxVoiceSec));
  if (input.language !== undefined && !isLanguage(input.language)) fields.language = NOTE_MSG.language;
  if (Object.keys(fields).length > 0) throw fail('VALIDATION_ERROR', firstMessage(fields), fields);
  if (ids.length > rules.maxStudentsPerNote) {
    const msg = `Select up to ${rules.maxStudentsPerNote} students for one note.`;
    throw fail('TOO_MANY_STUDENTS', msg, { studentIds: msg });
  }
  const roll = new Memo(db).roll(division, x.today);
  const students: StudentRecord[] = [];
  for (const sid of ids) {
    const row = roll.find((r) => r.student.id === sid);
    if (!row) {
      const known = db.students.find((s) => s.id === sid && s.schoolId === school.id);
      const msg = known ? `${nameOfStudent(known)} is not in ${labelOf(db, division)}.` : `A selected student is not in ${labelOf(db, division)}.`;
      throw fail('STUDENT_NOT_IN_DIVISION', msg, { studentIds: msg });
    }
    if (isGuardianOf(db, person, row.student)) {
      const msg = `${nameOfStudent(row.student)} is your own child. Another teacher writes this note.`;
      throw new HttpError(403, 'OWN_CHILD', msg, { fields: { studentIds: msg } });
    }
    students.push(row.student);
  }

  const category = input.category;
  const needs = needsApproval(category, rules.approvalCategories);
  const plan = needs ? approverPlan(db, school, division, person.id, x.today) : null;
  const first = db.notes.filter((n) => n.schoolId === school.id && n.yearId === year.id).length + 1;
  const code = school.code.toLowerCase();
  const yy = year.start.slice(2, 4);
  const batchId = `ntb_${code}_${yy}_${String(first).padStart(5, '0')}`;
  const delivery = openDelivery(db, school, x.now);
  const created: NoteRecord[] = [];
  students.forEach((st, i) => {
    const text = fillName((input.text ?? '').trim(), st.firstName);
    const n: NoteRecord = {
      id: `nt_${code}_${yy}_${String(first + i).padStart(5, '0')}`,
      schoolId: school.id,
      yearId: year.id,
      seq: first + i,
      studentId: st.id,
      divisionId: division.id,
      writerPersonId: person.id,
      writerStaffId: acc.staffId,
      writerName: person.name,
      createdAt: x.now + i,
      category,
      text,
      language: isLanguage(input.language) ? input.language : scriptOf(text),
      voice: voice ?? null,
      needsApproval: needs,
      status: 'awaiting',
      sentAt: null,
      batchId,
      clientRequestId: request,
      recipients: [],
      acks: [],
      replies: [],
      history: [{ at: x.now + i, by: person.name, kind: 'created' }],
    };
    db.notes.push(n);
    created.push(n);
    if (plan) askApproval(db, school, n, plan, person, x.now + i, x.today);
    else sendNote(delivery, n, x.today);
  });
  closeDelivery(delivery, `Notes ${batchId}`);
  logEvent('note_created', `${created.map((n) => n.id).join(', ')} by ${person.name}${plan ? ', sent for approval' : ''}`, person.id);
  return createdResult(db, created);
}

/* ---------- edit and send again (NT6) ---------- */

/** Sends the note at once, or raises its request when the category needs a check now (the rules are read again). */
function submit(x: DiaryX, n: NoteRecord): { status: NoteRecord['status']; requestNo: string | null; message: string } {
  const { db, school } = x;
  const division = divisionById(db, n.divisionId) as DivisionRecord;
  const needs = needsApproval(n.category, diaryRulesOf(db, school.id).approvalCategories);
  n.needsApproval = needs;
  if (needs) {
    const plan = approverPlan(db, school, division, n.writerPersonId, x.today);
    askApproval(db, school, n, plan, x.person, x.now, x.today);
    return { status: n.status, requestNo: requestNoOf(db, n), message: checkMessage(plan.kind) };
  }
  const delivery = openDelivery(db, school, x.now);
  sendNote(delivery, n, x.today);
  closeDelivery(delivery, `Note ${n.id}`);
  return { status: n.status, requestNo: null, message: 'Sent to the parent' };
}

const NOT_EDITABLE_TEXT = (n: NoteRecord): string => (n.status === 'sent' ? 'A note that was sent cannot be edited.' : n.status === 'withdrawn' ? 'A withdrawn note cannot be edited.' : 'This note cannot be edited.');

export function editNote(x: DiaryX, n: NoteRecord, input: NoteEditInputDto): NoteEditResultDto {
  const { db, person } = x;
  if (n.writerPersonId !== person.id) throw forbidden('NOT_ALLOWED', 'Only the teacher who wrote the note can edit it.');
  if (!isEditable(n.status)) throw new HttpError(409, 'NOTE_NOT_EDITABLE', NOT_EDITABLE_TEXT(n));
  requireLive(db, n);
  const st = studentOfNote(db, n);
  const rules = diaryRulesOf(db, n.schoolId);
  const c = checkContent(input, rules.maxVoiceSec, st?.firstName ?? null);
  n.history.push({ at: x.now, by: person.name, kind: 'edited', before: { category: n.category, text: n.text } });
  n.category = input.category;
  n.text = c.text;
  n.language = c.language;
  n.voice = c.voice;
  logEvent('note_edited', `${n.id} by ${person.name}`, person.id);
  if (n.status === 'returned') {
    n.needsApproval = needsApproval(n.category, rules.approvalCategories);
    return { id: n.id, status: n.status, requestNo: null, message: 'Changes saved. Use Send again to send it.' };
  }
  // Awaiting: the open request is withdrawn and a new one is raised in the same call (Q29, A1)
  const req = openRequestOfNote(db, n);
  delete n.requestId;
  if (req) withdraw(db, req, person, 'Edited by the writer. A new request was raised.', x.now);
  const out = submit(x, n);
  return { id: n.id, status: out.status, requestNo: out.requestNo, message: out.status === 'sent' ? 'Changes saved. The note was sent to the parent.' : `Changes saved. ${out.message}` };
}

export function sendNoteAgain(x: DiaryX, n: NoteRecord): NoteSendResultDto {
  if (n.writerPersonId !== x.person.id) throw forbidden('NOT_ALLOWED', 'Only the teacher who wrote the note can send it again.');
  if (n.status !== 'returned') throw new HttpError(409, 'NOTE_NOT_EDITABLE', n.status === 'awaiting' ? 'This note is already waiting for a check.' : n.status === 'sent' ? 'This note was already sent.' : 'This note cannot be sent again.');
  requireLive(x.db, n);
  const out = submit(x, n);
  logEvent('note_sent_again', `${n.id} by ${x.person.name}`, x.person.id);
  return { id: n.id, status: out.status, requestNo: out.requestNo, message: out.message };
}

/* ---------- decision (NT5): the engine decides, the note follows ---------- */

/** The engine's own refusals as the notes contract names them. */
function engineError(e: unknown): never {
  if (e instanceof HttpError) {
    if (e.body.code === 'MAKER_CHECKER') throw new HttpError(403, 'SELF_APPROVAL', e.message);
    if (e.body.code === 'WRONG_APPROVER') throw new HttpError(403, 'NOT_ALLOWED', e.message);
  }
  throw e;
}

export function decideNote(x: DiaryX, n: NoteRecord, input: Partial<NoteDecisionInputDto>): NoteDecisionResultDto {
  const { db, person } = x;
  if (input.decision !== 'approve' && input.decision !== 'return') throw fail('VALIDATION_ERROR', 'Choose Approve or Return.', { decision: 'Choose Approve or Return.' });
  if (n.writerPersonId === person.id) throw new HttpError(403, 'SELF_APPROVAL', 'You wrote this note. Someone else must approve it.');
  if (n.status !== 'awaiting') throw new HttpError(409, 'ALREADY_DECIDED', n.status === 'sent' ? 'Already approved' : n.status === 'returned' ? 'Already returned' : 'This note is not waiting for a decision.');
  requireLive(db, n);
  const req = openRequestOfNote(db, n);
  if (!req || req.id !== n.requestId) throw new HttpError(409, 'REQUEST_CHANGED', 'This note was changed. Open it again.');
  if (input.decision === 'return') {
    const reason = (input.reason ?? '').trim();
    const err = reason ? checkReason(reason) : 'Write a reason.';
    if (err) throw fail('REASON_REQUIRED', err, { reason: err });
  }
  try {
    if (input.decision === 'approve') decide(db, req, person, 'Approved', {}, x.now, x.today);
    else decide(db, req, person, 'Rejected', { note: (input.reason ?? '').trim() }, x.now, x.today);
  } catch (e) {
    engineError(e);
  }
  logEvent(input.decision === 'approve' ? 'note_approved' : 'note_returned', `${n.id} by ${person.name}`, person.id);
  return {
    id: n.id,
    status: n.status,
    requestNo: requestNoOf(db, n),
    message: input.decision === 'approve' ? 'Approved. Note sent to the parent.' : 'Returned. The teacher is told your reason.',
  };
}

export function decideMany(x: DiaryX, noteIds: readonly string[], visible: (n: NoteRecord) => boolean): NoteDecideManyResultDto {
  const ids = [...new Set(noteIds)];
  if (ids.length === 0) throw fail('VALIDATION_ERROR', 'Select at least one note.', { noteIds: 'Select at least one note.' });
  const failed: NoteDecideManyResultDto['failed'] = [];
  let approved = 0;
  for (const noteId of ids) {
    const n = noteOf(x.db, x.school.id, noteId);
    if (!n || !visible(n)) {
      failed.push({ noteId, studentName: '', code: 'NOT_FOUND', message: 'This note was not found.' });
      continue;
    }
    try {
      decideNote(x, n, { decision: 'approve' });
      approved += 1;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      failed.push({ noteId, studentName: studentNameOf(x.db, n), code: e.body.code, message: e.message });
    }
  }
  const message = approved === 0 ? 'No note was approved.' : `${approved} ${approved === 1 ? 'note' : 'notes'} approved and sent to the parents.`;
  return { approved, failed, message };
}

/* ---------- withdraw (NT7) ---------- */

export function withdrawNote(x: DiaryX, n: NoteRecord, reasonIn: string): NoteWithdrawResultDto {
  const { db, person, acc } = x;
  if (n.status === 'withdrawn') throw new HttpError(409, 'ALREADY_WITHDRAWN', 'This note is already withdrawn.');
  if (!canWithdrawNote(db, acc, n)) throw forbidden('NOT_ALLOWED', 'Only the writer, the Principal or a coordinator in scope can withdraw this note.');
  requireLive(db, n);
  const reason = (reasonIn ?? '').trim();
  const err = checkReason(reason);
  if (err) throw fail('VALIDATION_ERROR', err, { reason: err });
  const wasSent = n.status === 'sent';
  const req = n.status === 'awaiting' ? openRequestOfNote(db, n) : undefined;
  if (req) {
    // the engine closes the request and the registered handler turns the note Withdrawn
    withdraw(db, req, person, reason, x.now);
  } else {
    n.status = 'withdrawn';
    n.withdrawnReason = reason;
    n.withdrawnBy = person.name;
    n.withdrawnAt = x.now;
    n.history.push({ at: x.now, by: person.name, kind: 'withdrawn', reason });
  }
  let notified = 0;
  if (wasSent) {
    const sentDay = shortDayOf(istDay(n.sentAt ?? n.createdAt));
    const st = studentOfNote(db, n);
    let sample = SAMPLE_PER_RUN;
    for (const g of liveRecipients(db, n)) {
      const r = n.recipients.find((v) => v.guardianId === g.id);
      if (!r || r.status !== 'delivered') continue;
      notified += 1;
      if (g.receivesMessages && g.mobile && sample > 0 && whatsappOutcome(g.mobile, true) !== 'none' && !inQuiet(db, n.schoolId, x.now)) {
        sample -= 1;
        sendMessage(r.channel === 'sms' ? 'sms' : 'whatsapp', g.mobile, NOTE_TEXTS.withdrawn(sentDay));
      }
    }
    if (n.writerPersonId !== person.id) tellStaff(personById(db, n.writerPersonId), NOTE_TEXTS.withdrawnWriter(st ? nameOfStudent(st) : '', person.name));
  }
  logEvent('note_withdrawn', `${n.id} by ${person.name}: ${reason}`, person.id);
  return { id: n.id, status: n.status, message: wasSent ? 'The note was withdrawn. The parents are told.' : 'The note was withdrawn.', notified };
}

/** The request of a note was rejected or withdrawn in the Approvals inbox: the note follows (the engine maps Rejected to Returned). */
registerAction('student_note', {
  apply(db, req, now, actor) {
    const n = db.notes.find((v) => v.id === req.recordId);
    if (!n || n.status !== 'awaiting' || n.requestId !== req.id) throw new HttpError(409, 'NOT_WAITING', 'This note is not waiting for a decision any more.');
    const school = db.schools.find((s) => s.id === n.schoolId);
    if (!school || school.status === 'archived' || school.status === 'suspended') throw new HttpError(409, 'SCHOOL_LOCKED', 'This school cannot send notes now.');
    if (noteLock(db, n)) throw yearClosed();
    n.approvedBy = actor.name;
    n.approvedAt = now;
    n.history.push({ at: now, by: actor.name, kind: 'approved' });
    const delivery = openDelivery(db, school, now);
    sendNote(delivery, n, dayOf(now));
    closeDelivery(delivery, `Note ${n.id}`);
    tellStaff(personById(db, n.writerPersonId), NOTE_TEXTS.approved);
  },
  closed(db, req, kind, now, actor) {
    const n = db.notes.find((v) => v.id === req.recordId);
    if (!n || n.requestId !== req.id || n.status !== 'awaiting') return;
    const last = [...req.history].reverse().find((h) => h.kind === kind);
    const note = last?.note ?? '';
    if (kind === 'Rejected') {
      n.status = 'returned';
      n.returnedReason = note;
      n.history.push({ at: now, by: actor.name, kind: 'returned', reason: note });
      tellStaff(personById(db, n.writerPersonId), NOTE_TEXTS.returned(note));
    } else {
      n.status = 'withdrawn';
      n.withdrawnReason = note;
      n.withdrawnBy = actor.name;
      n.withdrawnAt = now;
      n.history.push({ at: now, by: actor.name, kind: 'withdrawn', reason: note });
    }
  },
});

/* ---------- teacher reply (PV6) ---------- */

export function replyToParent(x: DiaryX, n: NoteRecord, input: Partial<NoteReplyInputDto>): NoteReplyResultDto {
  const { db, person, acc } = x;
  if (!canTeacherReply(db, acc, n)) throw forbidden('NOT_ALLOWED', 'Only the teacher who wrote the note answers the parent.');
  const why = notRepliable(db, n);
  if (why === 'This year is closed.') throw yearClosed();
  if (why) throw new HttpError(409, 'NOTE_NOT_REPLYABLE', why);
  const request = (input.clientRequestId ?? '').trim();
  const dup = request ? n.replies.find((r) => r.clientRequestId === request && r.side === 'teacher') : undefined;
  if (dup) return { reply: replyDto(dup, false), message: 'Reply sent' };
  const err = checkReply(input.text);
  if (err) throw fail('VALIDATION_ERROR', err, { text: err });
  const reply: NoteReplyRecord = { id: id('nr'), side: 'teacher', authorId: person.id, name: person.name, text: (input.text ?? '').trim(), sentAt: x.now, held: false, ...(request ? { clientRequestId: request } : {}) };
  n.replies.push(reply);
  const st = studentOfNote(db, n);
  if (!inQuiet(db, n.schoolId, x.now)) {
    let sample = SAMPLE_PER_RUN;
    for (const g of liveRecipients(db, n)) {
      if (!g.receivesMessages || !g.mobile || sample <= 0) continue;
      const out = whatsappOutcome(g.mobile, true);
      if (out === 'none') continue;
      sample -= 1;
      sendMessage(out, g.mobile, NOTE_TEXTS.repliedParent(st?.firstName ?? ''));
    }
  }
  logEvent('note_replied', `${n.id} by ${person.name}`, person.id);
  return { reply: replyDto(reply, false), message: 'Reply sent' };
}

/* ---------- informed by phone (PV7) ---------- */

export function informByPhone(x: DiaryX, n: NoteRecord, input: Partial<NotePhoneInputDto>): NotePhoneResultDto {
  const { db, person, acc } = x;
  const division = divisionById(db, n.divisionId);
  const current = currentDivisionOf(db, n);
  if (!canPhone(db, acc, division, x.today) && !(current && canPhone(db, acc, current, x.today))) throw forbidden('NOT_ALLOWED', 'Only the class teacher records a call to the parent.');
  if (n.status !== 'sent') throw new HttpError(409, 'NOTE_NOT_SENT', 'Only a note that was sent can be marked as informed by phone.');
  requireLive(db, n);
  const request = (input.clientRequestId ?? '').trim();
  const prior = phoneAck(n);
  if (prior) {
    if (request && prior.clientRequestId === request) return { message: 'Recorded: informed by phone.', seen: seenOf(n) ?? 'phone' };
    throw new HttpError(409, 'ALREADY_INFORMED', 'This note is already marked as informed by phone.');
  }
  if (hasOwnAck(n)) throw new HttpError(409, 'ALREADY_ACKNOWLEDGED', 'A parent already acknowledged this note.');
  const fields: Record<string, string> = {};
  const remarkError = checkPhoneRemark(input.remark);
  if (remarkError) fields.remark = remarkError;
  const onDate = input.onDate || x.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(onDate)) fields.onDate = 'Choose the day of the call.';
  else if (onDate > x.today) fields.onDate = 'Choose today or an earlier day.';
  else if (onDate < istDay(n.sentAt ?? n.createdAt)) fields.onDate = 'The call cannot be before the note was sent.';
  if (input.guardianId && !n.recipients.some((r) => r.guardianId === input.guardianId)) fields.guardianId = 'Choose one of the parents who got the note.';
  if (Object.keys(fields).length > 0) throw fail('VALIDATION_ERROR', firstMessage(fields), fields);
  const at = onDate === x.today ? x.now : Date.parse(`${onDate}T04:30:00Z`);
  const remark = (input.remark ?? '').trim();
  n.acks.push({ guardianId: input.guardianId ?? null, at, source: 'phone', recordedBy: person.name, remark, ...(request ? { clientRequestId: request } : {}) });
  n.history.push({ at, by: person.name, kind: 'phone', reason: remark });
  logEvent('note_phone_recorded', `${n.id} by ${person.name}`, person.id);
  return { message: 'Recorded: informed by phone.', seen: 'phone' };
}

/* ---------- the one reminder (PV7) ---------- */

/**
 * Releases the one reminder of every Sent note that nobody acknowledged for the rule's school days. The mock has no clock, so this runs when
 * the class teacher opens the Not seen list (R30). Nothing is released in the branch quiet hours; the text carries no note text.
 */
export function releaseReminders(db: MockDb, school: SchoolRecord, now: number, today: string, divisionId?: string): number {
  const year = currentYearOf(db, school.id);
  if (!year || seedState.building || inQuiet(db, school.id, now)) return 0;
  const days = diaryRulesOf(db, school.id).notSeenDays;
  const cal = new Calendar(db, year, today);
  const delivery = openDelivery(db, school, now);
  let released = 0;
  for (const n of db.notes) {
    if (n.schoolId !== school.id || n.yearId !== year.id || (divisionId && n.divisionId !== divisionId)) continue;
    if (n.reminderSent || n.sentAt === null || seenOf(n) !== 'not_seen') continue;
    if (cal.since(istDay(n.sentAt)) < days) continue;
    const st = studentOfNote(db, n);
    for (const r of n.recipients) {
      const g = guardianById(db, r.guardianId);
      if (!g || g.notesBlocked || r.status !== 'delivered' || !g.receivesMessages || !g.mobile) continue;
      const out = whatsappOutcome(g.mobile, true);
      if (out === 'none' || !delivery.wallet.take()) continue;
      if (delivery.sample.left > 0) {
        delivery.sample.left -= 1;
        sendMessage(out, g.mobile, NOTE_TEXTS.reminder(st?.firstName ?? ''));
      }
    }
    n.reminderSent = true;
    released += 1;
    logEvent('note_reminded', n.id);
  }
  closeDelivery(delivery, 'Note reminders');
  return released;
}

/* ---------- templates (NT3, Q32) ---------- */

export const templateDto = (t: NoteTemplateRecord): NoteTemplateDto => ({ id: t.id, category: t.category, language: t.language, text: t.text, active: t.active, updatedAt: t.updatedAt, updatedBy: t.updatedBy });

function checkTemplate(input: Partial<NoteTemplateEditDto>): { category: NoteTemplateDto['category']; language: NoteTemplateDto['language']; text: string; active: boolean } {
  const fields: Record<string, string> = {};
  if (!isCategory(input.category)) fields.category = NOTE_MSG.category;
  if (!isLanguage(input.language)) fields.language = NOTE_MSG.language;
  const err = checkTemplateText(input.text);
  if (err) fields.text = err;
  if (Object.keys(fields).length > 0) throw fail('VALIDATION_ERROR', firstMessage(fields), fields);
  return { category: input.category as NoteTemplateDto['category'], language: input.language as NoteTemplateDto['language'], text: (input.text ?? '').trim(), active: input.active !== false };
}

export function createTemplate(x: DiaryX, input: Partial<NoteTemplateInputDto>): NoteTemplateDto {
  const { db, school, person } = x;
  if (!canEditTemplates(x.acc)) throw forbidden('NOT_ALLOWED', 'Only the Coordinator or the Principal can change templates.');
  const request = (input.clientRequestId ?? '').trim();
  if (request) {
    const dup = db.noteTemplates.find((t) => t.schoolId === school.id && t.clientRequestId === request);
    if (dup) return templateDto(dup);
  }
  const v = checkTemplate(input);
  const seq = db.noteTemplates.filter((t) => t.schoolId === school.id).length + 1;
  const rec: NoteTemplateRecord = { id: `ntp_${school.code.toLowerCase()}_${String(seq).padStart(4, '0')}`, schoolId: school.id, ...v, updatedAt: x.now, updatedBy: person.name, ...(request ? { clientRequestId: request } : {}) };
  db.noteTemplates.push(rec);
  logEvent('note_template_saved', `${rec.id} ${rec.category} by ${person.name}`, person.id);
  return templateDto(rec);
}

export function editTemplate(x: DiaryX, t: NoteTemplateRecord, input: Partial<NoteTemplateEditDto>): NoteTemplateDto {
  if (!canEditTemplates(x.acc)) throw forbidden('NOT_ALLOWED', 'Only the Coordinator or the Principal can change templates.');
  const v = checkTemplate(input);
  const changed = v.text !== t.text || v.active !== t.active || v.category !== t.category || v.language !== t.language;
  if (changed) {
    Object.assign(t, v);
    t.updatedAt = x.now;
    t.updatedBy = x.person.name;
    logEvent('note_template_saved', `${t.id} ${t.category}${v.active ? '' : ' (inactive)'} by ${x.person.name}`, x.person.id);
  }
  return templateDto(t);
}

/* ---------- "Do not send notes" on a guardian (BR-30-07, Q8) ---------- */

export function setNotesBlock(st: StudentRecord, g: GuardianRecord, person: PersonRecord, input: Partial<NotesBlockInputDto>, now: number): NotesBlockResultDto {
  const fields = checkBlock(input.blocked, input.reason, input.letterRef);
  if (Object.keys(fields).length > 0) throw fail('VALIDATION_ERROR', firstMessage(fields), fields);
  if (g.familyId !== st.familyId) throw notFound('This parent was not found.');
  if (input.blocked) {
    const letter = (input.letterRef ?? '').trim();
    g.notesBlocked = { reason: (input.reason ?? '').trim(), ...(letter ? { letterRef: letter } : {}), by: person.name, byPersonId: person.id, at: now };
    logEvent('notes_block_set', `${g.id} for ${st.id} by ${person.name}`, person.id);
    return { guardianId: g.id, blocked: true, message: 'This parent will not receive or see any note about this child.', notesBlock: { reason: g.notesBlocked.reason, letterRef: g.notesBlocked.letterRef ?? null, by: g.notesBlocked.by, at: g.notesBlocked.at } };
  }
  if (g.notesBlocked) {
    delete g.notesBlocked;
    logEvent('notes_block_cleared', `${g.id} for ${st.id} by ${person.name}`, person.id);
  }
  return { guardianId: g.id, blocked: false, message: 'Notes to this parent are switched on again.', notesBlock: null };
}

/* ---------- the parent (PV5, PV6) ---------- */

/** The guardian row of the signed-in parent for a child, or 404 (not a guardian, or "Do not send notes" is on). */
export function parentGuardian(db: MockDb, st: StudentRecord, mobile: string): GuardianRecord {
  const g = guardianOfParent(db, st, mobile);
  const rec = g ? guardiansOf(db, st).find((v) => v.id === g.id) : undefined;
  if (!rec || rec.notesBlocked) throw notFound('This note was not found.');
  return rec;
}

/** A Sent or Withdrawn note that reached this guardian; anything else answers 404 (PV2). */
export function parentNote(db: MockDb, schoolId: string, st: StudentRecord, g: GuardianRecord, noteId: string | undefined): NoteRecord {
  const n = noteOf(db, schoolId, noteId);
  if (!n || n.studentId !== st.id || (n.status !== 'sent' && n.status !== 'withdrawn') || !n.recipients.some((r) => r.guardianId === g.id)) throw notFound('This note was not found.');
  return n;
}

/** Marks the note opened for this guardian once (D3: never a GET). */
export function markOpened(n: NoteRecord, g: GuardianRecord, now: number): void {
  const r = n.recipients.find((v) => v.guardianId === g.id);
  if (r && r.readAt === null && r.status === 'delivered') r.readAt = now;
}

export function acknowledgeNote(db: MockDb, n: NoteRecord, g: GuardianRecord, now: number): ParentAcknowledgeResultDto {
  const why = notRepliable(db, n);
  if (why === 'This year is closed.') throw yearClosed();
  if (why) throw new HttpError(409, 'NOTE_NOT_REPLYABLE', why);
  if (n.acks.some((a) => a.guardianId === g.id && a.source !== 'phone')) throw new HttpError(409, 'ALREADY_ACKNOWLEDGED', 'You have already acknowledged this note.');
  n.acks.push({ guardianId: g.id, at: now, source: 'button' });
  markOpened(n, g, now);
  const st = studentOfNote(db, n);
  tellStaff(personById(db, n.writerPersonId), NOTE_TEXTS.readWriter(g.name, st ? nameOfStudent(st) : ''));
  logEvent('note_acknowledged', `${n.id} by guardian ${g.id}`);
  return { message: 'Acknowledged. The teacher can see that you have read it.', acknowledgedBy: g.name, at: now };
}

export function repliesToday(n: NoteRecord, g: GuardianRecord, now: number): number {
  const day = istDay(now);
  return n.replies.filter((r) => r.side === 'parent' && r.authorId === g.id && istDay(r.sentAt) === day).length;
}

export function replyToTeacher(db: MockDb, n: NoteRecord, g: GuardianRecord, input: Partial<{ text: string; clientRequestId: string }>, now: number): ParentReplyResultDto {
  const why = notRepliable(db, n);
  if (why === 'This year is closed.') throw yearClosed();
  if (why) throw new HttpError(409, 'NOTE_NOT_REPLYABLE', why);
  const request = (input.clientRequestId ?? '').trim();
  const dup = request ? n.replies.find((r) => r.side === 'parent' && r.authorId === g.id && r.clientRequestId === request) : undefined;
  if (dup) return { reply: parentReplyDto(db, n, dup, g, now), message: 'Reply sent', acknowledged: false };
  const err = checkReply(input.text);
  if (err) throw fail('VALIDATION_ERROR', err, { text: err });
  if (repliesToday(n, g, now) >= REPLIES_PER_DAY) throw new HttpError(429, 'RATE_LIMIT', `You can send up to ${REPLIES_PER_DAY} replies a day on one note. Try again tomorrow.`);
  const held = inQuiet(db, n.schoolId, now);
  const reply: NoteReplyRecord = { id: id('nr'), side: 'parent', authorId: g.id, name: g.name, text: (input.text ?? '').trim(), sentAt: now, held, ...(request ? { clientRequestId: request } : {}) };
  n.replies.push(reply);
  let acknowledged = false;
  if (!n.acks.some((a) => a.guardianId === g.id && a.source !== 'phone')) {
    n.acks.push({ guardianId: g.id, at: now, source: 'reply' });
    acknowledged = true;
  }
  markOpened(n, g, now);
  if (!held) {
    const st = studentOfNote(db, n);
    tellStaff(personById(db, n.writerPersonId), NOTE_TEXTS.repliedWriter(g.name, st ? nameOfStudent(st) : ''));
  }
  logEvent('note_parent_replied', `${n.id} by guardian ${g.id}`);
  return { reply: parentReplyDto(db, n, reply, g, now), message: 'Reply sent', acknowledged };
}

/** A reply as the parent reads it: names only, own replies on the right. */
export function parentReplyDto(db: MockDb, n: NoteRecord, r: NoteReplyRecord, g: GuardianRecord, now: number): ParentReplyResultDto['reply'] {
  return { id: r.id, side: r.side, name: r.name, text: r.text, sentAt: r.sentAt, mine: r.side === 'parent' && r.authorId === g.id, heldForQuietHours: r.side === 'parent' && replyHeld(db, n.schoolId, r, now) };
}

/** The person who wrote the note, for the views. */
export const writerOf = (db: MockDb, n: NoteRecord): PersonRecord | undefined => personById(db, n.writerPersonId);
