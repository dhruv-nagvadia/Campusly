import type { ExamClassDto, ExamGroupReadinessDto, ExamSetupReadyDto, ExamTermDto, ExamYearChoiceDto, ExamYearDto } from '@/api/dto/exams';
import { ARCHIVED_BANNER, CLASS_KEYS, CLASS_LABELS, classIndex, classSpan, classesOf, scopeCovers, type Board, type ClassKey, type LeaderScope } from '@/domain/school';
import { stateIsReadOnly } from '@/domain/billing';
import { IST_MS } from '@/domain/communication';
import {
  EXAM_GROUP_STARTERS,
  EXAM_SETTINGS_DEFAULTS,
  EXAM_TEXTS,
  type ExamSettingsValues,
  type ExamStatus,
  type ExamType,
  type FormulaKind,
  type SetupState,
} from '@/domain/exams';
import { id } from '@/lib/ids';
import { stateOf } from './billingService';
import { defaultYear, yearEditable, yearsOf } from './calendarCore';
import type { AcademicYearRecord, ClassRecord, ExamGroupRecord, ExamRecord, GradingSchemeRecord, MockDb, PersonRecord, SchoolRecord, TermFormulaRecord } from './db';
import { HttpError, forbidden } from './http';
import { logEvent } from './services';
import { inScope, type ExamAccess } from './examAccess';
import { tellStaff } from './attendanceNotify';

/**
 * Shared pieces of exam setup (Flow 15a-1): the request context, locks, errors, years, groups, classes, the scale and formula lookups, readiness for
 * marks entry (EX12, 19.12) and the people to tell. Writes are in examService.ts, examPackService.ts, examGradingService.ts, examFormulaService.ts and
 * examSettingsService.ts; the answers in examViews.ts.
 */

export const dayOf = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);

/** What every service function receives. */
export interface ExamX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: ExamAccess;
  now: number;
  today: string;
  /** The school lock (archived, suspended, payment stopped or read-only) when nothing can be written, else null. */
  lock: { code: string; message: string } | null;
}

/** The school lock of EX4: archived, suspended, or a subscription in grace or ended. Reads continue. */
export function schoolLock(db: MockDb, school: SchoolRecord, now: number): ExamX['lock'] {
  if (school.status === 'archived') return { code: 'SCHOOL_ARCHIVED', message: ARCHIVED_BANNER };
  if (school.status === 'suspended') return { code: 'SCHOOL_SUSPENDED', message: 'This school is suspended. Contact Campusly support.' };
  if (stateIsReadOnly(stateOf(db, school, now))) return { code: 'PAYMENT_NEEDED', message: "This school's subscription needs payment. It is read-only until an Owner pays from Subscription and billing." };
  return null;
}

export const fail = (status: number, code: string, message: string, fields?: Record<string, string>, details?: Record<string, unknown>): HttpError =>
  new HttpError(status, code, message, fields || details ? { ...(fields ? { fields } : {}), ...(details ? { details } : {}) } : undefined);

export const invalid = (field: string, message: string, code = 'VALIDATION_ERROR'): HttpError => fail(400, code, message, { [field]: message });

/* ---------- gates ---------- */

export const denied = (): HttpError => forbidden('NOT_ALLOWED', EXAM_TEXTS.denied);

export function needNoLock(x: ExamX): void {
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
}

/** The refusal of a reader who may not change things: a Trustee reads, every other reader is told who can. */
export function readOnlyError(x: ExamX, principalText?: string): HttpError {
  if (x.acc.kind === 'trustee') return forbidden('READ_ONLY', EXAM_TEXTS.trusteeRead);
  return forbidden('NOT_ALLOWED', principalText ?? EXAM_TEXTS.roleRead);
}

/** Principal only (settings, groups, scales, Ready, Reopen). */
export function needPrincipal(x: ExamX, text: string): void {
  if (x.acc.principal) return;
  throw x.acc.kind === 'trustee' ? forbidden('READ_ONLY', EXAM_TEXTS.trusteeRead) : forbidden('NOT_ALLOWED', text);
}

