/**
 * Flow 14a-3: paths and small shared texts of the school calendar, for the staff pages (a15, a16) and the parent page (a17). Written with the
 * contract; the UI agents add helpers here instead of copying them into pages. Types, labels and limits are in `src/domain/calendar.ts`.
 */

/** a15 (staff): `?year=<yearId>&month=<yyyy-mm>&type=&classId=&visibility=&q=&view=month|list&entry=<entryId>` (the drawer a16 is `?entry=<id>` or `?entry=new`, the Flow 6 dates drawer a15b is `?panel=flow6`). */
export const schoolCalendarPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/communication/calendar${query ? `?${query}` : ''}`;

/** The menu path that opens the active school's calendar (`ActiveSchoolRedirect`). */
export const SCHOOL_CALENDAR_MENU_PATH = '/school/calendar';

/** a17 (parent): `?month=<yyyy-mm>&child=<studentId>`. */
export const PARENT_CALENDAR_PATH = '/parent/calendar';
export const parentCalendarPath = (query = ''): string => `${PARENT_CALENDAR_PATH}${query ? `?${query}` : ''}`;

export const NOT_BUILT_YET = 'Built in the next step.';
