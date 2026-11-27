import { requestNo } from '@/domain/approvals';
import { shortDate } from '@/domain/calendar';
import { markText } from '@/domain/examGrading';
import { classIndex } from '@/domain/school';
import { fullName } from '@/domain/students';
import {
  RESULT_PUBLISHED_TYPES,
  RESULT_SETTINGS_DEFAULTS,
  RESULTS_ERRORS,
  RESULTS_TEXTS,
  recheckDueOn,
  resultOf,
  trendOf,
  type ResultFigures,
  type ResultPaperInput,
  type ResultSettingsValues,
  type ResultsErrorCode,
} from '@/domain/results';
import { id } from '@/lib/ids';
import type { ResultPublicationRecord } from './db';
import { schoolDates } from './attendanceService';
import type { ExamRecord, GuardianRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { fail, marksSchemeOf } from './examCore';
import { forbidden, type HttpError } from './http';
import { paperGroups, studentPapers } from './marksGrace';
import {
  classLabelById,
  classIsLocked,
  dayOf,
  divisionLabel,
  marksClassIds,
  rosterIndex,
  rosterRows,
  sheetsOfExam,
  subjectNameOf,
  timeOf,
  type RosterIndex,
  type RosterRow,
} from './marksCore';
import { MARKS_TEXTS } from '@/domain/marks';
import { pendingChangesOf, payloadOf } from './marksChange';
import { marksSettingsOf } from './marksCore';

/**
 * Shared pieces of Flow 15c-1 (results to parents): settings, the publication rows, the students of a division, the figures of a result worked out from the
 * locked marks on every read (RSD8), class figures, rank and trend. Nothing about marks is copied or stored: a change shows at once.
 */

/** What every service function of the results area receives besides its own inputs. */
export interface ResCtx {
  db: MockDb;
  school: SchoolRecord;
  now: number;
  today: string;
}

export const resultSettingsOf = (db: MockDb, schoolId: string): ResultSettingsValues => ({ ...RESULT_SETTINGS_DEFAULTS, ...(db.resultSettings.find((r) => r.schoolId === schoolId)?.values ?? {}) });

/** One error of the table in `RESULTS_ERRORS`, with optional `fields` and `details`. */
export function resErr(code: ResultsErrorCode, o: { message?: string; fields?: Record<string, string>; details?: Record<string, unknown> } = {}): HttpError {
  const e = RESULTS_ERRORS[code];
  return fail(e.status, code, o.message ?? e.message, o.fields, o.details);
}
export const resDenied = (message: string = RESULTS_TEXTS.denied): HttpError => forbidden('NOT_ALLOWED', message);

export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
export const whenText = (at: number): string => `${shortDate(dayOf(at))}, ${timeOf(at)}`;

/* ---------- publications ---------- */

export const pubOf = (db: MockDb, examId: string, divisionId: string): ResultPublicationRecord | undefined => db.resultPublications.find((p) => p.examId === examId && p.divisionId === divisionId);
export const pubById = (db: MockDb, schoolId: string, pid: string | undefined): ResultPublicationRecord | undefined => db.resultPublications.find((p) => p.id === pid && p.schoolId === schoolId);
export const pubsOfExam = (db: MockDb, examId: string): ResultPublicationRecord[] => db.resultPublications.filter((p) => p.examId === examId);
/** A family sees a Published result and the withdrawn message of a result that was published once. */
export const familyVisible = (p: ResultPublicationRecord): boolean => p.status === 'published' || (p.status === 'withdrawn' && p.version >= 1);

export function ensurePub(db: MockDb, e: ExamRecord, classId: string, divisionId: string): ResultPublicationRecord {
  const found = pubOf(db, e.id, divisionId);
  if (found) return found;
  const p: ResultPublicationRecord = {
    id: id('rpb'),
    schoolId: e.schoolId,
    yearId: e.yearId,
    examId: e.id,
    classId,
    divisionId,
    status: 'not_published',
    version: 0,
    students: 0,
    delivery: { app: 0, whatsapp: 0, sms: 0, held: 0, failed: 0, noReceiver: 0 },
  };
  db.resultPublications.push(p);
  return p;
}

export const isResultExam = (e: ExamRecord): boolean => RESULT_PUBLISHED_TYPES.includes(e.type);
export const termNameOf = (db: MockDb, e: ExamRecord): string => db.academicYears.flatMap((y) => y.terms).find((t) => t.id === e.termId)?.name ?? '';

/** Divisions of a class of the exam, in name order. */
export const divisionsOf = (db: MockDb, e: ExamRecord, classId: string) => db.divisions.filter((d) => d.classId === classId && d.yearId === e.yearId).sort((a, b) => a.name.localeCompare(b.name));

/** The numbers of the pending marks change requests of one division of an exam ("REQ-0245"). */
export const pendingNosOf = (db: MockDb, e: ExamRecord, classId: string, divisionId: string): string[] =>
  pendingChangesOf(db, e.id, classId)
    .filter((r) => payloadOf(r)?.divisionId === divisionId)
    .map((r) => requestNo(r.seq))
    .sort();

/* ---------- caches of one request ---------- */

export interface ResCache {
  idx: Map<string, RosterIndex>;
  div: Map<string, DivisionResult>;
  cls: Map<string, ClassResult>;
}
export const newCache = (): ResCache => ({ idx: new Map(), div: new Map(), cls: new Map() });
export const idxOf = (db: MockDb, yearId: string, cache: ResCache): RosterIndex => {
  let v = cache.idx.get(yearId);
  if (!v) {
    v = rosterIndex(db, yearId);
    cache.idx.set(yearId, v);
  }
  return v;
};

/* ---------- the students of a division at the exam ---------- */

export interface DivStudent {
  st: StudentRecord;
  roll: number | null;
  row: RosterRow;
}

const KIND_RANK: Record<RosterRow['kind'], number> = { regular: 0, leaver: 1, joiner: 2 };

/**
 * The students of a division for the exam: those on its sheets (a regular student, a joiner, and a leaver who moved to another division, with the note);
 * a student who left the school is not counted. A division with no sheet reads its enrolments.
 */
export function divisionStudents(db: MockDb, e: ExamRecord, divisionId: string, idx: RosterIndex, today: string): DivStudent[] {
  const sheets = sheetsOfExam(db, e.id).filter((s) => s.divisionId === divisionId);
  const byId = new Map<string, RosterRow>();
  for (const s of sheets) {
    for (const row of rosterRows(db, e, s, idx, today)) {
      if (row.kind === 'leaver' && row.movedNote === null) continue;
      const have = byId.get(row.student.id);
      if (!have || KIND_RANK[row.kind] < KIND_RANK[have.kind]) byId.set(row.student.id, row);
    }
  }
  if (sheets.length === 0) {
    for (const en of idx.byDivision.get(divisionId) ?? []) {
      const st = idx.students.get(en.studentId);
      if (!st || en.divisionId !== divisionId || (en.status !== 'active' && en.status !== 'detained')) continue;
      byId.set(st.id, { student: st, roll: en.roll ?? null, kind: 'regular', leftOn: null, joinedOn: null, movedNote: null });
    }
  }
  return [...byId.values()]
    .map((row) => ({ st: row.student, roll: row.roll, row }))
    .sort((a, b) => (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.st.admissionNo.localeCompare(b.st.admissionNo));
}

/** The division in which the student's marks of this exam sit (a moved student: the division of the exam), or null. */
export function studentDivisionOf(db: MockDb, e: ExamRecord, studentId: string, idx: RosterIndex, today: string): string | null {
  let fallback: string | null = null;
  for (const [divisionId, list] of idx.byDivision) {
    if (!list.some((en) => en.studentId === studentId)) continue;
    const d = db.divisions.find((v) => v.id === divisionId);
    if (!d || !e.classIds.includes(d.classId)) continue;
    const mine = divisionStudents(db, e, divisionId, idx, today).find((s) => s.st.id === studentId);
    if (!mine) continue;
    if (mine.row.kind !== 'joiner') return divisionId;
    fallback = fallback ?? divisionId;
  }
  return fallback;
}

/* ---------- the figures ---------- */

export interface PaperFig {
  subjectId: string;
  /** Grace marks given on the paper (never sent as a number). */
  grace: number;
  /** A mark of the paper was changed after the lock (15b). */
  corrected: boolean;
}

export interface StudentResult {
  st: StudentRecord;
  roll: number | null;
  row: RosterRow;
  figures: ResultFigures;
  papers: Map<string, PaperFig>;
}

export interface DivisionResult {
  divisionId: string;
  students: StudentResult[];
  byId: Map<string, StudentResult>;
  /** Subjects in the order of the exam papers. */
  subjectIds: string[];
}

export function scaleOf(db: MockDb, e: ExamRecord): { bands: NonNullable<ReturnType<typeof marksSchemeOf>>['bands']; passMark: number | null } {
  const s = marksSchemeOf(db, e.schoolId, e.yearId, e.groupId);
  return { bands: s?.bands ?? [], passMark: s?.passMark ?? null };
}

export function divisionResults(db: MockDb, e: ExamRecord, divisionId: string, today: string, cache: ResCache = newCache()): DivisionResult {
  const key = `${e.id}|${divisionId}`;
  const hit = cache.div.get(key);
  if (hit) return hit;
  const idx = idxOf(db, e.yearId, cache);
  const groups = paperGroups(db, e, divisionId);
  const sp = studentPapers(db, e, divisionId, idx, today, groups);
  const scale = scaleOf(db, e);
  const subjectIds: string[] = [];
  for (const g of groups) if (!subjectIds.includes(g.paper.subjectId)) subjectIds.push(g.paper.subjectId);
  const students = divisionStudents(db, e, divisionId, idx, today).map<StudentResult>((ds) => {
    const merged = new Map<string, ResultPaperInput>();
    const figs = new Map<string, PaperFig>();
    for (const p of sp.get(ds.st.id) ?? []) {
      const subjectId = p.group.paper.subjectId;
      const cells = p.group.comps.map((c, i) => ({ value: p.values[i] ?? null, max: c.max }));
      const grace = p.grace?.grace ?? 0;
      const have = merged.get(subjectId);
      if (have) merged.set(subjectId, { subjectId, cells: [...have.cells, ...cells], grace: have.grace + grace });
      else merged.set(subjectId, { subjectId, cells, grace });
      const f = figs.get(subjectId);
      figs.set(subjectId, { subjectId, grace: (f?.grace ?? 0) + grace, corrected: (f?.corrected ?? false) || p.corrected });
    }
    const ordered = subjectIds.map((s) => merged.get(s)).filter((v): v is ResultPaperInput => !!v);
    return { st: ds.st, roll: ds.roll, row: ds.row, figures: resultOf(ordered, scale), papers: figs };
  });
  const out: DivisionResult = { divisionId, students, byId: new Map(students.map((s) => [s.st.id, s])), subjectIds };
  cache.div.set(key, out);
  return out;
}

export interface ClassResult {
  classId: string;
  divisions: DivisionResult[];
  /** Students with an overall percent: the compared group of the privacy floor and the rank. */
  size: number;
  percents: Map<string, number>;
  /** Per subject, the totals of the students who have one (AB is zero, ML and EX are not counted). */
  totals: Map<string, number[]>;
}

export function classResults(db: MockDb, e: ExamRecord, classId: string, today: string, cache: ResCache = newCache()): ClassResult {
  const key = `${e.id}|${classId}`;
  const hit = cache.cls.get(key);
  if (hit) return hit;
  const divisions = divisionsOf(db, e, classId).map((d) => divisionResults(db, e, d.id, today, cache));
  const percents = new Map<string, number>();
  const totals = new Map<string, number[]>();
  for (const d of divisions) {
    for (const s of d.students) {
      if (s.figures.overallPercent !== null) percents.set(s.st.id, s.figures.overallPercent);
      for (const f of s.figures.subjects) {
        if (f.leftOut || f.total === null) continue;
        const list = totals.get(f.subjectId) ?? [];
        list.push(f.total);
        totals.set(f.subjectId, list);
      }
    }
  }
  const out: ClassResult = { classId, divisions, size: percents.size, percents, totals };
  cache.cls.set(key, out);
  return out;
}

/** Average of the overall percents of some students (AB counted as zero because it is in the overall percent); null when nobody has one. */
export function averagePercentOf(list: readonly StudentResult[]): number | null {
  const have = list.map((s) => s.figures.overallPercent).filter((p): p is number => p !== null);
  if (have.length === 0) return null;
  return Math.floor((have.reduce((a, b) => a + b, 0) / have.length) * 100 + 0.5 + 1e-9) / 100;
}

/* ---------- guardians ---------- */

export const guardiansOf = (db: MockDb, st: StudentRecord): GuardianRecord[] => db.guardians.filter((g) => g.familyId === st.familyId);
/** Guardians who can see results of the child: not limited (P12). */
export const seeingGuardians = (db: MockDb, st: StudentRecord): GuardianRecord[] => guardiansOf(db, st).filter((g) => !g.resultsBlocked);
/** Guardians who can be messaged about a result: receive messages, have a mobile, and are not limited. */
export const receivingGuardians = (db: MockDb, st: StudentRecord): GuardianRecord[] => seeingGuardians(db, st).filter((g) => g.receivesMessages && !!g.mobile);
export const guardianOfMobile = (db: MockDb, st: StudentRecord, mobile: string): GuardianRecord | undefined => (mobile ? guardiansOf(db, st).find((g) => g.mobile === mobile) : undefined);
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/* ---------- the clock of the re-check desk ---------- */

/** The day a request raised at `raisedAt` becomes overdue (the reply time in school working days). */
export function dueOnOf(db: MockDb, schoolId: string, yearId: string, raisedAt: number): string {
  const settings = resultSettingsOf(db, schoolId);
  const year = db.academicYears.find((y) => y.id === yearId);
  const working = (d: string): boolean => !year || schoolDates(db, year, d, d).length > 0;
  return recheckDueOn(dayOf(raisedAt), settings.recheckReplyDays, working);
}

/* ---------- small names ---------- */

export const studentFullName = (st: StudentRecord): string => fullName(st);
export const classLabelOfPub = (db: MockDb, p: ResultPublicationRecord): string => classLabelById(db, p.classId);
export const divisionLabelOfPub = (db: MockDb, p: ResultPublicationRecord): string => divisionLabel(db, p.divisionId);
export { classIsLocked, marksClassIds, marksSettingsOf, subjectNameOf, trendOf, markText, MARKS_TEXTS, classIndex };