/** The exam cell inside the group's scope. */
export function needGroupWrite(x: ExamX, groupId: string): void {
  if (!x.acc.write) throw readOnlyError(x);
  if (!inScope(x.acc, groupId)) throw forbidden('OUT_OF_SCOPE', EXAM_TEXTS.outOfScope);
}

export function needYearOpen(y: AcademicYearRecord): void {
  if (!yearEditable(y)) throw fail(409, 'YEAR_CLOSED', EXAM_TEXTS.yearClosed(y.name));
}

export function needSetupRead(x: ExamX): void {
  if (!x.acc.viewSetup) throw denied();
}

/** Why a write is not possible for this reader, or null (the reason line of a disabled button). */
export function writeBlock(x: ExamX, y?: AcademicYearRecord): string | null {
  if (x.acc.kind === 'trustee') return EXAM_TEXTS.trusteeRead;
  if (!x.acc.write) return EXAM_TEXTS.roleRead;
  if (x.lock) return x.lock.message;
  if (y && !yearEditable(y)) return EXAM_TEXTS.yearClosed(y.name);
  return null;
}

export function principalBlock(x: ExamX, text: string, y?: AcademicYearRecord): string | null {
  if (x.acc.kind === 'trustee') return EXAM_TEXTS.trusteeRead;
  if (!x.acc.principal) return text;
  if (x.lock) return x.lock.message;
  if (y && !yearEditable(y)) return EXAM_TEXTS.yearClosed(y.name);
  return null;
}

/** A reason of 10 to 200 characters (EX13, EX26, EX31); empty or out of range is 400 REASON_REQUIRED. */
export function reasonOf(input: unknown, min: number, max: number): string {
  const r = typeof input === 'string' ? input.trim() : '';
  if (r.length < min || r.length > max) throw invalid('reason', `Give a reason of ${min} to ${max} characters.`, 'REASON_REQUIRED');
  return r;
}

export const audit = (x: ExamX, type: string, detail: string): void => logEvent(type, detail, x.person.id);

/* ---------- years ---------- */

export const yearOrThrow = (db: MockDb, schoolId: string, yearId: string | undefined): AcademicYearRecord => {
  const y = yearId ? yearsOf(db, schoolId).find((v) => v.id === yearId) : defaultYear(db, schoolId);
  if (!y) throw new HttpError(404, 'NOT_FOUND', 'This academic year was not found.');
  return y;
};

export const termDto = (t: { id: string; name: string; start: string; end: string }): ExamTermDto => ({ id: t.id, name: t.name, start: t.start, end: t.end });

export const yearDto = (y: AcademicYearRecord): ExamYearDto => ({ id: y.id, name: y.name, status: y.status, reopened: !!y.reopen, terms: y.terms.map(termDto) });

export const yearChoices = (db: MockDb, schoolId: string): ExamYearChoiceDto[] =>
  [...yearsOf(db, schoolId)].sort((a, b) => b.start.localeCompare(a.start)).map((y) => ({ id: y.id, name: y.name, status: y.status }));

/** The year that holds a term id, or undefined. */
export const yearOfTerm = (db: MockDb, schoolId: string, termId: string): AcademicYearRecord | undefined => yearsOf(db, schoolId).find((y) => y.terms.some((t) => t.id === termId));

/* ---------- classes and groups ---------- */

export const classesOfYear = (db: MockDb, schoolId: string, yearId: string): ClassRecord[] =>
  db.classes.filter((c) => c.schoolId === schoolId && c.yearId === yearId).sort((a, b) => classIndex(a.key) - classIndex(b.key) || a.board.localeCompare(b.board));

/** "Class 7", or "Class 7 (GSEB)" when two boards share the number in this year. */
export function classLabel(c: ClassRecord, yearClasses: readonly ClassRecord[]): string {
  const dup = yearClasses.some((o) => o.id !== c.id && o.key === c.key && o.board !== c.board);
  return dup ? `${CLASS_LABELS[c.key]} (${c.board})` : CLASS_LABELS[c.key];
}

