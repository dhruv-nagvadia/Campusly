/**
 * Flow 15b-1: paths, tabs and small shared texts of marks entry, for the pages b1 to b7 and the Home cards b14. Written with the contract; the UI agents add
 * helpers here instead of copying them into pages. Types, labels, limits and the fixed sentences are in `src/domain/marks.ts`.
 */

/** The menu path of the Marks entry item. `MarksRedirect` sends a Teacher to b3 and every other role to b1 (`/school/marks`). */
export const MARKS_MENU_PATH = '/school/marks';

/**
 * b1 (exam cell, Principal, Trustee and office read): `/schools/:schoolId/exams/marks?exam=<examId>&class=<classId>&page=&panel=open|extend&history=<sheetId>`.
 * `panel=open` is the Open marks entry dialog (b2) and `panel=extend` the Extend deadline dialog; `history` opens the history drawer of one sheet (b15).
 */
export const marksProgressPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/marks${query ? `?${query}` : ''}`;

/** b3 (the teacher's own sheets): `/schools/:schoolId/exams/marks/mine?exam=<examId>&tab=division`. The second tab "My division" lists the class teacher's divisions with a link to b7. */
export const myMarksPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/marks/mine${query ? `?${query}` : ''}`;

/** b4 (the grid): `/schools/:schoolId/exams/marks/sheets/:sheetId?panel=import|history|behalf`. The dialogs b5 and b6 and the drawer b15 are `?panel=` states, so a reload keeps them. */
export const markSheetPath = (schoolId: string, sheetId: string, query = ''): string => `/schools/${schoolId}/exams/marks/sheets/${sheetId}${query ? `?${query}` : ''}`;

/** b7 (class view, read only): `/schools/:schoolId/exams/marks/class/:divisionId?exam=<examId>`. */
export const marksClassViewPath = (schoolId: string, divisionId: string, query = ''): string =>
  `/schools/${schoolId}/exams/marks/class/${divisionId}${query ? `?${query}` : ''}`;

/* ---------- Flow 15b-2 ---------- */

/** b11 (grace marks): `/schools/:schoolId/exams/marks/moderation?exam=<examId>&class=<classId>`. The Principal and the staff the Principal named give grace; the exam cell reads. */
export const marksModerationPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/marks/moderation${query ? `?${query}` : ''}`;

/** b12 (marks register of a division): `/schools/:schoolId/exams/marks/register?exam=<examId>&division=<divisionId>`. */
export const marksRegisterPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/marks/register${query ? `?${query}` : ''}`;

/** b13 (marks settings): `/schools/:schoolId/exams/marks/settings`. */
export const marksSettingsPath = (schoolId: string): string => `/schools/${schoolId}/exams/marks/settings`;

/** b8 (lock and unlock) is a dialog of b1: `?panel=lock` and `?panel=unlock&class=<classId>`; b9 (request a change) is `?panel=change` on b4. */
export const marksLockPanel = (exam: string, classId?: string): string => `exam=${exam}${classId ? `&class=${classId}` : ''}&panel=lock`;

/** b10: the marks change requests in the Approvals inbox are the `marks` type. */
export const marksApprovalsQuery = 'type=marks';

/** The five tabs of the marks area for a role that sees them (b1, b11, b12, b13). */
export const MARKS_TABS = [
  { key: 'progress', label: 'Progress' },
  { key: 'moderation', label: 'Grace marks' },
  { key: 'register', label: 'Register' },
  { key: 'settings', label: 'Settings' },
] as const;
export type MarksTabKey = (typeof MARKS_TABS)[number]['key'];
