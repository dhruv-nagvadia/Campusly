import type { HomeworkAttachmentDto, HomeworkType } from '@/api/dto/diary';
import { addDaysIso } from '@/domain/academic';
import { periodWiseFor } from '@/domain/attendancePeriod';
import { classOf, labelOf, rulesOf, schoolDates } from './attendanceService';
import type { AcademicYearRecord, AssignmentRecord, DivisionRecord, HomeworkRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { diaryAccess } from './diaryAccess';
import {
  audienceDate,
  audienceOf,
  editHomework,
  markSeen,
  Memo,
  postHomework,
  reviewSubmission,
  submitHomework,
  withdrawHomework,
  type DiaryX,
} from './diaryHomeworkService';
import { guardiansOf } from './attendanceNotify';
import { publishedCells } from './substitutionCore';

/**
 * Demo of Flow 14b-I on Demo School Bopal: about 30 homework and classwork items of the last five school days, made by the real service so the
 * numbers follow the rules. Isha Menon (English, 8-A, 9-B, 11-A, 11-B) has the online ones: a letter with submissions in every state (reviewed,
 * asked to redo, waiting for review, one late), and two more waiting for review. The Principal sees every division; Class 5-B, 6-B and a few
 * others have posted nothing lately, so the "no homework" card has names. Aarav Sharma (2-A, period-wise) has one classwork he missed in
 * class. A second demo parent (Sejal Parmar, 9825070002) has a child in 8-A with homework to submit, one to send again and the rest not seen yet.
 * Seen marks and submissions come from a repeatable hash, never from chance, and are embedded in the homework to keep the saved database small.
 */

const DEMO_SCHOOL = 'sch_bop';
const MIN = 60_000;
const HOUR = 60 * MIN;
const SEJAL_MOBILE = '9825070002';

const hash = (text: string): number => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 100;
};

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
  /** The last five school days up to today, oldest first. */
  days: string[];
  /** The last thirty days up to today, oldest first: the classwork Aarav missed can be older than the five days. */
  past: string[];
  /** Every school day from the first of those to two weeks ahead, for due dates. */
  all: string[];
  memo: Memo;
}

interface Spec {
  by: string;
  div: string;
  subject: string;
  day: number;
  type?: HomeworkType;
  title: string;
  text?: string;
  /** School days after the posting day. */
  due?: number;
  online?: boolean;
  file?: HomeworkAttachmentDto;
}

const PDF = (name: string): HomeworkAttachmentDto => ({ kind: 'pdf', name, size: 380_000 });
const PHOTO = (name: string): HomeworkAttachmentDto => ({ kind: 'photo', name, size: 640_000 });

