import type { NoteCategory } from '@/api/dto/diary';
import { addDaysIso } from '@/domain/academic';
import { guardiansOf } from './attendanceNotify';
import { labelOf, schoolDates, teachersOf } from './attendanceService';
import type { AcademicYearRecord, AssignmentRecord, DivisionRecord, GuardianRecord, MockDb, NoteRecord, NoteTemplateRecord, SchoolRecord, StudentRecord } from './db';
import { diaryAccess } from './diaryAccess';
import { approverPlan } from './diaryNotesCore';
import { Memo, recordVisit, type DiaryX } from './diaryHomeworkService';
import {
  acknowledgeNote,
  decideNote,
  informByPhone,
  replyToParent,
  replyToTeacher,
  setNotesBlock,
  withdrawNote,
  writeNotes,
} from './diaryNotesService';

/**
 * Demo of Flow 14b-II on Demo School Bopal: sixteen templates, and about forty notes made by the real service so the numbers follow the rules.
 * Aarav and Om Sharma (Nirav Sharma, Class 2-A): a seen Appreciation, a Health note with a thread where the parent spoke last, and an
 * Academic note nobody has opened yet (so it sits on the class teacher's Not seen list). The Section Head, the Coordinator and the Vice Principal
 * each have Behaviour notes waiting in "Check before sending"; one Behaviour note was approved, one Returned. One Sent note was withdrawn,
 * one is "Informed by phone". In 8-A one parent has "Do not send notes" (the other still gets the notes) and one child has only a blocked parent,
 * so that note could not be delivered. Sejal Parmar (the second demo parent, 8-A) has one seen and one new note. Acknowledgements and replies come
 * from a repeatable hash on the admission number, never from chance. Everything is embedded in the notes to keep the saved database small.
 */

const DEMO_SCHOOL = 'sch_bop';
const MIN = 60_000;
const HOUR = 60 * MIN;

const hash = (text: string): number => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100;
};

/* ---------- templates (NT3): three in English per category, one in Gujarati ---------- */

const TEMPLATES: { category: NoteCategory; language: 'en' | 'gu'; text: string }[] = [
  { category: 'appreciation', language: 'en', text: '{n} took part in class today with great enthusiasm. Well done!' },
  { category: 'appreciation', language: 'en', text: '{n} helped a classmate today. We are proud of this kindness.' },
  { category: 'appreciation', language: 'en', text: '{n} has improved a lot in the last few weeks. Please keep encouraging this at home.' },
  { category: 'appreciation', language: 'gu', text: '{n} આજે વર્ગમાં ખૂબ સારું કામ કર્યું. અભિનંદન!' },
  { category: 'academic', language: 'en', text: '{n} needs more practice at home. Please revise today\'s lesson with {n}.' },
  { category: 'academic', language: 'en', text: '{n} did not complete the classwork today. Please check the notebook.' },
  { category: 'academic', language: 'en', text: '{n} is doing well in studies and can try harder questions.' },
  { category: 'behaviour', language: 'en', text: '{n} was disturbing the class today. Please talk to {n} at home.' },
  { category: 'behaviour', language: 'en', text: '{n} was late to class more than once this week. Please help {n} to arrive on time.' },
  { category: 'behaviour', language: 'en', text: '{n} had a disagreement with a classmate today. It was settled in class.' },
  { category: 'health', language: 'en', text: '{n} did not feel well in school today. Please watch {n} at home.' },
  { category: 'health', language: 'en', text: '{n} had a small bump while playing. First aid was given.' },
  { category: 'health', language: 'en', text: '{n} has been sleepy in class this week. Please check {n}\'s sleep and food.' },
  { category: 'general', language: 'en', text: 'Please send {n} to school in the full uniform from tomorrow.' },
  { category: 'general', language: 'en', text: 'Please send the signed school diary with {n} tomorrow.' },
  { category: 'general', language: 'en', text: 'Please meet the class teacher this week to talk about {n}.' },
];

