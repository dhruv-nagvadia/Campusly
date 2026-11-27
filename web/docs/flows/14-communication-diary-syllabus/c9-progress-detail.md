# C9. Division-subject detail (progress of one division and subject)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.8, 4 R17 to R23, 6 "Subject detail sheet", 11 screen c9, 19 "as written") | Part: **14c-2** | Surface: responsive web page, printable.

| Page | Route | Opened from |
|---|---|---|
| **C9 Division-subject detail** | `/schools/:schoolId/syllabus/progress/:divisionId/:subjectId` (optional `?asOf=yyyy-mm-dd`, `?from=mine` or `?from=class`) | C7 "All chapters", C8 rows, the coverage report |

Code: `src/features/syllabus/pages/ProgressDetailPage.tsx`, parts `progress*.tsx` and `tick*.tsx` in `src/features/syllabus/parts/` (summary, chapter row, activity list, tick options, undo dialog, office correction dialog, the print sheet). Calls: `GET .../progress`, `POST .../ticks`, `.../ticks/undo`, `.../ticks/correct`, `POST .../progress/export`. The change log tab reuses the c2 change log component.

Who sees what (`can` flags and `readOnlyReason` decide; the page never reads the role):
- **Allotted teacher** (`can.tick`): reads everything and ticks or undoes any chapter or topic (out of order is allowed, R18).
- **Class and co-class teacher** (not allotted): reads the subjects of the own division, read only, with the server's reason.
- **Coordinator and Section Head** in scope, **Vice Principal**, **Principal** (`can.correct`): read, correct a tick with a reason, export.
- **Trustee**: read and export (`can.export`), nothing else.
- Anyone else, or a division outside the person's view: the server answers 403 or 404 and the page shows "You cannot see this page."

## Purpose
Show one division-subject in full: chapters with planned against actual, who ticked and when, substitute days, the undo history, outcomes and the change log, and let the right people tick, undo or correct.

