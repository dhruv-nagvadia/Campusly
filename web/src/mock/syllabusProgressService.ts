import type { SyllabusChangeDto } from '@/api/dto/syllabus';
import type {
  CorrectTickInputDto,
  ExportInputDto,
  ExportResultDto,
  MineCardDto,
  MineDto,
  ProgressChapterDto,
  ProgressDetailDto,
  ProgressFiguresDto,
  ProgressTopicDto,
  SubstituteDayDto,
  TeacherRefDto,
  TickEventDto,
  TickInputDto,
  TickResultDto,
  UndoTickInputDto,
} from '@/api/dto/syllabusProgress';
import { isIsoDate } from '@/domain/academic';
import { classIndex, scopeCovers } from '@/domain/school';
import { csvLine, NO_TEACHER, OUTSIDE_SCOPE, plural, TRUSTEE_READ } from '@/domain/syllabus';
import {
  CHAPTER_DROPPED_LINE,
  fileSafe,
  NOT_THE_TEACHER,
  PROGRESS_REASON_MAX,
  PROGRESS_REASON_MIN,
  PROGRESS_TEXTS,
  reasonProblem,
  REQUEST_ID_MAX,
  tickDateMessage,
  tickDateProblem,
  TICKS_START_LINE,
  undoNeedsReason,
} from '@/domain/syllabusProgress';
import { id } from '@/lib/ids';
import { teachersOf } from './attendanceService';
import type { AcademicYearRecord, ClassRecord, DivisionRecord, MockDb, SyllabusChapterRecord, SyllabusRecord, SyllabusTopicRecord, TopicProgressRecord } from './db';
import { badRequest, forbidden, notFound } from './http';
import { myGlance } from './lessonPlanService';
import { staffName } from './leaveService';
import { logEvent } from './services';
import { canBuildClass, isBuilderRole, isTrustee, NOT_A_BUILDER, type SylX } from './syllabusAccess';
import { allotmentsOfPerson, classLabelOf, classOfId, classSlots, divisionLabelOfRec, personAllotted, slotOfClass, streamLabelOf, syllabusOfSlot, teacherOf, workYear, yearEditable, yearOfId, YEAR_CLOSED_LINE } from './syllabusCore';
import { settingsOf } from './syllabusPlanService';
import { divisionChapters, figuresOfChapters, nowDto, ticksOf, type DivChapter, type DivisionFigures } from './syllabusProgressCore';
import { statusError, subjectNameOf, tellPeople } from './syllabusService';

/**
 * Flow 14c-2 server rules of progress (R15 to R23, R36 and section 19): the teacher's cards, the chapter list of a division-subject, ticks,
 * undo and office corrections. The board, reports, alerts and the daily check are in syllabusProgressBoard.ts; the seed in
 * syllabusProgressSeed.ts. Pure rules (figures, dates, texts) are in src/domain/syllabusProgress.ts.
 */

export const NO_SYLLABUS_LINE = 'The syllabus is not published yet.';
const asOfLine = (date: string): string => `This is the position on ${date}.`;

/* ---------- who is looking at a division-subject ---------- */

interface Actor {
  /** The allotted teacher of the division-subject today (any part, Q20). */
  teacher: boolean;
  /** A builder whose scope covers the class: may correct. */
  office: boolean;
  trustee: boolean;
  /** A leader whose scope does not cover the class: reads only. */
  outside: boolean;
  classTeacher: boolean;
}

export interface DivCtx {
  division: DivisionRecord;
  cls: ClassRecord;
  year: AcademicYearRecord;
  subjectId: string;
  subjectName: string;
  stream: string;
  label: string;
  syl: SyllabusRecord | undefined;
  actor: Actor;
}

export function isClassTeacher(db: MockDb, staffId: string | null, d: DivisionRecord, date: string): boolean {
  if (!staffId) return false;
  const t = teachersOf(db, d, date);
  return t.cls?.id === staffId || t.co.some((s) => s.id === staffId);
}

