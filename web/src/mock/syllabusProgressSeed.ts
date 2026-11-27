import type { UnitInputDto } from '@/api/dto/syllabus';
import { addDaysIso } from '@/domain/academic';
import type { ClassKey } from '@/domain/school';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ClassRecord, MockDb, SchoolRecord, SyllabusRecord } from './db';
import { HttpError } from './http';
import { calendarKind } from './staffAttendanceService';
import { syllabusAccess, type SylX } from './syllabusAccess';
import { classSlots, divisionsOfSlot, teacherOf } from './syllabusCore';
import { spreadPlan } from './syllabusPlanService';
import { runCheck } from './syllabusProgressBoard';
import { divisionChapters } from './syllabusProgressCore';
import { publish, saveStructure, startSyllabus, type SylContext } from './syllabusService';

/**
 * Demo of Flow 14c-2 on Demo School Bopal. The Class 6 and 7 Mathematics syllabi of 14c-1 are dated from the day they were made, so they
 * can never be behind; the demo adds two small Published syllabi for Class 4 (Section Head Sunil Trivedi's scope), dated from the start of
 * the year, and ticks them so every status shows:
 *  - 4-A Mathematics (Sunil Trivedi): behind by 4 chapters, so the teacher and the Principal were alerted
 *  - 4-A English (Ishita Goswami, class teacher of 4-A): on track, with one tick that was made and undone with a reason
 *  - 4-B English (Gaurav Iyer, class teacher of 4-B): one chapter ahead
 *  - 4-B Mathematics: no teacher allotted, so it is in the "No teacher allotted" list
 * The 14c-1 syllabi have no ticks: 7-A and 7-B Mathematics are "On track", 6-B Mathematics has "No plan". The check of the previous teaching
 * day has run (made by the real check rules), so the Alerts list and "Last check" have rows. Ticks are written as records, the structure and
 * the dates come from the real services.
 */

const DEMO_SCHOOL = 'sch_bop';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
}

function attempt<T>(step: () => T): T | undefined {
  try {
    return step();
  } catch (e) {
    if (e instanceof HttpError) return undefined;
    throw e;
  }
}

const topicNames = (chapter: string): { name: string }[] => [{ name: `${chapter}: ideas` }, { name: `${chapter}: practice` }];
const chapterOf = (name: string, periods: number) => ({ name, periods, topics: topicNames(name), outcomes: [{ text: `Explain and use ${name.toLowerCase()}` }] });

const MATHS: [string, string[]][] = [
  ['Numbers', ['Place value', 'Addition', 'Subtraction', 'Multiplication', 'Division']],
  ['Shapes and measures', ['Shapes', 'Length', 'Weight', 'Time', 'Money']],
];
const ENGLISH: [string, string[]][] = [
  ['Reading', ['Story time', 'Poems', 'Letters', 'Sentences']],
  ['Writing', ['Describing words', 'Short paragraphs', 'My day', 'Our school']],
];

function unitsOf(c: Ctx, lists: [string, string[]][]): UnitInputDto[] {
  return lists.map(([name, chapters], i) => ({ name, termId: c.year.terms[i]?.id ?? c.year.terms[0]?.id ?? null, chapters: chapters.map((ch) => chapterOf(ch, 6)) }));
}

const classOf = (c: Ctx, key: ClassKey): ClassRecord | undefined => c.db.classes.find((v) => v.schoolId === c.school.id && v.yearId === c.year.id && v.key === key);

function xFor(c: Ctx, personId: string, role: string, today = c.today, now = c.now): SylX | null {
  const person = c.db.people.find((p) => p.id === personId);
  const assignment = c.db.assignments.find((a) => a.personId === personId && a.roleKey === role && a.schoolId === c.school.id);
  if (!person || !assignment) return null;
  return { db: c.db, school: c.school, person, acc: syllabusAccess({ kind: 'school', assignment, person, db: c.db, today }, c.school), now, today, lock: null };
}

/** A Published manual syllabus of a class subject, spread evenly from the start of the year for every division that has a teacher. */
function publishedFromYearStart(c: Ctx, x: SylX, key: ClassKey, code: string, lists: [string, string[]][], request: string): SyllabusRecord | undefined {
  const cls = classOf(c, key);
  const subject = c.db.subjects.find((s) => s.schoolId === c.school.id && s.code === code);
  const slot = cls && subject ? classSlots(c.db, cls).find((s) => s.subjectId === subject.id && s.stream === '') : undefined;
  if (!cls || !subject || !slot) return undefined;
  const started = attempt(() => startSyllabus(x, { classId: cls.id, stream: '', subjectId: subject.id, source: 'manual', clientRequestId: request }));
  const syl = started && c.db.syllabi.find((v) => v.id === started.syllabusId);
  if (!syl) return undefined;
  const ctx: SylContext = { syl, cls, year: c.year };
  attempt(() => saveStructure(x, ctx, { units: unitsOf(c, lists), clientRequestId: `${request}-save` }));
  attempt(() => publish(x, ctx));
  if (syl.status !== 'published') return undefined;
  const divisions = divisionsOfSlot(c.db, cls, '').filter((d) => teacherOf(c.db, d.id, subject.id, c.today));
  const [first, ...rest] = divisions;
  if (first) {
    const body = { start: c.year.start, apply: false, alsoDivisionIds: rest.map((d) => d.id), clientRequestId: `${request}-spread` };
    const preview = attempt(() => spreadPlan(x, first.id, subject.id, body));
    if (preview) attempt(() => spreadPlan(x, first.id, subject.id, { ...body, apply: true, acknowledged: preview.divisions.flatMap((d) => d.warnings.map((w) => w.key)) }));
  }
  return syl;
}