## Content, top to bottom
1. **Header**: title "7-B Mathematics" (stream in brackets), subtitle "Class 7 · Teacher: Dhaval Barot · 2026-27" (or "No teacher allotted"). Breadcrumb back: My syllabus (`?from=mine`), My syllabus, My class (`?from=class`), otherwise Progress by class and subject. Buttons: **Planned dates** (teacher and office), **Export CSV** and **Print** (`can.export`).
2. **Reason line** (info alert) from `readOnlyReason` ("Only the teacher of 7-B Maths ticks progress.", "This year is closed.", "This class is outside your section.", "No teacher allotted.").
3. **Not published**: when `syllabusState` is `not_published` the page shows "The syllabus for Class 7 Mathematics is not published yet." and nothing else below the header.
4. **Summary card** (when `figures` exist): status chip with its sentence; bar and "4 of 12 chapters, 33% covered"; "Planned by today: 6 chapters (50%)"; "Dated chapters: 10 of 12"; "Now: Chapter 5 Linear equations" or "Revision: every chapter is done."; "Last tick: 14 Oct 2026". The field **Show progress as of** (today by default; between the year start and today) changes `?asOf`. When it is not today the page says "Figures as of 12 Oct 2026." and every tick control is disabled with "Show today's figures to tick."
5. **Tick options card** (only when `can.tick`): **Completed on** and **Taught by a substitute**, with the suggestion from `substituteDays` ("A substitute covered this class on 15 Oct: Dipti Thakkar."). They apply to the next tick.
6. **Tabs**: **Chapters**, **Activity** (count), **Change log**.
7. **Chapters** (list in this division's order): per chapter the running number and name, the unit, periods, **Planned 12 Nov to 20 Nov** (or "No date yet"), a status badge (No date, Planned, In progress, Done 14 Oct), flags (**Now teaching**, **Overdue**, **Taught by a substitute**, **Marked by office**, **Not for this division** with the row dimmed and no buttons), and "Done 14 Oct 2026 by Dhaval Barot". Folded parts: **Topics (3 of 5 done)** with each topic's state, who ticked it and when, and the Tick or Undo button; **Outcomes (2)** with code and text; **Activity (4)** of this chapter. Chapter buttons: **Mark chapter done** and **Undo** (teacher), **Correct** (office). A chapter without topics counts as one topic: only the chapter button is shown.
8. **Activity** (newest first, up to 100): kind (Ticked, Undone, Added by the office, Undone by the office), chapter and topic, the completed-on date, who and when it was recorded, the substitute flag and the reason ("Undo by Isha Menon on 21 Oct: ..."). Empty: "No ticks yet."
9. **Change log**: the syllabus change log (same rows as c2). Empty: "No changes yet."

## Dialogs
- **Undo** (teacher): the C7 dialog (same day: confirm; later day: reason 10 to 200; chapter undo clears the whole chapter).
- **Correct** (office), from the chapter button: **What do you want to do?** (Add a tick, Undo a tick; a choice with nothing to do is disabled with "Every topic is already ticked." / "Nothing is ticked yet."), **Which part** (Whole chapter or one topic; only parts the action can apply to), **Completed on** (add only, any date from the year start to today), **Taught by a substitute** (add only), and **Reason** (required, 10 to 200). Button **Save correction**. Success toast "Tick saved by the office." The line "It is stored as marked by the office and shown in the chapter history." sits under the heading.

## Export and print
- **Export CSV** calls the export and saves the file the server names (`syllabus-detail-7B-Mathematics-2026-10-20.csv`); toast "Downloaded." Failure: red line.
- **Print** records the print (`format: print`, audit only) and opens the print dialog. The printed page is the **subject detail sheet** (A4): school year, division, subject, teacher, figures, and the chapters with planned dates, completed date, who ticked and the outcomes. The screen is marked `no-print`.

## Rules and validation
- Date and reason checks as on C7; the date input carries `min` and `max`; the as-of date cannot be in the future or before the year start (its message sits on the field).
- Ticks are never deleted: an undo adds an Undone line to the activity; the chapter returns to planned or no date.
- A tick on a chapter dropped meanwhile shows the server message and the page reads again.

## States to build
Loading skeleton; error with Try again; no access (403, 404); not published; no teacher; figures missing; read only with reason; closed or upcoming year; as-of other than today; each chapter state and flag; excluded chapter; chapter without topics; empty activity and change log; undo dialog (idle, invalid reason, saving, server error); correct dialog (idle, invalid, saving, server error); exporting; light and dark; 375 / 768 / 1440 / 1920.

## Locked fields
Tick, Undo and Correct are shown disabled with the reason when the person has the right but the moment does not allow it (as-of date other than today); otherwise they are left out and the reason line at the top says why.

## Responsive
One column on a phone: header buttons stack full width, the chapter row is a card (name and badge on top, planned dates, flags, folded parts, buttons full width of at least 44 px); from 1024 the summary facts sit in a row and chapter buttons sit on one line. No horizontal page scroll; long names wrap.

## Accessibility
Folds use real disclosure elements; every row button names its chapter or topic; status badges carry words and icons; the tab strip is keyboard operable; dialogs trap focus.

## Contract gaps found while writing this
1. `ProgressDetailDto` has no flag for "the caller is the class teacher", so the breadcrumb target comes from the `?from=` query that C7 adds to its links.
2. The topic buttons of an office person are not offered (one Correct dialog per chapter instead), which keeps the reason rule in one place.

## Exact copy
- Mark chapter done · Tick · Undo · Undo tick · Correct · Save correction · Show progress as of
- Planned dates · Export CSV · Print · Chapters · Activity · Change log
- Now teaching · Overdue · Marked by office · Taught by a substitute · Not for this division
- No ticks yet. · The syllabus for Class 7 Mathematics is not published yet. · Show today's figures to tick.
