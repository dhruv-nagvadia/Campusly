# B1. Marks entry progress (exam cell, Principal; read only for Trustee and office)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.2, 3.5, 3.10, 4 M1, M3, M4, M11, M15, M16, M17, M22, 11 screen b1, 19 "Part 15b-1 contract", MC18 to MC24) | Part: **15b-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **B1 Marks entry progress** | `/schools/:schoolId/exams/marks?exam=<examId>&class=<classId>&page=&panel=open\|extend&history=<sheetId>` | Menu **Marks entry** (`/school/marks`: Principal, Vice Principal, Section Head, Coordinator, Administrative Officer), the Home card "Pending sheets", the exam list a1 (the "enter marks" step) |

Code: `src/features/exams/marks/pages/MarksProgressPage.tsx` (stub exists), parts in `src/features/exams/marks/parts/` (`OpenMarksEntryDialog` is b2, `MarksSendBackDialog` is b6, `MarksHistoryDrawer` is b15), paths in `src/features/exams/marksUi.ts`, words in `src/domain/marks.ts`. Calls: `GET /marks/progress?examId=&classId=&page=`, `GET /marks/exams/:eid/open-preview` and `POST /marks/exams/:eid/open` (b2), `PUT /marks/exams/:eid/deadline`, `POST /marks/reminders/run`, `POST /marks/export`; the row actions open b4 or b6 or b15.

Who sees it: the **exam cell inside its scope** (Vice Principal, Coordinator and Section Head by their leader scope, named members of the exam settings) and the **Principal** (every class) with every control; a **Trustee** reads counts and averages, with no student name and no grid (`readOnlyReason` "Trustees can read progress but not change it."); the **Administrative Officer** reads counts, rows and status but **no averages and no Check flags** (`can.seeAverages` false; "Office staff can read progress but not change it."). A **Teacher** who types the address gets "You cannot see this page." with the button **My marks entry** (b3). Every other role: "You cannot see this page."

## Purpose
Give the exam cell an honest picture of who has entered and submitted marks, a safe way to open marks entry, to move a deadline and to chase pending sheets, and a way into any sheet.

## Content, top to bottom
1. **Header** "Marks entry", subtitle "Who has entered and submitted marks for each exam." Actions (each disabled with its reason printed beside it, never silently): **Open marks entry** (b2, `can.open`, `can.openReason`), **Extend deadline** (b2, `can.extendDeadline`), **Run reminders now** (`can.runReminders`), **Export** menu (Progress list as CSV, Pending list for printing; `can.export`), **My sheets** link to b3 (only when `can.mySheets`, a Coordinator who also teaches).
2. **Exam picker** (select of `exams`: "Half-yearly, Term 1" with a state chip: Not open, Open for some classes, Marks entry open, Locked). Follows `?exam=`; without it the server picks the exam in marks entry, else the next one that can open. A picker row whose `openBlockedReason` is set shows it under the select ("The formula for Term 1 is a draft.").
3. **Status strip**: the entry state, the earliest deadline ("Deadline 8 Dec", red "Deadline passed on 8 Dec" while sheets are pending), the reminder time ("Reminders go out at 16:00 on school days") and `remindersText` ("Reminders sent today at 16:00: 6").
4. **Count cards** (`counts`): **Submitted** "40 of 56 sheets", **In draft** 9, **Not started** 7, and **Changes after lock** (shown only when `can.lock` exists, which is from 15b-2). A card is a button that filters the table by that status.
5. **Class buttons** (`classes`): **All classes**, then one per class: a tick when `allSubmitted`, else "3 pending"; **Not open** classes are shown disabled with that word; a locked class shows "Locked" (15b-2). A class with no teacher for some sheet shows a small warning dot with "2 sheets have no teacher". Picking sets `?class=`.
6. **Sheet table** (`rows`): columns **Sheet** ("7-B Mathematics", with the part "Theory" or "Practical" when the paper has two sheets, and `partNote` "Theory submitted, Practical pending"), **Teacher** (name; the tag **No teacher allocated** in the danger tone; the tag **On leave**), **Entered** ("38/40" with a thin bar), **Average** (percent and marks, hidden when `can.seeAverages` is false), **Status** chip (Not started, Draft, Submitted, Locked) with an icon and the word, **Check** chip when `flag` (the reasons in a tooltip and under the row on a phone: "More than 40 percent of the students are below the pass mark."), **Deadline** (red and "overdue" when `overdue`), and the tag **Entered for the teacher** when `onBehalf`. Row menu: **Open** (b4; for the Trustee and office the row has no Open because `canOpen` is false), **History** (b15, opens `?history=`), **Send back** (b6, only for a Submitted sheet and `can.sendBack`). With no class picked the rows are **pending first** (Not started, then Draft, overdue first) and paged by 50; a picked class shows all its rows.
7. **Footer note**: "Averages and Check flags are for staff only. Nothing here is shown to parents."

