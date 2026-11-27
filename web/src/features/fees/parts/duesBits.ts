import type { DefaulterRowDto, ReminderLogRowDto } from '@/api/dto/dues';
import { formatDate, formatDateTime } from '@/lib/format';

/** Paths, CSV helpers and small shared pieces of the dues screens (Flow 12b: defaulters, demand notice, reminders log). */

export const defaultersPath = (schoolId: string): string => `/schools/${schoolId}/fees/defaulters`;

/** The demand notice route for the given children (comma separated in the address). */
export const noticePath = (schoolId: string, ids: string[]): string => `${defaultersPath(schoolId)}/notice?ids=${ids.join(',')}`;

export const fineRemindersPath = (schoolId: string): string => `/schools/${schoolId}/fees/fine-reminders`;

/** The reminders log, optionally searching one child (name or admission number). */
export const remindersPath = (schoolId: string, search?: string): string => `/schools/${schoolId}/fees/reminders${search ? `?q=${encodeURIComponent(search)}` : ''}`;

export const feesTabPath = (schoolId: string, studentId: string): string => `/schools/${schoolId}/students/${studentId}?tab=fees`;

/** A CSV cell. A cell that starts like a formula is kept as text when the file opens in a spreadsheet. */
export const csvText = (value: string): string => {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const rupees = (paise: number): string => (paise / 100).toFixed(2);

/** The defaulters as CSV. Amounts are in rupees; the mobile number stays masked, as on screen. */
export function defaultersCsv(rows: DefaulterRowDto[]): string {
  const head = ['Child', 'Admission no.', 'Class', 'Parent', 'Mobile', 'Overdue', 'Fine', 'Oldest due date', 'Days overdue', 'Last reminder'];
  const lines = rows.map((r) =>
    [
      csvText(r.name),
      csvText(r.admissionNo),
      csvText(r.className),
      csvText(r.parentName),
      csvText(r.parentMobile),
      rupees(r.overdue),
      rupees(r.fine),
      csvText(formatDate(r.oldestDue)),
      String(r.days),
      csvText(r.lastReminder ? `${formatDate(r.lastReminder.at)}, ${r.lastReminder.label}` : 'Never'),
    ].join(','),
  );
  return `${[head.join(','), ...lines].join('\n')}\n`;
}

/** The reminders log as CSV, every column of the table plus the reason of a skipped row. */
export function remindersCsv(rows: ReminderLogRowDto[]): string {
  const head = ['Date and time', 'Child', 'Class', 'Type', 'Step', 'Channel', 'Result', 'Reason', 'Amount', 'By'];
  const lines = rows.map((r) => [csvText(formatDateTime(r.at)), csvText(r.studentName), csvText(r.className), csvText(r.kind), csvText(r.stepLabel), csvText(r.channel), csvText(r.result), csvText(r.reason), rupees(r.amount), csvText(r.by)].join(','));
  return `${[head.join(','), ...lines].join('\n')}\n`;
}
