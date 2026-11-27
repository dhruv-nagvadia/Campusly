# D9. Attendance months: close, reopen, export

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3m, 4E R45, 5 payroll, 11 screen 16) | Part: **13d** | Surface: responsive web (card per month, drawer, dialogs).

Role: HR Executive closes, reopens, keeps open and exports. Principal, Vice Principal, Administrative Officer and Trustee see the list and the things to fix, read only. Other roles do not see the page (403: "You do not have access to staff attendance.").

Route: `/schools/:schoolId/staff-attendance/months` (fourth tab: Months).

## Purpose
Close a month of staff attendance when everything is settled so payroll can rely on it, and see what still needs fixing before it can close.

## Data shown (`GET /staff-attendance/months`)
Line under the header: "Attendance is kept from 1 Jun 2026. A month closes by itself on day 5 of the next month unless HR keeps it open."

One card per month, newest first (the running month and up to six earlier months):
- **Month** (September 2026) and a **status chip**: **Open**, **Closing** (it has things to fix), **Locked**. The running month also shows **This month is running**.
- A line about the lock: "Closed by Neha Kapoor on 3 Oct 2026" or "Closed by itself on 5 Oct 2026"; "Reopened 1 time" when it was reopened; "Kept open past the cut-off day" when HR kept it open.
- **Things to fix**: one chip per kind with its count (Not punched 3, Out missing 2, Punch waiting for review 1, Leave waiting for a decision 1, Missed punch waiting for a decision 1). Each chip opens the things-to-fix drawer. With none: "Nothing to fix".

## Things to fix (drawer, `GET .../months/:month/blockers`)
Title "September 2026: things to fix". A filter ("All (7)", then each kind with its count). Table: Staff, Date, What, link **Open this day** to Today for that date (`/schools/:id/staff-attendance?date=2026-09-14`). Up to 300 rows ("Showing the first 300."). Empty: "Nothing to fix in this month." Loading skeleton; error with **Try again**.

## Actions (HR Executive only)
| Button | When | What it does |
|---|---|---|
| **Close month** | the month has ended, is not locked, and nothing is to fix | Opens a confirm: "Close September 2026? After closing, nobody can change punches, leave or marks for this month without a reopen that the Principal approves. Payroll uses these figures." Buttons **Not now**, **Close September 2026**. The Principal and HR are told. |
| Close month, disabled with the reason | running month: "This month is running. It can be closed after it ends." / things to fix: "7 things to fix first." | none |
| **Request reopen** | the month was closed by HR | Dialog with a reason (10 to 200 characters, "Write at least 10 characters"). Creates a request for the Principal. Toast: "Request to reopen September 2026 sent as REQ-0004." |
| **Reopen requested (REQ-0004)** | a request is waiting | shown instead of the button |
| **Keep open** / **Stop keeping open** | the month has ended and was not closed by HR; for a month that closed by itself, **Keep open** opens it again | Toggle. Text: "Without this, the month closes by itself on day 5 of the next month." |
| **Export payroll summary** | any month | Downloads `staff-payroll-2026-09.csv`: a row per person with paid days, loss of pay days, present, late marks, late-rule deductions, half days, absent, leave days and leave without pay. Toast: "42 rows exported". |
| **Export register** | any month | Downloads `staff-register-2026-09.csv`: a row per person with a column for each day and its status code. Toast: "42 rows exported". |

A month that closed by itself needs no request to reopen: Keep open lifts the lock. A month HR closed needs a Principal-approved reopen (BR-27-10). If payroll has paid the month the fix is an adjustment in the next month (Flow 17).

## Locked fields and role differences
Everyone except the HR Executive sees the list and the things to fix. The actions are not shown; one line says "Only the HR Executive closes, reopens and exports months." The Trustee sees the same line.

## States to build
Loading skeleton, error with **Try again**, no access, empty ("No months to show yet."), refresh error alert, drawer states, close and reopen dialogs: validation, submitting, server error shown inside the dialog (MONTH_BLOCKED, MONTH_NOT_ENDED, ALREADY_LOCKED, NOT_LOCKED, REQUEST_OPEN), exporting. 375 / 768 / 1440 / 1920, Dark.

## Responsive
- 375: month cards full width, chips wrap, action buttons stack full width, the drawer table scrolls inside its box, dialogs fill the screen, tap targets 44 px.
- 768: buttons wrap in a row.
- 1440 and 1920: cards stay one column at a readable width inside the content width (capped at 1200, centred).
- No horizontal page scroll.

## Accessibility
Status is text plus chip, never colour alone; each chip is a button that says what it opens ("Not punched, 3, open the list"); dialogs trap focus, close with Esc and return focus to the button; the disabled reason is visible text next to the button, not only a tooltip; downloads are announced by the toast.

## What it creates for later screens
The lock (`MONTH_LOCKED`) that Today, My attendance, the leave screens, Substitutions and Approvals obey for every date in the month; the Late-rule deductions posted at close; the `attendance_reopen` approval request; the payroll summary that Flow 17 reads; audit events for close, reopen request, keep open and export.
