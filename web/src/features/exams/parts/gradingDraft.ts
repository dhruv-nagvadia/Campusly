import type { GradingBandInputDto, GradingLimitsDto, GradingSaveInputDto, GradingSchemeDto } from '@/api/dto/exams';
import { bandsCountOk, bandsCountText, checkBands, hasPassMark, hasRanges, type BandLike } from '@/domain/examGrading';
import { GRADING_BAND_COUNTS, GRADING_TYPES_NEEDING_POINTS, PASS_MARK_DEFAULT, type GradingType } from '@/domain/exams';
import { tenthsOf, wholeOf } from '../examsUi';

/** Typed text for one band row. */
export interface BandDraft {
  label: string;
  from: string;
  to: string;
  point: string;
  description: string;
}

export interface ScaleDraft {
  name: string;
  type: GradingType;
  passMark: string;
  bands: BandDraft[];
  groupIds: string[];
  reason: string;
}

export const SCALE_FIELDS: readonly string[] = ['name', 'type', 'passMark', 'groupIds', 'reason', 'bands'];

const blankBand = (): BandDraft => ({ label: '', from: '', to: '', point: '', description: '' });

/** An empty table with the number of rows the type needs (none for Percentage only). */
export const blankBands = (type: GradingType): BandDraft[] => Array.from({ length: GRADING_BAND_COUNTS[type].min }, blankBand);

export const newScaleDraft = (name: string, type: GradingType): ScaleDraft => ({
  name,
  type,
  passMark: hasPassMark(type) ? String(PASS_MARK_DEFAULT) : '',
  bands: blankBands(type),
  groupIds: [],
  reason: '',
});

export const draftOfScheme = (s: GradingSchemeDto): ScaleDraft => ({
  name: s.name,
  type: s.type,
  passMark: s.passMark === null ? '' : String(s.passMark),
  bands: s.bands.map((b) => ({ label: b.label, from: b.from === null ? '' : String(b.from), to: b.to === null ? '' : String(b.to), point: b.point === null ? '' : String(b.point), description: b.description })),
  groupIds: s.groups.map((g) => g.id).sort(),
  reason: '',
});

/** The shape of the draft without the reason and the groups: what makes a Ready scale go back to Draft when it changes. */
export const shapeOf = (d: ScaleDraft): string => JSON.stringify({ type: d.type, passMark: d.passMark, bands: d.bands });

const numOrNull = (t: string): number | null => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : null);

/** The bands as numbers, for the shared band checks. A box that is empty or not a number reads as null. */
export const bandsOf = (d: ScaleDraft): BandLike[] =>
  d.bands.map((b) => ({ label: b.label.trim(), from: hasRanges(d.type) ? numOrNull(b.from) : null, to: hasRanges(d.type) ? numOrNull(b.to) : null, point: null, description: b.description }));

export const passMarkOf = (d: ScaleDraft): number | null => (hasPassMark(d.type) ? numOrNull(d.passMark) : null);

/** The sentences under the editor while the person types: the same checks the server makes (count, overlap, gaps, pass mark inside a band). */
export function liveProblems(d: ScaleDraft) {
  return checkBands(d.type, bandsOf(d), passMarkOf(d));
}

