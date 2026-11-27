import type {
  ChatCloseInputDto,
  ChatExportInputDto,
  ChatOpenInputDto,
  ChatReopenInputDto,
  ChatReportInputDto,
  ChatResolveInputDto,
  ChatSendInputDto,
  ParentChatStartInputDto,
  TeacherChatStartInputDto,
} from '@/api/dto/chat';
import { CHAT_TEXTS, visibleToSide, type ChatSide } from '@/domain/chat';
import { guardiansOf } from '../attendanceNotify';
import { leaderAccess, teacherAccess, canReadLog, type LeaderAccess } from '../chatAccess';
import { TeachMemo, chatLock, chatRulesOf, dayOf, listYearOf, settleChats, studentById, type ChatX } from '../chatCore';
import {
  acceptNotice,
  closeThread,
  exportAccessLog,
  exportThread,
  markRead,
  openForReview,
  reopenThread,
  reportMessage,
  resolveReport,
  sendInThread,
  startParentChat,
  startTeacherChat,
  type Actor,
} from '../chatService';
import { accessLogDto, listDto, overseenThread, oversightDto, parentListDto, parentTeachersDto, teacherStudentsDto, threadDto, unreadDto, type Viewer } from '../chatViews';
import { getDb, type ChatThreadRecord, type GuardianRecord, type MockDb, type PersonRecord, type SchoolRecord, type StaffRecord, type StudentRecord } from '../db';
import { forbidden, notFound } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { caller, findSchool } from './schools';

/**
 * Flow 14a-4 routes: parent-teacher chat. The teacher's paths are under `/schools/:id/chats`, the leaders' under `/schools/:id/communication/chats`
 * and the parent's under `/parent/chats`. Fixed paths are registered before `/:tid`. A parent or student on a staff path, staff on a parent path and
 * a Trustee anywhere answer 403 `NOT_ALLOWED`; a thread the caller may not see answers 404 (same text as "missing"). Every request first settles the
 * school: held messages whose time has come are delivered and due outside notes are sent (CH11, CH13). Contract: src/api/endpoints/chat.ts.
 */

const noPage = (): never => {
  throw forbidden('NOT_ALLOWED', CHAT_TEXTS.chatNotAllowed);
};
const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;
const NOT_FOUND = 'This chat was not found.';

function xOf(db: MockDb, school: SchoolRecord, ctx: RequestCtx, today: string): ChatX {
  settleChats(db, school, ctx.now);
  return { db, school, now: ctx.now, today, lock: chatLock(db, school, ctx.now) };
}

/* ---------- staff ---------- */

interface StaffOpen {
  x: ChatX;
  person: PersonRecord;
  memo: TeachMemo;
}

function staffOpen(ctx: RequestCtx): { c: ReturnType<typeof caller>; school: SchoolRecord } {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'school') return noPage();
  const c = caller(ctx);
  return { c, school: findSchool(c, ctx.params.id) };
}

interface TeacherOpen extends StaffOpen {
  staff: StaffRecord;
  actor: Actor;
  viewer: Viewer;
}

function teacherOpen(ctx: RequestCtx): TeacherOpen {
  const { c, school } = staffOpen(ctx);
  const t = teacherAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!t) return noPage();
  const x = xOf(c.db, school, ctx, c.today);
  const viewer: Viewer = { side: 'teacher', idIn: () => t.staff.id };
  const actor: Actor = { side: 'teacher', loginId: c.person.id, idIn: () => t.staff.id, viewer };
  return { x, person: c.person, memo: new TeachMemo(c.db, c.today), staff: t.staff, actor, viewer };
}

const teacherThreads = (o: TeacherOpen): ChatThreadRecord[] => {
  const year = listYearOf(o.x.db, o.x.school.id);
  return o.x.db.chatThreads.filter((t) => t.schoolId === o.x.school.id && t.staffId === o.staff.id && t.yearId === year?.id);
};

function teacherThread(o: TeacherOpen, id: string | undefined): ChatThreadRecord {
  const t = o.x.db.chatThreads.find((v) => v.id === id && v.schoolId === o.x.school.id && v.staffId === o.staff.id);
  if (!t || !t.messages.some((m) => visibleToSide(m, 'teacher'))) throw notFound(NOT_FOUND);
  return t;
}

function teacherCan(o: TeacherOpen): { start: boolean; reason: string | null } {
  const { db, school } = o.x;
  const students = teacherStudentsDto(o.x, o.memo, o.staff.id, [], {});
  const year = listYearOf(db, school.id);
  if (!chatRulesOf(db, school.id).chatOn) return { start: false, reason: CHAT_TEXTS.chatOff };
  if (year && year.status !== 'current') return { start: false, reason: CHAT_TEXTS.yearClosed };
  if (students.total === 0) return { start: false, reason: 'You do not teach any children yet.' };
  return { start: true, reason: null };
}

