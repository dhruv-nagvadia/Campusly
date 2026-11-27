import type {
  ChatCloseInputDto,
  ChatExportInputDto,
  ChatNoticeResultDto,
  ChatOpenInputDto,
  ChatReadResultDto,
  ChatReopenInputDto,
  ChatReportInputDto,
  ChatReportResultDto,
  ChatResolveInputDto,
  ChatResolveResultDto,
  ChatReviewDto,
  ChatSendInputDto,
  ChatSendResultDto,
  ChatStartResultDto,
  ChatStateResultDto,
  ParentChatStartInputDto,
  TeacherChatStartInputDto,
} from '@/api/dto/chat';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import {
  CHAT_ACCESS_REASON_MAX,
  CHAT_ACCESS_REASON_MIN,
  CHAT_CLOSE_REASON_MAX,
  CHAT_CLOSE_REASON_MIN,
  CHAT_DAILY_LIMIT,
  CHAT_REPORT_REASON_MAX,
  CHAT_RESOLVE_NOTE_MAX,
  CHAT_TEXTS,
  chatCsv,
  chatMessageState,
  chatTextProblem,
  cleanChatText,
  optionalTextProblem,
  reasonProblem,
  sentToday,
  type ChatSide,
} from '@/domain/chat';
import { quietEndAfter, timeText } from '@/domain/communication';
import { scopeCovers } from '@/domain/school';
import { id } from '@/lib/ids';
import { principalPersonOf, tellStaff } from './attendanceNotify';
import { canDownload, canReopen, classKeyOfStudent, isPrincipal, type LeaderAccess } from './chatAccess';
import {
  TeachMemo,
  chatGuardiansOf,
  chatRulesOf,
  currentYearOf,
  dayOf,
  divisionOfStudent,
  findThread,
  personById,
  settleChats,
  staffById,
  staffNameOf,
  studentById,
  threadFacts,
  childName,
  type ChatX,
} from './chatCore';
import { accessEntryDto, guardianNamesOf, messageDto, noticeDto, openReportsOf, reviewDto, senderName, threadDto, visibleMessages, type Viewer } from './chatViews';
import type { ChatAccessRecord, ChatMessageRecord, ChatThreadRecord, GuardianRecord, MockDb, StudentRecord } from './db';
import { HttpError, badRequest, forbidden, notFound } from './http';
import { logEvent, sendMessage } from './services';

/**
 * Flow 14a-4 server rules of chat: start a thread, send, mark read, report (parent and teacher), accept the notice, and the leaders' open, close,
 * reopen, resolve and download. Every rule of the brief is enforced here, not in the page. Messages are records: nothing is edited or deleted. The
 * logs never carry message text, only ids and lengths (CH24).
 */

const SAMPLE = 5;
const fail = (status: number, code: string, message: string, fields?: Record<string, string>): HttpError => new HttpError(status, code, message, fields ? { fields } : undefined);

/** The caller as a writer of a thread: the side, the id that writes in the thread, and the view. */
export interface Actor {
  side: ChatSide;
  /** The person (login) for the security log. */
  loginId: string;
  /** Guardian id or staff code that writes and reports. */
  idIn(t: ChatThreadRecord): string;
  viewer: Viewer;
}

/* ---------- checks shared by the writes ---------- */

function needWritable(x: ChatX): void {
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  if (!chatRulesOf(x.db, x.school.id).chatOn) throw fail(409, 'CHAT_OFF', CHAT_TEXTS.chatOff);
}

function needOpen(x: ChatX, memo: TeachMemo, t: ChatThreadRecord): void {
  const f = threadFacts(x.db, t, memo);
  if (f.state === 'closed') throw fail(409, 'THREAD_CLOSED', CHAT_TEXTS.closedBySchool);
  if (f.state === 'read_only') throw fail(409, 'THREAD_READ_ONLY', f.stateText ?? CHAT_TEXTS.yearClosed);
}

function needNotice(actor: Actor, g: GuardianRecord | undefined): void {
  if (actor.side === 'parent' && !g?.chatNoticeAt) throw fail(409, 'NOTICE_NOT_ACCEPTED', CHAT_TEXTS.noticeFirst);
}

