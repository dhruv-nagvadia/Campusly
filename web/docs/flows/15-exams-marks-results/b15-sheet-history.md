# B15. Sheet history (drawer on b4 and b1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.9, 4 M13, M21, M31, M34, M35, 11 screen b15, 19 "Part 15b-1 contract", MC6, MC8, MC13) | Part: **15b-1** | Surface: responsive web. Written before the drawer exists.

| Drawer | Route | Entry |
|---|---|---|
| **B15 Sheet history** | `/schools/:schoolId/exams/marks/sheets/:sheetId?panel=history` and `/schools/:schoolId/exams/marks?exam=...&history=<sheetId>` | Button **History** on b4, row menu **History** on b1 |

Code: `src/features/exams/marks/parts/MarksHistoryDrawer.tsx` (stub exists, `MarksHistoryDrawerProps { schoolId, sheetId, onClose }`). Calls: `GET /marks/sheets/:sid/history?page=` (30 lines a page).

Who sees it: the **owner** of the sheet, the **exam cell in scope** and the **Principal**. Not the class teacher, the Trustee, the office or other teachers (`NOT_ALLOWED`, "You cannot see this page.").

## Purpose
Show who did what to a sheet and when, so a mark can always be explained to a teacher, a parent or an inspector. Nothing in a sheet is ever deleted (M34).

## Content
A list, newest first. Each line: an icon and the action label (Saved draft, Submitted, Edited after submit, Sent back, Entered on behalf, Imported, Teacher changed; from 15b-2 also Locked, Unlocked, Change requested, Change approved, Change rejected, Grace given, Grace removed, Reopened by a setup change), the person and the time ("Isha Menon, 8 Dec 2026, 16:42"), the version tag "Version 2", and the summary ("12 marks changed", "Submitted: 40 students", "Sent back"). A line made by the exam cell for a teacher reads "Anjali Mehta for Isha Menon". Under it, the **note** when there is one (the send-back note, the on-behalf reason, the file name of an import), and the **changed cells**, at most 20, as "Aarav Sharma, Theory: 31 to 33" (a code reads "AB to 33"; an empty value reads "empty"), then "and 12 more changes" from `moreCells`. **Load more** at the bottom while there are further pages.

## Rules and validation
- One line per save, import, submit, send-back and owner change, listing the changed cells (not one line per keystroke, M13). A save that changes nothing writes no line.
- Marks entered on behalf show both names on every line (M21).
- A line is read only, with no edit or delete.

## States to build
Loading; error with **Try again**; empty ("No history yet. Lines appear when marks are saved."), for a Not started sheet; a long list (paging); a line with 20 changed cells and a "more" count; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
All display only.

## Responsive
375: a full-screen sheet with a close button at the top; 768: a side drawer about 28 rem wide; 1024 and up: a drawer about 32 rem wide. Long cell lists wrap. No horizontal scroll.

## Accessibility
The drawer traps focus, returns it to the History button, closes on Escape; each line is a list item with a full sentence name ("Submitted by Isha Menon on 8 Dec 2026 at 16:42, version 2"); icons never carry the meaning alone.

## Downstream
None. It reads the same history the audit log is built from.

## Role differences
Owner, exam cell, Principal. No one else.

## Exact copy
- Sheet history · Load more · Close
- Saved draft · Submitted · Edited after submit · Sent back · Entered on behalf · Imported · Teacher changed
- {Name} for {Teacher} · Version 2 · 12 marks changed · Submitted: 40 students · and 12 more changes · empty
- No history yet. Lines appear when marks are saved.

## Built (2026-10-23)
`MarksHistoryDrawer` (a `Drawer`; pages of 30 lines are stacked, **Load more** adds the next page, each page has its own loading and error state). Each line has an icon and the action label, the person (with "for {teacher}" on behalf), the time, the version, the summary, the note and at most 20 changed cells with "and N more changes". A line is an item named by a full sentence.
