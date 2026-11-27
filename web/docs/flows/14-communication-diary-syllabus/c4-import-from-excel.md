# C4. Import a syllabus from Excel

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 4 R6 and R8, 6, 10 D6, 11 screen c4, 18) | Part: **14c-1** | Surface: responsive web. Route `/schools/:schoolId/syllabus/import?classId=&subjectId=&stream=` (opened from the start modal of c1 and c2, or from "Import into this draft" in c2). Pattern: the Flow 9 student import, with the differences of D6.

Who sees it: the roles that can build a syllabus (Coordinator and Section Head in scope, Vice Principal, Principal). Others see the server's refusal. A class, stream or subject missing from the address shows "Choose a class and subject from the planner." with a link.

## Purpose
Fill a Draft syllabus from the school's own sheet in one go: check it, see what it would make, import the valid rows, and download the rows that were left out.

## Entry and exit
Entry: c3 "Import from Excel", or c2 "Import into this draft". Exit: **Open the draft** (c2) after the import, **Back to the planner** at any time before. Nothing is saved before **Import**.

## Steps (a Stepper: Upload, Check, Import)
### 1 Upload
- Header: "Import a syllabus", subtitle "Class 7 Mathematics, 2026-27" (from the slot of the address).
- Card **Your file**: text "Use an Excel (.xlsx) or CSV file with up to 2,000 rows and 5 MB. The first sheet is read. The first row has the column headings of the template." **Download template** (CSV with the instruction lines, from the server) and the file box (`.xlsx`, `.csv`).
- Card **Columns**: Unit, Chapter, Topic, Outcome, Periods; optional Term, Outcome code. Under it the reading rules in plain words: "A blank Unit or Chapter cell means the same as the row above." "Periods belong to the chapter: write them on its first row." "A row can have a topic, an outcome, or both."
- The file is read in the browser (`read-excel-file` for `.xlsx`, the shared CSV reader for `.csv`; cells become text). Refused here with the message and nothing sent: a type that is not `.xlsx` or `.csv` ("Use an Excel (.xlsx) or CSV file. Older .xls files: save as .xlsx first."), a size above 5 MB ("This file is larger than 5 MB."), more than 2,000 rows ("Up to 2,000 rows."), no rows, a file that cannot be opened ("This file could not be read. Use the template.").

### 2 Check (the preview)
Right after reading, the rows and headings are posted to `/import/preview` (nothing saved). The page shows:
- Tiles: **Rows read**, **Valid rows**, **Rows with problems**.
- **What the valid rows make**: "3 units, 12 chapters, 38 topics, 20 outcomes".
- **Problems** (when any): a list with one item per problem: row number, column and message ("Row 14, Periods: Enter a whole number from 1 to 99."), 10 rows at a time with **Show all**; a line "Only the valid rows are imported. The others are left out and can be downloaded."
- **Preview** of the valid rows as an indented read-only tree (units, chapters with periods, topics), collapsed by unit.
- When the class already has a **Draft** (`existingDraftId`): a radio pair **Replace the Draft** ("The {n} chapters in the Draft are removed.") and **Add to the Draft** ("The imported units are added after the existing ones."), with the Draft's counts. No choice is preselected: **Import** stays disabled until one is chosen.
- A **Published** syllabus (`SYLLABUS_PUBLISHED`): the whole step is replaced by "This syllabus is Published. A file can only fill a Draft. Use Edit published syllabus to change it." and a link to c2.
- Buttons: **Choose another file**, **Import {n} valid rows** (disabled with the reason when `canImport` is false: "No row is valid. Fix the file and choose it again.").

### 3 Import (result)
`POST /import/commit` with the same rows and the chosen mode. Result card (success): the server's message, "126 rows read, 120 imported as Draft, 6 left out.", the counts, and, when rows were left out, **Download the left-out rows** (the server's CSV with a Problem column) with its file name. Buttons: **Open the draft** (c2), **Import another file**.

## Rules and validation (the server's R8; the page only shows them)
Blank Unit or Chapter inherits the row above; a topic with no chapter above is an error; Periods are read from the first row of a chapter and a different number later is an error; a unit or chapter name that appears again after another one is an error ("appears twice"); names over 120, periods outside 1 to 99, an unknown term, an outcome over 300 are errors; blank rows are skipped. A file with only Unit and Chapter makes chapters with one topic each. No periods means chapters without periods and Publish stays blocked in c2 (said in the result: "Chapters without periods must be filled in before you publish."). The server may refuse: `FILE_TYPE`, `NO_ROWS`, `TOO_MANY_ROWS`, `FILE_UNREADABLE`, `HEADERS_MISSING` ("Some column headings are missing: Chapter."), `NOTHING_TO_IMPORT`, `NOT_A_CLASS_SUBJECT`, `YEAR_CLOSED`, `OUT_OF_SCOPE`: the message is shown in an alert on the same step and the person can choose another file.
A double click on Import makes one import (`clientRequestId`).

## States to build
Upload (default, reading the file with a spinner, file errors, server errors); check (loading, all valid, some problems, all problems, existing Draft, Published, preview error with **Choose another file**); import (submitting, success with and without left-out rows, error); read only (closed year, outside scope: the reason replaces the steps); Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
Only roles that can build reach a working page; the server's `readOnlyReason` (closed year, outside the section) replaces the steps for the others.

## Responsive
One column at every width, content capped at the wizard width. Tiles stack on a phone and sit three across from 640. The problems list shows each problem as two lines (row and column, then the message) at every width. Buttons stack full width on a phone with the primary one first.

## Accessibility
The Stepper marks the current step; the file box has a label and helper; reading, checking and importing announce their result in a polite live region ("126 rows read, 6 with problems"); the problems are a labelled list; the tree preview uses nested lists and expand buttons with `aria-expanded`; focus moves to the result heading after a step changes.

## Downstream
The Draft opens in c2 for editing and publishing. The error file lets the school fix the rows and import again with **Add to the Draft**.

## Exact copy
- Import a syllabus · Use an Excel (.xlsx) or CSV file with up to 2,000 rows and 5 MB.
- Download template · Choose another file · Replace the Draft · Add to the Draft
- Only the valid rows are imported. The others are left out and can be downloaded.
- This file could not be read. Use the template.
- 126 rows read, 120 imported as Draft, 6 left out. (the server's message)
- This syllabus is Published. A file can only fill a Draft.