function needText(raw: unknown): string {
  const problem = chatTextProblem(raw);
  if (problem) {
    const code = problem === CHAT_TEXTS.phoneNumber ? 'PHONE_NUMBER_NOT_ALLOWED' : 'VALIDATION_ERROR';
    throw fail(400, code, problem, { text: problem });
  }
  return cleanChatText(raw);
}

const requestIdOf = (raw: unknown): string => (typeof raw === 'string' && raw !== '' ? raw : id('req'));

function needDailyRoom(t: ChatThreadRecord, side: ChatSide, today: string): void {
  if (sentToday(t.messages, side, today, dayOf) >= CHAT_DAILY_LIMIT) throw new HttpError(429, 'DAILY_LIMIT', CHAT_TEXTS.dailyLimit, { details: { limit: CHAT_DAILY_LIMIT } });
}

/* ---------- writing a message ---------- */

function appendMessage(x: ChatX, t: ChatThreadRecord, actor: Actor, text: string, requestId: string): ChatMessageRecord {
  const rules = chatRulesOf(x.db, x.school.id);
  const held = quietEndAfter(x.now, rules.quietFrom, rules.quietTo);
  const m: ChatMessageRecord = { id: id('chm'), side: actor.side, personId: actor.idIn(t), text, sentAt: x.now, requestId, ...(held !== null ? { heldUntil: held } : { deliveredAt: x.now }) };
  t.messages.push(m);
  t.lastMessageAt = x.now;
  logEvent('chat_message_sent', `Thread ${t.id}, ${[...text].length} characters${held !== null ? ', held for quiet hours' : ''}`, actor.loginId);
  return m;
}

function sendResult(x: ChatX, actor: Actor, t: ChatThreadRecord, m: ChatMessageRecord, duplicate: boolean): ChatSendResultDto {
  const left = Math.max(0, CHAT_DAILY_LIMIT - sentToday(t.messages, actor.side, x.today, dayOf));
  const heldUntil = m.heldUntil ?? null;
  return { message: messageDto(x.db, m, actor.viewer, t), heldUntil, notice: heldUntil !== null ? CHAT_TEXTS.quietHeld(timeText(heldUntil)) : CHAT_TEXTS.messageSent, leftToday: left, duplicate };
}

/** The message of this caller saved under the same `clientRequestId`, in any thread of the school. */
function savedBefore(x: ChatX, actor: Actor, requestId: string): { t: ChatThreadRecord; m: ChatMessageRecord } | null {
  for (const t of x.db.chatThreads) {
    if (t.schoolId !== x.school.id) continue;
    const m = t.messages.find((v) => v.requestId === requestId && v.side === actor.side && v.personId === actor.idIn(t));
    if (m) return { t, m };
  }
  return null;
}

export function sendInThread(x: ChatX, memo: TeachMemo, actor: Actor, t: ChatThreadRecord, guardian: GuardianRecord | undefined, input: Partial<ChatSendInputDto>): ChatSendResultDto {
  const requestId = requestIdOf(input.clientRequestId);
  const dup = t.messages.find((v) => v.requestId === requestId && v.side === actor.side);
  if (dup && input.clientRequestId) return sendResult(x, actor, t, dup, true);
  needWritable(x);
  needOpen(x, memo, t);
  needNotice(actor, guardian);
  const text = needText(input.text);
  needDailyRoom(t, actor.side, x.today);
  const m = appendMessage(x, t, actor, text, requestId);
  return sendResult(x, actor, t, m, false);
}

/* ---------- starting a thread ---------- */

function newThread(x: ChatX, st: StudentRecord, staffId: string, role: ChatThreadRecord['teacherRole'], actor: Actor, yearId: string): ChatThreadRecord {
  const t: ChatThreadRecord = { id: id('cht'), schoolId: x.school.id, yearId, studentId: st.id, familyId: st.familyId, staffId, teacherRole: role, startedBy: actor.side, startedByPersonId: '', startedAt: x.now, messages: [] };
  t.startedByPersonId = actor.idIn(t);
  x.db.chatThreads.push(t);
  logEvent('chat_thread_started', `Thread ${t.id} (${actor.side} side)`, actor.loginId);
  return t;
}

