import type { BadgeTone } from '@/components/ui';
import type { PlanChapterStatus } from '@/api/dto/syllabus';
import type { ProgressFiguresDto, ProgressStatusKey, TickEventDto, TickKind } from '@/api/dto/syllabusProgress';
import { plural } from '../syllabusUi';
import { planDay } from './planDraft';

export { planDay, planRange } from './planDraft';
export { plural };

/** Where the "back" link of the detail page goes, set by the page that links to it (`?from=`). */
export type DetailFrom = 'mine' | 'class' | 'progress';

const base = (schoolId: string) => `/schools/${schoolId}/syllabus`;
export const minePath = (schoolId: string, tab?: 'class'): string => `${base(schoolId)}/mine${tab ? `?tab=${tab}` : ''}`;
export const myDatesPath = (schoolId: string): string => `${base(schoolId)}/dates`;
export const progressPath =(schoolId: string): string => `${base(schoolId)}/progress`;
export const detailPath = (schoolId: string, divisionId: string, subjectId: string, from?: DetailFrom): string =>
  `${base(schoolId)}/progress/${divisionId}/${subjectId}${from && from !== 'progress' ? `?from=${from}` : ''}`;

export const STATUS_TONE: Record<ProgressStatusKey, BadgeTone> = { behind: 'danger', one_behind: 'warning', on_track: 'success', ahead: 'info', no_plan: 'neutral' };

export const CHAPTER_STATUS: Record<PlanChapterStatus, { label: string; tone: BadgeTone }> = {
  no_date: { label: 'No date', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
};

export const REASON_MIN = 10;
export const REASON_MAX = 200;

/** Adds whole days to a yyyy-mm-dd date, read as a calendar day so the time zone never moves it. */
export function addDays(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** "20 Oct" without the year, for short helper lines. */
export function shortDay(iso: string): string {
  return planDay(iso).replace(/ \d{4}$/, '');
}

/** "Planned 12 Nov 2026 to 20 Nov 2026" or "No dates yet". */
export const plannedText = (start: string | null, end: string | null): string => (start && end ? `Planned ${planDay(start)} to ${planDay(end)}` : 'No dates yet');

/** "4 of 12 chapters, 33% covered" */
export const coveredText = (f: Pick<ProgressFiguresDto, 'chaptersDone' | 'chaptersActive' | 'percent'>): string =>
  `${f.chaptersDone} of ${plural(f.chaptersActive, 'chapter')}, ${f.percent}% covered`;

/** "Planned by today: 6 chapters" */
export const plannedByText = (f: Pick<ProgressFiguresDto, 'plannedByToday'>): string => `Planned by today: ${plural(f.plannedByToday, 'chapter')}`;

export const EVENT_LABEL: Record<TickKind, string> = { tick: 'Ticked', undo: 'Undone', office_add: 'Added by the office', office_undo: 'Undone by the office' };

/** "Chapter 5 Linear equations, Solving by trial" */
export const eventTarget = (e: TickEventDto): string => (e.topicName ? `${e.chapterName}, ${e.topicName}` : e.chapterName);

/** The date range the tick date may use for a teacher: back `backDateDays` from today, not before the year start. */
export function tickRange(today: string, backDateDays: number, yearStart?: string): { min: string; max: string } {
  const back = addDays(today, -backDateDays);
  return { min: yearStart && yearStart > back ? yearStart : back, max: today };
}

/** The message for a date outside the range, or undefined. */
export function dateProblem(value: string, range: { min: string; max: string }): string | undefined {
  if (!value) return 'Choose the date the teaching was completed.';
  if (value < range.min || value > range.max) return `Choose a date from ${shortDay(range.min)} to ${shortDay(range.max)}.`;
  return undefined;
}

/** Errors that mean the page shows old data: the page reads again after one of these. */
export const STALE_CODES = ['CHAPTER_DROPPED', 'CHAPTER_EXCLUDED', 'CHAPTER_NOT_FOUND', 'TOPIC_NOT_FOUND', 'ALREADY_DONE', 'NOT_DONE', 'NOT_PUBLISHED'];
