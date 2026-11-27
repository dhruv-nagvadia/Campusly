import type { AudienceType, CircularChannel, CircularInputDto, CommunicationRulesDto } from '@/api/dto/communication';
import { DEFAULT_CHAT_RULES, checkChatRules } from '@/domain/chat';
import { checkReason, checkRules } from '@/domain/communication';
import { circularAccess, canOpenList, canRunDue, canSaveRules, canSeeCredits, canSeeRules, canSeeUndelivered, canSeeCircular, composeReason, NO_LIST, audienceReason, type CirAccess } from '../circularAccess';
import { cancelCircular, circularOf, isOut, isStaffNotice, recordRead, releaseDue, remindCircular, sendCircular, withdrawCircular, type CirX } from '../circularService';
import {
  audienceCountDto,
  audienceOptionsDto,
  creditsDto,
  detailDto,
  familiesDto,
  homeDto,
  listDto,
  noticesDto,
  parentCirculars,
  parentDto,
  parentListDto,
  publicDto,
  rulesDto,
  studentCirculars,
  studentDto,
  studentListDto,
  undeliveredDto,
  unreadCsv,
} from '../circularViews';
import { releaseChatDue } from '../chatService';
import { rulesRecordOf, tokenOf } from '../communicationDelivery';
import { getDb, type CircularRecord, type MockDb, type SchoolRecord, type StudentRecord } from '../db';
import { forbidden, HttpError, notFound, badRequest } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { guardiansOf } from '../attendanceNotify';
import { schoolLock } from './academicYears';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 14a-1 routes: circulars and staff notices, communication rules, message credits, could not deliver, and the parent, student and
 * public circular pages. Contract: src/api/endpoints/communication.ts. Rules and records: circularService.ts, circularViews.ts.
 */

export interface Open {
  c: Caller;
  s: SchoolRecord;
  acc: CirAccess;
  x: CirX;
}

export function open(ctx: RequestCtx): Open {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = circularAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, s);
  return { c, s, acc, x: { db: c.db, school: s, person: c.person, acc, now: ctx.now, today: c.today } };
}

/** A read: due steps of the school are released first (R30). */
export function reading(ctx: RequestCtx): Open {
  const o = open(ctx);
  releaseDue(o.c.db, o.s, ctx.now);
  return o;
}

export function guard(o: Open): void {
  const lock = schoolLock(o.c, o.s);
  if (lock) throw forbidden(lock.code, lock.message);
}

export function listAccess(o: Open): void {
  if (!canOpenList(o.acc)) throw forbidden('NOT_ALLOWED', NO_LIST);
}

export function circularFor(o: Open, id: string | undefined): CircularRecord {
  const c = circularOf(o.c.db, o.s.id, id);
  if (!c || !canSeeCircular(o.c.db, o.acc, c)) throw notFound('This circular was not found.');
  return c;
}

/* ---------- rules and credits ---------- */