function startResult(x: ChatX, memo: TeachMemo, actor: Actor, t: ChatThreadRecord, m: ChatMessageRecord, created: boolean, duplicate: boolean): ChatStartResultDto {
  return { ...sendResult(x, actor, t, m, duplicate), thread: threadDto(x, memo, actor.viewer, t), created };
}

export function startParentChat(x: ChatX, memo: TeachMemo, actor: Actor, children: readonly StudentRecord[], guardianOf: (st: StudentRecord) => GuardianRecord | undefined, input: Partial<ParentChatStartInputDto>): ChatStartResultDto {
  const { db } = x;
  const bad: Record<string, string> = {};
  if (!input.studentId) bad.studentId = 'Choose a child.';
  if (!input.staffId) bad.staffId = 'Choose a teacher.';
  if (Object.keys(bad).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(bad)[0] ?? 'Check the highlighted fields.', bad);
  const st = children.find((c) => c.id === input.studentId);
  if (!st) throw notFound('This child was not found.');
  const requestId = requestIdOf(input.clientRequestId);
  const prior = input.clientRequestId ? savedBefore(x, actor, requestId) : null;
  if (prior) return startResult(x, memo, actor, prior.t, prior.m, false, true);
  needWritable(x);
  needNotice(actor, guardianOf(st));
  const rules = chatRulesOf(db, x.school.id);
  const year = currentYearOf(db, x.school.id);
  const existing = year ? findThread(db, x.school.id, year.id, st.id, input.staffId as string) : undefined;
  let role: ChatThreadRecord['teacherRole'] = 'subject_teacher';
  if (existing) needOpen(x, memo, existing);
  else {
    if (!year) throw fail(409, 'YEAR_CLOSED', CHAT_TEXTS.yearClosed);
    if (!rules.parentsCanChat) throw fail(409, 'PARENTS_CANNOT_START', CHAT_TEXTS.parentsCannotStart);
    const d = divisionOfStudent(db, st.id, year.id);
    const entry = d ? memo.entry(year.id, d.id, input.staffId as string) : undefined;
    if (!entry) throw fail(400, 'TEACHER_NOT_ALLOWED', 'Choose one of the teachers of this child.', { staffId: 'Choose one of the teachers of this child.' });
    if (entry.role === 'subject_teacher' && rules.chatWith === 'class_teacher') throw fail(400, 'TEACHER_NOT_ALLOWED', CHAT_TEXTS.teacherNotAllowed, { staffId: CHAT_TEXTS.teacherNotAllowed });
    role = entry.role;
  }
  const text = needText(input.text);
  if (existing) needDailyRoom(existing, 'parent', x.today);
  const t = existing ?? newThread(x, st, input.staffId as string, role, actor, (year as { id: string }).id);
  const m = appendMessage(x, t, actor, text, requestId);
  return startResult(x, memo, actor, t, m, !existing, false);
}

export function startTeacherChat(x: ChatX, memo: TeachMemo, actor: Actor, staffId: string, input: Partial<TeacherChatStartInputDto>): ChatStartResultDto {
  const { db } = x;
  if (!input.studentId) throw badRequest('VALIDATION_ERROR', 'Choose a child.', { studentId: 'Choose a child.' });
  const year = currentYearOf(db, x.school.id);
  const st = studentById(db, input.studentId);
  const d = st && year && st.schoolId === x.school.id ? divisionOfStudent(db, st.id, year.id) : undefined;
  const entry = d && year ? memo.entry(year.id, d.id, staffId) : undefined;
  if (!st || !year || !entry) throw forbidden('NOT_YOUR_STUDENT', CHAT_TEXTS.notYourStudent);
  const requestId = requestIdOf(input.clientRequestId);
  const prior = input.clientRequestId ? savedBefore(x, actor, requestId) : null;
  if (prior) return startResult(x, memo, actor, prior.t, prior.m, false, true);
  needWritable(x);
  const existing = findThread(db, x.school.id, year.id, st.id, staffId);
  if (existing) needOpen(x, memo, existing);
  else if (chatGuardiansOf(db, st).length === 0) throw fail(409, 'NO_GUARDIAN_CHAT', CHAT_TEXTS.noGuardianChat);
  const text = needText(input.text);
  if (existing) needDailyRoom(existing, 'teacher', x.today);
  const t = existing ?? newThread(x, st, staffId, entry.role, actor, year.id);
  const m = appendMessage(x, t, actor, text, requestId);
  return startResult(x, memo, actor, t, m, !existing, false);
}