/** "Classes 9 to 10", "Class 3, Classes 6 to 8": runs of consecutive classes. */
export function keysText(keys: readonly ClassKey[]): string {
  const sorted = [...new Set(keys)].sort((a, b) => classIndex(a) - classIndex(b));
  const runs: ClassKey[][] = [];
  for (const k of sorted) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    if (run && prev && classIndex(k) === classIndex(prev) + 1) run.push(k);
    else runs.push([k]);
  }
  return runs.map((r) => classSpan(r[0] as ClassKey, r[r.length - 1] as ClassKey)).join(', ');
}

const boardsOf = (db: MockDb, schoolId: string): Board[] => [...new Set(db.examGroups.filter((g) => g.schoolId === schoolId).map((g) => g.board))];

export const groupsOf = (db: MockDb, schoolId: string): ExamGroupRecord[] =>
  db.examGroups.filter((g) => g.schoolId === schoolId).sort((a, b) => a.board.localeCompare(b.board) || classIndex(a.classKeys[0] ?? 'nursery') - classIndex(b.classKeys[0] ?? 'nursery'));

/** "Classes 9 to 10", with the board in brackets when the school has groups of two boards. */
export function groupClassText(db: MockDb, g: ExamGroupRecord): string {
  const base = keysText(g.classKeys);
  return boardsOf(db, g.schoolId).length > 1 ? `${base} (${g.board})` : base;
}

export const groupOfClass = (db: MockDb, schoolId: string, c: Pick<ClassRecord, 'key' | 'board'>): ExamGroupRecord | undefined =>
  db.examGroups.find((g) => g.schoolId === schoolId && g.board === c.board && g.classKeys.includes(c.key));

export const groupById = (db: MockDb, schoolId: string, groupId: string | undefined): ExamGroupRecord | undefined => db.examGroups.find((g) => g.id === groupId && g.schoolId === schoolId);

/** The classes of the year as an exam picks them, with the group of each and whether the caller may change it. */
export function classDtos(db: MockDb, schoolId: string, yearId: string, acc: ExamAccess): ExamClassDto[] {
  const all = classesOfYear(db, schoolId, yearId);
  return all.map((c) => {
    const g = groupOfClass(db, schoolId, c);
    return { id: c.id, key: c.key, label: classLabel(c, all), board: c.board, groupId: g?.id ?? null, inScope: !!g && inScope(acc, g.id) };
  });
}

/**
 * The school gets its starter groups the first time any exam read or write touches it (EX38): the starter list per board, cut to the classes the school
 * has. Two boards give two sets; a name that two boards share gets the board in brackets. Idempotent.
 */
export function ensureGroups(db: MockDb, school: SchoolRecord, newId: (n: number) => string = () => id('exg')): void {
  if (db.examGroups.some((g) => g.schoolId === school.id)) return;
  const boards = [...new Set(school.ranges.map((r) => r.board))];
  const multi = boards.length > 1;
  let n = 0;
  for (const board of boards) {
    const has = new Set(classesOf(school.ranges.filter((r) => r.board === board)));
    for (const st of EXAM_GROUP_STARTERS) {
      const keys = CLASS_KEYS.slice(classIndex(st.from), classIndex(st.to) + 1).filter((k) => has.has(k));
      if (keys.length === 0) continue;
      n += 1;
      db.examGroups.push({ id: newId(n), schoolId: school.id, name: multi ? `${st.name} (${board})` : st.name, board, classKeys: keys, noFormalExams: st.noFormalExams });
    }
  }
}

/* ---------- settings ---------- */

export const settingsOf = (db: MockDb, schoolId: string): ExamSettingsValues => ({ ...EXAM_SETTINGS_DEFAULTS, ...(db.examSettings.find((r) => r.schoolId === schoolId)?.values ?? {}) });

/* ---------- exams ---------- */

export const examsOf = (db: MockDb, schoolId: string, yearId: string): ExamRecord[] => db.exams.filter((e) => e.schoolId === schoolId && e.yearId === yearId);
export const examById = (db: MockDb, schoolId: string, examId: string | undefined): ExamRecord | undefined => db.exams.find((e) => e.id === examId && e.schoolId === schoolId);

export const datedPapers = (e: ExamRecord): number => e.papers.filter((p) => !!p.date).length;

