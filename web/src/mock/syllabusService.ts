import type {
  DropWarningDto,
  ImportCommitRequestDto,
  ImportCommitResultDto,
  ImportPreviewDto,
  ImportRequestDto,
  OutcomeInputDto,
  PublishResultDto,
  StartSyllabusInputDto,
  SyllabusChangesInputDto,
  SyllabusChangesResultDto,
  SyllabusCountsDto,
  SyllabusOpDto,
  SyllabusSavedDto,
  SyllabusStartedDto,
  SyllabusStructureInputDto,
  UnitInputDto,
} from '@/api/dto/syllabus';
import { templateOf } from '@/domain/boardSyllabus';
import {
  checkOutcomes,
  checkStructure,
  cleanName,
  FILE_TYPE_ERROR,
  hasImportExtension,
  importErrorCsv,
  isPeriods,
  nameKey,
  outcomeCodes,
  PERIODS_ERROR,
  plural,
  publishProblems,
  readImport,
  reasonError,
  REASON_ERROR,
  SYL_TEXTS,
  SYLLABUS_LIMITS,
  totalsOf,
  OUTSIDE_SCOPE,
  TRUSTEE_READ,
} from '@/domain/syllabus';
import { id } from '@/lib/ids';
import { tellStaff } from './attendanceNotify';
import type { AcademicYearRecord, ClassRecord, MockDb, SyllabusChapterRecord, SyllabusChangeRecord, SyllabusOutcomeRecord, SyllabusRecord, SyllabusTopicRecord, SyllabusUnitRecord } from './db';
import { badRequest, forbidden, HttpError, notFound } from './http';
import { logEvent } from './services';
import { canBuildClass, isBuilderRole, isTrustee, NOT_A_BUILDER, type SylX } from './syllabusAccess';
import { divisionsWithLiveTick } from './syllabusProgressCore';
import {
  allottedStaff,
  classLabelOf,
  classOfId,
  divisionLabelOfRec,
  divisionsOfSlot,
  slotOfClass,
  streamLabelOf,
  syllabusById,
  syllabusOfSlot,
  teacherPeopleOfSlot,
  yearEditable,
  yearOfId,
  YEAR_CLOSED_LINE,
} from './syllabusCore';
import { orderWarnedDivisions } from './syllabusPlanService';

/**
 * Flow 14c-1 server rules of the syllabus itself (R1 to R9): starting a Draft by hand, copy or board template, saving the tree of a Draft
 * with field-path validation, deleting a Draft, publishing, reasoned changes to a Published syllabus, the Excel/CSV import and the copy
 * sources. Planned dates are in syllabusPlanService.ts, the DTOs of reads in syllabusViews.ts.
 */

/* ---------- how many divisions have a tick in a chapter (14c-2: real ticks; tests may replace the counter) ---------- */

export type ProgressCounter = (db: MockDb, chapterId: string) => number;
const liveCounter: ProgressCounter = (db, chapterId) => divisionsWithLiveTick(db, chapterId);
let progressCounter: ProgressCounter = liveCounter;
export const setProgressCounter = (fn: ProgressCounter): void => {
  progressCounter = fn;
};
/** Back to counting the ticks in the database. */
export const resetProgressCounter = (): void => {
  progressCounter = liveCounter;
};
export const divisionsWithProgress = (db: MockDb, chapterId: string): number => progressCounter(db, chapterId);

/* ---------- guards ---------- */

export const statusError = (status: number, code: string, message: string, details?: Record<string, unknown>): HttpError => new HttpError(status, code, message, details ? { details } : undefined);

/** The caller may change this class: a builder inside the scope. Throws the contract's errors otherwise. */
export function requireBuilder(x: SylX, cls: Pick<ClassRecord, 'key'>): void {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  if (!canBuildClass(x.acc, cls.key)) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
}