/* ---------- reading, the notice ---------- */

/** Marks every delivered message of the other side read; the family opening the thread also ends the unread run for the outside note (CH12, CH13). */
export function markRead(x: ChatX, actor: Actor, t: ChatThreadRecord): ChatReadResultDto {
  let read = 0;
  for (const m of t.messages) {
    if (m.side !== actor.side && m.deliveredAt !== undefined && m.readAt === undefined) {
      m.readAt = x.now;
      read += 1;
    }
  }
  if (actor.side === 'parent') delete t.fallbackNotedAt;
  return { read };
}

export function acceptNotice(x: ChatX, g: GuardianRecord | undefined, loginId: string): ChatNoticeResultDto {
  if (g && !g.chatNoticeAt) {
    g.chatNoticeAt = x.now;
    logEvent('chat_notice_accepted', `Guardian ${g.id}`, loginId);
  }
  return { notice: noticeDto(x.db, x.school.id, g) };
}

/* ---------- report (CH14) ---------- */

/** The people who look at a report: the Coordinators and Section Heads whose scope covers the child's class, else the Principal. */
function reviewersOf(db: MockDb, x: ChatX, t: ChatThreadRecord) {
  const key = classKeyOfStudent(db, t.studentId, t.yearId);
  const ids = db.leaders.filter((l) => l.schoolId === x.school.id && (l.role === 'coordinator' || l.role === 'section_head') && l.since <= x.today && (!l.until || l.until > x.today) && !!key && scopeCovers(l.scope, key)).map((l) => l.personId);
  const people = [...new Set(ids)].map((i) => personById(db, i)).filter((p): p is NonNullable<typeof p> => !!p);
  if (people.length > 0) return people;
  const p = principalPersonOf(db, x.school.id);
  return p ? [p] : [];
}

export function reportMessage(x: ChatX, actor: Actor, t: ChatThreadRecord, messageId: string | undefined, input: Partial<ChatReportInputDto>): ChatReportResultDto {
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const m = visibleMessages(t, actor.side).find((v) => v.id === messageId);
  if (!m) throw notFound('This message was not found.');
  const bad = optionalTextProblem(input.reason, CHAT_REPORT_REASON_MAX);
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  if (m.side === actor.side || m.deliveredAt === undefined) throw badRequest('NOT_REPORTABLE', CHAT_TEXTS.notReportable);
  const by = actor.idIn(t);
  if ((m.reports ?? []).some((r) => r.byPersonId === by)) throw fail(409, 'ALREADY_REPORTED', CHAT_TEXTS.alreadyReported);
  (m.reports ??= []).push({ byPersonId: by, side: actor.side, reason: typeof input.reason === 'string' ? input.reason.trim() : '', at: x.now });
  logEvent('chat_message_reported', `Message ${m.id} in thread ${t.id}`, actor.loginId);
  for (const p of reviewersOf(x.db, x, t).slice(0, SAMPLE)) tellStaff(p, CHAT_TEXTS.reportedNote);
  return { message: CHAT_TEXTS.reported };
}

/* ---------- leaders ---------- */

function needReviewer(a: LeaderAccess, t: ChatThreadRecord): void {
  if (a.staffId && a.staffId === t.staffId) throw forbidden('OWN_THREAD', CHAT_TEXTS.ownThread);
}

function writeAccess(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, action: ChatAccessRecord['action'], reason: string, requestId?: string): ChatAccessRecord {
  const rec: ChatAccessRecord = { id: id('cha'), schoolId: x.school.id, threadId: t.id, personId: a.personId, personName: a.personName, roleLabel: a.roleText, at: x.now, reason, action, ...(requestId ? { requestId } : {}) };
  x.db.chatAccess.push(rec);
  logEvent(`chat_${action}`, `Thread ${t.id} by ${a.personName}`, a.personId);
  return rec;
}

