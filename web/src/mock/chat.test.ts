import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChatAccessLogDto,
  ChatListDto,
  ChatNoticeResultDto,
  ChatOversightDto,
  ChatReadResultDto,
  ChatReportResultDto,
  ChatResolveResultDto,
  ChatReviewDto,
  ChatSendResultDto,
  ChatStartResultDto,
  ChatStateResultDto,
  ChatThreadDto,
  ChatUnreadDto,
  ParentChatListDto,
  ParentChatTeachersDto,
  TeacherChatStudentsDto,
} from '@/api/dto/chat';
import type { CommunicationRulesResultDto, RunDueResultDto } from '@/api/dto/communication';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { CHAT_DAILY_LIMIT, CHAT_TEXTS } from '@/domain/chat';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import { creditsRecOf } from './communicationDelivery';
import type { ChatThreadRecord, GuardianRecord } from './db';
import { DB_VERSION } from './seed';
import { anjali, call, code, details, fields, kiran, message, ok, owner, rid, rohan, signIn, status, sunil, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 14a-4 backend: parent-teacher chat (a18 parent, a19 teacher, a20 oversight). The clock is fixed on Wednesday 21 Oct 2026, 10:00 school time.
 * The seed of Demo School Bopal has five threads: (1) Nirav Sharma and Harsh Waghela (class teacher of 2-A) about Aarav, eight messages, the last two
 * from the teacher unread; (2) Aarav and Ishita Goswami (subject teacher), one unread message; (3) a Class 7 family with one reported message, opened
 * by the Principal and the Coordinator; (4) a thread closed by the Principal (Class 6); (5) a Class 4 family: the first message waits for a reply
 * (3 school days) and the last message is held for the quiet hours until 07:00 on 22 Oct.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const T = '/schools/sch_bop/chats';
const L = '/schools/sch_bop/communication/chats';
const P = '/parent/chats';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

const jump = (date: string, time: string): void => {
  vi.setSystemTime(new Date(`${date}T${time}:00+05:30`));
  for (const s of getDb().sessions) if (s.status === 'active') s.idleExpiresAt = Date.now() + 3_600_000;
};

const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const niravStudent = () => signIn('9825070001', (w) => w.roleKey === 'student');
const sejal = () => signIn('9825070002', (w) => w.roleKey === 'parent');
const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant' && w.school?.id === 'sch_bop');
const harsh = () => teacherOf('BOP-0028');
const ishita = () => teacherOf('BOP-0029');

/* ---------- data ---------- */

const thread = (n: number): ChatThreadRecord => getDb().chatThreads.find((t) => t.id === `cht_seed_0${n}`)!;
const guardianNirav = (): GuardianRecord => getDb().guardians.find((g) => g.mobile === '9825070001')!;
const student = (first: string, last: string) => getDb().students.find((s) => s.schoolId === 'sch_bop' && s.firstName === first && s.lastName === last)!;
const aarav = () => student('Aarav', 'Sharma');
const om = () => student('Om', 'Sharma');
const school = () => getDb().schools.find((s) => s.id === 'sch_bop')!;
const rulesOfSchool = () => getDb().communicationRules.find((r) => r.schoolId === 'sch_bop')!.rules;
const staffOf = (code: string) => getDb().staff.find((s) => s.id === code)!;
const outboxHas = (text: string): number => getDb().outbox.filter((m) => m.body.includes(text)).length;

/* ---------- calls ---------- */

const get = <D>(url: string, t: string | undefined, params?: Record<string, string>) => call('GET', url, t, undefined, params).then((r) => ok<D>(r));
const post = <D>(url: string, t: string | undefined, body?: unknown) => call('POST', url, t, body ?? {}).then((r) => ok<D>(r));

const teacherList = (t: string, p?: Record<string, string>) => get<ChatListDto>(T, t, p);
const parentList = (t: string, p?: Record<string, string>) => get<ParentChatListDto>(P, t, p);
const tThread = (t: string, id: string, p?: Record<string, string>) => get<ChatThreadDto>(`${T}/${id}`, t, p);
const pThread = (t: string, id: string, p?: Record<string, string>) => get<ChatThreadDto>(`${P}/${id}`, t, p);
const oversight = (t: string, p?: Record<string, string>) => get<ChatOversightDto>(L, t, p);

const tSendRes = (t: string, id: string, text: string, over: Record<string, unknown> = {}) => call('POST', `${T}/${id}/messages`, t, { text, clientRequestId: rid(), ...over });
const pSendRes = (t: string, id: string, text: string, over: Record<string, unknown> = {}) => call('POST', `${P}/${id}/messages`, t, { text, clientRequestId: rid(), ...over });
const pStartRes = (t: string, studentId: string, staffId: string, text: string, over: Record<string, unknown> = {}) => call('POST', `${P}/start`, t, { studentId, staffId, text, clientRequestId: rid(), ...over });
const tStartRes = (t: string, studentId: string, text: string, over: Record<string, unknown> = {}) => call('POST', `${T}/start`, t, { studentId, text, clientRequestId: rid(), ...over });
const acceptNotice = (t: string) => post<ChatNoticeResultDto>(`${P}/notice`, t);
const openRes = (t: string, id: string, reason?: string) => call('POST', `${L}/${id}/open`, t, reason === undefined ? {} : { reason });
const open = (t: string, id: string, reason?: string) => openRes(t, id, reason).then((r) => ok<ChatReviewDto>(r));
const closeRes = (t: string, id: string, reason = 'Repeated messages about a fee matter.', over: Record<string, unknown> = {}) => call('POST', `${L}/${id}/close`, t, { reason, clientRequestId: rid(), ...over });
const reopenRes = (t: string, id: string, reason = 'The family met the office.', over: Record<string, unknown> = {}) => call('POST', `${L}/${id}/reopen`, t, { reason, clientRequestId: rid(), ...over });
const resolveRes = (t: string, id: string, mid: string, note?: string) => call('POST', `${L}/${id}/reports/${mid}/resolve`, t, note === undefined ? {} : { note });
const exportRes = (t: string, id: string, reason = 'A dispute with the family.') => call('POST', `${L}/${id}/export`, t, { reason });

/** Opens the family's notice for Nirav: needed before the first message of the demo parent. */
async function niravReady(): Promise<string> {
  const t = await nirav();
  await acceptNotice(t);
  return t;
}

const maxText = 'a'.repeat(1001);

/* ================================================================== */

describe('the seed (DB version 37)', () => {
  it('is DB version 37 with five threads and a small number of messages', () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(37);
    const db = getDb();
    expect(db.chatThreads).toHaveLength(5);
    expect(db.chatThreads.reduce((n, t) => n + t.messages.length, 0)).toBeLessThanOrEqual(60);
    expect(db.chatAccess).toHaveLength(3);
    expect(new Set(db.chatThreads.map((t) => [t.schoolId, t.yearId, t.studentId, t.staffId].join('|'))).size).toBe(5);
  });
  it('has Nirav and the class teacher with eight messages, the last two unread by the parent', () => {
    const t = thread(1);
    expect(t.messages).toHaveLength(8);
    expect(t.teacherRole).toBe('class_teacher');
    expect(t.messages.slice(-2).every((m) => m.side === 'teacher' && m.readAt === undefined)).toBe(true);
    expect(t.messages.slice(0, 6).every((m) => m.readAt !== undefined)).toBe(true);
  });
  it('has a thread started by a subject teacher, a reported message, a closed thread and a held message', () => {
    expect(thread(2).startedBy).toBe('teacher');
    expect(thread(2).teacherRole).toBe('subject_teacher');
    expect(thread(3).messages.some((m) => (m.reports ?? []).some((r) => !r.resolved && r.side === 'parent'))).toBe(true);
    expect(thread(4).closed?.reason).toContain('office');
    const held = thread(5).messages[1]!;
    expect(held.heldUntil).toBe(new Date('2026-10-22T07:00:00+05:30').getTime());
    expect(held.deliveredAt).toBeUndefined();
  });
  it('has Nirav Sharma with no accepted notice and chat on', () => {
    expect(guardianNirav().chatNoticeAt).toBeUndefined();
    expect(rulesOfSchool().chatOn ?? true).toBe(true);
  });
});

describe('who may use chat', () => {
  it('lets only a teacher use the teacher routes', async () => {
    for (const t of [await kiran(), await vice(), await anjali(), await sunil(), await rohan(), await accountant(), await owner(), await viewOnlyTrustee(), await nirav(), await niravStudent()]) {
      const r = await call('GET', T, t);
      expect([status(r), code(r)]).toEqual([403, 'NOT_ALLOWED']);
      expect(message(r)).toBe('You cannot see this page.');
    }
  });
  it('lets only the four oversight roles use the oversight routes', async () => {
    for (const t of [await kiran(), await vice(), await anjali(), await sunil()]) expect(status(await call('GET', L, t))).toBe(200);
    for (const t of [await harsh(), await rohan(), await accountant(), await owner(), await viewOnlyTrustee(), await nirav(), await niravStudent()]) {
      const r = await call('GET', L, t);
      expect([status(r), code(r)]).toEqual([403, 'NOT_ALLOWED']);
    }
  });
  it('lets only a parent use the parent routes', async () => {
    for (const t of [await kiran(), await harsh(), await rohan(), await owner(), await niravStudent()]) {
      const r = await call('GET', P, t);
      expect([status(r), code(r)]).toEqual([403, 'NOT_ALLOWED']);
    }
    expect(status(await call('GET', P, await nirav()))).toBe(200);
  });
  it('gives the Trustees and the Administrative Officer no chat on any write either', async () => {
    for (const t of [await owner(), await rohan()]) {
      expect(code(await call('POST', `${T}/start`, t, { studentId: aarav().id, text: 'Hello', clientRequestId: rid() }))).toBe('NOT_ALLOWED');
      expect(code(await call('POST', `${L}/${thread(3).id}/open`, t, { reason: 'Checking this chat' }))).toBe('NOT_ALLOWED');
    }
  });
  it('answers 401 without a token', async () => {
    expect(status(await call('GET', P, undefined))).toBe(401);
    expect(status(await call('GET', T, undefined))).toBe(401);
  });
  it('lets a Coordinator without a leader record see nothing', async () => {
    const db = getDb();
    const person = db.people.find((p) => p.mobile === '9825030006')!;
    db.leaders = db.leaders.filter((l) => l.personId !== person.id);
    expect(code(await call('GET', L, await anjali()))).toBe('NOT_ALLOWED');
  });
});