const T = '/schools/:id/chats';

route('GET', T, (ctx) => {
  const o = teacherOpen(ctx);
  return listDto(o.x, o.memo, o.viewer, teacherThreads(o), { filter: q(ctx, 'filter'), q: q(ctx, 'q'), page: q(ctx, 'page') }, teacherCan(o));
});

route('GET', `${T}/unread`, (ctx) => {
  const o = teacherOpen(ctx);
  return unreadDto(o.x, o.viewer, teacherThreads(o));
});

route('GET', `${T}/students`, (ctx) => {
  const o = teacherOpen(ctx);
  return teacherStudentsDto(o.x, o.memo, o.staff.id, teacherThreads(o), { divisionId: q(ctx, 'divisionId'), q: q(ctx, 'q'), page: q(ctx, 'page') });
});

route('POST', `${T}/start`, (ctx) => {
  const o = teacherOpen(ctx);
  return startTeacherChat(o.x, o.memo, o.actor, o.staff.id, body<Partial<TeacherChatStartInputDto>>(ctx));
});

route('GET', `${T}/:tid`, (ctx) => {
  const o = teacherOpen(ctx);
  return threadDto(o.x, o.memo, o.viewer, teacherThread(o, ctx.params.tid), q(ctx, 'before'));
});

route('POST', `${T}/:tid/messages`, (ctx) => {
  const o = teacherOpen(ctx);
  return sendInThread(o.x, o.memo, o.actor, teacherThread(o, ctx.params.tid), undefined, body<Partial<ChatSendInputDto>>(ctx));
});

route('POST', `${T}/:tid/read`, (ctx) => {
  const o = teacherOpen(ctx);
  return markRead(o.x, o.actor, teacherThread(o, ctx.params.tid));
});

route('POST', `${T}/:tid/messages/:mid/report`, (ctx) => {
  const o = teacherOpen(ctx);
  return reportMessage(o.x, o.actor, teacherThread(o, ctx.params.tid), ctx.params.mid, body<Partial<ChatReportInputDto>>(ctx));
});

/* ---------- leaders ---------- */

interface LeaderOpen {
  x: ChatX;
  a: LeaderAccess;
}

function leaderOpen(ctx: RequestCtx): LeaderOpen {
  const { c, school } = staffOpen(ctx);
  const a = leaderAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!a) return noPage();
  return { x: xOf(c.db, school, ctx, c.today), a };
}

const L = '/schools/:id/communication/chats';

route('GET', L, (ctx) => {
  const o = leaderOpen(ctx);
  return oversightDto(o.x, o.a, { state: q(ctx, 'state'), q: q(ctx, 'q'), classId: q(ctx, 'classId'), page: q(ctx, 'page') });
});

route('GET', `${L}/access-log`, (ctx) => {
  const o = leaderOpen(ctx);
  if (!canReadLog(o.a)) throw forbidden('NOT_ALLOWED', CHAT_TEXTS.onlyPrincipalLog);
  return accessLogDto(o.x.db, o.x.school.id, { threadId: q(ctx, 'threadId'), q: q(ctx, 'q'), page: q(ctx, 'page') });
});

route('POST', `${L}/access-log/export`, (ctx) => {
  const o = leaderOpen(ctx);
  return exportAccessLog(o.x, o.a);
});

route('POST', `${L}/:tid/open`, (ctx) => {
  const o = leaderOpen(ctx);
  return openForReview(o.x, o.a, overseenThread(o.x, o.a, ctx.params.tid), body<Partial<ChatOpenInputDto>>(ctx));
});

route('POST', `${L}/:tid/close`, (ctx) => {
  const o = leaderOpen(ctx);
  return closeThread(o.x, o.a, overseenThread(o.x, o.a, ctx.params.tid), body<Partial<ChatCloseInputDto>>(ctx));
});

route('POST', `${L}/:tid/reopen`, (ctx) => {
  const o = leaderOpen(ctx);
  return reopenThread(o.x, o.a, overseenThread(o.x, o.a, ctx.params.tid), body<Partial<ChatReopenInputDto>>(ctx));
});

route('POST', `${L}/:tid/reports/:mid/resolve`, (ctx) => {
  const o = leaderOpen(ctx);
  return resolveReport(o.x, o.a, overseenThread(o.x, o.a, ctx.params.tid), ctx.params.mid, body<Partial<ChatResolveInputDto>>(ctx));
});

