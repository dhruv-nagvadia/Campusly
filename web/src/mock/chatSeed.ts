import { addDaysIso } from '@/domain/academic';
import { istDayStart, toMinutes } from '@/domain/communication';
import type { ChatSide, ChatTeacherRole } from '@/domain/chat';
import { labelOf, schoolDates, teachersOf } from './attendanceService';
import { chatGuardiansOf, dayOf, firstUnreadForParents, teachersOfDivision } from './chatCore';
import type { AcademicYearRecord, ChatMessageRecord, ChatThreadRecord, DivisionRecord, MockDb, SchoolRecord, StudentRecord } from './db';

/**
 * Demo of Flow 14a-4 on Demo School Bopal (relative to the build day, Current year): five threads, 23 messages in all.
 * (1) Nirav Sharma and the class teacher of Aarav (2-A): eight messages over three school days, the last two from the teacher unread by the parent.
 * (2) Aarav's family and a subject teacher of 2-A, started by the teacher, one unread message.
 * (3) A Class 7 family with one message reported by the parent and not yet resolved, opened once by the Principal and once by the Coordinator.
 * (4) A thread closed by the Principal (the reason is kept for leaders).
 * (5) A Class 4 family whose first message has waited three school days for a reply ("Waiting for a reply") and whose last message was written at
 *     22:10 and is held for the quiet hours (delivered at the first read after the next 07:00).
 * Nirav Sharma has not accepted the chat notice yet, so the notice dialog can be seen. Messages and threads are written straight into the tables
 * (the seed takes no credits and sends nothing), with a repeatable id, never by chance.
 */

const SCHOOL = 'sch_bop';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

interface Seed {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
  past: string[];
  n: number;
}

