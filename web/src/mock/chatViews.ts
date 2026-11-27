import type {
  ChatAccessEntryDto,
  ChatAccessLogDto,
  ChatListDto,
  ChatMessageDto,
  ChatNoticeDto,
  ChatOversightDto,
  ChatOversightRowDto,
  ChatPersonDto,
  ChatReportDto,
  ChatReviewDto,
  ChatReviewMessageDto,
  ChatStudentDto,
  ChatThreadDto,
  ChatThreadRowDto,
  ChatUnreadDto,
  ParentChatChoiceDto,
  ParentChatListDto,
  ParentChatTeacherDto,
  ParentChatTeachersDto,
  TeacherChatStudentDto,
  TeacherChatStudentsDto,
} from '@/api/dto/chat';
import {
  CHAT_CHOICES_MAX,
  CHAT_DAILY_LIMIT,
  CHAT_LIST_PAGE,
  CHAT_LOG_PAGE,
  CHAT_MESSAGES_PAGE,
  CHAT_OVERSIGHT_FILTERS,
  CHAT_REVIEW_MAX_MESSAGES,
  CHAT_TEXTS,
  CHAT_WAITING_DAYS,
  awayLineText,
  chatMessageState,
  chatNoticeText,
  chatPreview,
  deskLineText,
  oversightModeText,
  parentsLabel,
  sentToday,
  unreadFor,
  visibleToSide,
  waitingSinceDay,
  type ChatListFilter,
  type ChatOversightFilter,
  type ChatSide,
} from '@/domain/chat';
import { inQuietHours, minuteOfDay } from '@/domain/communication';
import { classIndex, CLASS_LABELS } from '@/domain/school';
import { schoolDaysAfter } from '@/domain/diaryNotes';
import { schoolDates } from './attendanceService';
import { canDownload, canReadLog, canReopen, classKeyOfStudent, coversClass, canSeeSettings, type LeaderAccess } from './chatAccess';
import {
  chatGuardiansOf,
  chatRulesOf,
  childName,
  dayOf,
  divisionOfStudent,
  guardianById,
  labelOfRole,
  listYearOf,
  staffNameOf,
  studentById,
  teacherLabelOf,
  threadFacts,
  TeachMemo,
  type ChatX,
  type TeacherEntry,
} from './chatCore';
import type { ChatAccessRecord, ChatMessageRecord, ChatThreadRecord, GuardianRecord, MockDb, StudentRecord } from './db';
import { badRequest, notFound } from './http';
import { divisionLabelOf } from './studentRules';

/**
 * Flow 14a-4 answers (DTOs) of parent-teacher chat: the lists, the thread, the people a chat can start with, the oversight list, a reviewed
 * thread and the access log. Reading never changes anything (opening a chat for review writes its access entry in `chatService.ts`). No answer has
 * a mobile number, an email or an address (CH20).
 */

const bySent = (a: ChatMessageRecord, b: ChatMessageRecord): number => a.sentAt - b.sentAt || a.id.localeCompare(b.id);
const page = (v: string | number | undefined): number => Math.max(1, Math.floor(Number(v)) || 1);
const lower = (s: string): string => s.toLowerCase();
const matches = (q: string | undefined, ...hay: string[]): boolean => !q || hay.some((h) => lower(h).includes(lower(q.trim())));

/** Who is looking: a family (a guardian signed in) or a teacher. `idIn` is the person id that writes and reports for the caller in a thread. */
export interface Viewer {
  side: ChatSide;
  idIn(t: ChatThreadRecord): string;
  /** Parent side: the guardian record that accepts the notice for this thread. */
  guardianIn?(t: ChatThreadRecord): GuardianRecord | undefined;
}

export const visibleMessages = (t: ChatThreadRecord, side: ChatSide): ChatMessageRecord[] => t.messages.filter((m) => visibleToSide(m, side)).sort(bySent);
const visibleTime = (m: ChatMessageRecord, side: ChatSide): number => (m.side === side ? m.sentAt : (m.deliveredAt ?? m.sentAt));

