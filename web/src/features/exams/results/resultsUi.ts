/**
 * Flow 15c-1: paths, tabs and small shared texts of results to parents, for the pages c1 to c10 and the Home cards c12. Written with the contract; the UI agents
 * add helpers here instead of copying them into pages. Types, labels, limits, error codes and the fixed sentences are in `src/domain/results.ts`.
 */

/** The menu path of the "Results to parents" item (leaders, exam cell) and of the Teacher's "Results" item. `ResultsRedirect` sends a Teacher to the tracker (c6) and every other role to c1. */
export const RESULTS_MENU_PATH = '/school/results';

/**
 * c1 (Principal, exam cell, office and Trustee read): `/schools/:schoolId/exams/results?exam=<examId>&panel=preview|send|publish|schedule|withdraw|corrections&class=<classId>&division=<divisionId>&student=<studentId>`.
 * Dialogs and drawers are `?panel=` states, so a reload keeps them: `preview` (c2), `send` and `publish` and `schedule` (c4), `withdraw` and `corrections` (c8).
 */
export const resultsBoardPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/results${query ? `?${query}` : ''}`;

/** c3 (what parents see): `/schools/:schoolId/exams/results/settings`. The Principal edits; the exam cell reads. */
export const resultsSettingsPath = (schoolId: string): string => `/schools/${schoolId}/exams/results/settings`;

/** c5 (subject remarks): `/schools/:schoolId/exams/results/remarks?exam=<examId>&division=<divisionId>&subject=<subjectId>`. The locked mark sheet (b4) links here. */
export const resultsRemarksPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/results/remarks${query ? `?${query}` : ''}`;

/** c6 (acknowledgement tracker): `/schools/:schoolId/exams/results/tracker/:divisionId?exam=<examId>&filter=not_acknowledged`. Without a division the page opens the first one the caller may see. */
export const resultsTrackerPath = (schoolId: string, divisionId?: string, query = ''): string =>
  `/schools/${schoolId}/exams/results/tracker${divisionId ? `/${divisionId}` : ''}${query ? `?${query}` : ''}`;

/** c7 (re-check requests): `/schools/:schoolId/exams/results/rechecks?exam=<examId>&status=open|overdue|answered|all&page=`. */
export const resultsRechecksPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/results/rechecks${query ? `?${query}` : ''}`;

/** c9 (parent): the results of one child, and one result. `?child=<studentId>`. */
export const PARENT_RESULTS_PATH = '/parent/exams/results';
export const parentResultsPath = (childId?: string): string => (childId ? `${PARENT_RESULTS_PATH}?child=${childId}` : PARENT_RESULTS_PATH);
export const parentResultPath = (publicationId: string, childId?: string): string => `${PARENT_RESULTS_PATH}/${publicationId}${childId ? `?child=${childId}` : ''}`;

/** c10 (student): the student's own results, from the class the school sets. */
export const STUDENT_RESULTS_PATH = '/student/exams/results';
export const studentResultPath = (publicationId: string): string => `${STUDENT_RESULTS_PATH}/${publicationId}`;

/** b10-style: the publish requests and the guardian limits in the Approvals inbox are the `results` type. */
export const resultsApprovalsQuery = 'type=results';

/** The tabs of the staff results area: c1, c3, c5, c6, c7. A teacher sees Tracker, Remarks and Re-checks; the Principal and the exam cell see all five; a Trustee and the office see Classes only. */
export const RESULTS_TABS = [
  { key: 'classes', label: 'Classes' },
  { key: 'tracker', label: 'Tracker' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'rechecks', label: 'Re-checks' },
  { key: 'settings', label: 'What parents see' },
] as const;
export type ResultsTabKey = (typeof RESULTS_TABS)[number]['key'];

/** A key that makes a write safe to send twice. */
export const newKey = (): string => `req_${Math.random().toString(36).slice(2, 10)}`;
