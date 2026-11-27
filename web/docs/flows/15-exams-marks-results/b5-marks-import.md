# B5. Import marks from a file (dialog on b4)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.8, 4 M14, 6, 11 screen b5, 19 "Part 15b-1 contract", MC15 to MC17) | Part: **15b-1** | Surface: responsive web. Written before the page exists.

| Dialog | Route | Entry |
|---|---|---|
| **B5 Import from file** | `/schools/:schoolId/exams/marks/sheets/:sheetId?panel=import` | Button **Import** on b4 |

Code: `src/features/exams/marks/parts/MarksImportDialog.tsx` (stub exists); the file reader follows the pattern of `src/features/syllabus/readSyllabusFile.ts` and the Flow 9 student import (`.csv` by the browser, `.xlsx` by `read-excel-file`); the heading matcher and the CSV helper are the pure functions of `src/domain/marks.ts`. Calls: `GET /marks/sheets/:sid/import-template`, `POST /marks/sheets/:sid/import`.

Who sees it: whoever may type in the sheet (the owner, the exam cell on behalf). Disabled with the reason on b4 for everyone else (class teacher, locked, closed year, not open).

## Purpose
Fill a sheet from a spreadsheet the teacher already keeps, with every problem listed by row and nothing submitted by accident.

## Content, in steps
1. **Step 1, template.** "Download the template for 7-B Mathematics" button (the CSV of the sheet: Roll number, Admission number, Student name, one column per component with its maximum, existing marks filled in). The line: "Students are matched by admission number. Use AB, ML or EX for codes."
2. **Step 2, file.** A file chooser (drop area on 1024 and up) for `.csv` or `.xlsx`, up to 2,000 rows and 2 MB. The page checks the type and size before reading ("Choose a .csv or .xlsx file." / "This file is larger than 2 MB."), reads it in the browser and shows "marks.csv, 40 rows read". The page checks the headings with the same matcher as the server and says "This file could not be read. Use the template." when no component column or no admission or roll column is found.
3. **Step 3, import.** Button **Import 40 rows**. While it runs: a spinner and "Importing". **Result:** "40 marks read from marks.csv. Check them, then submit." and, when rows failed, "3 rows were not imported." with a table of the first 50 rejected rows (row number, admission number, name, problem) and **Download error file** (the server's CSV with a Problem column). The `note` shows when students were matched by roll number ("This file has no admission number column, so students were matched by roll number."). Button **Done** closes the dialog and the grid shows the imported marks as a **draft** (nothing is submitted).
4. **Confirmation for a Submitted sheet.** When the first call answers `CONFIRM_REQUIRED`, the dialog says "This will change 4 submitted marks." with **Change marks** (sends again with `confirm: true`; the change is a correction and a new version) and **Cancel**.

## Rules and validation
- A row is rejected, not fatal, for: "Admission number not found", "Admission number not in this division", "This student appears more than once in the file", "Marks above the maximum of 80", `"x" is not a mark or a code (AB, ML, EX)`, "Use a whole number" (half marks off), "Student has left this division". A rejected row never stops the others.
- An empty value cell in a good row leaves the stored mark as it is.
- More than 2,000 rows: "This file has more than 2,000 rows. Split it and import again." and nothing is imported.
- The import writes one history line "Imported" with the file name and an import record (rows read, rejected, who, when). Cells starting with `=`, `+`, `-` or `@` in the error file and the template get a leading quote.
- A new `clientRequestId` per attempt; a double press imports once.

## States to build
Template loading and error; no file; wrong type, too large, unreadable, too many rows; reading; importing; success with all rows; success with rejected rows; nothing read ("No marks were read from this file."); nothing changed; confirm for a Submitted sheet; locked or not open (the server's reason); closed year; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
The **Import** button on b4 is disabled with the reason when the sheet cannot be edited. Inside the dialog the file name and the counts are display only.

## Responsive
375: a full-screen sheet, the rejected rows as a list of cards (row number and name on top, the problem below); 768 and up: a centred dialog about 44 rem wide with the rejected rows as a table that scrolls inside the dialog. No horizontal page scroll.

## Accessibility
The file chooser is a labelled button as well as a drop area; the reading, importing and result states are announced; the rejected table has headers; the error file link names the file.

## Downstream
The grid, b1, b3 and b7 refresh by tags; the history drawer shows the line "Imported".

## Role differences
Owner and exam cell. When the exam cell imports into a sheet it does not own and no reason is recorded yet, the dialog first asks for the reason with the b6 dialog (5 to 200 characters) and sends it as `onBehalfReason`. Everyone else: no access.

## Exact copy
- Download the template · Students are matched by admission number. Use AB, ML or EX for codes. · Choose a file · Import {n} rows · Download error file · Done · Cancel
- 40 marks read from marks.csv. Check them, then submit. · 3 rows were not imported. · This will change 4 submitted marks. · Change marks
- This file could not be read. Use the template. · This file has more than 2,000 rows. Split it and import again. · Choose a .csv or .xlsx file. · This file is larger than 2 MB. · No marks were read from this file.
- Admission number not found · Admission number not in this division · This student appears more than once in the file · Student has left this division

## Built (2026-10-23)
`MarksImportDialog` with `readMarksFile.ts` (checks type and size before reading, `.csv` by the browser, `.xlsx` by `read-excel-file`, then the same `matchImportHeaders` as the server). The three steps are shown together in one dialog; the file chooser is wrapped in a drop area at every width. A Submitted sheet asks for confirmation from the 409 `CONFIRM_REQUIRED` (`details.changes`). The rejected rows are cards below 640 and a table from 640; **Download error file** saves the server's CSV. An exam cell member who does not own the sheet is first asked for the reason with the b6 dialog.
