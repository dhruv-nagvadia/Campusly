import type {
  ExamDeleteResultDto,
  ExamInputDto,
  ExamPapersInputDto,
  ExamProblemDto,
  ExamReopenInputDto,
  ExamReopenResultDto,
  ExamSaveResultDto,
} from '@/api/dto/exams';
import {
  COMPONENTS_PER_PAPER_MAX,
  COMPONENT_ENTERED_BY,
  COMPONENT_NAME_MAX,
  EXAM_MAX_MARKS_MAX,
  EXAM_MAX_MARKS_MIN,
  EXAM_NAME_MAX,
  EXAM_REOPEN_REASON_MAX,
  EXAM_REOPEN_REASON_MIN,
  EXAM_TEXTS,
  EXAM_TYPES,
  EXAM_TYPE_HAS_DATES,
  type ComponentEnteredBy,
  type ExamType,
} from '@/domain/exams';
import { isoDayText } from '@/domain/examGrading';
import { DS_TEXTS } from '@/domain/examSchedule';
import { classIndex } from '@/domain/school';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ClassRecord, ExamComponentRecord, ExamGroupRecord, ExamPaperRecord, ExamRecord, MockDb } from './db';
import {
  audit,
  classLabel,
  classesOfYear,
  examById,
  fail,
  groupById,
  groupOfClass,
  invalid,
  needGroupWrite,
  needNoLock,
  needPrincipal,
  readOnlyError,
  needYearOpen,
  reasonOf,
  setupLocked,
  datedPapers,
  tellExamCell,
  yearOfTerm,
  type ExamX,
} from './examCore';
import { linesNamingExam, recheckFormulas } from './examFormulaService';

/**
 * Writes on exams (Flow 15a-1, EX7 to EX13): add, change, delete, the papers and components, and reopen. The papers are made with the exam (one per
 * marks subject of every class, EX8); a paper keeps its id across saves. After any change the formulas of the groups involved are re-checked.
 */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const validDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const wholeIn = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
export const MAX_MESSAGE = `Enter a whole number from ${EXAM_MAX_MARKS_MIN} to ${EXAM_MAX_MARKS_MAX}.`;

/** The papers of one class: one per marks subject (scholastic or language) of the class and stream; co-scholastic subjects get none (EX8). */
export function makePapers(db: MockDb, yearId: string, classId: string, defaultMax: number): ExamPaperRecord[] {
  const out: ExamPaperRecord[] = [];
  for (const cs of db.classSubjects.filter((c) => c.yearId === yearId && c.classId === classId)) {
    const subject = db.subjects.find((s) => s.id === cs.subjectId);
    if (!subject || subject.type === 'co_scholastic') continue;
    out.push({ id: id('exp'), classId, stream: cs.stream, subjectId: cs.subjectId, kind: 'marks', alsoMarks: false, max: defaultMax, countsInTerm: true, components: [] });
  }
  return out;
}

interface CheckedExam {
  y: AcademicYearRecord;
  g: ExamGroupRecord;
  classes: ClassRecord[];
  name: string;
  type: ExamType;
  termId: string;
  from: string | null;
  to: string | null;
  defaultMax: number;
  warnings: ExamProblemDto[];
}