describe('the parent list and the unread count (a18)', () => {
  it('lists the two threads Nirav can see with the unread numbers and the notice not accepted', async () => {
    const l = await parentList(await nirav());
    expect(l.items.map((i) => i.id).sort()).toEqual([thread(1).id, thread(2).id].sort());
    expect(l.unread).toBe(3);
    expect(l.children.map((c) => c.name)).toEqual(['Aarav Bhavesh Sharma', 'Om Rajesh Sharma']);
    expect(l.notice.accepted).toBe(false);
    expect(l.notice.text).toContain('Each time a leader opens a chat it is recorded.');
    expect(l.enabled).toBe(true);
    expect(l.offReason).toBeNull();
    expect(l.can.start).toBe(true);
    expect(l.startReason).toBeNull();
    expect(l.yearName).toBeTruthy();
    expect(l.readOnlyReason).toBeNull();
    expect(l.emptyText).toBeNull();
  });
  it('orders the rows by the last message and shows "You:" state, preview and the teacher with the role', async () => {
    const l = await parentList(await nirav());
    const one = l.items.find((i) => i.id === thread(1).id)!;
    expect(one.other).toEqual({ name: 'Harsh Waghela', roleLabel: 'Class teacher' });
    expect(one.unread).toBe(2);
    expect(one.lastMine).toBe(false);
    expect(one.lastPreview).toContain('geometry box');
    expect(one.student.name).toBe('Aarav Bhavesh Sharma');
    expect(one.student.divisionLabel).toBe('2-A');
    expect(one.guardianNames).toEqual([]);
    expect(one.state).toBe('open');
    expect(one.stateText).toBeNull();
    const two = l.items.find((i) => i.id === thread(2).id)!;
    expect(two.other.roleLabel).toMatch(/teacher$/);
    expect(two.other.roleLabel).not.toBe('Class teacher');
    expect(l.items[0]!.lastMessageAt!).toBeGreaterThanOrEqual(l.items[1]!.lastMessageAt!);
  });
  it('filters unread and narrows by child', async () => {
    const t = await nirav();
    expect((await parentList(t, { filter: 'unread' })).items).toHaveLength(2);
    expect((await parentList(t, { childId: aarav().id })).items).toHaveLength(2);
    expect((await parentList(t, { childId: om().id })).items).toHaveLength(0);
    expect((await parentList(t, { childId: om().id })).unread).toBe(3);
    expect((await parentList(t, { q: 'harsh' })).items).toHaveLength(1);
  });
  it('refuses a bad filter with 400 and a child of another family with 404', async () => {
    const t = await nirav();
    const bad = await call('GET', P, t, undefined, { filter: 'new' });
    expect([status(bad), code(bad)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(bad).filter).toBeTruthy();
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId)!;
    const r = await call('GET', P, t, undefined, { childId: other.id });
    expect([status(r), code(r)]).toEqual([404, 'NOT_FOUND']);
  });
  it('shows another parent an empty list and the empty text when no child is linked', async () => {
    const l = await parentList(await sejal());
    expect(l.items).toEqual([]);
    expect(l.unread).toBe(0);
    expect(l.children.length).toBeGreaterThan(0);
    const db = getDb();
    for (const g of db.guardians.filter((v) => v.mobile === '9825070002')) g.notesBlocked = { reason: 'Written request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    const none = await parentList(await sejal());
    expect(none.children).toEqual([]);
    expect(none.emptyText).toBe('No child is linked to this mobile number. Ask the school office.');
    expect(none.can.start).toBe(false);
  });
  it('answers the unread count', async () => {
    expect(await get<ChatUnreadDto>(`${P}/unread`, await nirav())).toEqual({ unread: 3, threads: 2, enabled: true });
    expect(await get<ChatUnreadDto>(`${P}/unread`, await sejal())).toEqual({ unread: 0, threads: 0, enabled: true });
  });
});

describe('who a parent can write to', () => {
  it('lists the class teacher and the subject teachers of each child with the existing thread', async () => {
    const r = await get<ParentChatTeachersDto>(`${P}/teachers`, await nirav());
    expect(r.children.map((c) => c.student.name)).toEqual(['Aarav Bhavesh Sharma', 'Om Rajesh Sharma']);
    const a = r.children[0]!.teachers;
    expect(a[0]).toMatchObject({ name: 'Harsh Waghela', role: 'class_teacher', roleLabel: 'Class teacher', threadId: thread(1).id, canStart: true, reason: null });
    expect(a.some((x) => x.role === 'subject_teacher' && x.staffId === 'BOP-0029' && x.threadId === thread(2).id)).toBe(true);
    expect(r.children[1]!.teachers.every((x) => x.threadId === null)).toBe(true);
    expect(r.canStart).toBe(true);
    expect(r.enabled).toBe(true);
  });
  it('switches subject teachers off with a reason when the school allows the class teacher only', async () => {
    rulesOfSchool().chatWith = 'class_teacher';
    const r = await get<ParentChatTeachersDto>(`${P}/teachers`, await nirav(), { childId: om().id });
    const list = r.children[0]!.teachers;
    expect(list.find((x) => x.role === 'class_teacher')!.canStart).toBe(true);
    const subject = list.find((x) => x.role === 'subject_teacher')!;
    expect(subject.canStart).toBe(false);
    expect(subject.reason).toBe('Chat with subject teachers is switched off by the school.');
  });
  it('shows the reason when parents cannot start and when chat is off', async () => {
    rulesOfSchool().parentsCanChat = false;
    const a = await get<ParentChatTeachersDto>(`${P}/teachers`, await nirav(), { childId: om().id });
    expect(a.canStart).toBe(false);
    expect(a.startReason).toBe(CHAT_TEXTS.parentsCannotStart);
    expect(a.children[0]!.teachers[0]!.reason).toBe(CHAT_TEXTS.parentsCannotStart);
    rulesOfSchool().chatOn = false;
    const b = await get<ParentChatTeachersDto>(`${P}/teachers`, await nirav());
    expect(b.enabled).toBe(false);
    expect(b.startReason).toBe(CHAT_TEXTS.chatOff);
  });
  it('answers 404 for a child of another family', async () => {
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId)!;
    expect(status(await call('GET', `${P}/teachers`, await nirav(), undefined, { childId: other.id }))).toBe(404);
  });
});

describe('one thread (parent)', () => {
  it('shows the messages oldest first with own messages marked, ticks and the report control', async () => {
    const d = await pThread(await nirav(), thread(1).id);
    expect(d.messages).toHaveLength(8);
    expect(d.messages.map((m) => m.sentAt)).toEqual([...d.messages.map((m) => m.sentAt)].sort((a, b) => a - b));
    expect(d.messages[0]).toMatchObject({ side: 'parent', mine: true, senderName: 'Nirav Sharma', state: 'read', canReport: false, reported: false });
    expect(d.messages[0]!.readAt).not.toBeNull();
    expect(d.messages[6]).toMatchObject({ side: 'teacher', mine: false, senderName: 'Harsh Waghela', state: 'delivered', canReport: true, readAt: null });
    expect(d.hasOlder).toBe(false);
    expect(d.olderCursor).toBeNull();
    expect(d.can.report).toBe(true);
    expect(d.textMax).toBe(1000);
    expect(d.leftToday).toBe(CHAT_DAILY_LIMIT);
  });
  it('shows the notice before the first message and the lines under the box', async () => {
    const d = await pThread(await nirav(), thread(1).id);
    expect(d.can.send).toBe(false);
    expect(d.sendReason).toBe(CHAT_TEXTS.noticeFirst);
    expect(d.notice?.accepted).toBe(false);
    expect(d.hint).toBe('Phone numbers are never shared.');
    expect(d.deskLine).toBe('Teachers usually reply on school days between 08:00 and 16:00.');
  });
  it('does not mark anything read when the thread is opened, and marks the other side read on request', async () => {
    const t = await nirav();
    await pThread(t, thread(1).id);
    expect((await get<ChatUnreadDto>(`${P}/unread`, t)).unread).toBe(3);
    expect(await post<ChatReadResultDto>(`${P}/${thread(1).id}/read`, t)).toEqual({ read: 2 });
    expect((await get<ChatUnreadDto>(`${P}/unread`, t)).unread).toBe(1);
    expect(await post<ChatReadResultDto>(`${P}/${thread(1).id}/read`, t)).toEqual({ read: 0 });
    const teacher = await tThread(await harsh(), thread(1).id);
    expect(teacher.messages[6]!.readAt).not.toBeNull();
  });
  it('answers 404 for another family\'s thread, a missing one and a thread with only held messages of the other side', async () => {
    const t = await nirav();
    for (const id of [thread(3).id, thread(4).id, thread(5).id, 'cht_nothing']) expect(status(await call('GET', `${P}/${id}`, t))).toBe(404);
    expect(code(await call('GET', `${P}/${thread(3).id}`, t))).toBe('NOT_FOUND');
    expect(status(await call('POST', `${P}/${thread(3).id}/read`, t))).toBe(404);
  });
  it('pages old messages with a cursor', async () => {
    const t = await nirav();
    const rec = thread(1);
    const base = rec.messages[7]!.sentAt;
    for (let i = 0; i < 60; i++) rec.messages.push({ id: `chm_x_${String(i).padStart(3, '0')}`, side: i % 2 ? 'teacher' : 'parent', personId: i % 2 ? rec.staffId : guardianNirav().id, text: `m${i}`, sentAt: base + (i + 1) * 1000, deliveredAt: base + (i + 1) * 1000, requestId: `x${i}` });
    const first = await pThread(t, rec.id);
    expect(first.messages).toHaveLength(50);
    expect(first.hasOlder).toBe(true);
    expect(first.olderCursor).toBe(first.messages[0]!.id);
    const older = await pThread(t, rec.id, { before: first.olderCursor! });
    expect(older.messages).toHaveLength(18);
    expect(older.hasOlder).toBe(false);
    const bad = await call('GET', `${P}/${rec.id}`, t, undefined, { before: 'chm_nothing' });
    expect([status(bad), code(bad)]).toEqual([400, 'VALIDATION_ERROR']);
  });
  it('shows an away line when the teacher has approved leave today', async () => {
    const db = getDb();
    const staff = staffOf('BOP-0028');
    const leave = db.leaveApplications[0]!;
    db.leaveApplications.push({ ...leave, id: 'lv_x', staffId: staff.id, staffPersonId: staff.personId, status: 'Approved', from: '2026-10-20', to: '2026-10-25' });
    const l = await parentList(await nirav());
    expect(l.items.find((i) => i.id === thread(1).id)!.awayText).toBe('Harsh Waghela is on leave until 25 Oct.');
    expect(l.items.find((i) => i.id === thread(2).id)!.awayText).toBeNull();
  });
});

describe('the first-use notice (CH23)', () => {
  it('stores the time once and answers the same time again', async () => {
    const t = await nirav();
    const a = await acceptNotice(t);
    expect(a.notice.accepted).toBe(true);
    expect(a.notice.acceptedAt).toBe(NOW.getTime());
    expect(guardianNirav().chatNoticeAt).toBe(NOW.getTime());
    jump('2026-10-21', '11:00');
    expect((await acceptNotice(t)).notice.acceptedAt).toBe(NOW.getTime());
  });
  it('is read in the list and the thread after accepting', async () => {
    const t = await niravReady();
    expect((await parentList(t)).notice.accepted).toBe(true);
    const d = await pThread(t, thread(1).id);
    expect(d.notice?.accepted).toBe(true);
    expect(d.can.send).toBe(true);
    expect(d.sendReason).toBeNull();
  });
  it('names the reading rule that the school chose', async () => {
    rulesOfSchool().chatOversight = 'reported_only';
    const l = await parentList(await nirav());
    expect(l.notice.text).toContain('only if a message in it is reported');
    expect(l.notice.text).not.toContain('Each time a leader opens');
    expect(l.notice.text).toContain('kept as school records');
  });
  it('needs no acceptance from a teacher', async () => {
    const d = await tThread(await harsh(), thread(1).id);
    expect(d.notice).toBeNull();
    expect(d.can.send).toBe(true);
    expect(d.deskLine).toBeNull();
  });
});

