import type { FormulaDto, FormulaLimitsDto, FormulaLineInputDto, FormulaSaveInputDto, FormulaSourceChoiceDto, FormulaSourceDto, FormulaTestDto } from '@/api/dto/exams';
import { EXAM_TEXTS, type RoundTo } from '@/domain/exams';
import { tenthsOf, tidy, wholeOf } from '../examsUi';

/** Typed text for one formula line. */
export interface LineDraft {
  /** The saved line id, or `new-N` for a line added in this edit. */
  id: string;
  source: FormulaSourceDto;
  sourceText: string;
  maxText: string;
  contributes: string;
  bestOf: string;
  /** M: how many tests a `type_set` has now; null for the other sources. */
  testCount: number | null;
  /** The tests behind the line (calculator rows). */
  tests: FormulaTestDto[];
  /** A sentence from the server when the line cannot work yet. */
  problem: string | null;
}

export interface FormulaDraft {
  termTotal: string;
  roundTo: RoundTo;
  lines: LineDraft[];
  reason: string;
}

export const sourceKey = (s: FormulaSourceDto): string => {
  switch (s.kind) {
    case 'exam':
      return `exam|${s.examId}`;
    case 'type_set':
      return `type_set|${s.examType}`;
    case 'component':
      return `component|${s.examId}|${s.componentName}`;
    case 'term':
      return `term|${s.termId}`;
  }
};

export const draftOfFormula = (f: FormulaDto): FormulaDraft => ({
  termTotal: String(f.termTotal),
  roundTo: f.roundTo,
  lines: f.lines.map((l) => ({
    id: l.id,
    source: l.source,
    sourceText: l.sourceText,
    maxText: l.maxText,
    contributes: String(l.contributes),
    bestOf: l.bestOf === null ? '' : String(l.bestOf),
    testCount: l.testCount,
    tests: l.tests,
    problem: l.problem,
  })),
  reason: '',
});

let counter = 0;

/** A new line from an "Add line" choice: tests for the calculator are made from the choice (a set has one test per exam). */
export function lineOfChoice(c: FormulaSourceChoiceDto): LineDraft {
  counter += 1;
  const n = c.source.kind === 'type_set' ? Math.max(1, c.testCount) : 1;
  const tests: FormulaTestDto[] = Array.from({ length: n }, (_, i) => ({ label: n > 1 ? `${c.text} ${i + 1}` : c.text, max: c.max ?? 100 }));
  return {
    id: `new-${counter}`,
    source: c.source,
    sourceText: c.text,
    maxText: c.max === null ? '' : `out of ${c.max}`,
    contributes: '',
    bestOf: '',
    testCount: c.source.kind === 'type_set' ? c.testCount : null,
    tests,
    problem: null,
  };
}

const contributesOf = (l: LineDraft): number => tenthsOf(l.contributes);

/** The sum of the contributions, kept to one decimal (they are multiples of 0.1). */
export const sumOfLines = (lines: readonly LineDraft[]): number => Math.round(lines.reduce((s, l) => s + (Number.isFinite(contributesOf(l)) ? contributesOf(l) : 0), 0) * 10) / 10;

export const totalOf = (d: FormulaDraft): number => (Number.isInteger(wholeOf(d.termTotal)) ? wholeOf(d.termTotal) : Number.NaN);

/** "Weights add up to 90, not 100." with the difference, or the all-good sentence. */
export function weightText(d: FormulaDraft): { ok: boolean; text: string; diff: string | null } {
  const total = totalOf(d);
  const sum = sumOfLines(d.lines);
  if (!Number.isFinite(total)) return { ok: false, text: `Weights add up to ${tidy(sum)}.`, diff: null };
  const diff = Math.round((total - sum) * 10) / 10;
  if (diff === 0) return { ok: true, text: `Weights add up to ${tidy(total)}.`, diff: null };
  return { ok: false, text: EXAM_TEXTS.weightsNotTotal(sum, total), diff: diff > 0 ? `${tidy(diff)} short` : `${tidy(-diff)} over` };
}

/** Field messages that stop a save. Keys: termTotal, reason, lines, `lines.N.contributes`, `lines.N.bestOf`. A short or long weight total is NOT one (a Draft always saves). */
export function formulaProblems(d: FormulaDraft, limits: FormulaLimitsDto, reasonNeeded: boolean): Record<string, string> {
  const out: Record<string, string> = {};
  const total = totalOf(d);
  if (!Number.isFinite(total) || total < limits.totalMin || total > limits.totalMax) out.termTotal = `Enter a whole number from ${limits.totalMin} to ${limits.totalMax}.`;
  if (d.lines.length > limits.linesMax) out.lines = `Use at most ${limits.linesMax} lines.`;
  d.lines.forEach((l, i) => {
    const c = contributesOf(l);
    if (!Number.isFinite(c) || c < 0.1 || (Number.isFinite(total) && c > total)) out[`lines.${i}.contributes`] = `Enter 0.1 to ${Number.isFinite(total) ? total : limits.totalMax}.`;
    if (l.bestOf.trim() !== '') {
      const b = wholeOf(l.bestOf);
      const m = l.testCount ?? 0;
      if (l.source.kind !== 'type_set') out[`lines.${i}.bestOf`] = 'Best of is only for a set of exams.';
      else if (!Number.isInteger(b) || b < 1 || b > m - 1) out[`lines.${i}.bestOf`] = EXAM_TEXTS.bestOfRange(m);
    }
  });
  if (reasonNeeded) {
    const n = d.reason.trim().length;
    if (n < 10 || n > 200) out.reason = 'Give a reason of 10 to 200 characters.';
  }
  return out;
}

export const linesInput = (d: FormulaDraft): FormulaLineInputDto[] =>
  d.lines.map((l) => ({ source: l.source, contributes: Number(l.contributes.trim()), bestOf: l.bestOf.trim() === '' ? null : Number(l.bestOf.trim()) }));

export const saveInputOf = (f: FormulaDto, yearId: string, d: FormulaDraft, withReason: boolean): FormulaSaveInputDto => ({
  yearId,
  groupId: f.groupId,
  kind: f.kind,
  termId: f.termId,
  termTotal: Number(d.termTotal.trim()),
  roundTo: d.roundTo,
  lines: linesInput(d),
  ...(withReason ? { reason: d.reason.trim() } : {}),
});

/** What makes a Ready formula go back to Draft when it changes: the total, the rounding and the lines (not the reason). */
export const shapeOf = (d: FormulaDraft): string => JSON.stringify({ t: d.termTotal, r: d.roundTo, l: d.lines.map((l) => [sourceKey(l.source), l.contributes, l.bestOf]) });
