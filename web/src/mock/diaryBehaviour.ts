import type { DiaryExportDto } from '@/api/dto/diary';
import type {
  BehaviourDivisionRowDto,
  BehaviourLogDto,
  BehaviourMonthRowDto,
  BehaviourNoteDto,
  BehaviourStudentRowDto,
  StudentBehaviourDto,
} from '@/api/dto/diaryBehaviour';
import { classNumberOf } from '@/domain/diary';
import {
  behaviourConcerns,
  behaviourOf,
  checkPeriod,
  isRepeated,
  LOG_OFF_TEXT,
  monthOfDay,
  monthsBetween,
  monthTitle,
  mostAppreciated,
  NOT_ALLOWED_TEXT,
  STAFF_ONLY,
  tallyByStudent,
  totalsOf,
  windowOf,
  type BehaviourFact,
  type BehaviourSummary,
  type BehaviourWindow,
  type RankRow,
} from '@/domain/behaviour';
import { CLASS_LABELS, scopeLabel, type LeaderScope } from '@/domain/school';
import { classOf, divisionsOfYear, labelOf } from './attendanceService';
import type { AcademicYearRecord, DivisionRecord, MockDb, StudentRecord } from './db';
import { isLeader, isTeacher, isTrustee } from './diaryAccess';
import { diaryRulesOf, nameOfStudent, type DiaryX } from './diaryHomeworkService';
import { TRUSTEE_NO_NOTES, canExportNotes, isPrincipal, isVice, seesPoints } from './diaryNotesAccess';
import { divisionById, istDay } from './diaryNotesCore';
import { viewYear } from './diaryNotesViews';
import { badRequest, forbidden, notFound } from './http';
import { logEvent } from './services';
import { enrolmentOf } from './studentService';

/**
 * Flow 14b-III server side of the behaviour log (b20) and of `behaviourOf` for other flows. The points are never stored: every figure is worked
 * out from the Sent notes when read (D4, A8). Who may read: the class teacher and co-class teacher of the division, a Coordinator or Section
 * Head in scope, the Vice Principal and the Principal; never the Administrative Officer, a Trustee or a parent (BL2). When the Principal
 * switches the log off nobody reads it and no student page shows points (Q10). A child out of the caller's scope is 404, a role that
 * may not open the log is 403 `NOT_ALLOWED`, the log switched off is 403 `LOG_OFF`.
 */

export const NO_EXPORT = 'Only the Principal and the coordinators can download the log.';
const NO_DIVISION_SCOPE = 'This division is not in your scope.';

/* ---------- who may open it ---------- */

/** The roles that may read the behaviour log at all (the switch is checked separately). */
export function mayOpenLog(x: DiaryX): boolean {
  const { acc } = x;
  if (isTrustee(acc)) return false;
  return isPrincipal(acc) || isVice(acc) || isLeader(acc) || (isTeacher(acc) && acc.ownDivisions.size > 0);
}

export const logIsOn = (db: MockDb, schoolId: string): boolean => diaryRulesOf(db, schoolId).behaviourLogOn;

/** 403 `NOT_ALLOWED` for a role that may not read it (the Trustee in the notes' own words), then 403 `LOG_OFF` when the Principal switched it off. */
export function requireLog(x: DiaryX): void {
  if (isTrustee(x.acc)) throw forbidden('NOT_ALLOWED', TRUSTEE_NO_NOTES);
  if (!mayOpenLog(x)) throw forbidden('NOT_ALLOWED', NOT_ALLOWED_TEXT);
  if (!logIsOn(x.db, x.school.id)) throw forbidden('LOG_OFF', LOG_OFF_TEXT);
}

/** The `behaviour` flag of the notes overview: may open the log and the log is on. */
export const canOpenLog = (x: DiaryX): boolean => mayOpenLog(x) && logIsOn(x.db, x.school.id);

/* ---------- facts ---------- */

/** Every note of the year as a fact (day = the day it was sent, else the day it was written). Only Sent ones give points. */
export function behaviourFacts(db: MockDb, schoolId: string, yearId: string, studentId?: string): BehaviourFact[] {
  const out: BehaviourFact[] = [];
  for (const n of db.notes) {
    if (n.schoolId !== schoolId || n.yearId !== yearId || (studentId && n.studentId !== studentId)) continue;
    out.push({ noteId: n.id, studentId: n.studentId, yearId: n.yearId, category: n.category, status: n.status, day: istDay(n.sentAt ?? n.createdAt) });
  }
  return out;
}