function seedTemplates(db: MockDb, school: SchoolRecord, now: number): void {
  TEMPLATES.forEach((t, i) => {
    const rec: NoteTemplateRecord = { id: `ntp_${school.code.toLowerCase()}_${String(i + 1).padStart(4, '0')}`, schoolId: school.id, category: t.category, language: t.language, text: t.text, active: true, updatedAt: now - 20 * 24 * HOUR, updatedBy: 'Anjali Mehta' };
    db.noteTemplates.push(rec);
  });
}

/* ---------- the notes ---------- */

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
  /** School days of the last thirty days up to today, oldest first. */
  past: string[];
  memo: Memo;
  /** Children whose notes are scripted: the bulk notes leave them alone. */
  skip: Set<string>;
}

/** A school day `back` days before the last one. */
const dayBack = (c: Ctx, back: number): string => c.past[Math.max(c.past.length - 1 - back, 0)] ?? c.today;

/** A time on a school day, never after now. */
const when = (c: Ctx, day: string, hour: number, minute = 0): number => Math.min(Date.parse(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`), c.now - 2 * MIN);

function xOfPerson(c: Ctx, personId: string, at: number, today: string, roles: readonly string[]): DiaryX | null {
  const person = c.db.people.find((p) => p.id === personId);
  if (!person) return null;
  const assignment: AssignmentRecord | undefined = c.db.assignments.find((a) => a.personId === person.id && a.schoolId === c.school.id && a.kind === 'school' && roles.includes(a.roleKey));
  if (!assignment) return null;
  return { db: c.db, school: c.school, person, acc: diaryAccess({ kind: 'school', assignment, person, db: c.db, today }, c.school), now: at, today };
}

const xOfStaff = (c: Ctx, staffId: string, at: number, today: string): DiaryX | null => {
  const staff = c.db.staff.find((s) => s.id === staffId);
  return staff ? xOfPerson(c, staff.personId, at, today, ['teacher']) : null;
};

const xOfMobile = (c: Ctx, mobile: string, at: number, today: string, roles: readonly string[]): DiaryX | null => {
  const p = c.db.people.find((v) => v.mobile === mobile);
  return p ? xOfPerson(c, p.id, at, today, roles) : null;
};

const divisionOf = (c: Ctx, label: string): DivisionRecord | undefined => c.db.divisions.find((d) => d.schoolId === c.school.id && d.yearId === c.year.id && labelOf(c.db, d) === label);

/** The class teacher of a division (the co-class teacher when there is none). */
function classTeacherOf(c: Ctx, d: DivisionRecord): string | undefined {
  const t = teachersOf(c.db, d, c.today);
  return (t.cls ?? t.co[0])?.id;
}

const rollOf = (c: Ctx, d: DivisionRecord): StudentRecord[] => c.memo.roll(d, c.today).map((r) => r.student);
const primaryOf = (c: Ctx, st: StudentRecord): GuardianRecord | undefined => guardiansOf(c.db, st).find((g) => g.primary) ?? guardiansOf(c.db, st)[0];

let counter = 0;

/** One note about one child, written through the real service by the given teacher. */
function write(c: Ctx, staffId: string | undefined, d: DivisionRecord | undefined, st: StudentRecord | undefined, category: NoteCategory, text: string, day: string, hour: number, minute = 0): NoteRecord | null {
  if (!staffId || !d || !st) return null;
  const at = when(c, day, hour, minute);
  const x = xOfStaff(c, staffId, at, day);
  if (!x) return null;
  counter += 1;
  try {
    const r = writeNotes(x, { divisionId: d.id, studentIds: [st.id], category, text, clientRequestId: `seed-nt-${counter}` });
    const id = r.notes[0]?.id;
    return c.db.notes.find((n) => n.id === id) ?? null;
  } catch {
    return null;
  }
}

const seenBy = (c: Ctx, n: NoteRecord, g: GuardianRecord | undefined, at: number): void => {
  if (!g || n.status !== 'sent') return;
  try {
    acknowledgeNote(c.db, n, g, Math.min(at, c.now - MIN));
  } catch {
    /* already acknowledged */
  }
};

const parentSays = (c: Ctx, n: NoteRecord, g: GuardianRecord | undefined, text: string, at: number): void => {
  if (!g) return;
  counter += 1;
  try {
    replyToTeacher(c.db, n, g, { text, clientRequestId: `seed-pr-${counter}` }, Math.min(at, c.now - MIN));
  } catch {
    /* the note takes no reply */
  }
};

const teacherSays = (c: Ctx, n: NoteRecord, text: string, at: number, day: string): void => {
  const x = n.writerStaffId ? xOfStaff(c, n.writerStaffId, Math.min(at, c.now - MIN), day) : null;
  if (!x) return;
  counter += 1;
  try {
    replyToParent(x, n, { text, clientRequestId: `seed-tr-${counter}` });
  } catch {
    /* the writer cannot reply */
  }
};

/** The approver decides: `approve`, or a Return with a reason. */
function decideAs(c: Ctx, mobile: string, n: NoteRecord | null, decision: 'approve' | 'return', day: string, hour: number, reason?: string): void {
  if (!n || n.status !== 'awaiting') return;
  const at = when(c, day, hour, 10);
  const x = xOfMobile(c, mobile, at, day, ['principal', 'vice_principal', 'coordinator', 'section_head']);
  if (!x) return;
  try {
    decideNote(x, n, { decision, ...(reason ? { reason } : {}) });
  } catch {
    /* the approver cannot decide this one */
  }
}

const BANK: Record<'appreciation' | 'academic' | 'general', string[]> = {
  appreciation: ['{n} took part in class today with great enthusiasm. Well done!', '{n} helped a classmate today. We are proud of this kindness.', '{n} read aloud very well in class today.'],
  academic: ['{n} needs more practice at home. Please revise today\'s lesson with {n}.', '{n} did not complete the classwork today. Please check the notebook.', '{n} is doing well in studies and can try harder questions.'],
  general: ['Please send {n} to school in the full uniform from tomorrow.', 'Please send the signed school diary with {n} tomorrow.'],
};

/* ---------- Flow 14b-III: older Appreciation and Behaviour notes, so the behaviour log has months of history ---------- */

const HISTORY_APPRECIATION = [
  '{n} took part in class today with great enthusiasm. Well done!',
  '{n} helped a classmate today. We are proud of this kindness.',
  '{n} read aloud very well in class today.',
  '{n} led the group work with patience. Please keep encouraging this at home.',
];
const HISTORY_BEHAVIOUR = [
  '{n} was disturbing the class today. Please talk to {n} at home.',
  '{n} was late to class more than once this week. Please help {n} to arrive on time.',
  '{n} did not follow the instructions in the lab today. Please talk about the safety rules at home.',
];

/**
 * Notes of the months before the thirty-day window of the rest of the seed (the same real services: written, checked by the approver of the
 * class, acknowledged by the family). Every division except 2-A gets a few children praised and one or two with a Behaviour note, so the
 * Principal, the Section Head, the Coordinator and the class teachers each see a log with several months, and a Behaviour concern that
 * repeats. Choices come from a repeatable hash on the division label, never from chance. 2-A is left alone: its demo children are scripted.
 */
function seedBehaviourHistory(c: Ctx): void {
  const first = c.past[0];
  if (!first) return;
  const old = schoolDates(c.db, c.year, c.year.start, addDaysIso(first, -1));
  if (old.length < 20) return;
  const dayAt = (f: number): string => old[Math.min(old.length - 1, Math.floor(old.length * f))] ?? first;
  for (const d of c.db.divisions.filter((v) => v.schoolId === c.school.id && v.yearId === c.year.id)) {
    const label = labelOf(c.db, d);
    const staffId = classTeacherOf(c, d);
    if (label === '2-A' || !staffId) continue;
    const kids = rollOf(c, d).filter((s) => !c.skip.has(s.id));
    if (kids.length < 4) continue;
    const at = (key: string, avoid: number[] = []): number => {
      let i = hash(`${label}|${key}`) % kids.length;
      while (avoid.includes(i)) i = (i + 1) % kids.length;
      return i;
    };
    const star = at('star');
    const star2 = at('star2', [star]);
    const concern = at('concern', [star, star2]);
    const concern2 = at('concern2', [star, star2, concern]);
    const plan: { kid: number; category: 'appreciation' | 'behaviour'; f: number }[] = [
      { kid: star, category: 'appreciation', f: 0.1 + (hash(`${label}|a1`) % 8) / 100 },
      { kid: star, category: 'appreciation', f: 0.38 + (hash(`${label}|a2`) % 8) / 100 },
      { kid: star, category: 'appreciation', f: 0.7 + (hash(`${label}|a3`) % 8) / 100 },
      { kid: star2, category: 'appreciation', f: 0.55 + (hash(`${label}|a4`) % 8) / 100 },
      { kid: concern, category: 'behaviour', f: 0.28 + (hash(`${label}|b1`) % 6) / 100 },
    ];
    if (hash(`${label}|rep`) < 60) plan.push({ kid: concern, category: 'behaviour', f: 0.62 + (hash(`${label}|b2`) % 6) / 100 });
    if (hash(`${label}|two`) < 40) plan.push({ kid: concern2, category: 'behaviour', f: 0.85 + (hash(`${label}|b3`) % 6) / 100 });
    plan.forEach((p, i) => {
      const st = kids[p.kid];
      const bank = p.category === 'appreciation' ? HISTORY_APPRECIATION : HISTORY_BEHAVIOUR;
      const text = bank[hash(`${label}|${i}|text`) % bank.length] ?? bank[0] ?? '';
      const day = dayAt(p.f);
      const hour = 9 + (hash(`${label}|${i}|hour`) % 6);
      const n = write(c, staffId, d, st, p.category, text, day, hour, hash(`${label}|${i}|min`) % 50);
      if (!n || !st) return;
      if (n.status === 'awaiting') {
        const plan2 = approverPlan(c.db, c.school, d, n.writerPersonId, day);
        const approver = c.db.people.find((person) => person.id === plan2.personIds[0]);
        if (approver) decideAs(c, approver.mobile, n, 'approve', day, hour + 2);
      }
      if (n.status === 'sent') seenBy(c, n, primaryOf(c, st), (n.sentAt ?? n.createdAt) + (2 + (i % 5)) * HOUR);
    });
  }
}

export function seedNotesDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  seedTemplates(db, school, now);
  const todayIst = new Date(now + 5.5 * HOUR).toISOString().slice(0, 10);
  const upTo = todayIst > year.end ? year.end : todayIst;
  const past = schoolDates(db, year, year.start > addDaysIso(upTo, -30) ? year.start : addDaysIso(upTo, -30), upTo);
  if (past.length < 6) return;
  const c: Ctx = { db, school, year, now, today: upTo, past, memo: new Memo(db), skip: new Set() };

  const nirav = db.guardians.find((g) => g.mobile === '9825070001');
  const aarav = db.students.find((s) => s.schoolId === school.id && s.firstName === 'Aarav' && s.lastName === 'Sharma');
  const om = db.students.find((s) => s.schoolId === school.id && s.firstName === 'Om' && s.lastName === 'Sharma');
  const sejalG = db.guardians.find((g) => g.mobile === '9825070002');
  const sejalKid = sejalG ? db.students.find((s) => s.familyId === sejalG.familyId) : undefined;
  for (const s of [aarav, om, sejalKid]) if (s) c.skip.add(s.id);

  const d2a = divisionOf(c, '2-A');
  const d8a = divisionOf(c, '8-A');
  const d11a = divisionOf(c, '11-A');
  const ct2a = d2a ? classTeacherOf(c, d2a) : undefined;
  const maths2a = 'BOP-0028';
  const isha = db.staff.find((s) => db.people.find((p) => p.id === s.personId)?.mobile === '9825050001')?.id;
  const others2a = d2a ? rollOf(c, d2a).filter((s) => !c.skip.has(s.id)) : [];

  // --- Nirav Sharma's children (2-A)
  const appreciation = write(c, ct2a, d2a, aarav, 'appreciation', '{n} helped a classmate carry books today. Well done!', dayBack(c, 6), 11);
  if (appreciation) seenBy(c, appreciation, nirav, appreciation.createdAt + 3 * HOUR);
  write(c, maths2a, d2a, aarav, 'academic', '{n} needs more practice with the table of 3. Please revise it at home.', dayBack(c, 3), 12, 20);
  const health = write(c, ct2a, d2a, om, 'health', '{n} had a headache in the afternoon and rested for ten minutes. He is fine now.', dayBack(c, 2), 14);
  if (health) {
    parentSays(c, health, nirav, 'Thank you for telling us. We will watch him tonight.', health.createdAt + 2 * HOUR);
    teacherSays(c, health, 'Thank you. I will keep an eye on him tomorrow too.', health.createdAt + 20 * HOUR, dayBack(c, 1));
    parentSays(c, health, nirav, 'He is well today, thank you.', when(c, dayBack(c, 1), 17, 10));
  }

  // --- Behaviour notes: waiting, approved, returned (the approver is the Section Head, the Coordinator or the Vice Principal)
  const w1 = others2a[2];
  write(c, maths2a, d2a, w1, 'behaviour', '{n} kept talking during the maths test after two reminders. Please speak with {n} at home.', dayBack(c, 0), 10, 30);
  const d5a = divisionOf(c, '5-A');
  const d5aKids = d5a ? rollOf(c, d5a) : [];
  write(c, 'BOP-0027', d5a, d5aKids[1], 'behaviour', '{n} left the class without asking twice today. Please talk about the school rules at home.', dayBack(c, 1), 11);
  const d9b = divisionOf(c, '9-B');
  const d9bKids = d9b ? rollOf(c, d9b) : [];
  const approved = write(c, isha, d9b, d9bKids[3], 'behaviour', '{n} was late to the first period three times this week. Please help {n} to arrive on time.', dayBack(c, 5), 9, 40);
  decideAs(c, '9825030006', approved, 'approve', dayBack(c, 5), 12);
  if (approved && approved.status === 'sent') {
    const g = guardiansOf(db, db.students.find((s) => s.id === approved.studentId) as StudentRecord)[0];
    seenBy(c, approved, g, when(c, dayBack(c, 4), 8, 30));
  }
  const d8aKids = d8a ? rollOf(c, d8a) : [];
  const returned = write(c, 'BOP-0012', d8a, d8aKids[4], 'behaviour', '{n} and another child fought at lunch. Please speak with {n}.', dayBack(c, 4), 13, 15);
  decideAs(c, '9825030006', returned, 'return', dayBack(c, 4), 15, 'Please do not name the other child. Say what happened in {n}\'s own words.');
  const d11b = divisionOf(c, '11-B');
  const d11bKids = d11b ? rollOf(c, d11b) : [];
  write(c, isha, d11b, d11bKids[0], 'behaviour', '{n} used the phone during the English period. Please talk about the school rule.', dayBack(c, 0), 11, 5);
  write(c, isha, d8a, d8aKids.find((s) => !c.skip.has(s.id) && s.id !== d8aKids[4]?.id), 'behaviour', '{n} was not wearing the school tie for the third day. Please help {n} with the uniform.', dayBack(c, 1), 10, 45);

  // --- a note withdrawn after it was sent, and one informed by phone
  const d4a = divisionOf(c, '4-A');
  const d4Kids = d4a ? rollOf(c, d4a) : [];
  const wrongChild = write(c, d4a ? classTeacherOf(c, d4a) : undefined, d4a, d4Kids[2], 'academic', '{n} did not submit the project on the planets. Please send it tomorrow.', dayBack(c, 5), 12, 30);
  if (wrongChild && wrongChild.status === 'sent' && d4a) {
    const x = xOfStaff(c, wrongChild.writerStaffId ?? '', when(c, dayBack(c, 4), 9, 0), dayBack(c, 4));
    if (x) {
      try {
        withdrawNote(x, wrongChild, 'Sent for the wrong child. I will write again to the right family.');
      } catch {
        /* nothing to withdraw */
      }
    }
  }
  const d7a = divisionOf(c, '7-A');
  const d7Kids = d7a ? rollOf(c, d7a) : [];
  const phoned = write(c, d7a ? classTeacherOf(c, d7a) : undefined, d7a, d7Kids[5], 'academic', '{n} has not brought the homework notebook for a week. Please check the bag every evening.', dayBack(c, 5), 12, 40);
  if (phoned && phoned.status === 'sent' && d7a) {
    const x = xOfStaff(c, phoned.writerStaffId ?? '', when(c, dayBack(c, 3), 10, 30), dayBack(c, 3));
    if (x) {
      try {
        informByPhone(x, phoned, { remark: 'Spoke to the mother. She will check the bag every evening.', clientRequestId: `seed-ph-${counter}` });
      } catch {
        /* not the class teacher */
      }
    }
  }

  // --- "Do not send notes" in 8-A: one parent of a family of two, and the only parent of another child (the note could not be delivered)
  const principalPerson = db.people.find((p) => p.mobile === '9825030001');
  const blockable = d8aKids.filter((s) => !c.skip.has(s.id));
  const twoParents = blockable.find((s) => guardiansOf(db, s).filter((g) => g.mobile !== '').length >= 2);
  const onlyParent = blockable.find((s) => s.id !== twoParents?.id && guardiansOf(db, s).length === 1 && guardiansOf(db, s)[0]?.mobile !== '');
  const blockAt = when(c, dayBack(c, 7), 10);
  if (principalPerson && twoParents) {
    const second = guardiansOf(db, twoParents).filter((g) => !g.primary)[0] ?? guardiansOf(db, twoParents)[1];
    if (second) setNotesBlock(twoParents, second, principalPerson, { blocked: true, reason: 'Written instruction from the family: only the first parent gets school messages.', letterRef: 'LTR/26/014' }, blockAt);
    c.skip.add(twoParents.id);
  }
  if (principalPerson && onlyParent) {
    const g = guardiansOf(db, onlyParent)[0];
    if (g) setNotesBlock(onlyParent, g, principalPerson, { blocked: true, reason: 'Written instruction from the family: no school messages for now.', letterRef: 'LTR/26/015' }, blockAt);
    c.skip.add(onlyParent.id);
  }
  const d8ct = d8a ? classTeacherOf(c, d8a) : undefined;
  if (twoParents) {
    const n = write(c, d8ct, d8a, twoParents, 'appreciation', '{n} gave a very good talk in assembly today. Congratulations!', dayBack(c, 3), 10, 15);
    if (n) seenBy(c, n, primaryOf(c, twoParents), n.createdAt + 5 * HOUR);
  }
  if (onlyParent) write(c, d8ct, d8a, onlyParent, 'general', 'Please meet the class teacher this week to talk about {n}.', dayBack(c, 2), 11, 45);

  // --- Sejal Parmar's child (8-A): one seen, one new
  if (sejalKid && sejalG) {
    const s1 = write(c, isha, d8a, sejalKid, 'appreciation', '{n} wrote a very neat letter in English today. Well done!', dayBack(c, 4), 10, 50);
    if (s1) seenBy(c, s1, sejalG, s1.createdAt + 2 * HOUR);
    write(c, 'BOP-0012', d8a, sejalKid, 'academic', '{n} needs to practise the algebra sums again. Please sit with {n} for twenty minutes.', dayBack(c, 1), 12, 25);
  }

  // --- one note to three children of 11-A in one step
  if (d11a && isha) {
    const x = xOfStaff(c, isha, when(c, dayBack(c, 2), 12), dayBack(c, 2));
    const kids = rollOf(c, d11a).slice(0, 3);
    if (x && kids.length === 3) {
      try {
        const r = writeNotes(x, { divisionId: d11a.id, studentIds: kids.map((k) => k.id), category: 'appreciation', text: 'Great work in the group presentation today, {n}!', clientRequestId: 'seed-nt-group' });
        r.notes.forEach((item, i) => {
          const n = db.notes.find((v) => v.id === item.id);
          const kid = kids[i];
          if (n && kid && hash(kid.admissionNo) < 70) seenBy(c, n, primaryOf(c, kid), n.createdAt + (2 + i) * HOUR);
        });
      } catch {
        /* a child of the group is the teacher's own */
      }
    }
  }

  // --- the rest of the school: one or two notes per division, written by the class teacher
  for (const d of db.divisions.filter((v) => v.schoolId === school.id && v.yearId === year.id)) {
    const label = labelOf(db, d);
    const staffId = classTeacherOf(c, d);
    if (!staffId || ['2-A', '8-A', '5-A', '4-A', '7-A', '9-B', '11-B', '11-A'].includes(label)) continue;
    const kids = rollOf(c, d).filter((s) => !c.skip.has(s.id));
    if (kids.length === 0) continue;
    const count = hash(`${label}|count`) % 3 === 0 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const st = kids[hash(`${label}|${k}|kid`) % kids.length];
      const v = hash(`${label}|${k}|cat`);
      const category: 'appreciation' | 'academic' | 'general' = v < 55 ? 'appreciation' : v < 85 ? 'academic' : 'general';
      const bank = BANK[category];
      const text = bank[hash(`${label}|${k}|text`) % bank.length] ?? bank[0] ?? '';
      const n = write(c, staffId, d, st, category, text, dayBack(c, 1 + (hash(`${label}|${k}|day`) % 12)), 9 + (hash(`${label}|${k}|hour`) % 7), hash(`${label}|${k}|min`) % 50);
      if (!n || n.status !== 'sent' || !st) continue;
      const g = primaryOf(c, st);
      const v2 = hash(`${st.admissionNo}|${k}|ack`);
      if (v2 < 68) {
        seenBy(c, n, g, n.createdAt + (1 + (v2 % 18)) * HOUR);
        if (v2 % 9 === 0) {
          parentSays(c, n, g, 'Thank you. We will take care of this at home.', n.createdAt + 22 * HOUR);
          teacherSays(c, n, 'Thank you for the quick reply.', n.createdAt + 26 * HOUR, dayBack(c, 0));
        }
      }
    }
  }

  seedBehaviourHistory(c);

  // --- the families that opened the Diary lately, a few days ago, or never (2-A, 8-A and 11-A)
  for (const d of [d2a, d8a, d11a]) {
    if (!d) continue;
    for (const st of rollOf(c, d)) {
      const v = hash(`${st.admissionNo}|visit`);
      const g = primaryOf(c, st);
      if (!g || v >= 85) continue;
      const back = v < 55 ? v % 2 : 3 + (v % 4);
      recordVisit(db, st.id, g.id, when(c, dayBack(c, back), 8 + (v % 9), v % 50));
    }
  }
  if (aarav && nirav) recordVisit(db, aarav.id, nirav.id, when(c, dayBack(c, 1), 19, 30));
  if (om && nirav) recordVisit(db, om.id, nirav.id, when(c, dayBack(c, 1), 19, 30));
}
