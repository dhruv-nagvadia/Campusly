# 15. Reminders log

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Reminder schedule", 4 R13, 7) | SRS: Phase 20 | Surface: client web staff app, one page. Part of **Flow 12b**.

Role: Cashier, Accountant, Principal, Administrative Officer and Trustees read it. Route `/schools/:schoolId/fees/reminders`. Menu: Fees > Reminders (same people as Defaulters).

## Purpose
Prove what was sent to which parent and when: scheduled reminders, reminders sent by hand and printed demand notices.

## Entry and exit
- Comes from: the menu, 11 Defaulters (toast link, "Last reminder" cell), 13 settings.
- Goes to: the student's Fees tab, 11, 13.

## Fields and content
- Filters: **From** and **To** (dates, default the last 30 days, at most 366 days), **Type** (All, Scheduled, Sent by hand, Demand notice), **Result** (All, Sent, Skipped), **Search** (child, admission number).
- Table (cards at phone width): **Date and time**, **Child** (link), **Class**, **Type**, **Step** (for scheduled: "3 days before due date", "On due date", "7 days after due date"; blank for others), **Channel** (App, WhatsApp, SMS or Printed), **Result** (Sent or Skipped with the reason), **Amount** (overdue at that time), **By** ("System" or a name).
- Header figures for the range: **Sent**, **Skipped**, **Demand notices**.
- **Export CSV** (all columns; the export writes the event `reminders_exported`).
- 50 rows a page, newest first.

## Rules and validation
- The log is never edited or deleted. One row per child per run (a notice printed twice is two rows).
- Skipped reasons: "No mobile number.", "Already reminded today.", "Nothing overdue now.".
- Range errors: "Pick a start date that is not after the end date." and "Choose a range of up to 366 days."
- A Cashier sees every row (reminders are not personal to a cashier).

## States to build
Loading, Error, Empty ("No reminders in this range."), Filters, Phone cards, 375/768/1440/1920.

## Locked fields
Everything (read only page).

## Exact copy
- Reminders log
- Scheduled
- Sent by hand
- Demand notice
- Sent
- Skipped
- No reminders in this range.
- Pick a start date that is not after the end date.
- Choose a range of up to 366 days.

## Components
PageHeader, DataTable, TextField (date), Select, Badge, EmptyState, QueryState, Button (export), `useToast`.

## Research notes
Brief sections 3, 7.
