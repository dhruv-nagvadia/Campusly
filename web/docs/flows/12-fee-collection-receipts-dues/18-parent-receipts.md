# 18. Parent receipts

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Receipt", 6, 7) | SRS: Phase 22 | Surface: client web, Parent workspace (signed in), two pages (list and one receipt). Part of **Flow 12c**.

Role: Parent. Routes `/parent/receipts` and `/parent/receipts/:receiptId`. Menu: Family > Receipts.

## Purpose
Let a parent find and print any receipt of their children, whether it was made at the counter or online.

## Entry and exit
- Comes from: the menu, 16 Fees, 17 Pay (receipts made), the "receipt issued" message.
- Goes to: the receipt page, 16 Fees.

## Fields and content
### List
- Filters: **Child** (All or one), **Year** (the school's years that have receipts, default current), **Mode** (All, Cash, UPI, Card, Cheque, Bank transfer, Online).
- Table (cards at phone width): **Receipt number**, **Date**, **Child**, **Mode**, **Amount** (received, not credit), **Status** (badge: Valid, Cancelled, Cancel requested, Cheque bounced; cheque not cleared shows "Cheque pending"), a **Paid online** badge for Online.
- Header figures: **Paid this year** (valid receipts) and **Receipts**.
- Newest first, 25 a page.
- **Payments waiting** notice when an online order is Pending, with a link to 17.

### Receipt page
- The same printable receipt as the staff page (school name, address, receipt number, date, child, class, admission number, lines by head and period, total, total in words, mode and reference, "Computer generated receipt", QR to the public check page), without staff actions.
- Buttons **Print or save as PDF** (the browser print, A5 styles) and **Back**. When the receipt is part of a joint payment: "Paid together with" links to the other children's receipts of the same payment.
- A cancelled receipt is shown struck through with "This receipt was cancelled on <date>." A bounced cheque shows its note.

## Rules and validation
- Only receipts of the family's own children (same rule as 16); any other id answers not found.
- Reads only. A parent cannot cancel, refund or edit; the page says "To correct a receipt, contact the school office."
- Reference shows as stored: Card shows the first 4 only (like the staff receipt), UPI shows the masked id for Online.
- Printing is not logged (the staff page counts prints; the parent copy does not).

## States to build
Loading, Error, Empty ("No receipts yet."), Filters, Phone cards, Print layout (A5), 375/768/1440/1920, Dark.

## Locked fields
Everything (read only).

## Exact copy
- Receipts
- Paid this year
- No receipts yet.
- Paid online
- Print or save as PDF
- To correct a receipt, contact the school office.
- Computer generated receipt

## Components
PageHeader, DataTable, Select, Badge, Alert, EmptyState, Button, the receipt sheet used by the staff receipt page (`ReceiptBits`), QueryState.

## Research notes
Brief sections 3, 6. One receipt per child and receiving account, so a sibling payment shows as several receipts of one payment.
