import type {
  MyPlansDto,
  PlanCapacityDto,
  PlanChapterDto,
  PlanDto,
  PlanLockDto,
  PlanLockInputDto,
  PlanLockResultDto,
  PlanRequestDecisionInputDto,
  PlanRequestDto,
  PlanRequestInputDto,
  PlanRequestListDto,
  PlanRequestResultDto,
  PlanRequestStatus,
  PlanSaveInputDto,
  PlanSaveResultDto,
  PlanWarningDto,
  SpreadChapterDto,
  SpreadDivisionDto,
  SpreadInputDto,
  SpreadResultDto,
  SyllabusSettingsDto,
} from '@/api/dto/syllabus';
import { addDaysIso, isIsoDate } from '@/domain/academic';
import {
  capacityOf,
  defaultSettings,
  lastWorkingDayOfFebruary,
  NOTE_ERROR,
  NOTE_MAX,
  NOTE_MIN,
  NO_TEACHER,
  OUTSIDE_SCOPE,
  planRequestNumber,
  planWarnings,
  plural,
  reasonError,
  REASON_ERROR,
  spreadDates,
  SYL_TEXTS,
  teachingDatesBetween,
  TRUSTEE_READ,
  type TeachCalendar,
  type WarnChapter,
} from '@/domain/syllabus';
import { id } from '@/lib/ids';
import { formatDate } from '@/lib/format';
import type { AcademicYearRecord, ChapterPlanRecord, ClassRecord, DivisionRecord, MockDb, PlanLockRecord, PlanRequestRecord, SyllabusChapterRecord, SyllabusRecord, SyllabusUnitRecord } from './db';
import { badRequest, forbidden, HttpError, notFound } from './http';
import { logEvent } from './services';
import { canBuildClass, isBuilderRole, isTrustee, onlyTheTeacher, type SylX } from './syllabusAccess';
import {
  allotmentsOfPerson,
  availablePeriods,
  chapterNumbers,
  classLabelOf,
  classOfId,
  divisionLabelOfRec,
  divisionsOfSlot,
  leadersCovering,
  lockCovers,
  locksOfSlot,
  orderedChapters,
  periodsPerWeek,
  personAllotted,
  rowsOf,
  slotOfClass,
  streamLabelOf,
  syllabusOfSlot,
  teacherOf,
  teachCalendar,
  workYear,
  yearEditable,
  yearOfId,
  yearReasonOf,
  YEAR_CLOSED_LINE,
} from './syllabusCore';
import { divisionChapters, progressOfDivision } from './syllabusProgressCore';
import { tellPeople } from './syllabusService';

/**
 * Flow 14c-1 planned dates (R10 to R16): the plan of one division-subject (read, save with warnings and confirm keys, dry run), "Spread
 * evenly", locks by term, date-change requests and the teacher's list. The syllabus itself is syllabusService.ts.
 */

const statusError = (status: number, code: string, message: string, details?: Record<string, unknown>): HttpError => new HttpError(status, code, message, details ? { details } : undefined);

/* ---------- settings (read here because the plan needs the finish date) ---------- */

export function plannedFinishDefault(db: MockDb, year: AcademicYearRecord): string {
  return lastWorkingDayOfFebruary(year, teachCalendar(db, year));
}

/** The saved settings of the school, or the standard ones (not stored until the Principal saves). */
export function settingsOf(db: MockDb, schoolId: string, year: AcademicYearRecord): { settings: SyllabusSettingsDto; saved: boolean; updatedBy: string | null; updatedAt: number | null } {
  const rec = db.syllabusSettings.find((r) => r.schoolId === schoolId);
  if (rec) return { settings: { ...rec.settings, sections: [...rec.settings.sections] }, saved: true, updatedBy: rec.updatedBy, updatedAt: rec.updatedAt };
  return { settings: defaultSettings(plannedFinishDefault(db, year)), saved: false, updatedBy: null, updatedAt: null };
}

/* ---------- the context of one division-subject ---------- */

interface Actor {
  office: boolean;
  teacher: boolean;
  trustee: boolean;
  /** A leader whose scope does not cover the class: reads only. */
  outside: boolean;
}

export interface PlanCtx {
  division: DivisionRecord;
  cls: ClassRecord;
  year: AcademicYearRecord;
  subjectId: string;
  subjectName: string;
  stream: string;
  label: string;
  syl: SyllabusRecord;
  actor: Actor;
  cal: TeachCalendar;
  settings: SyllabusSettingsDto;
}

const subjectNameOf = (db: MockDb, subjectId: string): string => db.subjects.find((s) => s.id === subjectId)?.name ?? subjectId;

