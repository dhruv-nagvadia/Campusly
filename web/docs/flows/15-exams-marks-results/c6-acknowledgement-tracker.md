# C6. Acknowledgement tracker

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P10, P11, 22 RS11 to RS13, RSD10, RSD18) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C6 Acknowledgement tracker** | `/schools/:schoolId/exams/results/tracker` or `/tracker/:divisionId` `?exam=&filter=` | Teacher menu **Results** (the redirect picks the first division of the class teacher); tab **Tracker** on c1; the Home card "Not yet acknowledged" |

Code: `src/features/exams/results/pages/ResultsTrackerPage.tsx` (stub today). Calls: `GET /schools/:id/results/tracker?examId=&divisionId=` (`useResultsTrackerQuery`), `POST /results/publications/:pid/remind`, `POST /results/publications/:pid/informed`, `POST /results/export` (kind tracker).

Who sees it: the **class teacher** and **co-class teacher** of the division; the **exam cell** and **Principal** for any division; the **Trustee** only with "Trustee sees students" on (read only). The Administrative Officer has no tracker.

## Purpose
Show the class teacher which families have not opened or acknowledged the result, so the teacher can remind them or record that the parent was told in person.

## Content
1. Heading "Result tracker", pickers for exam and division, summary chips with counts: **Not opened**, **Seen**, **Acknowledged**, **Informed in person**, **Printed copy given** (a chip filters the list, `filter` in the URL).
2. One row per active student in roll order: roll, name, state chip, first seen date (a date only, never times or single openings), who acknowledged and when ("Nirav Sharma, 18 Oct"), marks teacher note when a student moved ("Moved to 7-B", "Moved here from 7-A").
3. Row action **Mark informed** with **Informed in person** or **Printed copy given** and a date (from the publish date to today).
4. Header buttons **Remind** (explains who gets it, shows `reminder.startsOn` when too early), **Export**, **Print**.

## Rules and validation
- State order: acknowledged, then informed or printed, then seen, then not opened (RS13).
- **Remind** from `ackReminderAfterDays` after publishing; goes to the guardians of students not acknowledged and not informed; at most one per family per day; errors `REMINDER_TOO_EARLY`, `REMINDER_LIMIT`, `NOTHING_TO_REMIND`; the message carries no marks.
- Informed date errors are `INFORMED_DATE`; marking again with the same method changes the date; it cannot be removed.
- The class teacher sees only own divisions (`NOT_ALLOTTED`); the view counts only guardian views (a student's own view does not count).

## States to build
Loading, error with **Try again**, not published (empty state "This class is not published yet."), withdrawn (list shows history), all acknowledged (chip row and "Everyone has acknowledged."), a teacher with no division (links to Remarks and Re-checks), closed year (read only); Light and Dark; 375, 768, 1440, 1920.

## Locked fields
**Remind** and **Mark informed** are disabled with the reason ("You can remind from {date}.", "Everyone has acknowledged or been told.", "This year is closed.").

## Responsive
375: students as cards with the chip and the action menu; summary chips scroll horizontally inside their own row; 768 and up: table.

## Accessibility
The chip filter is a group of toggle buttons with counts in the label; the table has a caption; dialogs for Mark informed are labelled; toasts are `role="status"`.

## Downstream
Acknowledged and informed students leave the Home count (c12) and the reminders; the export and print log the audit line.

## Role differences
Class teacher: own divisions, all actions. Exam cell and Principal: any division, all actions. Trustee: read only when allowed.

## Exact copy
- Result tracker · Not opened · Seen · Acknowledged · Informed in person · Printed copy given · Remind · Mark informed
- You can remind from {date}. · Everyone has acknowledged or been told. · Moved to {division} · Moved here from {division}

## Built
Built (2026-10-25): `pages/ResultsTrackerPage.tsx` (routes with and without `:divisionId`), `parts/ResultTrackerDialogs.tsx` (Remind confirm; Informed in person / Printed copy given with a date from the publish day to today). Filter cards are pressed buttons incl. Not acknowledged; table plus cards; CSV export; Print uses the export endpoint and the browser print. Gap: no per-row reason for Informed (the page-level `readOnlyReason` is shown). Not browser-checked. UI test: `results/results.ui.test.tsx`.