route('POST', `${L}/:tid/export`, (ctx) => {
  const o = leaderOpen(ctx);
  return exportThread(o.x, o.a, overseenThread(o.x, o.a, ctx.params.tid), body<Partial<ChatExportInputDto>>(ctx));
});

/* ---------- the parent ---------- */

interface ParentOpen {
  x: ChatX;
  mobile: string;
  loginId: string;
  memo: TeachMemo;
  /** Children the caller may chat about: a child whose guardian link is blocked ("Do not send notes") is left out (CHD12). */
  children: StudentRecord[];
  guardianOf(st: StudentRecord | undefined): GuardianRecord | undefined;
  viewer: Viewer;
  actor: Actor;
}

function parentOpen(ctx: RequestCtx): ParentOpen {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) return noPage();
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  const today = dayOf(ctx.now);
  const mobile = person.mobile;
  const guardianOf = (st: StudentRecord | undefined): GuardianRecord | undefined => (st ? guardiansOf(db, st).find((g) => g.mobile === mobile) : undefined);
  const children = childrenOfParent(db, school, mobile, a.studentId).filter((st) => {
    const g = guardianOf(st);
    return !!g && !g.notesBlocked;
  });
  const x = xOf(db, school, ctx, today);
  const side: ChatSide = 'parent';
  const idIn = (t: ChatThreadRecord): string => guardianOf(studentById(db, t.studentId))?.id ?? '';
  const viewer: Viewer = { side, idIn, guardianIn: (t) => guardianOf(studentById(db, t.studentId)) };
  const actor: Actor = { side, loginId: person.id, idIn, viewer };
  return { x, mobile, loginId: person.id, memo: new TeachMemo(db, today), children, guardianOf, viewer, actor };
}

const parentThreads = (o: ParentOpen): ChatThreadRecord[] => {
  const year = listYearOf(o.x.db, o.x.school.id);
  const ids = new Set(o.children.map((c) => c.id));
  return o.x.db.chatThreads.filter((t) => t.schoolId === o.x.school.id && ids.has(t.studentId) && t.yearId === year?.id);
};

function parentThread(o: ParentOpen, id: string | undefined): ChatThreadRecord {
  const ids = new Set(o.children.map((c) => c.id));
  const t = o.x.db.chatThreads.find((v) => v.id === id && v.schoolId === o.x.school.id && ids.has(v.studentId));
  if (!t || !t.messages.some((m) => visibleToSide(m, 'parent'))) throw notFound(NOT_FOUND);
  return t;
}

const P = '/parent/chats';

route('GET', P, (ctx) => {
  const o = parentOpen(ctx);
  const first = o.children[0];
  return parentListDto(o.x, o.memo, o.viewer, o.children, o.guardianOf(first), parentThreads(o), q(ctx, 'childId'), { filter: q(ctx, 'filter'), q: q(ctx, 'q'), page: q(ctx, 'page') });
});

route('GET', `${P}/unread`, (ctx) => {
  const o = parentOpen(ctx);
  return unreadDto(o.x, o.viewer, parentThreads(o));
});

route('GET', `${P}/teachers`, (ctx) => {
  const o = parentOpen(ctx);
  return parentTeachersDto(o.x, o.memo, o.children, parentThreads(o), q(ctx, 'childId'));
});

route('POST', `${P}/notice`, (ctx) => {
  const o = parentOpen(ctx);
  return acceptNotice(o.x, o.guardianOf(o.children[0]), o.loginId);
});

route('POST', `${P}/start`, (ctx) => {
  const o = parentOpen(ctx);
  return startParentChat(o.x, o.memo, o.actor, o.children, o.guardianOf, body<Partial<ParentChatStartInputDto>>(ctx));
});

route('GET', `${P}/:tid`, (ctx) => {
  const o = parentOpen(ctx);
  return threadDto(o.x, o.memo, o.viewer, parentThread(o, ctx.params.tid), q(ctx, 'before'));
});

route('POST', `${P}/:tid/messages`, (ctx) => {
  const o = parentOpen(ctx);
  const t = parentThread(o, ctx.params.tid);
  return sendInThread(o.x, o.memo, o.actor, t, o.guardianOf(studentById(o.x.db, t.studentId)), body<Partial<ChatSendInputDto>>(ctx));
});

route('POST', `${P}/:tid/read`, (ctx) => {
  const o = parentOpen(ctx);
  return markRead(o.x, o.actor, parentThread(o, ctx.params.tid));
});

route('POST', `${P}/:tid/messages/:mid/report`, (ctx) => {
  const o = parentOpen(ctx);
  return reportMessage(o.x, o.actor, parentThread(o, ctx.params.tid), ctx.params.mid, body<Partial<ChatReportInputDto>>(ctx));
});