export function senderName(db: MockDb, m: ChatMessageRecord): string {
  return m.side === 'parent' ? (guardianById(db, m.personId)?.name ?? 'Parent') : staffNameOf(db, m.personId);
}

/* ---------- messages ---------- */

export function messageDto(db: MockDb, m: ChatMessageRecord, v: Viewer | null, t: ChatThreadRecord): ChatMessageDto {
  const mine = !!v && m.side === v.side;
  const myId = v ? v.idIn(t) : '';
  const reported = v ? (m.reports ?? []).some((r) => r.byPersonId === myId) : (m.reports ?? []).length > 0;
  return {
    id: m.id,
    side: m.side,
    mine,
    senderName: senderName(db, m),
    text: m.text,
    sentAt: m.sentAt,
    heldUntil: m.heldUntil ?? null,
    deliveredAt: m.deliveredAt ?? null,
    readAt: mine ? (m.readAt ?? null) : null,
    state: chatMessageState(m),
    reported,
    canReport: !!v && !mine && m.deliveredAt !== undefined && !reported,
  };
}

function reportDto(db: MockDb, r: NonNullable<ChatMessageRecord['reports']>[number]): ChatReportDto {
  const by = r.side === 'parent' ? (guardianById(db, r.byPersonId)?.name ?? 'Parent') : staffNameOf(db, r.byPersonId);
  const resolver = r.resolvedByPersonId ? (db.people.find((p) => p.id === r.resolvedByPersonId)?.name ?? null) : null;
  return {
    by: `${by} (${r.side === 'parent' ? 'parent' : 'teacher'})`,
    side: r.side,
    reason: r.reason,
    at: r.at,
    resolved: !!r.resolved,
    resolvedBy: resolver,
    resolvedAt: r.resolvedAt ?? null,
    resolvedNote: r.resolved ? (r.note ?? '') : null,
  };
}

export function reviewMessageDto(db: MockDb, m: ChatMessageRecord, t: ChatThreadRecord): ChatReviewMessageDto {
  const reports = m.reports ?? [];
  const shown = reports.find((r) => !r.resolved) ?? reports[reports.length - 1];
  return { ...messageDto(db, m, null, t), report: shown ? reportDto(db, shown) : null };
}

/* ---------- people and students ---------- */

export function studentDto(db: MockDb, st: StudentRecord, yearId: string): ChatStudentDto {
  return { id: st.id, firstName: st.firstName, name: childName(st), divisionLabel: divisionLabelOf(db, divisionOfStudent(db, st.id, yearId)?.id) ?? '' };
}

