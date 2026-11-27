import type {
  ExamProblemDto,
  FormulaCalcInputDto,
  FormulaCalcLineDto,
  FormulaCalcResultDto,
  FormulaDeleteResultDto,
  FormulaDto,
  FormulaLineDto,
  FormulaLineInputDto,
  FormulaOverviewDto,
  FormulaReadyResultDto,
  FormulaSaveInputDto,
  FormulaSaveResultDto,
  FormulaSourceChoiceDto,
  FormulaSourceDto,
  FormulaTabDto,
  FormulaTestDto,
} from '@/api/dto/exams';
import {
  EXAM_TYPES,
  EXAM_TEXTS,
  FORMULA_KINDS,
  FORMULA_LINES_MAX,
  GRADING_CHANGE_REASON_MAX,
  GRADING_CHANGE_REASON_MIN,
  MARK_CODES,
  MARK_CODE_LABELS,
  ROUND_TO_VALUES,
  TERM_TOTAL_MAX,
  TERM_TOTAL_MIN,
  type ExamType,
  type FormulaKind,
  type MarkCode,
  type RoundTo,
} from '@/domain/exams';
import { EXAM_TYPE_PLURALS, bandBelowPass, computeTerm, countsText, lineSentence, markText, numText, type TermResult, type TermTestInput } from '@/domain/examGrading';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ExamGroupRecord, ExamRecord, MockDb, SchoolRecord, TermFormulaLineRecord, TermFormulaRecord } from './db';
import { inScope } from './examAccess';
import {
  audit,
  examById,
  examsOf,
  examsOfType,
  fail,
  formulaInUse,
  formulaOf,
  formulasOf,
  groupById,
  groupClassText,
  groupsOf,
  invalid,
  marksSchemeOf,
  needGroupWrite,
  needNoLock,
  needPrincipal,
  needSetupRead,
  needYearOpen,
  reasonOf,
  settingsOf,
  stateOfRec,
  tellExamCell,
  writeBlock,
  yearDto,
  yearChoices,
  yearOrThrow,
  type ExamX,
} from './examCore';
import { yearEditable } from './calendarCore';
import { notFound } from './http';

/**
 * Term and year formulas (Flow 15a-1, EX28 to EX34): the view with its problems and choices, save as a Draft, the calculator, delete, Ready and
 * the re-check that follows a change of the exams. `computeTerm` itself is `src/domain/examGrading.ts`.
 */

const lc = (s: string): string => s.toLowerCase();
const tenths = (n: number): number => Math.round(n * 10);
const isTenth = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n * 10 - Math.round(n * 10)) < 1e-9;
const termNameOf = (y: AcademicYearRecord, termId: string | null): string => (termId === null ? 'Year' : (y.terms.find((t) => t.id === termId)?.name ?? 'the term'));

export const sourceKey = (s: FormulaSourceDto): string =>
  s.kind === 'exam' ? `exam:${s.examId}` : s.kind === 'type_set' ? `type:${s.examType}` : s.kind === 'component' ? `comp:${s.examId}:${lc(s.componentName)}` : `term:${s.termId}`;

/* ---------- what a line stands for ---------- */

interface Resolved {
  text: string;
  tests: FormulaTestDto[];
  testCount: number | null;
  problem: { code: string; message: string } | null;
}

function componentMax(e: ExamRecord, name: string): number | null {
  let best: number | null = null;
  for (const p of e.papers) for (const c of p.components) if (lc(c.name) === lc(name)) best = Math.max(best ?? 0, c.max);
  return best;
}