const SPECS: Spec[] = [
  // Isha Menon: the online ones of 8-A and 9-B, notebook work of 11-A and 11-B
  { by: 'BOP-0014', div: '8-A', subject: 'English', day: 1, title: 'Letter to the editor', text: 'Write a letter to the editor about plastic in your neighbourhood. About 150 words, neat handwriting. Send a photo of the page.', due: 2, online: true, file: PDF('letter-format.pdf') },
  { by: 'BOP-0014', div: '8-A', subject: 'English', day: 3, title: 'Unit 4 comprehension', text: 'Read the passage on page 52 and answer questions 1 to 6.', due: 2, online: true },
  { by: 'BOP-0014', div: '9-B', subject: 'English', day: 2, title: 'Poem summary', text: 'Summarise the poem in 60 words and note two figures of speech.', due: 2, online: true },
  { by: 'BOP-0014', div: '11-A', subject: 'English', day: 3, type: 'classwork', title: 'Reading practice: Chapter 5', text: 'Read Chapter 5 aloud in pairs and note five new words.' },
  { by: 'BOP-0014', div: '11-B', subject: 'English', day: 4, title: 'Essay outline', text: 'Make an outline for the essay on social media. Headings and three points each.', due: 3 },
  // Middle and Secondary
  { by: 'BOP-0012', div: '8-A', subject: 'Mathematics', day: 2, title: 'Algebra exercise 4.2', text: 'Solve sums 1 to 12 of Exercise 4.2. Show every step.', due: 2, online: true },
  { by: 'BOP-0012', div: '10-B', subject: 'Mathematics', day: 3, title: 'Quadratic equations worksheet', due: 1, file: PDF('worksheet-quadratic.pdf') },
  { by: 'BOP-0008', div: '8-A', subject: 'Science', day: 4, title: 'Draw and label the plant cell', text: 'Neat diagram in the notebook with six labels.', due: 3 },
  { by: 'BOP-0009', div: '10-A', subject: 'Science', day: 3, title: 'Chemical reactions: balance the equations', due: 2 },
  { by: 'BOP-0017', div: '6-A', subject: 'Mathematics', day: 3, title: 'Fractions: sums 1 to 10', text: 'Page 41, sums 1 to 10.', due: 2, online: true },
  { by: 'BOP-0020', div: '6-A', subject: 'Science', day: 2, title: 'Parts of a flower', due: 2 },
  { by: 'BOP-0013', div: '6-B', subject: 'English', day: 3, title: 'Write five sentences about your pet', due: 1 },
  { by: 'BOP-0011', div: '7-B', subject: 'English', day: 2, title: 'Story: The Lost Kite', text: 'Read the story and write the moral in two lines.', due: 2 },
  { by: 'BOP-0011', div: '10-A', subject: 'English', day: 1, title: 'Notice writing', text: 'Write a notice for the school notice board about the annual day rehearsal.', due: 1 },
  { by: 'BOP-0016', div: '7-A', subject: 'Gujarati', day: 3, title: 'Ekam kasoti', due: 2 },
  { by: 'BOP-0015', div: '7-A', subject: 'Hindi', day: 4, title: 'Hindi vyakaran: sangya', due: 2, file: PHOTO('sangya-chart.jpg') },
  { by: 'BOP-0022', div: '8-A', subject: 'Social Science', day: 0, title: 'Map work: rivers of India', due: 2 },
  { by: 'BOP-0013', div: '9-A', subject: 'English', day: 2, title: 'Grammar: reported speech', due: 2 },
  // Primary
  { by: 'BOP-0029', div: '2-A', subject: 'English', day: 3, title: 'Write the names of five fruits', text: 'Write the names of five fruits and draw them.', due: 1 },
  { by: 'BOP-0028', div: '2-A', subject: 'Mathematics', day: 4, title: 'Tables of 2 and 3', text: 'Write the tables of 2 and 3 once. Learn them by heart.', due: 2 },
  { by: 'BOP-0026', div: '2-A', subject: 'Hindi', day: 2, title: 'Swar likhna', text: 'Swar likhna, ek panna.', due: 1 },
  { by: 'BOP-0018', div: '2-A', subject: 'Environmental Studies', day: 1, title: 'Plants around us', text: 'Collect two leaves and paste them in the notebook.', due: 2 },
  { by: 'BOP-0025', div: '1-A', subject: 'Mathematics', day: 3, title: 'Count and write 1 to 20', due: 1 },
  { by: 'BOP-0030', div: '1-B', subject: 'Mathematics', day: 4, title: 'Count and write 1 to 20', due: 2 },
  { by: 'BOP-0018', div: '3-A', subject: 'Mathematics', day: 3, title: 'Addition: sums with carrying', due: 2 },
  { by: 'BOP-0025', div: '3-B', subject: 'Gujarati', day: 3, title: 'Gujarati varnamala', due: 2 },
  { by: 'BOP-0027', div: '4-A', subject: 'Hindi', day: 2, title: 'Kahani padho aur likho', text: 'Read the story on page 18 and write the new words.', due: 2 },
  { by: 'BOP-0024', div: '4-B', subject: 'Hindi', day: 2, title: 'Ling badlo', due: 1 },
  { by: 'BOP-0027', div: '5-A', subject: 'Hindi', day: 4, title: 'Anuched: mera vidyalay', due: 3 },
];