/** Opening a chat is a recorded action (CH19): the access entry is written every time. */
export function openForReview(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, input: Partial<ChatOpenInputDto>): ChatReviewDto {
  needReviewer(a, t);
  const rules = chatRulesOf(x.db, x.school.id);
  const reports = t.messages.flatMap((m) => m.reports ?? []);
  if (rules.chatOversight === 'reported_only' && reports.length === 0) throw forbidden('NOT_REPORTED', CHAT_TEXTS.notReported);
  const hasOpen = openReportsOf(t) > 0;
  const given = typeof input.reason === 'string' ? input.reason.trim() : '';
  let reason = given;
  if (given === '' && hasOpen) reason = 'Reported message';
  else {
    const bad = reasonProblem(given, CHAT_ACCESS_REASON_MIN, CHAT_ACCESS_REASON_MAX, 'Say why you are opening this chat');
    if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  }
  writeAccess(x, a, t, 'opened', reason);
  return reviewDto(x, a, t);
}

/** The people told that a chat was closed or reopened: the teacher, and the guardians who may use chat. One outbox sample each, at most five. */
function tellBothSides(x: ChatX, t: ChatThreadRecord, text: string): void {
  const { db } = x;
  let left = SAMPLE;
  const staff = staffById(db, t.staffId);
  tellStaff(staff ? personById(db, staff.personId) : undefined, text);
  left -= 1;
  const st = studentById(db, t.studentId);
  for (const g of st ? chatGuardiansOf(db, st) : []) {
    if (left <= 0) break;
    if (!g.receivesMessages) continue;
    sendMessage('sms', g.mobile, text);
    left -= 1;
  }
}

export function closeThread(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, input: Partial<ChatCloseInputDto>): ChatStateResultDto {
  needReviewer(a, t);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const requestId = typeof input.clientRequestId === 'string' ? input.clientRequestId : '';
  if (requestId && x.db.chatAccess.some((e) => e.threadId === t.id && e.action === 'closed' && e.requestId === requestId)) return { threadId: t.id, state: 'closed', message: CHAT_TEXTS.chatClosed, duplicate: true };
  const bad = reasonProblem(input.reason, CHAT_CLOSE_REASON_MIN, CHAT_CLOSE_REASON_MAX, 'Say why you are closing this chat');
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  if (t.closed) throw fail(409, 'ALREADY_CLOSED', CHAT_TEXTS.alreadyClosed);
  const reason = (input.reason as string).trim();
  t.closed = { byPersonId: a.personId, byName: a.personName, at: x.now, reason };
  writeAccess(x, a, t, 'closed', reason, requestId || undefined);
  tellBothSides(x, t, CHAT_TEXTS.closedBySchool);
  return { threadId: t.id, state: 'closed', message: CHAT_TEXTS.chatClosed, duplicate: false };
}

export function reopenThread(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, input: Partial<ChatReopenInputDto>): ChatStateResultDto {
  if (!canReopen(a)) throw forbidden('NOT_ALLOWED', CHAT_TEXTS.onlyPrincipalVice);
  needReviewer(a, t);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const requestId = typeof input.clientRequestId === 'string' ? input.clientRequestId : '';
  if (requestId && x.db.chatAccess.some((e) => e.threadId === t.id && e.action === 'reopened' && e.requestId === requestId)) return { threadId: t.id, state: threadFacts(x.db, t, new TeachMemo(x.db, x.today)).state, message: CHAT_TEXTS.chatReopened, duplicate: true };
  const bad = reasonProblem(input.reason, CHAT_CLOSE_REASON_MIN, CHAT_CLOSE_REASON_MAX, 'Say why you are reopening this chat');
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  if (!t.closed) throw fail(409, 'NOT_CLOSED', CHAT_TEXTS.notClosed);
  delete t.closed;
  writeAccess(x, a, t, 'reopened', (input.reason as string).trim(), requestId || undefined);
  tellBothSides(x, t, CHAT_TEXTS.chatReopenedNote);
  return { threadId: t.id, state: threadFacts(x.db, t, new TeachMemo(x.db, x.today)).state, message: CHAT_TEXTS.chatReopened, duplicate: false };
}

