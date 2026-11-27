import type { ExamDto, ExamInputDto, ExamLimitsDto, ExamPaperRowDto, ExamPapersInputDto } from '@/api/dto/exams';
import { EXAM_MAX_MARKS_MAX, EXAM_MAX_MARKS_MIN, EXAM_NAME_MAX, EXAM_TEXTS, EXAM_TYPE_HAS_DATES, type ComponentEnteredBy, type ExamType } from '@/domain/exams';
import { wholeOf } from '../examsUi';

/* ---------- the exam form (a2 card 1) ---------- */

/** Typed text for the boxes of the exam card. */
export interface FormDraft {
  name: string;
  type: ExamType;
  termId: string;
  groupId: string;
  classIds: string[];
  from: string;
  to: string;
  defaultMax: string;
}

export const FORM_FIELDS: readonly string[] = ['name', 'type', 'termId', 'groupId', 'classIds', 'from', 'to', 'defaultMax'];

export const emptyForm = (preset: { termId?: string; groupId?: string }): FormDraft => ({
  name: '',
  type: 'term_exam',
  termId: preset.termId ?? '',
  groupId: preset.groupId ?? '',
  classIds: [],
  from: '',
  to: '',
  defaultMax: '100',
});

export const formOfExam = (e: ExamDto): FormDraft => ({
  name: e.name,
  type: e.type,
  termId: e.termId,
  groupId: e.groupId,
  classIds: e.classes.map((c) => c.id).sort(),
  from: e.from ?? '',
  to: e.to ?? '',
  defaultMax: String(e.defaultMax),
});

const dateOk = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime());

export function formProblems(d: FormDraft, limits?: Pick<ExamLimitsDto, 'nameMax' | 'maxMarksMin' | 'maxMarksMax'>): Record<string, string> {
  const out: Record<string, string> = {};
  const nameMax = limits?.nameMax ?? EXAM_NAME_MAX;
  const lo = limits?.maxMarksMin ?? EXAM_MAX_MARKS_MIN;
  const hi = limits?.maxMarksMax ?? EXAM_MAX_MARKS_MAX;
  const name = d.name.trim();
  if (name.length === 0) out.name = 'Enter the exam name.';
  else if (name.length > nameMax) out.name = `Use ${nameMax} characters or fewer.`;
  if (!d.termId) out.termId = 'Choose a term.';
  if (!d.groupId) out.groupId = 'Choose an exam group.';
  if (d.classIds.length === 0) out.classIds = 'Choose at least one class.';
  const needDates = EXAM_TYPE_HAS_DATES[d.type];
  if (needDates && !d.from) out.from = 'Choose the first date.';
  else if (d.from && !dateOk(d.from)) out.from = 'Choose the first date.';
  if (needDates && !d.to) out.to = 'Choose the last date.';
  else if (d.to && !dateOk(d.to)) out.to = 'Choose the last date.';
  if (!out.from && !out.to && d.from && d.to && d.to < d.from) out.to = EXAM_TEXTS.dateRange;
  const max = wholeOf(d.defaultMax);
  if (!Number.isInteger(max) || max < lo || max > hi) out.defaultMax = `Enter a whole number from ${lo} to ${hi}.`;
  return out;
}

/** The body the typed text means. Call it only after `formProblems` found nothing. */
export const inputOf = (d: FormDraft, clientRequestId?: string): ExamInputDto => ({
  name: d.name.trim(),
  type: d.type,
  termId: d.termId,
  groupId: d.groupId,
  classIds: [...d.classIds].sort(),
  from: EXAM_TYPE_HAS_DATES[d.type] ? d.from || null : null,
  to: EXAM_TYPE_HAS_DATES[d.type] ? d.to || null : null,
  defaultMax: Number(d.defaultMax.trim()),
  ...(clientRequestId ? { clientRequestId } : {}),
});

/* ---------- the papers (a2 card 3) ---------- */

export interface CompDraft {
  name: string;
  max: string;
  enteredBy: ComponentEnteredBy;
}