describe('a parent writes (CH2, CH8, CH9, CH10)', () => {
  it('needs the notice accepted first', async () => {
    const t = await nirav();
    const a = await pSendRes(t, thread(1).id, 'Thank you.');
    expect([status(a), code(a), message(a)]).toEqual([409, 'NOTICE_NOT_ACCEPTED', 'Read and accept the chat notice before you write.']);
    const b = await pStartRes(t, om().id, 'BOP-0028', 'Hello ma\'am');
    expect(code(b)).toBe('NOTICE_NOT_ACCEPTED');
  });
  it('sends a reply into an open thread', async () => {
    const t = await niravReady();
    const r = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, '  Thank you, sir.\nWe will bring it.  '));
    expect(r.message).toMatchObject({ text: 'Thank you, sir.\nWe will bring it.', mine: true, side: 'parent', state: 'delivered', senderName: 'Nirav Sharma' });
    expect(r.heldUntil).toBeNull();
    expect(r.notice).toBe('Message sent.');
    expect(r.leftToday).toBe(CHAT_DAILY_LIMIT - 1);
    expect(r.duplicate).toBe(false);
    expect(thread(1).messages).toHaveLength(9);
    const teacher = await tThread(await harsh(), thread(1).id);
    expect(teacher.messages[8]).toMatchObject({ text: 'Thank you, sir.\nWe will bring it.', mine: false, state: 'delivered' });
    expect((await teacherList(await harsh())).items.find((i) => i.id === thread(1).id)!.unread).toBe(1);
  });
  it('refuses an empty text, a long text and a phone number with field errors', async () => {
    const t = await niravReady();
    const empty = await pSendRes(t, thread(1).id, '   ');
    expect([status(empty), code(empty), fields(empty).text]).toEqual([400, 'VALIDATION_ERROR', 'Write a message']);
    const long = await pSendRes(t, thread(1).id, maxText);
    expect([status(long), code(long), fields(long).text]).toEqual([400, 'VALIDATION_ERROR', CHAT_TEXTS.messageTooLong]);
    for (const text of ['Call me 98765 43210', 'my number is +91 9876543210', 'ring 09876543210']) {
      const r = await pSendRes(t, thread(1).id, text);
      expect([status(r), code(r), fields(r).text]).toEqual([400, 'PHONE_NUMBER_NOT_ALLOWED', 'Phone numbers cannot be sent in chat. Ask the school office to arrange a call.']);
    }
    expect(thread(1).messages).toHaveLength(8);
    expect(status(await pSendRes(t, thread(1).id, 'Receipt 20261234567890 is attached to the fee page.'))).toBe(200);
  });
  it('saves the same clientRequestId once', async () => {
    const t = await niravReady();
    const key = rid();
    const a = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'One message', { clientRequestId: key }));
    const b = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'One message', { clientRequestId: key }));
    expect(a.duplicate).toBe(false);
    expect(b.duplicate).toBe(true);
    expect(b.message.id).toBe(a.message.id);
    expect(thread(1).messages).toHaveLength(9);
  });
  it('stops at 40 messages in one thread in one day with DAILY_LIMIT, and counts down', async () => {
    const t = await niravReady();
    let last!: ChatSendResultDto;
    for (let i = 0; i < CHAT_DAILY_LIMIT; i++) last = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, `Message ${i + 1}`));
    expect(last.leftToday).toBe(0);
    const r = await pSendRes(t, thread(1).id, 'One too many');
    expect([status(r), code(r), message(r)]).toEqual([429, 'DAILY_LIMIT', "You have reached today's limit for this chat. You can write again tomorrow."]);
    expect(details(r).limit).toBe(40);
    const d = await pThread(t, thread(1).id);
    expect(d.can.send).toBe(false);
    expect(d.sendReason).toBe(CHAT_TEXTS.dailyLimit);
    expect(d.leftToday).toBe(0);
    jump('2026-10-22', '09:00');
    expect(status(await pSendRes(t, thread(1).id, 'A new day'))).toBe(200);
  });
});

