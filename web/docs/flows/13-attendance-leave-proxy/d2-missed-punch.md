# D2. Missed punch (drawer on D1)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3k, 4E R46, screen 5) | Part: **13d** | Surface: responsive web (drawer, full width on a phone). Opens from D1 only.

## Who sees it
Every person with a staff record who opens My attendance (D1). The request is the person's own: nobody raises a missed punch for someone else here (HR adds a Manual punch from Today instead).

## Purpose
Ask for a missing In or Out time for a day inside the window, with a reason. HR decides it in Approvals.

## Entry
- From a **day** in the calendar (D1 day detail, button **Missed punch**): the Date is fixed to that day and shown **disabled** with the line "The date comes from the day you chose."
- From the **page button** (D1 header): Date is a date field limited to the allowed window: from today minus the window (7 days) up to today. The field starts on yesterday.

## Fields
| Field | Rule | Message |
|---|---|---|
| Date | required; not in the future; within the window (default 7 days, school setting); not in a closed month; a working day for the person | "Pick a date" · "Pick today or an earlier day." · "Missed punches can be sent within 7 days. Ask HR." · "September 2026 is closed. Ask HR to reopen it." · "This day is a holiday or a weekly off." |
| In time | optional, `HH:mm`; at least one of In and Out | "Give the In time, the Out time, or both." · "Use a time like 09:30" |
| Out time | optional, `HH:mm`; after the In time when both are given | "Use a time like 17:30." · "The Out time must be after the In time." |
| Reason | required, 10 to 300 characters, trimmed | "Write at least 10 characters" · "Use 300 characters or fewer" |

Under the fields, always visible:
- "You have used 1 of 2 missed punches for October 2026." (the count of the month of the chosen date when it is the month on screen, otherwise "The limit is 2 missed punches a month.")
- "Goes to HR, or your reporting head." (the screen does not know the approver's name: HR Executive first, else the reporting head, and HR's own request goes to the Principal; the maker never approves.)

When the limit is already used the drawer opens with a warning and **Send request** disabled, the reason as text: "You have used both regularisations for this month. Ask HR." (limit 0: "Missed punches cannot be sent. Ask HR.").

## Buttons
- **Cancel** (closes; asks nothing, the form is short).
- **Send request**: validates (zod `regularisationSchema`, then the domain `regProblem` for window, future, order and limit), shows the first problem under its field and moves focus to it. Then `POST /schools/:id/staff-attendance/me/regularisations` with `{date, inTime?, outTime?, reason}`; the button shows loading and the drawer cannot be closed while sending.

## Server answers
- 400 `VALIDATION_ERROR` / `REG_EMPTY` / `REG_ORDER` / `REG_FUTURE` / `REG_WINDOW` / `REG_NOT_WORKING`: the message goes under the field named in `fields` (date, inTime, outTime).
- 409 `REG_LIMIT`, `MONTH_LOCKED`, `REG_OPEN` ("You already sent a request for this day."): an inline alert at the top with the server sentence (a `MONTH_LOCKED` or `REG_*` code that names `date` also marks the date field).
- 403 `NO_STAFF`, school lock, and any other failure: inline alert with **Try again**.
- **Success**: the drawer closes, a toast shows "Missed punch for 14 Oct 2026 sent as REQ-0042." The month, the requests list and Approvals refresh. If the approver is HR or the reporting head they are told in their inbox (Flow 11 engine).

## States
Empty form; validation per field; submitting; error with Try again; success; limit used (disabled); month closed (alert); 375 / 768 / 1440 / 1920; Dark.

## Access and locked fields
Needs a staff record (the D1 page already hides the button without one). Date is disabled when opened from a day. Date, In, Out and Reason are disabled while sending.

## Responsive
At 375 the drawer fills the width, the two time fields stack and the footer buttons stack (Send request on top, 44 px). From 640 the two times sit side by side. The drawer is 480 wide on desktop and large.

## Accessibility
Every field has a visible label and its helper or error tied by `aria-describedby`; the first invalid field takes focus after a failed Send; the alert is `role="alert"`; Esc closes unless sending; the disabled Date explains why in text.

## What it creates
A `regularisation` approval request (maker is the person, one step: HR Executive, else the reporting head, else the Principal), counted against the month's limit while Pending or Approved. On approval a punch with source Regularised is added and the day status is worked out again (Flow 13d rule R46). The request number appears in D1 under "My missed punch requests".

## Exact copy
- Missed punch · Send request · Cancel
- Date · In time · Out time · Reason · "Give the In time, the Out time, or both." (helper under In time)
- You have used 1 of 2 missed punches for October 2026. · Goes to HR, or your reporting head.
- Missed punch for 14 Oct 2026 sent as REQ-0042.