/** What the person has typed for one subject row. A row the person has not touched is read from the server answer (see `paperOfRow`). */
export interface PaperDraft {
  /** In this exam (a marks subject) or Also give marks (a co-scholastic subject). */
  include: boolean;
  max: string;
  countsInTerm: boolean;
  alsoMarks: boolean;
  components: CompDraft[];
}

export const paperOfRow = (r: ExamPaperRowDto): PaperDraft => ({
  include: r.kind === 'grade_only' ? r.alsoMarks : r.inExam,
  max: String(r.max),
  countsInTerm: r.countsInTerm,
  alsoMarks: r.alsoMarks,
  components: r.components.map((c) => ({ name: c.name, max: String(c.max), enteredBy: c.enteredBy })),
});

export const sumOf = (d: PaperDraft): number => d.components.reduce((s, c) => s + (Number.isInteger(wholeOf(c.max)) ? wholeOf(c.max) : 0), 0);

export interface PaperProblems {
  max?: string;
  /** The sum does not match the paper maximum (shown on the maximum box and in the sum line). */
  sum?: string;
  /** By component index. */
  names: Record<number, string>;
  maxes: Record<number, string>;
}

export function paperProblems(d: PaperDraft, limits: Pick<ExamLimitsDto, 'maxMarksMin' | 'maxMarksMax' | 'componentNameMax' | 'componentsPerPaperMax'>): PaperProblems {
  const out: PaperProblems = { names: {}, maxes: {} };
  if (!d.include) return out;
  const lo = limits.maxMarksMin;
  const hi = limits.maxMarksMax;
  const max = wholeOf(d.max);
  const maxOk = Number.isInteger(max) && max >= lo && max <= hi;
  if (!maxOk) out.max = `Enter a whole number from ${lo} to ${hi}.`;
  const seen = new Set<string>();
  d.components.forEach((c, i) => {
    const name = c.name.trim();
    if (name.length === 0) out.names[i] = 'Enter the component name.';
    else if (name.length > limits.componentNameMax) out.names[i] = `Use ${limits.componentNameMax} characters or fewer.`;
    else if (seen.has(name.toLowerCase())) out.names[i] = 'Use each component name once.';
    seen.add(name.toLowerCase());
    const cm = wholeOf(c.max);
    if (!Number.isInteger(cm) || cm < 1 || (maxOk && cm > max)) out.maxes[i] = maxOk ? `Enter a whole number from 1 to ${max}.` : 'Enter a whole number.';
  });
  if (maxOk && d.components.length > 0 && Object.keys(out.maxes).length === 0 && sumOf(d) !== max) out.sum = EXAM_TEXTS.componentsMismatch(sumOf(d), max);
  if (d.components.length > limits.componentsPerPaperMax) out.sum = `Use at most ${limits.componentsPerPaperMax} components.`;
  return out;
}

export const hasPaperProblem = (p: PaperProblems): boolean => !!p.max || !!p.sum || Object.keys(p.names).length > 0 || Object.keys(p.maxes).length > 0;

/** One subject row with its (possibly edited) draft. */
export interface PaperLine {
  row: ExamPaperRowDto;
  draft: PaperDraft;
}

/** The body for PUT /papers: only the rows that stay. `keys` says which row each sent index is (the server names a problem by that index). */
export function papersInput(lines: PaperLine[]): { body: ExamPapersInputDto; keys: string[] } {
  const kept = lines.filter((l) => l.draft.include);
  return {
    keys: kept.map((l) => l.row.key),
    body: {
      rows: kept.map((l) => ({
        classId: l.row.classId,
        stream: l.row.stream,
        subjectId: l.row.subjectId,
        max: Number(l.draft.max.trim()),
        countsInTerm: l.draft.countsInTerm,
        components: l.draft.components.map((c) => ({ name: c.name.trim(), max: Number(c.max.trim()), enteredBy: c.enteredBy })),
      })),
    },
  };
}
