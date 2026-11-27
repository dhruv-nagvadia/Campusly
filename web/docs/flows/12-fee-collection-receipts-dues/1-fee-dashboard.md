# 1. Fee dashboard (Collection)

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 1, 3, 5) | SRS: Phase 19 | Surface: client web staff app, one page. Part of **Flow 12a**.

Role: Accountant and Cashier (full), Principal and Trustees (read only, no Collect button). Route proposal `/schools/:schoolId/fees/collection` (menu **Collection**).

## Purpose
One look at what came in today and this year, what is overdue, and what needs the office's attention.

## Entry and exit
- Comes from: the menu, Home tiles (Cashier "Collected today", Accountant "Fees today")
- Goes to: 2 Collect fees, 4 Receipts, 5 Cheques, 6 Day close, 11 Defaulters (12b, link shown disabled until built: "Coming with Dues"), the Approvals inbox

## Fields and content
- **Year** label (current year; a closed year opens read only).
- Four tiles: **Collected today** (total, with a line per mode: Cash, UPI, Card, Cheque, Bank transfer), **Collected this year** (total and share of billed, "62% of Rs 1,24,00,000"), **Overdue** (amount and number of students; link "See defaulters"), **Next instalment** (label, due date, amount still to come).
- **Collection by class** (horizontal bars: collected against billed, per class of the year; click opens Receipts filtered later: not in 12a, bars are not links).
- **By receipt series** (table: series, receipts today, amount today, amount this year).
- **Needs attention** (list, each a line with a link): cheques waiting to be deposited, bounced cheques, receipts with a cancel request, refunds to pay, days not closed (older open days), students with no approved structure.
- **Latest receipts** (last 8: number, student, mode, amount, time; link "All receipts").
- Buttons: **Collect fees** (primary, Cashier and Accountant), **Close day** (opens 6).

## Rules and validation
- Figures come from valid receipts only; cancelled receipts and bounced cheques are not counted. A "Cancel requested" receipt still counts.
- "Collected today" is the school calendar day. Billed and collected this year use the current academic year of the school.
- The Cashier sees the whole school's figures (counter totals matter) but "Latest receipts" and "Needs attention" show the cashier's own items first with the label "Yours".
- Principal and Trustees see the tiles and lists, no Collect or Close day button.
- A school with no billed students shows the empty state.

## States to build
Default, Loading (skeleton tiles), Empty ("Nothing to collect yet" when no fee item exists), Error with retry, Closed year (read only banner), Needs-attention empty ("All clear"), Small screens (tiles stack, bars become a list).

## Locked fields
None (read only page).

## Exact copy
- Collection
- Collected today
- Collected this year
- Overdue
- Next instalment
- Collection by class
- By receipt series
- Needs attention
- Latest receipts
- Collect fees
- Close day
- All clear
- Nothing to collect yet. Fees appear after a fee structure is approved.
- This academic year is closed. Figures are read only.

## Components
Card, KPI tile, bar list, DataTable, Badge, Button, Alert, EmptyState, Skeleton, link.

## Research notes
`release8-feature-map.md` section 7 (Fee dashboard); brief section 5 (downstream tiles).
