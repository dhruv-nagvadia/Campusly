# B11. Grace marks (moderation)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 4 M28 to M30, 21 "15b-2 contract", MG1, MG2, MK6, MK7) | Part: **15b-2** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **B11 Grace marks** | `/schools/:schoolId/exams/marks/moderation?exam=<examId>&class=<classId>` | Menu **Grace marks** (Exams group; redirect `/school/marks-moderation`), the tab **Grace marks** of the marks area, the Principal's Home card |

Code: `src/features/exams/marks/pages/MarksModerationPage.tsx`, `parts/GraceDialogs.tsx`, `parts/MarksTabs.tsx`. Calls: `GET /marks/moderation`, `POST /marks/moderation/grace`, `DELETE /marks/moderation/grace/:gid`, `POST /marks/export` (kind `moderation`).

Who sees it: the **Principal** and the **staff the Principal named** give grace; the **exam cell** reads. Others get "You cannot see this page."

## Purpose
Give a few marks to papers that miss the pass mark by a little, under the school's limits, with every grace flagged and recorded.

## Content
1. Header **Grace marks** with **Export grace record** (CSV); the tab strip (Progress, Grace marks, Register, Settings).
2. **Exam** and **Class** selects (a class shows "(not locked)" or "3 waiting"). The limit line: "Grace of up to 2 marks, in at most 2 subjects for one student."
3. A state alert instead of the list when grace cannot be given: not locked ("Lock the class first. Grace is given on locked marks."), exam type not used, grace switched off (limit 0), result published. A waiting marks change for the class shows a warning that it must be decided before publishing.
4. Four figures: Papers listed, Grace given, Waiting, Students.
5. The list (table from 1024, cards below): a tick, student with roll and division, subject, total out of max, pass mark, "needs 2", the grace choice (+1 to the most allowed), the new total, and **Remove grace** for a given grace. Chips: "+2 grace", "grace no longer needed", "A change is waiting". A row that cannot get grace says why.
6. **Give grace to selected (n)** and **Give grace to all listed**; each opens a dialog with an optional note (up to 200 characters).
7. **Grace record**: every grace given or removed with totals, who and when, the limit and the pass mark of that day.

## Rules and validation
- Lines are the paper totals 1 up to the limit marks under the pass mark in marks (rounded up); a given grace never lifts a total above the pass mark; whole marks only (`OVER_LIMIT`).
- At most the subject limit per student (`TOO_MANY_SUBJECTS`: "Grace is limited to 2 subjects for one student."); with "all" such a student is skipped and the toast says how many.
- Needs a locked class (`NOT_LOCKED`), a used exam type (`GRACE_NOT_USED`) and no published result (`RESULT_PUBLISHED`).
- Removing keeps the record; the total goes back to the entered marks.
- A repeated request (`clientRequestId`) gives once.

## States to build
Loading, error with **Try again**, no exam locked yet, each state alert, no paper within the limit ("No paper is within 2 marks of passing."), nothing selected (button off), giving (spinner), server errors inside the dialog, read only for the exam cell with the reason, Light and Dark; 375, 768, 1440, 1920.

## Locked fields
The ticks and the grace choice are disabled with the row's reason; **Give grace** buttons are off with "Only the Principal and the people the Principal named give grace." for a reader.

## Responsive
375 and 768: one card per paper with the tick, facts, grace choice and Remove; 1024 and up: a table inside its own scroll box. The record is a stack of cards. No horizontal scroll of the page.

## Accessibility
Row ticks are named "Select {student}, {subject}"; the header tick selects every row that can get grace; dialogs trap focus; counts are text, not colour alone.

## Downstream
Totals on b4, b7 and b12 add the grace and say "+2 grace"; the result of 15c reads the total; the family sees the grace only when the setting says so; audit log and sheet history record each grace.

## Role differences
Principal and named staff give; exam cell reads; Trustee, office and teachers do not see the page.

## Exact copy
- Grace marks · Give a few marks to papers just under the pass mark. · Grace of up to {n} marks, in at most {n} subjects for one student.
- Give grace to selected ({n}) · Give grace to all listed · Remove grace · Grace given on {n} papers. Each is flagged on the mark sheet. · Grace removed. The total is back to the entered marks.

## Built (2026-10-24)
Built with the 15b-2 UI. UI tests in `src/features/exams/marks/marksLock.ui.test.tsx` (list, give to a chosen paper, remove with the record kept).
