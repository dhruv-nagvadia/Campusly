import type { PlanChapterDto, PlanChapterInputDto, PlanDto, PlanRequestDto } from '@/api/dto/syllabus';
import { formatDate } from '@/lib/format';

/** Reason of a date-change request and of "Not for this division" (brief 3.5 and 3.4): 10 to 200 characters. */
export const PLAN_REASON_MIN = 10;
export const PLAN_REASON_MAX = 200;
/** Note on rejecting a date-change request: 3 to 200 characters. */
export const PLAN_NOTE_MIN = 3;

/** One chapter row as the person is editing it. A blank date is ''. */
export interface DraftRow {
  chapterId: string;
  start: string;
  end: string;
  excluded: boolean;
  excludeReason: string;
}

export interface RowErrors {
  start?: string;
  end?: string;
  reason?: string;
}

/** "12 Nov 2026" from "2026-11-12", read as a calendar day so the time zone never moves it. */
export const planDay = (iso: string): string => formatDate(`${iso}T00:00:00`);

/** "12 Nov 2026 to 20 Nov 2026", or "No date yet". */
export function planRange(start: string | null, end: string | null): string {
  return start && end ? `${planDay(start)} to ${planDay(end)}` : 'No date yet';
}

/** Rows in the division's order (the order the server sent, sorted by its `order`). */
export function draftFrom(plan: PlanDto): DraftRow[] {
  return [...plan.chapters]
    .sort((a, b) => a.order - b.order)
    .map((c) => ({ chapterId: c.chapterId, start: c.start ?? '', end: c.end ?? '', excluded: c.excluded, excludeReason: c.excludeReason ?? '' }));
}

/** Changes whenever the saved dates, order or exclusions of a plan change: the page resets its draft when it does. */
export function planKey(plan: PlanDto): string {
  return `${plan.divisionId}|${plan.subjectId}|${[...plan.chapters]
    .sort((a, b) => a.order - b.order)
    .map((c) => `${c.chapterId}:${c.start ?? ''}:${c.end ?? ''}:${c.excluded ? 1 : 0}`)
    .join(',')}`;
}

export const draftSignature = (rows: DraftRow[]): string => rows.map((r) => `${r.chapterId}:${r.start}:${r.end}:${r.excluded ? 1 : 0}:${r.excludeReason}`).join('|');

/** How many things differ from the saved plan: changed chapters, plus one when the order is different. */
export function changeCount(base: DraftRow[], draft: DraftRow[]): number {
  const before = new Map(base.map((r) => [r.chapterId, r]));
  let n = 0;
  for (const r of draft) {
    const b = before.get(r.chapterId);
    if (!b || b.start !== r.start || b.end !== r.end || b.excluded !== r.excluded || (r.excluded && b.excludeReason !== r.excludeReason)) n += 1;
  }
  if (base.map((r) => r.chapterId).join() !== draft.map((r) => r.chapterId).join()) n += 1;
  return n;
}

/** Moves the row at `from` to `to` (both inside the list); any other call returns the list unchanged. */
export function moveRow(rows: DraftRow[], from: number, to: number): DraftRow[] {
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const next = [...rows];
  const [row] = next.splice(from, 1);
  if (row) next.splice(to, 0, row);
  return next;
}

/** The order numbers the server sent, in ascending order: handed out again to the rows in their new sequence, so a gap or another first number is kept. */
export const orderSlots = (plan: PlanDto): number[] => plan.chapters.map((c) => c.order).sort((a, b) => a - b);

export function toInput(rows: DraftRow[], slots: number[]): PlanChapterInputDto[] {
  return rows.map((r, i) => {
    const order = slots[i] ?? i + 1;
    if (r.excluded) return { chapterId: r.chapterId, start: null, end: null, order, excluded: true, reason: r.excludeReason };
    return { chapterId: r.chapterId, start: r.start || null, end: r.end || null, order, excluded: false };
  });
}

/** Page checks before anything is sent: both dates or none, end not before start, both inside the year. Excluded rows take no dates. */
export function checkRows(rows: DraftRow[], yearStart: string, yearEnd: string): Record<string, RowErrors> {
  const out: Record<string, RowErrors> = {};
  const bounds = `Use a date from ${planDay(yearStart)} to ${planDay(yearEnd)}.`;
  for (const r of rows) {
    if (r.excluded) continue;
    const e: RowErrors = {};
    if ((r.start === '') !== (r.end === '')) {
      if (r.start === '') e.start = 'Enter both dates, or clear both.';
      else e.end = 'Enter both dates, or clear both.';
    } else if (r.start !== '' && r.end !== '') {
      if (r.start < yearStart || r.start > yearEnd) e.start = bounds;
      if (r.end < yearStart || r.end > yearEnd) e.end = bounds;
      if (!e.start && !e.end && r.end < r.start) e.end = 'End cannot be before the start.';
    }
    if (e.start || e.end) out[r.chapterId] = e;
  }
  return out;
}

/** Server field messages (`chapters.2.end`) laid on the chapter at that position of what was sent. */
export function rowErrorsFromServer(fields: Record<string, string>, sent: DraftRow[]): Record<string, RowErrors> {
  const out: Record<string, RowErrors> = {};
  for (const [name, message] of Object.entries(fields)) {
    const m = /^chapters\.(\d+)\.(start|end|reason)$/.exec(name);
    const row = m ? sent[Number(m[1])] : undefined;
    if (!m || !row) continue;
    const field = m[2] as keyof RowErrors;
    out[row.chapterId] = { ...out[row.chapterId], [field]: message };
  }
  return out;
}

export const hasErrors = (errors: Record<string, RowErrors>): boolean => Object.keys(errors).length > 0;

/** "1 of 12" style line used by the summary and the teacher list. */
export function datedCount(chapters: PlanChapterDto[]): { dated: number; active: number } {
  const active = chapters.filter((c) => !c.excluded);
  return { dated: active.filter((c) => c.start && c.end).length, active: active.length };
}

/** The open request of a chapter, if the plan lists it. */
export const requestOf = (plan: PlanDto, chapter: PlanChapterDto): PlanRequestDto | undefined =>
  chapter.openRequestId ? plan.requests.find((r) => r.id === chapter.openRequestId) : undefined;

/** "Term 1" or "the whole year": the words of a lock in a sentence. */
export const lockWords = (termName: string, termId: string | null): string => (termId === null ? 'the whole year' : termName);

export const plural = (n: number, one: string, many: string = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
