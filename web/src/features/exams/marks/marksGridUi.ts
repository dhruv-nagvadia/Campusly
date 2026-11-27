/**
 * Flow 15b-1 UI helpers shared by the marks screens (b1 to b7, b14, b15): short dates, status tones, keys of grid cells, the text of a stored value and the
 * reasons the pages show next to a disabled control. Pure; no calls. The rules themselves (typed value check, totals, footer) are the functions of `@/domain/marks`.
 */
import type { BadgeTone } from '@/components/ui';
import type { MarksExamChoiceDto } from '@/api/dto/marks';
import type { MarkSheetStatus, MarkValue, MarksEntryState } from '@/domain/marks';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "8 Dec" from `2026-12-08` (the deadline form of the screens). A value that is not a date comes back as it is. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}`;
}

/** "8 Dec 2026, 4:42 pm" from epoch milliseconds. */
export function stamp(at: number): string {
  const d = new Date(at);
  const h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()] ?? ''} ${d.getFullYear()}, ${h % 12 === 0 ? 12 : h % 12}:${min} ${h < 12 ? 'am' : 'pm'}`;
}

/** "10:12" style clock for the "saved by Pooja Shah at 10:12" lines. */
export function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const STATUS_TONE: Record<MarkSheetStatus, BadgeTone> = { not_started: 'neutral', draft: 'warning', submitted: 'success', locked: 'info' };
export const ENTRY_TONE: Record<MarksEntryState, BadgeTone> = { not_open: 'neutral', partly_open: 'warning', open: 'accent', locked: 'info' };

/** The key of one cell of a grid: a student and a component. */
export const cellKey = (studentId: string, componentId: string): string => `${studentId}:${componentId}`;

/** What the input shows for a stored value: a number as typed, a code, or nothing. */
export const valueText = (v: MarkValue): string => (v === null ? '' : String(v));

/** The value in a sentence for the history and the overwritten list: "33", "AB" or "empty". */
export const valueWords = (v: MarkValue): string => (v === null ? 'empty' : String(v));

/** "3 sheets" / "1 sheet". */
export const countOf = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A key that makes a write safe to send twice (the server answers `duplicate: true`). */
export { newRequestId } from '../examsUi';

/** The sentence a button gets when it is disabled and no reason came from the server. */
export const NO_REASON = 'You cannot do this right now.';

/** The text of one exam in a picker: name, term and the classes of its group, so two exams with the same name are told apart (15b-2). */
export function examLabel(x: Pick<MarksExamChoiceDto, 'name' | 'termName' | 'classLabels'>): string {
  const labels = x.classLabels;
  const classes = labels.length <= 2 ? labels.join(', ') : `${labels[0]} to ${labels[labels.length - 1]}`;
  return [x.name, x.termName, classes].filter((v) => v).join(', ');
}