describe('a parent starts a chat (CH1, CH2, R33)', () => {
  it('starts a new thread with a teacher of the child and shows it to both sides', async () => {
    const t = await niravReady();
    const r = await ok<ChatStartResultDto>(await pStartRes(t, om().id, 'BOP-0028', 'Good morning sir. Om has a dentist visit on Friday.'));
    expect(r.created).toBe(true);
    expect(r.thread.student.name).toBe('Om Rajesh Sharma');
    expect(r.thread.other).toEqual({ name: 'Harsh Waghela', roleLabel: 'Class teacher' });
    expect(r.thread.messages).toHaveLength(1);
    expect(getDb().chatThreads).toHaveLength(6);
    const rec = getDb().chatThreads.find((x) => x.id === r.thread.id)!;
    expect(rec).toMatchObject({ studentId: om().id, staffId: 'BOP-0028', startedBy: 'parent', teacherRole: 'class_teacher' });
    const teacher = await teacherList(await harsh());
    expect(teacher.items).toHaveLength(2);
    expect(teacher.items.find((i) => i.id === rec.id)).toMatchObject({ unread: 1, guardianNames: ['Nirav Sharma', 'Jyoti Rathod'] });
  });
  it('writes into the thread that exists for the same child and teacher', async () => {
    const t = await niravReady();
    const r = await ok<ChatStartResultDto>(await pStartRes(t, aarav().id, 'BOP-0028', 'One more thing about the test.'));
    expect(r.created).toBe(false);
    expect(r.thread.id).toBe(thread(1).id);
    expect(thread(1).messages).toHaveLength(9);
    expect(getDb().chatThreads).toHaveLength(5);
  });
  it('keeps two children with one teacher in two threads', async () => {
    const t = await niravReady();
    const a = await ok<ChatStartResultDto>(await pStartRes(t, om().id, 'BOP-0028', 'About Om.'));
    expect(a.thread.id).not.toBe(thread(1).id);
  });
  it('starts a chat with a subject teacher when the school allows it', async () => {
    const t = await niravReady();
    const r = await ok<ChatStartResultDto>(await pStartRes(t, om().id, 'BOP-0029', 'Om finds the maths homework hard.'));
    expect(r.created).toBe(true);
    expect(r.thread.other.roleLabel).toMatch(/teacher$/);
    expect(getDb().chatThreads.find((x) => x.id === r.thread.id)!.teacherRole).toBe('subject_teacher');
  });
  it('refuses a subject teacher when the school lets parents chat with the class teacher only', async () => {
    rulesOfSchool().chatWith = 'class_teacher';
    const t = await niravReady();
    const r = await pStartRes(t, om().id, 'BOP-0029', 'Hello');
    expect([status(r), code(r), fields(r).staffId]).toEqual([400, 'TEACHER_NOT_ALLOWED', 'The school lets you chat with the class teacher only.']);
    expect(status(await pStartRes(t, om().id, 'BOP-0028', 'Hello'))).toBe(200);
  });
  it('refuses a teacher who does not teach the child, an unknown teacher and a child of another family', async () => {
    const t = await niravReady();
    const a = await pStartRes(t, om().id, 'BOP-0011', 'Hello');
    expect([status(a), code(a)]).toEqual([400, 'TEACHER_NOT_ALLOWED']);
    expect(code(await pStartRes(t, om().id, 'BOP-9999', 'Hello'))).toBe('TEACHER_NOT_ALLOWED');
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId)!;
    expect([status(await pStartRes(t, other.id, 'BOP-0028', 'Hello')), code(await pStartRes(t, other.id, 'BOP-0028', 'Hello'))]).toEqual([404, 'NOT_FOUND']);
  });
  it('asks for the child and the teacher', async () => {
    const t = await niravReady();
    const r = await call('POST', `${P}/start`, t, { text: 'Hello', clientRequestId: rid() });
    expect([status(r), code(r)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(Object.keys(fields(r)).sort()).toEqual(['staffId', 'studentId']);
  });
  it('refuses to start when parents cannot start, but lets them write into a thread a teacher started', async () => {
    rulesOfSchool().parentsCanChat = false;
    const t = await niravReady();
    const a = await pStartRes(t, om().id, 'BOP-0028', 'Hello');
    expect([status(a), code(a), message(a)]).toEqual([409, 'PARENTS_CANNOT_START', 'The school lets only teachers start a chat. You can reply when a teacher writes to you.']);
    expect(status(await pSendRes(t, thread(2).id, 'Thank you, I will help him.'))).toBe(200);
    expect((await ok<ChatStartResultDto>(await pStartRes(t, aarav().id, 'BOP-0029', 'Another line.'))).created).toBe(false);
    const l = await parentList(t);
    expect(l.can.start).toBe(false);
    expect(l.startReason).toBe(CHAT_TEXTS.parentsCannotStart);
  });
  it('saves a repeated start once', async () => {
    const t = await niravReady();
    const key = rid();
    const a = await ok<ChatStartResultDto>(await pStartRes(t, om().id, 'BOP-0028', 'About Om.', { clientRequestId: key }));
    const b = await ok<ChatStartResultDto>(await pStartRes(t, om().id, 'BOP-0028', 'About Om.', { clientRequestId: key }));
    expect(b.duplicate).toBe(true);
    expect(b.created).toBe(false);
    expect(b.thread.id).toBe(a.thread.id);
    expect(getDb().chatThreads).toHaveLength(6);
    expect(getDb().chatThreads.find((x) => x.id === a.thread.id)!.messages).toHaveLength(1);
  });
  it('refuses a phone number and an empty text on a start and saves no thread', async () => {
    const t = await niravReady();
    expect(code(await pStartRes(t, om().id, 'BOP-0028', 'Call 9876543210'))).toBe('PHONE_NUMBER_NOT_ALLOWED');
    expect(code(await pStartRes(t, om().id, 'BOP-0028', ''))).toBe('VALIDATION_ERROR');
    expect(getDb().chatThreads).toHaveLength(5);
  });
});

describe('the teacher side (a19)', () => {
  it('lists own threads with the guardian names and the unread count, never another teacher\'s', async () => {
    const l = await teacherList(await harsh());
    expect(l.items.map((i) => i.id)).toEqual([thread(1).id]);
    expect(l.items[0]).toMatchObject({ guardianNames: ['Nirav Sharma', 'Jyoti Rathod'], unread: 0, other: { name: 'Nirav Sharma and Jyoti Rathod', roleLabel: 'Parents of Aarav' } });
    const i = await teacherList(await ishita());
    expect(i.items.map((x) => x.id).sort()).toEqual([thread(2).id, thread(5).id].sort());
    expect(i.items.find((x) => x.id === thread(2).id)!.lastMine).toBe(true);
  });
  it('hides the held message of the parent from the teacher until it is delivered', async () => {
    const d = await tThread(await ishita(), thread(5).id);
    expect(d.messages).toHaveLength(1);
    expect(d.messages[0]!.mine).toBe(false);
    expect((await teacherList(await ishita())).items.find((x) => x.id === thread(5).id)!.unread).toBe(0);
  });
  it('answers 404 for a thread of another teacher', async () => {
    expect(status(await call('GET', `${T}/${thread(2).id}`, await harsh()))).toBe(404);
    expect(status(await call('POST', `${T}/${thread(1).id}/messages`, await ishita(), { text: 'Hello', clientRequestId: rid() }))).toBe(404);
    expect(status(await call('POST', `${T}/${thread(1).id}/read`, await ishita()))).toBe(404);
  });
  it('sends a reply as the teacher', async () => {
    const t = await harsh();
    const r = await ok<ChatSendResultDto>(await tSendRes(t, thread(1).id, 'Please send it tomorrow.'));
    expect(r.message).toMatchObject({ mine: true, side: 'teacher', senderName: 'Harsh Waghela' });
    const parent = await pThread(await nirav(), thread(1).id);
    expect(parent.messages[8]).toMatchObject({ text: 'Please send it tomorrow.', mine: false });
    expect((await get<ChatUnreadDto>(`${P}/unread`, await nirav())).unread).toBe(4);
  });
  it('refuses a phone number from a teacher too', async () => {
    expect(code(await tSendRes(await harsh(), thread(1).id, 'Call me on 98765 43210'))).toBe('PHONE_NUMBER_NOT_ALLOWED');
  });
  it('marks the parents\' messages read and the parent sees the tick', async () => {
    const t = await harsh();
    const rec = thread(1);
    rec.messages.push({ id: 'chm_new', side: 'parent', personId: guardianNirav().id, text: 'Hello sir', sentAt: NOW.getTime() - 5 * 60_000, deliveredAt: NOW.getTime() - 5 * 60_000, requestId: 'q' });
    expect((await teacherList(t)).items[0]!.unread).toBe(1);
    expect(await post<ChatReadResultDto>(`${T}/${rec.id}/read`, t)).toEqual({ read: 1 });
    const parent = await pThread(await nirav(), rec.id);
    expect(parent.messages[8]).toMatchObject({ id: 'chm_new', state: 'read', mine: true });
    expect(parent.messages[8]!.readAt).toBe(NOW.getTime());
  });
  it('answers the unread count of the teacher', async () => {
    expect(await get<ChatUnreadDto>(`${T}/unread`, await ishita())).toEqual({ unread: 0, threads: 0, enabled: true });
    thread(1).messages.push({ id: 'chm_u', side: 'parent', personId: guardianNirav().id, text: 'Hello', sentAt: NOW.getTime() - 60_000, deliveredAt: NOW.getTime() - 60_000, requestId: 'u' });
    expect(await get<ChatUnreadDto>(`${T}/unread`, await harsh())).toEqual({ unread: 1, threads: 1, enabled: true });
  });
});

describe('the children a teacher teaches and a teacher starts (CH3)', () => {
  it('lists the children of the divisions the teacher teaches with guardian names and the existing thread', async () => {
    const r = await get<TeacherChatStudentsDto>(`${T}/students`, await harsh(), { q: 'sharma' });
    const names = r.items.map((i) => i.student.name);
    expect(names).toContain('Aarav Bhavesh Sharma');
    expect(names).toContain('Om Rajesh Sharma');
    const a = r.items.find((i) => i.student.name === 'Aarav Bhavesh Sharma')!;
    expect(a).toMatchObject({ guardianNames: 'Nirav Sharma and Jyoti Rathod', roleLabel: 'Class teacher', threadId: thread(1).id, canStart: true, reason: null });
    expect(a.student.divisionLabel).toBe('2-A');
    expect(a.rollNo).not.toBeNull();
    expect(r.divisions.map((d) => d.label)).toContain('2-A');
    expect(r.pageSize).toBe(30);
    expect(r.enabled).toBe(true);
  });
  it('searches by name and narrows to a division, and refuses a division the teacher does not teach', async () => {
    const t = await harsh();
    expect((await get<TeacherChatStudentsDto>(`${T}/students`, t, { q: 'om raj' })).items.map((i) => i.student.name)).toEqual(['Om Rajesh Sharma']);
    const d2a = getDb().divisions.find((d) => d.schoolId === 'sch_bop' && d.id === getDb().enrolments.find((e) => e.studentId === aarav().id)!.divisionId)!;
    expect((await get<TeacherChatStudentsDto>(`${T}/students`, t, { divisionId: d2a.id })).total).toBeGreaterThan(5);
    const other = getDb().divisions.find((d) => d.schoolId === 'sch_bop' && d.id !== d2a.id && d.yearId === d2a.yearId)!;
    const r = await call('GET', `${T}/students`, t, undefined, { divisionId: other.id });
    expect([status(r), code(r)]).toEqual([404, 'NOT_FOUND']);
  });
  it('starts a thread for a child of the teacher and the parent sees it', async () => {
    const t = await harsh();
    const r = await ok<ChatStartResultDto>(await tStartRes(t, om().id, 'Om did well in the oral test today.'));
    expect(r.created).toBe(true);
    expect(r.thread.other.name).toBe('Nirav Sharma and Jyoti Rathod');
    const rec = getDb().chatThreads.find((x) => x.id === r.thread.id)!;
    expect(rec).toMatchObject({ startedBy: 'teacher', staffId: 'BOP-0028', teacherRole: 'class_teacher' });
    const l = await parentList(await nirav());
    expect(l.unread).toBe(4);
    expect(l.items.find((i) => i.id === rec.id)).toMatchObject({ unread: 1, other: { name: 'Harsh Waghela' } });
  });
  it('writes into the existing thread when the teacher starts again', async () => {
    const r = await ok<ChatStartResultDto>(await tStartRes(await harsh(), aarav().id, 'One more reminder.'));
    expect(r.created).toBe(false);
    expect(r.thread.id).toBe(thread(1).id);
  });
  it('refuses a child the teacher does not teach with NOT_YOUR_STUDENT, even when the child does not exist', async () => {
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId && s.id !== thread(3).studentId)!;
    const t = await harsh();
    const a = await tStartRes(t, other.id, 'Hello');
    expect([status(a), code(a), message(a)]).toEqual([403, 'NOT_YOUR_STUDENT', 'You can only chat about children you teach.']);
    expect(code(await tStartRes(t, 'stu_none', 'Hello'))).toBe('NOT_YOUR_STUDENT');
    expect(code(await call('POST', `${T}/start`, t, { text: 'Hello' }))).toBe('VALIDATION_ERROR');
  });
  it('lets a teacher start where parents cannot start (R34)', async () => {
    rulesOfSchool().parentsCanChat = false;
    expect(status(await tStartRes(await harsh(), om().id, 'Hello Nirav.'))).toBe(200);
    expect((await teacherList(await harsh())).can.start).toBe(true);
  });
  it('says there is nobody to write to when every guardian is blocked', async () => {
    for (const g of getDb().guardians.filter((v) => v.familyId === aarav().familyId)) g.notesBlocked = { reason: 'Written request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    const t = await harsh();
    const r = await tStartRes(t, om().id, 'Hello');
    expect([status(r), code(r), message(r)]).toEqual([409, 'NO_GUARDIAN_CHAT', 'No parent of this child can use chat. Ask the school office.']);
    const list = await get<TeacherChatStudentsDto>(`${T}/students`, t, { q: 'Om' });
    expect(list.items[0]).toMatchObject({ canStart: false, reason: 'No parent of this child can use chat. Ask the school office.', guardianNames: '' });
  });
  it('tells the teacher when she teaches nobody yet', async () => {
    const db = getDb();
    const staff = staffOf('BOP-0028');
    db.classTeachers = db.classTeachers.filter((c) => c.staffId !== staff.id);
    db.subjectAllocations = db.subjectAllocations.filter((c) => c.staffId !== staff.id);
    db.timetableEntries = db.timetableEntries.filter((e) => e.staffId !== staff.id);
    const l = await teacherList(await harsh());
    expect(l.can.start).toBe(false);
    expect(l.startReason).toBe('You do not teach any children yet.');
  });
});

describe('quiet hours hold a message until the morning (CH11)', () => {
  it('holds a parent message sent at 22:30 and shows the sender when it is delivered', async () => {
    const t = await niravReady();
    jump('2026-10-21', '22:30');
    const r = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'Sorry for the late message.'));
    const seven = new Date('2026-10-22T07:00:00+05:30').getTime();
    expect(r.heldUntil).toBe(seven);
    expect(r.notice).toBe('Quiet hours: your message is delivered at 07:00.');
    expect(r.message).toMatchObject({ state: 'held', deliveredAt: null, heldUntil: seven });
    const d = await pThread(t, thread(1).id);
    expect(d.hint).toBe('Quiet hours: your message is delivered at 07:00.');
    expect(d.messages[d.messages.length - 1]!.state).toBe('held');
  });
  it('shows the other side nothing of a held message, in the thread, the unread count or the list', async () => {
    const t = await niravReady();
    jump('2026-10-21', '22:30');
    await pSendRes(t, thread(1).id, 'Sorry for the late message.');
    const h = await harsh();
    expect((await tThread(h, thread(1).id)).messages).toHaveLength(8);
    expect((await get<ChatUnreadDto>(`${T}/unread`, h)).unread).toBe(0);
    expect((await teacherList(h)).items[0]!.lastPreview).not.toContain('late message');
  });
  it('delivers it at the first read after the quiet end, with the delivery time of the quiet end', async () => {
    const t = await niravReady();
    jump('2026-10-21', '22:30');
    await pSendRes(t, thread(1).id, 'Sorry for the late message.');
    jump('2026-10-22', '06:30');
    const h = await harsh();
    expect((await get<ChatUnreadDto>(`${T}/unread`, h)).unread).toBe(0);
    jump('2026-10-22', '07:20');
    expect((await get<ChatUnreadDto>(`${T}/unread`, h)).unread).toBe(1);
    const m = thread(1).messages[8]!;
    expect(m.deliveredAt).toBe(new Date('2026-10-22T07:00:00+05:30').getTime());
    expect((await tThread(h, thread(1).id)).messages[8]!.text).toBe('Sorry for the late message.');
  });
  it('holds the teacher\'s late message from the parent and a thread whose only message is held stays hidden', async () => {
    jump('2026-10-21', '22:15');
    const r = await ok<ChatStartResultDto>(await tStartRes(await harsh(), om().id, 'About tomorrow\'s test.'));
    expect(r.heldUntil).not.toBeNull();
    expect(r.thread.messages[0]!.state).toBe('held');
    const t = await nirav();
    expect((await parentList(t)).items).toHaveLength(2);
    expect(status(await call('GET', `${P}/${r.thread.id}`, t))).toBe(404);
    jump('2026-10-22', '07:05');
    expect((await parentList(t)).items).toHaveLength(3);
  });
  it('follows the quiet hours the school saved', async () => {
    rulesOfSchool().quietFrom = '20:00';
    rulesOfSchool().quietTo = '08:00';
    const t = await niravReady();
    jump('2026-10-21', '20:30');
    const r = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'Evening message.'));
    expect(r.heldUntil).toBe(new Date('2026-10-22T08:00:00+05:30').getTime());
    expect(r.notice).toBe('Quiet hours: your message is delivered at 08:00.');
    jump('2026-10-22', '07:30');
    const ok2 = await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'Another.'));
    expect(ok2.heldUntil).not.toBeNull();
    jump('2026-10-22', '08:30');
    expect((await ok<ChatSendResultDto>(await pSendRes(t, thread(1).id, 'Morning.'))).heldUntil).toBeNull();
  });
  it('releases the seed message of thread 5 after 07:00 and counts it in "Run due steps"', async () => {
    const h = await ishita();
    expect((await tThread(h, thread(5).id)).messages).toHaveLength(1);
    jump('2026-10-22', '07:30');
    const p = await kiran();
    const r = await post<RunDueResultDto>('/schools/sch_bop/communication/run-due', p);
    expect(r.message).toContain('1 chat message delivered');
    expect(r.steps).toBeGreaterThanOrEqual(1);
    expect((await tThread(h, thread(5).id)).messages).toHaveLength(2);
    expect(thread(5).messages[1]!.deliveredAt).toBe(new Date('2026-10-22T07:00:00+05:30').getTime());
    expect((await post<RunDueResultDto>('/schools/sch_bop/communication/run-due', p)).message).not.toContain('chat message');
  });
  it('shows the held message to the leader marked as held', async () => {
    const r = await open(await kiran(), thread(5).id, 'Checking the quiet hours.');
    expect(r.messages).toHaveLength(2);
    expect(r.messages[1]).toMatchObject({ state: 'held', deliveredAt: null, mine: false });
  });
});

