# C1. Results to parents (the class board)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P1 to P4, P9, P17, 22 "Contract and routes as written (15c-1)", RS1 to RS6, RS18, RS19, RS26) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C1 Results to parents** | `/schools/:schoolId/exams/results?exam=&panel=&class=&division=&student=` | Menu **Results to parents** (group Exams; `/school/results` redirects here); the **Exams** button of the school page for a Trustee; a link from the locked marks board (b1) |

Code: `src/features/exams/results/pages/ResultsBoardPage.tsx` (stub today), tabs in `parts/ResultsTabs.tsx`, chips in `parts/ResultChips.tsx`. Calls: `GET /schools/:id/results?examId=` (`useResultsBoardQuery`), then the dialogs of c2, c4 and c8.

Who sees it: **Principal, Vice Principal and the exam cell in scope** act. The **Administrative Officer** and the **Trustee** read the class summary (and the Administrative Officer may open the preview). A **Teacher** gets 403 and the sentence in `RESULTS_ERRORS.NOT_ALLOWED`; a Teacher's menu opens the tracker (c6) instead.

## Purpose
Show which classes have their results published to families, and let the right person preview, send for approval, publish, schedule, withdraw and read the corrections, one division at a time or a whole class at once.

## Content
1. Header: "Results to parents", the **exam picker** (result-type exams in marks entry, locked or published; each choice shows `statusText` such as "Partly published, 3 of 6"), buttons **Run results jobs now** (exam cell, Principal), **Export** (summary CSV, print), the tab strip `ResultsTabs` (Classes, Tracker, Remarks, Re-checks, What parents see: by role).
2. Banners: no exam locked ("No exam is locked yet."), exam still in marks entry ("Lock it in Marks entry to publish its results."), closed year ("This year is closed. Results can be read, not changed."), a count line "{n} re-check requests are open" linking to c7.
3. **Class table**, one row per class: class, status chip (Not published, Awaiting Principal, Scheduled with the time, Published with the date, Withdrawn, Partly published "1 of 2"), students, class average, below pass, **Seen by parents** ("18 of 24"), a pending-change note ("1 marks change is waiting"), and the buttons the caller may use. Expanding a class lists its **divisions** with the same columns (the unit of publication is the division, RSD2); a division with a problem says why in the `reasons` text.
4. Buttons per row (`ResultsRowCanDto` with a reason when off): **Preview** (opens c2), **Send for approval** (exam cell, approval on), **Publish** (Principal; exam cell when approval is off), **Schedule** (Principal), **Withdraw** (Principal, published only), **Corrections** (Principal, exam cell). Header button **Publish all {n} classes** (Principal; n is `publishAllCount`).
5. After an action: toast "5 classes published. Every parent gets the result within a minute." or the exact sentence of the answer (`message`); a `skipped` list under the table when a class publish skipped divisions ("7-B: a marks change is waiting").

## Rules and validation
- A class action acts on every ready division and reports the rest in `skipped`; none ready gives the first reason (RS1).
- A division is ready only when locked, with no pending marks change, setup Ready and the year open (RS2). Only the exam types in `RESULT_PUBLISHED_TYPES` are listed.
- An Awaiting row cannot be published directly: "Decide the request in Approvals." with a link (RSD6).
- The picker keeps its choice in the URL (`exam`); a dialog keeps its state in `panel`, `class`, `division` (reload restores it).
- Every write carries a new `clientRequestId` per dialog.

## States to build
Loading skeleton, error with **Try again**, no exam locked, exam with no result-type paper, a class with no active student (not listed), Partly published, Awaiting, Scheduled (with Held note), Withdrawn, closed year, 403, 404 for an exam the caller may not see; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Buttons the caller may not use stay visible and disabled with the reason from `can` and `reasons` (for example "Only the Principal publishes. Send it for approval.", "You can publish this yourself.").

## Responsive
375: rows become stacked cards (class, chip, figures in two columns, buttons in an overflow menu); 768: table with divisions on expand; 1440 and 1920: full table, the tab strip left, no horizontal scroll.

## Accessibility
The table has a caption "Result publication by class"; chips carry text, not colour alone; expand buttons announce "Show divisions of Class 7"; toasts are `role="status"`; focus returns to the row after a dialog closes.

## Downstream
Published rows feed the parent and student Results lists (c9, c10), the Exams tab "New" tag (a12, a13), the tracker (c6), the re-check desk (c7), the Home cards (c12) and, later, the report card warning (15c-3). Writes the audit log; sends the messages of RS6.

## Role differences
Principal and Vice Principal: every action. Exam cell: Preview, Send (or Publish with approval off), Corrections, Export. Administrative Officer: read, Preview. Trustee: read only, class level. Teacher: none.

## Exact copy
- Results to parents · Not published · Awaiting Principal · Scheduled · Published · Withdrawn · Partly published · Seen by parents
- Send for approval · Publish · Publish all {n} classes · Schedule · Withdraw · Corrections · Preview
- No exam is locked yet. · Lock it in Marks entry to publish its results. · Decide the request in Approvals.
- {n} classes published. Every parent gets the result within a minute.

## Built
Built (2026-10-25): `pages/ResultsBoardPage.tsx` with `parts/ResultsBoardRows.tsx` (table from 640 up, cards on a phone, divisions expand), `ResultsTabs`, `ResultsQueryState`, `ResultChips`. Buttons come only from the row `can` and `reasons`; the open panel is in the URL (`?exam=&panel=&class=&division=&student=`). Gaps: no `can` flag for Run results jobs now (uses `can.settings`) or for the class sheet (shown per division when `can.corrections`); Withdraw, Corrections and schedule changes act on a division (a class with one division delegates). Not browser-checked at 375, 768, 1440, 1920 or in Dark. UI test: `results/results.ui.test.tsx`.
