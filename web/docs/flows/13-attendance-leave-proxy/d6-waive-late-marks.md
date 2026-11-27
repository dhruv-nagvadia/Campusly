# D6. Waive late marks (dialog on D4)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3l, 4D R42, 11 screen 18, 12) | Part: **13d** | Surface: responsive web (dialog, full width on a phone).

Role: **HR Executive** (button **Waive late marks** on D4). Nobody else sees the button. The Principal approves the request in the Approvals inbox (action `late_waiver`); HR is the maker and never approves.

## Purpose
Ask the Principal to cancel late marks that should not count (a bus strike, a power cut, a school event), for one person or for everyone, over a range of days.

## Fields and content
- **Person** (optional): "Everyone" or one staff member (name and code).
- **From** and **To** (required): dates; **To** is not before **From**. A range may include days that are not yet late marks; only existing late marks count. Starts as the first of the month of the date shown on D4 up to that date.
- **What will be waived**: after the person or the dates change (and the dates are valid), the page asks the server for a dry run and shows "N late marks of M people will be waived." (singular "1 late mark of 1 person will be waived.") and a sample list "Isha Menon, 14 Oct 2026" (up to 8, then "and N more"). While it checks: a short skeleton. Marks that are already waived or already in a pending waiver are not counted.
- **Reason** (required): 10 to 200 characters, counter shown.
- Buttons **Cancel** and **Send for approval** (disabled until the dry run found at least one mark, with that reason on the button).

## Rules and validation
- Exact messages: Reason "Write at least 10 characters" / "Use 200 characters or fewer" · Date "Pick a date" · To "The first date must not be after the last." Server answers shown inline (never swallowed): `NO_LATE_MARKS` "There are no late marks to waive in these dates." (also shown as a warning when the dry run finds none) · `MONTH_LOCKED` "{Month} is closed. Ask HR to reopen it." · `VALIDATION_ERROR` fields on the field they belong to · anything else as an alert with **Try again**.
- The waiver is a request: nothing changes until the Principal approves. Waived marks then do not count for the late rule or payroll; a deduction already posted is restored (R42). A late mark in a closed month cannot be waived.
- The send re-checks the marks on the server at that moment.

## After sending
The dialog shows a success message with the server text ("Waiver for 4 late marks sent as REQ-0042.") and "It counts only after approval." The only button is **Done**.

## States to build
Empty form with defaults; checking; nothing to waive (warning, Send disabled); validation per field; submitting; success; month closed; error with **Try again**; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Everything is editable until it is sent. After success the form is replaced by the message.

## Responsive
Dialog 560 wide on desktop, full width on a phone; From and To side by side from 640, stacked below; sample list scrolls inside the dialog when long; buttons stack full width on a phone with 44 px targets.

## Accessibility
Labels and helper text tied to the fields; the dry-run result is a polite live region so a screen reader hears the new count; the success message is announced as a status; Esc closes (blocked while sending); chips and counts are text.

## Downstream
Creates one `late_waiver` approval request (title "Late mark waiver, 4 marks", detail = the reason) and a waiver record that lists each staff and date. On approval the marks leave the late count of the month and the payroll summary. Logs `staff_late_waiver_raised`.

## Exact copy
- Waive late marks · Send for approval · Everyone
- N late marks of M people will be waived.
- There are no late marks to waive in these dates.
- It counts only after approval.
- Write at least 10 characters
