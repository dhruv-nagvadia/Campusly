import type { SyllabusProgressDto } from '@/api/dto/syllabus';
import type { NowTeachingDto } from '@/api/dto/syllabusProgress';
import { chapterState, figuresOf, percentOf, type ChapterTickState, type Figures } from '@/domain/syllabusProgress';
import type { ChapterPlanRecord, ClassRecord, DivisionRecord, MockDb, SyllabusChapterRecord, SyllabusRecord, SyllabusUnitRecord, TopicProgressRecord } from './db';
import { chapterNumbers, classSlots, divisionsOfSlot, orderedChapters, rowsOf, teacherOf } from './syllabusCore';

/**
 * Data lookups of Flow 14c-2 (no access rules, no messages): the ticks of a division-subject, the state of each chapter, the figures of R20
 * and R21. Imported by the 14c-1 plan and planner code (they carry `progress`, `status` and `completedOn` now) and by the progress service.
 */

/* ---------- ticks ---------- */

export const ticksOf = (db: MockDb, divisionId: string, subjectId: string): TopicProgressRecord[] =>
  db.topicProgress.filter((t) => t.divisionId === divisionId && t.subjectId === subjectId);

/** Divisions that have a live tick in the chapter (decides the "kept in the history" warning of a drop, R9). */
export function divisionsWithLiveTick(db: MockDb, chapterId: string): number {
  const out = new Set<string>();
  for (const t of db.topicProgress) if (t.chapterId === chapterId && !t.undone) out.add(t.divisionId);
  return out.size;
}

export const activeTopicIds = (c: SyllabusChapterRecord): string[] => c.topics.filter((t) => t.status === 'active').map((t) => t.id);

/* ---------- the chapters of one division ---------- */

export interface DivChapter {
  chapter: SyllabusChapterRecord;
  unit: SyllabusUnitRecord;
  /** Running number in the class syllabus. */
  number: number;
  row: ChapterPlanRecord | undefined;
  excluded: boolean;
  plannedStart: string | null;
  plannedEnd: string | null;
  ticks: TopicProgressRecord[];
  state: ChapterTickState;
}

/** Active chapters of the syllabus in the division's order (R15), excluded ones included and flagged, with the state of their ticks. */
export function divisionChapters(db: MockDb, syl: SyllabusRecord, divisionId: string, subjectId: string, asOf: string): DivChapter[] {
  const all = syl.units.flatMap((unit) => unit.chapters.filter((c) => c.status === 'active').map((chapter) => ({ chapter, unit })));
  const unitOf = new Map(all.map((e) => [e.chapter.id, e.unit]));
  const rows = rowsOf(db, syl.id, divisionId, subjectId);
  const rowOf = new Map(rows.map((r) => [r.chapterId, r]));
  const numbers = chapterNumbers(syl);
  const ticks = ticksOf(db, divisionId, subjectId).filter((t) => t.syllabusId === syl.id);
  return orderedChapters(
    all.map((e) => e.chapter),
    rows,
  ).map((chapter) => {
    const row = rowOf.get(chapter.id);
    const own = ticks.filter((t) => t.chapterId === chapter.id);
    const excluded = row?.excluded ?? false;
    return {
      chapter,
      unit: unitOf.get(chapter.id) as SyllabusUnitRecord,
      number: numbers.get(chapter.id) ?? 0,
      row,
      excluded,
      plannedStart: row?.start ?? null,
      plannedEnd: row?.end ?? null,
      ticks: own,
      state: chapterState(activeTopicIds(chapter), own, asOf),
    };
  });
}

export const figureChapters = (list: readonly DivChapter[]) =>
  list.filter((c) => !c.excluded).map((c) => ({ id: c.chapter.id, plannedStart: c.plannedStart, plannedEnd: c.plannedEnd, done: c.state.done }));

export interface DivisionFigures {
  figures: Figures;
  now: DivChapter | null;
  lastTickOn: string | null;
}

export function figuresOfChapters(list: readonly DivChapter[], asOf: string): DivisionFigures {
  const figures = figuresOf(figureChapters(list), asOf);
  const now = list.find((c) => !c.excluded && !c.state.done) ?? null;
  let last: string | null = null;
  for (const c of list) for (const t of c.ticks) if (!t.undone && t.completedOn <= asOf && (last === null || t.completedOn > last)) last = t.completedOn;
  return { figures, now, lastTickOn: last };
}

export const nowDto = (c: DivChapter | null): NowTeachingDto | null =>
  c ? { chapterId: c.chapter.id, number: c.number, name: c.chapter.name, unitName: c.unit.name, plannedStart: c.plannedStart, plannedEnd: c.plannedEnd } : null;

/* ---------- placeholders of 14c-1 that carry figures now ---------- */

/** Chapters done and active of one division-subject of a Published syllabus (the `progress` of `MyPlanRowDto`). */
export function progressOfDivision(db: MockDb, syl: SyllabusRecord, divisionId: string, subjectId: string, asOf: string): SyllabusProgressDto {
  const f = figuresOf(figureChapters(divisionChapters(db, syl, divisionId, subjectId, asOf)), asOf);
  return { chaptersDone: f.chaptersDone, chaptersActive: f.chaptersActive, percent: f.percent };
}

/** The same summed over the divisions of the subject that have a teacher (the `progress` of `PlannerSubjectDto`). */
export function progressOfSlot(db: MockDb, syl: SyllabusRecord, cls: ClassRecord, today: string): SyllabusProgressDto {
  let done = 0;
  let active = 0;
  for (const d of divisionsOfSlot(db, cls, syl.stream)) {
    if (!teacherOf(db, d.id, syl.subjectId, today)) continue;
    const f = figuresOf(figureChapters(divisionChapters(db, syl, d.id, syl.subjectId, today)), today);
    done += f.chaptersDone;
    active += f.chaptersActive;
  }
  return { chaptersDone: done, chaptersActive: active, percent: percentOf(done, active) };
}

/* ---------- the division-subjects of a school ---------- */

export interface DivSubject {
  syl: SyllabusRecord;
  cls: ClassRecord;
  division: DivisionRecord;
  subjectId: string;
  stream: string;
}

/** Every division-subject of a year that has a Published syllabus: one per division of the class (and stream) that takes the subject. */
export function publishedDivisionSubjects(db: MockDb, schoolId: string, yearId: string): DivSubject[] {
  const out: DivSubject[] = [];
  for (const syl of db.syllabi) {
    if (syl.schoolId !== schoolId || syl.yearId !== yearId || syl.status !== 'published') continue;
    const cls = db.classes.find((c) => c.id === syl.classId);
    if (!cls || !classSlots(db, cls).some((s) => s.subjectId === syl.subjectId && s.stream === syl.stream)) continue;
    for (const division of divisionsOfSlot(db, cls, syl.stream)) out.push({ syl, cls, division, subjectId: syl.subjectId, stream: syl.stream });
  }
  return out;
}