/** Gates and validates an exam input (EX7, EX11): the year, the scope, then every field. `selfId` is the exam being changed. */
function checkExam(x: ExamX, input: ExamInputDto, selfId: string | null): CheckedExam {
  const { db, school } = x;
  const b = (isRecord(input) ? input : {}) as Record<string, unknown>;
  const termId = typeof b.termId === 'string' ? b.termId : '';
  const y = termId ? yearOfTerm(db, school.id, termId) : undefined;
  if (!y) throw invalid('termId', 'Choose a term.');
  needYearOpen(y);
  const g = groupById(db, school.id, typeof b.groupId === 'string' ? b.groupId : undefined);
  if (!g) throw invalid('groupId', 'Choose an exam group.');
  needGroupWrite(x, g.id);
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (name.length < 1 || name.length > EXAM_NAME_MAX) throw invalid('name', `Enter a name of 1 to ${EXAM_NAME_MAX} characters.`);
  if (!EXAM_TYPES.includes(b.type as ExamType)) throw invalid('type', 'Choose a type of exam.');
  const type = b.type as ExamType;
  if (g.noFormalExams) throw invalid('groupId', EXAM_TEXTS.noExamsForClass(g.name), 'NO_EXAMS_FOR_CLASS');
  const ids = Array.isArray(b.classIds) ? [...new Set(b.classIds.filter((v): v is string => typeof v === 'string'))] : [];
  if (ids.length === 0) throw invalid('classIds', 'Choose at least one class.');
  const all = classesOfYear(db, school.id, y.id);
  const classes = ids.map((cid) => all.find((c) => c.id === cid));
  if (classes.some((c) => !c)) throw invalid('classIds', `Choose classes of ${y.name}.`);
  const cs = classes as ClassRecord[];
  if (cs.some((c) => groupOfClass(db, school.id, c)?.id !== g.id)) throw invalid('classIds', EXAM_TEXTS.groupMismatch, 'EXAM_GROUP_MISMATCH');
  const dated = EXAM_TYPE_HAS_DATES[type];
  const from = b.from === null || b.from === undefined || b.from === '' ? null : b.from;
  const to = b.to === null || b.to === undefined || b.to === '' ? null : b.to;
  if ((from !== null && !validDay(from)) || (dated && from === null)) throw invalid('from', 'Choose the first date.');
  if ((to !== null && !validDay(to)) || (dated && to === null)) throw invalid('to', 'Choose the last date.');
  if (!dated && (from === null) !== (to === null)) throw invalid(from === null ? 'from' : 'to', from === null ? 'Choose the first date.' : 'Choose the last date.');
  if (from !== null && to !== null) {
    if (from < y.start || to > y.end) throw invalid(from < y.start ? 'from' : 'to', EXAM_TEXTS.dateOutsideYear(isoDayText(y.start), isoDayText(y.end)), 'DATE_RANGE');
    if (to < from) throw invalid('to', EXAM_TEXTS.dateRange, 'DATE_RANGE');
  }
  if (!wholeIn(b.defaultMax, EXAM_MAX_MARKS_MIN, EXAM_MAX_MARKS_MAX)) throw invalid('defaultMax', MAX_MESSAGE);
  const lower = name.toLowerCase();
  for (const c of cs) {
    const clash = db.exams.find((e) => e.id !== selfId && e.schoolId === school.id && e.yearId === y.id && e.name.toLowerCase() === lower && e.classIds.includes(c.id));
    if (clash) {
      const m = EXAM_TEXTS.examExists(name, classLabel(c, all));
      throw fail(409, 'EXAM_EXISTS', m, { name: m });
    }
  }
  const warnings: ExamProblemDto[] = [];
  const term = y.terms.find((t) => t.id === termId);
  if (term && from !== null && to !== null && (from < term.start || to > term.end)) warnings.push({ code: 'OUTSIDE_TERM', message: `These dates are outside ${term.name}.`, field: 'from' });
  return { y, g, classes: cs, name, type, termId, from, to, defaultMax: b.defaultMax, warnings };
}

export function createExam(x: ExamX, input: ExamInputDto): ExamSaveResultDto {
  if (!x.acc.write) throw readOnlyError(x);
  needNoLock(x);
  const { db, school } = x;
  if (input?.clientRequestId) {
    const dup = db.exams.find((e) => e.schoolId === school.id && e.requestId === input.clientRequestId);
    if (dup) return { id: dup.id, message: 'Exam added.', warnings: [], duplicate: true };
  }
  const c = checkExam(x, input, null);
  const e: ExamRecord = {
    id: id('exm'),
    schoolId: school.id,
    yearId: c.y.id,
    name: c.name,
    type: c.type,
    termId: c.termId,
    groupId: c.g.id,
    classIds: c.classes.map((v) => v.id),
    from: c.from,
    to: c.to,
    defaultMax: c.defaultMax,
    papers: c.classes.flatMap((cls) => makePapers(db, c.y.id, cls.id, c.defaultMax)),
    source: { kind: 'own', text: 'Added by hand' },
    ...(input.clientRequestId ? { requestId: input.clientRequestId } : {}),
    createdBy: x.person.id,
    createdAt: x.now,
    updatedBy: x.person.id,
    updatedAt: x.now,
  };
  db.exams.push(e);
  recheckFormulas(db, school.id, c.y.id, [c.g.id]);
  audit(x, 'exam_created', `${e.name} (${e.type}) for ${c.g.name} in ${c.y.name}, ${e.papers.length} papers, max ${e.defaultMax}`);
  return { id: e.id, message: `${e.name} added.`, warnings: c.warnings, duplicate: false };
}

