# B2. Open marks entry and extend the deadline (dialogs on b1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.5, 4 M1 to M4, 7, 11 screen b2, 19 "Part 15b-1 contract", MC1, MC18, MC19) | Part: **15b-1** | Surface: responsive web. Written before the page exists.

| Dialog | Route | Entry |
|---|---|---|
| **B2 Open marks entry** | `/schools/:schoolId/exams/marks?exam=<examId>&panel=open` | Button **Open marks entry** on b1 |
| **B2 Extend deadline** | `/schools/:schoolId/exams/marks?exam=<examId>&panel=extend` | Button **Extend deadline** on b1 |

Code: `src/features/exams/marks/parts/OpenMarksEntryDialog.tsx` (stub exists; one component with `mode: 'open' | 'extend'`), opened by `MarksProgressPage`. Calls: `GET /marks/exams/:eid/open-preview`, `POST /marks/exams/:eid/open`, `PUT /marks/exams/:eid/deadline`.

Who sees it: the exam cell inside its scope and the Principal (the same people who see the buttons on b1). The Trustee and the Administrative Officer never get the buttons; a hand-typed `?panel=` for them shows nothing.

## Purpose
Open marks entry for chosen classes of an exam with a deadline, in one step that creates every sheet and tells the teachers; and move the deadline later without a lock.

## Content: Open marks entry
1. **Heading** "Open marks entry for Half-yearly" and the line "Term 1, Classes 7 and 8".
2. **Setup check.** When `setup.ok` is false: a warning alert "Marks entry cannot open yet." with one line per `setup.reasons` ("The grading scale of Classes 9 to 10 is not Ready.") and a link to the setup page; the **Open marks entry** button is disabled with "Finish the setup first."
3. **Classes** (checkbox list from `classes`). Each row: "Class 7", then the line under it: "Last paper 12 Nov. 14 sheets will be created." for a ready class; "A paper is still to come on 14 Dec. You will be asked why." for `papersToCome`; "Already open. Deadline 8 Dec." (disabled, ticked) for an open class; the `blockedReason` ("Class 7 has no dated paper yet.", "Class 9 has no papers.", "This class is outside your section.") in the danger tone with the box disabled. A **Select all that can open** link. An Internal assessment shows "Can open at any time." and no paper date.
4. **Deadline** (date, required, minimum today, default `suggestedDeadline`): help "Teachers are reminded each school day until their sheets are submitted. Entry stays possible after the deadline." Error `DEADLINE_PAST` "Choose today or a later date."
5. **Reason for opening early** (text area, 5 to 200 characters, counter), shown and required only while a ticked class has `papersToCome`; label "Why are you opening before the last paper?"; error "Say why you are opening early (at least 5 characters)."
6. **Sheets with no teacher.** A collapsible "3 sheets have no teacher allocated" listing division, subject and part for the ticked classes (`noTeacher`), with the line "Enter the marks on their behalf or fix the allocation first." and a link **Teacher allocation** for roles that may open it. It informs; it never blocks.
7. **Buttons**: **Open marks entry** (disabled until a class is ticked and the form is valid; shows a spinner while saving), **Cancel**.
8. **Result** (replaces the form): success "Marks entry is open. 56 sheets created for 2 classes." and "12 teachers were told." and, when any, the no-teacher list again with **Done**. A repeat press with the same `clientRequestId` shows the same result.

## Content: Extend deadline
Heading "Extend the deadline"; a choice **All open classes** (default) or one open class; **New deadline** (date, minimum today; shows the current one "Now 8 Dec"); **Reason** (optional, up to 200 characters, counter); a line "Teachers with sheets that are not submitted will be told the new date." Button **Extend deadline**. Result: "The deadline is now 12 Dec. 9 teachers were told." or "The deadline is now set. No sheet is pending, so nobody was told."

## Rules and validation
- All checks are the server's (MC18): `SETUP_NOT_READY`, `NO_PAPERS`, `PAPERS_NOT_OVER` (409 with `details.classes`: the dialog then shows the early reason box and the named classes, and sends again with the reason), `DEADLINE_PAST`, `OUT_OF_SCOPE`, `ALREADY_OPEN`, `YEAR_CLOSED`. The page may check the date and the reason length first for speed.
- A deadline may be moved earlier than the old one (MD10). The deadline is a reminder date, not a lock.
- A new `clientRequestId` for each dialog; a double press is saved once.
- Opening for some classes now and the rest later is allowed; a class already open is skipped.
- **Resume after a setup reopen (MC18).** When the Principal reopened the setup (`reopened: true`), the open classes show the button **Resume marks entry** (`resume: true`). It creates the sheets for papers added meanwhile, keeps every mark and clears the Reopened tag.
- Closing the dialog with unsaved input asks "Close without opening?".

## States to build
Loading the preview (skeleton rows); preview error with **Try again**; setup not ready; every class blocked ("Nothing can open for this exam yet." with the reasons); form validation; submitting; `PAPERS_NOT_OVER` retry; success result; extend with nothing pending; closed year ("This school year is closed. Marks are read-only."); Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Open classes and blocked classes are shown disabled with their reason. The exam name and term are display only.

## Responsive
375: a full-screen sheet with the buttons fixed at the bottom; 768 and up: a centred dialog about 40 rem wide. The class list scrolls inside the dialog when long (a school with many classes). No horizontal scroll.

## Accessibility
The dialog traps focus and returns it to the button; each class checkbox is named "Class 7, last paper 12 Nov"; errors are linked to their fields and announced; the result is announced.

## Downstream
Opening creates the sheets (b3, b4 now have data), sets the exam to "Marks entry" in the exam list (a1) and sends one staff message per teacher: "Marks entry for Half-yearly is open. Deadline 8 Dec." Extending sends "The deadline for Half-yearly marks is now 12 Dec." to teachers with pending sheets only.

## Role differences
Exam cell (in scope) and Principal. A Coordinator sees only the classes of the scope. Nobody else.

## Exact copy
- Open marks entry for {exam} · Select all that can open · Deadline · Why are you opening before the last paper? · Extend the deadline · New deadline · All open classes
- Marks entry cannot open yet. · Finish the setup first. · Some classes still have a paper to come. · Choose today or a later date. · Say why you are opening early (at least 5 characters).
- {n} sheets have no teacher allocated. Enter the marks on their behalf or fix the allocation. · Already open. Deadline 8 Dec.
- Resume marks entry · Marks entry resumed. 2 new sheets created. Every mark entered is kept.
- Marks entry is open. 56 sheets created for 2 classes. · The deadline is now 12 Dec. · The deadline is now set. No sheet is pending, so nobody was told.

## Built (2026-10-23)
`OpenMarksEntryDialog` (one component, `mode: 'open' | 'extend'`, both read `GET /marks/exams/:eid/open-preview`). Class rows are checkboxes with the sentence under each; the early reason box shows once a ticked class has a paper to come or the server answers `PAPERS_NOT_OVER`; **Resume marks entry** replaces the button label when every ticked class is a resume; the no-teacher list is a collapsible with a link to Teacher allocation; closing with input asks "Close without opening?". Extend: a choice of all open classes or one, the new date with "Now 8 Dec", an optional reason. Both end with a result panel and **Done**. A hand-typed `?panel=` for a person without the right shows nothing.