/** Derived at every read (EX14): the stage 15b and 15c write, else Scheduled when a paper has a date, else Planned. */
export const examStatus = (e: ExamRecord): ExamStatus => (e.stage ? e.stage : datedPapers(e) > 0 ? 'scheduled' : 'planned');

/** Marks entry has started and the setup is not reopened (EX11). */
export const setupLocked = (e: ExamRecord): boolean => !!e.stage && !e.reopen;

export const examsOfType = (db: MockDb, schoolId: string, yearId: string, groupId: string, termId: string, type: ExamType): ExamRecord[] =>
  db.exams.filter((e) => e.schoolId === schoolId && e.yearId === yearId && e.groupId === groupId && e.termId === termId && e.type === type);

export const examName = (db: MockDb, examId: string): string => db.exams.find((e) => e.id === examId)?.name ?? 'this exam';

export function examClassText(db: MockDb, e: ExamRecord): string {
  const cs = e.classIds.map((id) => db.classes.find((c) => c.id === id)).filter((c): c is ClassRecord => !!c);
  const base = keysText(cs.map((c) => c.key));
  const boards = new Set(cs.map((c) => c.board));
  return boards.size === 1 && boardsOf(db, e.schoolId).length > 1 ? `${base} (${[...boards][0]})` : base;
}

/* ---------- scales and formulas ---------- */

export const schemesOf = (db: MockDb, schoolId: string, yearId: string): GradingSchemeRecord[] => db.gradingSchemes.filter((s) => s.schoolId === schoolId && s.yearId === yearId);

/** The marks scale (any type but co-scholastic) attached to a group in a year, or undefined. */
export const marksSchemeOf = (db: MockDb, schoolId: string, yearId: string, groupId: string): GradingSchemeRecord | undefined =>
  schemesOf(db, schoolId, yearId).find((s) => s.type !== 'co_scholastic' && s.groupIds.includes(groupId));
export const coSchemeOf = (db: MockDb, schoolId: string, yearId: string, groupId: string): GradingSchemeRecord | undefined =>
  schemesOf(db, schoolId, yearId).find((s) => s.type === 'co_scholastic' && s.groupIds.includes(groupId));

export const formulaOf = (db: MockDb, schoolId: string, yearId: string, groupId: string, kind: FormulaKind, termId: string | null): TermFormulaRecord | undefined =>
  db.termFormulas.find((f) => f.schoolId === schoolId && f.yearId === yearId && f.groupId === groupId && f.kind === kind && f.termId === termId);

export const formulasOf = (db: MockDb, schoolId: string, yearId: string): TermFormulaRecord[] => db.termFormulas.filter((f) => f.schoolId === schoolId && f.yearId === yearId);

export const stateOfRec = (r: { status: 'draft' | 'ready' } | undefined): SetupState => (r ? r.status : 'none');

/** Marks entry has started for an exam of the group in the year (stage set). */
export const groupInUse = (db: MockDb, schoolId: string, yearId: string, groupId: string): boolean => examsOf(db, schoolId, yearId).some((e) => e.groupId === groupId && !!e.stage);

export function schemeInUse(db: MockDb, s: GradingSchemeRecord): boolean {
  return s.groupIds.some((g) => groupInUse(db, s.schoolId, s.yearId, g));
}

/** A term formula is in use when an exam of the group in that term has started marks entry; a Year formula when any exam of the group has. */
export function formulaInUse(db: MockDb, f: TermFormulaRecord): boolean {
  return examsOf(db, f.schoolId, f.yearId).some((e) => e.groupId === f.groupId && !!e.stage && (f.kind === 'year' || e.termId === f.termId));
}

/* ---------- readiness (R15, 19.12) ---------- */