/** Field messages that stop a save. Keys: name, passMark, reason, bands, `bands.N.label|from|to|point|description`. */
export function scaleProblems(d: ScaleDraft, limits: GradingLimitsDto, reasonNeeded: boolean, reasonMin: number, reasonMax: number): Record<string, string> {
  const out: Record<string, string> = {};
  const name = d.name.trim();
  if (name.length === 0) out.name = 'Enter the scale name.';
  else if (name.length > limits.nameMax) out.name = `Use ${limits.nameMax} characters or fewer.`;
  if (hasPassMark(d.type)) {
    const p = wholeOf(d.passMark);
    if (!Number.isInteger(p) || p < 0 || p > 100) out.passMark = 'Enter a whole number from 0 to 100.';
  }
  if (!bandsCountOk(d.type, d.bands.length)) out.bands = bandsCountText(d.type);
  const seen = new Set<string>();
  d.bands.forEach((b, i) => {
    const label = b.label.trim();
    if (label.length === 0) out[`bands.${i}.label`] = 'Enter the grade.';
    else if (label.length > limits.labelMax) out[`bands.${i}.label`] = `Use ${limits.labelMax} characters or fewer.`;
    else if (seen.has(label.toLowerCase())) out[`bands.${i}.label`] = 'Use each grade once.';
    seen.add(label.toLowerCase());
    if (hasRanges(d.type)) {
      const from = wholeOf(b.from);
      const to = wholeOf(b.to);
      if (!Number.isInteger(from) || from < 0 || from > 100) out[`bands.${i}.from`] = 'Enter 0 to 100.';
      if (!Number.isInteger(to) || to < 0 || to > 100) out[`bands.${i}.to`] = 'Enter 0 to 100.';
      if (!out[`bands.${i}.from`] && !out[`bands.${i}.to`] && from > to) out[`bands.${i}.to`] = 'Enter a number that is not below From.';
    }
    if (b.point.trim() === '') {
      if (GRADING_TYPES_NEEDING_POINTS.includes(d.type)) out[`bands.${i}.point`] = 'Enter the grade point.';
    } else {
      const pt = tenthsOf(b.point);
      if (!Number.isFinite(pt) || pt < 0 || pt > limits.pointMax) out[`bands.${i}.point`] = `Enter 0 to ${limits.pointMax}.`;
    }
    if (b.description.length > limits.descriptionMax) out[`bands.${i}.description`] = `Use ${limits.descriptionMax} characters or fewer.`;
  });
  if (reasonNeeded) {
    const n = d.reason.trim().length;
    if (n < reasonMin || n > reasonMax) out.reason = `Give a reason of ${reasonMin} to ${reasonMax} characters.`;
  }
  return out;
}

const bandInput = (d: ScaleDraft, b: BandDraft): GradingBandInputDto => ({
  label: b.label.trim(),
  from: hasRanges(d.type) ? Number(b.from.trim()) : null,
  to: hasRanges(d.type) ? Number(b.to.trim()) : null,
  point: b.point.trim() === '' ? null : Number(b.point.trim()),
  description: b.description.trim(),
});

/** The body the typed text means. Call it only after `scaleProblems` found nothing. */
export const saveInputOf = (d: ScaleDraft, withReason: boolean): GradingSaveInputDto => ({
  name: d.name.trim(),
  type: d.type,
  bands: d.type === 'percentage' ? [] : d.bands.map((b) => bandInput(d, b)),
  passMark: hasPassMark(d.type) ? Number(d.passMark.trim()) : null,
  groupIds: [...d.groupIds].sort(),
  ...(withReason ? { reason: d.reason.trim() } : {}),
});

/* ---------- the coverage bar ---------- */

export interface Segment {
  from: number;
  to: number;
  kind: 'band' | 'gap' | 'overlap';
  label: string;
  belowPass: boolean;
}

/** The whole percents 0 to 100 as runs: one run per band, a gap run where no band reaches, an overlap run where two do. */
export function coverageSegments(bands: readonly BandLike[], passMark: number | null): Segment[] {
  const owners: string[][] = Array.from({ length: 101 }, () => []);
  for (const b of bands) {
    if (b.from === null || b.to === null || b.from > b.to) continue;
    for (let p = Math.max(0, b.from); p <= Math.min(100, b.to); p++) owners[p]?.push(b.label || '?');
  }
  const segs: Segment[] = [];
  for (let p = 0; p <= 100; p++) {
    const o = owners[p] ?? [];
    const kind: Segment['kind'] = o.length === 0 ? 'gap' : o.length === 1 ? 'band' : 'overlap';
    const label = o.length === 1 ? (o[0] as string) : o.join(' + ');
    const last = segs[segs.length - 1];
    if (last && last.kind === kind && last.label === label) last.to = p;
    else segs.push({ from: p, to: p, kind, label, belowPass: passMark !== null && kind === 'band' && p < passMark });
  }
  return segs;
}
