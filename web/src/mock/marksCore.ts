import type { MarkComponentDto, MarksFlagDto } from '@/api/dto/marks';
import { ARCHIVED_BANNER, classIndex } from '@/domain/school';
import { IST_MS } from '@/domain/communication';
import { fullName } from '@/domain/students';
import { COMPONENT_ENTERED_BY, IMPLICIT_COMPONENT_NAME } from '@/domain/exams';
import {
  MARKS_ERRORS,
  MARKS_SETTINGS_DEFAULTS,
  MARKS_TEXTS,
  MARK_SHEET_PART_LABELS,
  computePaperTotal,
  sheetFlagTexts,
  sheetFlags,
  sheetStatusOf,
  type MarkPaperTotal,
  type MarkSheetPart,
  type MarkSheetStatus,
  type MarkValue,
  type MarksEntryState,
  type MarksErrorCode,
  type MarksSettingsValues,
} from '@/domain/marks';
import { id } from '@/lib/ids';
import { tellStaff } from './attendanceNotify';
import { stateOf } from './billingService';
import { yearEditable } from './calendarCore';
import type { ClassRecord, EnrolmentRecord, ExamPaperRecord, ExamRecord, MarkHistoryRecord, MarkLockRecord, MarkOpenRecord, MarkSheetRecord, MockDb, PersonRecord, SchoolRecord, StaffRecord, StudentRecord } from './db';
import { classLabel, classesOfYear, dayOf, examById, fail, marksSchemeOf } from './examCore';
import { forbidden, type HttpError } from './http';
import { staffName } from './leaveService';
import type { MarksAccess } from './marksAccess';
import { cellCovers } from './marksAccess';
import { divisionLabelOf } from './studentRules';
import { allocationsOn } from './syllabusCore';

/**
 * Shared pieces of marks entry (Flow 15b-1): the request context, locks and errors, the settings, the open rows, sheets and their columns, the roll list of
 * a sheet (MC3), the owner (MC2), the state of a sheet worked out from its values (MC5, MC21), who may do what with one sheet, the repeat key of a write and
 * the history line. Nothing here is stored that can be worked out: owner, status, counts and flags are derived at every read.
 */

export interface MarksX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: MarksAccess;
  now: number;
  today: string;
  /** The school lock (archived, suspended, subscription ended) when nothing can be written, else null. A Read-only billing school keeps marks entry (R17). */
  lock: { code: string; message: string } | null;
}

export function marksLock(db: MockDb, school: SchoolRecord, now: number): MarksX['lock'] {
  if (school.status === 'archived') return { code: 'SCHOOL_ARCHIVED', message: ARCHIVED_BANNER };
  if (school.status === 'suspended') return { code: 'SCHOOL_SUSPENDED', message: 'This school is suspended. Contact Campusly support.' };
  if (stateOf(db, school, now) === 'blocked') return { code: 'PAYMENT_NEEDED', message: "This school's subscription has ended. An Owner can pay from Subscription and billing." };
  return null;
}

/** One error of the table in `MARKS_ERRORS`, with optional `fields` and `details`. */
export function err(code: MarksErrorCode, o: { message?: string; fields?: Record<string, string>; details?: Record<string, unknown> } = {}): HttpError {
  const e = MARKS_ERRORS[code];
  return fail(e.status, code, o.message ?? e.message, o.fields, o.details);
}

export const denied = (): HttpError => forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);

export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/* ---------- settings ---------- */

export const marksSettingsOf = (db: MockDb, schoolId: string): MarksSettingsValues => ({ ...MARKS_SETTINGS_DEFAULTS, ...(db.marksSettings.find((r) => r.schoolId === schoolId)?.values ?? {}) });

/* ---------- time ---------- */

export const timeOf = (at: number): string => new Date(at + IST_MS).toISOString().slice(11, 16);
export const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export { dayOf };

/* ---------- names ---------- */