/** A school day `back` days before the last one. */
const dayBack = (s: Seed, back: number): string => s.past[Math.max(s.past.length - 1 - back, 0)] ?? s.today;
/** A time on a school day, never after two minutes ago. */
const when = (s: Seed, day: string, hour: number, minute = 0): number => Math.min(Date.parse(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`), s.now - 2 * MIN);

const divisionOf = (s: Seed, label: string): DivisionRecord | undefined => s.db.divisions.find((d) => d.schoolId === SCHOOL && d.yearId === s.year.id && labelOf(s.db, d) === label);
const rollOf = (s: Seed, d: DivisionRecord): StudentRecord[] =>
  s.db.enrolments
    .filter((e) => e.yearId === s.year.id && e.divisionId === d.id && e.status === 'active')
    .sort((a, b) => (a.roll ?? 9999) - (b.roll ?? 9999))
    .map((e) => s.db.students.find((st) => st.id === e.studentId))
    .filter((st): st is StudentRecord => !!st);

const classTeacherOf = (s: Seed, d: DivisionRecord): string | undefined => {
  const t = teachersOf(s.db, d, s.today);
  return (t.cls ?? t.co[0])?.id;
};

interface Say {
  side: ChatSide;
  text: string;
  at: number;
  /** Minutes after sending when the other side opened it; absent: not opened. */
  read?: number;
}

/** One thread with its messages; `guardianId` writes for the parents. */
function thread(s: Seed, st: StudentRecord, staffId: string, role: ChatTeacherRole, guardianId: string, say: Say[]): ChatThreadRecord {
  s.n += 1;
  const first = say[0] as Say;
  const messages: ChatMessageRecord[] = say.map((m, i) => ({
    id: `chm_seed_${String(s.n).padStart(2, '0')}${String(i + 1).padStart(2, '0')}`,
    side: m.side,
    personId: m.side === 'parent' ? guardianId : staffId,
    text: m.text,
    sentAt: m.at,
    deliveredAt: m.at,
    ...(m.read !== undefined ? { readAt: Math.min(m.at + m.read * MIN, s.now - MIN) } : {}),
    requestId: `seed-chat-${s.n}-${i + 1}`,
  }));
  const t: ChatThreadRecord = {
    id: `cht_seed_${String(s.n).padStart(2, '0')}`,
    schoolId: SCHOOL,
    yearId: s.year.id,
    studentId: st.id,
    familyId: st.familyId,
    staffId,
    teacherRole: role,
    startedBy: first.side,
    startedByPersonId: first.side === 'parent' ? guardianId : staffId,
    startedAt: first.at,
    lastMessageAt: (messages[messages.length - 1] as ChatMessageRecord).sentAt,
    messages,
  };
  // The note outside the app for the unread run is taken as already sent, so a fresh demo has nothing due on the first "Run due steps".
  const unread = firstUnreadForParents(t);
  if (unread?.deliveredAt !== undefined) t.fallbackNotedAt = Math.min(unread.deliveredAt + 30 * MIN, s.now);
  s.db.chatThreads.push(t);
  return t;
}

const personByMobile = (db: MockDb, mobile: string) => db.people.find((p) => p.mobile === mobile);

export function seedChatDemo(db: MockDb, now: number): void {
  const school = db.schools.find((v) => v.id === SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === SCHOOL && y.status === 'current');
  if (!school || !year) return;
  const today = dayOf(now);
  const upTo = today > year.end ? year.end : today;
  const past = schoolDates(db, year, year.start > addDaysIso(upTo, -30) ? year.start : addDaysIso(upTo, -30), upTo);
  if (past.length < 6) return;
  const s: Seed = { db, school, year, now, today: upTo, past, n: 0 };
  const used = new Set<string>();

  /** A child on the roll of a division with at least one guardian who may use chat, not used by another thread. */
  const kidOf = (label: string, skip = 0): { d: DivisionRecord; st: StudentRecord; g: string; staff: string } | null => {
    const d = divisionOf(s, label);
    const staff = d ? classTeacherOf(s, d) : undefined;
    if (!d || !staff) return null;
    const st = rollOf(s, d).filter((v) => !used.has(v.id) && chatGuardiansOf(db, v).length > 0)[skip];
    const g = st ? chatGuardiansOf(db, st)[0] : undefined;
    if (!st || !g) return null;
    used.add(st.id);
    return { d, st, g: g.id, staff };
  };

  // --- (1) and (2): Nirav Sharma's children in 2-A
  const nirav = db.guardians.find((g) => g.mobile === '9825070001');
  const aarav = db.students.find((st) => st.schoolId === SCHOOL && st.firstName === 'Aarav' && st.lastName === 'Sharma');
  const d2a = divisionOf(s, '2-A');
  if (nirav && aarav && d2a) {
    const ct = classTeacherOf(s, d2a);
    const subject = teachersOfDivision(db, year.id, d2a.id, s.today).find((e) => e.role === 'subject_teacher' && e.staffId !== ct)?.staffId;
    const d2 = dayBack(s, 2);
    const d1 = dayBack(s, 1);
    const d0 = dayBack(s, 0);
    if (ct) {
      thread(s, aarav, ct, 'class_teacher', nirav.id, [
        { side: 'parent', text: 'Good morning ma\'am. Aarav has a mild cold. Can he sit out of the games period tomorrow?', at: when(s, d2, 9, 10), read: 25 },
        { side: 'teacher', text: 'Good morning. Yes, please send a note in his diary and he can rest in the library during games.', at: when(s, d2, 10, 5), read: 90 },
        { side: 'parent', text: 'Thank you ma\'am. I will send the note with him.', at: when(s, d2, 12, 15), read: 40 },
        { side: 'teacher', text: 'Aarav did very well in the spelling test today.', at: when(s, d1, 12, 40), read: 300 },
        { side: 'parent', text: 'That is wonderful news. He was practising every evening.', at: when(s, d1, 18, 30), read: 600 },
        { side: 'parent', text: 'We will keep revising with him. Thank you for the encouragement.', at: when(s, d1, 19, 5), read: 600 },
        { side: 'teacher', text: 'A reminder that the unit test starts next week. The syllabus is written in the diary.', at: when(s, d0, 8, 30) },
        { side: 'teacher', text: 'Please make sure Aarav carries his geometry box on the test days.', at: when(s, d0, 8, 34) },
      ]);
    }
    if (subject) {
      thread(s, aarav, subject, 'subject_teacher', nirav.id, [
        { side: 'teacher', text: 'Aarav needs a little more practice with the table of 3. I have given two extra sums in today\'s homework.', at: when(s, d1, 14, 20) },
      ]);
    }
    used.add(aarav.id);
    for (const st of db.students.filter((v) => v.familyId === aarav.familyId)) used.add(st.id);
  }

  // --- (3) a reported message in Class 7, opened by the Principal and by the Coordinator
  const k3 = kidOf('7-A');
  if (k3) {
    const t = thread(s, k3.st, k3.staff, 'class_teacher', k3.g, [
      { side: 'parent', text: 'Good morning sir. My son came home upset about the seating arrangement in class.', at: when(s, dayBack(s, 4), 9, 0), read: 60 },
      { side: 'teacher', text: 'The seating is changed every month. He will get a new place on Monday.', at: when(s, dayBack(s, 4), 11, 10), read: 120 },
      { side: 'parent', text: 'He says he is always made to sit at the back. Please consider his eyesight.', at: when(s, dayBack(s, 3), 8, 45), read: 90 },
      { side: 'teacher', text: 'Your son is not telling you everything. He talks all the time in class and I have given him many chances.', at: when(s, dayBack(s, 3), 13, 20), read: 150 },
      { side: 'parent', text: 'Understood sir. I will speak to him at home and we will get his eyes checked.', at: when(s, dayBack(s, 1), 17, 50), read: 200 },
    ]);
    const bad = t.messages[3] as ChatMessageRecord;
    bad.reports = [{ byPersonId: k3.g, side: 'parent', reason: 'The message was not respectful.', at: (bad.readAt ?? bad.sentAt) + 40 * MIN }];
    const principal = personByMobile(db, '9825030001');
    const coordinator = personByMobile(db, '9825030006');
    if (principal) db.chatAccess.push({ id: 'cha_seed_01', schoolId: SCHOOL, threadId: t.id, personId: principal.id, personName: principal.name, roleLabel: 'Principal', at: when(s, dayBack(s, 1), 10, 20), reason: 'Reported message', action: 'opened' });
    if (coordinator) db.chatAccess.push({ id: 'cha_seed_02', schoolId: SCHOOL, threadId: t.id, personId: coordinator.id, personName: coordinator.name, roleLabel: 'Coordinator', at: when(s, dayBack(s, 0), 9, 15), reason: 'Reported message', action: 'opened' });
  }

  // --- (4) a thread closed by the school
  const k4 = kidOf('6-A') ?? kidOf('9-A');
  if (k4) {
    const t = thread(s, k4.st, k4.staff, 'class_teacher', k4.g, [
      { side: 'parent', text: 'Why has my child\'s fee receipt not been updated in the app?', at: when(s, dayBack(s, 6), 20, 10), read: 700 },
      { side: 'teacher', text: 'Fee matters are handled by the school office. Please contact them for the receipt.', at: when(s, dayBack(s, 5), 9, 30), read: 60 },
      { side: 'parent', text: 'Please look into it, I have already paid.', at: when(s, dayBack(s, 5), 10, 15), read: 30 },
      { side: 'parent', text: 'I am waiting for your reply.', at: when(s, dayBack(s, 5), 15, 45), read: 30 },
    ]);
    const principal = personByMobile(db, '9825030001');
    if (principal) {
      const at = when(s, dayBack(s, 4), 11, 0);
      const reason = 'Fee questions were sent to the teacher again and again. The family was asked to meet the office.';
      t.closed = { byPersonId: principal.id, byName: principal.name, at, reason };
      db.chatAccess.push({ id: 'cha_seed_03', schoolId: SCHOOL, threadId: t.id, personId: principal.id, personName: principal.name, roleLabel: 'Principal', at, reason, action: 'closed' });
    }
  }

  // --- (5) waiting for a reply, and a message held for the quiet hours
  const k5 = kidOf('4-A');
  if (k5) {
    const t = thread(s, k5.st, k5.staff, 'class_teacher', k5.g, [
      { side: 'parent', text: `Ma'am, ${k5.st.firstName} has not understood the fractions chapter. Can you suggest some practice sheets?`, at: when(s, dayBack(s, 3), 10, 15), read: 120 },
    ]);
    const evening = istDayStart(now) + 22 * HOUR + 10 * MIN;
    const sentAt = evening > now - MIN ? evening - DAY : evening;
    const quietTo = toMinutes('07:00') * MIN;
    const morning = istDayStart(now) + quietTo;
    t.messages.push({
      id: `chm_seed_${String(s.n).padStart(2, '0')}02`,
      side: 'parent',
      personId: k5.g,
      text: `Please reply when you can. ${k5.st.firstName} is worried about the test.`,
      sentAt,
      heldUntil: morning > now ? morning : morning + DAY,
      requestId: `seed-chat-${s.n}-2`,
    });
    t.lastMessageAt = sentAt;
  }
}
