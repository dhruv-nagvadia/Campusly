# 12. Demand notice

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (section 6 Documents, section 7) | SRS: Phase 20 | Surface: client web staff app, print page. Part of **Flow 12b**.

Role: Cashier and Accountant. Route `/schools/:schoolId/fees/defaulters/notice?ids=<student ids>&payBy=<YYYY-MM-DD>`. Like the receipt (screen 3) this page is also the print page (A4, one letter per page).

## Purpose
A letter to the parent that lists what is overdue and by when to pay, printed and handed over or sent home with the child.

## Entry and exit
- Comes from: 11 Defaulters (row action "Demand notice" or selected rows "Print demand notices").
- Goes to: back to 11. Printing logs the notice.

## Fields and content
- On screen (not printed): a bar with **Pay by** (date, default today plus 7 days, not in the past), the count "<n> notices", buttons **Print** (primary) and **Back to defaulters**.
- One letter per child on its own page:
  - School name, address, phone (from the school profile), date of the letter.
  - "To the parent or guardian of <child>, Class <class>, Admission no. <no.>" and the parent's name.
  - Subject line "Fee reminder: overdue fees".
  - A table: **Fee**, **Period**, **Due date**, **Amount due** (balance of each overdue item, fines on their own lines labelled "Late fine"), **Total overdue** at the bottom, and "Credit held Rs X" when the child has credit.
  - Text: "Please pay Rs <total> on or before <pay-by date> at the school counter. If you have already paid, please ignore this notice and show the receipt at the office."
  - Line "Computer generated notice. No signature required." and the name of the school and the person who printed it with the date.
- Unknown parent name prints "Parent or guardian".

## Rules and validation
- The letters show the figures of the moment the page is read (fines included).
- **Print** first calls the log endpoint (one Notice entry per child in 15 and the event `demand_notice_printed`), then opens the browser print dialog. Printing the same child twice on the same day logs twice (the log says how many).
- At most 50 children; more are refused with "Select up to 50 children for notices." (the page shows the same text with a back link).
- A child that no longer has overdue fees is dropped with a note on screen: "<name> has nothing overdue now."
- Pay by in the past: "Pick today or a later date."
- Read only roles do not open this page (403 "Only the Cashier and the Accountant can print notices.").

## States to build
Loading, Error, one letter, many letters, a child dropped, Pay by error, Printing, Phone width (the letter stacks, the bar stays on top), `@media print` (hides the bar, one letter per page, no shadows, greys only).

## Locked fields
All letter content.

## Exact copy
- Demand notice
- Pay by
- Print
- Back to defaulters
- Fee reminder: overdue fees
- Total overdue
- Late fine
- Computer generated notice. No signature required.
- <name> has nothing overdue now.
- Pick today or a later date.

## Components
Card (on screen), print styles (shared `no-print` class), DataTable-like plain table, TextField (date), Button, Alert.

## Research notes
Brief section 6 (Demand notice as a letter).