export const personById = (db: MockDb, personId: string | null | undefined): PersonRecord | undefined => (personId ? db.people.find((p) => p.id === personId) : undefined);
export const nameOfPerson = (db: MockDb, personId: string | null | undefined): string => personById(db, personId)?.name ?? '';
export const staffById = (db: MockDb, staffId: string | null | undefined): StaffRecord | undefined => (staffId ? db.staff.find((s) => s.id === staffId) : undefined);
export const studentName = (st: StudentRecord): string => fullName(st);

/** A message to one person: it lands in the outbox like the other demo staff messages. */
export const tellPerson = (db: MockDb, personId: string | null | undefined, text: string): boolean => {
  const p = personById(db, personId);
  if (!p || !p.mobile) return false;
  tellStaff(p, text);
  return true;
};

/* ---------- exams, classes, opening ---------- */

export const examOf = (db: MockDb, schoolId: string, examId: string | undefined): ExamRecord | undefined => examById(db, schoolId, examId);
export const isInternal = (e: ExamRecord): boolean => e.type === 'internal_assessment';
export const classOf = (db: MockDb, classId: string): ClassRecord | undefined => db.classes.find((c) => c.id === classId);
export const classLabelOf = (db: MockDb, c: ClassRecord): string => classLabel(c, classesOfYear(db, c.schoolId, c.yearId));
export const classLabelById = (db: MockDb, classId: string): string => {
  const c = classOf(db, classId);
  return c ? classLabelOf(db, c) : '';
};
export const yearOfExam = (db: MockDb, e: ExamRecord) => db.academicYears.find((y) => y.id === e.yearId);
export const yearIsEditable = (db: MockDb, e: ExamRecord): boolean => {
  const y = yearOfExam(db, e);
  return !!y && yearEditable(y);
};

/** The papers that take marks (not the grade-only ones). */
export const marksPapers = (e: ExamRecord): ExamPaperRecord[] => e.papers.filter((p) => p.kind === 'marks');
/** The classes of the exam that have at least one marks paper, in class order. */
export function marksClassIds(db: MockDb, e: ExamRecord): string[] {
  const ids = [...new Set(marksPapers(e).map((p) => p.classId))];
  return ids.sort((a, b) => classIndex(classOf(db, a)?.key ?? '1') - classIndex(classOf(db, b)?.key ?? '1'));
}

/** The last dated marks paper of a class, or null (an Internal assessment has no dates). */
export function lastPaperDate(e: ExamRecord, classId: string): string | null {
  const dates = marksPapers(e).filter((p) => p.classId === classId && !!p.date).map((p) => p.date as string);
  return dates.length > 0 ? dates.sort()[dates.length - 1] ?? null : null;
}
/** A class still has a paper to come: the last paper date is today or later (M1). An Internal assessment never has. */
export const papersToCome = (e: ExamRecord, classId: string, today: string): boolean => {
  if (isInternal(e)) return false;
  const last = lastPaperDate(e, classId);
  return last !== null && last >= today;
};
/** The last dated paper over all classes of the exam. */
export function lastPaperDateOf(e: ExamRecord): string | null {
  const dates = marksPapers(e).filter((p) => !!p.date).map((p) => p.date as string).sort();
  return dates.length > 0 ? (dates[dates.length - 1] ?? null) : null;
}

export const opensOf = (db: MockDb, examId: string): MarkOpenRecord[] => db.markOpens.filter((o) => o.examId === examId);
export const openOf = (db: MockDb, examId: string, classId: string): MarkOpenRecord | undefined => db.markOpens.find((o) => o.examId === examId && o.classId === classId);

