# C8. Withdraw and corrections (dialog and drawer on c1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P17, P19, 22 RS17 to RS19, RSD7) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C8 Withdraw** | `/schools/:schoolId/exams/results?exam=&panel=withdraw&division=` | **Withdraw** on a Published row of c1 |
| **C8 Corrections log** | `?panel=corrections&division=` | **Corrections** on a row of c1 |

Code: `src/features/exams/results/parts/ResultWithdrawDialog.tsx` and `parts/ResultCorrectionsDrawer.tsx` (to build). Calls: `POST /schools/:id/results/publications/:pid/withdraw` (`useWithdrawResultMutation`), `GET /results/publications/:pid/corrections` (`useResultCorrectionsQuery`).

Who sees it: the **Principal** withdraws; the **Principal** and the **exam cell** read the log. Others do not see the buttons.

## Purpose
Take a published result back from families when it is wrong, and show every later correction of a mark or remark so the school can account for it.

## Content: Withdraw
1. Heading "Withdraw results of {division}?" and "Parents will see 'This result has been withdrawn by the school and will be shared again.' They are told. Acknowledgements and re-checks stay on record."
2. **Why are you withdrawing?** (required, 5 to 200 characters, counter).
3. Buttons **Withdraw** (danger, disabled until valid), **Cancel**. Toast "Results of Class 7-A withdrawn. Families have been told."

## Content: Corrections log
A drawer "Corrections, Class 7-A" listing newest first: date and time, kind (Mark, Remark, Withdrawn, Republished), student, subject, old and new text, reason, request number (for a marks change), who. A filter by kind and **Export** (CSV of kind corrections).

## Rules and validation
- Withdraw only a Published division (`NOT_PUBLISHED`); `REASON_REQUIRED` for a short reason.
- Withdrawal sets the family view to the withdrawn message with no marks (RS18); a Withdrawn row can be sent or published again (version plus one, acknowledge again, `notifyRepublished`).
- A corrected mark after publishing shows "Corrected on {date}" on that student's result and sends one `notifyUpdated` message per student per day (RS17); the class is never withdrawn by the system.
- A withdrawn row is excluded from the trend and from "Seen by parents" of the new version until reopened.

## States to build
Loading log, empty ("No corrections yet."), error with **Try again**, withdrawing spinner, already withdrawn, closed year (buttons off); Light and Dark; 375, 768, 1440, 1920.

## Locked fields
**Withdraw** is disabled with "Only the Principal withdraws results." or "This year is closed."

## Responsive
375: dialog and drawer fill the screen; 768 and up: dialog about 36 rem; drawer 28 rem from the right.

## Accessibility
Dialog labelled by its heading; the log is a list with a label; Escape closes (not while saving).

## Downstream
Family views (c9, c10), tracker (c6), Home cards (c12), report card warning (15c-3); the log feeds exports and the audit trail.

## Role differences
Principal: withdraw and read. Exam cell: read. Others: none.

## Exact copy
- Withdraw · Why are you withdrawing? · Corrections · No corrections yet.
- This result has been withdrawn by the school and will be shared again.
- Results of {division} withdrawn. Families have been told.

## Built
Built (2026-10-25): `parts/ResultWithdrawDialog.tsx` (reason 5 to 200 with counter, republish note, report-card warning passed to the board) and `parts/ResultCorrectionsDrawer.tsx` (log newest first, kind filter, Export CSV, 'No corrections yet.'). Both are division-level and open from the board's `?panel=withdraw|corrections`. Not browser-checked. UI test: `results/results.ui.test.tsx`.
