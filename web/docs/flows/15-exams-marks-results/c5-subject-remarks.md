# C5. Subject remarks

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P8, P18, 22 RS14, RSD14) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C5 Subject remarks** | `/schools/:schoolId/exams/results/remarks?exam=&division=&subject=` | Tab **Remarks**; a link from the locked marks sheet (b4) |

Code: `src/features/exams/results/pages/ResultRemarksPage.tsx` (stub today). Calls: `GET /schools/:id/results/remarks?examId=&divisionId=&subjectId=` (`useResultRemarksQuery`), `PUT /schools/:id/results/remarks` (`useSaveResultRemarksMutation`).

Who sees it: a **subject teacher** writes remarks for the division-subjects allotted to them; the **class teacher**, **exam cell** and **Principal** read; the **Principal** may correct after publishing with a reason. Others get 403.

## Purpose
Let each subject teacher add one short remark per student ("Good progress in algebra") that parents see beside the subject marks.

## Content
1. Heading "Subject remarks", pickers for exam, division and subject (only the caller's own combinations for a teacher; the first one chosen), a progress line "18 of 24 remarks written".
2. One row per student in roll order: roll number, name, the marks of the locked sheet (for the teacher's reference), a text box for the remark (200 characters, counter), and "Corrected" with the editor's name when changed after publishing.
3. Buttons **Save remarks** (a teacher before publishing), **Save correction** with a **Reason for the change** box (Principal after publishing).

## Rules and validation
- A remark is 1 to 200 characters; an empty box clears the remark; the error code is `REMARK_LENGTH` with `fields` `remarks.<studentId>`.
- Writing needs a locked sheet (`NO_REMARKS_YET`: "Remarks open when the marks are locked.") and an unpublished division (`PUBLISHED`: "Results are published. Ask the Principal to correct a remark.").
- After publishing only the Principal changes a remark, with a reason of 5 to 200 characters (`REASON_REQUIRED`); a `resultCorrections` row of kind `remark` is written.
- Last write wins and shows `writtenByName`; the page keeps unsaved text if saving fails.

## States to build
Loading, error with **Try again**, no subject allotted (empty state with a link to Marks entry), marks not locked, published (read only for a teacher), saving, saved toast, validation per row, closed year; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Remark boxes are disabled with the reason ("Remarks open when the marks are locked.", "Results are published. Ask the Principal to correct a remark.", "You can read remarks of this class. Only the subject teacher writes them.").

## Responsive
375: each student a card with the box full width; 768 and up: table with the box in the last column; the save bar sticks to the bottom.

## Accessibility
Each box is labelled "Remark for {student}"; counters announced politely; the save bar is a landmark; errors linked to their box.

## Downstream
Remarks show in the parent and student result (c9, c10) and the preview (c2); corrections go to the corrections log (c8).

## Role differences
Subject teacher writes; class teacher, exam cell read; Principal reads and corrects after publishing; Trustee and office have no access.

## Exact copy
- Subject remarks · {n} of {m} remarks written · Save remarks · Save correction · Reason for the change · Corrected
- Remarks open when the marks are locked. · Results are published. Ask the Principal to correct a remark.

## Built
Built (2026-10-24): `src/features/exams/results/pages/ResultRemarksPage.tsx` with styles `results/resultRemarks.module.css`, under the shared `ResultsTabs` and `ResultsQueryState`. Exam picker, one card per division and subject (written of students, status, "Your subject") as links, then one box per student (200 characters with a counter, roll and name, "Corrected" and the writer) and a sticky save bar: **Save remarks** (disabled with "Nothing is changed yet.") or, after publishing for the Principal, **Save correction** with a required **Reason for the change** (5 to 200). Only changed rows are sent; field errors `remarks.<studentId>` show on their box; the typed text stays when a save fails. Boxes are disabled with the server's reason line for a teacher after publishing and for readers. A locked mark sheet (b4) shows a **Subject remarks** link in its locked banner (`MarkSheetView.tsx`). The rows are a list of grid rows (stacked on a phone, name beside the box from 640), not a table, so there is one set of boxes. Not browser-checked at 375, 768, 1440, 1920 or in Dark. UI tests: `results/resultsFamily.ui.test.tsx`.
