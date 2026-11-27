import type { BadgeTone } from '@/components/ui';
import type { ProgressStatusFilter, ProgressStatusKey, SyllabusAlertKind } from '@/api/dto/syllabusProgress';
import { formatDate, formatTime } from '@/lib/format';

const base = (schoolId: string) => `/schools/${schoolId}/syllabus`;

export const progressPath = (schoolId: string): string => `${base(schoolId)}/progress`;
export const reportPath = (schoolId: string): string => `${base(schoolId)}/report`;
export const progressDetailPath = (schoolId: string, divisionId: string, subjectId: string): string => `${base(schoolId)}/progress/${divisionId}/${subjectId}`;
export const TRUST_SYLLABUS_PATH = '/trust/syllabus';

export const STATUS_TONE: Record<ProgressStatusKey, BadgeTone> = { behind: 'danger', one_behind: 'warning', on_track: 'success', ahead: 'info', no_plan: 'neutral' };

export const STATUS_FILTERS: { value: ProgressStatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'behind', label: 'Behind by 2 or more' },
  { value: 'one_behind', label: '1 behind' },
  { value: 'on_track', label: 'On track' },
  { value: 'ahead', label: 'Ahead' },
  { value: 'no_plan', label: 'No plan' },
];

const STATUS_VALUES = STATUS_FILTERS.map((s) => s.value);
export const asStatusFilter = (v: string | null): ProgressStatusFilter => STATUS_VALUES.find((s) => s === v) ?? 'all';

export const ALERT_KIND_LABEL: Record<SyllabusAlertKind, string> = {
  teacher_lag: 'Teacher alert',
  principal_lag: 'Principal alert',
  daily_summary: 'Daily summary',
  plan_reminder_1: 'Plan reminder 1',
  plan_reminder_2: 'Plan reminder 2',
  plan_not_submitted: 'Plan not submitted',
};

export const ALERT_KINDS = Object.keys(ALERT_KIND_LABEL) as SyllabusAlertKind[];

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "20 Oct 2026" from yyyy-mm-dd (read as a local day, so no time zone shift). */
export const dayText = (iso: string): string => formatDate(`${iso}T00:00:00`);

/** "20 Oct 2026, 4:03 pm" from epoch milliseconds. */
export const stamp = (at: number): string => `${formatDate(at)}, ${formatTime(at)}`;

/** "7-B Mathematics (Science)" */
export const divisionSubject = (r: { divisionLabel: string; subjectName: string; streamLabel: string | null }): string => `${r.divisionLabel} ${r.subjectName}${r.streamLabel ? ` (${r.streamLabel})` : ''}`;

/** Error text of the as-of date box, or null when it can be sent. */
export function asOfProblem(value: string, today: string, yearStart: string): string | null {
  if (value === '') return null;
  if (!DATE_RE.test(value)) return 'Enter a date.';
  if (value > today) return 'Choose today or an earlier day.';
  if (value < yearStart) return `Choose a day on or after ${dayText(yearStart)}.`;
  return null;
}

/** A byte order mark at the front of a CSV so Excel reads Gujarati and Hindi text correctly. */
export const CSV_BOM = String.fromCharCode(0xfeff);