export function updateExam(x: ExamX, examId: string | undefined, input: ExamInputDto): ExamSaveResultDto {
  needNoLock(x);
  const { db, school } = x;
  const e = examById(db, school.id, examId);
  if (!e) throw fail(404, 'NOT_FOUND', 'This exam was not found.');
  const old = groupById(db, school.id, e.groupId);
  if (old) needGroupWrite(x, old.id);
  else if (!x.acc.write) needGroupWrite(x, e.groupId);
  const c = checkExam(x, input, e.id);
  const sameClasses = c.classes.length === e.classIds.length && c.classes.every((v) => e.classIds.includes(v.id));
  const structural = c.type !== e.type || c.termId !== e.termId || c.g.id !== e.groupId || !sameClasses || c.defaultMax !== e.defaultMax;
  if (structural && setupLocked(e)) throw fail(409, 'SETUP_LOCKED', EXAM_TEXTS.setupLocked);
  if ((c.type !== e.type || c.termId !== e.termId || c.g.id !== e.groupId) && linesNamingExam(db, e).length > 0) {
    throw fail(409, 'EXAM_IN_FORMULA', EXAM_TEXTS.examInFormula, undefined, { lines: linesNamingExam(db, e) });
  }
  const before = `${e.name}, ${e.type}, ${e.from ?? '-'} to ${e.to ?? '-'}, max ${e.defaultMax}, ${e.classIds.length} classes`;
  const keep = new Set(c.classes.map((v) => v.id));
  e.papers = [...e.papers.filter((p) => keep.has(p.classId)), ...c.classes.filter((v) => !e.classIds.includes(v.id)).flatMap((v) => makePapers(db, c.y.id, v.id, c.defaultMax))];
  const groups = [...new Set([e.groupId, c.g.id])];
  e.name = c.name;
  e.type = c.type;
  e.termId = c.termId;
  e.groupId = c.g.id;
  e.classIds = c.classes.map((v) => v.id);
  e.from = c.from;
  e.to = c.to;
  e.defaultMax = c.defaultMax;
  e.updatedBy = x.person.id;
  e.updatedAt = x.now;
  recheckFormulas(db, school.id, e.yearId, groups);
  audit(x, 'exam_updated', `Before: ${before}. After: ${e.name}, ${e.type}, ${e.from ?? '-'} to ${e.to ?? '-'}, max ${e.defaultMax}, ${e.classIds.length} classes`);
  return { id: e.id, message: `${e.name} saved.`, warnings: c.warnings, duplicate: false };
}

export function deleteExam(x: ExamX, examId: string | undefined): ExamDeleteResultDto {
  needNoLock(x);
  const { db, school } = x;
  const e = examById(db, school.id, examId);
  if (!e) throw fail(404, 'NOT_FOUND', 'This exam was not found.');
  needGroupWrite(x, e.groupId);
  const y = db.academicYears.find((v) => v.id === e.yearId);
  if (y) needYearOpen(y);
  if (e.stage || datedPapers(e) > 0) throw fail(409, 'NOT_DELETABLE', EXAM_TEXTS.notDeletable);
  const lines = linesNamingExam(db, e);
  if (lines.length > 0) throw fail(409, 'EXAM_IN_FORMULA', EXAM_TEXTS.examInFormula, undefined, { lines });
  db.exams.splice(db.exams.indexOf(e), 1);
  recheckFormulas(db, school.id, e.yearId, [e.groupId]);
  audit(x, 'exam_deleted', `${e.name} (${e.type}), ${e.papers.length} papers`);
  return { message: `${e.name} deleted.` };
}

