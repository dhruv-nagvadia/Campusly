# C10. Syllabus coverage report (with CSV and print, and the syllabus sheet)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 4 R22, 6 documents, 11 screen c10, 19 "as written", decision 8) | Part: **14c-2** | Surface: responsive web plus an A4 landscape print page. Route `/schools/:schoolId/syllabus/report` (link from c8).

Code: `src/features/syllabus/pages/CoverageReportPage.tsx`, parts `report*` in `src/features/syllabus/parts/`. Calls: `GET /report`, `POST /report/export` (CSV, or the audit event of a print), `POST /syllabi/:sid/export` (syllabus sheet), `GET /planner` (only to find the syllabus of a class and subject for the sheet card).

Who sees it: Principal, Vice Principal, Coordinator and Section Head (scope only), and Trustees (read and export). Others get the server's refusal. `can.export` decides the buttons.

## Purpose
The coverage report of section 6: one row per division-subject, totals per class and for the school, school name and date, to save as a file or print for the staff room and the Board visit. Every download and every print writes an audit event.

## Content
1. **Header**: "Syllabus coverage report", subtitle "Coverage by class and subject, to print or save as a file."; breadcrumb back to "Syllabus progress" (or to the Trust overview for a Trustee); buttons **Download CSV** and **Print**. When `can.export` is false both are disabled and the reason is shown.
2. **Filters** (same boxes as c8 and the same address parameters): Class, Subject, Teacher, Status, As of. Screen only.
3. **The sheet** (this is what prints): school name; "Syllabus coverage report"; facts: Academic year, As of, Prepared by and on, Filters ("Class 7; Behind by 2 or more", or "None"). Then one block per class: a table with Division and subject, Teacher, Chapters done ("4 of 12"), Covered %, Planned by now, Planned %, Lag, Status, Now teaching, and a **class total row**. After the classes: **Whole school** total. Then "No teacher allotted" (division and subject) when any. Footer "Printed from Campusly".
4. **Syllabus sheet card** (screen only): pick a class and a subject that have a syllabus, then **Download syllabus sheet (CSV)**. The print version of the sheet is on the syllabus editor (c2).

## Rules
- The figures are the server's (R20 to R22); the page never recomputes a percent. Rows are grouped by class in the order of `classTotals`; inside a class by division then subject.
- **Download CSV** saves the text the server returns under the server's file name and shows its message ("Report exported. 84 rows.") as a toast. **Print** first sends `format: print` (audit), then opens the print dialog; if the audit call fails the print still opens and a small note says it could not be logged.
- The CSV and the print use the filters shown. As of is limited like c8.

## States to build
Loading skeleton; error with Try again (old data kept on a failed refresh); denied; no rows (empty: "No division-subject matches." with Clear filters, or "No class has a published syllabus yet."); exporting (button loading); export error (alert); frozen school (`readOnlyReason`); Light and Dark; 375 / 768 / 1440 / 1920.

## Print
A4 landscape; the menu, top bar, filters and cards are hidden; the sheet becomes black on white with its table whatever the theme; a class block does not split a row across pages; table header repeats.

## Responsive
Phone and tablet: each row is a card inside the class block (name and status, teacher, chapters, planned, lag); the class total is a card. From a sheet width of 1024 the class block is a table. Buttons stack full width on a phone.

## Accessibility
Tables have a caption and header cells with scope; status is words plus icon; the sheet is an `article` with a label; disabled buttons keep the reason as text.

## Exact copy
- Syllabus coverage report · Coverage by class and subject, to print or save as a file.
- Download CSV · Print · Whole school · No teacher allotted
- No division-subject matches. · Printed from Campusly
- Download syllabus sheet (CSV)
