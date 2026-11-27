# 4. Receipts

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4) | SRS: Phase 19 | Surface: client web staff app, one list page. Part of **Flow 12a**.

Role: Accountant (all receipts), Cashier (own receipts by default, **Whole counter** switch shows all), Principal, Trustees and Administrative Officer (read). Route proposal `/schools/:schoolId/fees/receipts`.

## Purpose
Find any receipt, see its state, and open it.

## Entry and exit
- Comes from: the menu, 1 Fee dashboard (Latest receipts, Needs attention)
- Goes to: 3 Receipt view; 2 Collect fees; 7 Cancel request (from the row menu)

## Fields and content
- **Filters:** Date range (default today), **Series** (receiving account prefix), **Mode**, **Status** (Valid, Cancel requested, Cancelled, Cheque pending, Cheque bounced), **Class**, **Collected by** (Accountant only), **Search** (receipt number, student name, admission number, reference).
- Table: **Receipt no.**, **Date**, **Student** (with class), **Series**, **Mode**, **Amount**, **Collected by**, **Status** badge. Row click opens 3. Row menu: Open, Print, Request cancel (as in 3).
- Footer line: count and **Total** of the rows shown (valid only; cancelled shown struck and not summed).
- Buttons: **Collect fees**, **Export** (CSV of the filtered rows: the file is generated in the browser; columns as the table plus reference and remark).
- Phone: each receipt is a card with number, student, amount, badge.

## Rules and validation
- Date range at most 366 days ("Choose a range of up to one year."), "To" not before "From".
- The Cashier without the Whole counter switch sees only receipts they collected; the switch is remembered for the session only.
- Totals ignore Cancelled and Cheque bounced receipts. A Cancel requested receipt still counts and shows its badge.
- Closed year: list works, Collect and Request cancel are disabled with the reason.
- Export logs an event with the filter used.

## States to build
Default, Loading, Empty ("No receipts for these filters."), Filter error, Error with retry, Cashier own-only note ("Showing your receipts. Turn on Whole counter to see everyone's."), Export done toast, Phone cards.

## Locked fields
None.

## Exact copy
- Receipts
- Receipt no.
- Whole counter
- Export
- Choose a range of up to one year.
- No receipts for these filters.
- Showing your receipts. Turn on Whole counter to see everyone's.
- Cancel requested
- Cancelled
- Cheque pending
- Cheque bounced

## Components
Filter row (date range, selects, search), DataTable with cards under 640, Badge, Switch, Button, EmptyState, Skeleton, `useToast`.

## Research notes
`release8-feature-map.md` section 7 (Receipts); brief section 3 (Receipt statuses).