function resolveSource(db: MockDb, y: AcademicYearRecord, g: ExamGroupRecord, kind: FormulaKind, termId: string | null, s: FormulaSourceDto): Resolved {
  const termName = termNameOf(y, termId);
  if (s.kind === 'exam') {
    const e = examById(db, g.schoolId, s.examId);
    if (!e || e.yearId !== y.id || e.groupId !== g.id || (kind === 'term' && e.termId !== termId)) {
      return { text: 'An exam', tests: [], testCount: null, problem: { code: 'LINE_NO_EXAMS', message: 'This exam is no longer in the term.' } };
    }
    return { text: e.name, tests: [{ label: e.name, max: e.defaultMax }], testCount: null, problem: null };
  }
  if (s.kind === 'type_set') {
    const exams = termId ? examsOfType(db, g.schoolId, y.id, g.id, termId, s.examType) : [];
    const noun = lc(EXAM_TYPE_PLURALS[s.examType]);
    return {
      text: `${EXAM_TYPE_PLURALS[s.examType]} of ${termName}`,
      tests: exams.map((e) => ({ label: e.name, max: e.defaultMax })),
      testCount: exams.length,
      problem: exams.length === 0 ? { code: 'LINE_NO_EXAMS', message: `No ${noun} in ${termName} for this group yet.` } : null,
    };
  }
  if (s.kind === 'component') {
    const e = examById(db, g.schoolId, s.examId);
    const max = e ? componentMax(e, s.componentName) : null;
    const text = `${s.componentName} of ${e?.name ?? 'an exam'}`;
    if (!e || max === null) return { text, tests: [], testCount: null, problem: { code: 'COMPONENT_MISSING', message: `${s.componentName} is not a component of ${e?.name ?? 'this exam'}.` } };
    return { text, tests: [{ label: text, max }], testCount: null, problem: null };
  }
  const tf = formulaOf(db, g.schoolId, y.id, g.id, 'term', s.termId);
  const name = termNameOf(y, s.termId);
  return {
    text: name,
    tests: [{ label: name, max: tf?.termTotal ?? 100 }],
    testCount: null,
    problem: tf ? null : { code: 'LINE_NO_EXAMS', message: `There is no formula for ${name} yet.` },
  };
}

const maxTextOf = (tests: readonly FormulaTestDto[]): string => {
  const maxes = [...new Set(tests.map((t) => t.max))];
  return maxes.length === 1 ? `out of ${maxes[0]}` : '';
};

function bestOfProblem(bestOf: number | null, testCount: number | null): string | null {
  if (bestOf === null || testCount === null) return null;
  return Number.isInteger(bestOf) && bestOf >= 1 && bestOf < testCount ? null : EXAM_TEXTS.bestOfRange(testCount);
}

/** Everything that stops a formula from being Ready (EX30): empty, a line that cannot work, best of out of range, weights not adding up. */
export function formulaProblems(db: MockDb, y: AcademicYearRecord, g: ExamGroupRecord, kind: FormulaKind, termId: string | null, termTotal: number, lines: readonly TermFormulaLineRecord[]): ExamProblemDto[] {
  const out: ExamProblemDto[] = [];
  if (lines.length === 0) out.push({ code: 'NO_LINES', message: 'Add at least one line.' });
  lines.forEach((l, i) => {
    const r = resolveSource(db, y, g, kind, termId, l.source);
    if (r.problem) out.push({ ...r.problem, field: `lines.${i}.source`, ref: l.id });
    const b = bestOfProblem(l.bestOf, r.testCount);
    if (b) out.push({ code: 'BEST_OF_RANGE', message: b, field: `lines.${i}.bestOf`, ref: l.id });
  });
  const sum = lines.reduce((s, l) => s + tenths(l.contributes), 0);
  if (lines.length > 0 && sum !== tenths(termTotal)) out.push({ code: 'WEIGHTS_NOT_100', message: EXAM_TEXTS.weightsNotTotal(sum / 10, termTotal), field: 'lines' });
  return out;
}

/* ---------- counts in term (EX15) ---------- */

export function termFormulaOfExam(db: MockDb, e: ExamRecord): TermFormulaRecord | undefined {
  return formulaOf(db, e.schoolId, e.yearId, e.groupId, 'term', e.termId);
}

/** "10 of 100", "best 2 of 3 PTs, 10 of 100", "Not in the term formula". */
export function countsInTerm(db: MockDb, e: ExamRecord): string {
  const f = termFormulaOfExam(db, e);
  return countsText(f ? { termTotal: f.termTotal, lines: f.lines } : null, e, (t) => examsOfType(db, e.schoolId, e.yearId, e.groupId, e.termId, t).length);
}

/** The lines of the term formula that use this exam, as sentences, for the preview on a2. */
export function formulaTextsOfExam(db: MockDb, e: ExamRecord): string[] {
  const f = termFormulaOfExam(db, e);
  const y = db.academicYears.find((v) => v.id === e.yearId);
  if (!f || !y) return [];
  const termName = termNameOf(y, e.termId);
  const out: string[] = [];
  for (const l of f.lines) {
    const s = l.source;
    const uses = (s.kind === 'exam' && s.examId === e.id) || (s.kind === 'component' && s.examId === e.id) || (s.kind === 'type_set' && s.examType === e.type);
    if (!uses) continue;
    const tests = s.kind === 'type_set' ? examsOfType(db, e.schoolId, e.yearId, e.groupId, e.termId, s.examType).length : 1;
    out.push(lineSentence(s, { exam: e.name, term: termName }, l.contributes, l.bestOf, tests, f.termTotal));
  }
  return out;
}