/* ---------- papers and components (EX9) ---------- */

export function savePapers(x: ExamX, examId: string | undefined, input: ExamPapersInputDto): ExamSaveResultDto {
  needNoLock(x);
  const { db, school } = x;
  const e = examById(db, school.id, examId);
  if (!e) throw fail(404, 'NOT_FOUND', 'This exam was not found.');
  needGroupWrite(x, e.groupId);
  const y = db.academicYears.find((v) => v.id === e.yearId);
  if (y) needYearOpen(y);
  if (setupLocked(e)) throw fail(409, 'SETUP_LOCKED', EXAM_TEXTS.setupLocked);
  const rows = Array.isArray(input?.rows) ? input.rows : null;
  if (!rows) throw invalid('rows', 'Send the papers of the exam.');
  const seen = new Set<string>();
  const warnings: ExamProblemDto[] = [];
  const all = classesOfYear(db, school.id, e.yearId);
  const next: ExamPaperRecord[] = rows.map((rr, i) => {
    const r = (isRecord(rr) ? rr : {}) as Record<string, unknown>;
    const f = (n: string): string => `rows.${i}.${n}`;
    const classId = typeof r.classId === 'string' ? r.classId : '';
    if (!e.classIds.includes(classId)) throw invalid(f('classId'), 'This class is not in the exam.');
    const stream = typeof r.stream === 'string' ? r.stream : '';
    const subjectId = typeof r.subjectId === 'string' ? r.subjectId : '';
    if (!db.classSubjects.some((c) => c.yearId === e.yearId && c.classId === classId && c.stream === stream && c.subjectId === subjectId)) {
      throw invalid(f('subjectId'), 'This subject is not taught in this class.', 'SUBJECT_NOT_IN_CLASS');
    }
    const key = `${classId}:${stream}:${subjectId}`;
    if (seen.has(key)) throw invalid(f('subjectId'), 'This subject is listed twice for the class.', 'DUPLICATE_PAPER');
    seen.add(key);
    if (!wholeIn(r.max, EXAM_MAX_MARKS_MIN, EXAM_MAX_MARKS_MAX)) throw invalid(f('max'), MAX_MESSAGE);
    if (typeof r.countsInTerm !== 'boolean') throw invalid(f('countsInTerm'), 'Choose yes or no.');
    const comps = Array.isArray(r.components) ? r.components : [];
    if (comps.length > COMPONENTS_PER_PAPER_MAX) throw invalid(f('components'), `A paper has at most ${COMPONENTS_PER_PAPER_MAX} components.`);
    const names = new Set<string>();
    let sum = 0;
    const components = comps.map((rc, j) => {
      const c = (isRecord(rc) ? rc : {}) as Record<string, unknown>;
      const cf = (n: string): string => `rows.${i}.components.${j}.${n}`;
      const nm = typeof c.name === 'string' ? c.name.trim() : '';
      if (nm.length < 1 || nm.length > COMPONENT_NAME_MAX) throw invalid(cf('name'), `Enter a name of 1 to ${COMPONENT_NAME_MAX} characters.`);
      if (names.has(nm.toLowerCase())) throw invalid(cf('name'), `${nm} is used twice in this paper.`);
      names.add(nm.toLowerCase());
      if (!wholeIn(c.max, 1, r.max as number)) throw invalid(cf('max'), `Enter a whole number from 1 to ${r.max}.`);
      if (!COMPONENT_ENTERED_BY.includes(c.enteredBy as ComponentEnteredBy)) throw invalid(cf('enteredBy'), 'Choose who enters this part.');
      sum += c.max;
      return { name: nm, max: c.max, enteredBy: c.enteredBy as ComponentEnteredBy };
    });
    if (components.length > 0 && sum !== r.max) {
      const m = EXAM_TEXTS.componentsMismatch(sum, r.max as number);
      throw fail(400, 'COMPONENTS_MISMATCH', m, { [f('components')]: m }, { classId, subjectId, sum, max: r.max });
    }
    const prev = e.papers.find((p) => p.classId === classId && p.stream === stream && p.subjectId === subjectId);
    const subject = db.subjects.find((s) => s.id === subjectId);
    const cls = all.find((c) => c.id === classId);
    if ((r.max as number) !== e.defaultMax) {
      warnings.push({ code: 'MAX_DIFFERS', message: `${subject?.name ?? 'This paper'} in ${cls ? classLabel(cls, all) : 'the class'} has a maximum of ${r.max}, the exam default is ${e.defaultMax}.`, field: f('max') });
    }
    const comp: ExamComponentRecord[] = components.map((c, j) => ({ id: prev?.components.find((p) => p.name.toLowerCase() === c.name.toLowerCase())?.id ?? id('exc'), name: c.name, max: c.max, order: j + 1, enteredBy: c.enteredBy }));
    const kept: Partial<ExamPaperRecord> = {};
    // the date sheet fields belong to 15a-2: a save of the setup keeps them (the paper keeps its id)
    for (const k of ['date', 'start', 'end', 'reporting', 'room', 'syllabus', 'suggested'] as const) if (prev && prev[k] !== undefined) Object.assign(kept, { [k]: prev[k] });
    return { ...kept, id: prev?.id ?? id('exp'), classId, stream, subjectId, kind: 'marks' as const, alsoMarks: subject?.type === 'co_scholastic', max: r.max as number, countsInTerm: r.countsInTerm, components: comp };
  });
  // a dated paper of a Sent date sheet cannot be removed here: change the date sheet first (15a-2, R22)
  for (const p of e.papers) {
    if (!p.date || next.some((n) => n.id === p.id)) continue;
    if (db.examDateSheets.some((s) => s.examId === e.id && s.classId === p.classId && s.status === 'sent')) throw fail(409, 'PAPER_ON_SENT_SHEET', DS_TEXTS.paperOnSentSheet);
  }
  const classOrder = (cid: string): number => {
    const c = all.find((v) => v.id === cid);
    return c ? classIndex(c.key) : 99;
  };
  const order = (p: ExamPaperRecord): number => db.classSubjects.findIndex((c) => c.yearId === e.yearId && c.classId === p.classId && c.stream === p.stream && c.subjectId === p.subjectId);
  next.sort((a, b) => classOrder(a.classId) - classOrder(b.classId) || order(a) - order(b));
  e.papers = next;
  e.updatedBy = x.person.id;
  e.updatedAt = x.now;
  recheckFormulas(db, school.id, e.yearId, [e.groupId]);
  audit(x, 'exam_papers_saved', `${e.name}: ${next.length} papers, ${next.reduce((n, p) => n + p.components.length, 0)} components`);
  return { id: e.id, message: 'Papers saved.', warnings, duplicate: false };
}