describe('the WhatsApp or SMS note when a message stays unread (CH13)', () => {
  const NOTE = 'New message from Harsh Waghela (Class teacher). Open the app to read.';
  /** The Sharma family has two guardians who receive messages: one note goes to each. */
  const perNote = (): number => getDb().guardians.filter((g) => g.familyId === aarav().familyId && g.receivesMessages !== false && !g.notesBlocked).length;
  const notes = (body: string = NOTE): number => getDb().outbox.filter((m) => m.body === body).length;
  /** Opens both threads of Nirav and forgets the notes of the seed, so a test starts from nothing unread. */
  async function quiet(): Promise<string> {
    const t = await niravReady();
    await post(`${P}/${thread(1).id}/read`, t);
    await post(`${P}/${thread(2).id}/read`, t);
    getDb().outbox.length = 0;
    return t;
  }

  it('sends nothing for the unread messages of the seed (the note is taken as sent) and nothing on a first run', async () => {
    await parentList(await nirav());
    expect(getDb().outbox.filter((m) => m.body.startsWith('New message from'))).toHaveLength(0);
    expect(thread(1).fallbackNotedAt).toBeDefined();
    expect((await post<RunDueResultDto>('/schools/sch_bop/communication/run-due', await kiran())).message).not.toContain('chat message');
  });
  it('sends one note per unread run to each guardian, with no text and no child name', async () => {
    const t = await quiet();
    expect(perNote()).toBe(2);
    await tSendRes(await harsh(), thread(1).id, 'Please see the diary about Aarav.');
    jump('2026-10-21', '10:35');
    await parentList(t);
    const note = getDb().outbox.filter((m) => m.body === NOTE);
    expect(note).toHaveLength(perNote());
    expect(['whatsapp', 'sms']).toContain(note[0]!.channel);
    expect(note[0]!.body).not.toMatch(/Aarav|diary/);
    await parentList(t);
    await get<ChatUnreadDto>(`${P}/unread`, t);
    expect(notes()).toBe(perNote());
    expect(thread(1).fallbackNotedAt).toBeDefined();
  });
  it('sends a note for the other thread too, naming that teacher', async () => {
    const t = await quiet();
    await tSendRes(await ishita(), thread(2).id, 'How is the maths practice going?');
    jump('2026-10-21', '10:35');
    await parentList(t);
    expect(getDb().outbox.filter((m) => m.body.startsWith('New message from Ishita Goswami (')).length).toBe(perNote());
  });
  it('sends nothing before 30 minutes have passed and takes one credit per note when it does', async () => {
    const t = await quiet();
    const before = creditsRecOf(getDb(), 'sch_bop').balance;
    const sent = await ok<ChatSendResultDto>(await tSendRes(await harsh(), thread(1).id, 'Please see the diary.'));
    jump('2026-10-21', '10:20');
    await parentList(t);
    expect(notes()).toBe(0);
    expect(creditsRecOf(getDb(), 'sch_bop').balance).toBe(before);
    jump('2026-10-21', '10:35');
    await parentList(t);
    expect(notes()).toBe(perNote());
    expect(creditsRecOf(getDb(), 'sch_bop').balance).toBe(before - perNote());
    expect(sent.message.id).toBeTruthy();
  });
  it('sends nothing when the parent opens the thread within the 30 minutes', async () => {
    const t = await quiet();
    await tSendRes(await harsh(), thread(1).id, 'Please see the diary.');
    jump('2026-10-21', '10:15');
    await post(`${P}/${thread(1).id}/read`, t);
    jump('2026-10-21', '11:30');
    await parentList(t);
    expect(notes()).toBe(0);
  });
  it('sends again only after the family has opened the thread and a new message stays unread', async () => {
    const t = await quiet();
    const h = await harsh();
    await tSendRes(h, thread(1).id, 'First message.');
    jump('2026-10-21', '10:35');
    await parentList(t);
    expect(notes()).toBe(perNote());
    await post(`${P}/${thread(1).id}/read`, t);
    expect(thread(1).fallbackNotedAt).toBeUndefined();
    await tSendRes(h, thread(1).id, 'Another message.');
    jump('2026-10-21', '11:10');
    await parentList(t);
    expect(notes()).toBe(2 * perNote());
  });
  it('sends one note for several unread messages, not one per message', async () => {
    const t = await quiet();
    const h = await harsh();
    for (let i = 0; i < 3; i++) await tSendRes(h, thread(1).id, `Reminder ${i + 1}`);
    jump('2026-10-21', '10:45');
    await parentList(t);
    expect(notes()).toBe(perNote());
  });
  it('waits for the end of quiet hours when the 30 minutes end inside them', async () => {
    const t = await quiet();
    jump('2026-10-21', '20:45');
    await tSendRes(await harsh(), thread(1).id, 'Evening reminder.');
    jump('2026-10-21', '21:40');
    await parentList(t);
    expect(notes()).toBe(0);
    jump('2026-10-22', '07:05');
    await parentList(t);
    expect(notes()).toBe(perNote());
  });
  it('sends no note to guardians who do not receive messages', async () => {
    for (const g of getDb().guardians.filter((v) => v.familyId === aarav().familyId)) g.receivesMessages = false;
    await parentList(await nirav());
    expect(getDb().outbox.filter((m) => m.body.startsWith('New message from'))).toHaveLength(0);
  });
  it('sends no note to the teacher when a parent writes', async () => {
    const t = await quiet();
    await pSendRes(t, thread(1).id, 'Hello sir.');
    jump('2026-10-21', '12:00');
    await teacherList(await harsh());
    expect(getDb().outbox.filter((m) => m.body.includes('Nirav'))).toHaveLength(0);
    expect(notes()).toBe(0);
    expect(thread(1).fallbackNotedAt).toBeUndefined();
  });
  it('counts the notes in "Run due steps"', async () => {
    await quiet();
    await tSendRes(await harsh(), thread(1).id, 'Please see the diary.');
    jump('2026-10-21', '10:35');
    const r = await post<RunDueResultDto>('/schools/sch_bop/communication/run-due', await kiran());
    expect(r.message).toContain('chat message');
    expect(r.steps).toBeGreaterThanOrEqual(1);
    expect(notes()).toBe(perNote());
  });
});