/* ---------- the view of one formula (a5) ---------- */

function lineViews(db: MockDb, y: AcademicYearRecord, g: ExamGroupRecord, kind: FormulaKind, termId: string | null, lines: readonly TermFormulaLineRecord[]): FormulaLineDto[] {
  return lines.map((l) => {
    const r = resolveSource(db, y, g, kind, termId, l.source);
    return {
      id: l.id,
      source: l.source,
      sourceText: r.text,
      contributes: l.contributes,
      bestOf: l.bestOf,
      testCount: r.testCount,
      tests: r.tests,
      maxText: maxTextOf(r.tests),
      problem: r.problem?.message ?? bestOfProblem(l.bestOf, r.testCount),
    };
  });
}

function choicesOf(db: MockDb, y: AcademicYearRecord, g: ExamGroupRecord, kind: FormulaKind, termId: string | null, used: ReadonlySet<string>): FormulaSourceChoiceDto[] {
  const out: FormulaSourceChoiceDto[] = [];
  const push = (source: FormulaSourceDto, text: string, testCount: number, max: number | null): void => {
    out.push({ source, text, testCount, max, used: used.has(sourceKey(source)) });
  };
  if (kind === 'year') {
    for (const t of y.terms) {
      const tf = formulaOf(db, g.schoolId, y.id, g.id, 'term', t.id);
      push({ kind: 'term', termId: t.id }, t.name, 1, tf?.termTotal ?? 100);
    }
    return out;
  }
  const exams = examsOf(db, g.schoolId, y.id).filter((e) => e.groupId === g.id && e.termId === termId);
  for (const e of exams) push({ kind: 'exam', examId: e.id }, e.name, 1, e.defaultMax);
  for (const type of EXAM_TYPES) {
    const set = exams.filter((e) => e.type === type);
    if (set.length === 0) continue;
    const maxes = [...new Set(set.map((e) => e.defaultMax))];
    push({ kind: 'type_set', examType: type }, `${EXAM_TYPE_PLURALS[type]} of ${termNameOf(y, termId)}`, set.length, maxes.length === 1 ? (maxes[0] as number) : null);
  }
  for (const e of exams) {
    const names = new Map<string, string>();
    for (const p of e.papers) for (const c of p.components) if (!names.has(lc(c.name))) names.set(lc(c.name), c.name);
    for (const n of names.values()) push({ kind: 'component', examId: e.id, componentName: n }, `${n} of ${e.name}`, 1, componentMax(e, n));
  }
  return out;
}

export function formulaDto(x: ExamX, y: AcademicYearRecord, g: ExamGroupRecord, kind: FormulaKind, termId: string | null): FormulaDto {
  const { db, school } = x;
  const f = formulaOf(db, school.id, y.id, g.id, kind, termId);
  const lines = f?.lines ?? [];
  const termTotal = f?.termTotal ?? 100;
  const sum = lines.reduce((s, l) => s + tenths(l.contributes), 0) / 10;
  const scheme = marksSchemeOf(db, school.id, y.id, g.id);
  const inUse = f ? formulaInUse(db, f) : false;
  const scoped = x.acc.write && inScope(x.acc, g.id);
  const block = writeBlock(x, y) ?? (scoped ? null : x.acc.write ? EXAM_TEXTS.outOfScope : EXAM_TEXTS.roleRead);
  const canEdit = !block && !g.noFormalExams;
  const examCounts = kind === 'term' ? examsOf(db, school.id, y.id).filter((e) => e.groupId === g.id && e.termId === termId).map((e) => ({ examId: e.id, examName: e.name, text: countsInTerm(db, e) })) : [];
  return {
    id: f?.id ?? null,
    kind,
    termId,
    label: termNameOf(y, termId),
    groupId: g.id,
    groupName: g.name,
    classText: groupClassText(db, g),
    termTotal,
    roundTo: f?.roundTo ?? settingsOf(db, school.id).roundTo,
    lines: lineViews(db, y, g, kind, termId, lines),
    sum,
    difference: Math.round((termTotal - sum) * 10) / 10,
    status: f?.status ?? 'none',
    readyBy: f?.readyBy ?? null,
    readyAt: f?.readyAt ?? null,
    version: f?.version ?? 0,
    problems: formulaProblems(db, y, g, kind, termId, termTotal, lines),
    examCounts,
    choices: choicesOf(db, y, g, kind, termId, new Set(lines.map((l) => sourceKey(l.source)))),
    scheme: scheme ? { id: scheme.id, name: scheme.name, status: scheme.status } : null,
    limits: { totalMin: TERM_TOTAL_MIN, totalMax: TERM_TOTAL_MAX, linesMax: FORMULA_LINES_MAX, step: 0.1 },
    can: { edit: canEdit, ready: !!f && f.status === 'draft' && x.acc.principal && !x.lock && yearEditable(y), delete: canEdit && !!f && f.status === 'draft' && !inUse, calc: x.acc.viewSetup },
    readOnlyReason: canEdit ? null : (block ?? EXAM_TEXTS.noExamsForClass(g.name)),
    readyReason: x.acc.principal ? null : EXAM_TEXTS.readyNeedsPrincipal,
    inUse,
    inUseText: inUse ? 'Marks entry has started for an exam of this group. A change needs a reason and is logged.' : null,
  };
}