route('GET', '/schools/:id/communication/rules', (ctx) => {
  const o = open(ctx);
  if (!canSeeRules(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the office and trustees can see these settings.');
  const lock = schoolLock(o.c, o.s);
  return rulesDto(o.x, lock?.message ?? null);
});

route('PUT', '/schools/:id/communication/rules', (ctx) => {
  const o = open(ctx);
  if (!canSaveRules(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the Principal can change these settings.');
  guard(o);
  const body = (ctx.body ?? {}) as Partial<CommunicationRulesDto>;
  const fields = checkRules(body);
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  const rec = rulesRecordOf(o.c.db, o.s.id);
  const before = rec.rules;
  const chatChecked = checkChatRules({ chatOn: body.chatOn ?? before.chatOn, chatOversight: body.chatOversight ?? before.chatOversight, chatDeskFrom: body.chatDeskFrom ?? before.chatDeskFrom, chatDeskTo: body.chatDeskTo ?? before.chatDeskTo });
  if (Object.keys(chatChecked).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(chatChecked)[0] ?? 'Check the highlighted fields.', chatChecked);
  rec.rules = {
    quietFrom: body.quietFrom as string,
    quietTo: body.quietTo as string,
    parentsCanChat: !!body.parentsCanChat,
    chatWith: body.chatWith as CommunicationRulesDto['chatWith'],
    chatOn: body.chatOn ?? before.chatOn ?? DEFAULT_CHAT_RULES.chatOn,
    chatOversight: body.chatOversight ?? before.chatOversight ?? DEFAULT_CHAT_RULES.chatOversight,
    chatDeskFrom: body.chatDeskFrom ?? before.chatDeskFrom ?? DEFAULT_CHAT_RULES.chatDeskFrom,
    chatDeskTo: body.chatDeskTo ?? before.chatDeskTo ?? DEFAULT_CHAT_RULES.chatDeskTo,
    wholeSchoolRoles: [...new Set(body.wholeSchoolRoles ?? [])],
    emergencyRoles: [...new Set(body.emergencyRoles ?? [])],
    teacherApproval: !!body.teacherApproval,
    approver: body.approver as CommunicationRulesDto['approver'],
    waitMinutes: body.waitMinutes as number,
    maxReminders: body.maxReminders as number,
    reminderGapHours: body.reminderGapHours as number,
    maxAttachments: body.maxAttachments as number,
    maxFileMb: body.maxFileMb as number,
    studentFromClass: body.studentFromClass as number,
  };
  rec.saved = true;
  rec.updatedBy = o.c.person.name;
  rec.updatedAt = ctx.now;
  logEvent('communication_rules_saved', `Communication rules saved by ${o.c.person.name}`, o.c.person.id);
  return rulesDto(o.x, null);
});

route('GET', '/schools/:id/communication/credits', (ctx) => {
  const o = reading(ctx);
  if (!canSeeCredits(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the office and trustees can see message credits.');
  return creditsDto(o.x);
});

route('GET', '/schools/:id/communication/home', (ctx) => {
  const o = reading(ctx);
  return homeDto(o.x);
});

route('GET', '/schools/:id/communication/audience-options', (ctx) => {
  const o = open(ctx);
  const why = composeReason(o.acc);
  if (why) throw forbidden(o.acc.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', why);
  return audienceOptionsDto(o.x);
});

route('GET', '/schools/:id/communication/audience-count', (ctx) => {
  const o = open(ctx);
  const type = ctx.query.type as AudienceType | undefined;
  const ids = (ctx.query.ids ?? '').split(',').filter(Boolean);
  const channels = (ctx.query.channels ?? '').split(',').filter((v): v is CircularChannel => v === 'app' || v === 'whatsapp' || v === 'sms' || v === 'email');
  if (type !== 'school' && type !== 'class' && type !== 'division' && type !== 'staff') throw badRequest('VALIDATION_ERROR', 'Choose who this is for', { audience: 'Choose who this is for' });
  const why = composeReason(o.acc);
  if (why) throw forbidden('NOT_ALLOWED', why);
  const denied = audienceReason(o.c.db, o.acc, rulesRecordOf(o.c.db, o.s.id).rules, type, ids);
  if (denied) throw new HttpError(403, 'AUDIENCE_NOT_ALLOWED', denied);
  return audienceCountDto(o.x, type, ids, channels);
});

route('POST', '/schools/:id/communication/run-due', (ctx) => {
  const o = open(ctx);
  if (!canRunDue(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the Principal and the Administrative Officer can release due steps.');
  guard(o);
  const r = releaseDue(o.c.db, o.s, ctx.now);
  const chat = releaseChatDue(o.c.db, o.s, ctx.now);
  if (chat === 0) return r;
  const steps = r.steps + chat;
  const base = r.steps === 0 ? '' : r.message.replace(/\.$/, '');
  const chatText = `${chat} chat ${chat === 1 ? 'message' : 'messages'} delivered`;
  return { message: base ? `${base}, ${chatText}.` : `${chatText[0]!.toUpperCase()}${chatText.slice(1)}.`, steps };
});

route('GET', '/schools/:id/communication/undelivered', (ctx) => {
  const o = reading(ctx);
  if (!canSeeUndelivered(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the office can see families that could not be reached.');
  return undeliveredDto(o.x, ctx.query.circularId || undefined);
});

/* ---------- circulars (staff) ---------- */

route('GET', '/schools/:id/circulars', (ctx) => {
  const o = reading(ctx);
  listAccess(o);
  return listDto(o.x, { kind: ctx.query.kind, status: ctx.query.status, classId: ctx.query.classId, q: ctx.query.q, page: ctx.query.page });
});

route('POST', '/schools/:id/circulars', (ctx) => {
  const o = open(ctx);
  guard(o);
  return sendCircular(o.x, (ctx.body ?? {}) as CircularInputDto);
});

route('GET', '/schools/:id/circulars/:cid', (ctx) => {
  const o = reading(ctx);
  listAccess(o);
  return detailDto(o.x, circularFor(o, ctx.params.cid));
});

route('PUT', '/schools/:id/circulars/:cid', (ctx) => {
  const o = open(ctx);
  guard(o);
  const c = circularFor(o, ctx.params.cid);
  if (c.status !== 'returned' || c.senderPersonId !== o.c.person.id) throw new HttpError(409, 'NOT_EDITABLE', 'Only the writer can edit a circular that was returned.');
  return sendCircular(o.x, (ctx.body ?? {}) as CircularInputDto, c);
});

route('POST', '/schools/:id/circulars/:cid/cancel', (ctx) => {
  const o = open(ctx);
  guard(o);
  cancelCircular(o.x, circularFor(o, ctx.params.cid));
  return { message: 'The circular was drawn back.' };
});

route('POST', '/schools/:id/circulars/:cid/withdraw', (ctx) => {
  const o = open(ctx);
  guard(o);
  const c = circularFor(o, ctx.params.cid);
  const reason = String(((ctx.body ?? {}) as { reason?: unknown }).reason ?? '');
  const err = checkReason(reason);
  if (err) throw badRequest('VALIDATION_ERROR', err, { reason: err });
  withdrawCircular(o.x, c, reason);
  return { message: 'The circular was withdrawn.' };
});

route('POST', '/schools/:id/circulars/:cid/remind', (ctx) => {
  const o = open(ctx);
  guard(o);
  return remindCircular(o.x, circularFor(o, ctx.params.cid));
});

route('GET', '/schools/:id/circulars/:cid/families', (ctx) => {
  const o = reading(ctx);
  const c = circularFor(o, ctx.params.cid);
  if (!isOut(c) || isStaffNotice(c)) throw notFound('This circular has no family list.');
  return familiesDto(o.x, c, ctx.query.state || undefined, ctx.query.page);
});

route('POST', '/schools/:id/circulars/:cid/families/download', (ctx) => {
  const o = open(ctx);
  const c = circularFor(o, ctx.params.cid);
  if (!isOut(c) || isStaffNotice(c)) throw notFound('This circular has no family list.');
  const file = unreadCsv(o.x, c);
  logEvent('circular_unread_downloaded', `${c.number} by ${o.c.person.name}`, o.c.person.id);
  return file;
});

/* ---------- staff notices ---------- */

route('GET', '/schools/:id/notices', (ctx) => {
  const o = reading(ctx);
  return noticesDto(o.x);
});

route('POST', '/schools/:id/notices/:cid/read', (ctx) => {
  const o = open(ctx);
  const c = o.c.db.circulars.find((v) => v.id === ctx.params.cid && v.schoolId === o.s.id && isStaffNotice(v));
  if (!c || !o.acc.staffId || !c.staffIds.includes(o.acc.staffId)) throw notFound('This notice was not found.');
  if (c.status === 'sent') recordRead(o.c.db, c, { staffId: o.acc.staffId, channel: 'app', at: ctx.now });
  return { ok: true as const };
});

/* ---------- the parent ---------- */

export interface ParentCtx {
  db: MockDb;
  school: SchoolRecord;
  children: StudentRecord[];
  mobile: string;
  now: number;
}

export function parentOpen(ctx: RequestCtx): ParentCtx {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  releaseDue(db, school, ctx.now);
  return { db, school, children: childrenOfParent(db, school, person.mobile, a.studentId), mobile: person.mobile, now: ctx.now };
}

/** Opening a circular marks the family read, once (R18). A circular for another family answers 404 (R44). */
export function parentCircular(p: ParentCtx, id: string | undefined): CircularRecord {
  const c = parentCirculars(p.db, p.school, p.children).find((v) => v.id === id);
  if (!c) throw notFound('This circular was not found.');
  return c;
}

export function markFamilyRead(p: ParentCtx, c: CircularRecord): void {
  if (c.status !== 'sent') return;
  for (const st of p.children) {
    if (!c.familyIds.includes(st.familyId)) continue;
    const g = guardiansOf(p.db, st).find((v) => v.mobile === p.mobile);
    recordRead(p.db, c, { familyId: st.familyId, guardianId: g?.id, channel: 'app', at: p.now });
  }
}

route('GET', '/parent/circulars', (ctx) => {
  const p = parentOpen(ctx);
  return parentListDto(p.db, p.school, p.children);
});

route('GET', '/parent/circulars/:cid', (ctx) => {
  const p = parentOpen(ctx);
  const c = parentCircular(p, ctx.params.cid);
  markFamilyRead(p, c);
  return parentDto(p.db, c, p.children);
});

route('POST', '/parent/circulars/:cid/read', (ctx) => {
  const p = parentOpen(ctx);
  markFamilyRead(p, parentCircular(p, ctx.params.cid));
  return { ok: true as const };
});

/* ---------- the student (no read receipt) ---------- */

function studentOpen(ctx: RequestCtx): { db: MockDb; school: SchoolRecord; student: StudentRecord } {
  const { session } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'student' || !a.schoolId || !a.studentId) throw forbidden('NOT_STUDENT', 'Open a Student workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId);
  const student = db.students.find((s) => s.id === a.studentId && s.schoolId === a.schoolId);
  if (!school || !student) throw notFound('This student was not found.');
  releaseDue(db, school, ctx.now);
  return { db, school, student };
}

route('GET', '/student/notices', (ctx) => {
  const s = studentOpen(ctx);
  return studentListDto(s.db, s.school, s.student);
});

route('GET', '/student/notices/:cid', (ctx) => {
  const s = studentOpen(ctx);
  const offered = studentListDto(s.db, s.school, s.student);
  const c = offered.offered ? studentCirculars(s.db, s.school, s.student).find((v) => v.id === ctx.params.cid) : undefined;
  if (!c) throw notFound('This notice was not found.');
  return studentDto(c);
});

/* ---------- the public link ---------- */

route('GET', '/public/circulars/:token', (ctx) => {
  const db = getDb();
  const token = ctx.params.token ?? '';
  const d = token.length === 24 ? db.circularDeliveries.find((v) => tokenOf(v.circularId, v.guardianId) === token) : undefined;
  const c = d ? db.circulars.find((v) => v.id === d.circularId) : undefined;
  if (!d || !c || !isOut(c)) throw notFound('This link is not valid.');
  if (c.status === 'sent') recordRead(db, c, { familyId: d.familyId, guardianId: d.guardianId, channel: d.channel, at: ctx.now });
  return publicDto(db, c);
});
