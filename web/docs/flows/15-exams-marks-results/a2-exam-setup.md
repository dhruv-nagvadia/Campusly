# A2. Exam setup (one exam, its papers and components)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.4, 3.5, 4 R3, R6 to R13, 11 screen a2, 19 "Part 15a-1 contract", EX7 to EX15) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A2 Exam setup** | `/schools/:schoolId/exams/:examId` and `/schools/:schoolId/exams/new` (`?term=&group=` presets the form) | A name on A1, **Add exam** on A1, the links of the dialogs' results |

Code: `src/features/exams/pages/ExamSetupPage.tsx` (stub exists; one page for both routes), parts in `src/features/exams/parts/`. Calls: `GET /exams/:eid`, `POST /exams`, `PUT /exams/:eid`, `DELETE /exams/:eid`, `PUT /exams/:eid/papers`, `POST /exams/:eid/reopen`; the options (terms, groups with classes) come with the exam or the list (`ExamDto.options`).

Who sees it: every reader of A1 (read only unless `can.edit`). The exam cell inside the exam's group edits; the Principal also reopens. A teacher sees only the classes taught.

## Purpose
Define one exam of the year (name, type, term, group, classes, dates, default maximum) and its papers: for each class the subjects that are examined, each paper's maximum and its components (Theory 80 and Practical 20; Notebook 5 and Subject enrichment 5).

## Content, top to bottom
1. **Header** "Add exam" or the exam name; breadcrumb Exams. Tags: status chip, **Reopened** (with who, when and why in a tooltip), type. Actions: **Save**, **Delete exam** (secondary danger), **Reopen setup** (Principal, only when locked).
2. **Lock banner** (`lockText`): "Marks entry has started. Ask the Principal to reopen the setup." The Principal sees **Reopen setup** beside it.
3. **Exam card (fields):**
| Field | Control | Limits and copy |
|---|---|---|
| Name | text | 1 to 80; "Enter the exam name."; "Half-yearly already exists for Class 7." |
| Type | select: Periodic test, Internal assessment, Term exam, Other | helper from `EXAM_TYPE_HELP`; an Internal assessment shows "No dates. Marks entry opens when the school decides." and hides the date boxes |
| Term | select of the year's terms | "Choose a term." |
| Exam group | select (groups in scope that have exams) | "Choose an exam group." Changing it clears the classes |
| Classes | tick list of the group's classes | "Choose at least one class."; classes outside the person's scope are disabled with "This class is outside your section." |
| First date, Last date | date boxes | inside the year; "The last date cannot be before the first date."; "Choose dates between 1 Jun 2026 and 31 Mar 2027."; outside the term: warning "These dates are outside Term 1." |
| Default maximum | number | whole 1 to 500; "Enter a whole number from 1 to 500." Helper: "New papers start with this maximum." |
After the lock only Name, First date and Last date are editable; the others are disabled with `lockText`.
4. **Counts in term as** (read only, derived): the lines of `formulaText`, for example "Periodic tests of Term 1, best 2 of 3: 10 of 100" or "Not in the term formula" with a link to Term formula.
5. **Papers** (only for a saved exam), one block per class (collapsed on a phone, "6 papers, 2 left out"). A row per subject: subject name (stream for Classes 11 and 12), teacher text ("Isha Menon" or "No teacher allotted", never an error), **In this exam** switch, **Maximum** (number), **Counts in term** switch, **Components** editor, difference.
   - **Components editor:** a row per component: name (suggestions Theory, Practical, Internal, Notebook, Subject enrichment; free text up to 40), maximum (whole 1 to the paper maximum), **entered by** (The subject teacher, The theory teacher, The practical teacher); **Add component** (up to 6); remove. Live line "Components add up to 90, paper is 100." with the difference in danger colour; with no component the line says "One component: Total."
   - **Co-scholastic subjects** (Art, Physical Education) are listed greyed with "Graded A to C on the report card" and an **Also give marks** switch; switching it on makes them a paper.
   - A marks subject missing from the exam shows "Not in this exam" and **Add** (one tap puts the row in the save).
6. **Footer:** **Save papers** (separate from the exam card Save so a person can finish the form first), summary "42 papers, 3 with components".