describe('Do not send notes (CHD12)', () => {
  it('leaves the child out of the parent\'s chat and sends no note', async () => {
    guardianNirav().notesBlocked = { reason: 'Written request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    const t = await nirav();
    const l = await parentList(t);
    expect(l.items).toEqual([]);
    expect(l.children).toEqual([]);
    expect(l.emptyText).toBe('No child is linked to this mobile number. Ask the school office.');
    expect(status(await call('GET', `${P}/${thread(1).id}`, t))).toBe(404);
    expect(status(await call('POST', `${P}/${thread(1).id}/messages`, t, { text: 'Hello', clientRequestId: rid() }))).toBe(404);
    expect(code(await pStartRes(t, aarav().id, 'BOP-0028', 'Hello'))).toBe('NOT_FOUND');
    expect((await get<ParentChatTeachersDto>(`${P}/teachers`, t)).children).toEqual([]);
    expect(getDb().outbox.filter((m) => m.body.startsWith('New message from') && m.to === '9825070001')).toHaveLength(0);
  });
  it('shows the teacher no name of a blocked guardian', async () => {
    guardianNirav().notesBlocked = { reason: 'Written request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    const l = await teacherList(await harsh());
    expect(JSON.stringify(l)).not.toContain('Nirav');
  });
});

describe('reports (CH14, CH17)', () => {
  it('lets a parent report the teacher\'s message and keeps it private from the teacher', async () => {
    const t = await nirav();
    const mid = thread(1).messages[6]!.id;
    const r = await call('POST', `${P}/${thread(1).id}/messages/${mid}/report`, t, { reason: 'The tone was harsh.' });
    expect(ok<ChatReportResultDto>(r).message).toBe('Reported. The Coordinator will look at this chat.');
    const own = await pThread(t, thread(1).id);
    expect(own.messages[6]).toMatchObject({ reported: true, canReport: false });
    const theirs = await tThread(await harsh(), thread(1).id);
    expect(theirs.messages[6]!.reported).toBe(false);
    expect(JSON.stringify(theirs)).not.toContain('harsh');
    expect(theirs.messages.every((m) => !('report' in m))).toBe(true);
  });
  it('lets a teacher report the parent\'s message', async () => {
    const mid = thread(1).messages[4]!.id;
    const r = await post<ChatReportResultDto>(`${T}/${thread(1).id}/messages/${mid}/report`, await harsh(), { reason: 'Not respectful.' });
    expect(r.message).toBe(CHAT_TEXTS.reported);
    expect((await tThread(await harsh(), thread(1).id)).messages[4]!.reported).toBe(true);
    expect((await pThread(await nirav(), thread(1).id)).messages[4]!.reported).toBe(false);
  });
  it('refuses an own message, a held message and a second report', async () => {
    const h = await harsh();
    const own = thread(1).messages[6]!.id;
    const a = await call('POST', `${T}/${thread(1).id}/messages/${own}/report`, h, {});
    expect([status(a), code(a), message(a)]).toEqual([400, 'NOT_REPORTABLE', 'You can report only a message from the other side.']);
    const theirs = thread(1).messages[4]!.id;
    await post(`${T}/${thread(1).id}/messages/${theirs}/report`, h, {});
    const b = await call('POST', `${T}/${thread(1).id}/messages/${theirs}/report`, h, {});
    expect([status(b), code(b), message(b)]).toEqual([409, 'ALREADY_REPORTED', 'You have already reported this message.']);
    const held = thread(5).messages[1]!.id;
    expect(status(await call('POST', `${T}/${thread(5).id}/messages/${held}/report`, await ishita(), {}))).toBe(404);
    expect(status(await call('POST', `${T}/${thread(1).id}/messages/chm_none/report`, h, {}))).toBe(404);
  });
  it('limits the reason to 200 characters', async () => {
    const r = await call('POST', `${T}/${thread(1).id}/messages/${thread(1).messages[4]!.id}/report`, await harsh(), { reason: 'x'.repeat(201) });
    expect([status(r), code(r)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(r).reason).toBe('Use at most 200 characters.');
    expect(status(await call('POST', `${T}/${thread(1).id}/messages/${thread(1).messages[4]!.id}/report`, await harsh(), { reason: 'x'.repeat(200) }))).toBe(200);
  });
  it('tells the Coordinators of the class, else the Principal', async () => {
    const mid = thread(1).messages[6]!.id;
    await post(`${P}/${thread(1).id}/messages/${mid}/report`, await nirav(), {});
    expect(outboxHas('A chat message was reported. Please review the thread.')).toBeGreaterThanOrEqual(1);
    const to = getDb().outbox.find((m) => m.body.includes('A chat message was reported'))!.to;
    expect(to).toBe(getDb().people.find((p) => p.name === 'Sunil Rathod' || p.mobile === '9825030005')!.mobile);
  });
  it('can be done in a closed thread', async () => {
    await call('POST', `${L}/${thread(1).id}/close`, await kiran(), { reason: 'Closed for this test', clientRequestId: rid() });
    const mid = thread(1).messages[6]!.id;
    expect(status(await call('POST', `${P}/${thread(1).id}/messages/${mid}/report`, await nirav(), {}))).toBe(200);
  });
});

describe('the oversight list (a20, CH18)', () => {
  it('shows the Principal every thread with the tiles and no message text', async () => {
    const o = await oversight(await kiran());
    expect(o.items).toHaveLength(5);
    expect(o.total).toBe(5);
    expect(o.tiles).toEqual({ open: 4, reported: 1, closed: 1, waiting: 1, readOnly: 0 });
    expect(o.mode).toBe('any_thread');
    expect(o.modeText).toBe('You can open any chat. Every opening is recorded and the parent notice says so.');
    expect(o.enabled).toBe(true);
    expect(o.classes.length).toBeGreaterThan(5);
    const json = JSON.stringify(o);
    for (const w of ['geometry', 'seating', 'fractions', 'fee receipt', 'worried']) expect(json).not.toContain(w);
    expect(o.items.every((i) => !('lastPreview' in i) && !('text' in i))).toBe(true);
  });
  it('sorts reported first and then the longest waiting', async () => {
    const o = await oversight(await kiran());
    expect(o.items[0]!.id).toBe(thread(3).id);
    expect(o.items[1]!.id).toBe(thread(5).id);
    expect(o.items[0]).toMatchObject({ openReports: 1, reports: 1, state: 'open', teacher: { roleLabel: 'Class teacher' } });
    expect(o.items[1]!.waitingDays).toBe(3);
    expect(o.items.find((i) => i.id === thread(4).id)).toMatchObject({ state: 'closed', waitingDays: null });
    expect(o.items.find((i) => i.id === thread(1).id)).toMatchObject({ messageCount: 8, guardianNames: ['Nirav Sharma', 'Jyoti Rathod'], waitingDays: null });
  });
  it('shows the Vice Principal every thread', async () => {
    expect((await oversight(await vice())).total).toBe(5);
  });
  it('limits the Coordinator and the Section Head to their scope', async () => {
    const a = await oversight(await anjali());
    expect(a.items.map((i) => i.id).sort()).toEqual([thread(3).id, thread(4).id].sort());
    expect(a.tiles).toMatchObject({ open: 1, reported: 1, closed: 1 });
    expect(a.classes.every((c) => /Class (6|7|8|9|10)$/.test(c.label))).toBe(true);
    const s = await oversight(await sunil());
    expect(s.items.map((i) => i.id).sort()).toEqual([thread(1).id, thread(2).id, thread(5).id].sort());
  });
  it('filters by state, class and name, and pages', async () => {
    const t = await kiran();
    expect((await oversight(t, { state: 'reported' })).items.map((i) => i.id)).toEqual([thread(3).id]);
    expect((await oversight(t, { state: 'closed' })).items.map((i) => i.id)).toEqual([thread(4).id]);
    expect((await oversight(t, { state: 'waiting' })).items.map((i) => i.id)).toEqual([thread(5).id]);
    expect((await oversight(t, { state: 'open' })).total).toBe(4);
    expect((await oversight(t, { state: 'read_only' })).total).toBe(0);
    expect((await oversight(t, { q: 'sharma' })).total).toBe(2);
    expect((await oversight(t, { q: 'waghela' })).items.map((i) => i.id)).toEqual([thread(1).id]);
    const cls = getDb().enrolments.find((e) => e.studentId === thread(3).studentId)!.classId;
    expect((await oversight(t, { classId: cls })).items.map((i) => i.id)).toEqual([thread(3).id]);
    expect((await oversight(t, { page: '2' })).items).toEqual([]);
  });
  it('refuses a bad state with 400 and a class outside the scope with 404', async () => {
    const bad = await call('GET', L, await kiran(), undefined, { state: 'old' });
    expect([status(bad), code(bad)]).toEqual([400, 'VALIDATION_ERROR']);
    const cls2 = getDb().enrolments.find((e) => e.studentId === thread(1).studentId)!.classId;
    expect(status(await call('GET', L, await anjali(), undefined, { classId: cls2 }))).toBe(404);
  });
  it('sets the buttons by role', async () => {
    expect((await oversight(await kiran())).can).toEqual({ open: true, close: true, reopen: true, viewLog: true, exportThread: true, settings: true });
    expect((await oversight(await vice())).can).toEqual({ open: true, close: true, reopen: true, viewLog: false, exportThread: false, settings: true });
    expect((await oversight(await anjali())).can).toEqual({ open: true, close: true, reopen: false, viewLog: false, exportThread: false, settings: false });
  });
  it('shows only reported and closed threads with the Q6 alternative and refuses to open an unreported one', async () => {
    rulesOfSchool().chatOversight = 'reported_only';
    const t = await kiran();
    const o = await oversight(t);
    expect(o.items.map((i) => i.id).sort()).toEqual([thread(3).id, thread(4).id].sort());
    expect(o.mode).toBe('reported_only');
    expect(o.modeText).toBe('You can open a chat only after a message in it is reported.');
    const r = await openRes(t, thread(1).id, 'I want to read this chat.');
    expect([status(r), code(r), message(r)]).toEqual([403, 'NOT_REPORTED', 'This school lets leaders open a chat only after a message in it is reported.']);
    expect(getDb().chatAccess).toHaveLength(3);
    expect(status(await openRes(t, thread(3).id, 'Looking at the report.'))).toBe(200);
  });
  it('shows the school year closed reason when the year is closed', async () => {
    const year = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    year.status = 'closed';
    getDb().academicYears = getDb().academicYears.filter((y) => y.schoolId !== 'sch_bop' || y.status === 'closed');
    const o = await oversight(await kiran());
    expect(o.readOnlyReason).toBe('This school year is closed.');
    expect(o.tiles.readOnly).toBeGreaterThan(0);
  });
});

describe('opening a chat is a recorded action (CH19, CHD14)', () => {
  it('needs a reason of at least 5 characters', async () => {
    const t = await kiran();
    const a = await openRes(t, thread(1).id);
    expect([status(a), code(a), fields(a).reason]).toEqual([400, 'VALIDATION_ERROR', 'Say why you are opening this chat (at least 5 characters).']);
    expect(code(await openRes(t, thread(1).id, 'abcd'))).toBe('VALIDATION_ERROR');
    expect(code(await openRes(t, thread(1).id, 'x'.repeat(201)))).toBe('VALIDATION_ERROR');
    expect(getDb().chatAccess).toHaveLength(3);
  });
  it('returns the messages with the access list and writes an entry every time', async () => {
    const t = await kiran();
    const a = await open(t, thread(1).id, 'A parent asked about this chat.');
    expect(a.messages).toHaveLength(8);
    expect(a.messages.every((m) => !m.mine)).toBe(true);
    expect(a.accessLog).toHaveLength(1);
    expect(a.accessLog[0]).toMatchObject({ action: 'opened', reason: 'A parent asked about this chat.', person: { name: 'Kiran Desai', roleLabel: 'Principal' }, threadLabel: 'Aarav Bhavesh Sharma · Harsh Waghela' });
    const b = await open(t, thread(1).id, 'A parent asked about this chat.');
    expect(b.accessLog).toHaveLength(2);
    expect(getDb().chatAccess.filter((e) => e.threadId === thread(1).id)).toHaveLength(2);
    expect(getDb().events.some((e) => e.type === 'chat_opened')).toBe(true);
    expect(getDb().events.every((e) => !e.detail.includes('geometry'))).toBe(true);
  });
  it('needs no reason for a thread with an unresolved report and records "Reported message"', async () => {
    const r = await open(await anjali(), thread(3).id);
    const mine = r.accessLog[0]!;
    expect(mine.reason).toBe('Reported message');
    expect(mine.person.roleLabel).toBe('Coordinator');
    expect(r.accessLog).toHaveLength(3);
    const reported = r.messages.find((m) => m.report)!;
    expect(reported.reported).toBe(true);
    expect(reported.report).toMatchObject({ by: expect.stringContaining('(parent)'), side: 'parent', reason: 'The message was not respectful.', resolved: false });
    expect(r.thread.openReports).toBe(1);
    expect(r.can).toEqual({ close: true, reopen: false, resolve: true, exportThread: false });
    expect(r.reasons).toMatchObject({ close: null, resolve: null, exportThread: 'Only the Principal can download a chat.', reopen: 'This chat is not closed.' });
  });
  it('answers 404 for a thread outside the scope or missing, and writes nothing', async () => {
    const t = await anjali();
    const r = await openRes(t, thread(1).id, 'Looking at this chat.');
    expect([status(r), code(r)]).toEqual([404, 'NOT_FOUND']);
    expect(status(await openRes(t, 'cht_none', 'Looking at this chat.'))).toBe(404);
    expect(getDb().chatAccess).toHaveLength(3);
  });
  it('refuses a leader who teaches in the chat with OWN_THREAD', async () => {
    const db = getDb();
    const staff = db.staff.find((s) => s.personId === db.people.find((p) => p.mobile === '9825030006')!.id)!;
    thread(3).staffId = staff.id;
    const t = await anjali();
    const r = await openRes(t, thread(3).id, 'Looking at this chat.');
    expect([status(r), code(r), message(r)]).toEqual([403, 'OWN_THREAD', 'You are a teacher in this chat, so another leader must review it.']);
    expect(code(await closeRes(t, thread(3).id))).toBe('OWN_THREAD');
    expect(code(await resolveRes(t, thread(3).id, thread(3).messages[3]!.id))).toBe('OWN_THREAD');
    expect(status(await openRes(await kiran(), thread(3).id, 'Looking at this chat.'))).toBe(200);
  });
  it('shows the Principal the whole log and the others nothing', async () => {
    const t = await kiran();
    await open(t, thread(1).id, 'Looking at the notes.');
    const log = await get<ChatAccessLogDto>(`${L}/access-log`, t);
    expect(log.total).toBe(4);
    expect(log.items[0]).toMatchObject({ action: 'opened', person: { name: 'Kiran Desai' } });
    expect(log.items.map((e) => e.at)).toEqual([...log.items.map((e) => e.at)].sort((a, b) => b - a));
    expect((await get<ChatAccessLogDto>(`${L}/access-log`, t, { threadId: thread(3).id })).total).toBe(2);
    expect((await get<ChatAccessLogDto>(`${L}/access-log`, t, { q: 'coordinator' })).total).toBe(1);
    for (const o of [await vice(), await anjali(), await sunil()]) expect(code(await call('GET', `${L}/access-log`, o))).toBe('NOT_ALLOWED');
  });
  it('downloads the access log as CSV for the Principal only and logs it', async () => {
    const r = await post<ExportResultDto>(`${L}/access-log/export`, await kiran());
    expect(r.fileName).toBe('chat-access-log.csv');
    expect(r.csv!.split('\n')[0]).toBe('When,Person,Role,Action,Chat,Reason');
    expect(r.csv!.split('\n')).toHaveLength(4);
    expect(r.message).toBe('Access log downloaded. 3 rows.');
    expect(getDb().events.some((e) => e.type === 'chat_access_log_exported')).toBe(true);
    expect(code(await call('POST', `${L}/access-log/export`, await vice()))).toBe('NOT_ALLOWED');
  });
});

describe('close, reopen and resolve (CH15, CH16)', () => {
  it('closes with a reason and tells both sides the fixed sentence, never the reason', async () => {
    const t = await kiran();
    const reason = 'Repeated messages about a fee matter.';
    const r = await ok<ChatStateResultDto>(await closeRes(t, thread(1).id, reason));
    expect(r).toMatchObject({ threadId: thread(1).id, state: 'closed', message: 'Chat closed. Both sides are told.', duplicate: false });
    expect(thread(1).closed).toMatchObject({ byName: 'Kiran Desai', reason });
    const p = await pThread(await nirav(), thread(1).id);
    expect(p.state).toBe('closed');
    expect(p.stateText).toBe('This chat is closed by the school.');
    expect(p.can.send).toBe(false);
    expect(p.sendReason).toBe('This chat is closed by the school.');
    expect(JSON.stringify(p)).not.toContain('fee matter');
    const h = await tThread(await harsh(), thread(1).id);
    expect(h.state).toBe('closed');
    expect(JSON.stringify(h)).not.toContain('fee matter');
    expect(outboxHas('This chat is closed by the school.')).toBeGreaterThanOrEqual(1);
    const row = (await oversight(t, { state: 'closed' })).items.find((i) => i.id === thread(1).id);
    expect(row).toBeTruthy();
    expect(getDb().chatAccess.find((e) => e.action === 'closed' && e.threadId === thread(1).id)!.reason).toBe(reason);
  });
  it('lets a Coordinator in scope close, and refuses one outside it', async () => {
    expect((await ok<ChatStateResultDto>(await closeRes(await anjali(), thread(3).id))).state).toBe('closed');
    expect(status(await closeRes(await anjali(), thread(1).id))).toBe(404);
    expect(status(await closeRes(await sunil(), thread(1).id))).toBe(200);
  });
  it('needs a reason of 5 to 300 characters and refuses a second close', async () => {
    const t = await kiran();
    const a = await closeRes(t, thread(1).id, 'abcd');
    expect([status(a), code(a)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(a).reason).toBeTruthy();
    expect(code(await closeRes(t, thread(1).id, 'x'.repeat(301)))).toBe('VALIDATION_ERROR');
    const c = await closeRes(t, thread(4).id);
    expect([status(c), code(c), message(c)]).toEqual([409, 'ALREADY_CLOSED', 'This chat is already closed.']);
  });
  it('saves a repeated close once', async () => {
    const t = await kiran();
    const key = rid();
    expect((await ok<ChatStateResultDto>(await closeRes(t, thread(1).id, 'Closed for the test.', { clientRequestId: key }))).duplicate).toBe(false);
    const b = await ok<ChatStateResultDto>(await closeRes(t, thread(1).id, 'Closed for the test.', { clientRequestId: key }));
    expect(b.duplicate).toBe(true);
    expect(getDb().chatAccess.filter((e) => e.action === 'closed' && e.threadId === thread(1).id)).toHaveLength(1);
  });
  it('refuses to send in a closed thread and to start a second thread with the same teacher', async () => {
    await closeRes(await kiran(), thread(1).id);
    const t = await niravReady();
    const a = await pSendRes(t, thread(1).id, 'Hello');
    expect([status(a), code(a), message(a)]).toEqual([409, 'THREAD_CLOSED', 'This chat is closed by the school.']);
    expect(code(await pStartRes(t, aarav().id, 'BOP-0028', 'Hello'))).toBe('THREAD_CLOSED');
    expect(code(await tSendRes(await harsh(), thread(1).id, 'Hello'))).toBe('THREAD_CLOSED');
    expect(code(await tStartRes(await harsh(), aarav().id, 'Hello'))).toBe('THREAD_CLOSED');
    const teachers = await get<ParentChatTeachersDto>(`${P}/teachers`, t, { childId: aarav().id });
    expect(teachers.children[0]!.teachers[0]).toMatchObject({ canStart: false, reason: 'This chat is closed by the school.' });
  });
  it('reopens: Principal and Vice Principal only, with a reason, both sides told', async () => {
    const r = await ok<ChatStateResultDto>(await reopenRes(await kiran(), thread(4).id));
    expect(r).toMatchObject({ state: 'open', message: 'Chat reopened.', duplicate: false });
    expect(thread(4).closed).toBeUndefined();
    expect(outboxHas('This chat is open again.')).toBeGreaterThanOrEqual(1);
    expect(getDb().chatAccess.some((e) => e.action === 'reopened' && e.threadId === thread(4).id)).toBe(true);
  });
  it('refuses a reopen by a Coordinator, an open thread and a missing reason', async () => {
    expect(code(await reopenRes(await anjali(), thread(4).id))).toBe('NOT_ALLOWED');
    const a = await reopenRes(await vice(), thread(1).id);
    expect([status(a), code(a), message(a)]).toEqual([409, 'NOT_CLOSED', 'This chat is not closed.']);
    expect(code(await reopenRes(await vice(), thread(4).id, 'no'))).toBe('VALIDATION_ERROR');
    expect(status(await reopenRes(await vice(), thread(4).id))).toBe(200);
  });
  it('lets a parent write again after the reopen', async () => {
    const t = await niravReady();
    await closeRes(await kiran(), thread(1).id);
    await reopenRes(await kiran(), thread(1).id);
    expect(status(await pSendRes(t, thread(1).id, 'Thank you.'))).toBe(200);
  });
  it('resolves a report and clears the tile', async () => {
    const t = await kiran();
    const mid = thread(3).messages[3]!.id;
    const r = await ok<ChatResolveResultDto>(await resolveRes(t, thread(3).id, mid, 'Spoke to the teacher.'));
    expect(r).toEqual({ message: 'Report marked as looked at.', openReports: 0 });
    expect((await oversight(t)).tiles.reported).toBe(0);
    const review = await open(t, thread(3).id, 'Checking the outcome.');
    expect(review.messages.find((m) => m.id === mid)!.report).toMatchObject({ resolved: true, resolvedBy: 'Kiran Desai', resolvedNote: 'Spoke to the teacher.' });
    expect(review.messages.find((m) => m.id === mid)!.reported).toBe(true);
    const again = await resolveRes(t, thread(3).id, mid);
    expect([status(again), code(again), message(again)]).toEqual([409, 'NO_OPEN_REPORT', 'There is no open report on this message.']);
    expect(getDb().chatAccess.some((e) => e.action === 'resolved')).toBe(true);
  });
  it('refuses a resolve on a message without a report, a long note and a message that is not in the thread', async () => {
    const t = await kiran();
    expect(code(await resolveRes(t, thread(3).id, thread(3).messages[0]!.id))).toBe('NO_OPEN_REPORT');
    const bad = await resolveRes(t, thread(3).id, thread(3).messages[3]!.id, 'x'.repeat(301));
    expect([status(bad), code(bad), fields(bad).note]).toEqual([400, 'VALIDATION_ERROR', 'Use at most 300 characters.']);
    expect(status(await resolveRes(t, thread(3).id, 'chm_none'))).toBe(404);
  });
  it('lets a Coordinator in scope resolve a report', async () => {
    expect(status(await resolveRes(await anjali(), thread(3).id, thread(3).messages[3]!.id))).toBe(200);
  });
});

describe('downloading a chat (CH21)', () => {
  it('gives the Principal a CSV, keeps the reason and writes an access entry', async () => {
    const r = await ok<ExportResultDto>(await exportRes(await kiran(), thread(3).id, 'A dispute with the family.'));
    expect(r.fileName).toBe(`chat-${thread(3).id}.csv`);
    const lines = r.csv!.split('\n');
    expect(lines[0]).toBe('Chat,Child,Teacher,Parents,Time,Side,Name,Text,State,Reports');
    expect(lines).toHaveLength(6);
    expect(r.csv).toContain('1 report, not resolved');
    expect(r.message).toBe('Chat downloaded. 5 messages.');
    expect(getDb().chatAccess.at(-1)).toMatchObject({ action: 'exported', reason: 'A dispute with the family.', threadId: thread(3).id });
  });
  it('refuses everybody else and a short reason', async () => {
    for (const t of [await vice(), await anjali()]) expect(code(await exportRes(t, thread(3).id))).toBe('NOT_ALLOWED');
    const bad = await exportRes(await kiran(), thread(3).id, 'no');
    expect([status(bad), code(bad)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(getDb().chatAccess).toHaveLength(3);
  });
  it('has no phone number or email in the file', async () => {
    const r = await ok<ExportResultDto>(await exportRes(await kiran(), thread(1).id));
    expect(r.csv).not.toMatch(/(?<!\d)[6-9]\d{9}(?!\d)/);
    expect(r.csv).not.toContain('@');
  });
});

describe('privacy (CH20, R35)', () => {
  const NUMBER = /(?<!\d)\d{10,}(?!\d)/;
  function walk(v: unknown, path: string, out: string[]): void {
    if (typeof v === 'string') {
      if (/^\d{10,}$/.test(v) || NUMBER.test(v)) out.push(`${path}=${v}`);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, out));
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (/mobile|phone|email|address/i.test(k)) out.push(`${path}.${k}`);
        if (k === 'id' || /Id$/.test(k) || k === 'olderCursor') continue;
        walk(x, `${path}.${k}`, out);
      }
    }
  }
  const bad = (data: unknown): string[] => {
    const out: string[] = [];
    walk(data, '$', out);
    return out;
  };

  it('has no number, email or address in any answer to a parent', async () => {
    const t = await niravReady();
    const answers: unknown[] = [await parentList(t), await get(`${P}/unread`, t), await get(`${P}/teachers`, t), await pThread(t, thread(1).id), await pThread(t, thread(2).id)];
    answers.push(await ok(await pStartRes(t, om().id, 'BOP-0028', 'Hello sir')), await ok(await pSendRes(t, thread(1).id, 'Hello')), await post(`${P}/${thread(1).id}/read`, t), await acceptNotice(t));
    expect(bad(answers)).toEqual([]);
  });
  it('has no number, email or address in any answer to a teacher', async () => {
    const t = await harsh();
    const answers: unknown[] = [await teacherList(t), await get(`${T}/unread`, t), await get(`${T}/students`, t), await tThread(t, thread(1).id)];
    answers.push(await ok(await tStartRes(t, om().id, 'Hello')), await ok(await tSendRes(t, thread(1).id, 'Hello')), await post(`${T}/${thread(1).id}/read`, t));
    expect(bad(answers)).toEqual([]);
  });
  it('has no number, email or address in any answer to a leader', async () => {
    const t = await kiran();
    const answers: unknown[] = [await oversight(t), await get(`${L}/access-log`, t), await open(t, thread(3).id), await open(t, thread(5).id, 'Checking the chat.')];
    answers.push(await ok(await closeRes(t, thread(1).id)), await ok(await reopenRes(t, thread(1).id)), await ok(await resolveRes(t, thread(3).id, thread(3).messages[3]!.id)));
    const exp = await ok<ExportResultDto>(await exportRes(t, thread(3).id));
    const log = await post<ExportResultDto>(`${L}/access-log/export`, t);
    expect(bad(answers)).toEqual([]);
    expect(bad([exp.csv, log.csv])).toEqual([]);
  });
  it('has no number in the notes sent outside', async () => {
    const t = await niravReady();
    await post(`${P}/${thread(1).id}/read`, t);
    await tSendRes(await harsh(), thread(1).id, 'Please see the diary.');
    jump('2026-10-21', '10:35');
    await parentList(t);
    const notes = getDb().outbox.filter((m) => m.body.startsWith('New message from'));
    expect(notes.length).toBeGreaterThan(0);
    for (const m of notes) expect(NUMBER.test(m.body)).toBe(false);
  });
  it('shows no family another family\'s thread under any route', async () => {
    const t = await sejal();
    for (const id of [thread(1).id, thread(2).id, thread(3).id]) {
      expect(status(await call('GET', `${P}/${id}`, t))).toBe(404);
      expect(status(await call('POST', `${P}/${id}/messages`, t, { text: 'Hi', clientRequestId: rid() }))).toBe(404);
      expect(status(await call('POST', `${P}/${id}/read`, t))).toBe(404);
      expect(status(await call('POST', `${P}/${id}/messages/chm_x/report`, t, {}))).toBe(404);
    }
    const r = await call('GET', `${P}/${thread(1).id}`, t);
    const miss = await call('GET', `${P}/cht_none`, t);
    expect(message(r)).toBe(message(miss));
  });
  it('keeps the message text out of the security log', async () => {
    const t = await niravReady();
    await pSendRes(t, thread(1).id, 'A very private sentence about our family.');
    await open(await kiran(), thread(1).id, 'Looking at this chat.');
    expect(getDb().events.some((e) => e.detail.includes('private sentence'))).toBe(false);
    expect(getDb().events.some((e) => e.type === 'chat_message_sent' && /\d+ characters/.test(e.detail))).toBe(true);
  });
});

describe('the settings on the rules page (CH6, CHD21)', () => {
  const RULES = '/schools/sch_bop/communication/rules';
  const putRules = (t: string, over: Record<string, unknown>) => call('PUT', RULES, t, { ...rulesOfSchool(), ...over });

  it('returns the four chat settings with their defaults and the chat lines of the preview', async () => {
    const r = await get<CommunicationRulesResultDto>(RULES, await kiran());
    expect(r.rules).toMatchObject({ chatOn: true, chatOversight: 'any_thread', chatDeskFrom: '08:00', chatDeskTo: '16:00', parentsCanChat: true, chatWith: 'all_teachers' });
    expect(r.preview).toContain('Parents can start a chat with the class teacher and the subject teachers. Leaders can open any chat and every opening is recorded.');
    expect(r.preview).toContain('Teachers usually reply between 08:00 and 16:00. A message sent between 21:00 and 07:00 is delivered at 07:00.');
  });
  it('saves them with the one PUT', async () => {
    const t = await kiran();
    const r = await ok<CommunicationRulesResultDto>(await putRules(t, { chatOn: false, chatOversight: 'reported_only', chatDeskFrom: '09:30', chatDeskTo: '15:00' }));
    expect(r.rules).toMatchObject({ chatOn: false, chatOversight: 'reported_only', chatDeskFrom: '09:30', chatDeskTo: '15:00' });
    expect(rulesOfSchool()).toMatchObject({ chatOn: false, chatOversight: 'reported_only' });
    expect(r.preview.some((l) => l.includes('switched off'))).toBe(true);
    expect((await get<CommunicationRulesResultDto>(RULES, t)).rules.chatDeskFrom).toBe('09:30');
  });
  it('keeps the stored chat settings when an older client leaves the fields out', async () => {
    const t = await kiran();
    await ok(await putRules(t, { chatDeskFrom: '09:30', chatDeskTo: '15:00' }));
    const body: Record<string, unknown> = { ...rulesOfSchool(), waitMinutes: 45 };
    for (const k of ['chatOn', 'chatOversight', 'chatDeskFrom', 'chatDeskTo']) delete body[k];
    const r = await ok<CommunicationRulesResultDto>(await call('PUT', RULES, t, body));
    expect(r.rules).toMatchObject({ waitMinutes: 45, chatOn: true, chatDeskFrom: '09:30', chatDeskTo: '15:00' });
  });
  it('refuses a wrong value with the field message', async () => {
    const t = await kiran();
    const a = await putRules(t, { chatOn: 'yes' });
    expect([status(a), code(a), fields(a).chatOn]).toEqual([400, 'VALIDATION_ERROR', 'Choose On or Off.']);
    expect(fields(await putRules(t, { chatOversight: 'x' })).chatOversight).toBe('Choose who can open a chat.');
    expect(fields(await putRules(t, { chatDeskFrom: '8am' })).chatDeskFrom).toBe('Enter a time like 08:00.');
    expect(fields(await putRules(t, { chatDeskFrom: '10:00', chatDeskTo: '10:00' })).chatDeskTo).toBe('Reply hours need two different times.');
    expect(fields(await putRules(t, { chatDeskFrom: '16:00', chatDeskTo: '09:00' })).chatDeskTo).toBe('Reply hours must end after they start.');
    expect(rulesOfSchool().chatDeskFrom).toBe('08:00');
  });
  it('lets only the Principal save and lets the Vice Principal and the Administrative Officer read', async () => {
    expect(code(await putRules(await vice(), { chatOn: false }))).toBe('NOT_ALLOWED');
    expect(code(await putRules(await rohan(), { chatOn: false }))).toBe('NOT_ALLOWED');
    for (const t of [await vice(), await rohan()]) expect((await get<CommunicationRulesResultDto>(RULES, t)).rules.chatOn).toBe(true);
  });
});

describe('the school switch (CH6, CHD7)', () => {
  beforeEach(() => {
    rulesOfSchool().chatOn = false;
  });
  it('refuses a new thread and a new message from everybody with CHAT_OFF', async () => {
    const p = await niravReady();
    for (const r of [await pSendRes(p, thread(1).id, 'Hi'), await pStartRes(p, om().id, 'BOP-0028', 'Hi'), await tSendRes(await harsh(), thread(1).id, 'Hi'), await tStartRes(await harsh(), om().id, 'Hi')]) {
      expect([status(r), code(r), message(r)]).toEqual([409, 'CHAT_OFF', 'Chat is switched off by the school.']);
    }
    expect(thread(1).messages).toHaveLength(8);
  });
  it('still reads everything and says why the box is off', async () => {
    const p = await niravReady();
    const l = await parentList(p);
    expect(l).toMatchObject({ enabled: false, offReason: 'Chat is switched off by the school.' });
    expect(l.can.start).toBe(false);
    expect(l.startReason).toBe('Chat is switched off by the school.');
    expect(l.items).toHaveLength(2);
    const d = await pThread(p, thread(1).id);
    expect(d.can.send).toBe(false);
    expect(d.sendReason).toBe('Chat is switched off by the school.');
    expect(d.messages).toHaveLength(8);
    expect((await get<ChatUnreadDto>(`${P}/unread`, p)).enabled).toBe(false);
    expect((await teacherList(await harsh())).enabled).toBe(false);
    expect((await oversight(await kiran())).enabled).toBe(false);
  });
  it('still lets people open the thread, mark read and report', async () => {
    const p = await niravReady();
    expect(status(await call('POST', `${P}/${thread(1).id}/read`, p))).toBe(200);
    expect(status(await call('POST', `${P}/${thread(1).id}/messages/${thread(1).messages[6]!.id}/report`, p, {}))).toBe(200);
    expect(status(await openRes(await kiran(), thread(1).id, 'Looking at this chat.'))).toBe(200);
  });
});

describe('a thread that is read only (CH5)', () => {
  it('is read only when the teacher left, with the sentence for both sides', async () => {
    staffOf('BOP-0028').status = 'left';
    const p = await niravReady();
    const d = await pThread(p, thread(1).id);
    expect(d.state).toBe('read_only');
    expect(d.stateText).toBe('Harsh Waghela no longer teaches Aarav. Start a chat with the new teacher.');
    expect(d.can.send).toBe(false);
    expect(d.sendReason).toBe(d.stateText);
    const r = await pSendRes(p, thread(1).id, 'Hello');
    expect([status(r), code(r)]).toEqual([409, 'THREAD_READ_ONLY']);
    expect(message(r)).toBe(d.stateText);
    expect((await oversight(await kiran())).tiles.readOnly).toBe(1);
    expect((await oversight(await kiran(), { state: 'read_only' })).items[0]!.id).toBe(thread(1).id);
  });
  it('is read only when the teacher no longer teaches the child, and open again when she does', async () => {
    const db = getDb();
    const savedAllocations = db.subjectAllocations.filter((a) => a.staffId === 'BOP-0029');
    const savedEntries = db.timetableEntries.filter((e) => e.staffId === 'BOP-0029');
    db.subjectAllocations = db.subjectAllocations.filter((a) => a.staffId !== 'BOP-0029' || a.divisionId !== db.enrolments.find((e) => e.studentId === aarav().id)!.divisionId);
    const d2a = db.enrolments.find((e) => e.studentId === aarav().id)!.divisionId!;
    const versions = new Set(db.timetableVersions.filter((v) => v.divisionId === d2a).map((v) => v.id));
    db.timetableEntries = db.timetableEntries.filter((e) => !(e.staffId === 'BOP-0029' && versions.has(e.versionId)));
    const p = await niravReady();
    expect((await pThread(p, thread(2).id)).state).toBe('read_only');
    expect((await pThread(p, thread(2).id)).can.send).toBe(false);
    db.subjectAllocations.push(...savedAllocations);
    db.timetableEntries.push(...savedEntries);
    expect((await pThread(p, thread(2).id)).state).toBe('open');
  });
  it('is read only when the year is not the Current one, and says so', async () => {
    getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.status = 'closed';
    const p = await niravReady();
    const l = await parentList(p);
    expect(l.readOnlyReason).toBe('This school year is closed.');
    expect(l.can.start).toBe(false);
    const d = await pThread(p, thread(1).id);
    expect(d).toMatchObject({ state: 'read_only', stateText: 'This school year is closed. This chat is kept for reading.' });
    expect(code(await pSendRes(p, thread(1).id, 'Hello'))).toBe('THREAD_READ_ONLY');
  });
  it('lets the parent start a chat with the new teacher of the child', async () => {
    const db = getDb();
    const p = await niravReady();
    staffOf('BOP-0028').status = 'left';
    const row = db.classTeachers.find((c) => c.staffId === 'BOP-0028')!;
    const other = staffOf('BOP-0029');
    db.classTeachers.push({ ...row, id: 'ct_new', staffId: other.id, role: 'class', from: '2026-04-01', to: undefined as never });
    const teachers = await get<ParentChatTeachersDto>(`${P}/teachers`, p, { childId: aarav().id });
    expect(teachers.children[0]!.teachers.map((t) => t.staffId)).not.toContain('BOP-0028');
  });
});

describe('the school lock (CH25)', () => {
  it('lets people read but refuses starts and sends of a suspended school with the lock code', async () => {
    const p = await niravReady();
    const h = await harsh();
    school().status = 'suspended';
    expect(status(await call('GET', P, p))).toBe(200);
    expect((await pThread(p, thread(1).id)).can.send).toBe(false);
    const a = await pSendRes(p, thread(1).id, 'Hello');
    expect([status(a), code(a)]).toEqual([403, 'SCHOOL_SUSPENDED']);
    expect(code(await pStartRes(p, om().id, 'BOP-0028', 'Hello'))).toBe('SCHOOL_SUSPENDED');
    expect(code(await tSendRes(h, thread(1).id, 'Hello'))).toBe('SCHOOL_SUSPENDED');
    expect(code(await tStartRes(h, om().id, 'Hello'))).toBe('SCHOOL_SUSPENDED');
    expect(code(await call('POST', `${P}/${thread(1).id}/messages/${thread(1).messages[6]!.id}/report`, p, {}))).toBe('SCHOOL_SUSPENDED');
  });
  it('freezes the leaders\' changes of an archived school but not their reading', async () => {
    const k = await kiran();
    school().status = 'archived';
    expect(status(await call('GET', L, k))).toBe(200);
    expect(code(await closeRes(k, thread(1).id))).toBe('SCHOOL_ARCHIVED');
    expect(code(await reopenRes(k, thread(4).id))).toBe('SCHOOL_ARCHIVED');
    expect(code(await resolveRes(k, thread(3).id, thread(3).messages[3]!.id))).toBe('SCHOOL_ARCHIVED');
    expect(status(await openRes(k, thread(3).id, 'Looking at this chat.'))).toBe(200);
  });
});