/** The active lock of a class of the exam (15b-2, D18), or undefined. A lock stays active until it is unlocked; a later lock is a new row. */
export const classLockOf = (db: MockDb, examId: string, classId: string): MarkLockRecord | undefined => db.markLocks.find((l) => l.examId === examId && l.classId === classId && l.unlockedAt === undefined);
/** The class is locked: by its lock row, or because the whole exam carries the stage `locked` or `published`. */
export const classIsLocked = (db: MockDb, e: ExamRecord, classId: string): boolean => !!classLockOf(db, e.id, classId) || e.stage === 'locked' || e.stage === 'published';

/** Where marks entry stands for the exam: not open, open for some classes, open for every class that has a marks paper, locked when every class is locked. */
export function entryStateOf(db: MockDb, e: ExamRecord): MarksEntryState {
  const classes = marksClassIds(db, e);
  const open = classes.filter((c) => !!openOf(db, e.id, c)).length;
  if (open === 0) return 'not_open';
  if (open >= classes.length && classes.every((c) => classIsLocked(db, e, c))) return 'locked';
  return open >= classes.length ? 'open' : 'partly_open';
}

/** Why a class of the exam cannot open (not the setup, which is exam wide), or null. */
export function classOpenBlock(db: MockDb, e: ExamRecord, classId: string): string | null {
  const label = classLabelById(db, classId);
  if (!marksPapers(e).some((p) => p.classId === classId)) return `${label} has no papers.`;
  if (!isInternal(e) && lastPaperDate(e, classId) === null) return `${label} has no dated paper yet.`;
  return null;
}

/* ---------- sheets and their columns ---------- */

export const sheetById = (db: MockDb, schoolId: string, sheetId: string | undefined): MarkSheetRecord | undefined => db.markSheets.find((s) => s.id === sheetId && s.schoolId === schoolId);
export const sheetsOfExam = (db: MockDb, examId: string): MarkSheetRecord[] => db.markSheets.filter((s) => s.examId === examId);

const PART_ORDER: Record<MarkSheetPart, number> = { whole: 0, theory: 1, practical: 2 };
export const partOrder = (p: MarkSheetPart): number => PART_ORDER[p];

/** The parts a paper is entered by: the distinct `enteredBy` of its components, or whole for a paper with none (MC1). */
export function partsOfPaper(p: ExamPaperRecord): MarkSheetPart[] {
  if (p.components.length === 0) return ['whole'];
  const set = new Set(p.components.map((c) => c.enteredBy));
  return COMPONENT_ENTERED_BY.filter((x) => set.has(x));
}

/** The columns of one sheet: the components of the paper entered by the part, or one implicit "Total" (R10). */
export function sheetComponents(e: ExamRecord, p: ExamPaperRecord, part: MarkSheetPart): MarkComponentDto[] {
  const short = isInternal(e);
  if (p.components.length === 0) return part === 'whole' ? [{ id: `${p.id}_total`, name: IMPLICIT_COMPONENT_NAME, max: p.max, order: 0, short }] : [];
  return p.components
    .filter((c) => c.enteredBy === part)
    .sort((a, b) => a.order - b.order)
    .map((c) => ({ id: c.id, name: c.name, max: c.max, order: c.order, short }));
}

export interface SheetSpec {
  classId: string;
  divisionId: string;
  paper: ExamPaperRecord;
  part: MarkSheetPart;
}

/**
 * The sheets a class of an exam has (MC1): one per division, marks paper and part. A paper with a stream goes to the divisions of that stream; a
 * division whose override says no periods of the subject has no sheet for it.
 */
export function planSheets(db: MockDb, e: ExamRecord, classId: string): SheetSpec[] {
  const divisions = db.divisions.filter((d) => d.classId === classId && d.yearId === e.yearId).sort((a, b) => a.name.localeCompare(b.name));
  const out: SheetSpec[] = [];
  for (const paper of marksPapers(e).filter((p) => p.classId === classId)) {
    for (const part of partsOfPaper(paper)) {
      for (const d of divisions) {
        if (paper.stream !== '' && (d.stream ?? '') !== paper.stream) continue;
        if (db.divisionOverrides.some((o) => o.divisionId === d.id && o.subjectId === paper.subjectId && o.periods === 0)) continue;
        out.push({ classId, divisionId: d.id, paper, part });
      }
    }
  }
  return out;
}

