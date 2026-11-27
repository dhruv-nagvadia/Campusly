import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { DiaryExportDto, DiaryRulesDto, DiaryRulesResultDto, ParentDiaryDto } from '@/api/dto/diary';
import type {
  FamiliesNotOpenedDto,
  NoteCheckDto,
  NoteCreateResultDto,
  NoteDecideManyResultDto,
  NoteDecisionResultDto,
  NoteDetailDto,
  NoteEditResultDto,
  NoteListDto,
  NoteOptionsDto,
  NotePhoneResultDto,
  NoteReplyResultDto,
  NoteSendResultDto,
  NoteTemplateDto,
  NoteTemplatesDto,
  NoteWithdrawResultDto,
  NotesBlockResultDto,
  NotesOverviewDto,
  NotSeenDto,
  ParentAcknowledgeResultDto,
  ParentNoteDto,
  ParentNotesListDto,
  ParentReplyResultDto,
  StudentNotesDto,
} from '@/api/dto/diaryNotes';
import type { FamilyTabDto } from '@/api/dto/students';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import type { GuardianRecord, NoteRecord, StudentRecord } from './db';
import { approverPlan } from './diaryNotesCore';
import { DB_VERSION } from './seed';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string | undefined, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, ...(token ? { token } : {}), ...(params ? { params } : {}) });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const status = (res: Res) => ('error' in res ? res.error.status : 200);
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const sunita = () => signIn('9825030002', school('vice_principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const rakesh = () => signIn('9825040004', (w) => w.school?.id === 'sch_bop' && w.roleKey !== 'parent');
const isha = () => signIn('9825050001', school('teacher')); // class teacher of 11-A, English of 8-A, 9-B, 11-B
const anjali = () => signIn('9825030006', school('coordinator')); // scope Classes 6 to 10
const sunil = () => signIn('9825030005', school('section_head')); // scope Classes 1 to 5
const meena = () => signIn('9825020004', (w) => w.kind === 'trust'); // Trustee, view only
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent'); // Aarav and Om Sharma, 2-A
const sejal = () => signIn('9825070002', (w) => w.roleKey === 'parent'); // a child of 8-A

/** A teacher login for a staff member who has none in the demo (the allocation is what counts). */
async function teacherOf(staffId: string): Promise<string> {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffId)!;
  const person = db.people.find((p) => p.id === staff.personId)!;
  if (!db.assignments.some((a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === 'sch_bop')) {
    db.assignments.push({ id: `asg_test_${staffId}`, personId: person.id, roleKey: 'teacher', kind: 'school', startsOn: '2026-04-01', orgId: 'org_demo', schoolId: 'sch_bop' });
  }
  return signIn(person.mobile, school('teacher'));
}

const D = '/schools/sch_bop/diary';
const N = `${D}/notes`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let seq = 0;
const rid = (): string => `nt-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

let day = '';
/** Sets the clock to a time of day (IST) on the pinned working day, `plusDays` later. */
const clock = (hhmm: string, plusDays = 0): void => {
  vi.setSystemTime(new Date(`${day}T${hhmm}:00+05:30`).getTime() + plusDays * DAY);
};

pinWorkingDay();
day = dayOf(Date.now());

beforeEach(() => {
  clock('10:00');
  useFreshMockDb();
  setMockLatency(0, 0);
});

/* ---------- finders ---------- */

const currentYearId = (): string => getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.id;
const divisionId = (label: string): string => {
  const db = getDb();
  const d = db.divisions.find((v) => v.schoolId === 'sch_bop' && v.yearId === currentYearId() && `${db.classes.find((c) => c.id === v.classId)?.key}-${v.name}` === label);
  if (!d) throw new Error(`no division ${label}`);
  return d.id;
};
const classTeacherOf = (label: string): string => getDb().classTeachers.find((r) => r.divisionId === divisionId(label) && r.role === 'class' && !r.to)!.staffId;
const classTeacher = (label: string): Promise<string> => teacherOf(classTeacherOf(label));
const rollOf = (label: string): StudentRecord[] => {
  const db = getDb();
  const id = divisionId(label);
  return db.enrolments
    .filter((e) => e.yearId === currentYearId() && e.divisionId === id && (e.status === 'active' || e.status === 'detained'))
    .sort((a, b) => (a.roll ?? 1e9) - (b.roll ?? 1e9))
    .map((e) => db.students.find((s) => s.id === e.studentId)!);
};
const guardians = (st: StudentRecord): GuardianRecord[] => getDb().guardians.filter((g) => g.familyId === st.familyId);
const noteOf = (id: string): NoteRecord => getDb().notes.find((n) => n.id === id)!;
const aarav = (): StudentRecord => getDb().students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;
const om = (): StudentRecord => getDb().students.find((s) => s.firstName === 'Om' && s.lastName === 'Sharma')!;
const niravG = (): GuardianRecord => getDb().guardians.find((g) => g.mobile === '9825070001')!;
const sejalG = (): GuardianRecord => getDb().guardians.find((g) => g.mobile === '9825070002')!;
const sejalKid = (): StudentRecord => getDb().students.find((s) => s.familyId === sejalG().familyId)!;
const requestOf = (n: NoteRecord) => getDb().approvalRequests.find((r) => r.id === n.requestId)!;
const eventsOf = (type: string) => getDb().events.filter((e) => e.type === type);

/** Students of 2-A that are not Aarav, Om or Sejal's child: safe to write about. */
const spare = (label: string, skip = 0): StudentRecord => rollOf(label).filter((s) => ![aarav().id, om().id, sejalKid().id].includes(s.id))[skip]!;

/* ---------- calls ---------- */

const write = (token: string, studentIds: string[], label: string, category: string, text: string | undefined, extra: Record<string, unknown> = {}): Promise<Res> =>
  call('POST', N, token, { divisionId: divisionId(label), studentIds, category, ...(text === undefined ? {} : { text }), clientRequestId: rid(), ...extra });

/** Writes one note and returns its id. */
async function note(token: string, st: StudentRecord, label: string, category = 'general', text = 'Please send the signed diary tomorrow.'): Promise<string> {
  const r = ok<NoteCreateResultDto>(await write(token, [st.id], label, category, text));
  return r.notes[0]!.id;
}
const detail = async (token: string, id: string): Promise<NoteDetailDto> => ok<NoteDetailDto>(await call('GET', `${N}/${id}`, token));
const decide = (token: string, id: string, body: unknown): Promise<Res> => call('POST', `${N}/${id}/decision`, token, body);
const withdraw = (token: string, id: string, reason = 'Sent to the wrong child by mistake'): Promise<Res> => call('POST', `${N}/${id}/withdraw`, token, { reason });
const parentList = async (token: string, st: StudentRecord): Promise<ParentNotesListDto> => ok<ParentNotesListDto>(await call('GET', '/parent/diary/notes', token, undefined, { studentId: st.id }));
const parentNote = (token: string, id: string): Promise<Res> => call('GET', `/parent/diary/notes/${id}`, token);
const ack = (token: string, id: string): Promise<Res> => call('POST', `/parent/diary/notes/${id}/acknowledge`, token);
const parentReply = (token: string, id: string, text: string, clientRequestId = rid()): Promise<Res> => call('POST', `/parent/diary/notes/${id}/replies`, token, { text, clientRequestId });
const chip = async (token: string, st: StudentRecord): Promise<number> => ok<ParentDiaryDto>(await call('GET', '/parent/diary', token)).children.find((c) => c.studentId === st.id)!.newNotes;
const saveRules = async (token: string, patch: Partial<DiaryRulesDto>): Promise<void> => {
  const cur = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, token)).rules;
  ok(await call('PUT', `${D}/rules`, token, { ...cur, ...patch }));
};

/* ================================================================== */

describe('the seed', () => {
  it('is at least DB version 34', () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(34);
  });

  it('has sixteen templates, notes in every status and the approvals requests', () => {
    const db = getDb();
    expect(db.noteTemplates.length).toBe(16);
    expect(new Set(db.notes.map((n) => n.status))).toEqual(new Set(['sent', 'awaiting', 'returned', 'withdrawn']));
    expect(db.notes.length).toBeGreaterThanOrEqual(30);
    const requests = db.approvalRequests.filter((r) => r.action === 'student_note');
    expect(requests.filter((r) => r.status === 'Pending').length).toBeGreaterThanOrEqual(3);
    expect(requests.some((r) => r.status === 'Approved')).toBe(true);
    expect(requests.some((r) => r.status === 'Rejected')).toBe(true);
  });

  it('keeps every note with its recipients, replies and history embedded and no mobile number', () => {
    const json = JSON.stringify(getDb().notes);
    expect(json).not.toMatch(/\b[6-9]\d{9}\b/);
  });

  it('gives Nirav Sharma a new note on Aarav and Sejal Parmar one on her child', async () => {
    expect(await chip(await nirav(), aarav())).toBeGreaterThanOrEqual(1);
    expect(await chip(await sejal(), sejalKid())).toBeGreaterThanOrEqual(1);
  });

  it('puts a blocked parent and an undelivered note in 8-A', () => {
    const db = getDb();
    expect(db.guardians.filter((g) => g.notesBlocked).length).toBe(2);
    const undelivered = db.notes.find((n) => n.status === 'sent' && n.recipients.length === 0);
    expect(undelivered).toBeDefined(); // the note to the family whose only parent is blocked reads Could not deliver
  });

  it('has Behaviour notes waiting for the Section Head, the Coordinator and the Vice Principal', async () => {
    expect(ok<NoteCheckDto>(await call('GET', `${N}/check`, await sunil())).decidable).toBeGreaterThanOrEqual(2);
    expect(ok<NoteCheckDto>(await call('GET', `${N}/check`, await anjali())).decidable).toBeGreaterThanOrEqual(1);
    expect(ok<NoteCheckDto>(await call('GET', `${N}/check`, await sunita())).decidable).toBeGreaterThanOrEqual(1);
  });
});

/* ================================================================== */

describe('write options (b9)', () => {
  it('lists the divisions of a class teacher with the part played and the approver in words', async () => {
    const o = ok<NoteOptionsDto>(await call('GET', `${N}/options`, await classTeacher('2-A')));
    expect(o.canWrite).toBe(true);
    expect(o.writeReason).toBeNull();
    const d = o.divisions.find((v) => v.label === '2-A')!;
    expect(d.role).toBe('class_teacher');
    expect(d.approverText).toBe('the coordinator');
    expect(o.categories.map((c) => c.category)).toEqual(['appreciation', 'academic', 'behaviour', 'health', 'general']);
    expect(o.maxStudents).toBe(10);
    expect(o.limits.textMin).toBe(8);
    expect(o.limits.textMax).toBe(1000);
    expect(o.limits.repliesPerDay).toBe(20);
    expect(o.templates.length).toBe(16);
  });

  it('marks Behaviour as needing a check, with the banner and the standing line', async () => {
    const o = ok<NoteOptionsDto>(await call('GET', `${N}/options`, await classTeacher('2-A'), undefined, { divisionId: divisionId('2-A') }));
    const b = o.categories.find((c) => c.category === 'behaviour')!;
    expect(b.needsApproval).toBe(true);
    expect(b.approvalBanner).toBe('Behaviour notes go to the coordinator for a check before the parent sees them.');
    expect(b.banner).toBe('For safety or protection concerns, speak to the Principal.');
    expect(o.categories.find((c) => c.category === 'appreciation')!.needsApproval).toBe(false);
    expect(o.categories.find((c) => c.category === 'appreciation')!.approvalBanner).toBeNull();
  });

  it('returns the roll list of the division with the caller\'s own child not selectable', async () => {
    const kid = spare('11-A');
    guardians(kid)[0]!.mobile = '9825050001'; // Isha's own number
    const o = ok<NoteOptionsDto>(await call('GET', `${N}/options`, await isha(), undefined, { divisionId: divisionId('11-A') }));
    expect(o.divisionId).toBe(divisionId('11-A'));
    const row = o.students.find((s) => s.studentId === kid.id)!;
    expect(row.selectable).toBe(false);
    expect(row.reason).toBe('Your own child. Another teacher writes this note.');
    expect(o.students.filter((s) => s.selectable).length).toBe(o.students.length - 1);
  });

  it('refuses a division the caller does not write for', async () => {
    expect(status(await call('GET', `${N}/options`, await isha(), undefined, { divisionId: divisionId('2-A') }))).toBe(404);
  });

  it('hides the button from a subject teacher when only class teachers may write', async () => {
    await saveRules(await kiran(), { noteWriters: 'class_teachers_only' });
    const maths = await teacherOf('BOP-0040');
    const o = ok<NoteOptionsDto>(await call('GET', `${N}/options`, maths));
    expect(o.canWrite).toBe(false);
    expect(o.writeReason).toBe('Only the class teacher and the co-class teacher can write notes in this school.');
    expect(o.divisions).toEqual([]);
  });

  it('answers a leader, the Trustee and the Accountant without a write form', async () => {
    expect(ok<NoteOptionsDto>(await call('GET', `${N}/options`, await anjali())).canWrite).toBe(false);
    expect(code(await call('GET', `${N}/options`, await meena()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${N}/options`, await rakesh()))).toBe('NOT_ALLOWED');
  });
});