/** GET /formula?yearId=&groupId=&termId= (termId is a term id or `year`). */
export function getFormula(x: ExamX, yearId: string | undefined, groupId: string | undefined, termParam: string | undefined): FormulaDto {
  needSetupRead(x);
  const y = yearOrThrow(x.db, x.school.id, yearId);
  const g = groupById(x.db, x.school.id, groupId);
  if (!g) throw notFound('This exam group was not found.');
  if (termParam === 'year') {
    if (y.terms.length < 2) throw notFound('This year has one term, so it has no Year formula.');
    return formulaDto(x, y, g, 'year', null);
  }
  if (!y.terms.some((t) => t.id === termParam)) throw notFound('This term was not found.');
  return formulaDto(x, y, g, 'term', termParam as string);
}

export function formulaOverview(x: ExamX, yearId: string | undefined): FormulaOverviewDto {
  needSetupRead(x);
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, yearId);
  const groups = groupsOf(db, school.id).map((g) => {
    const tabs: FormulaTabDto[] = [];
    const add = (key: string, termId: string | null, label: string, kind: FormulaKind): void => {
      const f = formulaOf(db, school.id, y.id, g.id, kind, termId);
      const problems = f ? formulaProblems(db, y, g, kind, termId, f.termTotal, f.lines) : [];
      tabs.push({ key, termId, label, status: stateOfRec(f), text: f ? (problems[0]?.message ?? null) : 'No formula yet.' });
    };
    if (!g.noFormalExams) {
      for (const t of y.terms) add(`term:${t.id}`, t.id, t.name, 'term');
      if (y.terms.length >= 2) add('year', null, 'Year', 'year');
    }
    const scheme = marksSchemeOf(db, school.id, y.id, g.id);
    return { group: { id: g.id, name: g.name }, classText: groupClassText(db, g), noFormalExams: g.noFormalExams, inScope: inScope(x.acc, g.id), tabs, scheme: scheme ? { id: scheme.id, name: scheme.name, status: scheme.status } : null };
  });
  return { year: yearDto(y), years: yearChoices(db, school.id), groups, can: { edit: x.acc.write, ready: x.acc.principal }, readOnlyReason: writeBlock(x, y) };
}

/* ---------- saving ---------- */