/* ---------- reopen (EX13) ---------- */

export function reopenSetup(x: ExamX, examId: string | undefined, input: ExamReopenInputDto): ExamReopenResultDto {
  needNoLock(x);
  const { db, school } = x;
  const e = examById(db, school.id, examId);
  if (!e) throw fail(404, 'NOT_FOUND', 'This exam was not found.');
  needPrincipal(x, EXAM_TEXTS.principalOnlyReopen);
  const y = db.academicYears.find((v) => v.id === e.yearId);
  if (y) needYearOpen(y);
  const reason = reasonOf(input?.reason, EXAM_REOPEN_REASON_MIN, EXAM_REOPEN_REASON_MAX);
  if (!e.stage) throw fail(409, 'NOT_STARTED', EXAM_TEXTS.reopenNotStarted);
  if (e.reopen) throw fail(409, 'ALREADY_REOPENED', 'The setup of this exam is already reopened.');
  e.reopen = { by: x.person.id, at: x.now, reason };
  e.updatedBy = x.person.id;
  e.updatedAt = x.now;
  audit(x, 'exam_reopened', `${e.name}: ${reason}`);
  tellExamCell(x, e.groupId, `${e.name} setup was reopened by ${x.person.name}: ${reason}.`);
  return { message: 'Setup reopened. The exam cell can change the papers again.' };
}