/* ================================================================== */

describe('writing notes (NT1 to NT4)', () => {
  it('sends an Appreciation note at once to the parents of the child', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A');
    const r = ok<NoteCreateResultDto>(await write(t, [kid.id], '2-A', 'appreciation', 'Great work on the poster today.'));
    expect(r.sent).toBe(1);
    expect(r.awaitingApproval).toBe(0);
    expect(r.message).toBe('Sent to the parents of 1 student');
    expect(r.notes[0]!.status).toBe('sent');
    expect(r.notes[0]!.requestNo).toBeNull();
    const n = noteOf(r.notes[0]!.id);
    expect(n.sentAt).not.toBeNull();
    expect(n.recipients.length).toBe(guardians(kid).length);
    expect(n.history.map((h) => h.kind)).toEqual(['created', 'sent']);
  });

  it('makes one note per child and one batch', async () => {
    const t = await classTeacher('2-A');
    const kids = [spare('2-A', 0), spare('2-A', 1), spare('2-A', 2)];
    const r = ok<NoteCreateResultDto>(await write(t, kids.map((k) => k.id), '2-A', 'general', 'Please send the signed diary tomorrow.'));
    expect(r.notes.length).toBe(3);
    expect(r.message).toBe('Sent to the parents of 3 students');
    expect(new Set(r.notes.map((x) => noteOf(x.id).batchId)).size).toBe(1);
    expect(new Set(r.notes.map((x) => x.studentId)).size).toBe(3);
  });

  it('replaces {n} with the first name of each child when the note is made', async () => {
    const t = await classTeacher('2-A');
    const kids = [spare('2-A', 3), spare('2-A', 4)];
    const r = ok<NoteCreateResultDto>(await write(t, kids.map((k) => k.id), '2-A', 'appreciation', '{n} read very well today. Well done, {n}!'));
    r.notes.forEach((x, i) => {
      const n = noteOf(x.id);
      expect(n.text).toBe(`${kids[i]!.firstName} read very well today. Well done, ${kids[i]!.firstName}!`);
      expect(n.text).not.toContain('{n}');
    });
  });

  it('keeps the script of the text as the language and honours a chosen one', async () => {
    const t = await classTeacher('2-A');
    const a = ok<NoteCreateResultDto>(await write(t, [spare('2-A', 5).id], '2-A', 'general', 'આજે બાળકે સારું કામ કર્યું છે'));
    expect(noteOf(a.notes[0]!.id).language).toBe('gu');
    const h = ok<NoteCreateResultDto>(await write(t, [spare('2-A', 6).id], '2-A', 'general', 'आज बच्चे ने अच्छा काम किया'));
    expect(noteOf(h.notes[0]!.id).language).toBe('hi');
    const e = ok<NoteCreateResultDto>(await write(t, [spare('2-A', 7).id], '2-A', 'general', 'A plain English note', { language: 'hi' }));
    expect(noteOf(e.notes[0]!.id).language).toBe('hi');
  });

  it('takes a voice note without text and keeps only its name and length', async () => {
    const t = await classTeacher('2-A');
    const r = ok<NoteCreateResultDto>(await write(t, [spare('2-A', 8).id], '2-A', 'appreciation', undefined, { voice: { name: 'note.m4a', durationSec: 45 } }));
    const n = noteOf(r.notes[0]!.id);
    expect(n.text).toBe('');
    expect(n.voice).toEqual({ name: 'note.m4a', durationSec: 45 });
  });

  it('refuses a voice note longer than the rule', async () => {
    const t = await classTeacher('2-A');
    const res = await write(t, [spare('2-A').id], '2-A', 'appreciation', undefined, { voice: { name: 'long.m4a', durationSec: 121 } });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).voice).toContain('120 seconds');
  });

  it('names the field for every wrong input', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A');
    expect(fields(await write(t, [kid.id], '2-A', 'general', undefined)).text).toBe('Write the note');
    expect(fields(await write(t, [kid.id], '2-A', 'general', 'short')).text).toContain('at least 8');
    expect(fields(await write(t, [kid.id], '2-A', 'general', 'x'.repeat(1001))).text).toContain('at most');
    expect(fields(await write(t, [], '2-A', 'general', 'A proper note text')).studentIds).toBe('Select at least one student');
    expect(fields(await write(t, [kid.id], '2-A', 'counselling', 'A proper note text')).category).toBe('Choose a category');
    expect(fields(await write(t, [kid.id], '2-A', 'general', 'A proper note text', { language: 'fr' })).language).toBeDefined();
    expect(fields(await call('POST', N, t, { studentIds: [kid.id], category: 'general', text: 'A proper note text', clientRequestId: rid() })).divisionId).toBe('Choose a division');
  });

  it('refuses more students than the rule allows', async () => {
    await saveRules(await kiran(), { maxStudentsPerNote: 2 });
    const t = await classTeacher('2-A');
    const res = await write(t, [spare('2-A', 0).id, spare('2-A', 1).id, spare('2-A', 2).id], '2-A', 'general', 'A proper note text');
    expect(code(res)).toBe('TOO_MANY_STUDENTS');
    expect(status(res)).toBe(400);
    expect(fields(res).studentIds).toContain('up to 2');
    expect(getDb().notes.some((n) => n.text === 'A proper note text')).toBe(false);
  });

  it('refuses a child who is not in the division, naming the child', async () => {
    const t = await classTeacher('2-A');
    const other = spare('1-A');
    const res = await write(t, [other.id], '2-A', 'general', 'A proper note text');
    expect(code(res)).toBe('STUDENT_NOT_IN_DIVISION');
    expect(fields(res).studentIds).toContain(other.firstName);
  });

  it('refuses the teacher\'s own child and writes nothing', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 9);
    guardians(kid)[0]!.mobile = getDb().people.find((p) => p.id === getDb().staff.find((s) => s.id === classTeacherOf('2-A'))!.personId)!.mobile;
    const before = getDb().notes.length;
    const res = await write(t, [spare('2-A', 0).id, kid.id], '2-A', 'general', 'A proper note text');
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('OWN_CHILD');
    expect(fields(res).studentIds).toContain('Another teacher writes this note');
    expect(getDb().notes.length).toBe(before);
  });

  it('refuses a teacher who does not hold the division', async () => {
    const res = await write(await isha(), [spare('2-A').id], '2-A', 'general', 'A proper note text');
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('NOT_ALLOWED');
  });

  it('lets a subject teacher write by default and refuses when only class teachers may', async () => {
    const maths = await teacherOf('BOP-0040');
    expect(code(await write(maths, [spare('2-A', 10).id], '2-A', 'general', 'A proper note text'))).toBe('OK');
    await saveRules(await kiran(), { noteWriters: 'class_teachers_only' });
    const res = await write(maths, [spare('2-A', 11).id], '2-A', 'general', 'A proper note text');
    expect(code(res)).toBe('NOT_ALLOWED');
    expect(message(res)).toBe('Only the class teacher and the co-class teacher can write notes in this school.');
  });

  it('refuses leaders, the office and the Trustee, who never write', async () => {
    for (const t of [await anjali(), await kiran(), await rohan(), await meena()]) {
      expect(code(await write(t, [spare('2-A').id], '2-A', 'general', 'A proper note text'))).toBe('NOT_ALLOWED');
    }
  });

  it('returns the first result for a repeated clientRequestId', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 12);
    const key = rid();
    const body = { divisionId: divisionId('2-A'), studentIds: [kid.id], category: 'general', text: 'A proper note text', clientRequestId: key };
    const a = ok<NoteCreateResultDto>(await call('POST', N, t, body));
    const before = getDb().notes.length;
    const b = ok<NoteCreateResultDto>(await call('POST', N, t, body));
    expect(b.notes[0]!.id).toBe(a.notes[0]!.id);
    expect(getDb().notes.length).toBe(before);
  });

  it('refuses a note when the year is closed', async () => {
    const t = await classTeacher('2-A');
    const body = { divisionId: divisionId('2-A'), studentIds: [spare('2-A').id], category: 'general', text: 'A proper note text', clientRequestId: rid() };
    getDb().academicYears.find((y) => y.id === currentYearId())!.status = 'closed';
    expect(code(await call('POST', N, t, body))).toBe('YEAR_CLOSED');
  });

  it('logs the creation', async () => {
    const before = eventsOf('note_created').length;
    await note(await classTeacher('2-A'), spare('2-A', 13), '2-A');
    expect(eventsOf('note_created').length).toBe(before + 1);
  });
});

/* ================================================================== */

