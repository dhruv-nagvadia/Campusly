# C10. Student Results (read only)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P22, 22 RS22, RSD21) | Part: **15c-1** | Surface: responsive web (phone first).

| Screen | Route | Entry |
|---|---|---|
| **C10 Results list** | `/student/exams/results` | The Student Exams tab (a13) |
| **C10 One result** | `/student/exams/results/:publicationId` | A row of the list |

Code: `src/features/exams/sheet/pages/FamilyResultsPages.tsx` (`StudentResultsPage`, `StudentResultPage`, stubs today) using `parts/ResultView.tsx` (`viewer="student"`). Calls: `GET /student/exams/results` (`useStudentResultsQuery`), `GET /student/exams/results/:pid` (`useStudentResultQuery`).

Who sees it: a **student** from the class chosen in the result settings (default Class 6). Below it the list answers state `class_not_allowed` and the single result is 403 `CLASS_NOT_ALLOWED`.

## Purpose
Let an older student read their own published results, read only, as their parents do.

## Content
1. The list: published exams of the student's class with headline and the Corrected tag; a withdrawn row says "This result has been withdrawn by the school and will be shared again."
2. The result: the same view as c9 (marks, grades, remarks, class figures as the school allows, trend, rank only when on), with no **Acknowledge** and no re-check form; where the parent would acknowledge the screen says "Your parents acknowledge the result."; re-check reads "Your parents can ask for a re-check."
3. Below the allowed class: "Results are shown to students from a higher class. Your parents can see your results."

## Rules and validation
- Opening writes a view of kind student, not counted in "Seen by parents" (RS11, RS22).
- `acknowledgement.canAcknowledge` false and every `recheck.canAsk` false (RS12, RS15).
- A limited guardian does not affect the student's own login (RSD12).
- Nothing is writable; a closed year is the same as an open one (read only).

## States to build
Loading, error with **Try again**, below the allowed class, no results, withdrawn, 404, a student with ML, AB or EX rows; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
No field is editable; no disabled controls are drawn (the sentences above replace them).

## Responsive
As c9: cards at 375, table from 768.

## Accessibility
As c9: caption, arrows with text, headings in order, no controls to focus except the list rows and the back link.

## Downstream
Writes the student view only; no effect on the tracker counts.

## Role differences
Student only; parents use c9.

## Exact copy
- Results · Your parents acknowledge the result. · Your parents can ask for a re-check.
- Results are shown to students from a higher class. Your parents can see your results.

## Built
Built (2026-10-24): `StudentResultsPage` and `StudentResultPage` in `src/features/exams/sheet/pages/FamilyResultsPages.tsx`, the same list and `ResultView` as c9 with `viewer="student"`: no Acknowledge, no re-check form; the lines "Your parents acknowledge the result." and "Your parents can ask for a re-check." replace them; the `class_not_allowed` sentence and the 403 `CLASS_NOT_ALLOWED` answer have their own states. Not browser-checked at 375, 768, 1440, 1920 or in Dark. UI tests: `results/resultsFamily.ui.test.tsx` (group `15c-1-ui`).
