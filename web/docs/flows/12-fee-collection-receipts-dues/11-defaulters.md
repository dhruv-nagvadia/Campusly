# 11. Defaulters

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 1, 3 "Late fine rule" and "Reminder schedule", 4 R9, Q4, Q9) | SRS: Phase 20 | Surface: client web staff app, one page. Part of **Flow 12b**.

Role: Cashier and Accountant (read, send reminders, print notices); Principal, Administrative Officer and Trustees (read only). Route `/schools/:schoolId/fees/defaulters`. Menu: Fees > Defaulters (Cashier, Accountant, Principal, Administrative Officer); Trust view reaches it from the school card on the Fee dashboard.

## Purpose
Show every child who has fees past the due date, how much and for how long, so the office can collect, remind or send a notice.

## Entry and exit
- Comes from: the menu, 1 Fee dashboard ("Overdue" figure), the Trust Fee dashboard card, Home counter card.
- Goes to: 2 Collect fees (row), 12 Demand notice (selected rows), the student's Fees tab, 15 Reminders log, 13 Late fine and reminders.

## Fields and content
- Header figures: **Children with overdue fees**, **Overdue amount**, **Of which late fines**, **Reminders sent this month**.
- A banner when the late fine rule is off: "Late fines are off for this school." with a link to 13 (Principal and Accountant see "Open settings").
- Filters: **Search** (child name, admission number, parent mobile), **Class**, **Overdue for** (All, 1 to 30 days, 31 to 60 days, 61 to 90 days, Over 90 days), **At least** (rupees, default empty). Filters are kept in the address so a view can be shared.
- Table, one row per child (cards at phone width): checkbox, **Child** (name, admission number, "Left school" badge when the child left), **Class**, **Parent** (name, masked mobile), **Overdue** (rupees), **Fine** (rupees, 0 shown as a dash), **Oldest due date**, **Days overdue**, **Last reminder** (date and step, or "Never"), actions menu: **Collect fees**, **Send reminder**, **Demand notice**, **Fees tab**.
- Sorted by Overdue amount, largest first; a column header changes the sort. 25 rows a page.
- Selection bar when rows are ticked: "<n> selected", **Send reminder**, **Print demand notices**, **Clear**. "Select all <n> children in this filter" appears after the page is selected.
- **Export CSV** (Child, Admission no., Class, Parent, Mobile, Overdue, Fine, Oldest due date, Days overdue, Last reminder); the export writes the event `defaulters_exported`.

## Rules and validation
- A child is a defaulter when at least one fee item of the current year has a balance above zero and a due date before today. A receipt counts the day it is made, so a cheque that is received but not cleared is not overdue (it shows "Cheque pending" under the amount).
- Overdue is the balance of those items including fines; the credit held for the child is not subtracted (it is shown as "Credit Rs X" under the amount so the counter can offer it).
- RTE children and children with a zero balance never appear. A child who left school appears while a balance is open.
- **Days overdue** is today minus the oldest overdue due date. The bucket filter uses it.
- **Send reminder** (Cashier, Accountant): writes one message per child to the parent's mobile through the first channel that works in the order App, WhatsApp, SMS (the mock has no Parent app sign-in, so it uses WhatsApp; a child with no parent mobile is logged as Skipped: "No mobile number."). The text names the child, the overdue amount and the oldest due date. A child that already got a reminder today is skipped ("Already reminded today."). Result toast: "Reminders sent to <n> parents. <m> skipped." with a link to 15.
- **Print demand notices** opens 12 with the selected children (at most 50 at a time: "Select up to 50 children for notices.").
- The late fine rule runs when this page is read (see 13): amounts here already include today's fines.
- Read only roles do not see the checkboxes, Send reminder or notices; they see a note "Only the Cashier and the Accountant send reminders and notices."
- Closed year: the page shows the last year's open dues, read only: "This academic year is closed. Figures are read only."

## States to build
Loading, Error with Retry, Empty ("No overdue fees. Nobody is behind on payments."), Empty with filters ("No child matches these filters." with Clear filters), Fine rule off banner, Selection, Sending (button spinner), Done toasts, Read only, Phone cards, 375/768/1440/1920 layouts.

## Locked fields
All figures are calculated; nothing on this page is typed except filters.

## Exact copy
- Defaulters
- Children with overdue fees
- Overdue amount
- Of which late fines
- Reminders sent this month
- Late fines are off for this school.
- Overdue for
- Send reminder
- Print demand notices
- Export CSV
- Never
- Cheque pending
- Select up to 50 children for notices.
- Reminders sent to <n> parents. <m> skipped.
- No overdue fees. Nobody is behind on payments.
- No child matches these filters.
- Only the Cashier and the Accountant send reminders and notices.

## Components
PageHeader, Card, DataTable, TextField, Select, Checkbox, Button, ButtonLink, Badge, Alert, EmptyState, QueryState, menu of actions, `useToast`, cards at phone width.

## Research notes
`release8-feature-map.md` section 7 (Defaulters); brief sections 3 and 4.