/** Resolves the division, the subject slot and the caller's standing. Throws the contract's read errors; the syllabus may be missing or a Draft. */
export function divisionContext(x: SylX, divisionId: string | undefined, subjectId: string | undefined): DivCtx {
  const division = x.db.divisions.find((d) => d.id === divisionId && d.schoolId === x.school.id);
  const cls = division ? classOfId(x.db, x.school.id, division.classId) : undefined;
  const year = division ? yearOfId(x.db, division.yearId) : undefined;
  if (!division || !cls || !year) throw notFound('This division was not found.');
  const stream = division.stream ?? '';
  if (!subjectId || !slotOfClass(x.db, cls, subjectId, stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this division.');
  const trustee = isTrustee(x.acc);
  const office = canBuildClass(x.acc, cls.key);
  const teacher = !trustee && personAllotted(x.db, x.school.id, x.person.id, division.id, subjectId, x.today);
  const classTeacher = !trustee && isClassTeacher(x.db, x.acc.staffId, division, x.today);
  const outside = isBuilderRole(x.acc) && !office;
  if (!trustee && !office && !teacher && !classTeacher && !outside) {
    if (x.acc.role === 'teacher') throw forbidden('NOT_ALLOTTED', 'This is not one of your divisions and subjects.');
    throw forbidden('NOT_ALLOWED', 'Your role cannot open syllabus progress.');
  }
  return {
    division,
    cls,
    year,
    subjectId,
    subjectName: subjectNameOf(x.db, subjectId),
    stream,
    label: divisionLabelOfRec(x.db, division),
    syl: syllabusOfSlot(x.db, year.id, cls.id, stream, subjectId),
    actor: { teacher, office, trustee, outside, classTeacher },
  };
}

/** Ticks and office corrections are allowed in a Current year or a Reopened one (R32); an Upcoming year gives its own code. */
export function yearGate(year: AcademicYearRecord): void {
  if (year.status === 'upcoming') throw statusError(409, 'YEAR_NOT_CURRENT', TICKS_START_LINE);
  if (!yearEditable(year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
}

const yearAllowsTicks = (year: AcademicYearRecord): boolean => year.status !== 'upcoming' && yearEditable(year);

function publishedOrFail(dc: DivCtx): SyllabusRecord {
  if (!dc.syl) throw statusError(404, 'NO_SYLLABUS', `There is no syllabus for ${dc.label} ${dc.subjectName} yet.`);
  if (dc.syl.status !== 'published') throw statusError(409, 'NOT_PUBLISHED', `The syllabus for ${dc.label} ${dc.subjectName} is not published yet.`);
  return dc.syl;
}

/* ---------- events and chapter views ---------- */

type Lookup = Map<string, { chapter: SyllabusChapterRecord; topics: Map<string, SyllabusTopicRecord> }>;

const lookupOf = (syl: SyllabusRecord): Lookup => new Map(syl.units.flatMap((u) => u.chapters.map((c) => [c.id, { chapter: c, topics: new Map(c.topics.map((t) => [t.id, t])) }] as const)));

/** One line per press of Done (or per topic tick) and one per undo: rows made by the same press are merged. */
export function eventsOf(records: readonly TopicProgressRecord[], lookup: Lookup): TickEventDto[] {
  const out: TickEventDto[] = [];
  const seenTick = new Set<string>();
  const seenUndo = new Set<string>();
  for (const r of records) {
    const entry = lookup.get(r.chapterId);
    const chapterName = entry?.chapter.name ?? 'Chapter';
    const topic = (viaChapter: boolean | undefined) => ({
      topicId: viaChapter || r.topicId === null ? null : r.topicId,
      topicName: viaChapter || r.topicId === null ? null : (entry?.topics.get(r.topicId)?.name ?? null),
    });
    if (!seenTick.has(r.group)) {
      seenTick.add(r.group);
      out.push({
        id: r.id,
        kind: r.byKind === 'office' ? 'office_add' : 'tick',
        chapterId: r.chapterId,
        chapterName,
        ...topic(r.viaChapter),
        completedOn: r.completedOn,
        by: r.by,
        byKind: r.byKind,
        at: r.at,
        reason: r.byKind === 'office' ? (r.reason ?? null) : null,
        bySubstitute: r.bySubstitute,
        substituteName: r.substituteName ?? null,
      });
    }
    if (r.undone && r.undoneAt !== undefined) {
      const key = `${r.undoneAt}|${r.undoneByPersonId ?? ''}|${r.chapterId}`;
      if (seenUndo.has(key)) continue;
      seenUndo.add(key);
      out.push({
        id: `${r.id}:u`,
        kind: r.undoneByKind === 'office' ? 'office_undo' : 'undo',
        chapterId: r.chapterId,
        chapterName,
        ...topic(r.undoneViaChapter),
        completedOn: r.completedOn,
        by: r.undoneBy ?? '',
        byKind: r.undoneByKind ?? 'teacher',
        at: r.undoneAt,
        reason: r.undoReason ?? null,
        bySubstitute: r.bySubstitute,
        substituteName: r.substituteName ?? null,
      });
    }
  }
  return out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
}

interface ChapterEnv {
  today: string;
  asOf: string;
  canTick: boolean;
  canCorrect: boolean;
  lookup: Lookup;
}

const liveOf = (c: DivChapter, asOf: string): TopicProgressRecord[] => c.ticks.filter((t) => !t.undone && t.completedOn <= asOf);

export function chapterDto(c: DivChapter, env: ChapterEnv): ProgressChapterDto {
  const live = liveOf(c, env.asOf);
  const whole = live.filter((t) => t.topicId === null);
  const topics: ProgressTopicDto[] = c.chapter.topics
    .filter((t) => t.status === 'active')
    .map((t) => {
      const own = [...live.filter((r) => r.topicId === t.id), ...whole].sort((a, b) => b.at - a.at)[0];
      return {
        topicId: t.id,
        name: t.name,
        status: t.status,
        ticked: !!own,
        completedOn: own?.completedOn ?? null,
        markedBy: own?.by ?? null,
        markedByKind: own?.byKind ?? null,
        bySubstitute: own?.bySubstitute ?? false,
        substituteName: own?.substituteName ?? null,
        undoNeedsReason: own ? undoNeedsReason([own.at], env.today) : false,
      };
    });
  const lastTicked = live.reduce<TopicProgressRecord | undefined>((m, t) => (!m || t.at > m.at ? t : m), undefined);
  const done = c.state.done;
  const overdue = !c.excluded && c.plannedEnd !== null && c.plannedEnd <= env.asOf && !done;
  const dated = !c.excluded && c.plannedStart !== null && c.plannedEnd !== null;
  return {
    chapterId: c.chapter.id,
    number: c.number,
    unitName: c.unit.name,
    name: c.chapter.name,
    periods: c.chapter.periods,
    status: done ? 'done' : c.state.started ? 'in_progress' : dated ? 'planned' : 'no_date',
    plannedStart: c.plannedStart,
    plannedEnd: c.plannedEnd,
    excluded: c.excluded,
    overdue,
    isNow: false,
    topics,
    completedOn: done ? c.state.completedOn : null,
    completedBy: done ? (lastTicked?.by ?? null) : null,
    completedByKind: done ? (lastTicked?.byKind ?? null) : null,
    bySubstitute: live.some((t) => t.bySubstitute),
    outcomes: c.chapter.outcomes.map((o) => ({ id: o.id, code: o.code, text: o.text, topicIds: [...o.topicIds] })),
    undoNeedsReason: undoNeedsReason(live.map((t) => t.at), env.today),
    activity: eventsOf(c.ticks, env.lookup).slice(0, 50),
    can: { tick: env.canTick && !c.excluded && !done, undo: env.canTick && live.length > 0, correct: env.canCorrect && !c.excluded },
  };
}

export function figuresDto(f: DivisionFigures, asOf: string): ProgressFiguresDto {
  const g = f.figures;
  return {
    chaptersDone: g.chaptersDone,
    chaptersActive: g.chaptersActive,
    percent: g.percent,
    plannedByToday: g.plannedByToday,
    plannedPercent: g.plannedPercent,
    datedChapters: g.datedChapters,
    lag: g.lag,
    status: g.status,
    statusLabel: g.statusLabel,
    stage: g.stage,
    nowTeaching: nowDto(f.now),
    lastTickOn: f.lastTickOn,
    asOf,
  };
}

/* ---------- the substitute of a date ---------- */

function substituteOn(db: MockDb, divisionId: string, subjectId: string, date: string): string | null {
  const row = db.substitutions.find((s) => s.date === date && s.divisionId === divisionId && s.subjectId === subjectId && s.status !== 'Removed' && s.cover === 'Teacher' && s.substituteId);
  const staff = row ? db.staff.find((st) => st.id === row.substituteId) : undefined;
  return staff ? staffName(db, staff) : null;
}

const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function substituteDays(db: MockDb, dc: DivCtx, today: string, back: number): SubstituteDayDto[] {
  const out: SubstituteDayDto[] = [];
  for (let i = 0; i <= back; i++) {
    const date = addDays(today, -i);
    const name = substituteOn(db, dc.division.id, dc.subjectId, date);
    if (name) out.push({ date, substituteName: name });
  }
  return out;
}

/* ---------- the detail of one division-subject (c9, c7 card) ---------- */

export interface AsOf {
  asOf: string;
}

/** Checks the `asOf` of a read: a date, not in the future, not before the year start. Default today. */
export function asOfOf(raw: string | undefined, today: string, yearStart: string): string {
  if (raw === undefined || raw === '') return today;
  if (!isIsoDate(raw)) throw badRequest('VALIDATION_ERROR', 'Choose a date.', { asOf: 'Choose a date' });
  if (raw > today) throw badRequest('FUTURE_DATE', tickDateMessage('FUTURE_DATE', 0), { asOf: tickDateMessage('FUTURE_DATE', 0) });
  if (raw < yearStart) throw badRequest('BEFORE_YEAR_START', tickDateMessage('BEFORE_YEAR_START', 0), { asOf: tickDateMessage('BEFORE_YEAR_START', 0) });
  return raw;
}

export function detailOf(x: SylX, dc: DivCtx, asOf: string): ProgressDetailDto {
  const { db } = x;
  const syl = dc.syl?.status === 'published' ? dc.syl : undefined;
  const settings = settingsOf(db, x.school.id, dc.year).settings;
  const teacher = teacherOf(db, dc.division.id, dc.subjectId, x.today);
  const teacherRef: TeacherRefDto | null = teacher ? { id: teacher.id, name: teacher.name } : null;
  const list = syl ? divisionChapters(db, syl, dc.division.id, dc.subjectId, asOf) : [];
  const fig = syl && teacherRef ? figuresDto(figuresOfChapters(list, asOf), asOf) : null;
  const open = yearAllowsTicks(dc.year) && !x.lock;
  const canTick = !!syl && dc.actor.teacher && open && asOf === x.today;
  const canCorrect = !!syl && dc.actor.office && open && asOf === x.today;
  const lookup = syl ? lookupOf(syl) : new Map();
  const env: ChapterEnv = { today: x.today, asOf, canTick, canCorrect, lookup };
  const nowId = list.find((c) => !c.excluded && !c.state.done)?.chapter.id;
  const chapters = list.map((c) => ({ ...chapterDto(c, env), isNow: c.chapter.id === nowId }));
  const all = syl ? ticksOf(db, dc.division.id, dc.subjectId).filter((t) => t.syllabusId === syl.id) : [];
  let reason: string | null = null;
  if (!canTick && !canCorrect) {
    if (x.lock) reason = x.lock;
    else if (!syl) reason = NO_SYLLABUS_LINE;
    else if (dc.year.status === 'upcoming') reason = TICKS_START_LINE;
    else if (!yearEditable(dc.year)) reason = YEAR_CLOSED_LINE;
    else if (dc.actor.trustee) reason = TRUSTEE_READ;
    else if (dc.actor.outside) reason = OUTSIDE_SCOPE;
    else if (asOf !== x.today) reason = asOfLine(asOf);
    else if (!teacher) reason = NO_TEACHER;
    else reason = NOT_THE_TEACHER(dc.label, dc.subjectName);
  }
  const changes: SyllabusChangeDto[] = syl
    ? db.syllabusChanges
        .filter((c) => c.syllabusId === syl.id)
        .map((c, i) => ({ c, i }))
        .sort((a, b) => b.c.at - a.c.at || b.i - a.i)
        .map(({ c }) => ({ id: c.id, version: c.version, kind: c.kind, detail: c.detail, reason: c.reason, by: c.by, at: c.at, divisionsWithProgress: c.divisionsWithProgress }))
    : [];
  return {
    divisionId: dc.division.id,
    divisionLabel: dc.label,
    classId: dc.cls.id,
    classLabel: classLabelOf(dc.cls),
    subjectId: dc.subjectId,
    subjectName: dc.subjectName,
    stream: dc.stream,
    streamLabel: streamLabelOf(dc.cls, dc.stream),
    yearId: dc.year.id,
    yearLabel: dc.year.name,
    yearStatus: dc.year.status,
    yearStart: dc.year.start,
    today: x.today,
    syllabusId: syl?.id ?? null,
    syllabusVersion: syl?.version ?? null,
    syllabusState: syl ? 'published' : 'not_published',
    teacher: teacherRef,
    figures: fig,
    chapters,
    activity: eventsOf(all, lookup).slice(0, 100),
    changes,
    substituteDays: substituteDays(db, dc, x.today, settings.backDateDays),
    limits: { backDateDays: settings.backDateDays, reasonMin: PROGRESS_REASON_MIN, reasonMax: PROGRESS_REASON_MAX },
    can: { tick: canTick, correct: canCorrect, export: !!dc.syl },
    readOnlyReason: reason,
  };
}

export function detailView(x: SylX, divisionId: string | undefined, subjectId: string | undefined, rawAsOf: string | undefined): ProgressDetailDto {
  const dc = divisionContext(x, divisionId, subjectId);
  if (!dc.syl) throw statusError(404, 'NO_SYLLABUS', `There is no syllabus for ${dc.label} ${dc.subjectName} yet.`);
  return detailOf(x, dc, asOfOf(rawAsOf, x.today, dc.year.start));
}

/* ---------- ticks (R17 to R19, R36) ---------- */

function requireTeacher(x: SylX, dc: DivCtx): void {
  if (dc.actor.trustee) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (dc.actor.teacher) return;
  if (dc.actor.office || dc.actor.outside || dc.actor.classTeacher || x.acc.role === 'teacher') throw forbidden('NOT_ALLOTTED', `${NOT_THE_TEACHER(dc.label, dc.subjectName)}${dc.actor.office ? ' The office corrects a tick with a reason.' : ''}`);
  throw forbidden('NOT_ALLOWED', 'Your role cannot tick progress.');
}

function requestIdOf(v: unknown): string {
  if (typeof v !== 'string' || v.trim() === '' || v.length > REQUEST_ID_MAX) throw badRequest('VALIDATION_ERROR', 'The request needs an id.', { clientRequestId: 'Send a request id' });
  return v.trim();
}

function findChapter(syl: SyllabusRecord, chapterId: unknown): SyllabusChapterRecord {
  for (const u of syl.units) {
    const c = u.chapters.find((v) => v.id === chapterId);
    if (c) return c;
  }
  throw statusError(404, 'CHAPTER_NOT_FOUND', 'This chapter is not in the syllabus.');
}

interface Target {
  syl: SyllabusRecord;
  chapter: SyllabusChapterRecord;
  topic: SyllabusTopicRecord | null;
  item: DivChapter;
}

/** The chapter (and topic) of a tick request, with the checks every action shares. */
function targetOf(x: SylX, dc: DivCtx, chapterId: unknown, topicId: unknown, forUndo: boolean): Target {
  const syl = publishedOrFail(dc);
  const chapter = findChapter(syl, chapterId);
  if (chapter.status !== 'active') throw statusError(409, 'CHAPTER_DROPPED', CHAPTER_DROPPED_LINE);
  const item = divisionChapters(x.db, syl, dc.division.id, dc.subjectId, '9999-12-31').find((c) => c.chapter.id === chapter.id);
  if (!item) throw statusError(404, 'CHAPTER_NOT_FOUND', 'This chapter is not in the syllabus.');
  if (item.excluded && !forUndo) throw statusError(409, 'CHAPTER_EXCLUDED', 'This chapter is marked "Not for this division".');
  let topic: SyllabusTopicRecord | null = null;
  if (topicId !== undefined && topicId !== null && topicId !== '') {
    topic = chapter.topics.find((t) => t.id === topicId && t.status === 'active') ?? null;
    if (!topic) throw statusError(404, 'TOPIC_NOT_FOUND', 'This topic is not in the chapter.');
  }
  return { syl, chapter, topic, item };
}

const liveRows = (item: DivChapter): TopicProgressRecord[] => item.ticks.filter((t) => !t.undone);

/** Topics of the chapter that still need a tick (a live whole-chapter tick covers every topic). */
function unticked(item: DivChapter): SyllabusTopicRecord[] {
  const live = liveRows(item);
  if (live.some((t) => t.topicId === null)) return [];
  return item.chapter.topics.filter((t) => t.status === 'active' && !live.some((r) => r.topicId === t.id));
}

function dateOrFail(x: SylX, dc: DivCtx, raw: unknown, backDays: number | null): string {
  const date = raw === undefined || raw === null || raw === '' ? x.today : raw;
  if (typeof date !== 'string' || !isIsoDate(date)) throw badRequest('VALIDATION_ERROR', 'Choose a date.', { completedOn: 'Choose a date' });
  const problem = tickDateProblem(date, x.today, dc.year.start, backDays);
  if (problem) {
    const text = tickDateMessage(problem, backDays ?? 0);
    throw badRequest(problem, text, { completedOn: text });
  }
  return date;
}

function insertTicks(x: SylX, dc: DivCtx, t: Target, topicId: string | null | 'all', by: Pick<TopicProgressRecord, 'byKind' | 'bySubstitute'> & { reason?: string; clientRequestId: string; clientTickedAt?: number; completedOn: string }): TopicProgressRecord[] {
  const group = id('tg');
  const topics = topicId === 'all' ? unticked(t.item) : t.topic ? [t.topic] : [];
  const viaChapter = topicId === 'all';
  const subName = by.bySubstitute ? substituteOn(x.db, dc.division.id, dc.subjectId, by.completedOn) : null;
  const make = (tp: SyllabusTopicRecord | null): TopicProgressRecord => ({
    id: id('tk'),
    schoolId: x.school.id,
    syllabusId: t.syl.id,
    divisionId: dc.division.id,
    subjectId: dc.subjectId,
    chapterId: t.chapter.id,
    topicId: tp ? tp.id : null,
    completedOn: by.completedOn,
    at: x.now,
    byPersonId: x.person.id,
    by: x.person.name,
    byKind: by.byKind,
    ...(by.reason ? { reason: by.reason } : {}),
    bySubstitute: by.bySubstitute,
    ...(subName ? { substituteName: subName } : {}),
    group,
    ...(viaChapter ? { viaChapter: true } : {}),
    clientRequestId: by.clientRequestId,
    ...(by.clientTickedAt !== undefined ? { clientTickedAt: by.clientTickedAt } : {}),
    undone: false,
  });
  const rows = topics.length > 0 ? topics.map(make) : [make(null)];
  x.db.topicProgress.push(...rows);
  return rows;
}

const chapterWord = (n: number): string => `Chapter ${n}`;

function result(x: SylX, dc: DivCtx, message: string, chapterCompleted: boolean, duplicate: boolean): TickResultDto {
  return { message, chapterCompleted, duplicate, detail: detailOf(x, dc, x.today) };
}

export function tick(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: TickInputDto): TickResultDto {
  const dc = divisionContext(x, divisionId, subjectId);
  requireTeacher(x, dc);
  const requestId = requestIdOf(input?.clientRequestId);
  const same = x.db.topicProgress.filter((r) => r.divisionId === dc.division.id && r.subjectId === dc.subjectId && r.clientRequestId === requestId && r.byPersonId === x.person.id && r.byKind === 'teacher');
  if (same.length > 0) {
    const first = same[0] as TopicProgressRecord;
    const syl = dc.syl;
    const item = syl ? divisionChapters(x.db, syl, dc.division.id, dc.subjectId, x.today).find((c) => c.chapter.id === first.chapterId) : undefined;
    return result(x, dc, first.viaChapter && item ? `${chapterWord(item.number)} marked done.` : 'Topic ticked.', !!item?.state.done, true);
  }
  yearGate(dc.year);
  const t = targetOf(x, dc, input.chapterId, input.topicId, false);
  const before = t.item.state.done;
  if (t.topic ? liveRows(t.item).some((r) => r.topicId === t.topic?.id || r.topicId === null) : unticked(t.item).length === 0 && (before || liveRows(t.item).length > 0 || t.chapter.topics.some((tp) => tp.status === 'active'))) {
    throw statusError(409, 'ALREADY_DONE', t.topic ? 'This topic is already ticked.' : 'This chapter is already done.');
  }
  if (!t.topic && t.item.chapter.topics.every((tp) => tp.status !== 'active') && liveRows(t.item).length > 0) throw statusError(409, 'ALREADY_DONE', 'This chapter is already done.');
  const settings = settingsOf(x.db, x.school.id, dc.year).settings;
  const completedOn = dateOrFail(x, dc, input.completedOn, settings.backDateDays);
  insertTicks(x, dc, t, t.topic ? t.topic.id : 'all', {
    byKind: 'teacher',
    bySubstitute: input.bySubstitute === true,
    clientRequestId: requestId,
    completedOn,
    ...(typeof input.clientTickedAt === 'number' ? { clientTickedAt: input.clientTickedAt } : {}),
  });
  const after = divisionChapters(x.db, t.syl, dc.division.id, dc.subjectId, x.today).find((c) => c.chapter.id === t.chapter.id);
  const completed = !before && !!after?.state.done;
  logEvent('syllabus_tick', `${dc.label} ${dc.subjectName} ${t.chapter.name}${t.topic ? ` / ${t.topic.name}` : ''} by ${x.person.name}`, x.person.id);
  return result(x, dc, completed || !t.topic ? `${chapterWord(t.item.number)} marked done.` : 'Topic ticked.', completed, false);
}

/** Coordinators and Section Heads whose scope covers the class today (not the Vice Principal: section 7 names the Coordinators). */
export function coordinatorsCovering(db: MockDb, schoolId: string, cls: Pick<ClassRecord, 'key'>, today: string): string[] {
  const out: string[] = [];
  for (const l of db.leaders) {
    if (l.schoolId !== schoolId || l.since > today || (l.until && l.until <= today)) continue;
    if ((l.role === 'coordinator' || l.role === 'section_head') && scopeCovers(l.scope, cls.key) && !out.includes(l.personId)) out.push(l.personId);
  }
  return out;
}

function reasonOrThrow(raw: unknown, required: boolean): string | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text === '') {
    if (required) throw badRequest('REASON_REQUIRED', `Write ${PROGRESS_REASON_MIN} to ${PROGRESS_REASON_MAX} characters`, { reason: `Write ${PROGRESS_REASON_MIN} to ${PROGRESS_REASON_MAX} characters` });
    return null;
  }
  if (reasonProblem(text)) {
    const line = `Write ${PROGRESS_REASON_MIN} to ${PROGRESS_REASON_MAX} characters`;
    if (required) throw badRequest('VALIDATION_ERROR', line, { reason: line });
    return null;
  }
  return text;
}

function undoRows(x: SylX, dc: DivCtx, t: Target, rows: TopicProgressRecord[], reason: string | null, kind: 'teacher' | 'office', wholeChapter: boolean): void {
  for (const r of rows) {
    r.undone = true;
    r.undoneBy = x.person.name;
    r.undoneByPersonId = x.person.id;
    r.undoneByKind = kind;
    r.undoneAt = x.now;
    if (reason) r.undoReason = reason;
    if (wholeChapter) r.undoneViaChapter = true;
  }
  void dc;
  void t;
}

export function undoTick(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: UndoTickInputDto): TickResultDto {
  const dc = divisionContext(x, divisionId, subjectId);
  requireTeacher(x, dc);
  yearGate(dc.year);
  const t = targetOf(x, dc, input.chapterId, input.topicId, true);
  const rows = t.topic ? liveRows(t.item).filter((r) => r.topicId === t.topic?.id) : liveRows(t.item);
  if (rows.length === 0) throw statusError(409, 'NOT_DONE', t.topic ? 'This topic is not ticked.' : 'Nothing is ticked in this chapter.');
  const needs = undoNeedsReason(rows.map((r) => r.at), x.today);
  const reason = reasonOrThrow(input.reason, needs);
  undoRows(x, dc, t, rows, reason, 'teacher', !t.topic);
  if (needs && reason) {
    tellPeople(x.db, coordinatorsCovering(x.db, x.school.id, dc.cls, x.today), PROGRESS_TEXTS.undone(x.person.name, t.chapter.name, dc.label, dc.subjectName, reason));
  }
  logEvent('syllabus_tick_undone', `${dc.label} ${dc.subjectName} ${t.chapter.name} by ${x.person.name}${reason ? `: ${reason}` : ''}`, x.person.id);
  return result(x, dc, 'Tick undone.', false, false);
}

export function correctTick(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: CorrectTickInputDto): TickResultDto {
  const dc = divisionContext(x, divisionId, subjectId);
  if (dc.actor.trustee) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (dc.actor.outside) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  if (!dc.actor.office) throw forbidden('NOT_ALLOWED', 'Only the Coordinator, Vice Principal and Principal correct a tick.');
  if (input?.action !== 'add' && input?.action !== 'undo') throw badRequest('VALIDATION_ERROR', 'Choose add or undo.', { action: 'Choose add or undo' });
  const reason = reasonOrThrow(input.reason, true) as string;
  const requestId = requestIdOf(input.clientRequestId);
  yearGate(dc.year);
  const t = targetOf(x, dc, input.chapterId, input.topicId, input.action === 'undo');
  if (input.action === 'add') {
    const before = t.item.state.done;
    const nothingLeft = t.topic ? liveRows(t.item).some((r) => r.topicId === t.topic?.id || r.topicId === null) : unticked(t.item).length === 0 && (liveRows(t.item).length > 0 || t.chapter.topics.some((tp) => tp.status === 'active'));
    if (nothingLeft) throw statusError(409, 'ALREADY_DONE', t.topic ? 'This topic is already ticked.' : 'This chapter is already done.');
    const completedOn = dateOrFail(x, dc, input.completedOn, null);
    insertTicks(x, dc, t, t.topic ? t.topic.id : 'all', { byKind: 'office', bySubstitute: input.bySubstitute === true, reason, clientRequestId: requestId, completedOn });
    const after = divisionChapters(x.db, t.syl, dc.division.id, dc.subjectId, x.today).find((c) => c.chapter.id === t.chapter.id);
    logEvent('syllabus_tick_corrected', `add ${dc.label} ${dc.subjectName} ${t.chapter.name} by ${x.person.name}: ${reason}`, x.person.id);
    return result(x, dc, 'Tick saved by the office.', !before && !!after?.state.done, false);
  }
  const rows = t.topic ? liveRows(t.item).filter((r) => r.topicId === t.topic?.id) : liveRows(t.item);
  if (rows.length === 0) throw statusError(409, 'NOT_DONE', t.topic ? 'This topic is not ticked.' : 'Nothing is ticked in this chapter.');
  undoRows(x, dc, t, rows, reason, 'office', !t.topic);
  logEvent('syllabus_tick_corrected', `undo ${dc.label} ${dc.subjectName} ${t.chapter.name} by ${x.person.name}: ${reason}`, x.person.id);
  return result(x, dc, 'Tick undone.', false, false);
}

/* ---------- c7: my syllabus ---------- */

function cardOf(x: SylX, year: AcademicYearRecord, division: DivisionRecord, cls: ClassRecord, subjectId: string, mine: boolean): MineCardDto {
  const { db } = x;
  const stream = division.stream ?? '';
  const syl = syllabusOfSlot(db, year.id, cls.id, stream, subjectId);
  const published = syl?.status === 'published';
  const teacher = teacherOf(db, division.id, subjectId, x.today);
  const label = divisionLabelOfRec(db, division);
  const name = subjectNameOf(db, subjectId);
  const list = published && syl ? divisionChapters(db, syl, division.id, subjectId, x.today) : [];
  const open = yearAllowsTicks(year) && !x.lock;
  const canTick = mine && published && open;
  const f = published && teacher ? figuresOfChapters(list, x.today) : null;
  const nowItem = f?.now ?? null;
  const lookup = syl ? lookupOf(syl) : new Map();
  const current = nowItem ? { ...chapterDto(nowItem, { today: x.today, asOf: x.today, canTick, canCorrect: false, lookup }), isNow: true } : null;
  let reason: string | null = null;
  if (!mine) reason = NOT_THE_TEACHER(label, name);
  else if (x.lock) reason = x.lock;
  else if (year.status === 'upcoming') reason = TICKS_START_LINE;
  else if (!yearEditable(year)) reason = YEAR_CLOSED_LINE;
  return {
    divisionId: division.id,
    divisionLabel: label,
    classId: cls.id,
    classLabel: classLabelOf(cls),
    subjectId,
    subjectName: name,
    stream,
    streamLabel: streamLabelOf(cls, stream),
    teacher: teacher ? { id: teacher.id, name: teacher.name } : null,
    syllabusId: syl?.id ?? null,
    syllabusState: published ? 'published' : 'not_published',
    figures: f ? figuresDto(f, x.today) : null,
    current,
    can: { tick: canTick },
    readOnlyReason: reason,
  };
}

export function mineView(x: SylX): MineDto {
  if (isTrustee(x.acc)) throw forbidden('NOT_ALLOWED', 'Trustees read progress on the Syllabus overview.');
  const year = workYear(x.db, x.school.id);
  if (!year) throw statusError(404, 'NO_YEAR', 'There is no academic year yet. Set one up first.');
  const allot = allotmentsOfPerson(x.db, x.school.id, x.person.id, year.id, x.today);
  const classDivisions = x.db.divisions
    .filter((d) => d.schoolId === x.school.id && d.yearId === year.id && isClassTeacher(x.db, x.acc.staffId, d, x.today))
    .sort((a, b) => classIndex(x.db.classes.find((c) => c.id === a.classId)?.key ?? '1') - classIndex(x.db.classes.find((c) => c.id === b.classId)?.key ?? '1') || a.name.localeCompare(b.name));
  if (x.acc.role !== 'teacher' && allot.length === 0 && classDivisions.length === 0) throw forbidden('NOT_ALLOWED', 'Only teachers have a My syllabus page.');
  const items: MineCardDto[] = [];
  for (const { division, subjectId } of allot) {
    const cls = x.db.classes.find((c) => c.id === division.classId);
    if (cls && slotOfClass(x.db, cls, subjectId, division.stream ?? '')) items.push(cardOf(x, year, division, cls, subjectId, true));
  }
  let myClass: MineDto['myClass'] = null;
  const own = classDivisions[0];
  const ownCls = own ? x.db.classes.find((c) => c.id === own.classId) : undefined;
  if (own && ownCls) {
    const slots = classSlots(x.db, ownCls)
      .filter((s) => s.stream === (own.stream ?? ''))
      .map((s) => ({ s, name: subjectNameOf(x.db, s.subjectId) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    myClass = {
      divisionId: own.id,
      divisionLabel: divisionLabelOfRec(x.db, own),
      classLabel: classLabelOf(ownCls),
      items: slots.map(({ s }) => cardOf(x, year, own, ownCls, s.subjectId, allot.some((a) => a.division.id === own.id && a.subjectId === s.subjectId))),
    };
  }
  const settings = settingsOf(x.db, x.school.id, year).settings;
  return {
    yearId: year.id,
    yearLabel: year.name,
    yearStatus: year.status,
    today: x.today,
    items,
    myClass,
    backDateDays: settings.backDateDays,
    reason: items.length === 0 ? 'You have no subject allotted yet.' : null,
    readOnlyReason: year.status === 'upcoming' ? TICKS_START_LINE : !yearEditable(year) ? YEAR_CLOSED_LINE : null,
    lessonPlan: myGlance(x),
  };
}

/* ---------- exports of one division-subject and of a syllabus ---------- */

const exportInput = (input: ExportInputDto | undefined): 'csv' | 'print' => {
  if (input?.format !== 'csv' && input?.format !== 'print') throw badRequest('VALIDATION_ERROR', 'Choose csv or print.', { format: 'Choose csv or print' });
  return input.format;
};

export function exportDetail(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: ExportInputDto): ExportResultDto {
  const dc = divisionContext(x, divisionId, subjectId);
  if (!dc.syl) throw statusError(404, 'NO_SYLLABUS', `There is no syllabus for ${dc.label} ${dc.subjectName} yet.`);
  const format = exportInput(input);
  const d = detailOf(x, dc, x.today);
  logEvent(format === 'csv' ? 'syllabus_detail_exported' : 'syllabus_detail_printed', `${dc.label} ${dc.subjectName} by ${x.person.name}`, x.person.id);
  const fileName = `syllabus-detail-${fileSafe(dc.label)}-${fileSafe(dc.subjectName)}-${x.today}.csv`;
  if (format === 'print') return { fileName, csv: null, message: 'Print sheet logged.' };
  const lines = [csvLine(['No', 'Unit', 'Chapter', 'Periods', 'Planned start', 'Planned end', 'Status', 'Completed on', 'Ticked by', 'Taught by substitute', 'Marked by office', 'Learning outcomes'])];
  for (const c of d.chapters) {
    lines.push(
      csvLine([String(c.number), c.unitName, c.name, c.periods === null ? '' : String(c.periods), c.plannedStart ?? '', c.plannedEnd ?? '', c.excluded ? 'Not for this division' : c.status, c.completedOn ?? '', c.completedBy ?? '', c.bySubstitute ? 'Yes' : '', c.completedByKind === 'office' ? 'Yes' : '', c.outcomes.map((o) => `${o.code}: ${o.text}`).join('; ')]),
    );
  }
  return { fileName, csv: lines.join('\n'), message: `Sheet exported. ${plural(d.chapters.length, 'chapter', 'chapters')}.` };
}

export function exportSyllabus(x: SylX, syllabusId: string | undefined, input: ExportInputDto): ExportResultDto {
  const syl = x.db.syllabi.find((s) => s.id === syllabusId && s.schoolId === x.school.id);
  const cls = syl ? classOfId(x.db, x.school.id, syl.classId) : undefined;
  if (!syl || !cls) throw notFound('This syllabus was not found.');
  if (!isTrustee(x.acc)) {
    if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
    if (!canBuildClass(x.acc, cls.key)) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  }
  const format = exportInput(input);
  const subject = subjectNameOf(x.db, syl.subjectId);
  logEvent(format === 'csv' ? 'syllabus_sheet_exported' : 'syllabus_sheet_printed', `${classLabelOf(cls)} ${subject} by ${x.person.name}`, x.person.id);
  const fileName = `syllabus-sheet-${fileSafe(classLabelOf(cls))}-${fileSafe(subject)}.csv`;
  if (format === 'print') return { fileName, csv: null, message: 'Print sheet logged.' };
  const lines = [csvLine(['Unit', 'Chapter', 'Periods', 'Status', 'Topic', 'Outcome code', 'Outcome'])];
  for (const u of syl.units) {
    for (const c of u.chapters) {
      const topics = c.topics.filter((t) => t.status === 'active');
      const n = Math.max(topics.length, c.outcomes.length, 1);
      for (let i = 0; i < n; i++) {
        const o = c.outcomes[i];
        lines.push(csvLine([i === 0 ? u.name : '', i === 0 ? c.name : '', i === 0 && c.periods !== null ? String(c.periods) : '', i === 0 ? (c.status === 'active' ? 'Active' : 'Dropped') : '', topics[i]?.name ?? '', o?.code ?? '', o?.text ?? '']));
      }
    }
  }
  return { fileName, csv: lines.join('\n'), message: `Sheet exported. ${plural(syl.units.reduce((n, u) => n + u.chapters.length, 0), 'chapter', 'chapters')}.` };
}