let seq = 0;

/** Done on `count` chapters from the first, each completed `delay` days after its planned end (never later than `limit`). */
function tickChapters(c: Ctx, syl: SyllabusRecord, divisionId: string, subjectId: string, count: number, delay: number, limit: string): void {
  const teacher = teacherOf(c.db, divisionId, subjectId, c.today);
  const person = teacher && c.db.people.find((p) => p.id === teacher.personId);
  if (!teacher || !person) return;
  const list = divisionChapters(c.db, syl, divisionId, subjectId, c.today).filter((v) => !v.excluded);
  let last = c.year.start;
  for (const item of list.slice(0, count)) {
    const planned = item.plannedEnd ? addDaysIso(item.plannedEnd, delay) : limit;
    let date = planned > limit ? limit : planned;
    if (date < last) date = last;
    last = date;
    const at = Math.min(Date.parse(`${date}T06:30:00Z`), c.now - HOUR);
    const group = id('tg');
    const request = `seed-tick-${++seq}`;
    for (const topic of item.chapter.topics.filter((t) => t.status === 'active')) {
      c.db.topicProgress.push({
        id: id('tk'),
        schoolId: c.school.id,
        syllabusId: syl.id,
        divisionId,
        subjectId,
        chapterId: item.chapter.id,
        topicId: topic.id,
        completedOn: date,
        at,
        byPersonId: person.id,
        by: person.name,
        byKind: 'teacher',
        bySubstitute: false,
        group,
        viaChapter: true,
        clientRequestId: request,
        undone: false,
      });
    }
  }
}

/** A chapter ticked by mistake three days ago and undone two days ago with a reason: it stays in the activity list, not in the figures. */
function undoneTick(c: Ctx, syl: SyllabusRecord, divisionId: string, subjectId: string, chapterIndex: number): void {
  const teacher = teacherOf(c.db, divisionId, subjectId, c.today);
  const person = teacher && c.db.people.find((p) => p.id === teacher.personId);
  const item = divisionChapters(c.db, syl, divisionId, subjectId, c.today).filter((v) => !v.excluded)[chapterIndex];
  if (!teacher || !person || !item) return;
  const group = id('tg');
  const recordedAt = c.now - 3 * DAY;
  const date = addDaysIso(c.today, -3) < c.year.start ? c.year.start : addDaysIso(c.today, -3);
  for (const topic of item.chapter.topics.filter((t) => t.status === 'active')) {
    c.db.topicProgress.push({
      id: id('tk'),
      schoolId: c.school.id,
      syllabusId: syl.id,
      divisionId,
      subjectId,
      chapterId: item.chapter.id,
      topicId: topic.id,
      completedOn: date,
      at: recordedAt,
      byPersonId: person.id,
      by: person.name,
      byKind: 'teacher',
      bySubstitute: false,
      group,
      viaChapter: true,
      clientRequestId: `seed-tick-${++seq}`,
      undone: true,
      undoneBy: person.name,
      undoneByPersonId: person.id,
      undoneByKind: 'teacher',
      undoneAt: c.now - 2 * DAY,
      undoReason: 'Ticked the wrong chapter by mistake, not taught yet',
      undoneViaChapter: true,
    });
  }
}

const plannedBy = (c: Ctx, syl: SyllabusRecord, divisionId: string, subjectId: string): number =>
  divisionChapters(c.db, syl, divisionId, subjectId, c.today).filter((v) => !v.excluded && v.plannedEnd !== null && v.plannedEnd <= c.today).length;

export function seedSyllabusProgressDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const today = new Date(now + 5.5 * HOUR).toISOString().slice(0, 10);
  const c: Ctx = { db, school, year, now, today: today > year.end ? year.end : today };
  const principal = xFor(c, 'per_kiran', 'principal');
  if (!principal || c.today <= year.start) return;
  const divisionOf = (key: ClassKey, name: string) => db.divisions.find((d) => d.classId === classOf(c, key)?.id && d.name === name);

  const maths = publishedFromYearStart(c, principal, '4', 'MAT', MATHS, 'seed-p14c2-m4');
  const english = publishedFromYearStart(c, principal, '4', 'ENG', ENGLISH, 'seed-p14c2-e4');
  const a = divisionOf('4', 'A');
  const b = divisionOf('4', 'B');

  if (maths && a) {
    const planned = plannedBy(c, maths, a.id, maths.subjectId);
    tickChapters(c, maths, a.id, maths.subjectId, Math.max(0, planned - 4), 4, c.today);
  }
  if (english && a) {
    const planned = plannedBy(c, english, a.id, english.subjectId);
    tickChapters(c, english, a.id, english.subjectId, planned, 0, c.today);
    undoneTick(c, english, a.id, english.subjectId, planned);
  }
  if (english && b) {
    const planned = plannedBy(c, english, b.id, english.subjectId);
    tickChapters(c, english, b.id, english.subjectId, planned + 1, 0, addDaysIso(c.today, -1) < year.start ? year.start : addDaysIso(c.today, -1));
  }

  // The check of the previous teaching day, made by the real rules (alerts, summaries, the run record)
  for (let back = 1; back <= 7; back++) {
    const date = addDaysIso(c.today, -back);
    if (date < year.start) break;
    if (calendarKind(db, school.id, date).kind !== 'working') continue;
    const at = Date.parse(`${date}T10:30:00Z`);
    const x = xFor(c, 'per_kiran', 'principal', date, at);
    if (x) runCheck(x, year, 'system');
    break;
  }
}
