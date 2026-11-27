# C2. Result preview (dialog on c1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P5 to P7, P14 to P16, 22 RS7 to RS10, RS25) | Part: **15c-1** | Surface: responsive web.

| Dialog | Route | Entry |
|---|---|---|
| **C2 Result preview** | `/schools/:schoolId/exams/results?exam=&panel=preview&class=&division=&student=` | **Preview** on a class or division row of c1; also the preview inside c3 (a plain sample) |

Code: `src/features/exams/results/parts/ResultPreviewDialog.tsx` (to build) using `parts/ResultView.tsx` (`viewer="preview"`, the one component shared with c9 and c10). Call: `GET /schools/:id/results/preview?examId=&classId=&divisionId=&studentId=` (`useResultPreviewQuery`).

Who sees it: **Principal, exam cell, Administrative Officer** (to print a result for a parent without the app); a **Trustee** only when the result setting "Trustee sees students" is on. A Teacher gets 403.

## Purpose
Show exactly what a family will see for one student of a locked division before it is published, with the settings applied, so nothing surprises the school or the parent.

## Content
1. Heading "Preview: {student}, {division}" and a student picker (roll order, the first student by default; a search box when the division has more than 20).
2. The result as a parent sees it (`ResultView`): header (student, class and division, exam, publish status "Preview, not published"), overall percent and grade, subject table (marks, max, percent, grade, remark, class average, highest as the settings allow), rank line only when rank is on, the trend block, the re-check line ("You can ask for a re-check until 18 Dec." with the "check of adding up and entry, not a re-evaluation" note).
3. A banner "This is a preview. Parents see this after you publish." and, when a marks change is pending, "A marks change is waiting for this class."
4. Buttons **Print** (a plain print of the result), **Close**.

## Rules and validation
- The same `ResultViewDto` a parent gets, with `acknowledgement.canAcknowledge` false, `isNew` false and no view written (RS25).
- Works for any locked division, published or not; an Internal assessment is 404.
- Hidden values are `null` and show no column (RS7, RS8); AB shows "Absent", ML "Medical leave", EX "Exempt".
- Rank shows only when on, and carries `RESULT_RANK_NOTE`.

## States to build
Loading, error with **Try again**, 404 ("This result was not found."), division not locked (dialog explains "Lock the class in Marks entry first."), a student with no marks, ML and AB rows, all subjects hidden by `grades_only`; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
No field is editable; the Acknowledge and re-check controls are not drawn in a preview.

## Responsive
375: full screen sheet with the subject table as cards; 768 and up: dialog about 48 rem wide; print uses a single column.

## Accessibility
The dialog is labelled "Result preview"; the table has a caption; the student picker is a labelled select; Escape closes.

## Downstream
None (nothing is written except the audit line for a print).

## Role differences
As the who-sees line above; the Trustee view hides nothing else, it only needs the setting.

## Exact copy
- Preview: {student}, {division} · This is a preview. Parents see this after you publish. · Preview, not published
- You can ask for a re-check until {date}. · A re-check is a check of adding up and entry, not a re-evaluation.

## Built
Built (2026-10-24): `src/features/exams/results/parts/ResultPreviewDialog.tsx`, a right-hand drawer (640 wide, full width on a phone) controlled by the board's URL. Props: `{ schoolId, examId, classId?, divisionId?, studentId?, onClose, onChange({ divisionId?, studentId? }) }`. It shows the preview banner, the settings line, the re-check line, a link to c3 when `canEditSettings`, a division picker (more than one division), a student picker (with a find box above 20 students) and `ResultView viewer="preview"`; refusals (404, 403, not locked) have their own sentences. Gaps: no **Print** button (a drawer prints the page behind it; needs a print sheet) and no "A marks change is waiting for this class" line (the DTO carries no flag). Not browser-checked at 375, 768, 1440, 1920 or in Dark. UI test: `results/resultsFamily.ui.test.tsx`.