/** The staff member's login-less "teacher" workspace of the date, built only to post through the real service. */
function xFor(c: Ctx, staffId: string, at: number, today: string): DiaryX | null {
  const staff = c.db.staff.find((s) => s.id === staffId);
  const person = staff ? c.db.people.find((p) => p.id === staff.personId) : undefined;
  if (!staff || !person) return null;
  const real = c.db.assignments.find((a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === c.school.id);
  const assignment: AssignmentRecord = real ?? { id: `asg_seed_${staffId}`, personId: person.id, roleKey: 'teacher', kind: 'school', startsOn: c.year.start, orgId: c.school.orgId, schoolId: c.school.id };
  return { db: c.db, school: c.school, person, acc: diaryAccess({ kind: 'school', assignment, person, db: c.db, today }, c.school), now: at, today };
}

/** A time on a school day, never after now. */
const when = (c: Ctx, day: string, hour: number, minute = 0): number => Math.min(Date.parse(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`), c.now - 2 * MIN);

const dayAfter = (c: Ctx, day: string, n: number): string => c.all[Math.min(c.all.indexOf(day) + n, c.all.length - 1)] ?? addDaysIso(day, n);

function divisionOf(c: Ctx, label: string): DivisionRecord | undefined {
  return c.db.divisions.find((d) => d.schoolId === c.school.id && d.yearId === c.year.id && labelOf(c.db, d) === label);
}

const subjectIdOf = (c: Ctx, name: string): string | undefined => c.db.subjects.find((s) => s.schoolId === c.school.id && s.name === name)?.id;

function post(c: Ctx, s: Spec, n: number, override?: { day?: string; taughtOn?: string; slot?: string }): HomeworkRecord | null {
  const d = divisionOf(c, s.div);
  const subjectId = subjectIdOf(c, s.subject);
  const day = override?.day ?? c.days[s.day];
  if (!d || !subjectId || !day) return null;
  const at = when(c, day, 9 + (n % 5), (n * 7) % 50);
  const x = xFor(c, s.by, at, day);
  if (!x) return null;
  const type: HomeworkType = s.type ?? 'homework';
  try {
    const r = postHomework(x, {
      type,
      targets: [{ divisionId: d.id, subjectId }],
      title: s.title,
      ...(s.text ? { instructions: s.text } : {}),
      ...(type === 'homework' && s.due !== undefined ? { dueDate: dayAfter(c, day, s.due) } : {}),
      ...(type === 'classwork' ? { taughtOn: override?.taughtOn ?? day, ...(override?.slot ? { slot: override.slot } : {}) } : {}),
      onlineSubmission: !!s.online,
      attachments: s.file ? [s.file] : [],
      clientRequestId: `seed-hw-${n}`,
    });
    const id = r.items[0]?.id;
    return c.db.homework.find((h) => h.id === id) ?? null;
  } catch {
    return null;
  }
}

const kids = (c: Ctx, hw: HomeworkRecord): StudentRecord[] => audienceOf(c.memo, hw, audienceDate(c.db, hw, c.today)).map((r) => r.student);

/** Who opened it (hashed on the admission number, never on the student id, which is random in every build): a repeatable share of the families, 55 to 95 percent, within the first twelve hours. The demo children keep the newest ones unseen. */
function seeSeen(c: Ctx, hw: HomeworkRecord, skip: ReadonlySet<string>): void {
  const percent = 55 + (hash(hw.id) % 41);
  const fresh = hw.postedAt > c.now - 30 * HOUR;
  for (const st of kids(c, hw)) {
    if (fresh && skip.has(st.id)) continue;
    const v = hash(`${hw.id}|${st.admissionNo}`);
    if (v >= percent) continue;
    const g = guardiansOf(c.db, st).find((x) => x.primary) ?? guardiansOf(c.db, st)[0];
    if (!g) continue;
    markSeen(hw, st.id, g.id, Math.min(hw.postedAt + (1 + (v * 7) % 700) * MIN, c.now - MIN));
  }
}

/** Online homework: families send a photo, the teacher reviews. `rate` is the share who send; some are asked to redo; one may be late. */
function seeSubmissions(c: Ctx, hw: HomeworkRecord, spec: Spec, rate: number, skip: ReadonlySet<string>, redoFor: ReadonlySet<string>, lateOne: boolean): void {
  if (!hw.online || !hw.dueDate) return;
  let lateDone = false;
  for (const st of kids(c, hw)) {
    if (skip.has(st.id)) continue;
    const v = hash(`${hw.id}|sub|${st.admissionNo}`);
    if (v >= rate && !redoFor.has(st.id) && !(lateOne && !lateDone && v < rate + 12)) continue;
    const g = guardiansOf(c.db, st).find((x) => x.primary) ?? guardiansOf(c.db, st)[0];
    if (!g) continue;
    const isLate = lateOne && !lateDone && v >= rate;
    if (isLate) lateDone = true;
    const sentAt = isLate ? when(c, dayAfter(c, hw.dueDate, 1), 9, 20) : Math.min(hw.postedAt + (3 + (v % 30)) * HOUR, when(c, hw.dueDate, 18), c.now - MIN);
    if (sentAt <= hw.postedAt) continue;
    try {
      submitHomework(c.db, hw, st, { id: g.id, name: g.name }, [{ name: `${st.firstName.toLowerCase()}-homework.jpg`, size: 900_000 + v * 3000, kind: 'photo' }], `seed-sub-${hw.id}-${st.id}`, sentAt);
    } catch {
      continue;
    }
    const reviewAt = Math.min(sentAt + 4 * HOUR, c.now - MIN);
    const x = xFor(c, spec.by, reviewAt, c.days.find((d) => d >= new Date(reviewAt + 5.5 * HOUR).toISOString().slice(0, 10)) ?? c.today);
    if (!x || reviewAt <= sentAt) continue;
    const r = redoFor.has(st.id) ? 'redo' : v % 100 < rate * 0.55 ? 'reviewed' : v % 100 < rate * 0.7 ? 'redo' : null;
    if (!r) continue;
    try {
      reviewSubmission(x, hw, { studentId: st.id, decision: r, remark: r === 'redo' ? 'The photo is blurred. Please send it again.' : v % 3 === 0 ? 'Well done' : 'Checked' });
    } catch {
      /* already closed */
    }
  }
}

/** The second demo parent: a child of 8-A in a family of one, her mother's mobile and a Parent workspace. */
function seedSejal(c: Ctx): StudentRecord | undefined {
  const d = divisionOf(c, '8-A');
  if (!d) return undefined;
  const taken = c.db.guardians.some((g) => g.mobile === SEJAL_MOBILE);
  const pick = audienceRolls(c, d).find((st) => !taken && c.db.students.filter((s) => s.familyId === st.familyId).length === 1 && guardiansOf(c.db, st).length > 0);
  const g = pick ? (guardiansOf(c.db, pick).find((x) => x.primary) ?? guardiansOf(c.db, pick)[0]) : undefined;
  if (!pick || !g) return undefined;
  g.name = 'Sejal Parmar';
  g.mobile = SEJAL_MOBILE;
  g.relation = 'Mother';
  c.db.people.push({ id: 'per_sejal', name: 'Sejal Parmar', mobile: SEJAL_MOBILE, status: 'active', language: 'en', privacyAcceptedVersion: null, parentConsentPurposes: null });
  c.db.assignments.push({ id: 'asg_sejal_parent_bop', personId: 'per_sejal', roleKey: 'parent', kind: 'parent', startsOn: c.year.start, orgId: c.school.orgId, schoolId: c.school.id, studentId: pick.id });
  return pick;
}

const audienceRolls = (c: Ctx, d: DivisionRecord): StudentRecord[] => c.memo.roll(d, c.today).map((r) => r.student).sort((a, b) => a.admissionNo.localeCompare(b.admissionNo));

/** Classwork Aarav missed: a period of 2-A in the last school days where his period register says Absent or Leave. */
function missedClasswork(c: Ctx, aarav: StudentRecord | undefined, n: number): void {
  const d = divisionOf(c, '2-A');
  const cls = d ? classOf(c.db, d) : undefined;
  if (!aarav || !d || !cls || !periodWiseFor(rulesOf(c.db, c.school.id), cls.key)) return;
  const regs = c.db.attendancePeriodRegisters
    .filter((r) => r.divisionId === d.id && c.past.includes(r.date) && r.staffId && r.entries.some((e) => e.studentId === aarav.id && (e.status === 'A' || e.status === 'LV')))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const reg = regs[0];
  if (!reg || !reg.staffId) return;
  const cell = publishedCells(c.db, c.school, reg.date).find((v) => v.divisionId === d.id && v.slot === reg.slot);
  const subject = c.db.subjects.find((s) => s.id === reg.subjectId);
  if (!cell || !subject) return;
  post(c, { by: reg.staffId, div: '2-A', subject: subject.name, day: 0, type: 'classwork', title: 'Classwork: copy the poem', text: 'Copy the poem on page 24 in your best handwriting.' }, n, { day: reg.date, taughtOn: reg.date, slot: reg.slot });
}

export function seedDiaryDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const todayIst = new Date(now + 5.5 * HOUR).toISOString().slice(0, 10);
  const upTo = todayIst > year.end ? year.end : todayIst;
  const past = schoolDates(db, year, year.start > addDaysIso(upTo, -30) ? year.start : addDaysIso(upTo, -30), upTo);
  const days = past.slice(-5);
  const first = days[0];
  if (!first) return;
  const c: Ctx = { db, school, year, now, today: upTo, days, past, all: schoolDates(db, year, first, addDaysIso(upTo, 21)), memo: new Memo(db) };

  const sejalKid = seedSejal(c);
  const aarav = db.students.find((s) => s.schoolId === school.id && s.firstName === 'Aarav' && s.lastName === 'Sharma');
  const skip = new Set<string>([...(aarav ? [aarav.id] : []), ...(sejalKid ? [sejalKid.id] : [])]);

  const posted: { hw: HomeworkRecord; spec: Spec }[] = [];
  SPECS.forEach((spec, n) => {
    const hw = post(c, spec, n, undefined);
    if (hw) posted.push({ hw, spec });
  });
  const n0 = SPECS.length;
  missedClasswork(c, aarav, n0);

  const byTitle = (t: string): HomeworkRecord | undefined => posted.find((p) => p.hw.title === t)?.hw;
  const specOf = (t: string): Spec | undefined => posted.find((p) => p.hw.title === t)?.spec;

  // online homework: submissions and reviews. The letter is reviewed, with redo and one late; the child of the second demo parent was asked to redo it.
  const redo = new Set<string>(sejalKid ? [sejalKid.id] : []);
  const rates: [string, number, ReadonlySet<string>, ReadonlySet<string>, boolean][] = [
    ['Letter to the editor', 75, new Set(), redo, true],
    ['Poem summary', 60, new Set(), new Set(), false],
    ['Algebra exercise 4.2', 70, new Set(sejalKid ? [sejalKid.id] : []), new Set(), false],
    ['Unit 4 comprehension', 35, new Set(sejalKid ? [sejalKid.id] : []), new Set(), false],
    ['Fractions: sums 1 to 10', 50, new Set(), new Set(), false],
  ];
  for (const [title, rate, noSub, redoFor, lateOne] of rates) {
    const hw = byTitle(title);
    const spec = specOf(title);
    if (hw && spec) seeSubmissions(c, hw, spec, rate, noSub, redoFor, lateOne);
  }

  // one homework was edited (the due date moved), one was withdrawn
  const moved = byTitle('Swar likhna');
  const movedSpec = specOf('Swar likhna');
  if (moved && movedSpec && moved.dueDate) {
    const at = when(c, c.days[3] ?? c.today, 9, 30);
    const x = xFor(c, movedSpec.by, at, c.days[3] ?? c.today);
    if (x) {
      try {
        editHomework(x, moved, { title: moved.title, instructions: `${moved.instructions} Two pages now.`, dueDate: dayAfter(c, c.days[3] ?? c.today, 1), onlineSubmission: false, attachments: moved.attachments });
      } catch {
        /* the date is no longer open */
      }
    }
  }
  const wrong = byTitle('Kahani padho aur likho');
  if (wrong) {
    const at = when(c, c.days[3] ?? c.today, 10, 15);
    const x = xFor(c, 'BOP-0027', at, c.days[3] ?? c.today);
    if (x) {
      try {
        withdrawHomework(x, wrong, 'Wrong page number was given. I will post it again.');
      } catch {
        /* nothing to withdraw */
      }
    }
  }

  // seen marks last, so a withdrawn homework gets none
  for (const hw of db.homework) if (hw.status === 'posted') seeSeen(c, hw, skip);
}
