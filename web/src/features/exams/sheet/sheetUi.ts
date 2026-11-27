/**
 * Flow 15a-2: paths and small shared helpers of the date sheet (a7 to a9), hall tickets (a10, a11), the family Exams tab (a12, a13) and the Home cards
 * (a14). Types and sentences are in `src/domain/examSchedule.ts` and `src/api/dto/examSheet.ts`.
 */
import type { BadgeTone } from '@/components/ui';
import type { DateSheetStatus, PaperCheckState } from '@/api/dto/examSheet';
import { dayAndDate } from '@/domain/examSchedule';
import { formatDate } from '@/lib/format';

/** a7: `/schools/:schoolId/exams/:examId/datesheet?class=<classId>&dialog=send|postpone|suggest&paper=<paperId>`. */
export const dateSheetPath = (schoolId: string, examId: string, query = ''): string => `/schools/${schoolId}/exams/${examId}/datesheet${query ? `?${query}` : ''}`;
/** a10: `/schools/:schoolId/exams/:examId/tickets?class=<classId>`. */
export const hallTicketsPath = (schoolId: string, examId: string, query = ''): string => `/schools/${schoolId}/exams/${examId}/tickets${query ? `?${query}` : ''}`;
/** a11 for staff: one ticket to preview and print. */
export const staffTicketPath = (schoolId: string, ticketId: string): string => `/schools/${schoolId}/exams/tickets/${ticketId}`;

export const PARENT_EXAMS_PATH = '/parent/exams';
export const STUDENT_EXAMS_PATH = '/student/exams';
export const parentExamsPath = (childId?: string): string => (childId ? `${PARENT_EXAMS_PATH}?child=${childId}` : PARENT_EXAMS_PATH);
export const parentTicketPath = (ticketId: string): string => `${PARENT_EXAMS_PATH}/tickets/${ticketId}`;
export const studentTicketPath = (ticketId: string): string => `${STUDENT_EXAMS_PATH}/tickets/${ticketId}`;
/** The public check page a printed ticket points to (no sign-in, no student name). */
export const publicTicketPath = (code: string): string => `/public/hall-ticket/${code}`;

export const CHECK_TONE: Record<PaperCheckState, BadgeTone> = { ok: 'success', warn: 'warning', fail: 'danger' };
export const SHEET_TONE: Record<DateSheetStatus, BadgeTone> = { none: 'neutral', draft: 'warning', sent: 'success' };
export const SHEET_WORD: Record<DateSheetStatus, string> = { none: 'Not started', draft: 'Draft', sent: 'Sent' };

/** "Sent, version 2", "Draft" or "Not started". */
export const sheetWord = (status: DateSheetStatus, version: number): string => (status === 'sent' ? `Sent, version ${version}` : SHEET_WORD[status]);

/** "09:00 to 11:00", "09:00" or "No time yet". */
export function timeRange(start: string | null, end: string | null): string {
  if (start && end) return `${start} to ${end}`;
  return start ?? 'No time yet';
}

/** "Wed 9 Dec" for a date, "No date yet" for none. */
export const dayText = (date: string | null): string => (date ? dayAndDate(date) : 'No date yet');

/** "9 Dec 2026 to 21 Dec 2026" or one date. */
export function rangeText(from: string, to: string): string {
  return from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;
}

/** "3 families" / "1 family". */
export const familiesText = (n: number): string => `${n} ${n === 1 ? 'family' : 'families'}`;

/** The text of an epoch time as "9 Dec, 2:30 pm" (a short stamp for the change log). */
export function stampText(at: number): string {
  const d = new Date(at);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${formatDate(d)}, ${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/** A key that makes a write safe to send twice. */
export const newKey = (): string => `req_${Math.random().toString(36).slice(2, 10)}`;

/** Is a hall ticket page opened from a family workspace (so it never shows staff controls)? */
export type TicketViewer = 'staff' | 'parent' | 'student';