export function groupReadiness(db: MockDb, school: SchoolRecord, g: ExamGroupRecord, y: AcademicYearRecord): ExamGroupReadinessDto {
  const scheme = stateOfRec(marksSchemeOf(db, school.id, y.id, g.id));
  const coScheme = stateOfRec(coSchemeOf(db, school.id, y.id, g.id));
  const exams = examsOf(db, school.id, y.id).filter((e) => e.groupId === g.id);
  const terms = y.terms.map((t) => ({ termId: t.id, termName: t.name, formula: stateOfRec(formulaOf(db, school.id, y.id, g.id, 'term', t.id)) }));
  const year: SetupState | 'not_needed' = y.terms.length >= 2 ? stateOfRec(formulaOf(db, school.id, y.id, g.id, 'year', null)) : 'not_needed';
  let text: string | null = null;
  if (scheme === 'none') text = 'There is no grading scale.';
  else if (scheme === 'draft') text = 'The grading scale is a draft.';
  if (!text) {
    for (const t of terms) {
      if (!exams.some((e) => e.termId === t.termId)) continue;
      if (t.formula === 'none') text = `There is no formula for ${t.termName}.`;
      else if (t.formula === 'draft') text = `The formula for ${t.termName} is a draft.`;
      if (text) break;
    }
  }
  if (!text && year === 'draft') text = 'The Year formula is a draft.';
  return { ready: text === null, scheme, coScheme, terms, year, text };
}

/** Can marks entry open for this exam? A Ready marks scale of the group and a Ready formula for the exam's own term (EXD10). */
export function examSetupReady(db: MockDb, e: ExamRecord): ExamSetupReadyDto {
  const reasons: string[] = [];
  const g = groupById(db, e.schoolId, e.groupId);
  const text = g ? groupClassText(db, g) : 'this group';
  const scheme = marksSchemeOf(db, e.schoolId, e.yearId, e.groupId);
  if (!scheme) reasons.push(`Marks entry cannot open: there is no grading scale for ${text}.`);
  else if (scheme.status !== 'ready') reasons.push(`Marks entry cannot open: the grading scale of ${text} is not Ready.`);
  const termName = db.academicYears.flatMap((y) => y.terms).find((t) => t.id === e.termId)?.name ?? 'the term';
  const formula = formulaOf(db, e.schoolId, e.yearId, e.groupId, 'term', e.termId);
  if (!formula) reasons.push(`Marks entry cannot open: there is no formula for ${termName} of ${text}.`);
  else if (formula.status !== 'ready') reasons.push(`Marks entry cannot open: the formula for ${termName} of ${text} is a draft.`);
  return { ok: reasons.length === 0, reasons };
}

/**
 * The seam for 15b (marks entry): has marks entry started for this exam (and class)? Until 15b writes per-class openings the answer is the exam
 * `stage`; 15b replaces the body with a read of its own rows.
 */
export function marksEntryStarted(db: MockDb, examId: string, _classId?: string): boolean {
  const e = db.exams.find((v) => v.id === examId);
  return !!e?.stage;
}

/* ---------- people to tell ---------- */

const live = (r: { since: string; until?: string }, today: string): boolean => r.since <= today && (!r.until || r.until > today);

/** The exam cell for a group: the Principal, the Vice Principal, leaders whose scope covers the group and members named for it. */
export function examCellPersons(db: MockDb, school: SchoolRecord, groupId: string | null, today: string, exceptPersonId?: string): PersonRecord[] {
  const g = groupId ? groupById(db, school.id, groupId) : undefined;
  const ids = new Set<string>();
  for (const l of db.leaders.filter((v) => v.schoolId === school.id && live(v, today))) {
    if (l.role === 'principal' || l.role === 'vice_principal') ids.add(l.personId);
    else if (!g || g.classKeys.every((k) => scopeCovers(l.scope as LeaderScope, k))) ids.add(l.personId);
  }
  const rec = db.examSettings.find((r) => r.schoolId === school.id);
  for (const m of rec?.members ?? []) {
    const st = db.staff.find((s) => s.id === m.staffId);
    if (!st || st.status === 'left') continue;
    if (m.scope.kind === 'whole' || !g || m.scope.groupIds.includes(g.id)) ids.add(st.personId);
  }
  if (exceptPersonId) ids.delete(exceptPersonId);
  return [...ids].map((i) => db.people.find((p) => p.id === i)).filter((p): p is PersonRecord => !!p);
}

export function tellExamCell(x: ExamX, groupId: string | null, text: string): void {
  for (const p of examCellPersons(x.db, x.school, groupId, x.today, x.person.id)) tellStaff(p, text);
}
