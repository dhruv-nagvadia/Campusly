/**
 * Flow 15a-1: paths, tabs and small shared texts of exam setup, for the pages a1 to a6. Written with the contract; the UI agents add helpers here
 * instead of copying them into pages. Types, labels, limits and the fixed sentences are in `src/domain/exams.ts`.
 */
import type { BadgeTone } from '@/components/ui';
import type { ExamStatus, SetupState } from '@/domain/exams';
import { id } from '@/lib/ids';
import { formatDate } from '@/lib/format';

/** The menu path that opens the active school's exam list (`ExamsRedirect`). Teachers, leaders, the Administrative Officer and the Vice Principal all use it. */
export const EXAMS_MENU_PATH = '/school/exams';

/** a1: `/schools/:schoolId/exams?year=<yearId>&term=<termId>&group=<groupId>&status=&q=&dialog=pack|copy` (a3 is the dialog on this page, `?dialog=`). */
export const examsPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams${query ? `?${query}` : ''}`;

/** a2: one exam, `/schools/:schoolId/exams/:examId`; `/exams/new` is the same page with an empty form. */
export const examSetupPath = (schoolId: string, examId: string, query = ''): string => `/schools/${schoolId}/exams/${examId}${query ? `?${query}` : ''}`;
export const newExamPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/new${query ? `?${query}` : ''}`;

/** a4: `?year=<yearId>&scheme=<schemeId>` (a scheme opens in the editor on the right, or full screen on a phone). */
export const gradingPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/grading${query ? `?${query}` : ''}`;

/** a5: `?year=<yearId>&group=<groupId>&term=<termId|year>` (one tab per term and group). */
export const formulaPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/formula${query ? `?${query}` : ''}`;

/** a6: exam settings, exam groups and the exam cell. */
export const examSettingsPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/settings${query ? `?${query}` : ''}`;

/** The tab strip of the setup pages: Exams (a1), Grading scales (a4), Term formula (a5), Exam settings (a6). The last three show only when `ExamListDto.can.viewSetup`. */
export const EXAM_TABS = [
  { key: 'exams', label: 'Exams', path: examsPath },
  { key: 'grading', label: 'Grading scales', path: gradingPath },
  { key: 'formula', label: 'Term formula', path: formulaPath },
  { key: 'settings', label: 'Exam settings', path: examSettingsPath },
] as const;
export type ExamTabKey = (typeof EXAM_TABS)[number]['key'];

export const NOT_BUILT_YET = 'Built in the next step.';

/* ---------- helpers added by the 15a-1 screens ---------- */

export const STATUS_TONE: Record<ExamStatus, BadgeTone> = { planned: 'neutral', scheduled: 'info', marks_entry: 'accent', locked: 'warning', published: 'success' };
export const SETUP_TONE: Record<SetupState, BadgeTone> = { none: 'neutral', draft: 'warning', ready: 'success' };
export const SETUP_WORD: Record<SetupState, string> = { none: 'No formula', draft: 'Draft', ready: 'Ready' };

/** "12 Oct 2026 to 24 Oct 2026", one date, or "No dates". */
export function dateRangeText(from: string | null, to: string | null): string {
  if (!from && !to) return 'No dates';
  if (from && to && from !== to) return `${formatDate(from)} to ${formatDate(to)}`;
  return formatDate((from ?? to) as string);
}

/** A key that makes a create safe to send twice (the server answers `duplicate: true`). */
export const newRequestId = (): string => id('req');

/** Whole number from typed text, or NaN. */
export const wholeOf = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
/** Number with at most one decimal from typed text, or NaN. */
export const tenthsOf = (t: string): number => (/^\d+(\.\d)?$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
export const digitsOnly = (v: string): string => v.replace(/[^\d]/g, '');
export const decimalOnly = (v: string): string => v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');

/** "1 exam" / "3 exams". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The unit of a number shown with at most one decimal and no trailing zero. */
export const tidy = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''));
