# F5. Opening attendance import

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.11, 4 R19, 9 item 19, Q27) | Part: **13f** | Surface: responsive web (cards, a preview table that scrolls inside its own card).

Role: Principal and Administrative Officer import. Every other role does not see the menu item "Opening attendance". A role that opens the link anyway sees the page with no upload and the line `reason` from the server ("Only the Principal and the Administrative Officer import opening attendance.").

Route: `/schools/:schoolId/attendance/opening`. Menu: **Opening attendance** at `/school/attendance/opening`, in the Attendance group.

## Purpose
A school that starts Campusly in the middle of a year uploads, for each student, the attendance totals up to a date (marked days, absent, leave, half day, late). Campusly adds them to the year percentage. The days after that date come from the registers marked in Campusly.

## Data shown (`GET /attendance/opening`)
1. **Status block** (four tiles): **Academic year** (`yearName`), **First daily register** (`firstRegisterText`, or "Nobody has marked yet"), **Students with opening totals** (`students`), **Last "as of" date** (`lastAsOfText`, or "None yet").
2. **Import card** (only when `can.import`), three steps **Upload**, **Preview**, **Result**:
   - Upload: short text about the file, **Download template**, file box (.csv or .xlsx, up to 5 MB and 5,000 rows).
   - Preview: tiles **Ready**, **With errors**, **Replace earlier totals**; table of rows; buttons **Choose another file** and **Import N students**.
   - Result: success alert "N students imported, M replaced." with the file name and batch id, and **Choose another file**.
3. **Recent imports** card: File, Imported (date and time), Imported by, Students, Replaced. Newest first, as the server sends them. Empty: "No file imported yet."

## The file
Columns, in this order (the header row is row 1; the server matches the names): `Admission No`, `As of`, `Marked days`, `Absent`, `Leave`, `Half day`, `Late`.

| Column | Meaning |
|---|---|
| Admission No | the student's admission number in this school |
| As of | the last day the totals cover, `YYYY-MM-DD` (`17/10/2026` and `17-10-2026` are turned into it before sending) |
| Marked days | school days counted up to that date, 0 to 366 |
| Absent, Leave, Half day | whole days; together not more than Marked days |
| Late | whole days; not more than the days the child was present |

The template is made in the browser (`opening-attendance-template.csv`): the header row and one example row `ADM/2025/0001,2026-08-31,64,3,1,0,2`.

## Preview table
Columns: **Row** (file row number), **Admission No**, **Student** (name, or a dash when not found), **As of**, **Marked**, **Absent**, **Leave**, **Half**, **Late**, **Problem** (the server's text, in the danger colour, or "Ready"), and a badge **Replaces earlier** on a row whose student already has opening totals. Numbers are right aligned. Counts above the table come from the server (`valid`, `errors`, `replaces`).

## Rules
- One row per student and year. A later import replaces the earlier row for the same student (R19, Q27). Rows of replaced students show **Replaces earlier** before the import, so the school sees it first.
- The server refuses a row when a daily register of the year exists on or before its "As of" date for that student ("A register of this year already exists on or before this date. Opening totals are for days before the first register."). The row shows that text as its problem.
- The server checks every row (unknown admission number, date outside the year or in the future, whole numbers, totals, a student listed twice) and returns the text per row. The page shows the text as it comes.
- Only rows without a problem are imported. Rows with a problem are left out and listed again by **Choose another file**; nothing is saved by the preview.
- **Import N students** is disabled while there is no valid row, and the reason is written next to it: "Nothing can be imported: no row is ready. Fix the file and choose it again."
- The import is refused when there is no academic year ("Create the current academic year first.").
- A 400 or 409 from the import (for example `HAS_ERRORS`) shows the server message in a danger alert on the card; the preview stays, nothing is changed.
- After a successful import the percentages in each student's Attendance tab and the Low attendance list include the totals (the server invalidates them). The status block and the recent imports reload.

## States to build
Loading skeleton, error with **Try again**, no academic year, denied (no upload, reason as text; status block and recent imports still shown), upload (empty), reading the file, file error (wrong type, over 5 MB, no rows, over 5,000 rows, unreadable), preview with errors, preview clean, preview with replacements, no valid rows (button disabled with reason), importing (button loading, other buttons disabled), server refusal (inline alert), success, recent imports empty. 375 / 768 / 1440 / 1920, Dark.

## Locked fields and role differences
Without `can.import` the upload, the template and the file box are not shown; the line "Only the Principal and the Administrative Officer import opening attendance." (or the server's `reason`) takes their place. The recent imports list stays readable.

## Responsive
- 375: tiles two across; buttons stack full width; the preview table scrolls sideways inside its own card, the page does not; file box full width.
- 768: tiles four across; buttons in a row at the right.
- 1440 and 1920: content stays at the shell width; the preview table shows all columns without scrolling.
- No horizontal page scroll; long file names and messages wrap.

## Accessibility
File box has a visible label and helper text, and announces the chosen file; the tables have captions and header cells; "Replaces earlier" and the problem are text, never colour alone; the danger alerts are announced; the disabled Import button has its reason as visible text next to it; the stepper marks the current step.

## Downstream
Opening rows (student, year, as-of date, marked, absent, leave, half, late) feed every attendance percentage of the year: the Attendance tab of the student, the Parent view, Monthly register totals, Low attendance and Report cards (R19). Each import writes an audit event with file name, rows imported and rows replaced.

## Exact copy
Title "Opening attendance". Subtitle "Attendance totals of the days before Campusly, added to each student's year percentage." Buttons "Download template", "Choose another file", "Import N students". Tiles "Ready", "With errors", "Replace earlier totals". Tag "Replaces earlier". Success "N students imported, M replaced." Empty "No file imported yet." No year "No academic year is open yet. Create the current academic year first." Disabled reason "Nothing can be imported: no row is ready. Fix the file and choose it again."