const termOf = (year: AcademicYearRecord, termId: string | undefined) => (termId ? year.terms.find((t) => t.id === termId) : undefined);

const periodLabelOf = (year: AcademicYearRecord, termId: string | undefined, month: string | undefined): string => (month ? monthTitle(month) : (termOf(year, termId)?.name ?? `Whole year ${year.name}`));

/**
 * The hook of the report card remarks screen (BL4, Flow 15): points and the Sent notes of one student in a year or one term, without note
 * text. Null when the school switched the log off (the caller then shows no points), or the student has no such year. Access is the
 * caller's business: the HTTP route checks `seesPoints`.
 */
export interface StudentBehaviour extends Omit<BehaviourSummary, 'notes'> {
  termId: string | null;
  notes: (BehaviourSummary['notes'][number] & { writerName: string })[];
}

export function behaviourOfStudent(db: MockDb, schoolId: string, studentId: string, yearId: string, termId?: string): StudentBehaviour | null {
  if (!logIsOn(db, schoolId)) return null;
  const year = db.academicYears.find((y) => y.id === yearId && y.schoolId === schoolId);
  if (!year) return null;
  const term = termOf(year, termId);
  const summary = behaviourOf(behaviourFacts(db, schoolId, yearId, studentId), studentId, yearId, windowOf({ term }));
  const writers = new Map(db.notes.map((n) => [n.id, n.writerName] as const));
  return { ...summary, termId: term?.id ?? null, notes: summary.notes.map((f) => ({ ...f, writerName: writers.get(f.noteId) ?? '' })) };
}

/* ---------- the scope ---------- */

interface Scope {
  year: AcademicYearRecord;
  /** Divisions the caller reads, narrowed by the class or division filter. */
  divisions: DivisionRecord[];
  /** Divisions the caller reads before any filter (for the filter lists). */
  all: DivisionRecord[];
  /** The division a child is in now, for the children of the scope. */
  divisionOfStudent: Map<string, DivisionRecord>;
}

function yearOf(x: DiaryX, yearId: string | undefined): AcademicYearRecord {
  const { db, school } = x;
  const year = yearId ? db.academicYears.find((y) => y.id === yearId && y.schoolId === school.id) : viewYear(db, school.id);
  if (!year) throw notFound('This academic year was not found.');
  return year;
}

function scopeOf(x: DiaryX, year: AcademicYearRecord, q: { classId?: string | undefined; divisionId?: string | undefined }): Scope {
  const { db, school, acc } = x;
  const all = divisionsOfYear(db, school.id, year.id).filter((d) => seesPoints(db, acc, d));
  if (q.divisionId) {
    const d = divisionById(db, q.divisionId);
    if (!d || d.schoolId !== school.id || d.yearId !== year.id) throw notFound('This division was not found.');
    if (!all.some((v) => v.id === d.id)) throw forbidden('NOT_ALLOWED', NO_DIVISION_SCOPE);
  }
  if (q.classId && !db.classes.some((c) => c.id === q.classId && c.schoolId === school.id && c.yearId === year.id)) throw notFound('This class was not found.');
  const divisions = all.filter((d) => (!q.classId || d.classId === q.classId) && (!q.divisionId || d.id === q.divisionId));
  const inScope = new Set(divisions.map((d) => d.id));
  const divisionOfStudent = new Map<string, DivisionRecord>();
  for (const e of db.enrolments) {
    if (e.schoolId !== school.id || e.yearId !== year.id || !e.divisionId || !inScope.has(e.divisionId)) continue;
    const d = divisions.find((v) => v.id === e.divisionId);
    if (d) divisionOfStudent.set(e.studentId, d);
  }
  return { year, divisions, all, divisionOfStudent };
}

/* ---------- the log (b20) ---------- */

export interface LogQuery {
  yearId?: string | undefined;
  classId?: string | undefined;
  divisionId?: string | undefined;
  termId?: string | undefined;
  month?: string | undefined;
}

function checkQuery(year: AcademicYearRecord, q: LogQuery): void {
  const fields = checkPeriod(q, year.terms.map((t) => t.id));
  const first = Object.values(fields)[0];
  if (first) throw badRequest('VALIDATION_ERROR', first, fields);
}