## Rules and validation
- Counts, entered numbers, averages and flags are worked out by the server at every read (M15); the page shows them as given and never adds them up.
- A class is never "pending" once locked (M22). A sheet with no student counts as done.
- **Run reminders now** answers with how many messages went out by kind ("6 reminders sent." / "No reminders to send today." / "Today is not a school day, so no reminders were sent."). The daily release also happens by itself on the first read after the reminder time (D24); the page needs no timer.
- Opening, extending and the row actions refresh the page by cache tags (`MarksProgress`, `MarksSheets`).
- Export writes an audit event; the Pending list opens a print view (A4, no PDF file).
- Closed year: the page reads; every action is disabled with "This school year is closed. Marks are read-only." A Reopened year works as Current.

## States to build
Loading (cards and rows as skeletons); error with **Try again**; no exams yet ("No exams yet. Set up an exam first." with a link to Exams for the exam cell); exam **not open** ("Marks entry is not open for this exam yet." with **Open marks entry**; when `exam.openBlockedReason` is set, that sentence and a link to the setup page); **open for some classes** (a banner naming the classes not open); no sheet pending (a success line "All sheets submitted."); nothing in a filtered class or status ("No sheets match."); read only (Trustee, office, closed year); denied; refreshing; the class with sheets that have no teacher; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Every disabled button carries its reason in a line next to it (for example "Only the exam cell opens marks entry."). The table is display only.

## Responsive
375: header actions collapse into an **Actions** menu; the count cards are a two-by-two grid; class buttons scroll sideways inside their own row; each sheet becomes a **card** (sheet and teacher on top, entered bar, status and flag chips, a row of three small buttons). 768: cards in two columns or a compact table without the average column. 1024 and up: the full table. 1920: the content is capped in width. No horizontal page scroll; the table never scrolls the page.

## Accessibility
The class buttons are a group with `aria-pressed`; the status and flag chips carry text and an icon, never colour alone; each row is named "7-B Mathematics, Isha Menon, 38 of 40 entered, Draft"; the count cards are buttons with the number in their name; reminders and export results are announced.

## Downstream
Opening and the lock (15b-2) change the exam status shown in the exam list a1 (`marksEntered`, status). The Home cards b14 read the same figures. Nothing is sent to parents from here.

## Role differences
Exam cell and Principal: everything. Vice Principal: the same for every class. Coordinator and Section Head: only the classes of the scope (a class outside it is not listed). Trustee: read only, no names of students. Administrative Officer: read only, no averages, no flags. Teacher: no access (b3).

## Exact copy
- Marks entry · Who has entered and submitted marks for each exam.
- Open marks entry · Extend deadline · Run reminders now · Export · My sheets
- Submitted · In draft · Not started · Changes after lock · All classes · Not open · Locked
- No teacher allocated · On leave · Entered for the teacher · Check
- Marks entry is not open for this exam yet. · All sheets submitted. · No sheets match.
- Theory submitted, Practical pending · 38/40 · Deadline 8 Dec · Deadline passed on 8 Dec
- Trustees can read progress but not change it. · Office staff can read progress but not change it. · Only the exam cell opens marks entry. · You cannot see this page.
- Averages and Check flags are for staff only. Nothing here is shown to parents.

## Built (2026-10-23)
`MarksProgressPage` with parts `ProgressControls` (count cards, class buttons), `ProgressRows` (table from 1024, cards below), `MarksMenu` (the Export menu), `MarksPrintSheets` (the A4 pending list) and the dialogs b2, b6 and the drawer b15 as `?panel=` and `?history=` states. Differences from the text above: the count cards filter the **rows the server sent** (the endpoint has no status filter), so with no class picked a filter applies to the current page of 50; the print of the pending list covers the pending rows of the current page; on a phone the header buttons sit behind one **Actions** button; each row shows **Open**, **History** and **Send back** as small buttons (no row menu); reasons of disabled header buttons are printed in one list under the header and in each button's tooltip; the card **Changes after lock** shows only when the server returns `can.lock` (15b-2). A Teacher who types the address gets "You cannot see this page." with the button **My marks entry**.