## Rules and validation
- The sum of the components of a paper must equal the paper maximum; the Save is refused with the server's `COMPONENTS_MISMATCH` text and the row is focused.
- The same component name twice in one paper: "Use each component name once."
- Deleting an exam needs a confirmation naming the exam; only a Planned exam with no dated paper and no marks: otherwise **Delete exam** is disabled with `deleteReason` ("Only a Planned exam with no dated paper and no marks can be deleted."; "This exam is used in a formula. Remove it from the formula first.").
- Reopen setup: dialog "Reopen the setup of {exam}?" with a reason box (10 to 200 characters), "The exam cell is told and the exam is marked Reopened. Marks already entered are not changed." **Reopen setup** / **Cancel**.
- Adding a class adds its papers; removing a class removes them (confirmation "Remove Class 7 and its 8 papers?").
- A Closed year, a frozen school, a Trustee, a role that is read only: every box disabled and the reason at the top and under Save.
- Leaving with unsaved changes asks "Leave without saving?".

## States to build
Loading skeleton; error with **Try again**; not found (404 text); new (empty form); saved (toast "Exam saved."); validation (first error focused, inline messages, one danger alert for errors without a field); saving; locked (banner, disabled fields, Reopen for the Principal); reopened (tag, banner "Reopened by {name} on {date}: {reason}."); read only (role, Trustee, year, school); out of scope classes; delete confirmation, deleting, deleted (returns to A1 with a toast "Exam deleted."); papers: no papers yet (class with no marks subjects: "This class has no subject that is examined with marks."), group collapsed and open, components error, "Also give marks" on and off, no teacher allotted; warnings after a save (`warnings` in a polite alert); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Disabled, never hidden, each with its reason line under the box ("Marks entry has started. Ask the Principal to reopen the setup.", "This class is outside your section.").

## Responsive
375: one column, the papers as stacked cards (subject, then maximum and switches, then the components editor full width), the class blocks collapsed, sticky Save bar at the bottom. 768: the form in two columns, the paper rows as two-column cards. 1024 and up: the form card beside the counts card, the papers as a table (subject, teacher, in exam, max, counts, components, difference). 1920: content capped. No horizontal page scroll; the table never scrolls the page.

## Accessibility
One `h1`; every field has a label and its message in `aria-describedby`; the first error is focused after a failed save; the component rows are a list with a remove button named "Remove component {name} of {subject}"; the live sum is a polite region; dialogs trap focus.

## Downstream
Papers and components are what 15b builds its mark sheets from (one sheet per exam, division, subject and part) and what the formula lines read; 15a-2 adds dates to each paper (paper ids are kept across saves). A save refreshes `Exams` and re-checks the formulas that use the exam.

## Role differences
Exam cell inside scope: edit; Principal: also Reopen; Vice Principal: whole school; Coordinator, Section Head, named member: their groups; Administrative Officer, Trustee, teacher: read only.

## Exact copy
- Add exam · Exam setup · Save · Save papers · Delete exam · Reopen setup · Add component · Add · In this exam · Counts in term · Entered by
- Components add up to {sum}, paper is {max}. · One component: Total. · Use each component name once.
- Graded A to C on the report card · Also give marks · Not in this exam · No teacher allotted
- Marks entry has started. Ask the Principal to reopen the setup. · This class is outside your section. · Reopened by {name} on {date}: {reason}.
- {name} already exists for {class}. · Classes of different exam groups cannot share one exam. · {class} has no formal exams.
- Only a Planned exam with no dated paper and no marks can be deleted. · This exam is used in a formula. Remove it from the formula first.
- Exam saved. · Exam deleted. · Leave without saving?

## Built
Built (2026-10-23): `ExamSetupPage.tsx` (one page for `/exams/new` and `/exams/:examId`) with parts `ExamForm`, `PapersEditor` (a block per class, collapsed on narrow screens unless there is one class; a row per subject as a card that is one grid line from 1024), `ExamSetupDialogs` (delete, reopen, remove class), `examDraft.ts` (drafts and checks), `LeaveGuard.tsx`. Save and Save papers are separate; edits to papers are kept as per-row overrides so an exam save does not lose them. Server `fields` such as `rows.3.components` are mapped to the row by the index of the sent rows. Leaving with edits asks "Leave without saving?". Styles `examSetup.module.css`. Not browser-checked at the four widths or in Dark.