function rowOf(db: MockDb, year: AcademicYearRecord, st: StudentRecord, d: DivisionRecord | undefined, t: { appreciation: number; behaviour: number; points: number }): BehaviourStudentRowDto {
  return {
    studentId: st.id,
    studentName: nameOfStudent(st),
    divisionLabel: d ? labelOf(db, d) : '',
    roll: enrolmentOf(db, st.id, year.id)?.roll ?? null,
    appreciation: t.appreciation,
    behaviour: t.behaviour,
    points: t.points,
    repeated: isRepeated(t.behaviour),
  };
}

const sortRows = (a: BehaviourStudentRowDto, b: BehaviourStudentRowDto): number => a.divisionLabel.localeCompare(b.divisionLabel, 'en', { numeric: true }) || (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.studentName.localeCompare(b.studentName, 'en');

/** The students of the scope with at least one counted note in the window, as rows (not cut to ten). */
function studentRows(x: DiaryX, scope: Scope, facts: readonly BehaviourFact[], window: BehaviourWindow | undefined): BehaviourStudentRowDto[] {
  const { db } = x;
  const totals = tallyByStudent(facts.filter((f) => scope.divisionOfStudent.has(f.studentId)), window);
  const rows: BehaviourStudentRowDto[] = [];
  for (const [studentId, t] of totals) {
    const st = db.students.find((s) => s.id === studentId);
    if (st) rows.push(rowOf(db, scope.year, st, scope.divisionOfStudent.get(studentId), t));
  }
  return rows.sort(sortRows);
}

const rankable = (r: BehaviourStudentRowDto): RankRow & BehaviourStudentRowDto => ({ ...r, name: r.studentName });

export function behaviourLogDto(x: DiaryX, q: LogQuery): BehaviourLogDto {
  const { db, school, acc } = x;
  requireLog(x);
  const year = yearOf(x, q.yearId);
  checkQuery(year, q);
  const scope = scopeOf(x, year, q);
  const facts = behaviourFacts(db, school.id, year.id).filter((f) => scope.divisionOfStudent.has(f.studentId));
  const window = windowOf({ month: q.month, term: termOf(year, q.termId) });
  const rows = studentRows(x, scope, facts, window);

  const appreciated = mostAppreciated(rows.map(rankable)).map(({ name: _name, ...r }) => r);
  const concerns = behaviourConcerns(rows.map(rankable)).map(({ name: _name, ...r }) => r);

  const inWindow = facts.filter((f) => f.status === 'sent' && (!window || ((!window.from || f.day >= window.from) && (!window.to || f.day <= window.to))));
  const sum = totalsOf(inWindow);

  const byDivision: BehaviourDivisionRowDto[] = scope.divisions
    .map((d) => {
      const kids = new Set([...scope.divisionOfStudent.entries()].filter(([, v]) => v.id === d.id).map(([id]) => id));
      const mine = inWindow.filter((f) => kids.has(f.studentId));
      const t = totalsOf(mine);
      return { divisionId: d.id, label: labelOf(db, d), ...t, students: new Set(mine.filter((f) => f.category === 'appreciation' || f.category === 'behaviour').map((f) => f.studentId)).size };
    })
    .filter((r) => r.appreciation + r.behaviour > 0);

  const today = x.today < year.end ? x.today : year.end;
  const monthList = today >= year.start ? monthsBetween(monthOfDay(year.start), monthOfDay(today)) : [];
  const sentFacts = facts.filter((f) => f.status === 'sent');
  const byMonth: BehaviourMonthRowDto[] = monthList.map((m) => ({ month: m, label: monthTitle(m), ...totalsOf(sentFacts.filter((f) => monthOfDay(f.day) === m)) }));

  const classes = [...new Map(scope.all.map((d) => [d.classId, classOf(db, d)?.key] as const)).entries()]
    .filter((e): e is [string, NonNullable<(typeof e)[1]>] => !!e[1])
    .map(([id, key]) => ({ id, label: CLASS_LABELS[key], n: classNumberOf(key) }))
    .sort((a, b) => a.n - b.n)
    .map(({ id, label }) => ({ id, label }));

  const exportOk = canExportNotes(acc);
  let scopeLine: string | null = null;
  if (isLeader(acc)) scopeLine = `Your scope: ${scopeLabel(acc.scope as LeaderScope)}`;
  else if (isTeacher(acc)) scopeLine = `${acc.ownDivisions.size === 1 ? 'Your division' : 'Your divisions'}: ${scope.all.map((d) => labelOf(db, d)).join(', ')}`;
  const years = db.academicYears
    .filter((y) => y.schoolId === school.id && y.status !== 'upcoming')
    .sort((a, b) => (a.start < b.start ? 1 : -1))
    .map((y) => ({ id: y.id, name: y.name, current: y.status === 'current' }));

  return {
    yearId: year.id,
    yearName: year.name,
    closed: year.status !== 'current',
    years,
    periodLabel: periodLabelOf(year, q.termId, q.month),
    filters: { classId: q.classId || null, divisionId: q.divisionId || null, termId: q.termId || null, month: q.month || null },
    classes,
    divisions: scope.all.map((d) => ({ id: d.id, label: labelOf(db, d), classId: d.classId })),
    terms: year.terms.map((t) => ({ id: t.id, name: t.name })),
    months: monthList.map((m) => ({ value: m, label: monthTitle(m) })),
    tiles: { appreciation: sum.appreciation, behaviour: sum.behaviour, net: sum.points, children: rows.length, recognised: rows.filter((r) => r.appreciation > 0).length, concerns: rows.filter((r) => r.behaviour > 0).length },
    mostAppreciated: appreciated,
    concerns,
    byDivision,
    byMonth,
    scopeLine,
    staffOnly: STAFF_ONLY,
    can: { export: exportOk },
    readOnlyReason: exportOk ? null : NO_EXPORT,
  };
}

/** The log as a file: one row per child with counted notes, counts and points only. No note text, no guardian, no phone number. */
export function behaviourCsv(x: DiaryX, q: LogQuery): DiaryExportDto {
  const { db, school, acc } = x;
  requireLog(x);
  if (!canExportNotes(acc)) throw forbidden('NOT_ALLOWED', NO_EXPORT);
  const year = yearOf(x, q.yearId);
  checkQuery(year, q);
  const scope = scopeOf(x, year, q);
  const facts = behaviourFacts(db, school.id, year.id);
  const rows = studentRows(x, scope, facts, windowOf({ month: q.month, term: termOf(year, q.termId) }));
  const period = periodLabelOf(year, q.termId, q.month);
  const cell = (v: string | number): string => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Student', 'Class', 'Appreciation notes', 'Behaviour notes', 'Points', 'Period'];
  const body = rows.map((r) => [r.studentName, r.divisionLabel, r.appreciation, r.behaviour, r.points, period]);
  logEvent('behaviour_log_exported', `${period} by ${x.person.name}`, x.person.id);
  const slug = (q.month ?? termOf(year, q.termId)?.id ?? year.name).replace(/[^A-Za-z0-9-]+/g, '-');
  return { fileName: `behaviour-log-${slug}.csv`, csv: [header, ...body].map((r) => r.map(cell).join(',')).join('\r\n') };
}

/* ---------- one student (the report card hook over HTTP) ---------- */

export function studentBehaviourDto(x: DiaryX, studentId: string, termId: string | undefined): StudentBehaviourDto {
  const { db, school, acc } = x;
  requireLog(x);
  const st = db.students.find((s) => s.id === studentId && s.schoolId === school.id);
  if (!st) throw notFound('This student was not found.');
  const year = viewYear(db, school.id);
  if (!year) throw notFound('This academic year was not found.');
  const en = enrolmentOf(db, st.id, year.id);
  const division = en?.divisionId ? divisionById(db, en.divisionId) : undefined;
  if (!seesPoints(db, acc, division)) throw notFound('This student was not found.');
  const fields = checkPeriod({ termId }, year.terms.map((t) => t.id));
  if (fields.termId) throw badRequest('VALIDATION_ERROR', fields.termId, fields);
  const r = behaviourOfStudent(db, school.id, st.id, year.id, termId);
  if (!r) throw forbidden('LOG_OFF', LOG_OFF_TEXT);
  const notes: BehaviourNoteDto[] = r.notes.map((n) => ({ noteId: n.noteId, category: n.category, day: n.day, point: n.point, writerName: n.writerName }));
  const facts = behaviourFacts(db, school.id, year.id, st.id);
  return {
    studentId: st.id,
    studentName: nameOfStudent(st),
    yearId: year.id,
    yearName: year.name,
    termId: r.termId,
    periodLabel: periodLabelOf(year, termId, undefined),
    appreciation: r.appreciation,
    behaviour: r.behaviour,
    points: r.points,
    byTerm: year.terms.map((t) => ({ termId: t.id, name: t.name, points: behaviourOf(facts, st.id, year.id, windowOf({ term: t })).points })),
    notes,
  };
}