export function resolveReport(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, messageId: string | undefined, input: Partial<ChatResolveInputDto>): ChatResolveResultDto {
  needReviewer(a, t);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const m = t.messages.find((v) => v.id === messageId);
  if (!m) throw notFound('This message was not found.');
  const bad = optionalTextProblem(input.note, CHAT_RESOLVE_NOTE_MAX);
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { note: bad });
  const open = (m.reports ?? []).filter((r) => !r.resolved);
  if (open.length === 0) throw fail(409, 'NO_OPEN_REPORT', CHAT_TEXTS.noOpenReport);
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  for (const r of open) {
    r.resolved = true;
    r.resolvedByPersonId = a.personId;
    r.resolvedAt = x.now;
    r.note = note;
  }
  writeAccess(x, a, t, 'resolved', note || 'Report looked at');
  return { message: 'Report marked as looked at.', openReports: openReportsOf(t) };
}

const stamp = (at: number): string => new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

/** The Principal downloads one thread as CSV (CH21): the reason is kept, an access entry is written. No numbers, no emails. */
export function exportThread(x: ChatX, a: LeaderAccess, t: ChatThreadRecord, input: Partial<ChatExportInputDto>): ExportResultDto {
  if (!canDownload(a)) throw forbidden('NOT_ALLOWED', CHAT_TEXTS.onlyPrincipalDownload);
  needReviewer(a, t);
  const bad = reasonProblem(input.reason, CHAT_ACCESS_REASON_MIN, CHAT_ACCESS_REASON_MAX, 'Say why you are downloading this chat');
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  const { db } = x;
  const st = studentById(db, t.studentId) as StudentRecord;
  const teacher = staffNameOf(db, t.staffId);
  const parents = guardianNamesOf(db, st).join(' and ');
  const rows = [...t.messages]
    .sort((p, q) => p.sentAt - q.sentAt || p.id.localeCompare(q.id))
    .map((m) => {
      const r = m.reports ?? [];
      const reports = r.length === 0 ? '' : `${r.length} ${r.length === 1 ? 'report' : 'reports'}, ${r.some((v) => !v.resolved) ? 'not resolved' : 'resolved'}`;
      return [t.id, childName(st), teacher, parents, stamp(m.sentAt), m.side === 'parent' ? 'Parent' : 'Teacher', senderName(db, m), m.text, chatMessageState(m) === 'held' ? 'Held' : chatMessageState(m) === 'read' ? 'Read' : 'Delivered', reports];
    });
  writeAccess(x, a, t, 'exported', (input.reason as string).trim());
  return { fileName: `chat-${t.id}.csv`, csv: chatCsv(['Chat', 'Child', 'Teacher', 'Parents', 'Time', 'Side', 'Name', 'Text', 'State', 'Reports'], rows), message: `Chat downloaded. ${rows.length} ${rows.length === 1 ? 'message' : 'messages'}.` };
}

export function exportAccessLog(x: ChatX, a: LeaderAccess): ExportResultDto {
  if (!isPrincipal(a)) throw forbidden('NOT_ALLOWED', CHAT_TEXTS.onlyPrincipalLog);
  const rows = x.db.chatAccess
    .filter((e) => e.schoolId === x.school.id)
    .sort((p, q) => q.at - p.at || q.id.localeCompare(p.id))
    .map((e) => accessEntryDto(x.db, e))
    .map((e) => [stamp(e.at), e.person.name, e.person.roleLabel, e.action, e.threadLabel, e.reason]);
  logEvent('chat_access_log_exported', `${rows.length} rows by ${a.personName}`, a.personId);
  return { fileName: 'chat-access-log.csv', csv: chatCsv(['When', 'Person', 'Role', 'Action', 'Chat', 'Reason'], rows), message: `Access log downloaded. ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.` };
}

/* ---------- "Run due steps" ---------- */

/** Delivers held messages whose time has come and sends due outside notes (CH11, CH13); the count joins "Run due steps". */
export function releaseChatDue(db: MockDb, school: ChatX['school'], now: number): number {
  const r = settleChats(db, school, now);
  if (r.delivered + r.notes > 0) logEvent('chat_due_released', `${r.delivered} delivered, ${r.notes} notes`);
  return r.delivered + r.notes;
}