/** Resolves the division, the subject slot and the published syllabus, and what the caller may do. Throws the contract's read errors. */
export function planContext(x: SylX, divisionId: string | undefined, subjectId: string | undefined, needPublished = true): PlanCtx {
  const division = x.db.divisions.find((d) => d.id === divisionId && d.schoolId === x.school.id);
  const cls = division ? classOfId(x.db, x.school.id, division.classId) : undefined;
  const year = division ? yearOfId(x.db, division.yearId) : undefined;
  if (!division || !cls || !year) throw notFound('This division was not found.');
  const stream = division.stream ?? '';
  if (!subjectId || !slotOfClass(x.db, cls, subjectId, stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this division.');
  const trustee = isTrustee(x.acc);
  const office = canBuildClass(x.acc, cls.key);
  const teacher = !trustee && personAllotted(x.db, x.school.id, x.person.id, division.id, subjectId, x.today);
  const outside = isBuilderRole(x.acc) && !office;
  if (!trustee && !office && !teacher && !outside) {
    if (x.acc.role === 'teacher') throw forbidden('NOT_ALLOTTED', 'This is not one of your divisions and subjects.');
    throw forbidden('NOT_ALLOWED', 'Your role cannot open planned dates.');
  }
  const syl = syllabusOfSlot(x.db, year.id, cls.id, stream, subjectId);
  const label = divisionLabelOfRec(x.db, division);
  const name = subjectNameOf(x.db, subjectId);
  if (!syl) throw statusError(404, 'NO_SYLLABUS', `There is no syllabus for ${label} ${name} yet.`);
  if (needPublished && syl.status !== 'published') throw statusError(409, 'NOT_PUBLISHED', `The syllabus for ${label} ${name} is not published yet.`);
  return { division, cls, year, subjectId, subjectName: name, stream, label, syl, actor: { office, teacher, trustee, outside }, cal: teachCalendar(x.db, year), settings: settingsOf(x.db, x.school.id, year).settings };
}

/* ---------- chapters of a division ---------- */

interface Entry {
  chapter: SyllabusChapterRecord;
  unit: SyllabusUnitRecord;
}

const entriesOfSyllabus = (syl: SyllabusRecord): Entry[] => syl.units.flatMap((unit) => unit.chapters.filter((c) => c.status === 'active').map((chapter) => ({ chapter, unit })));

/** Chapters of the division in its own order, with the unit of each. */
function chaptersFor(syl: SyllabusRecord, rows: readonly ChapterPlanRecord[]): Entry[] {
  const all = entriesOfSyllabus(syl);
  const unitOf = new Map(all.map((e) => [e.chapter.id, e.unit]));
  return orderedChapters(all.map((e) => e.chapter), rows).map((chapter) => ({ chapter, unit: unitOf.get(chapter.id) as SyllabusUnitRecord }));
}

const blankRow = (pc: Pick<PlanCtx, 'syl' | 'division' | 'subjectId'>, chapterId: string, order: number): ChapterPlanRecord => ({
  syllabusId: pc.syl.id,
  divisionId: pc.division.id,
  subjectId: pc.subjectId,
  chapterId,
  start: null,
  end: null,
  order,
  own: false,
  excluded: false,
  excludeReason: null,
  setBy: null,
  setAt: null,
  acknowledged: [],
  history: [],
});

const warnList = (entries: readonly Entry[], rows: readonly ChapterPlanRecord[]): WarnChapter[] =>
  entries.map(({ chapter }) => {
    const r = rows.find((v) => v.chapterId === chapter.id);
    return { chapterId: chapter.id, name: chapter.name, start: r?.start ?? null, end: r?.end ?? null, excluded: r?.excluded ?? false };
  });

/* ---------- the plan DTO ---------- */

const lockDto = (year: AcademicYearRecord, l: PlanLockRecord): PlanLockDto => ({
  id: l.id,
  classId: l.classId,
  subjectId: l.subjectId,
  stream: l.stream,
  termId: l.termId,
  termName: l.termId ? (year.terms.find((t) => t.id === l.termId)?.name ?? 'Term') : 'Whole year',
  lockedBy: l.lockedBy,
  lockedAt: l.lockedAt,
});

function capacityFor(x: SylX, pc: PlanCtx, from: string, to: string, planned: number) {
  const dates = teachingDatesBetween(pc.cal, from, to);
  return capacityOf({ from, to, plannedPeriods: planned, periodsPerWeek: periodsPerWeek(x.db, pc.division, pc.subjectId), availablePeriods: availablePeriods(x.db, x.school.id, pc.year, pc.division, pc.subjectId, dates) });
}

/** A capacity shortfall is a warning like the others: it needs the confirm key `capacity` to save (R12 "Shorten some chapters or confirm"). */
const withCapacity = (warnings: PlanWarningDto[], capacity: PlanCapacityDto): PlanWarningDto[] =>
  capacity.short ? [...warnings, { key: 'capacity', code: 'capacity', chapterId: null, field: null, message: capacity.message, suggestedDate: null }] : warnings;

const startOfPlanning = (pc: PlanCtx, today: string): string => (today > pc.year.start ? today : pc.year.start);

/** The caller may change dates: the teacher allotted, or a builder in scope; not while the year or the school is closed. */
const mayChange = (x: SylX, pc: PlanCtx): boolean => (pc.actor.office || pc.actor.teacher) && yearEditable(pc.year) && !x.lock;

export function planDto(x: SylX, pc: PlanCtx, rowsIn?: readonly ChapterPlanRecord[]): PlanDto {
  const { db } = x;
  const rows = rowsIn ?? rowsOf(db, pc.syl.id, pc.division.id, pc.subjectId);
  const entries = chaptersFor(pc.syl, rows);
  const locks = locksOfSlot(db, pc.year.id, pc.cls.id, pc.stream, pc.subjectId);
  const numbers = chapterNumbers(pc.syl);
  const open = db.planChangeRequests.filter((r) => r.divisionId === pc.division.id && r.subjectId === pc.subjectId && r.status === 'pending');
  const states = new Map(divisionChapters(db, pc.syl, pc.division.id, pc.subjectId, x.today).map((c) => [c.chapter.id, c.state]));
  const chapters: PlanChapterDto[] = entries.map(({ chapter, unit }, i) => {
    const r = rows.find((v) => v.chapterId === chapter.id);
    const dated = !!(r && !r.excluded && r.start && r.end);
    const state = states.get(chapter.id);
    return {
      chapterId: chapter.id,
      number: numbers.get(chapter.id) ?? i + 1,
      unitName: unit.name,
      name: chapter.name,
      periods: chapter.periods,
      order: i + 1,
      excluded: r?.excluded ?? false,
      excludeReason: r?.excluded ? r.excludeReason : null,
      start: r?.start ?? null,
      end: r?.end ?? null,
      locked: lockCovers(locks, unit),
      status: state?.done ? 'done' : state?.started ? 'in_progress' : dated ? 'planned' : 'no_date',
      completedOn: state?.done ? state.completedOn : null,
      setBy: r?.setBy ?? null,
      setAt: r?.setAt ?? null,
      history: r?.history ?? [],
      openRequestId: open.find((q) => q.chapterId === chapter.id)?.id ?? null,
    };
  });
  const teacher = teacherOf(db, pc.division.id, pc.subjectId, x.today);
  const from0 = startOfPlanning(pc, x.today);
  const to = pc.settings.plannedFinish;
  const from = from0 > to ? to : from0;
  const planned = chapters.filter((c) => !c.excluded && c.status !== 'done').reduce((n, c) => n + (c.periods ?? 0), 0);
  const change = mayChange(x, pc);
  const lockedTeacher = pc.actor.teacher && !pc.actor.office;
  const anyLocked = chapters.some((c) => c.locked);
  const allLocked = chapters.length > 0 && chapters.every((c) => c.locked);
  const edit = change && !(lockedTeacher && allLocked);
  const spread = change && !(lockedTeacher && anyLocked);
  const termNames = [...new Set(locks.map((l) => lockDto(pc.year, l).termName))];
  let reason: string | null = null;
  if (x.lock) reason = x.lock;
  else if (!yearEditable(pc.year)) reason = YEAR_CLOSED_LINE;
  else if (pc.actor.trustee) reason = TRUSTEE_READ;
  else if (pc.actor.outside) reason = OUTSIDE_SCOPE;
  else if (!pc.actor.office && !pc.actor.teacher) reason = onlyTheTeacher(pc.label, pc.subjectName);
  else if (lockedTeacher && allLocked) reason = `Planned dates are locked for ${termNames.join(' and ')}. Send a request to the Coordinator.`;
  const capacity = capacityFor(x, pc, from, to, planned);
  return {
    divisionId: pc.division.id,
    divisionLabel: pc.label,
    classId: pc.cls.id,
    classLabel: classLabelOf(pc.cls),
    subjectId: pc.subjectId,
    subjectName: pc.subjectName,
    syllabusId: pc.syl.id,
    syllabusVersion: pc.syl.version,
    teacher: teacher ? { id: teacher.id, name: teacher.name } : null,
    yearStart: pc.year.start,
    yearEnd: pc.year.end,
    finishDate: pc.settings.plannedFinish,
    terms: pc.year.terms.map((t) => ({ id: t.id, name: t.name })),
    chapters,
    warnings: withCapacity(planWarnings(warnList(entries, rows), pc.cal, pc.settings.plannedFinish), capacity),
    capacity,
    locks: locks.map((l) => lockDto(pc.year, l)),
    requests: open.map((r) => requestDto(x, r)),
    can: {
      edit,
      spread,
      reorder: edit,
      exclude: edit,
      request: lockedTeacher && anyLocked && change,
      lock: pc.actor.office && yearEditable(pc.year) && !x.lock,
      decide: pc.actor.office && yearEditable(pc.year) && !x.lock,
    },
    readOnlyReason: reason,
  };
}

/* ---------- save dates, order and "Not for this division" (R13, R15) ---------- */

function writeRows(db: MockDb, pc: Pick<PlanCtx, 'syl' | 'division' | 'subjectId'>, rows: ChapterPlanRecord[]): void {
  db.chapterPlans = db.chapterPlans.filter((r) => !(r.syllabusId === pc.syl.id && r.divisionId === pc.division.id && r.subjectId === pc.subjectId));
  db.chapterPlans.push(...rows);
}

interface Edit {
  start: string | null;
  end: string | null;
  excluded: boolean;
  excludeReason: string | null;
}

/** The rows the division would have after the edits (nothing written). `order` lists chapter ids in the new order, or null to keep it. */
function proposeRows(x: SylX, pc: PlanCtx, edits: ReadonlyMap<string, Edit>, order: readonly string[] | null, ack: readonly string[], by: string): ChapterPlanRecord[] {
  const current = rowsOf(x.db, pc.syl.id, pc.division.id, pc.subjectId);
  const entries = chaptersFor(pc.syl, current);
  const classIds = entriesOfSyllabus(pc.syl).map((e) => e.chapter.id);
  const ids = order ?? entries.map((e) => e.chapter.id);
  const finalIds = [...ids.filter((v) => classIds.includes(v)), ...entries.map((e) => e.chapter.id).filter((v) => !ids.includes(v))];
  const own = order !== null ? finalIds.some((v, i) => v !== classIds[i]) : current.some((r) => r.own);
  const out: ChapterPlanRecord[] = [];
  finalIds.forEach((chapterId, i) => {
    const old = current.find((r) => r.chapterId === chapterId);
    const edit = edits.get(chapterId);
    if (!old && !edit && !own) return;
    const base = old ? { ...old, history: [...old.history], acknowledged: [...old.acknowledged] } : blankRow(pc, chapterId, i + 1);
    const row: ChapterPlanRecord = { ...base, order: i + 1, own };
    if (edit) {
      const datesChanged = (old?.start ?? null) !== edit.start || (old?.end ?? null) !== edit.end;
      if (datesChanged) row.history.push({ by, at: x.now, oldStart: old?.start ?? null, oldEnd: old?.end ?? null, newStart: edit.start, newEnd: edit.end });
      if (datesChanged || edit.excluded !== (old?.excluded ?? false)) {
        row.setBy = by;
        row.setAt = x.now;
        row.acknowledged = [...ack];
      }
      row.start = edit.start;
      row.end = edit.end;
      row.excluded = edit.excluded;
      row.excludeReason = edit.excluded ? edit.excludeReason : null;
    }
    out.push(row);
  });
  return out;
}

const unackedOf = (warnings: readonly PlanWarningDto[], ack: readonly string[]): PlanWarningDto[] => warnings.filter((w) => !ack.includes(w.key));

function confirmError(warnings: readonly PlanWarningDto[]): HttpError {
  return statusError(409, 'CONFIRM_REQUIRED', warnings.length === 1 ? (warnings[0]?.message ?? 'Please confirm.') : `${plural(warnings.length, 'thing needs', 'things need')} your confirmation.`, { warnings });
}

const lockedMessage = (names: string[]): string => `Planned dates are locked for ${names.join(' and ')}. Send a request to the Coordinator.`;

/** Throws unless the caller may change this plan. */
function requireChange(x: SylX, pc: PlanCtx): void {
  if (pc.actor.trustee) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (pc.actor.outside) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  if (!pc.actor.office && !pc.actor.teacher) throw forbidden('NOT_ALLOTTED', onlyTheTeacher(pc.label, pc.subjectName));
  if (!yearEditable(pc.year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
  if (x.lock) throw forbidden('SCHOOL_LOCKED', x.lock);
}

export function savePlan(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: PlanSaveInputDto): PlanSaveResultDto {
  const pc = planContext(x, divisionId, subjectId);
  requireChange(x, pc);
  const current = rowsOf(x.db, pc.syl.id, pc.division.id, pc.subjectId);
  const entries = chaptersFor(pc.syl, current);
  const known = new Map(entries.map((e) => [e.chapter.id, e]));
  const list = Array.isArray(input.chapters) ? input.chapters : [];
  const fields: Record<string, string> = {};
  const dateFields: Record<string, string> = {};
  const edits = new Map<string, Edit>();
  const seen = new Set<string>();
  list.forEach((c, i) => {
    const p = `chapters.${i}`;
    if (!c || !known.has(c.chapterId)) {
      fields[`${p}.chapterId`] = 'This chapter is not in the syllabus';
      return;
    }
    if (seen.has(c.chapterId)) fields[`${p}.chapterId`] = 'This chapter is listed twice';
    seen.add(c.chapterId);
    const old = current.find((r) => r.chapterId === c.chapterId);
    const start = c.start ?? null;
    const end = c.end ?? null;
    if ((start !== null && !isIsoDate(start)) || (end !== null && !isIsoDate(end))) {
      fields[`${p}.${start !== null && !isIsoDate(start) ? 'start' : 'end'}`] = 'Choose a date';
    } else if ((start === null) !== (end === null)) {
      fields[`${p}.${start === null ? 'start' : 'end'}`] = 'Enter both dates or leave both blank';
    } else if (start !== null && end !== null) {
      if (end < start) dateFields[`${p}.end`] = 'The end date cannot be before the start date';
      else if (start < pc.year.start) dateFields[`${p}.start`] = `The date must be inside the year (${formatDate(pc.year.start)} to ${formatDate(pc.year.end)})`;
      else if (end > pc.year.end) dateFields[`${p}.end`] = `The date must be inside the year (${formatDate(pc.year.start)} to ${formatDate(pc.year.end)})`;
    }
    const excluded = c.excluded ?? old?.excluded ?? false;
    let excludeReason: string | null = null;
    if (excluded) {
      const given = typeof c.reason === 'string' && c.reason.trim() !== '' ? c.reason.trim() : null;
      excludeReason = given ?? old?.excludeReason ?? null;
      if (!excludeReason || reasonError(excludeReason)) fields[`${p}.reason`] = REASON_ERROR;
    }
    edits.set(c.chapterId, { start, end, excluded, excludeReason });
  });
  if (Object.keys(fields).length > 0 || Object.keys(dateFields).length > 0) {
    const all = { ...fields, ...dateFields };
    const first = Object.values(all)[0] ?? 'Check the highlighted fields.';
    throw badRequest(Object.keys(fields).length > 0 ? 'VALIDATION_ERROR' : 'DATE_RANGE', Object.keys(all).length > 1 ? 'Check the highlighted fields.' : first, all);
  }
  const order = list.length > 0 && list.some((c) => typeof c.order === 'number') ? orderFrom(entries, list) : null;
  // locked chapters: a teacher cannot change their dates or "Not for this division"; the office can
  if (!pc.actor.office) {
    const locks = locksOfSlot(x.db, pc.year.id, pc.cls.id, pc.stream, pc.subjectId);
    const blocked = [...edits.entries()].filter(([cid, e]) => {
      const old = current.find((r) => r.chapterId === cid);
      const changed = (old?.start ?? null) !== e.start || (old?.end ?? null) !== e.end || (old?.excluded ?? false) !== e.excluded;
      const unit = known.get(cid)?.unit;
      return changed && unit && lockCovers(locks, unit);
    });
    if (blocked.length > 0) {
      const terms = [...new Set(locks.map((l) => lockDto(pc.year, l).termName))];
      throw statusError(409, 'PLAN_LOCKED', lockedMessage(terms), { chapterIds: blocked.map(([cid]) => cid) });
    }
  }
  const ack = Array.isArray(input.acknowledged) ? input.acknowledged : [];
  const rows = proposeRows(x, pc, edits, order, ack, x.person.name);
  const proposed = planDto(x, pc, rows);
  if (input.dryRun) return { message: 'Checked. Nothing saved.', saved: false, plan: proposed };
  const unacked = unackedOf(proposed.warnings, ack);
  if (unacked.length > 0) throw confirmError(unacked);
  writeRows(x.db, pc, rows);
  logEvent('syllabus_plan_saved', `${pc.label} ${pc.subjectName} dates saved by ${x.person.name}`, x.person.id);
  return { message: 'Dates saved.', saved: true, plan: planDto(x, pc) };
}

/** The new order of chapter ids: the listed chapters sorted by their `order`, the others keep their place. */
function orderFrom(entries: readonly Entry[], list: PlanSaveInputDto['chapters']): string[] {
  const asked = new Map(list.filter((c) => typeof c.order === 'number').map((c) => [c.chapterId, c.order]));
  return entries
    .map((e, i) => ({ id: e.chapter.id, key: asked.get(e.chapter.id) ?? i + 1, i }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((v) => v.id);
}

/* ---------- spread evenly (R12) ---------- */

function spreadPart(x: SylX, pc: PlanCtx, start: string, finish: string, today: string) {
  const rows = rowsOf(x.db, pc.syl.id, pc.division.id, pc.subjectId);
  const entries = chaptersFor(pc.syl, rows);
  const doneIds = new Set(divisionChapters(x.db, pc.syl, pc.division.id, pc.subjectId, today).filter((c) => c.state.done).map((c) => c.chapter.id));
  const open = entries.filter((e) => !(rows.find((r) => r.chapterId === e.chapter.id)?.excluded ?? false) && !doneIds.has(e.chapter.id));
  const dates = teachingDatesBetween(pc.cal, start, finish);
  if (dates.length === 0) throw statusError(400, 'NO_TEACHING_DATES', `There are no teaching dates between ${formatDate(start)} and ${formatDate(finish)}.`);
  const plan = spreadDates(open.map((e) => ({ id: e.chapter.id, periods: e.chapter.periods })), dates);
  if (!plan) throw statusError(400, 'NO_TEACHING_DATES', `Only ${plural(dates.length, 'teaching date is', 'teaching dates are')} left for ${plural(open.length, 'chapter', 'chapters')}. Move the finish date later.`);
  return { rows, entries, open, dates, plan };
}

export function spreadPlan(x: SylX, divisionId: string | undefined, subjectId: string | undefined, input: SpreadInputDto): SpreadResultDto {
  const pc = planContext(x, divisionId, subjectId);
  requireChange(x, pc);
  const fields: Record<string, string> = {};
  let start = input.start ?? startOfPlanning(pc, x.today);
  const finish = input.finish ?? pc.settings.plannedFinish;
  if (!isIsoDate(start)) fields.start = 'Choose a date';
  if (!isIsoDate(finish)) fields.finish = 'Choose a date';
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Choose a date', fields);
  if (finish < start) throw statusError(400, 'FINISH_BEFORE_START', 'The finish date cannot be before the start date.');
  if (start < pc.year.start || finish > pc.year.end) throw badRequest('DATE_RANGE', `The dates must be inside the year (${formatDate(pc.year.start)} to ${formatDate(pc.year.end)}).`, { [start < pc.year.start ? 'start' : 'finish']: 'Choose a date inside the academic year' });
  // the divisions: this one and the others of the same class, stream and subject
  const targets: PlanCtx[] = [pc];
  for (const did of input.alsoDivisionIds ?? []) {
    if (did === pc.division.id || targets.some((t) => t.division.id === did)) continue;
    const other = x.db.divisions.find((d) => d.id === did && d.schoolId === x.school.id && d.classId === pc.cls.id && (d.stream ?? '') === pc.stream);
    if (!other) throw notFound('This division was not found.');
    targets.push(planContext(x, did, pc.subjectId));
  }
  for (const t of targets) requireChange(x, t);
  if (input.start === undefined) {
    // R12: with no start given, spreading begins the day after the last completed chapter (never before today)
    for (const t of targets) {
      const last = divisionChapters(x.db, t.syl, t.division.id, t.subjectId, x.today).reduce((m, c) => (c.state.done && c.state.completedOn && c.state.completedOn > m ? c.state.completedOn : m), '');
      if (last && addDaysIso(last, 1) > start) start = addDaysIso(last, 1);
    }
    if (finish < start) throw statusError(400, 'FINISH_BEFORE_START', 'The finish date cannot be before the start date.');
  }
  const parts = targets.map((t) => ({ t, ...spreadPart(x, t, start, finish, x.today) }));
  if (!pc.actor.office) {
    for (const p of parts) {
      const locks = locksOfSlot(x.db, p.t.year.id, p.t.cls.id, p.t.stream, p.t.subjectId);
      if (p.open.some((e) => lockCovers(locks, e.unit))) throw statusError(409, 'PLAN_LOCKED', lockedMessage([...new Set(locks.map((l) => lockDto(p.t.year, l).termName))]));
    }
  }
  const divisions: SpreadDivisionDto[] = [];
  const proposals: { t: PlanCtx; rows: ChapterPlanRecord[] }[] = [];
  const ack = input.acknowledged ?? [];
  for (const p of parts) {
    const edits = new Map<string, Edit>(p.plan.map((s) => [s.id, { start: s.start, end: s.end, excluded: false, excludeReason: null }]));
    const rows = proposeRows(x, p.t, edits, null, ack, x.person.name);
    proposals.push({ t: p.t, rows });
    const capacity = capacityFor(x, p.t, start, finish, p.open.reduce((n, e) => n + (e.chapter.periods ?? 0), 0));
    const warnings = withCapacity(planWarnings(warnList(p.entries, rows), p.t.cal, p.t.settings.plannedFinish), capacity);
    const chapters: SpreadChapterDto[] = p.plan.map((s) => {
      const e = p.entries.find((v) => v.chapter.id === s.id) as Entry;
      const old = p.rows.find((r) => r.chapterId === s.id);
      return { chapterId: s.id, name: e.chapter.name, periods: e.chapter.periods, start: s.start, end: s.end, teachingDays: s.days, previousStart: old?.start ?? null, previousEnd: old?.end ?? null };
    });
    divisions.push({
      divisionId: p.t.division.id,
      divisionLabel: p.t.label,
      chapters,
      leftOut: p.entries.length - p.open.length,
      warnings,
      capacity,
      teachingDates: p.dates.length,
    });
  }
  if (!input.apply) return { message: 'Preview: nothing saved.', applied: false, start, finish, divisions };
  const unacked = unackedOf(divisions.flatMap((d) => d.warnings), ack);
  if (unacked.length > 0) throw confirmError(unacked);
  for (const p of proposals) writeRows(x.db, p.t, p.rows);
  logEvent('syllabus_plan_spread', `${targets.map((t) => t.label).join(', ')} ${pc.subjectName} spread ${start} to ${finish} by ${x.person.name}`, x.person.id);
  const names = targets.map((t) => t.label);
  return { message: `Dates saved for ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`, applied: true, start, finish, divisions };
}

/* ---------- locks (R14) ---------- */

export function setLock(x: SylX, input: PlanLockInputDto): PlanLockResultDto {
  const cls = classOfId(x.db, x.school.id, input.classId);
  if (!cls) throw notFound('This class was not found.');
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', 'Only the Coordinator, Vice Principal and Principal lock planned dates.');
  if (!canBuildClass(x.acc, cls.key)) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  const stream = input.stream ?? '';
  if (!input.subjectId || !slotOfClass(x.db, cls, input.subjectId, stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this class.');
  const year = yearOfId(x.db, cls.yearId);
  if (!year) throw notFound('This class was not found.');
  if (!yearEditable(year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
  const termId = input.termId ?? null;
  if (termId !== null && !year.terms.some((t) => t.id === termId)) throw badRequest('VALIDATION_ERROR', "Choose one of this year's terms", { termId: "Choose one of this year's terms" });
  const syl = syllabusOfSlot(x.db, year.id, cls.id, stream, input.subjectId);
  if (!syl || syl.status !== 'published') throw statusError(409, 'NOT_PUBLISHED', 'Lock the dates after the syllabus is published.');
  const existing = x.db.planLocks.find((l) => l.yearId === year.id && l.classId === cls.id && l.stream === stream && l.subjectId === input.subjectId && l.termId === termId);
  const termName = termId ? (year.terms.find((t) => t.id === termId)?.name ?? 'the term') : 'the whole year';
  const subject = subjectNameOf(x.db, input.subjectId);
  if (input.locked && !existing) {
    x.db.planLocks.push({ id: id('plk'), schoolId: x.school.id, yearId: year.id, classId: cls.id, stream, subjectId: input.subjectId, termId, lockedBy: x.person.name, lockedAt: x.now });
    tellPeople(x.db, teacherPeople(x.db, cls, stream, input.subjectId, x.today), SYL_TEXTS.locked(classLabelOf(cls), subject, termName));
    logEvent('syllabus_plan_locked', `${classLabelOf(cls)} ${subject} locked for ${termName} by ${x.person.name}`, x.person.id);
  } else if (!input.locked && existing) {
    x.db.planLocks.splice(x.db.planLocks.indexOf(existing), 1);
    tellPeople(x.db, teacherPeople(x.db, cls, stream, input.subjectId, x.today), SYL_TEXTS.unlocked(classLabelOf(cls), subject, termName));
    logEvent('syllabus_plan_unlocked', `${classLabelOf(cls)} ${subject} unlocked for ${termName} by ${x.person.name}`, x.person.id);
  }
  return {
    message: input.locked ? `Planned dates are locked for ${termName}.` : `Planned dates are unlocked for ${termName}.`,
    locks: locksOfSlot(x.db, year.id, cls.id, stream, input.subjectId).map((l) => lockDto(year, l)),
  };
}

const teacherPeople = (db: MockDb, cls: ClassRecord, stream: string, subjectId: string, today: string): string[] => {
  const out: string[] = [];
  for (const d of divisionsOfSlot(db, cls, stream)) {
    const t = teacherOf(db, d.id, subjectId, today);
    if (t && !out.includes(t.personId)) out.push(t.personId);
  }
  return out;
};

/* ---------- date-change requests (3.5, R14) ---------- */

function chapterOfSyllabus(syl: SyllabusRecord | undefined, chapterId: string): { chapter: SyllabusChapterRecord; unit: SyllabusUnitRecord } | undefined {
  for (const unit of syl?.units ?? []) {
    const chapter = unit.chapters.find((c) => c.id === chapterId);
    if (chapter) return { chapter, unit };
  }
  return undefined;
}

function requestDto(x: SylX, r: PlanRequestRecord): PlanRequestDto {
  const division = x.db.divisions.find((d) => d.id === r.divisionId);
  const cls = division ? x.db.classes.find((c) => c.id === division.classId) : undefined;
  const syl = division && cls ? syllabusOfSlot(x.db, r.yearId, cls.id, division.stream ?? '', r.subjectId) : undefined;
  const found = chapterOfSyllabus(syl, r.chapterId);
  const mine = r.raisedByPersonId === x.person.id;
  const pending = r.status === 'pending';
  const year = yearOfId(x.db, r.yearId);
  const open = !!year && yearEditable(year) && !x.lock;
  const office = !!cls && canBuildClass(x.acc, cls.key);
  let reason: string | null = null;
  if (pending) {
    if (x.acc.kind === 'trust') reason = 'Trustees can read requests but not decide them.';
    else if (mine) reason = 'You cannot decide your own request.';
    else if (!office) reason = 'Only the Coordinator decides date changes.';
    else if (!open) reason = x.lock ?? YEAR_CLOSED_LINE;
  }
  return {
    id: r.id,
    number: r.number,
    divisionId: r.divisionId,
    divisionLabel: division ? divisionLabelOfRec(x.db, division) : r.divisionId,
    classLabel: cls ? classLabelOf(cls) : '',
    subjectId: r.subjectId,
    subjectName: subjectNameOf(x.db, r.subjectId),
    chapterId: r.chapterId,
    chapterName: found?.chapter.name ?? 'Chapter',
    oldStart: r.oldStart,
    oldEnd: r.oldEnd,
    newStart: r.newStart,
    newEnd: r.newEnd,
    reason: r.reason,
    raisedBy: { id: r.raisedByPersonId, name: r.raisedByName },
    raisedAt: r.raisedAt,
    status: r.status,
    decidedBy: r.decidedBy,
    decidedAt: r.decidedAt,
    note: r.note,
    can: { withdraw: pending && mine && open, decide: pending && office && !mine && open },
    readOnlyReason: reason,
  };
}

export const requestView = requestDto;

export function listRequests(x: SylX, q: { status?: string | undefined; divisionId?: string | undefined; subjectId?: string | undefined }): PlanRequestListDto {
  const visible = x.db.planChangeRequests.filter((r) => {
    if (r.schoolId !== x.school.id) return false;
    const division = x.db.divisions.find((d) => d.id === r.divisionId);
    const cls = division ? x.db.classes.find((c) => c.id === division.classId) : undefined;
    if (!cls) return false;
    if (isTrustee(x.acc)) return true;
    if (isBuilderRole(x.acc)) return canBuildClass(x.acc, cls.key) || r.raisedByPersonId === x.person.id;
    return r.raisedByPersonId === x.person.id;
  });
  const scoped = visible.filter((r) => (!q.divisionId || r.divisionId === q.divisionId) && (!q.subjectId || r.subjectId === q.subjectId));
  const want = (s: PlanRequestStatus): boolean => !q.status || (q.status === 'decided' ? s !== 'pending' : s === q.status);
  const items = scoped.filter((r) => want(r.status)).sort((a, b) => b.raisedAt - a.raisedAt).map((r) => requestDto(x, r));
  return { items, total: items.length, counts: { pending: scoped.filter((r) => r.status === 'pending').length, decided: scoped.filter((r) => r.status !== 'pending').length } };
}

/** Requests waiting for this caller to decide (the planner's count). */
export const pendingFor = (x: SylX): number => (isBuilderRole(x.acc) ? listRequests(x, { status: 'pending' }).items.filter((r) => r.can.decide).length : 0);

export function raiseRequest(x: SylX, input: PlanRequestInputDto): PlanRequestResultDto {
  const pc = planContext(x, input.divisionId, input.subjectId);
  if (pc.actor.trustee) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!pc.actor.teacher) throw forbidden(x.acc.role === 'teacher' ? 'NOT_ALLOTTED' : 'NOT_ALLOWED', pc.actor.office ? 'You can change these dates directly.' : onlyTheTeacher(pc.label, pc.subjectName));
  if (!yearEditable(pc.year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
  if (x.lock) throw forbidden('SCHOOL_LOCKED', x.lock);
  const dup = x.db.planChangeRequests.find((r) => r.clientRequestId === input.clientRequestId && r.raisedByPersonId === x.person.id && !!input.clientRequestId);
  if (dup) return { message: 'Request sent to the Coordinator.', request: requestDto(x, dup) };
  const found = chapterOfSyllabus(pc.syl, input.chapterId);
  if (!found || found.chapter.status !== 'active') throw statusError(404, 'CHAPTER_NOT_FOUND', 'This chapter is not in the syllabus.');
  const fields: Record<string, string> = {};
  if (reasonError(input.reason)) fields.reason = REASON_ERROR;
  if (typeof input.start !== 'string' || !isIsoDate(input.start)) fields.start = 'Choose a date';
  if (typeof input.end !== 'string' || !isIsoDate(input.end)) fields.end = 'Choose a date';
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  if (input.end < input.start) throw badRequest('DATE_RANGE', 'The end date cannot be before the start date', { end: 'The end date cannot be before the start date' });
  if (input.start < pc.year.start || input.end > pc.year.end) throw badRequest('DATE_RANGE', `The dates must be inside the year (${formatDate(pc.year.start)} to ${formatDate(pc.year.end)}).`, { [input.start < pc.year.start ? 'start' : 'end']: 'Choose a date inside the academic year' });
  const locks = locksOfSlot(x.db, pc.year.id, pc.cls.id, pc.stream, pc.subjectId);
  if (!lockCovers(locks, found.unit)) throw statusError(409, 'NOT_LOCKED', 'The dates of this chapter are not locked. Change them directly.');
  if (x.db.planChangeRequests.some((r) => r.divisionId === pc.division.id && r.subjectId === pc.subjectId && r.chapterId === input.chapterId && r.status === 'pending')) {
    throw statusError(409, 'REQUEST_OPEN', 'There is already a request for this chapter. Withdraw it first to send a new one.');
  }
  const row = rowsOf(x.db, pc.syl.id, pc.division.id, pc.subjectId).find((r) => r.chapterId === input.chapterId);
  const seq = x.db.planChangeRequests.filter((r) => r.schoolId === x.school.id && r.yearId === pc.year.id).reduce((m, r) => Math.max(m, r.seq), 0) + 1;
  const rec: PlanRequestRecord = {
    id: id('pcr'),
    schoolId: x.school.id,
    yearId: pc.year.id,
    seq,
    number: planRequestNumber(pc.year.start, seq),
    divisionId: pc.division.id,
    subjectId: pc.subjectId,
    chapterId: input.chapterId,
    oldStart: row?.start ?? null,
    oldEnd: row?.end ?? null,
    newStart: input.start,
    newEnd: input.end,
    reason: input.reason.trim(),
    raisedByPersonId: x.person.id,
    raisedByName: x.person.name,
    raisedAt: x.now,
    status: 'pending',
    decidedByPersonId: null,
    decidedBy: null,
    decidedAt: null,
    note: null,
    clientRequestId: input.clientRequestId,
  };
  x.db.planChangeRequests.push(rec);
  tellPeople(x.db, leadersCovering(x.db, x.school.id, pc.cls.key, x.today).filter((p) => p !== x.person.id), SYL_TEXTS.requestRaised(x.person.name, found.chapter.name, pc.label, pc.subjectName));
  logEvent('syllabus_plan_request_raised', `${rec.number} by ${x.person.name}`, x.person.id);
  return { message: 'Request sent to the Coordinator.', request: requestDto(x, rec) };
}

function requestOf(x: SylX, rid: string | undefined): PlanRequestRecord {
  const r = x.db.planChangeRequests.find((v) => v.id === rid && v.schoolId === x.school.id);
  const division = r ? x.db.divisions.find((d) => d.id === r.divisionId) : undefined;
  const cls = division ? x.db.classes.find((c) => c.id === division.classId) : undefined;
  if (!r || !cls) throw notFound('This request was not found.');
  const seen = isTrustee(x.acc) || r.raisedByPersonId === x.person.id || (isBuilderRole(x.acc) && canBuildClass(x.acc, cls.key));
  if (!seen) throw notFound('This request was not found.');
  return r;
}

export function withdrawRequest(x: SylX, rid: string | undefined): PlanRequestResultDto {
  const r = requestOf(x, rid);
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (r.raisedByPersonId !== x.person.id) throw forbidden('NOT_ALLOWED', 'Only the teacher who sent the request can withdraw it.');
  if (r.status !== 'pending') throw statusError(409, 'ALREADY_DECIDED', 'This request is already decided.');
  r.status = 'withdrawn';
  r.decidedAt = x.now;
  r.decidedBy = x.person.name;
  r.decidedByPersonId = x.person.id;
  logEvent('syllabus_plan_request_withdrawn', `${r.number} by ${x.person.name}`, x.person.id);
  return { message: 'Request withdrawn.', request: requestDto(x, r) };
}

export function decideRequest(x: SylX, rid: string | undefined, input: PlanRequestDecisionInputDto): PlanRequestResultDto {
  const r = requestOf(x, rid);
  const division = x.db.divisions.find((d) => d.id === r.divisionId) as DivisionRecord;
  const cls = x.db.classes.find((c) => c.id === division.classId) as ClassRecord;
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', 'Only the Coordinator, Vice Principal and Principal decide date changes.');
  if (!canBuildClass(x.acc, cls.key)) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  if (r.raisedByPersonId === x.person.id) throw forbidden('NOT_ALLOWED', 'You cannot decide your own request.');
  if (r.status !== 'pending') throw statusError(409, 'ALREADY_DECIDED', 'This request is already decided.');
  const year = yearOfId(x.db, r.yearId);
  if (!year || !yearEditable(year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
  if (x.lock) throw forbidden('SCHOOL_LOCKED', x.lock);
  const chapterName = requestDto(x, r).chapterName;
  const raiser = x.db.people.filter((p) => p.id === r.raisedByPersonId).map((p) => p.id);
  if (input.decision === 'approve') {
    const syl = syllabusOfSlot(x.db, year.id, cls.id, division.stream ?? '', r.subjectId);
    const found = chapterOfSyllabus(syl, r.chapterId);
    if (!syl || !found || found.chapter.status !== 'active') throw statusError(409, 'CHAPTER_NOT_FOUND', 'This chapter is no longer in the syllabus.');
    const pc = { syl, division, subjectId: r.subjectId };
    const rows = rowsOf(x.db, syl.id, division.id, r.subjectId);
    const old = rows.find((v) => v.chapterId === r.chapterId);
    const next: ChapterPlanRecord = old
      ? { ...old, history: [...old.history], acknowledged: [...old.acknowledged] }
      : { ...blankRow(pc, r.chapterId, chaptersFor(syl, rows).findIndex((e) => e.chapter.id === r.chapterId) + 1) };
    next.history.push({ by: x.person.name, at: x.now, oldStart: old?.start ?? null, oldEnd: old?.end ?? null, newStart: r.newStart, newEnd: r.newEnd });
    next.start = r.newStart;
    next.end = r.newEnd;
    next.setBy = x.person.name;
    next.setAt = x.now;
    writeRows(x.db, pc, [...rows.filter((v) => v.chapterId !== r.chapterId), next].sort((a, b) => a.order - b.order));
    r.status = 'approved';
    r.note = typeof input.note === 'string' && input.note.trim() !== '' ? input.note.trim() : null;
    tellPeople(x.db, raiser, SYL_TEXTS.requestApproved(chapterName));
  } else if (input.decision === 'reject') {
    const note = typeof input.note === 'string' ? input.note.trim() : '';
    if (note.length < NOTE_MIN || note.length > NOTE_MAX) throw badRequest('NOTE_REQUIRED', NOTE_ERROR, { note: NOTE_ERROR });
    r.status = 'rejected';
    r.note = note;
    tellPeople(x.db, raiser, SYL_TEXTS.requestRejected(chapterName, note));
  } else {
    throw badRequest('VALIDATION_ERROR', 'Choose approve or reject.', { decision: 'Choose approve or reject' });
  }
  r.decidedAt = x.now;
  r.decidedBy = x.person.name;
  r.decidedByPersonId = x.person.id;
  logEvent(r.status === 'approved' ? 'syllabus_plan_request_approved' : 'syllabus_plan_request_rejected', `${r.number} by ${x.person.name}`, x.person.id);
  return { message: r.status === 'approved' ? 'Approved: the dates changed.' : 'Request not approved. The teacher is told.', request: requestDto(x, r) };
}

/* ---------- the teacher's list (entry to c6 until c7 exists) ---------- */

export function myPlans(x: SylX): MyPlansDto {
  const year = workYear(x.db, x.school.id);
  const items: MyPlansDto['items'] = [];
  if (year && !isTrustee(x.acc)) {
    for (const { division, subjectId } of allotmentsOfPerson(x.db, x.school.id, x.person.id, year.id, x.today)) {
      const cls = x.db.classes.find((c) => c.id === division.classId);
      if (!cls || !slotOfClass(x.db, cls, subjectId, division.stream ?? '')) continue;
      const syl = syllabusOfSlot(x.db, year.id, cls.id, division.stream ?? '', subjectId);
      const published = syl?.status === 'published';
      const rows = syl && published ? rowsOf(x.db, syl.id, division.id, subjectId) : [];
      const entries = published && syl ? chaptersFor(syl, rows) : [];
      const active = entries.filter((e) => !(rows.find((r) => r.chapterId === e.chapter.id)?.excluded ?? false));
      const locks = locksOfSlot(x.db, year.id, cls.id, division.stream ?? '', subjectId);
      items.push({
        divisionId: division.id,
        divisionLabel: divisionLabelOfRec(x.db, division),
        classLabel: classLabelOf(cls),
        subjectId,
        subjectName: subjectNameOf(x.db, subjectId),
        stream: division.stream ?? '',
        syllabusState: published ? 'published' : 'not_published',
        chapters: active.length,
        withDates: active.filter((e) => {
          const r = rows.find((v) => v.chapterId === e.chapter.id);
          return !!r?.start && !!r.end;
        }).length,
        locked: locks.length > 0,
        openRequests: x.db.planChangeRequests.filter((r) => r.divisionId === division.id && r.subjectId === subjectId && r.status === 'pending').length,
        progress: syl && published ? progressOfDivision(x.db, syl, division.id, subjectId, x.today) : null,
      });
    }
  }
  return { items, reason: items.length === 0 ? 'You have no subject allotted yet.' : null };
}

/* ---------- planner helpers ---------- */

/** Planner state of one division of a published syllabus: whether any active chapter has dates, and whether a lock exists. */
export function divisionPlanState(db: MockDb, syl: SyllabusRecord | undefined, division: DivisionRecord, subjectId: string): 'not_published' | 'no_plan' | 'planned' {
  if (!syl || syl.status !== 'published') return 'not_published';
  const rows = rowsOf(db, syl.id, division.id, subjectId);
  const active = new Set(entriesOfSyllabus(syl).map((e) => e.chapter.id));
  return rows.some((r) => active.has(r.chapterId) && !r.excluded && r.start && r.end) ? 'planned' : 'no_plan';
}

/** Labels of the divisions of the class whose planned dates no longer follow the chapter order (the "order changed" warning). */
export function orderWarnedDivisions(db: MockDb, cls: ClassRecord, syl: SyllabusRecord, year: AcademicYearRecord, _today: string): string[] {
  void _today;
  const cal = teachCalendar(db, year);
  const out: string[] = [];
  for (const d of divisionsOfSlot(db, cls, syl.stream)) {
    const rows = rowsOf(db, syl.id, d.id, syl.subjectId);
    if (!rows.some((r) => r.start && r.end)) continue;
    const warnings = planWarnings(warnList(chaptersFor(syl, rows), rows), cal, year.end);
    if (warnings.some((w) => w.code === 'order_changed')) out.push(divisionLabelOfRec(db, d));
  }
  return out;
}

export { streamLabelOf, NO_TEACHER, yearReasonOf };