const joinNames = (names: readonly string[]): string => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`);

/** The guardians a teacher sees: only those who may use chat (CHD12), primary first. */
export function guardianNamesOf(db: MockDb, st: StudentRecord): string[] {
  return chatGuardiansOf(db, st).map((g) => g.name);
}

export function otherDto(db: MockDb, t: ChatThreadRecord, side: ChatSide, memo: TeachMemo): ChatPersonDto {
  if (side === 'parent') return { name: staffNameOf(db, t.staffId), roleLabel: teacherLabelOf(db, t, memo) };
  const st = studentById(db, t.studentId);
  const names = st ? guardianNamesOf(db, st) : [];
  return { name: names.length > 0 ? joinNames(names) : 'No parent available', roleLabel: parentsLabel(names.length, st?.firstName ?? 'the child') };
}

/** The approved leave of the teacher that covers today (Flow 13a): "Isha Menon is on leave until 25 Oct." Best effort (CH7). */
function awayText(db: MockDb, staffId: string, today: string): string | null {
  const l = db.leaveApplications.find((a) => a.staffId === staffId && a.status === 'Approved' && a.from <= today && today <= (a.endedOn ?? a.to));
  return l ? awayLineText(staffNameOf(db, staffId), l.endedOn ?? l.to) : null;
}

/* ---------- a row of the list ---------- */

export function rowDto(x: ChatX, memo: TeachMemo, v: Viewer, t: ChatThreadRecord): ChatThreadRowDto {
  const { db } = x;
  const st = studentById(db, t.studentId) as StudentRecord;
  const facts = threadFacts(db, t, memo);
  const vis = visibleMessages(t, v.side);
  const last = vis[vis.length - 1];
  return {
    id: t.id,
    student: studentDto(db, st, t.yearId),
    other: otherDto(db, t, v.side, memo),
    guardianNames: v.side === 'teacher' ? guardianNamesOf(db, st) : [],
    startedBy: t.startedBy,
    state: facts.state,
    stateText: facts.stateText,
    unread: unreadFor(t.messages, v.side),
    lastMessageAt: last ? visibleTime(last, v.side) : null,
    lastPreview: last ? chatPreview(last.text) : null,
    lastMine: last ? last.side === v.side : null,
    awayText: v.side === 'parent' ? awayText(db, t.staffId, x.today) : null,
  };
}

/* ---------- the lists ---------- */

export function filterOf(raw: string | undefined): ChatListFilter {
  if (raw === undefined || raw === '' || raw === 'all') return 'all';
  if (raw === 'unread') return 'unread';
  throw badRequest('VALIDATION_ERROR', 'Choose All or Unread.', { filter: 'Choose All or Unread.' });
}

export interface ListQuery {
  filter?: string | undefined;
  q?: string | undefined;
  page?: string | undefined;
}

/** Threads this side can see in the year of the lists: it has at least one message the side can see (a held first message hides the thread). */
export const shownThreads = (threads: readonly ChatThreadRecord[], side: ChatSide): ChatThreadRecord[] => threads.filter((t) => t.messages.some((m) => visibleToSide(m, side)));

export function listDto(x: ChatX, memo: TeachMemo, v: Viewer, mine: readonly ChatThreadRecord[], query: ListQuery, can: { start: boolean; reason: string | null }): ChatListDto {
  const filter = filterOf(query.filter);
  const rules = chatRulesOf(x.db, x.school.id);
  const year = listYearOf(x.db, x.school.id);
  const all = shownThreads(mine, v.side);
  const unread = all.reduce((n, t) => n + unreadFor(t.messages, v.side), 0);
  const rows = all
    .map((t) => ({ t, row: rowDto(x, memo, v, t) }))
    .filter(({ row }) => (filter === 'unread' ? row.unread > 0 : true))
    .filter(({ row }) => matches(query.q, row.student.name, row.other.name, ...row.guardianNames))
    .sort((a, b) => (b.row.lastMessageAt ?? 0) - (a.row.lastMessageAt ?? 0) || a.t.id.localeCompare(b.t.id));
  const p = page(query.page);
  const items = rows.slice((p - 1) * CHAT_LIST_PAGE, p * CHAT_LIST_PAGE).map((r) => r.row);
  return {
    items,
    total: rows.length,
    page: p,
    pageSize: CHAT_LIST_PAGE,
    unread,
    enabled: rules.chatOn,
    offReason: rules.chatOn ? null : CHAT_TEXTS.chatOff,
    can: { start: can.start },
    startReason: can.start ? null : can.reason,
    readOnlyReason: year && year.status !== 'current' ? CHAT_TEXTS.yearClosed : null,
    yearName: year?.name ?? null,
  };
}

export function unreadDto(x: ChatX, v: Viewer, mine: readonly ChatThreadRecord[]): ChatUnreadDto {
  const all = shownThreads(mine, v.side);
  return { unread: all.reduce((n, t) => n + unreadFor(t.messages, v.side), 0), threads: all.filter((t) => unreadFor(t.messages, v.side) > 0).length, enabled: chatRulesOf(x.db, x.school.id).chatOn };
}

/* ---------- parent: notice, list, who a chat can start with ---------- */

export function noticeDto(db: MockDb, schoolId: string, g: GuardianRecord | undefined): ChatNoticeDto {
  return { text: chatNoticeText(chatRulesOf(db, schoolId).chatOversight), accepted: !!g?.chatNoticeAt, acceptedAt: g?.chatNoticeAt ?? null };
}

export function parentListDto(x: ChatX, memo: TeachMemo, v: Viewer, children: readonly StudentRecord[], guardian: GuardianRecord | undefined, mine: readonly ChatThreadRecord[], childId: string | undefined, query: ListQuery): ParentChatListDto {
  const { db } = x;
  const rules = chatRulesOf(db, x.school.id);
  const year = listYearOf(db, x.school.id);
  if (childId !== undefined && childId !== '' && !children.some((c) => c.id === childId)) throw notFound('This child was not found.');
  const narrowed = childId ? mine.filter((t) => t.studentId === childId) : mine;
  const reason =
    children.length === 0 ? CHAT_TEXTS.noChild : !rules.chatOn ? CHAT_TEXTS.chatOff : !rules.parentsCanChat ? CHAT_TEXTS.parentsCannotStart : year && year.status !== 'current' ? CHAT_TEXTS.yearClosed : null;
  const base = listDto(x, memo, v, narrowed, query, { start: reason === null, reason });
  const total = unreadDto(x, v, mine);
  return {
    ...base,
    unread: total.unread,
    children: children.map((c) => ({ studentId: c.id, name: childName(c), divisionLabel: divisionLabelOf(db, divisionOfStudent(db, c.id, year?.id ?? '')?.id) ?? '' })),
    childId: childId || null,
    notice: noticeDto(db, x.school.id, guardian),
    emptyText: children.length === 0 ? CHAT_TEXTS.noChild : null,
  };
}

export function parentTeachersDto(x: ChatX, memo: TeachMemo, children: readonly StudentRecord[], mine: readonly ChatThreadRecord[], childId: string | undefined): ParentChatTeachersDto {
  const { db } = x;
  const rules = chatRulesOf(db, x.school.id);
  const year = listYearOf(db, x.school.id);
  if (childId && !children.some((c) => c.id === childId)) throw notFound('This child was not found.');
  const startReason = !rules.chatOn ? CHAT_TEXTS.chatOff : !rules.parentsCanChat ? CHAT_TEXTS.parentsCannotStart : year && year.status !== 'current' ? CHAT_TEXTS.yearClosed : null;
  const out: ParentChatChoiceDto[] = [];
  for (const st of children.filter((c) => !childId || c.id === childId)) {
    const d = year ? divisionOfStudent(db, st.id, year.id) : undefined;
    const list: TeacherEntry[] = year && d ? memo.of(year.id, d.id) : [];
    const sorted = [...list].sort((a, b) => rank(a) - rank(b) || staffNameOf(db, a.staffId).localeCompare(staffNameOf(db, b.staffId)));
    const teachers: ParentChatTeacherDto[] = sorted.map((e) => {
      const thread = mine.find((t) => t.studentId === st.id && t.staffId === e.staffId && t.yearId === year?.id);
      let reason: string | null = null;
      if (thread?.closed) reason = CHAT_TEXTS.closedBySchool;
      else if (!rules.chatOn) reason = CHAT_TEXTS.chatOff;
      else if (year && year.status !== 'current') reason = CHAT_TEXTS.yearClosed;
      else if (e.role === 'subject_teacher' && rules.chatWith === 'class_teacher' && !thread) reason = CHAT_TEXTS.subjectTeachersOff;
      else if (!rules.parentsCanChat && !thread) reason = CHAT_TEXTS.parentsCannotStart;
      return { staffId: e.staffId, name: staffNameOf(db, e.staffId), roleLabel: labelOfRole(db, e.role, e.subjectIds), role: e.role, threadId: thread && thread.messages.some((m) => visibleToSide(m, 'parent')) ? thread.id : null, canStart: reason === null, reason };
    });
    out.push({ student: studentDto(db, st, year?.id ?? ''), teachers });
  }
  return { children: out, enabled: rules.chatOn, canStart: startReason === null && children.length > 0, startReason: children.length === 0 ? CHAT_TEXTS.noChild : startReason };
}

const rank = (e: TeacherEntry): number => (e.role === 'class_teacher' ? 0 : e.role === 'co_class_teacher' ? 1 : 2);

/* ---------- teacher: the children I teach ---------- */

/** The divisions the teacher teaches in the year, each with the best role there. */
export function divisionsTaught(db: MockDb, memo: TeachMemo, yearId: string, schoolId: string, staffId: string): { id: string; label: string; entry: TeacherEntry }[] {
  const out: { id: string; label: string; entry: TeacherEntry }[] = [];
  for (const d of db.divisions) {
    if (d.schoolId !== schoolId || d.yearId !== yearId) continue;
    const entry = memo.entry(yearId, d.id, staffId);
    if (entry) out.push({ id: d.id, label: divisionLabelOf(db, d.id) ?? d.name, entry });
  }
  const key = (id: string): number => classIndex(db.classes.find((c) => c.id === db.divisions.find((d) => d.id === id)?.classId)?.key ?? '1');
  return out.sort((a, b) => key(a.id) - key(b.id) || a.label.localeCompare(b.label));
}

export function teacherStudentsDto(x: ChatX, memo: TeachMemo, staffId: string, mine: readonly ChatThreadRecord[], q: { divisionId?: string | undefined; q?: string | undefined; page?: string | undefined }): TeacherChatStudentsDto {
  const { db } = x;
  const rules = chatRulesOf(db, x.school.id);
  const year = listYearOf(db, x.school.id);
  const taught = year ? divisionsTaught(db, memo, year.id, x.school.id, staffId) : [];
  if (q.divisionId && !taught.some((d) => d.id === q.divisionId)) throw notFound('This division was not found.');
  const rows: TeacherChatStudentDto[] = [];
  for (const d of taught.filter((v) => !q.divisionId || v.id === q.divisionId)) {
    const enrolments = db.enrolments.filter((e) => e.yearId === year?.id && e.divisionId === d.id && (e.status === 'active' || e.status === 'detained')).sort((a, b) => (a.roll ?? 9999) - (b.roll ?? 9999));
    for (const e of enrolments) {
      const st = studentById(db, e.studentId);
      if (!st || !matches(q.q, childName(st))) continue;
      const guardians = chatGuardiansOf(db, st).map((g) => g.name);
      const thread = mine.find((t) => t.studentId === st.id && t.yearId === year?.id);
      let reason: string | null = null;
      if (thread?.closed) reason = CHAT_TEXTS.closedBySchool;
      else if (!rules.chatOn) reason = CHAT_TEXTS.chatOff;
      else if (year && year.status !== 'current') reason = CHAT_TEXTS.yearClosed;
      else if (guardians.length === 0) reason = CHAT_TEXTS.noGuardianChat;
      rows.push({
        student: studentDto(db, st, year?.id ?? ''),
        rollNo: e.roll ?? null,
        guardianNames: joinNames(guardians),
        roleLabel: labelOfRole(db, d.entry.role, d.entry.subjectIds),
        threadId: thread && thread.messages.some((m) => visibleToSide(m, 'teacher')) ? thread.id : null,
        canStart: reason === null,
        reason,
      });
    }
  }
  const p = page(q.page);
  return { items: rows.slice((p - 1) * CHAT_CHOICES_MAX, p * CHAT_CHOICES_MAX), total: rows.length, page: p, pageSize: CHAT_CHOICES_MAX, divisions: taught.map((d) => ({ id: d.id, label: d.label })), enabled: rules.chatOn };
}

/* ---------- one thread (parent and teacher) ---------- */

export function threadDto(x: ChatX, memo: TeachMemo, v: Viewer, t: ChatThreadRecord, before?: string): ChatThreadDto {
  const { db } = x;
  const rules = chatRulesOf(db, x.school.id);
  const row = rowDto(x, memo, v, t);
  const vis = visibleMessages(t, v.side);
  let end = vis.length;
  if (before !== undefined && before !== '') {
    const i = vis.findIndex((m) => m.id === before);
    if (i < 0) throw badRequest('VALIDATION_ERROR', 'This message was not found in the chat.', { before: 'This message was not found in the chat.' });
    end = i;
  }
  const start = Math.max(0, end - CHAT_MESSAGES_PAGE);
  const hasOlder = start > 0;
  const left = Math.max(0, CHAT_DAILY_LIMIT - sentToday(t.messages, v.side, x.today, dayOf));
  const guardian = v.guardianIn?.(t);
  const notice = v.side === 'parent' ? noticeDto(db, x.school.id, guardian) : null;
  let sendReason: string | null = null;
  if (row.state !== 'open') sendReason = row.stateText;
  else if (x.lock) sendReason = x.lock.message;
  else if (!rules.chatOn) sendReason = CHAT_TEXTS.chatOff;
  else if (notice && !notice.accepted) sendReason = CHAT_TEXTS.noticeFirst;
  else if (left <= 0) sendReason = CHAT_TEXTS.dailyLimit;
  return {
    ...row,
    messages: vis.slice(start, end).map((m) => messageDto(db, m, v, t)),
    hasOlder,
    olderCursor: hasOlder ? (vis[start]?.id ?? null) : null,
    can: { send: sendReason === null, report: true },
    sendReason,
    hint: inQuietHours(minuteOfDay(x.now), rules.quietFrom, rules.quietTo) ? CHAT_TEXTS.quietHeld(rules.quietTo) : CHAT_TEXTS.noNumbers,
    deskLine: v.side === 'parent' ? deskLineText(rules.chatDeskFrom, rules.chatDeskTo) : null,
    textMax: 1000,
    leftToday: left,
    notice,
  };
}

/* ---------- oversight (leaders) ---------- */

const reportsOf = (t: ChatThreadRecord): NonNullable<ChatMessageRecord['reports']> => t.messages.flatMap((m) => m.reports ?? []);
export const openReportsOf = (t: ChatThreadRecord): number => reportsOf(t).filter((r) => !r.resolved).length;

/** School days of the list year up to today, once per request. */
export function schoolDaysOf(db: MockDb, schoolId: string, today: string): string[] {
  const year = listYearOf(db, schoolId);
  if (!year) return [];
  const upTo = today > year.end ? year.end : today;
  return schoolDates(db, year, year.start, upTo);
}

export function waitingDaysOf(t: ChatThreadRecord, days: readonly string[], today: string): number | null {
  const since = waitingSinceDay(t.messages, dayOf);
  if (!since) return null;
  const n = schoolDaysAfter(since, today, days);
  return n >= CHAT_WAITING_DAYS ? n : null;
}

export function oversightRowDto(x: ChatX, memo: TeachMemo, t: ChatThreadRecord, days: readonly string[]): ChatOversightRowDto {
  const { db } = x;
  const st = studentById(db, t.studentId) as StudentRecord;
  const facts = threadFacts(db, t, memo);
  const all = [...t.messages].sort(bySent);
  const reports = reportsOf(t);
  return {
    id: t.id,
    student: studentDto(db, st, t.yearId),
    guardianNames: guardianNamesOf(db, st),
    teacher: { name: staffNameOf(db, t.staffId), roleLabel: teacherLabelOf(db, t, memo) },
    startedBy: t.startedBy,
    startedAt: t.startedAt,
    state: facts.state,
    messageCount: all.length,
    lastMessageAt: all.length > 0 ? (all[all.length - 1] as ChatMessageRecord).sentAt : null,
    openReports: reports.filter((r) => !r.resolved).length,
    reports: reports.length,
    waitingDays: facts.state === 'open' ? waitingDaysOf(t, days, x.today) : null,
  };
}

/** Threads of the list year a leader may see: inside the scope; with `reported_only`, only threads with a report, and the closed ones (CH19). */
export function overseenThreads(x: ChatX, a: LeaderAccess): ChatThreadRecord[] {
  const { db } = x;
  const year = listYearOf(db, x.school.id);
  const rules = chatRulesOf(db, x.school.id);
  if (!year) return [];
  return db.chatThreads.filter((t) => {
    if (t.schoolId !== x.school.id || t.yearId !== year.id || t.messages.length === 0) return false;
    if (!coversClass(a, classKeyOfStudent(db, t.studentId, t.yearId))) return false;
    if (rules.chatOversight === 'reported_only') return !!t.closed || reportsOf(t).length > 0;
    return true;
  });
}

/** One thread by id for a leader: inside the scope, else 404. */
export function overseenThread(x: ChatX, a: LeaderAccess, id: string | undefined): ChatThreadRecord {
  const t = x.db.chatThreads.find((v) => v.id === id && v.schoolId === x.school.id);
  if (!t || !coversClass(a, classKeyOfStudent(x.db, t.studentId, t.yearId))) throw notFound('This chat was not found.');
  return t;
}

export interface OversightQuery {
  state?: string | undefined;
  q?: string | undefined;
  classId?: string | undefined;
  page?: string | undefined;
}

export function oversightDto(x: ChatX, a: LeaderAccess, query: OversightQuery): ChatOversightDto {
  const { db } = x;
  const state = (query.state ?? '') === '' ? 'all' : query.state;
  if (!(CHAT_OVERSIGHT_FILTERS as readonly unknown[]).includes(state)) throw badRequest('VALIDATION_ERROR', 'Choose a state from the list.', { state: 'Choose a state from the list.' });
  const year = listYearOf(db, x.school.id);
  const rules = chatRulesOf(db, x.school.id);
  const memo = new TeachMemo(db, x.today);
  const scoped = year ? db.classes.filter((c) => c.schoolId === x.school.id && c.yearId === year.id && coversClass(a, c.key)).sort((p, q) => classIndex(p.key) - classIndex(q.key)) : [];
  if (query.classId && !scoped.some((c) => c.id === query.classId)) throw notFound('This class was not found.');
  const days = schoolDaysOf(db, x.school.id, x.today);
  const rows = overseenThreads(x, a).map((t) => ({ t, row: oversightRowDto(x, memo, t, days) }));
  const tiles = {
    open: rows.filter((r) => r.row.state === 'open').length,
    reported: rows.filter((r) => r.row.openReports > 0).length,
    closed: rows.filter((r) => r.row.state === 'closed').length,
    waiting: rows.filter((r) => r.row.waitingDays !== null).length,
    readOnly: rows.filter((r) => r.row.state === 'read_only').length,
  };
  const pick = (f: ChatOversightFilter, r: ChatOversightRowDto): boolean =>
    f === 'all' ? true : f === 'reported' ? r.openReports > 0 : f === 'waiting' ? r.waitingDays !== null : r.state === f;
  const filtered = rows
    .filter(({ row }) => pick(state as ChatOversightFilter, row))
    .filter(({ t }) => !query.classId || db.enrolments.find((e) => e.studentId === t.studentId && e.yearId === t.yearId)?.classId === query.classId)
    .filter(({ row }) => matches(query.q, row.student.name, row.teacher.name, ...row.guardianNames))
    .sort((p, q) => Number(q.row.openReports > 0) - Number(p.row.openReports > 0) || (q.row.waitingDays ?? 0) - (p.row.waitingDays ?? 0) || (q.row.lastMessageAt ?? 0) - (p.row.lastMessageAt ?? 0) || p.t.id.localeCompare(q.t.id));
  const p = page(query.page);
  return {
    items: filtered.slice((p - 1) * CHAT_LIST_PAGE, p * CHAT_LIST_PAGE).map((r) => r.row),
    total: filtered.length,
    page: p,
    pageSize: CHAT_LIST_PAGE,
    tiles,
    mode: rules.chatOversight,
    modeText: oversightModeText(rules.chatOversight),
    enabled: rules.chatOn,
    classes: scoped.map((c) => ({ id: c.id, label: CLASS_LABELS[c.key] })),
    can: { open: true, close: true, reopen: canReopen(a), viewLog: canReadLog(a), exportThread: canDownload(a), settings: canSeeSettings(a) },
    readOnlyReason: x.lock ? x.lock.message : year && year.status !== 'current' ? CHAT_TEXTS.yearClosed : null,
    yearName: year?.name ?? null,
  };
}

/* ---------- the access log and a reviewed thread ---------- */

export function accessEntryDto(db: MockDb, e: ChatAccessRecord): ChatAccessEntryDto {
  const t = db.chatThreads.find((v) => v.id === e.threadId);
  const st = t ? studentById(db, t.studentId) : undefined;
  return {
    id: e.id,
    threadId: e.threadId,
    threadLabel: t && st ? `${childName(st)} · ${staffNameOf(db, t.staffId)}` : 'Chat',
    person: { name: e.personName, roleLabel: e.roleLabel },
    at: e.at,
    reason: e.reason,
    action: e.action,
  };
}

export function accessLogDto(db: MockDb, schoolId: string, q: { threadId?: string | undefined; q?: string | undefined; page?: string | undefined }): ChatAccessLogDto {
  const rows = db.chatAccess
    .filter((e) => e.schoolId === schoolId && (!q.threadId || e.threadId === q.threadId))
    .map((e) => accessEntryDto(db, e))
    .filter((e) => matches(q.q, e.person.name, e.person.roleLabel, e.threadLabel, e.reason, e.action))
    .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
  const p = page(q.page);
  return { items: rows.slice((p - 1) * CHAT_LOG_PAGE, p * CHAT_LOG_PAGE), total: rows.length, page: p, pageSize: CHAT_LOG_PAGE };
}

export function reviewDto(x: ChatX, a: LeaderAccess, t: ChatThreadRecord): ChatReviewDto {
  const { db } = x;
  const memo = new TeachMemo(db, x.today);
  const days = schoolDaysOf(db, x.school.id, x.today);
  const all = [...t.messages].sort(bySent);
  const cut = all.slice(-CHAT_REVIEW_MAX_MESSAGES);
  const open = openReportsOf(t) > 0;
  const closed = !!t.closed;
  const log = db.chatAccess
    .filter((e) => e.threadId === t.id)
    .sort((p, q) => q.at - p.at || q.id.localeCompare(p.id))
    .slice(0, 20)
    .map((e) => accessEntryDto(db, e));
  const reopenOk = canReopen(a);
  return {
    thread: oversightRowDto(x, memo, t, days),
    messages: cut.map((m) => reviewMessageDto(db, m, t)),
    truncated: all.length > cut.length,
    accessLog: log,
    closed: t.closed ? { by: t.closed.byName, at: t.closed.at, reason: t.closed.reason } : null,
    can: { close: !closed, reopen: closed && reopenOk, resolve: open, exportThread: canDownload(a) },
    reasons: {
      close: closed ? CHAT_TEXTS.alreadyClosed : null,
      reopen: !closed ? CHAT_TEXTS.notClosed : reopenOk ? null : CHAT_TEXTS.onlyPrincipalVice,
      resolve: open ? null : CHAT_TEXTS.noOpenReport,
      exportThread: canDownload(a) ? null : CHAT_TEXTS.onlyPrincipalDownload,
    },
  };
}