interface Checked {
  kind: FormulaKind;
  termId: string | null;
  termTotal: number;
  roundTo: RoundTo;
  lines: { source: FormulaSourceDto; contributes: number; bestOf: number | null }[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Checks the shape of a formula (EX28, EX29) and returns it normalised. Weights that do not add up are NOT checked here (EX30). */
export function checkFormulaInput(db: MockDb, school: SchoolRecord, y: AcademicYearRecord, g: ExamGroupRecord, input: Record<string, unknown>): Checked {
  const kind = input.kind;
  if (!FORMULA_KINDS.includes(kind as FormulaKind)) throw invalid('kind', 'Choose a term formula or the year formula.');
  const k = kind as FormulaKind;
  let termId: string | null = null;
  if (k === 'year') {
    if (y.terms.length < 2) throw invalid('kind', 'This year has one term, so it has no Year formula.', 'NO_YEAR_FORMULA');
  } else {
    termId = typeof input.termId === 'string' ? input.termId : null;
    if (!termId || !y.terms.some((t) => t.id === termId)) throw invalid('termId', 'Choose a term.');
  }
  const termTotal = input.termTotal;
  if (typeof termTotal !== 'number' || !Number.isInteger(termTotal) || termTotal < TERM_TOTAL_MIN || termTotal > TERM_TOTAL_MAX) {
    throw invalid('termTotal', `Enter a whole number from ${TERM_TOTAL_MIN} to ${TERM_TOTAL_MAX}.`);
  }
  if (!ROUND_TO_VALUES.includes(input.roundTo as RoundTo)) throw invalid('roundTo', 'Choose whole marks or one decimal.');
  const raw = Array.isArray(input.lines) ? (input.lines as unknown[]) : null;
  if (!raw) throw invalid('lines', 'Send the lines of the formula.');
  if (raw.length > FORMULA_LINES_MAX) throw invalid('lines', `A formula has at most ${FORMULA_LINES_MAX} lines.`);
  const seen = new Set<string>();
  const lines: Checked['lines'] = raw.map((rl, i) => {
    const l = (isRecord(rl) ? rl : {}) as Partial<FormulaLineInputDto> & Record<string, unknown>;
    const f = (name: string): string => `lines.${i}.${name}`;
    const s = l.source as Record<string, unknown> | undefined;
    if (!isRecord(s) || typeof s.kind !== 'string') throw invalid(f('source'), 'Choose what this line counts.');
    if (!isTenth(l.contributes) || l.contributes < 0.1 || tenths(l.contributes) > tenths(termTotal)) throw invalid(f('contributes'), `Enter 0.1 to ${termTotal}.`);
    let source: FormulaSourceDto;
    let tests: number | null = null;
    if (k === 'year') {
      if (s.kind !== 'term') throw invalid(f('source'), 'A year formula counts terms only.');
      if (typeof s.termId !== 'string' || !y.terms.some((t) => t.id === s.termId)) throw invalid(f('source'), 'Choose a term of this year.');
      source = { kind: 'term', termId: s.termId };
    } else if (s.kind === 'exam' || s.kind === 'component') {
      const e = typeof s.examId === 'string' ? examById(db, school.id, s.examId) : undefined;
      if (!e) throw invalid(f('source'), 'Choose an exam of this term.');
      if (e.yearId !== y.id || e.groupId !== g.id || e.termId !== termId) throw invalid(f('source'), EXAM_TEXTS.groupMismatch, 'EXAM_GROUP_MISMATCH');
      if (s.kind === 'exam') source = { kind: 'exam', examId: e.id };
      else {
        const name = typeof s.componentName === 'string' ? s.componentName.trim() : '';
        if (!name) throw invalid(f('source'), 'Choose a part of the exam.');
        source = { kind: 'component', examId: e.id, componentName: name };
      }
    } else if (s.kind === 'type_set') {
      if (!EXAM_TYPES.includes(s.examType as ExamType)) throw invalid(f('source'), 'Choose a type of exam.');
      source = { kind: 'type_set', examType: s.examType as ExamType };
      tests = examsOfType(db, school.id, y.id, g.id, termId as string, s.examType as ExamType).length;
    } else throw invalid(f('source'), 'This kind of line is not allowed in a term formula.');
    const key = sourceKey(source);
    if (seen.has(key)) throw invalid(f('source'), 'This is already a line of the formula.', 'DUPLICATE_LINE');
    seen.add(key);
    let bestOf: number | null = null;
    if (l.bestOf !== null && l.bestOf !== undefined) {
      if (source.kind !== 'type_set') throw invalid(f('bestOf'), 'Best of is for a set of tests only.');
      if (typeof l.bestOf !== 'number' || !Number.isInteger(l.bestOf) || bestOfProblem(l.bestOf, tests)) throw invalid(f('bestOf'), EXAM_TEXTS.bestOfRange(tests ?? 0), 'BEST_OF_RANGE');
      bestOf = l.bestOf;
    }
    return { source, contributes: Math.round(l.contributes * 10) / 10, bestOf };
  });
  return { kind: k, termId, termTotal, roundTo: input.roundTo as RoundTo, lines };
}

const shape = (c: { termTotal: number; roundTo: RoundTo; lines: readonly { source: FormulaSourceDto; contributes: number; bestOf: number | null }[] }): string =>
  JSON.stringify([c.termTotal, c.roundTo, c.lines.map((l) => [sourceKey(l.source), l.contributes, l.bestOf])]);

export function saveFormula(x: ExamX, input: FormulaSaveInputDto): FormulaSaveResultDto {
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, input.yearId);
  const g = groupById(db, school.id, input.groupId);
  if (!g) throw notFound('This exam group was not found.');
  needNoLock(x);
  needGroupWrite(x, g.id);
  needYearOpen(y);
  if (g.noFormalExams) throw invalid('groupId', EXAM_TEXTS.noExamsForClass(g.name));
  const c = checkFormulaInput(db, school, y, g, input as unknown as Record<string, unknown>);
  const existing = formulaOf(db, school.id, y.id, g.id, c.kind, c.termId);
  const label = `${g.name} ${termNameOf(y, c.termId)}`;
  const lines = (prev: TermFormulaLineRecord[] | undefined): TermFormulaLineRecord[] =>
    c.lines.map((l) => ({ id: prev?.find((p) => sourceKey(p.source) === sourceKey(l.source))?.id ?? id('frl'), source: l.source, contributes: l.contributes, bestOf: l.bestOf }));
  if (!existing) {
    const f: TermFormulaRecord = { id: id('frm'), schoolId: school.id, yearId: y.id, groupId: g.id, kind: c.kind, termId: c.termId, termTotal: c.termTotal, roundTo: c.roundTo, lines: lines(undefined), status: 'draft', version: 1, updatedBy: x.person.id, updatedAt: x.now };
    db.termFormulas.push(f);
    audit(x, 'formula_saved', `${label}: new formula, ${f.lines.length} lines, total ${f.termTotal}`);
    return { id: f.id, status: 'draft', problems: formulaProblems(db, y, g, c.kind, c.termId, f.termTotal, f.lines), message: 'Formula saved as a Draft.' };
  }
  const changed = shape(existing) !== shape(c);
  if (!changed) return { id: existing.id, status: existing.status, problems: formulaProblems(db, y, g, c.kind, c.termId, existing.termTotal, existing.lines), message: 'Nothing changed.' };
  const inUse = formulaInUse(db, existing);
  const reason = inUse ? reasonOf(input.reason, GRADING_CHANGE_REASON_MIN, GRADING_CHANGE_REASON_MAX) : '';
  const before = shape(existing);
  existing.termTotal = c.termTotal;
  existing.roundTo = c.roundTo;
  existing.lines = lines(existing.lines);
  existing.version += 1;
  existing.updatedBy = x.person.id;
  existing.updatedAt = x.now;
  let message = 'Formula saved as a Draft.';
  if (inUse) {
    audit(x, 'formula_changed_after_marks', `${label}: ${reason}. Before ${before}, after ${shape(existing)}`);
    tellExamCell(x, g.id, `The term formula of ${g.name} (${termNameOf(y, c.termId)}) changed: ${reason}.`);
    message = 'Formula changed. It stays Ready.';
  } else {
    if (existing.status === 'ready') {
      existing.status = 'draft';
      delete existing.readyBy;
      delete existing.readyAt;
    }
    audit(x, 'formula_saved', `${label}: before ${before}, after ${shape(existing)}`);
  }
  return { id: existing.id, status: existing.status, problems: formulaProblems(db, y, g, c.kind, c.termId, existing.termTotal, existing.lines), message };
}

function formulaOrThrow(x: ExamX, formulaId: string | undefined): { f: TermFormulaRecord; y: AcademicYearRecord; g: ExamGroupRecord } {
  const f = x.db.termFormulas.find((v) => v.id === formulaId && v.schoolId === x.school.id);
  const y = f && x.db.academicYears.find((v) => v.id === f.yearId);
  const g = f && groupById(x.db, x.school.id, f.groupId);
  if (!f || !y || !g) throw notFound('This formula was not found.');
  return { f, y, g };
}

export function deleteFormula(x: ExamX, formulaId: string | undefined): FormulaDeleteResultDto {
  const { f, y, g } = formulaOrThrow(x, formulaId);
  needNoLock(x);
  needGroupWrite(x, g.id);
  needYearOpen(y);
  if (f.status !== 'draft' || formulaInUse(x.db, f)) throw fail(409, 'NOT_DELETABLE', EXAM_TEXTS.notDeletableFormula);
  x.db.termFormulas.splice(x.db.termFormulas.indexOf(f), 1);
  audit(x, 'formula_deleted', `${g.name} ${termNameOf(y, f.termId)}`);
  return { message: 'Formula deleted.' };
}

export function markFormulaReady(x: ExamX, formulaId: string | undefined): FormulaReadyResultDto {
  const { f, y, g } = formulaOrThrow(x, formulaId);
  needNoLock(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlyReady);
  needYearOpen(y);
  if (f.status === 'ready') return { id: f.id, message: EXAM_TEXTS.readyFormula };
  const problems = formulaProblems(x.db, y, g, f.kind, f.termId, f.termTotal, f.lines);
  const weights = problems.find((p) => p.code === 'WEIGHTS_NOT_100');
  if (weights && problems.length === 1) throw fail(409, 'WEIGHTS_NOT_100', weights.message, undefined, { problems });
  if (problems.length) throw fail(409, 'FORMULA_INCOMPLETE', EXAM_TEXTS.formulaIncomplete, undefined, { problems });
  f.status = 'ready';
  f.readyBy = x.person.id;
  f.readyAt = x.now;
  f.updatedBy = x.person.id;
  f.updatedAt = x.now;
  audit(x, 'formula_ready', `${g.name} ${termNameOf(y, f.termId)} version ${f.version}`);
  return { id: f.id, message: EXAM_TEXTS.readyFormula };
}

/**
 * After the exams of groups changed (papers, components, type, delete): a Ready formula that is not in use and now has a problem goes back to Draft
 * (EX9). In-use formulas are left alone: the Principal fixes them with a reason.
 */
export function recheckFormulas(db: MockDb, schoolId: string, yearId: string, groupIds: readonly string[]): number {
  const y = db.academicYears.find((v) => v.id === yearId);
  if (!y) return 0;
  let n = 0;
  for (const f of formulasOf(db, schoolId, yearId)) {
    if (!groupIds.includes(f.groupId) || f.status !== 'ready' || formulaInUse(db, f)) continue;
    const g = groupById(db, schoolId, f.groupId);
    if (g && formulaProblems(db, y, g, f.kind, f.termId, f.termTotal, f.lines).length > 0) {
      f.status = 'draft';
      delete f.readyBy;
      delete f.readyAt;
      n += 1;
    }
  }
  return n;
}

/** Formula lines (as sentences) that name an exam: it cannot be deleted while any exists (EX12). */
export function linesNamingExam(db: MockDb, e: ExamRecord): string[] {
  const out: string[] = [];
  for (const f of formulasOf(db, e.schoolId, e.yearId)) {
    if (f.groupId !== e.groupId) continue;
    const y = db.academicYears.find((v) => v.id === e.yearId);
    for (const l of f.lines) {
      const s = l.source;
      const named = (s.kind === 'exam' || s.kind === 'component') && s.examId === e.id;
      const breaks = s.kind === 'type_set' && s.examType === e.type && f.termId === e.termId && l.bestOf !== null && examsOfType(db, e.schoolId, e.yearId, e.groupId, e.termId, e.type).length - 1 <= l.bestOf;
      if (named || breaks) out.push(`${termNameOf(y as AcademicYearRecord, f.termId)}: ${lineSentence(s, { exam: e.name, term: termNameOf(y as AcademicYearRecord, f.termId) }, l.contributes, l.bestOf, 2, f.termTotal)}`);
    }
  }
  return out;
}

/* ---------- the calculator (EX32) ---------- */

type Labelled = TermTestInput & { label: string };
const CALC_PROBLEM_FIELD = (i: number, j: number, name: string): string => `sample.${i}.tests.${j}.${name}`;

export function calcFormula(x: ExamX, input: FormulaCalcInputDto): FormulaCalcResultDto {
  needSetupRead(x);
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, input.yearId);
  const g = groupById(db, school.id, input.groupId);
  if (!g) throw notFound('This exam group was not found.');
  const c = checkFormulaInput(db, school, y, g, input as unknown as Record<string, unknown>);
  const samples = Array.isArray(input.sample) ? input.sample : [];
  const byLine = new Map<number, Labelled[]>();
  samples.forEach((sm, i) => {
    if (!isRecord(sm) || !Number.isInteger(sm.lineIndex) || sm.lineIndex < 0 || sm.lineIndex >= c.lines.length) throw invalid(`sample.${i}.lineIndex`, 'This line is not in the formula.');
    if (!Array.isArray(sm.tests)) throw invalid(`sample.${i}.tests`, 'Send the tests of this line.');
    const tests = sm.tests.map((t, j) => {
      const tt = (isRecord(t) ? t : {}) as Record<string, unknown>;
      const max = tt.max;
      if (typeof max !== 'number' || !(max > 0) || max > 1000) throw invalid(CALC_PROBLEM_FIELD(i, j, 'max'), 'Enter a maximum above 0.');
      const code = tt.code ?? null;
      if (code !== null && !MARK_CODES.includes(code as MarkCode)) throw invalid(CALC_PROBLEM_FIELD(i, j, 'code'), 'Choose Absent, Medical leave or Exempt.');
      const marks = tt.marks ?? null;
      if (marks !== null) {
        if (code !== null) throw invalid(CALC_PROBLEM_FIELD(i, j, 'marks'), 'Enter marks or choose a code, not both.');
        if (typeof marks !== 'number' || !Number.isFinite(marks) || marks < 0 || marks > max || Math.abs(marks * 100 - Math.round(marks * 100)) > 1e-9) {
          throw invalid(CALC_PROBLEM_FIELD(i, j, 'marks'), `Enter 0 to ${max}.`);
        }
      }
      return { label: typeof tt.label === 'string' && tt.label.trim() ? tt.label.trim().slice(0, 60) : `Test ${j + 1}`, marks: marks as number | null, max, code: code as MarkCode | null };
    });
    byLine.set(sm.lineIndex, tests);
  });
  const scheme = input.schemeId ? db.gradingSchemes.find((s) => s.id === input.schemeId && s.schoolId === school.id) : marksSchemeOf(db, school.id, y.id, g.id);
  if (input.schemeId && !scheme) throw invalid('schemeId', 'This grading scale was not found.');
  const lines = c.lines.map((l, i) => {
    const given = byLine.get(i);
    const tests: Labelled[] = given ?? resolveSource(db, y, g, c.kind, c.termId, l.source).tests.map((t) => ({ label: t.label, marks: null, max: t.max, code: null }));
    return { contributes: l.contributes, bestOf: l.bestOf, tests };
  });
  const result: TermResult = computeTerm({ termTotal: c.termTotal, roundTo: c.roundTo, lines, bands: scheme?.bands ?? [], passMark: scheme?.passMark ?? null });
  const lineDtos: FormulaCalcLineDto[] = result.lines.map((r) => {
    const l = lines[r.index] as (typeof lines)[number];
    const t = (i: number): Labelled => l.tests[i] as Labelled;
    const label = (i: number): string => t(i).label;
    const used = r.used.map((i) => (t(i).code === 'AB' ? `${label(i)} (absent, counts 0)` : `${label(i)} ${markText(t(i).marks ?? 0)}/${t(i).max}`));
    const leftOut = r.leftOut.map((o) => {
      if (o.reason === 'ML') return `${label(o.index)} (${MARK_CODE_LABELS.ML.toLowerCase()})`;
      if (o.reason === 'EX') return `${label(o.index)} (${MARK_CODE_LABELS.EX.toLowerCase()})`;
      if (o.reason === 'missing') return `${label(o.index)} (no marks)`;
      return `${label(o.index)} ${markText(t(o.index).marks ?? 0)}/${t(o.index).max} (not among the best ${l.bestOf})`;
    });
    const pool = r.used.length + r.leftOut.filter((o) => o.reason === 'best_of').length;
    let text: string;
    if (r.left || r.percent === null || r.scaled === null) text = 'Left out: there is nothing to count.';
    else {
      const head = l.bestOf !== null && l.bestOf < pool ? `Best ${l.bestOf} of ${pool}: average ` : r.used.length > 1 ? 'Average ' : '';
      text = `${head}${markText(r.percent)} percent, ${markText(r.scaled)} of ${numText(l.contributes)}`;
    }
    return { lineIndex: r.index, used, leftOut, percent: r.percent, scaled: r.scaled, text };
  });
  const g2 = result.grade;
  const notes: string[] = [];
  if (result.percent === null) notes.push('All lines left out.');
  else if (result.belowPass) notes.push(`Below the pass mark of ${scheme?.passMark}.`);
  if (result.partial) notes.push('Some marks are missing, so this total is partial.');
  const termRecs: TermFormulaLineRecord[] = c.lines.map((l, i) => ({ id: `calc_${i}`, ...l }));
  return {
    lines: lineDtos,
    total: result.total,
    max: result.max,
    totalText: `${result.shown.toFixed(c.roundTo)} of ${numText(result.max)}`,
    percent: result.percent,
    grade: g2 ? { label: g2.label, point: g2.point, description: g2.description ?? '', belowPass: bandBelowPass(g2, scheme?.passMark ?? null) } : null,
    belowPass: result.belowPass,
    note: notes.length ? notes.join(' ') : null,
    problems: formulaProblems(db, y, g, c.kind, c.termId, c.termTotal, termRecs),
  };
}