export const sheetOfSpec = (db: MockDb, e: ExamRecord, spec: SheetSpec): MarkSheetRecord | undefined =>
  db.markSheets.find((s) => s.examId === e.id && s.divisionId === spec.divisionId && s.paperId === spec.paper.id && s.part === spec.part);

export const paperOfSheet =(e: ExamRecord, s: MarkSheetRecord): ExamPaperRecord | undefined => e.papers.find((p) => p.id === s.paperId);
export const subjectNameOf = (db: MockDb, subjectId: string): string => db.subjects.find((x) => x.id === subjectId)?.name ?? '';
export const divisionLabel = (db: MockDb, divisionId: string): string => divisionLabelOf(db, divisionId) ?? '';

/** "7-B Mathematics", or "7-B Science (Theory)" when the sheet is one part of a paper. */
export function sheetLabel(db: MockDb, s: Pick<MarkSheetRecord, 'divisionId' | 'subjectId' | 'part'>, withPart = true): string {
  const base = `${divisionLabel(db, s.divisionId)} ${subjectNameOf(db, s.subjectId)}`;
  return withPart && s.part !== 'whole' ? `${base} (${MARK_SHEET_PART_LABELS[s.part]})` : base;
}

export const cellOf = (s: MarkSheetRecord, studentId: string, componentId: string): MarkValue => s.values[studentId]?.[componentId]?.[0] ?? null;

/* ---------- the owner (MC2) ---------- */

export interface OwnerInfo {
  staffId: string | null;
  personId: string | null;
  name: string | null;
}
const NO_OWNER: OwnerInfo = { staffId: null, personId: null, name: null };

/**
 * The teacher allocated today to the division, subject and part; a division with no row for that part but a whole-subject row gives the whole-subject
 * teacher (MD8). A `whole` sheet of a division that has only theory and practical rows has no owner. A staff member who left is not an owner.
 */
export function ownerOf(db: MockDb, s: Pick<MarkSheetRecord, 'divisionId' | 'subjectId' | 'part'>, today: string): OwnerInfo {
  const rows = allocationsOn(db, s.divisionId, s.subjectId, today);
  const row = rows.find((r) => r.part === s.part) ?? (s.part !== 'whole' ? rows.find((r) => r.part === 'whole') : undefined);
  const st = row ? db.staff.find((x) => x.id === row.staffId) : undefined;
  if (!st || st.status === 'left') return NO_OWNER;
  return { staffId: st.id, personId: st.personId, name: staffName(db, st) };
}

/* ---------- the roll list of a sheet (MC3) ---------- */

export interface RosterIndex {
  byDivision: Map<string, EnrolmentRecord[]>;
  students: Map<string, StudentRecord>;
}

export function rosterIndex(db: MockDb, yearId: string): RosterIndex {
  const byDivision = new Map<string, EnrolmentRecord[]>();
  for (const en of db.enrolments) {
    if (en.yearId !== yearId) continue;
    const ids = new Set<string>();
    if (en.divisionId) ids.add(en.divisionId);
    for (const sp of en.divisions) if (sp.divisionId) ids.add(sp.divisionId);
    for (const d of ids) {
      const list = byDivision.get(d);
      if (list) list.push(en);
      else byDivision.set(d, [en]);
    }
  }
  return { byDivision, students: new Map(db.students.map((s) => [s.id, s])) };
}

export interface RosterRow {
  student: StudentRecord;
  roll: number | null;
  kind: 'regular' | 'joiner' | 'leaver';
  /** Leaver: the day the student left this division. */
  leftOn: string | null;
  /** Joiner: the day the student joined this division. */
  joinedOn: string | null;
  movedNote: string | null;
}