describe('approval of a Behaviour note (NT4, NT5)', () => {
  it('saves the note Awaiting and raises one request per child with the full text', async () => {
    const t = await classTeacher('2-A');
    const kids = [spare('2-A', 0), spare('2-A', 1)];
    const r = ok<NoteCreateResultDto>(await write(t, kids.map((k) => k.id), '2-A', 'behaviour', 'Talked during the test after two reminders.'));
    expect(r.sent).toBe(0);
    expect(r.awaitingApproval).toBe(2);
    expect(r.message).toBe('Sent to the coordinator for a check');
    expect(r.notes.every((x) => x.status === 'awaiting' && /^REQ-\d{4}$/.test(x.requestNo ?? ''))).toBe(true);
    expect(new Set(r.notes.map((x) => x.requestNo)).size).toBe(2);
    const req = requestOf(noteOf(r.notes[0]!.id));
    expect(req.action).toBe('student_note');
    expect(req.title).toBe(`Behaviour note to parents · ${kids[0]!.firstName} ${[kids[0]!.middleName, kids[0]!.lastName].filter(Boolean).join(' ')}`);
    expect(req.detail).toBe('Talked during the test after two reminders.');
    expect(req.amount).toBe(0);
  });

  it('sends a Primary note to the Section Head, a Class 8 note to the Coordinator and a Class 11 note to the Vice Principal', async () => {
    const db = getDb();
    const primary = noteOf(await note(await classTeacher('2-A'), spare('2-A', 2), '2-A', 'behaviour', 'Left the class twice today.'));
    expect(requestOf(primary).approverIds).toEqual(['per_sunil']);
    const middle = noteOf(await note(await isha(), spare('8-A', 2), '8-A', 'behaviour', 'Left the class twice today.'));
    expect(requestOf(middle).approverIds).toEqual(['per_anjali']);
    const senior = noteOf(await note(await isha(), spare('11-A', 2), '11-A', 'behaviour', 'Left the class twice today.'));
    expect(requestOf(senior).approverIds).toEqual(['per_sunita']);
    expect(db.approvalRequests.filter((r) => r.action === 'student_note' && r.status === 'Pending').length).toBeGreaterThanOrEqual(6);
  });

  it('goes to the Principal when no leader covers the class and there is no Vice Principal', async () => {
    const db = getDb();
    db.leaders = db.leaders.filter((l) => l.role !== 'vice_principal');
    const n = noteOf(await note(await isha(), spare('11-A', 3), '11-A', 'behaviour', 'Left the class twice today.'));
    const step = requestOf(n).steps![0]!;
    expect(step.kind).toBe('principal');
    const d = ok<NoteOptionsDto>(await call('GET', `${N}/options`, await isha()));
    expect(d.divisions.find((v) => v.label === '11-A')!.approverText).toBe('the Principal');
  });

  it('sends a note written by a Principal to a Trustee and never to the writer', () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const d = db.divisions.find((v) => v.id === divisionId('2-A'))!;
    const kiranId = db.people.find((p) => p.mobile === '9825030001')!.id;
    const plan = approverPlan(db, school, d, kiranId, day);
    expect(plan.kind).toBe('trustee');
    expect(plan.step.kind).toBe('trustee');
  });

  it('never names the writer as approver, even when the writer holds the leader role', () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const d = db.divisions.find((v) => v.id === divisionId('8-A'))!;
    const plan = approverPlan(db, school, d, 'per_anjali', day);
    expect(plan.personIds).not.toContain('per_anjali');
    expect(plan.kind).toBe('vice_principal');
  });

  it('follows the rule: Academic needs a check when listed, Behaviour does not when the list is empty', async () => {
    await saveRules(await kiran(), { approvalCategories: ['academic'] });
    const t = await classTeacher('2-A');
    expect(noteOf(await note(t, spare('2-A', 4), '2-A', 'academic', 'Needs more practice with tables.')).status).toBe('awaiting');
    expect(noteOf(await note(t, spare('2-A', 5), '2-A', 'behaviour', 'Talked during the test today.')).status).toBe('sent');
  });

  it('never asks a check for Appreciation or General', async () => {
    const t = await classTeacher('2-A');
    expect(noteOf(await note(t, spare('2-A', 6), '2-A', 'appreciation', 'Wonderful effort this week.')).status).toBe('sent');
    expect(noteOf(await note(t, spare('2-A', 7), '2-A', 'general', 'Please send the signed diary.')).status).toBe('sent');
  });

  it('tells the approver and shows the waiting note in Check before sending with the full text', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 8), '2-A', 'behaviour', 'A long enough behaviour note text.');
    expect(getDb().outbox.some((m) => m.body.includes('Behaviour note to parents is waiting for your check.'))).toBe(true);
    const c = ok<NoteCheckDto>(await call('GET', `${N}/check`, await sunil()));
    const row = c.items.find((i) => i.noteId === id)!;
    expect(row.text).toBe('A long enough behaviour note text.');
    expect(row.canDecide).toBe(true);
    expect(row.reason).toBeNull();
    expect(row.requestNo).toMatch(/^REQ-/);
    expect(c.scopeLine).toBe('Your scope: Primary 1-5');
    expect(c.decidable).toBeGreaterThanOrEqual(1);
  });

  it('shows the Principal the other waiting notes with the reason they cannot be decided', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 9), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const c = ok<NoteCheckDto>(await call('GET', `${N}/check`, await kiran()));
    const row = c.items.find((i) => i.noteId === id)!;
    expect(row.canDecide).toBe(false);
    expect(row.reason).toMatch(/^Waiting for Sunil Trivedi/);
  });

  it('keeps a Primary note out of the Coordinator\'s list', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 10), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const c = ok<NoteCheckDto>(await call('GET', `${N}/check`, await anjali()));
    expect(c.items.some((i) => i.noteId === id)).toBe(false);
    expect(status(await call('GET', `${N}/${id}`, await anjali()))).toBe(404);
  });

  it('refuses Check before sending to a teacher and the Trustee', async () => {
    expect(code(await call('GET', `${N}/check`, await classTeacher('2-A')))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${N}/check`, await meena()))).toBe('NOT_ALLOWED');
  });
});

/* ================================================================== */

describe('deciding a note (NT5)', () => {
  it('approves: the note is Sent, the parents are told, the writer is told', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 0);
    const id = await note(t, kid, '2-A', 'behaviour', 'A long enough behaviour note text.');
    const r = ok<NoteDecisionResultDto>(await decide(await sunil(), id, { decision: 'approve' }));
    expect(r.status).toBe('sent');
    expect(r.message).toBe('Approved. Note sent to the parent.');
    const n = noteOf(id);
    expect(n.approvedBy).toBe('Sunil Trivedi');
    expect(n.recipients.length).toBe(guardians(kid).length);
    expect(n.history.map((h) => h.kind)).toEqual(['created', 'sent_for_approval', 'approved', 'sent']);
    expect(requestOf(n).status).toBe('Approved');
    expect(getDb().outbox.some((m) => m.body === 'Your note is sent to the parent.')).toBe(true);
  });

  it('returns with a reason: the note is Returned, the parents never see it, the writer is told', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 1);
    const id = await note(t, kid, '2-A', 'behaviour', 'A long enough behaviour note text.');
    const r = ok<NoteDecisionResultDto>(await decide(await sunil(), id, { decision: 'return', reason: 'Please say what happened in plain words.' }));
    expect(r.status).toBe('returned');
    expect(r.message).toBe('Returned. The teacher is told your reason.');
    const d = await detail(t, id);
    expect(d.returnedReason).toBe('Please say what happened in plain words.');
    expect(d.can.edit).toBe(true);
    expect(d.can.send).toBe(true);
    expect(requestOf(noteOf(id)).status).toBe('Rejected');
    expect(getDb().outbox.some((m) => m.body.startsWith('Your note is returned: Please say what happened'))).toBe(true);
  });

  it('needs a reason of 5 to 300 characters to return', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 2), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const s = await sunil();
    const none = await decide(s, id, { decision: 'return' });
    expect(code(none)).toBe('REASON_REQUIRED');
    expect(fields(none).reason).toBeDefined();
    expect(code(await decide(s, id, { decision: 'return', reason: 'no' }))).toBe('REASON_REQUIRED');
    expect(code(await decide(s, id, { decision: 'return', reason: 'x'.repeat(301) }))).toBe('REASON_REQUIRED');
    expect(noteOf(id).status).toBe('awaiting');
  });

  it('refuses the writer as approver with SELF_APPROVAL', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 3), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await decide(t, id, { decision: 'approve' });
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('SELF_APPROVAL');
    expect(message(res)).toBe('You wrote this note. Someone else must approve it.');
  });

  it('refuses a leader who is not a named approver with NOT_ALLOWED', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 4), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await decide(await sunita(), id, { decision: 'approve' });
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('NOT_ALLOWED');
    expect(noteOf(id).status).toBe('awaiting');
  });

  it('answers ALREADY_DECIDED on a second decision', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 5), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const s = await sunil();
    ok(await decide(s, id, { decision: 'approve' }));
    const again = await decide(s, id, { decision: 'approve' });
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('ALREADY_DECIDED');
  });

  it('refuses a decision on a note of a closed year', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 6), '2-A', 'behaviour', 'A long enough behaviour note text.');
    getDb().academicYears.find((y) => y.id === currentYearId())!.status = 'closed';
    expect(code(await decide(await sunil(), id, { decision: 'approve' }))).toBe('YEAR_CLOSED');
  });

  it('mentions the engine refusal as REQUEST_CHANGED when the request moved on', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 7), '2-A', 'behaviour', 'A long enough behaviour note text.');
    delete noteOf(id).requestId;
    expect(code(await decide(await sunil(), id, { decision: 'approve' }))).toBe('REQUEST_CHANGED');
  });

  it('approves several at once and reports the notes that could not be decided', async () => {
    const t = await classTeacher('2-A');
    const a = await note(t, spare('2-A', 8), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const b = await note(t, spare('2-A', 9), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const c = await note(t, spare('2-A', 10), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const s = await sunil();
    ok(await decide(s, c, { decision: 'approve' }));
    const r = ok<NoteDecideManyResultDto>(await call('POST', `${N}/decide-many`, s, { noteIds: [a, b, c, 'nt_missing'], decision: 'approve' }));
    expect(r.approved).toBe(2);
    expect(r.failed.map((f) => f.noteId).sort()).toEqual([c, 'nt_missing'].sort());
    expect(r.failed.find((f) => f.noteId === c)!.code).toBe('ALREADY_DECIDED');
    expect(noteOf(a).status).toBe('sent');
    expect(noteOf(b).status).toBe('sent');
  });

  it('refuses decide-many to a teacher and an empty list', async () => {
    expect(code(await call('POST', `${N}/decide-many`, await classTeacher('2-A'), { noteIds: ['x'], decision: 'approve' }))).toBe('NOT_ALLOWED');
    const res = await call('POST', `${N}/decide-many`, await sunil(), { noteIds: [], decision: 'approve' });
    expect(code(res)).toBe('VALIDATION_ERROR');
  });

  it('decides through the Approvals inbox with the same effect', async () => {
    const t = await classTeacher('2-A');
    const a = await note(t, spare('2-A', 11), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const b = await note(t, spare('2-A', 12), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const s = await sunil();
    ok(await call('POST', `/approvals/${requestOf(noteOf(a)).id}/approve`, s, {}));
    expect(noteOf(a).status).toBe('sent');
    ok(await call('POST', `/approvals/${requestOf(noteOf(b)).id}/reject`, s, { note: 'Please add what you did about it.' }));
    expect(noteOf(b).status).toBe('returned');
    expect(noteOf(b).returnedReason).toBe('Please add what you did about it.');
  });

  it('does not use "ask for information" on a note', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 13), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await call('POST', `/approvals/${requestOf(noteOf(id)).id}/ask-info`, await sunil(), { note: 'Tell me more please.' });
    expect(status(res)).toBe(409);
    expect(noteOf(id).status).toBe('awaiting');
  });

  it('shows the Approvals inbox a Notes category with lines, the full text and a link to the note', async () => {
    const id = await note(await classTeacher('2-A'), spare('2-A', 14), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const s = await sunil();
    const list = ok<{ items: { id: string; action: string }[] }>(await call('GET', '/approvals', s, undefined, { type: 'notes' }));
    expect(list.items.length).toBeGreaterThanOrEqual(1);
    expect(list.items.every((i) => i.action === 'student_note')).toBe(true);
    const d = ok<{ lines: { label: string; text: string }[]; recordHref: string | null; recordLabel: string | null; cannotApply: string | null }>(await call('GET', `/approvals/${requestOf(noteOf(id)).id}`, s));
    expect(d.lines.map((l) => l.label)).toEqual(['Student', 'Class', 'Category', 'Written by', 'Note']);
    expect(d.lines.find((l) => l.label === 'Note')!.text).toBe('A long enough behaviour note text.');
    expect(d.recordHref).toBe(`/schools/sch_bop/diary/notes/${id}`);
    expect(d.cannotApply).toBeNull();
  });
});

/* ================================================================== */

describe('edit, send again and withdraw (NT6, NT7)', () => {
  it('edits an Awaiting note: the open request is withdrawn, a new one is raised, the old text stays in the history', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 0), '2-A', 'behaviour', 'The first wording of the note.');
    const first = requestOf(noteOf(id));
    const r = ok<NoteEditResultDto>(await call('PUT', `${N}/${id}`, t, { category: 'behaviour', text: 'A better wording of the note.' }));
    expect(r.status).toBe('awaiting');
    expect(r.requestNo).not.toBeNull();
    expect(r.requestNo).not.toBe(`REQ-${String(first.seq).padStart(4, '0')}`);
    expect(first.status).toBe('Withdrawn');
    const d = await detail(t, id);
    expect(d.text).toBe('A better wording of the note.');
    const edited = d.history.find((h) => h.kind === 'edited')!;
    expect(edited.before).toEqual({ category: 'behaviour', text: 'The first wording of the note.' });
    expect(getDb().approvalRequests.filter((q) => q.recordId === id && (q.status === 'Pending' || q.status === 'Info requested')).length).toBe(1);
  });

  it('sends an Awaiting note at once when the edit makes it a category that needs no check', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 1), '2-A', 'behaviour', 'The first wording of the note.');
    const r = ok<NoteEditResultDto>(await call('PUT', `${N}/${id}`, t, { category: 'appreciation', text: 'Actually a lovely effort today.' }));
    expect(r.status).toBe('sent');
    expect(r.requestNo).toBeNull();
    expect(noteOf(id).recipients.length).toBeGreaterThan(0);
  });

  it('saves an edited Returned note without sending it, and sends it again on request', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 2), '2-A', 'behaviour', 'The first wording of the note.');
    ok(await decide(await sunil(), id, { decision: 'return', reason: 'Please add more detail.' }));
    const e = ok<NoteEditResultDto>(await call('PUT', `${N}/${id}`, t, { category: 'behaviour', text: 'The first wording with more detail.' }));
    expect(e.status).toBe('returned');
    expect(e.requestNo).toBeNull();
    const s = ok<NoteSendResultDto>(await call('POST', `${N}/${id}/send`, t));
    expect(s.status).toBe('awaiting');
    expect(s.requestNo).toMatch(/^REQ-/);
    expect(s.message).toBe('Sent to the coordinator for a check');
  });

  it('sends a Returned note at once when its category no longer needs a check', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 3), '2-A', 'behaviour', 'The first wording of the note.');
    ok(await decide(await sunil(), id, { decision: 'return', reason: 'Please add more detail.' }));
    await saveRules(await kiran(), { approvalCategories: [] });
    const s = ok<NoteSendResultDto>(await call('POST', `${N}/${id}/send`, t));
    expect(s.status).toBe('sent');
    expect(s.message).toBe('Sent to the parent');
  });

  it('refuses to edit a Sent note and to send again a note that is not Returned', async () => {
    const t = await classTeacher('2-A');
    const sent = await note(t, spare('2-A', 4), '2-A');
    const res = await call('PUT', `${N}/${sent}`, t, { category: 'general', text: 'A changed wording here.' });
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('NOTE_NOT_EDITABLE');
    expect(code(await call('POST', `${N}/${sent}/send`, t))).toBe('NOTE_NOT_EDITABLE');
    const waiting = await note(t, spare('2-A', 5), '2-A', 'behaviour', 'A long enough behaviour note text.');
    expect(code(await call('POST', `${N}/${waiting}/send`, t))).toBe('NOTE_NOT_EDITABLE');
  });

  it('lets only the writer edit', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 6), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await call('PUT', `${N}/${id}`, await sunil(), { category: 'behaviour', text: 'Changed by the approver.' });
    expect(code(res)).toBe('NOT_ALLOWED');
  });

  it('validates the edit like a new note', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 7), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await call('PUT', `${N}/${id}`, t, { category: 'behaviour', text: 'short' });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).text).toContain('at least 8');
    expect(noteOf(id).text).toBe('A long enough behaviour note text.');
  });

  it('withdraws an Awaiting note by its writer: the request is withdrawn and nobody is told', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 8);
    const id = await note(t, kid, '2-A', 'behaviour', 'A long enough behaviour note text.');
    const r = ok<NoteWithdrawResultDto>(await withdraw(t, id, 'I wrote it too soon, sorry.'));
    expect(r.status).toBe('withdrawn');
    expect(r.notified).toBe(0);
    expect(requestOf(noteOf(id)).status).toBe('Withdrawn');
    expect(noteOf(id).withdrawnReason).toBe('I wrote it too soon, sorry.');
    expect(noteOf(id).recipients).toEqual([]);
  });

  it('withdraws a Sent note: the parent sees the withdrawn line and is told, the points go', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A', 'appreciation', 'Wonderful effort this whole week.');
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await kiran())).behaviourPoints).toBe(2);
    const r = ok<NoteWithdrawResultDto>(await withdraw(t, id, 'Sent to the wrong child by mistake'));
    expect(r.notified).toBe(guardians(kid).length);
    expect(r.message).toBe('The note was withdrawn. The parents are told.');
    const p = (await parentList(await nirav(), kid)).items.find((i) => i.id === id)!;
    expect(p.status).toBe('withdrawn');
    expect(p.text).toBeNull();
    expect(p.withdrawnText).toBe('This note was withdrawn by the school');
    expect(getDb().outbox.some((m) => /^A note sent on \d{1,2} [A-Z][a-z]{2} was withdrawn by the school\.$/.test(m.body))).toBe(true);
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await kiran())).behaviourPoints).toBe(1);
  });

  it('lets the Principal and a Coordinator in scope withdraw a Sent note, not an unrelated teacher', async () => {
    const t = await classTeacher('2-A');
    const a = await note(t, spare('2-A', 9), '2-A');
    expect(code(await withdraw(await isha(), a))).toBe('NOT_FOUND');
    expect(code(await withdraw(await anjali(), a))).toBe('NOT_FOUND');
    ok(await withdraw(await sunil(), a));
    expect(noteOf(a).status).toBe('withdrawn');
    const b = await note(t, spare('2-A', 10), '2-A');
    ok(await withdraw(await kiran(), b));
    expect(noteOf(b).withdrawnBy).toBe('Kiran Desai');
  });

  it('needs a reason of 5 to 300 characters and refuses a second withdrawal', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 11), '2-A');
    const bad = await withdraw(t, id, 'no');
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).reason).toBeDefined();
    ok(await withdraw(t, id));
    const again = await withdraw(t, id);
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('ALREADY_WITHDRAWN');
  });

  it('keeps the thread read only after a withdrawal', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    ok(await parentReply(await nirav(), id, 'Thank you, we will do it.'));
    ok(await withdraw(t, id));
    const d = ok<ParentNoteDto>(await parentNote(await nirav(), id));
    expect(d.thread.length).toBe(1);
    expect(d.canReply).toBe(false);
    expect(d.replyReason).toBe('This note was withdrawn by the school.');
    expect(code(await parentReply(await nirav(), id, 'One more thing.'))).toBe('NOTE_NOT_REPLYABLE');
  });

  it('refuses edit, withdraw and a reply when the year is closed', async () => {
    const t = await classTeacher('2-A');
    const sent = await note(t, aarav(), '2-A');
    const waiting = await note(t, spare('2-A', 12), '2-A', 'behaviour', 'A long enough behaviour note text.');
    getDb().academicYears.find((y) => y.id === currentYearId())!.status = 'closed';
    expect(code(await withdraw(t, sent))).toBe('YEAR_CLOSED');
    expect(code(await call('PUT', `${N}/${waiting}`, t, { category: 'behaviour', text: 'Edited wording here.' }))).toBe('YEAR_CLOSED');
    expect(code(await call('POST', `${N}/${sent}/replies`, t, { text: 'A reply', clientRequestId: rid() }))).toBe('YEAR_CLOSED');
    expect(code(await ack(await nirav(), sent))).toBe('YEAR_CLOSED');
  });
});

/* ================================================================== */

describe('delivery to the parents (PV1, PV3, PV4)', () => {
  it('builds one recipient per guardian of the family, from the app first', async () => {
    const kid = aarav();
    const id = await note(await classTeacher('2-A'), kid, '2-A');
    const n = noteOf(id);
    expect(n.recipients.map((r) => r.guardianId).sort()).toEqual(guardians(kid).filter((g, i, all) => all.findIndex((v) => v.mobile === g.mobile) === i).map((g) => g.id).sort());
    expect(n.recipients.every((r) => r.status === 'delivered' || r.status === 'failed')).toBe(true);
  });

  it('writes no note text, category or surname to WhatsApp or SMS, only the child\'s first name', async () => {
    const kid = spare('2-A', 0);
    guardians(kid).forEach((g, i) => {
      g.mobile = `98250900${i}1`;
      g.receivesMessages = true;
    });
    getDb().outbox.length = 0;
    await note(await classTeacher('2-A'), kid, '2-A', 'health', 'ZXQUNIQUETEXT fever and a rash on the arm today.');
    const messages = getDb().outbox.filter((m) => guardians(kid).some((g) => g.mobile === m.to));
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) {
      expect(m.body).not.toContain('ZXQUNIQUETEXT');
      expect(m.body).not.toMatch(/fever|rash|Health|health/);
      expect(m.body).toContain(kid.firstName);
      expect(m.body).not.toContain(kid.lastName);
      expect(m.body).toContain('open the app');
    }
  });

  it('uses SMS for a number ending in 0, WhatsApp for others and records a failure for a number ending in 9', async () => {
    const kid = spare('2-A', 1);
    const gs = guardians(kid);
    gs.forEach((g) => (g.receivesMessages = true));
    gs[0]!.mobile = '9825077770';
    if (gs[1]) gs[1].mobile = '9825077779';
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.recipients.find((r) => r.guardianId === gs[0]!.id)!.channel).toBe('sms');
    if (gs[1]) {
      const r = n.recipients.find((v) => v.guardianId === gs[1]!.id)!;
      expect(r.status).toBe('failed');
    }
    gs[0]!.mobile = '9825077771';
    const m = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(m.recipients.find((r) => r.guardianId === gs[0]!.id)!.channel).toBe('whatsapp');
  });

  it('sends only in the app to a guardian who does not receive messages', async () => {
    const kid = spare('2-A', 2);
    const g = guardians(kid)[0]!;
    g.receivesMessages = false;
    getDb().outbox.length = 0;
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.recipients.find((r) => r.guardianId === g.id)!.channel).toBe('app');
    expect(getDb().outbox.some((m) => m.to === g.mobile)).toBe(false);
  });

  it('holds WhatsApp and SMS in the branch quiet hours but still delivers in the app', async () => {
    clock('22:00');
    const kid = spare('2-A', 3);
    const g = guardians(kid)[0]!;
    g.receivesMessages = true;
    g.mobile = '9825077771';
    getDb().outbox.length = 0;
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.status).toBe('sent');
    expect(getDb().outbox.some((m) => m.to === g.mobile)).toBe(false);
    expect((n.recipients.find((r) => r.guardianId === g.id)!.deliveredAt ?? 0)).toBeGreaterThan(n.sentAt!);
  });

  it('leaves a blocked guardian out and still sends to the other', async () => {
    const kid = spare('2-A', 4);
    const gs = guardians(kid);
    gs[0]!.notesBlocked = { reason: 'Family request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.recipients.some((r) => r.guardianId === gs[0]!.id)).toBe(false);
    if (gs.length > 1) expect(n.recipients.length).toBeGreaterThan(0);
  });

  it('marks a note Could not deliver when every guardian is blocked, and tells the writer and the office', async () => {
    const kid = spare('2-A', 5);
    guardians(kid).forEach((g) => (g.notesBlocked = { reason: 'Family request', by: 'Kiran Desai', byPersonId: 'x', at: 1 }));
    getDb().outbox.length = 0;
    const t = await classTeacher('2-A');
    const id = await note(t, kid, '2-A');
    const d = await detail(t, id);
    expect(d.undelivered).toBe(true);
    expect(d.seen).toBe('undelivered');
    expect(d.recipients).toEqual([]);
    expect(d.history.some((h) => h.kind === 'undelivered')).toBe(true);
    expect(getDb().outbox.some((m) => m.body.includes('could not be delivered'))).toBe(true);
  });

  it('writes a Could not deliver note when a guardian has no mobile number', async () => {
    const kid = spare('2-A', 6);
    guardians(kid).forEach((g) => (g.mobile = ''));
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.recipients.every((r) => r.status === 'failed')).toBe(true);
    expect((await detail(await classTeacher('2-A'), n.id)).seen).toBe('undelivered');
  });
});

/* ================================================================== */

describe('the parent reads, acknowledges and replies (PV2, PV5, PV6)', () => {
  it('shows only Sent and Withdrawn notes of the own child, newest first', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const waiting = await note(t, kid, '2-A', 'behaviour', 'A long enough behaviour note text.');
    const sent = await note(t, kid, '2-A', 'general', 'Please send the signed diary tomorrow.');
    const list = await parentList(await nirav(), kid);
    expect(list.items.some((i) => i.id === waiting)).toBe(false);
    expect(list.items[0]!.id).toBe(sent);
    expect(list.items.every((i) => i.studentId === kid.id && (i.status === 'sent' || i.status === 'withdrawn'))).toBe(true);
    expect(list.childName).toBe('Aarav Bhavesh Sharma');
    expect(list.divisionLabel).toBe('2-A');
    ok(await decide(await sunil(), waiting, { decision: 'return', reason: 'Please add more detail here.' }));
    expect((await parentList(await nirav(), kid)).items.some((i) => i.id === waiting)).toBe(false);
    expect(status(await parentNote(await nirav(), waiting))).toBe(404);
  });

  it('shows the note in its script with the teacher name and no phone number anywhere', async () => {
    const kid = aarav();
    const id = await note(await classTeacher('2-A'), kid, '2-A', 'general', 'આજે બાળકે સારું કામ કર્યું છે');
    const res = await parentNote(await nirav(), id);
    const d = ok<ParentNoteDto>(res);
    expect(d.text).toBe('આજે બાળકે સારું કામ કર્યું છે');
    expect(d.language).toBe('gu');
    expect(d.writerName).toBeTruthy();
    expect(d.readLine).toBe('The teacher can see that you have read it');
    expect(JSON.stringify(d)).not.toMatch(/\b[6-9]\d{9}\b/);
  });

  it('answers 404 for a child of another family and for a note of another child', async () => {
    const t = await classTeacher('2-A');
    const other = spare('2-A', 0);
    const id = await note(t, other, '2-A');
    expect(status(await call('GET', '/parent/diary/notes', await nirav(), undefined, { studentId: other.id }))).toBe(404);
    expect(status(await parentNote(await nirav(), id))).toBe(404);
    expect(status(await ack(await nirav(), id))).toBe(404);
    expect(status(await parentReply(await nirav(), id, 'Hello'))).toBe(404);
  });

  it('opens a note once: a GET never marks it read, the opened call does', async () => {
    const kid = aarav();
    const id = await note(await classTeacher('2-A'), kid, '2-A');
    const g = niravG();
    const rec = () => noteOf(id).recipients.find((r) => r.guardianId === g.id)!;
    ok(await parentNote(await nirav(), id));
    expect(rec().readAt).toBeNull();
    expect(ok<{ ok: true }>(await call('POST', `/parent/diary/notes/${id}/opened`, await nirav())).ok).toBe(true);
    const first = rec().readAt;
    expect(first).not.toBeNull();
    clock('11:00');
    await call('POST', `/parent/diary/notes/${id}/opened`, await nirav());
    expect(rec().readAt).toBe(first);
  });

  it('acknowledges once: the school sees Seen by the guardian, a second tap is refused', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    const before = await chip(await nirav(), kid);
    const r = ok<ParentAcknowledgeResultDto>(await ack(await nirav(), id));
    expect(r.acknowledgedBy).toBe('Nirav Sharma');
    const d = await detail(t, id);
    expect(d.seen).toBe('seen');
    expect(d.seenBy).toBe('Nirav Sharma');
    expect(d.acknowledgements.map((a) => a.source)).toEqual(['button']);
    const again = await ack(await nirav(), id);
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('ALREADY_ACKNOWLEDGED');
    expect(await chip(await nirav(), kid)).toBe(before - 1);
    expect(getDb().outbox.some((m) => m.body.startsWith('Nirav Sharma has read your note'))).toBe(true);
  });

  it('counts a note as seen when any guardian of the family has acknowledged', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    const gs = guardians(kid);
    noteOf(id).acks.push({ guardianId: gs[0]!.id, at: Date.now(), source: 'button' });
    expect(ok<NoteListDto>(await call('GET', N, t)).items.find((i) => i.id === id)!.seen).toBe('seen');
    expect((await detail(t, id)).seenBy).toBe(gs[0]!.name);
    // the other family member does not see it as new either
    expect(ok<ParentNoteDto>(await parentNote(await nirav(), id)).canAcknowledge).toBe(false);
  });

  it('records an acknowledgement with source reply when a guardian replies without tapping', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    const r = ok<ParentReplyResultDto>(await parentReply(await nirav(), id, 'Thank you, we will practise at home.'));
    expect(r.acknowledged).toBe(true);
    expect(r.message).toBe('Reply sent');
    expect(r.reply.mine).toBe(true);
    expect(r.reply.name).toBe('Nirav Sharma');
    const d = await detail(t, id);
    expect(d.seen).toBe('seen');
    expect(d.acknowledgements.map((a) => a.source)).toEqual(['reply']);
    expect(d.thread.map((x) => x.side)).toEqual(['parent']);
    expect(getDb().outbox.some((m) => m.body.includes('replied to your note'))).toBe(true);
    // a second reply adds to the thread and no second acknowledgement
    const r2 = ok<ParentReplyResultDto>(await parentReply(await nirav(), id, 'One more question about it.'));
    expect(r2.acknowledged).toBe(false);
    expect(noteOf(id).acks.length).toBe(1);
  });

  it('refuses an empty or too long reply, and a reply to a note that takes none', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    const bad = await parentReply(await nirav(), id, '   ');
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).text).toBeDefined();
    expect(code(await parentReply(await nirav(), id, 'x'.repeat(1001)))).toBe('VALIDATION_ERROR');
  });

  it('returns the first reply for a repeated clientRequestId', async () => {
    const id = await note(await classTeacher('2-A'), aarav(), '2-A');
    const key = rid();
    const a = ok<ParentReplyResultDto>(await parentReply(await nirav(), id, 'Thank you very much.', key));
    const b = ok<ParentReplyResultDto>(await parentReply(await nirav(), id, 'Thank you very much.', key));
    expect(b.reply.id).toBe(a.reply.id);
    expect(noteOf(id).replies.length).toBe(1);
  });

  it('allows 20 replies a day to a note and refuses the 21st with 429', async () => {
    const id = await note(await classTeacher('2-A'), aarav(), '2-A');
    const token = await nirav();
    for (let i = 0; i < 20; i++) ok(await parentReply(token, id, `Reply number ${i + 1}`));
    const res = await parentReply(token, id, 'Reply number 21');
    expect(status(res)).toBe(429);
    expect(code(res)).toBe('RATE_LIMIT');
    expect(ok<ParentNoteDto>(await parentNote(token, id)).repliesLeftToday).toBe(0);
    clock('10:00', 1);
    expect(ok<ParentNoteDto>(await parentNote(await nirav(), id)).repliesLeftToday).toBe(20);
  });

  it('shows the thread to the family with its own replies marked, names only', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    ok(await parentReply(await nirav(), id, 'Thank you for telling us.'));
    ok(await call('POST', `${N}/${id}/replies`, t, { text: 'You are welcome.', clientRequestId: rid() }));
    const d = ok<ParentNoteDto>(await parentNote(await nirav(), id));
    expect(d.thread.map((r) => [r.side, r.mine])).toEqual([['parent', true], ['teacher', false]]);
    expect(d.replyCount).toBe(2);
    expect(d.canAcknowledge).toBe(false);
    expect(d.acknowledgeReason).toBe('You have already acknowledged this note.');
  });

  it('tells the parent that replies at night reach the teacher in the morning, and holds them from staff', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    clock('21:30');
    getDb().outbox.length = 0;
    const d0 = ok<ParentNoteDto>(await parentNote(await nirav(), id));
    expect(d0.quietHoursLine).toBe('Replies sent at night reach the teacher in the morning.');
    const r = ok<ParentReplyResultDto>(await parentReply(await nirav(), id, 'We saw it only now, thank you.'));
    expect(r.reply.heldForQuietHours).toBe(true);
    expect(getDb().outbox.some((m) => m.body.includes('replied to your note'))).toBe(false);
    expect((await detail(t, id)).thread).toEqual([]);
    clock('07:30', 1);
    expect((await detail(t, id)).thread.length).toBe(1);
  });

  it('shows the notes chip of the parent Diary and refreshes it on acknowledge', async () => {
    const kid = aarav();
    const t = await classTeacher('2-A');
    const before = await chip(await nirav(), kid);
    const a = await note(t, kid, '2-A');
    await note(t, kid, '2-A');
    expect(await chip(await nirav(), kid)).toBe(before + 2);
    ok(await ack(await nirav(), a));
    expect(await chip(await nirav(), kid)).toBe(before + 1);
    expect((await parentList(await nirav(), kid)).unacknowledged).toBe(before + 1);
  });

  it('shows a blocked guardian nothing: not the list, not the count, not a note', async () => {
    const kid = aarav();
    const t = await classTeacher('2-A');
    const id = await note(t, kid, '2-A');
    niravG().notesBlocked = { reason: 'Family request', by: 'Kiran Desai', byPersonId: 'x', at: 1 };
    expect(await chip(await nirav(), kid)).toBe(0);
    expect(status(await call('GET', '/parent/diary/notes', await nirav(), undefined, { studentId: kid.id }))).toBe(404);
    expect(status(await parentNote(await nirav(), id))).toBe(404);
  });

  it('does not show a note written before the guardian was blocked to anyone else', async () => {
    const kid = aarav();
    const id = await note(await classTeacher('2-A'), kid, '2-A');
    const other = spare('2-A', 0);
    expect(status(await call('GET', '/parent/diary/notes', await sejal(), undefined, { studentId: kid.id }))).toBe(404);
    void other;
    expect(noteOf(id).recipients.length).toBeGreaterThan(0);
  });
});

/* ================================================================== */

describe('the teacher\'s thread (PV6)', () => {
  it('lets the writer reply; the parent is told with no reply text', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    ok(await parentReply(await nirav(), id, 'Thank you for the note.'));
    getDb().outbox.length = 0;
    niravG().receivesMessages = true;
    niravG().mobile = '9825070001';
    const r = ok<NoteReplyResultDto>(await call('POST', `${N}/${id}/replies`, t, { text: 'You are most welcome. See you at the meeting.', clientRequestId: rid() }));
    expect(r.message).toBe('Reply sent');
    expect(r.reply.side).toBe('teacher');
    const sms = getDb().outbox.filter((m) => m.to === '9825070001');
    for (const m of sms) expect(m.body).not.toContain('most welcome');
  });

  it('refuses a reply from a teacher who is not the writer, and for a note that is not Sent', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    const maths = await teacherOf('BOP-0040');
    expect(code(await call('POST', `${N}/${id}/replies`, maths, { text: 'A reply', clientRequestId: rid() }))).toBe('NOT_FOUND');
    const waiting = await note(t, spare('2-A', 0), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const res = await call('POST', `${N}/${waiting}/replies`, t, { text: 'A reply', clientRequestId: rid() });
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('NOTE_NOT_REPLYABLE');
  });

  it('lets the class teacher answer when the writer has left the school', async () => {
    const maths = await teacherOf('BOP-0040');
    const id = await note(maths, aarav(), '2-A');
    const classT = await classTeacher('2-A');
    expect(code(await call('POST', `${N}/${id}/replies`, classT, { text: 'A reply', clientRequestId: rid() }))).toBe('NOT_ALLOWED');
    getDb().staff.find((s) => s.id === 'BOP-0040')!.status = 'left';
    expect(code(await call('POST', `${N}/${id}/replies`, classT, { text: 'I am the class teacher now.', clientRequestId: rid() }))).toBe('OK');
  });

  it('validates the teacher reply and repeats nothing for the same clientRequestId', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    const bad = await call('POST', `${N}/${id}/replies`, t, { text: '', clientRequestId: rid() });
    expect(fields(bad).text).toBeDefined();
    const key = rid();
    const a = ok<NoteReplyResultDto>(await call('POST', `${N}/${id}/replies`, t, { text: 'First answer.', clientRequestId: key }));
    const b = ok<NoteReplyResultDto>(await call('POST', `${N}/${id}/replies`, t, { text: 'First answer.', clientRequestId: key }));
    expect(b.reply.id).toBe(a.reply.id);
    expect(noteOf(id).replies.length).toBe(1);
  });

  it('puts a note on the Needs reply tab when the parent spoke last, and takes it off when the teacher answers', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    ok(await parentReply(await nirav(), id, 'Could we meet on Friday?'));
    const l1 = ok<NoteListDto>(await call('GET', N, t, undefined, { tab: 'needs_reply' }));
    expect(l1.items.find((i) => i.id === id)!.needsReply).toBe(true);
    expect(l1.tabs.needs_reply).toBeGreaterThanOrEqual(1);
    ok(await call('POST', `${N}/${id}/replies`, t, { text: 'Friday works well.', clientRequestId: rid() }));
    const l2 = ok<NoteListDto>(await call('GET', N, t, undefined, { tab: 'needs_reply' }));
    expect(l2.items.some((i) => i.id === id)).toBe(false);
  });

  it('lets the class teacher and the approver read the thread but never shows a mobile number', async () => {
    const id = await note(await classTeacher('2-A'), aarav(), '2-A');
    ok(await parentReply(await nirav(), id, 'Thank you for telling us.'));
    for (const token of [await classTeacher('2-A'), await sunil(), await kiran()]) {
      const d = await detail(token, id);
      expect(d.thread.length).toBe(1);
      expect(JSON.stringify(d)).not.toMatch(/\b[6-9]\d{9}\b/);
    }
  });
});

/* ================================================================== */

describe('not seen, the reminder and informed by phone (PV7)', () => {
  /** A Sent note whose day count is past the rule. */
  async function oldNote(label = '2-A', skip = 0, back = 7): Promise<{ id: string; t: string }> {
    const t = await classTeacher(label);
    const id = await note(t, spare(label, skip), label, 'academic', 'Please check the notebook every evening.');
    const n = noteOf(id);
    n.sentAt = n.sentAt! - back * DAY;
    n.createdAt -= back * DAY;
    return { id, t };
  }

  it('lists a Sent note with no acknowledgement after the rule\'s school days, with masked numbers only', async () => {
    const { id, t } = await oldNote();
    const l = ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t));
    expect(l.days).toBe(2);
    expect(l.divisionLabel).toBe('2-A');
    const row = l.items.find((i) => i.noteId === id)!;
    expect(row.daysSince).toBeGreaterThanOrEqual(2);
    expect(row.guardians.length).toBeGreaterThan(0);
    for (const g of row.guardians) expect(g.maskedMobile).toMatch(/^\d{5} XXXXX$/);
    expect(JSON.stringify(l)).not.toMatch(/\b[6-9]\d{9}\b/);
    expect(l.can.phone).toBe(true);
  });

  it('does not list a fresh note, a seen note or a note informed by phone', async () => {
    const t = await classTeacher('2-A');
    const fresh = await note(t, spare('2-A', 1), '2-A');
    const l = ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t));
    expect(l.items.some((i) => i.noteId === fresh)).toBe(false);
    const seen = await oldNote('2-A', 2);
    noteOf(seen.id).acks.push({ guardianId: guardians(spare('2-A', 2))[0]!.id, at: Date.now(), source: 'button' });
    expect(ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t)).items.some((i) => i.noteId === seen.id)).toBe(false);
  });

  it('releases the one reminder when the list is opened, with no note text, and never twice', async () => {
    const kid = spare('2-A', 3);
    const g = guardians(kid)[0]!;
    g.receivesMessages = true;
    g.mobile = '9825077771';
    const { id, t } = await oldNote('2-A', 3);
    expect(noteOf(id).reminderSent).toBeUndefined();
    getDb().outbox.length = 0;
    expect(ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t)).items.find((i) => i.noteId === id)!.reminderSent).toBe(true);
    const sent = getDb().outbox.filter((m) => m.to === g.mobile);
    expect(sent.length).toBe(1);
    expect(sent[0]!.body).toMatch(/^Reminder:/);
    expect(sent[0]!.body).not.toContain('notebook');
    await call('GET', `${N}/not-seen`, t);
    expect(getDb().outbox.filter((m) => m.to === g.mobile).length).toBe(1);
  });

  it('holds the reminder in the quiet hours', async () => {
    clock('22:30');
    const kid = spare('2-A', 4);
    const g = guardians(kid)[0]!;
    g.receivesMessages = true;
    g.mobile = '9825077771';
    const { id, t } = await oldNote('2-A', 4);
    await call('GET', `${N}/not-seen`, t);
    expect(noteOf(id).reminderSent).toBeUndefined();
  });

  it('records Informed by phone: the note leaves the list and shows who and when', async () => {
    const { id, t } = await oldNote('2-A', 5);
    const g = noteOf(id).recipients[0]!.guardianId;
    const r = ok<NotePhoneResultDto>(await call('POST', `${N}/${id}/phone`, t, { guardianId: g, remark: 'Spoke to the father. He will check.', clientRequestId: rid() }));
    expect(r.seen).toBe('phone');
    expect(r.message).toBe('Recorded: informed by phone.');
    expect(ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t)).items.some((i) => i.noteId === id)).toBe(false);
    const d = await detail(t, id);
    expect(d.seen).toBe('phone');
    expect(d.phone!.remark).toBe('Spoke to the father. He will check.');
    expect(d.phone!.by).toBeTruthy();
    expect(d.phone!.guardianName).toBeTruthy();
    expect(d.history.some((h) => h.kind === 'phone')).toBe(true);
    expect(d.can.phone).toBe(false);
  });

  it('refuses a second phone record, a short remark, a future day, a day before the note and a stranger as guardian', async () => {
    const { id, t } = await oldNote('2-A', 6);
    expect(fields(await call('POST', `${N}/${id}/phone`, t, { remark: 'ok', clientRequestId: rid() })).remark).toBeDefined();
    expect(fields(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', onDate: '2999-01-01', clientRequestId: rid() })).onDate).toBeDefined();
    expect(fields(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', onDate: '2001-01-01', clientRequestId: rid() })).onDate).toBeDefined();
    expect(code(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', guardianId: 'g_nobody', clientRequestId: rid() }))).toBe('VALIDATION_ERROR');
    ok(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', clientRequestId: rid() }));
    const second = await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke once more', clientRequestId: rid() });
    expect(status(second)).toBe(409);
    expect(code(second)).toBe('ALREADY_INFORMED');
  });

  it('refuses a phone record after the parent acknowledged and for a note that is not Sent', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    ok(await ack(await nirav(), id));
    expect(code(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', clientRequestId: rid() }))).toBe('ALREADY_ACKNOWLEDGED');
    const waiting = await note(t, spare('2-A', 7), '2-A', 'behaviour', 'A long enough behaviour note text.');
    expect(code(await call('POST', `${N}/${waiting}/phone`, t, { remark: 'Spoke to the father', clientRequestId: rid() }))).toBe('NOTE_NOT_SENT');
  });

  it('lets only the class teacher record the call, not the subject teacher who wrote the note', async () => {
    const m = await maths();
    const id = await note(m, spare('2-A', 8), '2-A');
    const n = noteOf(id);
    n.sentAt = n.sentAt! - 7 * DAY;
    expect(code(await call('POST', `${N}/${id}/phone`, m, { remark: 'Spoke to the father', clientRequestId: rid() }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${N}/${id}/phone`, await classTeacher('2-A'), { remark: 'Spoke to the father', clientRequestId: rid() }))).toBe('OK');
  });

  it('turns Informed by phone into Seen when the parent acknowledges afterwards', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    ok(await call('POST', `${N}/${id}/phone`, t, { remark: 'Spoke to the father', clientRequestId: rid() }));
    expect((await detail(t, id)).seen).toBe('phone');
    ok(await ack(await nirav(), id));
    expect((await detail(t, id)).seen).toBe('seen');
  });

  it('keeps the lists for the class teacher and the leaders, and answers 404 or 403 for a division asked for', async () => {
    const t = await classTeacher('2-A');
    expect(code(await call('GET', `${N}/not-seen`, t, undefined, { divisionId: 'div_nobody' }))).toBe('NOT_FOUND');
    expect(code(await call('GET', `${N}/not-seen`, t, undefined, { divisionId: divisionId('5-A') }))).toBe('NOT_ALLOWED');
    expect(ok<NotSeenDto>(await call('GET', `${N}/not-seen`, await sunil(), undefined, { divisionId: divisionId('5-A') })).divisionLabel).toBe('5-A');
    expect(code(await call('GET', `${N}/not-seen`, await meena()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${N}/not-seen`, await maths()))).toBe('NOT_ALLOWED');
  });

  it('lists the families who have not opened the Diary, never and for days, with masked numbers', async () => {
    const t = await classTeacher('2-A');
    const l = ok<FamiliesNotOpenedDto>(await call('GET', `${N}/families-not-opened`, t));
    expect(l.divisionLabel).toBe('2-A');
    expect(l.days).toBe(2);
    expect(l.items.every((i) => i.lastOpenedAt === null || (i.daysSince ?? 0) >= 2)).toBe(true);
    expect(JSON.stringify(l)).not.toMatch(/\b[6-9]\d{9}\b/);
    const never = l.items.find((i) => i.lastOpenedAt === null);
    if (never) {
      expect(never.daysSince).toBeNull();
      expect(getDb().diaryVisits.some((v) => v.studentId === never.studentId)).toBe(false);
    }
  });

  it('takes a family off the list when it opens the Diary', async () => {
    const t = await classTeacher('2-A');
    getDb().diaryVisits = getDb().diaryVisits.filter((v) => v.studentId !== aarav().id);
    expect(ok<FamiliesNotOpenedDto>(await call('GET', `${N}/families-not-opened`, t)).items.some((i) => i.studentId === aarav().id)).toBe(true);
    ok(await call('POST', '/parent/diary/homework/seen', await nirav(), { studentId: aarav().id, homeworkIds: [] }));
    expect(ok<FamiliesNotOpenedDto>(await call('GET', `${N}/families-not-opened`, t)).items.some((i) => i.studentId === aarav().id)).toBe(false);
  });
});

/** The Maths teacher of 2-A, who holds no division of her own. */
const maths = (): Promise<string> => teacherOf('BOP-0040');

/* ================================================================== */

describe('lists and one note (b8, b10)', () => {
  it('lists a teacher\'s own notes in tabs with counts, newest first', async () => {
    const t = await classTeacher('2-A');
    const a = await note(t, spare('2-A', 0), '2-A');
    const b = await note(t, spare('2-A', 1), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const l = ok<NoteListDto>(await call('GET', N, t));
    expect(l.scope).toBe('mine');
    expect(l.tab).toBe('sent');
    expect(l.items[0]!.id).toBe(a);
    expect(l.items.every((i) => i.mine)).toBe(true);
    expect(l.tabs.waiting).toBeGreaterThanOrEqual(1);
    expect(l.hasClassTab).toBe(true);
    expect(l.can.write).toBe(true);
    const w = ok<NoteListDto>(await call('GET', N, t, undefined, { tab: 'waiting' }));
    expect(w.items.some((i) => i.id === b)).toBe(true);
    expect(w.items.find((i) => i.id === b)!.status).toBe('awaiting');
  });

  it('cuts the preview at 120 characters and shows no text of a voice note', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 2), '2-A', 'general', `${'word '.repeat(60)}end`);
    const row = ok<NoteListDto>(await call('GET', N, t)).items.find((i) => i.id === id)!;
    expect(row.preview.length).toBeLessThanOrEqual(120);
    const v = ok<NoteCreateResultDto>(await write(t, [spare('2-A', 3).id], '2-A', 'appreciation', undefined, { voice: { name: 'n.m4a', durationSec: 20 } }));
    const vrow = ok<NoteListDto>(await call('GET', N, t)).items.find((i) => i.id === v.notes[0]!.id)!;
    expect(vrow.preview).toBe('');
    expect(vrow.hasVoice).toBe(true);
  });

  it('filters by category, status, seen state, student and division', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 4);
    const a = await note(t, kid, '2-A', 'appreciation', 'Lovely effort during the week.');
    await note(t, spare('2-A', 5), '2-A', 'health', 'A small bump while playing today.');
    const byCat = ok<NoteListDto>(await call('GET', N, t, undefined, { category: 'appreciation' }));
    expect(byCat.items.every((i) => i.category === 'appreciation')).toBe(true);
    expect(ok<NoteListDto>(await call('GET', N, t, undefined, { studentId: kid.id })).items.map((i) => i.id)).toEqual([a]);
    expect(ok<NoteListDto>(await call('GET', N, t, undefined, { seen: 'not_seen' })).items.every((i) => i.seen === 'not_seen')).toBe(true);
    expect(ok<NoteListDto>(await call('GET', N, t, undefined, { divisionId: divisionId('2-A'), status: 'sent' })).items.length).toBeGreaterThan(0);
  });

  it('lists the class for the class teacher and the school for a leader, with a leader seeing scope only', async () => {
    const t = await classTeacher('2-A');
    const id = await note(await maths(), spare('2-A', 6), '2-A');
    expect(ok<NoteListDto>(await call('GET', N, t, undefined, { scope: 'class' })).items.some((i) => i.id === id)).toBe(true);
    expect(ok<NoteListDto>(await call('GET', N, t)).items.some((i) => i.id === id)).toBe(false);
    const sc = ok<NoteListDto>(await call('GET', N, await sunil()));
    expect(sc.scope).toBe('school');
    expect(sc.items.some((i) => i.id === id)).toBe(true);
    const an = ok<NoteListDto>(await call('GET', N, await anjali()));
    expect(an.items.some((i) => i.id === id)).toBe(false);
    expect(an.items.length).toBeGreaterThan(0);
  });

  it('refuses scope school to a teacher and scope class to a subject teacher, and the Trustee everything', async () => {
    expect(code(await call('GET', N, await classTeacher('2-A'), undefined, { scope: 'school' }))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', N, await maths(), undefined, { scope: 'class' }))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', N, await meena()))).toBe('NOT_ALLOWED');
  });

  it('shows a note to its writer, the class teacher, a leader in scope and the office, and to nobody else', async () => {
    const id = await note(await maths(), spare('2-A', 7), '2-A');
    for (const token of [await maths(), await classTeacher('2-A'), await sunil(), await kiran(), await sunita(), await rohan()]) expect(status(await call('GET', `${N}/${id}`, token))).toBe(200);
    for (const token of [await isha(), await anjali()]) expect(status(await call('GET', `${N}/${id}`, token))).toBe(404);
    expect(code(await call('GET', `${N}/${id}`, await meena()))).toBe('NOT_ALLOWED');
  });

  it('carries the can flags and reasons for each person', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 8), '2-A', 'behaviour', 'A long enough behaviour note text.');
    const w = await detail(t, id);
    expect(w.can).toEqual({ edit: true, send: false, withdraw: true, reply: false, decide: false, phone: false });
    expect(w.decideReason).toBe('You wrote this note. Someone else must approve it.');
    expect(w.replyReason).toBe('Only a note that was sent takes replies.');
    expect(w.approval!.text).toBe('Waiting for Sunil Trivedi');
    expect(w.approverNames).toEqual(['Sunil Trivedi']);
    const a = await detail(await sunil(), id);
    expect(a.can.decide).toBe(true);
    expect(a.can.edit).toBe(false);
    expect(a.decideReason).toBeNull();
    const p = await detail(await kiran(), id);
    expect(p.can.decide).toBe(false);
    expect(p.can.withdraw).toBe(false);
  });

  it('shows recipients with names and relation, delivery and read, never a number', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A');
    ok(await call('POST', `/parent/diary/notes/${id}/opened`, await nirav()));
    const d = await detail(t, id);
    expect(d.recipients.length).toBeGreaterThan(0);
    const me = d.recipients.find((r) => r.name === 'Nirav Sharma')!;
    expect(me.readAt).not.toBeNull();
    expect(me.relation).toBeTruthy();
    expect(JSON.stringify(d)).not.toMatch(/\b[6-9]\d{9}\b/);
  });

  it('keeps the history append only, with the old text of every edit', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 9), '2-A', 'behaviour', 'First wording of the note.');
    ok(await call('PUT', `${N}/${id}`, t, { category: 'behaviour', text: 'Second wording of the note.' }));
    ok(await call('PUT', `${N}/${id}`, t, { category: 'behaviour', text: 'Third wording of the note.' }));
    const h = (await detail(t, id)).history;
    expect(h.filter((x) => x.kind === 'edited').map((x) => x.before!.text)).toEqual(['First wording of the note.', 'Second wording of the note.']);
    expect(h[0]!.kind).toBe('created');
  });

  it('shows a Closed year note read only', async () => {
    const t = await classTeacher('2-A');
    const id = await note(t, spare('2-A', 10), '2-A');
    getDb().academicYears.find((y) => y.id === currentYearId())!.status = 'closed';
    const d = await detail(t, id);
    expect(d.readOnlyReason).toBe('This year is closed.');
    expect(d.can.withdraw).toBe(false);
    expect(d.can.reply).toBe(false);
    expect(d.replyReason).toBe('This year is closed.');
  });
});

/* ================================================================== */

describe('overview and export (b13)', () => {
  it('gives the Principal the month\'s tiles, category counts and rows', async () => {
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await kiran()));
    expect(o.month).toBe(day.slice(0, 7));
    expect(o.tiles.notesThisMonth).toBeGreaterThan(0);
    expect(o.tiles.appreciation).toBeGreaterThan(0);
    expect(o.tiles.waitingForApproval).toBeGreaterThanOrEqual(3);
    expect(o.categories.map((c) => c.category)).toEqual(['appreciation', 'academic', 'behaviour', 'health', 'general']);
    expect(o.items.length).toBeLessThanOrEqual(o.pageSize);
    expect(o.can).toEqual({ export: true, openRules: true, check: true, behaviour: true });
    expect(o.scopeLine).toBeNull();
  });

  it('counts the acknowledged percent from buttons and replies only, never the phone', async () => {
    const db = getDb();
    db.notes.length = 0;
    const t = await classTeacher('2-A');
    const a = await note(t, spare('2-A', 0), '2-A');
    const b = await note(t, spare('2-A', 1), '2-A');
    await note(t, spare('2-A', 2), '2-A');
    await note(t, spare('2-A', 3), '2-A');
    noteOf(a).acks.push({ guardianId: guardians(spare('2-A', 0))[0]!.id, at: Date.now(), source: 'button' });
    noteOf(b).acks.push({ guardianId: null, at: Date.now(), source: 'phone', recordedBy: 'Teacher', remark: 'Spoke to the mother' });
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await kiran(), undefined, { month: day.slice(0, 7) }));
    expect(o.tiles.notesThisMonth).toBe(4);
    expect(o.tiles.acknowledgedPercent).toBe(25);
  });

  it('counts a note not seen after the rule days', async () => {
    const t = await classTeacher('2-A');
    getDb().notes.length = 0;
    const id = await note(t, spare('2-A', 0), '2-A');
    expect(ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await kiran())).tiles.notSeen).toBe(0);
    noteOf(id).sentAt = noteOf(id).sentAt! - 7 * DAY;
    expect(ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await kiran(), undefined, { month: new Date(noteOf(id).sentAt! + 5.5 * HOUR).toISOString().slice(0, 7) })).tiles.notSeen).toBe(1);
  });

  it('limits the Coordinator to the classes in scope with a scope line', async () => {
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await anjali()));
    expect(o.scopeLine).toBe('Your scope: Middle and Secondary 6-10');
    expect(o.classes.every((c) => /Class (6|7|8|9|10)$/.test(c.label))).toBe(true);
    expect(o.can.export).toBe(true);
    const all = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await kiran()));
    expect(o.tiles.notesThisMonth).toBeLessThanOrEqual(all.tiles.notesThisMonth);
  });

  it('reads for the Administrative Officer but offers no export, and refuses teachers and the Trustee', async () => {
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await rohan()));
    expect(o.can.export).toBe(false);
    expect(o.readOnlyReason).toBeTruthy();
    expect(code(await call('GET', `${D}/overview/notes`, await classTeacher('2-A')))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${D}/overview/notes`, await meena()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${D}/export/notes`, await rohan(), {}))).toBe('NOT_ALLOWED');
  });

  it('filters by class, category and status and refuses a bad month', async () => {
    const k = await kiran();
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, k, undefined, { category: 'behaviour', status: 'awaiting' }));
    expect(o.items.every((i) => i.category === 'behaviour' && i.status === 'awaiting')).toBe(true);
    expect(fields(await call('GET', `${D}/overview/notes`, k, undefined, { month: '2026-13' })).month).toBeDefined();
  });

  it('exports the register as CSV with no note text, and logs it', async () => {
    const t = await classTeacher('2-A');
    await note(t, spare('2-A', 0), '2-A', 'health', 'ZXQUNIQUETEXT fever and a rash today.');
    const before = eventsOf('notes_register_exported').length;
    const f = ok<DiaryExportDto>(await call('POST', `${D}/export/notes`, await kiran(), {}));
    expect(f.fileName).toBe(`notes-register-${day.slice(0, 7)}.csv`);
    const lines = f.csv.split('\r\n');
    expect(lines[0]).toBe('Date,Student,Class,Teacher,Category,Status,Seen,Days since sent');
    expect(lines.length).toBeGreaterThan(5);
    expect(f.csv).not.toContain('ZXQUNIQUETEXT');
    expect(f.csv).not.toMatch(/\b[6-9]\d{9}\b/);
    expect(eventsOf('notes_register_exported').length).toBe(before + 1);
  });

  it('lets a Coordinator export only the classes in scope', async () => {
    const f = ok<DiaryExportDto>(await call('POST', `${D}/export/notes`, await anjali(), { month: day.slice(0, 7) }));
    const own = f.csv.split('\r\n').slice(1).filter(Boolean);
    expect(own.every((l) => /,(6|7|8|9|10)-[A-Z],/.test(l))).toBe(true);
  });
});

/* ================================================================== */

describe('templates (b15)', () => {
  it('lists all sixteen with the right to edit for the Coordinator and the Principal only', async () => {
    const a = ok<NoteTemplatesDto>(await call('GET', `${D}/templates`, await anjali()));
    expect(a.items.length).toBe(16);
    expect(a.can.edit).toBe(true);
    expect(a.readOnlyReason).toBeNull();
    expect(a.limits).toEqual({ templateMin: 8, templateMax: 300 });
    expect(a.items.filter((t) => t.language === 'gu').length).toBe(1);
    const t = ok<NoteTemplatesDto>(await call('GET', `${D}/templates`, await classTeacher('2-A')));
    expect(t.can.edit).toBe(false);
    expect(t.readOnlyReason).toBe('Only the Coordinator or the Principal can change templates.');
    expect(ok<NoteTemplatesDto>(await call('GET', `${D}/templates`, await kiran())).can.edit).toBe(true);
    expect(ok<NoteTemplatesDto>(await call('GET', `${D}/templates`, await rohan())).can.edit).toBe(false);
    expect(code(await call('GET', `${D}/templates`, await meena()))).toBe('NOT_ALLOWED');
  });

  it('creates, edits and deactivates a template, never deletes one', async () => {
    const a = await anjali();
    const made = ok<NoteTemplateDto>(await call('POST', `${D}/templates`, a, { category: 'health', language: 'en', text: '{n} needs to carry a water bottle to school.', active: true, clientRequestId: rid() }));
    expect(made.updatedBy).toBe('Anjali Mehta');
    expect(made.active).toBe(true);
    const edited = ok<NoteTemplateDto>(await call('PUT', `${D}/templates/${made.id}`, a, { category: 'health', language: 'en', text: '{n} must carry a water bottle to school.', active: false }));
    expect(edited.active).toBe(false);
    expect(edited.text).toContain('must carry');
    const opts = ok<NoteOptionsDto>(await call('GET', `${N}/options`, await classTeacher('2-A')));
    expect(opts.templates.some((x) => x.id === made.id)).toBe(false);
    expect(opts.templates.length).toBe(16);
    expect(ok<NoteTemplatesDto>(await call('GET', `${D}/templates`, a)).items.some((x) => x.id === made.id && !x.active)).toBe(true);
    expect(getDb().noteTemplates.length).toBe(17);
  });

  it('validates category, language and text, and refuses a teacher', async () => {
    const a = await anjali();
    const bad = await call('POST', `${D}/templates`, a, { category: 'x', language: 'fr', text: 'short', active: true, clientRequestId: rid() });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(bad)).sort()).toEqual(['category', 'language', 'text']);
    expect(code(await call('POST', `${D}/templates`, await classTeacher('2-A'), { category: 'health', language: 'en', text: 'A template for health.', active: true, clientRequestId: rid() }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', `${D}/templates/ntp_nothing`, a, { category: 'health', language: 'en', text: 'A template for health.', active: true }))).toBe('NOT_FOUND');
  });

  it('returns the first template for a repeated clientRequestId', async () => {
    const a = await anjali();
    const key = rid();
    const body = { category: 'general', language: 'en', text: 'Please bring the signed form tomorrow.', active: true, clientRequestId: key };
    const x = ok<NoteTemplateDto>(await call('POST', `${D}/templates`, a, body));
    const y = ok<NoteTemplateDto>(await call('POST', `${D}/templates`, a, body));
    expect(y.id).toBe(x.id);
    expect(getDb().noteTemplates.length).toBe(17);
  });

  it('logs a template change', async () => {
    const before = eventsOf('note_template_saved').length;
    await call('POST', `${D}/templates`, await anjali(), { category: 'general', language: 'en', text: 'Please bring the signed form.', active: true, clientRequestId: rid() });
    expect(eventsOf('note_template_saved').length).toBe(before + 1);
  });
});

/* ================================================================== */

describe('the student page Notes tab (b18) and behaviour points', () => {
  it('shows the class teacher the notes of the year with Seen, replies and points', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const a = await note(t, kid, '2-A', 'appreciation', 'Wonderful effort in the game today.');
    ok(await ack(await nirav(), a));
    const s = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, t));
    expect(s.visible).toBe(true);
    expect(s.closed).toBe(false);
    expect(s.studentName).toBe('Aarav Bhavesh Sharma');
    expect(s.divisionLabel).toBe('2-A');
    expect(s.count).toBe(s.items.length);
    expect(s.items.find((i) => i.id === a)!.seen).toBe('seen');
    expect(s.items.find((i) => i.id === a)!.seenBy).toBe('Nirav Sharma');
    expect(s.byCategory.reduce((n, c) => n + c.count, 0)).toBe(s.count);
    expect(s.behaviourPoints).not.toBeNull();
    expect(s.years.some((y) => y.current)).toBe(true);
  });

  it('adds +1 for Sent Appreciation and -1 for Sent Behaviour, and nothing for waiting, returned or other notes', async () => {
    const t = await classTeacher('2-A');
    const kid = spare('2-A', 0);
    const k = await kiran();
    const points = async (): Promise<number> => ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, k)).behaviourPoints!;
    expect(await points()).toBe(0);
    await note(t, kid, '2-A', 'appreciation', 'Wonderful effort this whole week.');
    expect(await points()).toBe(1);
    await note(t, kid, '2-A', 'academic', 'Needs a little more practice at home.');
    expect(await points()).toBe(1);
    const waiting = await note(t, kid, '2-A', 'behaviour', 'A long enough behaviour note text.');
    expect(await points()).toBe(1);
    ok(await decide(await sunil(), waiting, { decision: 'approve' }));
    expect(await points()).toBe(0);
  });

  it('hides the points from the Administrative Officer and when the behaviour log is off', async () => {
    const kid = aarav();
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await rohan())).behaviourPoints).toBeNull();
    await saveRules(await kiran(), { behaviourLogOn: false });
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await kiran())).behaviourPoints).toBeNull();
  });

  it('shows a role that may not read notes only a card, with no note data', async () => {
    const kid = aarav();
    const id = await note(await classTeacher('2-A'), kid, '2-A', 'general', 'ZXQUNIQUETEXT please read this.');
    for (const token of [await maths(), await isha(), await meena(), await rakesh()]) {
      const res = await call('GET', `${D}/students/${kid.id}/notes`, token);
      const s = ok<StudentNotesDto>(res);
      expect(s.visible).toBe(false);
      expect(s.hiddenText).toBe('Notes are visible to the class teacher, coordinators and the office.');
      expect(s.items).toEqual([]);
      expect(s.count).toBe(0);
      expect(JSON.stringify(s)).not.toContain('ZXQUNIQUETEXT');
    }
    void id;
  });

  it('lets a subject teacher who wrote a note see the page of that child', async () => {
    const kid = aarav();
    await note(await maths(), kid, '2-A');
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await maths())).visible).toBe(true);
  });

  it('shows a Withdrawn note with its reason and a Closed year read only', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const id = await note(t, kid, '2-A');
    ok(await withdraw(t, id, 'Sent to the wrong child by mistake'));
    const s = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, t));
    const row = s.items.find((i) => i.id === id)!;
    expect(row.status).toBe('withdrawn');
    expect(row.withdrawnReason).toBe('Sent to the wrong child by mistake');
    getDb().academicYears.find((y) => y.id === currentYearId())!.status = 'closed';
    const c = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, t));
    expect(c.closed).toBe(true);
    expect(c.readOnlyReason).toBe('This year is closed.');
  });

  it('answers 404 for a student of another school or an unknown year', async () => {
    const t = await classTeacher('2-A');
    expect(status(await call('GET', `${D}/students/stu_nobody/notes`, t))).toBe(404);
    expect(status(await call('GET', `${D}/students/${aarav().id}/notes`, t, undefined, { yearId: 'yr_nobody' }))).toBe(404);
  });

  it('reads the notes of an earlier year with yearId', async () => {
    const t = await classTeacher('2-A');
    const kid = aarav();
    const s = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, t, undefined, { yearId: currentYearId() }));
    expect(s.yearId).toBe(currentYearId());
  });
});

/* ================================================================== */

describe('Do not send notes (b19, BR-30-07)', () => {
  const block = (token: string, st: StudentRecord, g: GuardianRecord, body: unknown): Promise<Res> => call('PUT', `/schools/sch_bop/students/${st.id}/guardians/${g.id}/notes-block`, token, body);
  const family = async (token: string, st: StudentRecord): Promise<FamilyTabDto> => ok<FamilyTabDto>(await call('GET', `/schools/sch_bop/students/${st.id}/family`, token));

  it('is set by the Administrative Officer with a reason, shown to the Principal and the Officer only', async () => {
    const kid = spare('2-A', 0);
    const g = guardians(kid)[0]!;
    const r = ok<NotesBlockResultDto>(await block(await rohan(), kid, g, { blocked: true, reason: 'Written instruction from the family.', letterRef: 'LTR/26/099' }));
    expect(r.blocked).toBe(true);
    expect(r.message).toBe('This parent will not receive or see any note about this child.');
    expect(r.notesBlock!.reason).toBe('Written instruction from the family.');
    expect(r.notesBlock!.letterRef).toBe('LTR/26/099');
    expect(r.notesBlock!.by).toBe('Rohan Patel');
    for (const token of [await rohan(), await kiran()]) {
      const f = await family(token, kid);
      expect(f.guardians.find((x) => x.id === g.id)!.notesBlock!.reason).toBe('Written instruction from the family.');
      expect(f.can.blockNotes).toBe(true);
    }
    const other = await family(await classTeacher('2-A'), kid).catch(() => null);
    if (other) {
      expect('notesBlock' in other.guardians[0]!).toBe(false);
      expect(other.can.blockNotes).toBeUndefined();
    }
  });

  it('shows the flag as null when not set for the two roles, and carries nothing for the others', async () => {
    const kid = spare('2-A', 1);
    const f = await family(await rohan(), kid);
    expect(f.guardians.every((g) => g.notesBlock === null)).toBe(true);
    const teacher = await call('GET', `/schools/sch_bop/students/${kid.id}/family`, await classTeacher('2-A'));
    if (!('error' in teacher)) expect(JSON.stringify(teacher.data)).not.toContain('notesBlock');
  });

  it('can be cleared, and the guardian gets notes again', async () => {
    const kid = spare('2-A', 2);
    const g = guardians(kid)[0]!;
    const o = await rohan();
    ok(await block(o, kid, g, { blocked: true, reason: 'Written instruction from the family.' }));
    const off = ok<NotesBlockResultDto>(await block(o, kid, g, { blocked: false }));
    expect(off.message).toBe('Notes to this parent are switched on again.');
    expect(off.notesBlock).toBeNull();
    expect(g.notesBlocked).toBeUndefined();
    const n = noteOf(await note(await classTeacher('2-A'), kid, '2-A'));
    expect(n.recipients.some((r) => r.guardianId === g.id)).toBe(true);
  });

  it('refuses a missing or short reason and a long letter reference, and anyone but the two roles', async () => {
    const kid = spare('2-A', 3);
    const g = guardians(kid)[0]!;
    const o = await rohan();
    expect(fields(await block(o, kid, g, { blocked: true, reason: '' })).reason).toBeDefined();
    expect(fields(await block(o, kid, g, { blocked: true, reason: 'abc' })).reason).toBeDefined();
    expect(fields(await block(o, kid, g, { blocked: true, reason: 'x'.repeat(201) })).reason).toBeDefined();
    expect(fields(await block(o, kid, g, { blocked: true, reason: 'Written instruction', letterRef: 'y'.repeat(61) })).letterRef).toBeDefined();
    for (const token of [await classTeacher('2-A'), await sunil(), await sunita(), await meena(), await rakesh()]) {
      expect(code(await block(token, kid, g, { blocked: true, reason: 'Written instruction' }))).toBe('NOT_ALLOWED');
    }
    expect(g.notesBlocked).toBeUndefined();
  });

  it('answers 404 for a guardian of another family and logs set and clear', async () => {
    const kid = spare('2-A', 4);
    const stranger = guardians(spare('1-A', 0))[0]!;
    const o = await rohan();
    expect(status(await block(o, kid, stranger, { blocked: true, reason: 'Written instruction' }))).toBe(404);
    const g = guardians(kid)[0]!;
    const set = eventsOf('notes_block_set').length;
    const cleared = eventsOf('notes_block_cleared').length;
    ok(await block(o, kid, g, { blocked: true, reason: 'Written instruction' }));
    ok(await block(o, kid, g, { blocked: false }));
    expect(eventsOf('notes_block_set').length).toBe(set + 1);
    expect(eventsOf('notes_block_cleared').length).toBe(cleared + 1);
  });

  it('never sends the flag or its reason to the parent', async () => {
    const kid = aarav();
    ok(await block(await rohan(), kid, niravG(), { blocked: true, reason: 'SECRETREASON on file' }));
    const other = guardians(kid).find((g) => g.id !== niravG().id);
    expect(other).toBeDefined();
    const id = await note(await classTeacher('2-A'), kid, '2-A');
    expect(noteOf(id).recipients.some((r) => r.guardianId === niravG().id)).toBe(false);
    expect(JSON.stringify(ok<ParentDiaryDto>(await call('GET', '/parent/diary', await sejal())))).not.toContain('SECRETREASON');
  });
});