export function requireOpenYear(year: AcademicYearRecord): void {
  if (!yearEditable(year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
}

export function classOrNotFound(x: SylX, classId: string | undefined): ClassRecord {
  const cls = classOfId(x.db, x.school.id, classId);
  if (!cls) throw notFound('This class was not found.');
  return cls;
}

export function slotOrFail(x: SylX, cls: ClassRecord, subjectId: string, stream: string): void {
  if (!slotOfClass(x.db, cls, subjectId, stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this class.');
}

export const subjectNameOf = (db: MockDb, subjectId: string): string => db.subjects.find((s) => s.id === subjectId)?.name ?? subjectId;

/** A change to the syllabus of a class: the person, the year of the syllabus and the class. */
export interface SylContext {
  syl: SyllabusRecord;
  cls: ClassRecord;
  year: AcademicYearRecord;
}

export function contextOf(x: SylX, sid: string | undefined): SylContext {
  const syl = syllabusById(x.db, x.school.id, sid);
  const cls = syl ? classOfId(x.db, x.school.id, syl.classId) : undefined;
  const year = syl ? yearOfId(x.db, syl.yearId) : undefined;
  if (!syl || !cls || !year) throw notFound('This syllabus was not found.');
  return { syl, cls, year };
}

/* ---------- counts, tree helpers ---------- */

export function countsOf(units: readonly SyllabusUnitRecord[]): SyllabusCountsDto {
  const t = totalsOf(units);
  return { units: t.units, chapters: t.chapters, topics: t.topics, outcomes: t.outcomes };
}

export function countsOfInput(units: readonly UnitInputDto[]): SyllabusCountsDto {
  return {
    units: units.length,
    chapters: units.reduce((n, u) => n + u.chapters.length, 0),
    topics: units.reduce((n, u) => n + u.chapters.reduce((m, c) => m + c.topics.length, 0), 0),
    outcomes: units.reduce((n, u) => n + u.chapters.reduce((m, c) => m + c.outcomes.length, 0), 0),
  };
}

const termIdsOf = (year: AcademicYearRecord): Set<string> => new Set(year.terms.map((t) => t.id));

/** The tree of records as input (active nodes only), with ids: used to merge an import into a Draft and to copy. */
export function toInput(units: readonly SyllabusUnitRecord[], keepIds: boolean): UnitInputDto[] {
  return units.map((u) => ({
    ...(keepIds ? { id: u.id } : {}),
    name: u.name,
    termId: u.termId,
    chapters: u.chapters
      .filter((c) => c.status === 'active')
      .map((c) => {
        const topics = c.topics.filter((t) => t.status === 'active');
        const live = new Set(topics.map((t) => t.id));
        return {
          ...(keepIds ? { id: c.id } : {}),
          name: c.name,
          periods: c.periods,
          topics: topics.map((t) => ({ ...(keepIds ? { id: t.id } : {}), name: t.name })),
          outcomes: c.outcomes.map((o) => {
            const linked = o.topicIds.filter((t) => live.has(t));
            return {
              ...(keepIds ? { id: o.id } : {}),
              code: o.code,
              text: o.text,
              ...(keepIds ? { topicIds: linked } : { topicNames: linked.map((t) => topics.find((x) => x.id === t)?.name ?? '').filter(Boolean) }),
            };
          }),
        };
      }),
  }));
}

function buildOutcomes(inputs: readonly OutcomeInputDto[], topics: readonly SyllabusTopicRecord[], old: ReadonlyMap<string, SyllabusOutcomeRecord>): SyllabusOutcomeRecord[] {
  const codes = outcomeCodes(inputs);
  return inputs.map((o, i) => {
    const ids = new Set<string>(o.topicIds ?? []);
    for (const n of o.topicNames ?? []) {
      const t = topics.find((x) => nameKey(x.name) === nameKey(n));
      if (t) ids.add(t.id);
    }
    return { id: o.id && old.has(o.id) ? o.id : id('lo'), code: codes[i] ?? `LO-${i + 1}`, text: (o.text ?? '').trim(), topicIds: [...ids].filter((t) => topics.some((x) => x.id === t)) };
  });
}

/** Builds records from input, keeping the ids of nodes that exist in `old` (so dates and ticks survive a save). */
export function buildUnits(input: readonly UnitInputDto[], old: readonly SyllabusUnitRecord[]): SyllabusUnitRecord[] {
  const oldUnits = new Map(old.map((u) => [u.id, u]));
  const oldChapters = new Map(old.flatMap((u) => u.chapters.map((c) => [c.id, c] as const)));
  const oldTopics = new Map(old.flatMap((u) => u.chapters.flatMap((c) => c.topics.map((t) => [t.id, t] as const))));
  const oldOutcomes = new Map(old.flatMap((u) => u.chapters.flatMap((c) => c.outcomes.map((o) => [o.id, o] as const))));
  const taken = new Set<string>();
  const keep = (given: string | undefined, known: ReadonlyMap<string, unknown>, prefix: string): string => {
    if (given && known.has(given) && !taken.has(given)) {
      taken.add(given);
      return given;
    }
    const fresh = id(prefix);
    taken.add(fresh);
    return fresh;
  };
  return input.map((u) => ({
    id: keep(u.id, oldUnits, 'syu'),
    name: cleanName(u.name),
    termId: u.termId ?? null,
    chapters: (u.chapters ?? []).map((c): SyllabusChapterRecord => {
      const known = c.id ? oldChapters.get(c.id) : undefined;
      const topics: SyllabusTopicRecord[] = (c.topics ?? []).map((t) => ({ id: keep(t.id, oldTopics, 'syt'), name: cleanName(t.name), status: 'active' }));
      return {
        id: keep(c.id, oldChapters, 'syc'),
        name: cleanName(c.name),
        periods: c.periods ?? null,
        status: 'active',
        dropReason: known?.dropReason ?? null,
        droppedBy: known?.droppedBy ?? null,
        droppedAt: known?.droppedAt ?? null,
        topics,
        outcomes: buildOutcomes(c.outcomes ?? [], topics, oldOutcomes),
      };
    }),
  }));
}

function checkOrThrow(units: readonly UnitInputDto[], year: AcademicYearRecord): void {
  const r = checkStructure(units, termIdsOf(year));
  if (r.limit) throw statusError(400, 'LIMIT_EXCEEDED', r.limit);
  const keys = Object.keys(r.fields);
  if (keys.length > 0) throw badRequest('VALIDATION_ERROR', keys.length > 1 ? 'Check the highlighted fields.' : (r.fields[keys[0] as string] ?? 'Check the highlighted fields.'), r.fields);
}

/* ---------- the change log ---------- */

export function logChange(x: SylX, syl: SyllabusRecord, c: Pick<SyllabusChangeRecord, 'kind' | 'detail' | 'reason'> & { divisions?: number }): void {
  x.db.syllabusChanges.push({
    id: id('syx'),
    syllabusId: syl.id,
    version: syl.version,
    kind: c.kind,
    detail: c.detail,
    reason: c.reason,
    by: x.person.name,
    at: x.now,
    divisionsWithProgress: c.divisions ?? 0,
  });
}

export function tellPeople(db: MockDb, personIds: readonly string[], text: string): void {
  for (const pid of personIds) tellStaff(db.people.find((p) => p.id === pid), text);
}

const subjectText = (db: MockDb, syl: SyllabusRecord): string => `${subjectNameOf(db, syl.subjectId)}${syl.stream ? ` (${streamLabelOf({ board: classOfBoard(db, syl) }, syl.stream) ?? syl.stream})` : ''}`;
const classOfBoard = (db: MockDb, syl: SyllabusRecord): ClassRecord['board'] => db.classes.find((c) => c.id === syl.classId)?.board ?? 'NONE';

/* ---------- start ---------- */

function newRecord(x: SylX, cls: ClassRecord, year: AcademicYearRecord, stream: string, subjectId: string, source: SyllabusRecord['source'], sourceName: string | null, units: SyllabusUnitRecord[], clientRequestId: string): SyllabusRecord {
  const rec: SyllabusRecord = {
    id: id('syl'),
    schoolId: x.school.id,
    yearId: year.id,
    classId: cls.id,
    stream,
    subjectId,
    status: 'draft',
    source,
    sourceName,
    version: 1,
    units,
    createdBy: x.person.name,
    createdByPersonId: x.person.id,
    createdAt: x.now,
    publishedBy: null,
    publishedAt: null,
    clientRequestId,
  };
  x.db.syllabi.push(rec);
  return rec;
}

export function startSyllabus(x: SylX, input: StartSyllabusInputDto): SyllabusStartedDto {
  const cls = classOrNotFound(x, input.classId);
  requireBuilder(x, cls);
  slotOrFail(x, cls, input.subjectId, input.stream ?? '');
  const year = yearOfId(x.db, cls.yearId);
  if (!year) throw notFound('This class was not found.');
  requireOpenYear(year);
  const stream = input.stream ?? '';
  const existing = syllabusOfSlot(x.db, year.id, cls.id, stream, input.subjectId);
  if (existing) {
    if (input.clientRequestId && existing.clientRequestId === input.clientRequestId) return { syllabusId: existing.id, message: 'Draft started.', counts: countsOf(existing.units) };
    throw statusError(409, 'SYLLABUS_EXISTS', 'This class and subject already has a syllabus.', { syllabusId: existing.id });
  }
  let units: UnitInputDto[] = [];
  let source: SyllabusRecord['source'] = 'manual';
  let sourceName: string | null = null;
  if (input.source === 'copy') {
    const from = syllabusById(x.db, x.school.id, input.fromSyllabusId);
    const fromCls = from ? classOfId(x.db, x.school.id, from.classId) : undefined;
    if (!from || !fromCls || !canReadSource(x, fromCls)) throw notFound('This syllabus was not found.');
    const termMap = termMapBetween(x.db, from.yearId, year);
    units = toInput(from.units, false).map((u) => ({ ...u, termId: u.termId ? (termMap.get(u.termId) ?? null) : null }));
    if (countsOfInput(units).chapters === 0) throw statusError(400, 'SOURCE_EMPTY', 'This syllabus has no chapters to copy.');
    source = 'copy';
    const fromYear = yearOfId(x.db, from.yearId);
    sourceName = `${fromYear?.name ?? ''} ${classLabelOf(fromCls)} ${subjectNameOf(x.db, from.subjectId)}`.trim();
  } else if (input.source === 'template') {
    const t = input.templateId ? templateOf(input.templateId) : undefined;
    const subject = x.db.subjects.find((s) => s.id === input.subjectId);
    if (!t || t.board !== cls.board || t.classKey !== cls.key || t.stream !== stream || !subject || t.subjectCode !== subject.code) throw statusError(404, 'TEMPLATE_NOT_FOUND', 'This board template was not found.');
    units = t.units;
    source = 'template';
    sourceName = `${t.title} (${t.edition})`;
  } else if (input.source !== 'manual') {
    throw badRequest('VALIDATION_ERROR', 'Choose how to start the syllabus.', { source: 'Choose how to start the syllabus' });
  }
  const rec = newRecord(x, cls, year, stream, input.subjectId, source, sourceName, buildUnits(units, []), input.clientRequestId);
  logChange(x, rec, { kind: source === 'manual' ? 'added_unit' : 'imported', detail: source === 'manual' ? 'Draft started by hand' : `Draft started from ${sourceName}`, reason: null });
  logEvent(source === 'copy' ? 'syllabus_copied' : source === 'template' ? 'syllabus_template_used' : 'syllabus_created', `${classLabelOf(cls)} ${subjectText(x.db, rec)} by ${x.person.name}`, x.person.id);
  const counts = countsOf(rec.units);
  return { syllabusId: rec.id, message: source === 'manual' ? 'Draft started. Add units and chapters.' : `Draft started with ${plural(counts.chapters, 'chapter', 'chapters')}.`, counts };
}

/** A copy source is readable inside the person's scope (Trustees have none and cannot copy). */
const canReadSource = (x: SylX, cls: ClassRecord): boolean => canBuildClass(x.acc, cls.key);

/** Terms of the source year mapped to the terms of the target year by name. */
function termMapBetween(db: MockDb, fromYearId: string, to: AcademicYearRecord): Map<string, string> {
  const from = yearOfId(db, fromYearId);
  const out = new Map<string, string>();
  if (!from) return out;
  for (const t of from.terms) {
    const same = to.terms.find((x) => x.name.toLowerCase() === t.name.toLowerCase());
    if (same) out.set(t.id, same.id);
  }
  return out;
}

/* ---------- save a Draft, delete a Draft ---------- */

export function saveStructure(x: SylX, ctx: SylContext, input: SyllabusStructureInputDto): SyllabusSavedDto {
  requireBuilder(x, ctx.cls);
  requireOpenYear(ctx.year);
  if (ctx.syl.status !== 'draft') throw statusError(409, 'SYLLABUS_PUBLISHED', 'This syllabus is published. Use "Edit published syllabus" to change it.');
  if (!Array.isArray(input.units)) throw badRequest('VALIDATION_ERROR', 'Check the highlighted fields.', { units: 'Send the units' });
  checkOrThrow(input.units, ctx.year);
  ctx.syl.units = buildUnits(input.units, ctx.syl.units);
  const totals = totalsOf(ctx.syl.units);
  logEvent('syllabus_saved', `${classLabelOf(ctx.cls)} ${subjectText(x.db, ctx.syl)} draft saved by ${x.person.name}`, x.person.id);
  return { message: `Draft saved. ${plural(totals.chapters, 'chapter', 'chapters')}.`, totals, version: ctx.syl.version };
}

export function deleteDraft(x: SylX, ctx: SylContext): { message: string } {
  requireBuilder(x, ctx.cls);
  requireOpenYear(ctx.year);
  if (ctx.syl.status !== 'draft') throw statusError(409, 'SYLLABUS_PUBLISHED', 'A published syllabus is never deleted.');
  x.db.syllabi.splice(x.db.syllabi.indexOf(ctx.syl), 1);
  x.db.syllabusChanges = x.db.syllabusChanges.filter((c) => c.syllabusId !== ctx.syl.id);
  logEvent('syllabus_draft_deleted', `${classLabelOf(ctx.cls)} ${subjectText(x.db, ctx.syl)} by ${x.person.name}`, x.person.id);
  return { message: 'Draft deleted.' };
}

/* ---------- publish ---------- */

export function publish(x: SylX, ctx: SylContext): PublishResultDto {
  requireBuilder(x, ctx.cls);
  requireOpenYear(ctx.year);
  const { syl } = ctx;
  if (syl.status === 'published') throw statusError(409, 'SYLLABUS_PUBLISHED', 'This syllabus is already published.');
  const problems = publishProblems(syl.units);
  const first = problems[0];
  if (first) throw statusError(first.code === 'NO_CHAPTERS' ? 400 : 409, first.code, first.message, { chapterIds: first.chapterIds, problems });
  syl.status = 'published';
  syl.publishedBy = x.person.name;
  syl.publishedAt = x.now;
  syl.version = 1;
  logChange(x, syl, { kind: 'published', detail: 'Syllabus published', reason: null });
  const people = teacherPeopleOfSlot(x.db, ctx.cls, syl.stream, syl.subjectId, x.today);
  tellPeople(x.db, people, SYL_TEXTS.published(classLabelOf(ctx.cls), subjectText(x.db, syl)));
  const noTeacher = divisionsWithoutTeacher(x.db, ctx.cls, syl, x.today);
  logEvent('syllabus_published', `${classLabelOf(ctx.cls)} ${subjectText(x.db, syl)} by ${x.person.name}`, x.person.id);
  return { message: `Syllabus published. ${plural(people.length, 'teacher', 'teachers')} told.`, version: syl.version, notifiedTeachers: people.length, divisionsNoTeacher: noTeacher };
}

/** Divisions of the class that take this subject and have nobody allotted today ("7-B"): exception E2 of the brief. */
export function divisionsWithoutTeacher(db: MockDb, cls: ClassRecord, syl: Pick<SyllabusRecord, 'stream' | 'subjectId'>, today: string): string[] {
  return divisionsOfSlot(db, cls, syl.stream)
    .filter((d) => allottedStaff(db, d.id, syl.subjectId, today).length === 0)
    .map((d) => divisionLabelOfRec(db, d));
}

/* ---------- reasoned changes to a Published syllabus (R9) ---------- */

type Units = SyllabusUnitRecord[];

const nodeNotFound = (): HttpError => statusError(404, 'CHAPTER_NOT_FOUND', 'That unit, chapter or topic was not found in this syllabus.');

function findChapter(units: Units, chapterId: string): { unit: SyllabusUnitRecord; chapter: SyllabusChapterRecord } {
  for (const unit of units) {
    const chapter = unit.chapters.find((c) => c.id === chapterId);
    if (chapter) return { unit, chapter };
  }
  throw nodeNotFound();
}

function findTopic(units: Units, topicId: string): { chapter: SyllabusChapterRecord; topic: SyllabusTopicRecord } {
  for (const u of units) for (const chapter of u.chapters) {
    const topic = chapter.topics.find((t) => t.id === topicId);
    if (topic) return { chapter, topic };
  }
  throw nodeNotFound();
}

/** Inserts among the active items: `toIndex` counts active ones only, so the list of Dropped chapters never shifts a position. */
function insertAmongActive<T extends { status: string }>(arr: T[], item: T, toIndex: number): void {
  const active = arr.filter((v) => v.status === 'active');
  const at = Math.max(0, Math.min(toIndex, active.length));
  const anchor = active[at];
  if (anchor) arr.splice(arr.indexOf(anchor), 0, item);
  else {
    const last = active[active.length - 1];
    arr.splice(last ? arr.indexOf(last) + 1 : arr.length, 0, item);
  }
}

const dupeIn = (names: readonly { name: string; status?: string }[], name: string, skip?: unknown, item?: unknown): boolean => names.some((n) => (n.status ?? 'active') === 'active' && n !== skip && n !== item && nameKey(n.name) === nameKey(name));

interface OpEnv {
  units: Units;
  year: AcademicYearRecord;
  fields: Record<string, string>;
  logs: { kind: SyllabusChangeRecord['kind']; detail: string; divisions: number }[];
  drops: { chapterId: string; chapterName: string; divisions: number }[];
  reason: string;
  x: SylX;
}

function checkOneName(env: OpEnv, path: string, raw: unknown, siblings: readonly { name: string; status?: string }[], self?: unknown): string | null {
  const name = cleanName(raw);
  if (name === '') env.fields[path] = 'Enter a name';
  else if (name.length > SYLLABUS_LIMITS.nameMax) env.fields[path] = `Up to ${SYLLABUS_LIMITS.nameMax} characters`;
  else if (dupeIn(siblings, name, self)) env.fields[path] = 'This name is already used here';
  else return name;
  return null;
}

function applyOp(op: SyllabusOpDto, n: number, env: OpEnv): void {
  const p = `ops.${n}`;
  const L = SYLLABUS_LIMITS;
  const activeCount = (): number => env.units.reduce((s, u) => s + u.chapters.filter((c) => c.status === 'active').length, 0);
  switch (op.op) {
    case 'add_unit': {
      const name = checkOneName(env, `${p}.name`, op.name, env.units);
      if (op.termId && !termIdsOf(env.year).has(op.termId)) env.fields[`${p}.termId`] = "Choose one of this year's terms";
      if (env.units.length >= L.units) throw statusError(400, 'LIMIT_EXCEEDED', `A syllabus can have up to ${L.units} units.`);
      if (name && !env.fields[`${p}.termId`]) {
        env.units.push({ id: id('syu'), name, termId: op.termId ?? null, chapters: [] });
        env.logs.push({ kind: 'added_unit', detail: `Added unit ${name}`, divisions: 0 });
      }
      return;
    }
    case 'add_chapter': {
      const unit = env.units.find((u) => u.id === op.unitId);
      if (!unit) throw nodeNotFound();
      const name = checkOneName(env, `${p}.name`, op.name, unit.chapters);
      if (!isPeriods(op.periods)) env.fields[`${p}.periods`] = PERIODS_ERROR;
      if (activeCount() >= L.chapters) throw statusError(400, 'LIMIT_EXCEEDED', `A syllabus can have up to ${L.chapters} chapters.`);
      const topicNames = new Set<string>();
      const topics: SyllabusTopicRecord[] = [];
      (op.topics ?? []).forEach((t, i) => {
        const tn = checkOneName(env, `${p}.topics.${i}`, t, [...topicNames].map((v) => ({ name: v })));
        if (tn) {
          topicNames.add(tn);
          topics.push({ id: id('syt'), name: tn, status: 'active' });
        }
      });
      if (topics.length > L.topicsPerChapter) throw statusError(400, 'LIMIT_EXCEEDED', `A chapter can have up to ${L.topicsPerChapter} topics.`);
      if ((op.outcomes ?? []).length > L.outcomesPerChapter) throw statusError(400, 'LIMIT_EXCEEDED', `A chapter can have up to ${L.outcomesPerChapter} learning outcomes.`);
      checkOutcomes(op.outcomes ?? [], `${p}.outcomes`, { ids: new Set(), names: new Set([...topicNames].map(nameKey)) }, env.fields);
      if (name && isPeriods(op.periods) && !Object.keys(env.fields).some((k) => k.startsWith(p))) {
        const chapter: SyllabusChapterRecord = { id: id('syc'), name, periods: op.periods, status: 'active', dropReason: null, droppedBy: null, droppedAt: null, topics, outcomes: buildOutcomes(op.outcomes ?? [], topics, new Map()) };
        insertAmongActive(unit.chapters, chapter, op.toIndex ?? Number.MAX_SAFE_INTEGER);
        env.logs.push({ kind: 'added_chapter', detail: `Added chapter ${name} to ${unit.name}`, divisions: 0 });
      }
      return;
    }
    case 'rename': {
      if (op.target === 'unit') {
        const unit = env.units.find((u) => u.id === op.id);
        if (!unit) throw nodeNotFound();
        const name = checkOneName(env, `${p}.name`, op.name, env.units, unit);
        if (name) {
          env.logs.push({ kind: 'renamed', detail: `Renamed unit ${unit.name} to ${name}`, divisions: 0 });
          unit.name = name;
        }
      } else if (op.target === 'chapter') {
        const { unit, chapter } = findChapter(env.units, op.id);
        const name = checkOneName(env, `${p}.name`, op.name, unit.chapters, chapter);
        if (name) {
          env.logs.push({ kind: 'renamed', detail: `Renamed chapter ${chapter.name} to ${name}`, divisions: divisionsWithProgress(env.x.db, chapter.id) });
          chapter.name = name;
        }
      } else {
        const { chapter, topic } = findTopic(env.units, op.id);
        const name = checkOneName(env, `${p}.name`, op.name, chapter.topics, topic);
        if (name) {
          env.logs.push({ kind: 'renamed', detail: `Renamed topic ${topic.name} to ${name}`, divisions: 0 });
          topic.name = name;
        }
      }
      return;
    }
    case 'move': {
      if (op.target === 'unit') {
        const unit = env.units.find((u) => u.id === op.id);
        if (!unit) throw nodeNotFound();
        env.units.splice(env.units.indexOf(unit), 1);
        env.units.splice(Math.max(0, Math.min(op.toIndex, env.units.length)), 0, unit);
        env.logs.push({ kind: 'reordered', detail: `Moved unit ${unit.name}`, divisions: 0 });
      } else if (op.target === 'chapter') {
        const { unit, chapter } = findChapter(env.units, op.id);
        const dest = op.toUnitId ? env.units.find((u) => u.id === op.toUnitId) : unit;
        if (!dest) throw nodeNotFound();
        if (dest !== unit && dupeIn(dest.chapters, chapter.name)) {
          env.fields[`${p}.toUnitId`] = 'A chapter with this name is already in that unit';
          return;
        }
        unit.chapters.splice(unit.chapters.indexOf(chapter), 1);
        insertAmongActive(dest.chapters, chapter, op.toIndex);
        env.logs.push({ kind: 'reordered', detail: `Moved chapter ${chapter.name}${dest !== unit ? ` to ${dest.name}` : ''}`, divisions: 0 });
      } else {
        const { chapter, topic } = findTopic(env.units, op.id);
        chapter.topics.splice(chapter.topics.indexOf(topic), 1);
        insertAmongActive(chapter.topics, topic, op.toIndex);
        env.logs.push({ kind: 'reordered', detail: `Moved topic ${topic.name}`, divisions: 0 });
      }
      return;
    }
    case 'drop_chapter': {
      const { chapter } = findChapter(env.units, op.chapterId);
      if (chapter.status !== 'active') throw nodeNotFound();
      if (activeCount() <= 1) {
        env.fields[`${p}.chapterId`] = 'A syllabus needs at least one chapter';
        return;
      }
      const divisions = divisionsWithProgress(env.x.db, chapter.id);
      if (divisions > 0) env.drops.push({ chapterId: chapter.id, chapterName: chapter.name, divisions });
      chapter.status = 'dropped';
      chapter.dropReason = env.reason;
      chapter.droppedBy = env.x.person.name;
      chapter.droppedAt = env.x.now;
      env.logs.push({ kind: 'dropped_chapter', detail: `Dropped chapter ${chapter.name}`, divisions });
      return;
    }
    case 'add_topic': {
      const { chapter } = findChapter(env.units, op.chapterId);
      const name = checkOneName(env, `${p}.name`, op.name, chapter.topics);
      if (chapter.topics.filter((t) => t.status === 'active').length >= L.topicsPerChapter) throw statusError(400, 'LIMIT_EXCEEDED', `A chapter can have up to ${L.topicsPerChapter} topics.`);
      if (name) {
        chapter.topics.push({ id: id('syt'), name, status: 'active' });
        env.logs.push({ kind: 'topic_added', detail: `Added topic ${name} to ${chapter.name}`, divisions: 0 });
      }
      return;
    }
    case 'drop_topic': {
      const { chapter, topic } = findTopic(env.units, op.topicId);
      if (topic.status !== 'active') throw nodeNotFound();
      topic.status = 'dropped';
      env.logs.push({ kind: 'topic_dropped', detail: `Dropped topic ${topic.name} of ${chapter.name}`, divisions: divisionsWithProgress(env.x.db, chapter.id) });
      return;
    }
    case 'set_periods': {
      const { chapter } = findChapter(env.units, op.chapterId);
      if (!isPeriods(op.periods)) {
        env.fields[`${p}.periods`] = PERIODS_ERROR;
        return;
      }
      env.logs.push({ kind: 'periods_changed', detail: `${chapter.name}: ${chapter.periods ?? 'no'} to ${op.periods} periods`, divisions: 0 });
      chapter.periods = op.periods;
      return;
    }
    case 'set_outcomes': {
      const { chapter } = findChapter(env.units, op.chapterId);
      if ((op.outcomes ?? []).length > L.outcomesPerChapter) throw statusError(400, 'LIMIT_EXCEEDED', `A chapter can have up to ${L.outcomesPerChapter} learning outcomes.`);
      const live = chapter.topics.filter((t) => t.status === 'active');
      const before = Object.keys(env.fields).length;
      checkOutcomes(op.outcomes ?? [], `${p}.outcomes`, { ids: new Set(live.map((t) => t.id)), names: new Set(live.map((t) => nameKey(t.name))) }, env.fields);
      if (Object.keys(env.fields).length === before) {
        chapter.outcomes = buildOutcomes(op.outcomes ?? [], live, new Map(chapter.outcomes.map((o) => [o.id, o])));
        env.logs.push({ kind: 'outcomes_changed', detail: `Learning outcomes of ${chapter.name} changed`, divisions: 0 });
      }
      return;
    }
    default:
      throw badRequest('VALIDATION_ERROR', 'This change is not known.', { [`${p}.op`]: 'This change is not known' });
  }
}

export function applyChanges(x: SylX, ctx: SylContext, input: SyllabusChangesInputDto): SyllabusChangesResultDto {
  requireBuilder(x, ctx.cls);
  requireOpenYear(ctx.year);
  const { syl } = ctx;
  if (syl.status !== 'published') throw statusError(409, 'SYLLABUS_NOT_PUBLISHED', 'Only a published syllabus is changed this way. Edit the Draft instead.');
  const reasonProblem = reasonError(input.reason);
  if (reasonProblem) throw badRequest('REASON_REQUIRED', REASON_ERROR, { reason: REASON_ERROR });
  if (!Array.isArray(input.ops) || input.ops.length === 0) throw badRequest('VALIDATION_ERROR', 'Add at least one change.', { ops: 'Add at least one change' });
  const reason = input.reason.trim();
  const before = orderWarnedDivisions(x.db, ctx.cls, syl, ctx.year, x.today);
  const env: OpEnv = { units: structuredClone(syl.units), year: ctx.year, fields: {}, logs: [], drops: [], reason, x };
  input.ops.forEach((op, n) => applyOp(op, n, env));
  const keys = Object.keys(env.fields);
  if (keys.length > 0) throw badRequest('VALIDATION_ERROR', keys.length > 1 ? 'Check the highlighted fields.' : (env.fields[keys[0] as string] ?? 'Check the highlighted fields.'), env.fields);
  if (env.drops.length > 0 && !input.confirm) throw statusError(409, 'CONFIRM_REQUIRED', env.drops.map((d) => `${plural(d.divisions, 'division has', 'divisions have')} completed ${d.chapterName}. It will be marked Dropped and kept in the history.`).join(' '), { chapters: env.drops satisfies DropWarningDto[] });
  syl.units = env.units;
  syl.version += 1;
  for (const l of env.logs) logChange(x, syl, { kind: l.kind, detail: l.detail, reason, divisions: l.divisions });
  const people = teacherPeopleOfSlot(x.db, ctx.cls, syl.stream, syl.subjectId, x.today);
  tellPeople(x.db, people, SYL_TEXTS.changed(classLabelOf(ctx.cls), subjectText(x.db, syl), reason));
  const after = orderWarnedDivisions(x.db, ctx.cls, syl, ctx.year, x.today);
  logEvent('syllabus_changed', `${classLabelOf(ctx.cls)} ${subjectText(x.db, syl)} v${syl.version}: ${reason} (${x.person.name})`, x.person.id);
  return {
    message: `Changes saved. ${plural(people.length, 'teacher', 'teachers')} told.`,
    version: syl.version,
    notifiedTeachers: people.length,
    touched: env.drops,
    orderChangedDivisions: after.filter((l) => !before.includes(l)),
  };
}

/* ---------- copy sources and templates ---------- */

export interface CopySourceRow {
  syl: SyllabusRecord;
  cls: ClassRecord;
  counts: SyllabusCountsDto;
  droppedLeftOut: number;
  sameSlot: boolean;
  yearName: string;
}

/** Syllabi of this school the person may copy, previous year first: the same board, class key, stream and subject first, then the rest. */
export function copySourcesOf(x: SylX, cls: ClassRecord, subjectId: string, stream: string): CopySourceRow[] {
  const rows: CopySourceRow[] = [];
  for (const syl of x.db.syllabi) {
    if (syl.schoolId !== x.school.id) continue;
    const c = classOfId(x.db, x.school.id, syl.classId);
    if (!c || !canReadSource(x, c)) continue;
    if (syl.classId === cls.id && syl.stream === stream && syl.subjectId === subjectId) continue;
    const counts = countsOf(syl.units);
    if (counts.chapters === 0) continue;
    const droppedLeftOut = syl.units.reduce((n, u) => n + u.chapters.filter((ch) => ch.status === 'dropped').length, 0);
    const sameSlot = c.board === cls.board && c.key === cls.key && syl.stream === stream && syl.subjectId === subjectId;
    rows.push({ syl, cls: c, counts, droppedLeftOut, sameSlot, yearName: yearOfId(x.db, syl.yearId)?.name ?? '' });
  }
  const yearStart = (r: CopySourceRow): string => yearOfId(x.db, r.syl.yearId)?.start ?? '';
  return rows.sort((a, b) => Number(b.sameSlot) - Number(a.sameSlot) || yearStart(b).localeCompare(yearStart(a)) || (a.cls.key < b.cls.key ? -1 : 1));
}

/* ---------- import (R8) ---------- */

interface ImportCtx {
  cls: ClassRecord;
  year: AcademicYearRecord;
  existing: SyllabusRecord | undefined;
}

function importCtx(x: SylX, body: ImportRequestDto): ImportCtx {
  const cls = classOrNotFound(x, body.classId);
  requireBuilder(x, cls);
  const stream = body.stream ?? '';
  slotOrFail(x, cls, body.subjectId, stream);
  const year = yearOfId(x.db, cls.yearId);
  if (!year) throw notFound('This class was not found.');
  requireOpenYear(year);
  return { cls, year, existing: syllabusOfSlot(x.db, year.id, cls.id, stream, body.subjectId) };
}

function readOrThrow(body: ImportRequestDto, year: AcademicYearRecord) {
  if (typeof body.fileName !== 'string' || !hasImportExtension(body.fileName)) throw statusError(400, 'FILE_TYPE', FILE_TYPE_ERROR);
  const terms = new Map(year.terms.map((t) => [t.name.toLowerCase(), t.id]));
  const read = readImport(body.headers, body.rows, terms);
  if ('fail' in read) throw statusError(400, read.fail, read.message);
  return read;
}

export function importPreview(x: SylX, body: ImportRequestDto): ImportPreviewDto {
  const c = importCtx(x, body);
  const read = readOrThrow(body, c.year);
  const counts = countsOfInput(read.tree);
  const published = c.existing?.status === 'published';
  const valid = read.rowsRead - read.errorRowNumbers.length;
  return {
    fileName: body.fileName,
    rowsRead: read.rowsRead,
    validRows: valid,
    errorRows: read.errorRowNumbers.length,
    errors: read.errors,
    counts,
    tree: read.tree,
    existingDraftId: c.existing?.status === 'draft' ? c.existing.id : null,
    existingDraftCounts: c.existing?.status === 'draft' ? countsOf(c.existing.units) : null,
    canImport: !published && valid > 0,
    readOnlyReason: published ? 'This syllabus is published. Use "Edit published syllabus" to change it.' : valid === 0 ? 'No row can be imported. Fix the file and upload it again.' : null,
  };
}

/** Adds the incoming tree to the existing one by name: same unit, same chapter, new topics and outcomes; codes that clash are left blank. */
function mergeInputs(existing: UnitInputDto[], incoming: readonly UnitInputDto[]): UnitInputDto[] {
  const out = structuredClone(existing);
  for (const iu of incoming) {
    let u = out.find((x) => nameKey(x.name) === nameKey(iu.name));
    if (!u) {
      u = { name: iu.name, termId: iu.termId ?? null, chapters: [] };
      out.push(u);
    } else if (!u.termId && iu.termId) u.termId = iu.termId;
    for (const ic of iu.chapters) {
      const c = u.chapters.find((x) => nameKey(x.name) === nameKey(ic.name));
      if (!c) {
        u.chapters.push({ name: ic.name, periods: ic.periods ?? null, topics: [...ic.topics], outcomes: [...ic.outcomes] });
        continue;
      }
      if (c.periods == null) c.periods = ic.periods ?? null;
      for (const t of ic.topics) if (!c.topics.some((x) => nameKey(x.name) === nameKey(t.name))) c.topics.push({ name: t.name });
      const codes = new Set(c.outcomes.map((o) => (o.code ?? '').toLowerCase()).filter(Boolean));
      for (const o of ic.outcomes) {
        if (c.outcomes.some((x) => x.text.trim().toLowerCase() === o.text.trim().toLowerCase())) continue;
        const clash = o.code && codes.has(o.code.toLowerCase());
        const { code: _drop, ...rest } = o;
        void _drop;
        c.outcomes.push(clash ? rest : o);
        if (o.code && !clash) codes.add(o.code.toLowerCase());
      }
    }
  }
  return out;
}

export function importCommit(x: SylX, body: ImportCommitRequestDto): ImportCommitResultDto {
  const c = importCtx(x, body);
  if (c.existing?.status === 'published') throw statusError(409, 'SYLLABUS_PUBLISHED', 'This syllabus is published. Use "Edit published syllabus" to change it.');
  const read = readOrThrow(body, c.year);
  const imported = read.rowsRead - read.errorRowNumbers.length;
  if (imported === 0 || read.tree.length === 0) throw statusError(400, 'NOTHING_TO_IMPORT', 'No row can be imported. Fix the file and upload it again.');
  const stream = body.stream ?? '';
  const result = (syl: SyllabusRecord): ImportCommitResultDto => ({
    syllabusId: syl.id,
    message: `${read.rowsRead} rows read, ${imported} imported as Draft, ${read.errorRowNumbers.length} left out.`,
    rowsRead: read.rowsRead,
    imported,
    leftOut: read.errorRowNumbers.length,
    counts: countsOf(syl.units),
    errorFile: read.errorRowNumbers.length > 0 ? { fileName: `${body.fileName.replace(/\.(xlsx|csv)$/i, '')}-errors.csv`, csv: importErrorCsv(body.headers.map((h) => String(h)), read) } : null,
  });
  if (c.existing && body.clientRequestId && c.existing.clientRequestId === body.clientRequestId) return result(c.existing);
  const mode = body.mode === 'add' ? 'add' : 'replace';
  const merged = c.existing && mode === 'add' ? mergeInputs(toInput(c.existing.units, true), read.tree) : read.tree;
  checkOrThrow(merged, c.year);
  let syl = c.existing;
  if (syl) {
    syl.units = buildUnits(merged, syl.units);
    if (mode === 'replace') {
      syl.source = 'import';
      syl.sourceName = body.fileName;
    }
  } else {
    syl = newRecord(x, c.cls, c.year, stream, body.subjectId, 'import', body.fileName, buildUnits(merged, []), body.clientRequestId);
  }
  logChange(x, syl, { kind: 'imported', detail: `${imported} rows imported from ${body.fileName} (${mode === 'add' && c.existing ? 'added to the Draft' : 'Draft'})`, reason: null });
  logEvent('syllabus_imported', `${classLabelOf(c.cls)} ${subjectText(x.db, syl)}: ${imported} of ${read.rowsRead} rows from ${body.fileName} by ${x.person.name}`, x.person.id);
  return result(syl);
}