const spellStart = (st: StudentRecord, from: string): string => (st.joinedOn > from ? st.joinedOn : from);

/** The roll day of an exam in a class: its first date, else the first paper date, else the day marks entry opened for the class (MC3). */
export function rosterDayOf(db: MockDb, e: ExamRecord, classId: string, today: string): string {
  const dates = marksPapers(e).filter((p) => !!p.date).map((p) => p.date as string).sort();
  return e.from ?? dates[0] ?? openOf(db, e.id, classId)?.openedOn ?? today;
}

/** Does the student take the subject (an elective: the choice of its group holds it)? */
function takesSubject(db: MockDb, s: MarkSheetRecord, paper: ExamPaperRecord | undefined, studentId: string): boolean {
  const groups = db.electiveGroups.filter((g) => g.yearId === s.yearId && g.classId === s.classId && g.stream === (paper?.stream ?? '') && g.subjectIds.includes(s.subjectId));
  if (groups.length === 0) return true;
  return db.subjectChoices.some((c) => c.studentId === studentId && c.yearId === s.yearId && groups.some((g) => g.id === c.groupId) && c.subjectIds.includes(s.subjectId));
}

export function rosterRows(db: MockDb, e: ExamRecord, s: MarkSheetRecord, idx: RosterIndex, today: string): RosterRow[] {
  const day = rosterDayOf(db, e, s.classId, today);
  const paper = paperOfSheet(e, s);
  const here = divisionLabel(db, s.divisionId);
  const out: RosterRow[] = [];
  for (const en of idx.byDivision.get(s.divisionId) ?? []) {
    const st = idx.students.get(en.studentId);
    if (!st) continue;
    const onRoster = en.divisions.some((sp) => sp.divisionId === s.divisionId && spellStart(st, sp.from) <= day && (!sp.to || sp.to >= day)) && (!en.to || en.to >= day);
    const placed = en.divisionId === s.divisionId && (en.status === 'active' || en.status === 'detained');
    if (!onRoster && !placed) continue;
    if (!takesSubject(db, s, paper, st.id)) continue;
    const mine = en.divisions.filter((sp) => sp.divisionId === s.divisionId);
    const lastHere = mine[mine.length - 1];
    let kind: RosterRow['kind'] = 'regular';
    let leftOn: string | null = null;
    let joinedOn: string | null = null;
    let movedNote: string | null = null;
    if (onRoster && !placed) {
      kind = 'leaver';
      const moved = en.divisionId && en.divisionId !== s.divisionId && (en.status === 'active' || en.status === 'detained');
      leftOn = moved && lastHere?.to ? addDays(lastHere.to, 1) : (en.to ?? lastHere?.to ?? st.statusDate ?? today);
      if (moved) movedNote = MARKS_TEXTS.movedNote(here, divisionLabel(db, en.divisionId as string));
    } else if (!onRoster && placed) {
      kind = 'joiner';
      joinedOn = lastHere ? spellStart(st, lastHere.from) : st.joinedOn;
      const idxHere = lastHere ? en.divisions.indexOf(lastHere) : -1;
      const before = idxHere > 0 ? en.divisions[idxHere - 1] : undefined;
      if (before?.divisionId && before.divisionId !== s.divisionId) movedNote = MARKS_TEXTS.movedNote(divisionLabel(db, before.divisionId), here);
    }
    out.push({ student: st, roll: en.roll ?? null, kind, leftOn, joinedOn, movedNote });
  }
  const rank = (r: RosterRow): number => (r.kind === 'leaver' ? 1 : 0);
  return out.sort((a, b) => rank(a) - rank(b) || (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.student.admissionNo.localeCompare(b.student.admissionNo));
}

/* ---------- the state of a sheet, worked out from its values (MC5, MC20, MC21) ---------- */

export interface SheetState {
  comps: MarkComponentDto[];
  sheetMax: number;
  rows: RosterRow[];
  /** Students counted: everyone but the ones who left. */
  counted: RosterRow[];
  students: number;
  /** Students whose every component has a value. */
  entered: number;
  anyValue: boolean;
  anyAboveMax: boolean;
  totals: Map<string, MarkPaperTotal>;
  status: MarkSheetStatus;
  /** A sheet with no student is done for the class button and the exam list (MC4, MD18). */
  done: boolean;
  passPercent: number | null;
}

export function passPercentOf(db: MockDb, e: ExamRecord): number | null {
  return marksSchemeOf(db, e.schoolId, e.yearId, e.groupId)?.passMark ?? null;
}

export function sheetState(db: MockDb, e: ExamRecord, s: MarkSheetRecord, idx: RosterIndex, today: string): SheetState {
  const paper = paperOfSheet(e, s);
  const comps = paper ? sheetComponents(e, paper, s.part) : [];
  const rows = rosterRows(db, e, s, idx, today);
  const counted = rows.filter((r) => r.kind !== 'leaver');
  const totals = new Map<string, MarkPaperTotal>();
  let entered = 0;
  let anyAboveMax = false;
  for (const r of rows) {
    const cells = comps.map((c) => ({ value: cellOf(s, r.student.id, c.id), max: c.max }));
    totals.set(r.student.id, computePaperTotal(cells));
    if (r.kind === 'leaver') continue;
    if (comps.length > 0 && cells.every((c) => c.value !== null)) entered += 1;
    if (cells.some((c, i) => typeof c.value === 'number' && c.value > (comps[i]?.max ?? 0))) anyAboveMax = true;
  }
  const anyValue = Object.values(s.values).some((cols) => Object.values(cols).some((cell) => cell[0] !== null));
  const status = sheetStatusOf({ anyValue, submitted: s.submitted, sentBack: s.sentBackAt !== undefined && !s.submitted, locked: classIsLocked(db, e, s.classId) });
  return {
    comps,
    sheetMax: comps.reduce((sum, c) => sum + c.max, 0),
    rows,
    counted,
    students: counted.length,
    entered,
    anyValue,
    anyAboveMax,
    totals,
    status,
    done: counted.length === 0 || status === 'submitted' || status === 'locked',
    passPercent: passPercentOf(db, e),
  };
}

/** The Check flag of a sheet, or null (MC21). */
export function flagOf(st: SheetState, settings: MarksSettingsValues): MarksFlagDto | null {
  const reasons = sheetFlags({
    students: st.students,
    entered: st.entered,
    totals: st.counted.map((r) => st.totals.get(r.student.id) as MarkPaperTotal),
    sheetMax: st.sheetMax,
    passPercent: st.passPercent,
    flagBelowPercent: settings.flagBelowPercent,
    anyAboveMax: st.anyAboveMax,
  });
  return reasons.length === 0 ? null : { reasons, texts: sheetFlagTexts(reasons, settings.flagBelowPercent) };
}

/** `{ done, of }` over the open classes of the exam for the 15a exam list (MC22); null while no class is open. */
export function marksCountsFor(db: MockDb, examId: string): { done: number; of: number } | null {
  const e = db.exams.find((v) => v.id === examId);
  if (!e) return null;
  const opens = opensOf(db, examId);
  if (opens.length === 0) return null;
  const idx = rosterIndex(db, e.yearId);
  const today = dayOf(Date.now());
  let done = 0;
  let of = 0;
  for (const s of sheetsOfExam(db, examId)) {
    if (!opens.some((o) => o.classId === s.classId)) continue;
    of += 1;
    if (sheetState(db, e, s, idx, today).done) done += 1;
  }
  return { done, of };
}

/* ---------- who may do what with one sheet ---------- */

export interface SheetRole {
  owner: OwnerInfo;
  /** The caller is the owner (the teacher). */
  isOwner: boolean;
  /** The caller is exam cell for the sheet's group. */
  cell: boolean;
  /** The caller is class teacher or co-class teacher of the division. */
  classTeacher: boolean;
  /** The caller may open the grid (read only or not). */
  sees: boolean;
  /** The caller may type, save and submit: the owner, or the exam cell for any sheet of its scope. */
  writes: boolean;
}

export function roleOnSheet(x: MarksX, e: ExamRecord, s: MarkSheetRecord): SheetRole {
  const owner = ownerOf(x.db, s, x.today);
  const isOwner = !!x.acc.staffId && owner.staffId === x.acc.staffId;
  const cell = cellCovers(x.acc, e.groupId);
  const classTeacher = x.acc.ownDivisions.has(s.divisionId);
  return { owner, isOwner, cell, classTeacher, sees: isOwner || cell || classTeacher, writes: isOwner || cell };
}

/** The sentence for a write that cannot happen now (locked school, closed year, locked exam, class not open), or null. */
export function writeBlockReason(x: MarksX, e: ExamRecord, classId: string): { code: MarksErrorCode | string; message: string } | null {
  if (x.lock) return { code: x.lock.code, message: x.lock.message };
  const y = yearOfExam(x.db, e);
  if (y && !yearEditable(y)) return { code: 'YEAR_CLOSED', message: MARKS_TEXTS.closedYear };
  if (classIsLocked(x.db, e, classId)) return { code: 'EXAM_LOCKED', message: MARKS_TEXTS.lockedSheet };
  if (!openOf(x.db, e.id, classId)) return { code: 'NOT_OPEN', message: MARKS_TEXTS.notOpen };
  return null;
}

export function needWritable(x: MarksX, e: ExamRecord, classId: string): void {
  const b = writeBlockReason(x, e, classId);
  if (!b) return;
  if (b.code === 'YEAR_CLOSED' || b.code === 'EXAM_LOCKED' || b.code === 'NOT_OPEN') throw err(b.code, { message: b.message });
  throw forbidden(b.code, b.message);
}

/* ---------- repeats ---------- */

const REQUEST_KEEP = 400;
export const requestKey = (kind: string, scope: string, requestId: string): string => `${kind}|${scope}|${requestId}`;

export function priorAnswer<T>(db: MockDb, schoolId: string, key: string): T | null {
  const r = db.markRequests.find((v) => v.key === key && v.schoolId === schoolId);
  return r ? (r.answer as T) : null;
}

export function rememberAnswer(db: MockDb, schoolId: string, key: string, answer: unknown, now: number): void {
  db.markRequests.push({ key, schoolId, at: now, answer: JSON.parse(JSON.stringify(answer)) });
  if (db.markRequests.length > REQUEST_KEEP) db.markRequests.splice(0, db.markRequests.length - REQUEST_KEEP);
}

export function validRequestId(raw: unknown): string {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (v.length < 1 || v.length > 80) throw fail(400, 'VALIDATION_ERROR', MARKS_ERRORS.VALIDATION_ERROR.message, { clientRequestId: 'Send a request id.' });
  return v;
}

/* ---------- history ---------- */

export function addHistory(
  x: MarksX,
  s: MarkSheetRecord,
  h: Pick<MarkHistoryRecord, 'action' | 'summary'> & Partial<Pick<MarkHistoryRecord, 'cells' | 'changed' | 'note' | 'onBehalfOf'>>,
): MarkHistoryRecord {
  const rec: MarkHistoryRecord = {
    id: id('mkh'),
    schoolId: s.schoolId,
    sheetId: s.id,
    at: x.now,
    byPersonId: x.person.id,
    byName: x.person.name,
    onBehalfOf: h.onBehalfOf ?? null,
    action: h.action,
    summary: h.summary,
    cells: h.cells ?? [],
    changed: h.changed ?? h.cells?.length ?? 0,
    note: h.note ?? null,
    version: s.version,
    revision: s.revision,
  };
  x.db.markHistory.push(rec);
  return rec;
}
