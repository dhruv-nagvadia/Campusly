# 10. Student ledger

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4 R6, 5) | SRS: Phase 19 | Surface: client web staff app, a **section of the student's Fees tab** (Flow 9 student profile, extended in Flow 11 doc 19). Part of **Flow 12a**.

Role: Accountant and Cashier (read, Collect button), Administrative Officer and Principal and Trustees (read). Parents get a similar list in 12c.

## Purpose
Show every money event of one child for the year in one list, so a parent's question can be answered without opening five screens.

## Entry and exit
- Comes from: a child's profile, Fees tab (below the fee plan), 3 Receipt view (Ledger link), 2 Collect fees (View ledger)
- Goes to: 3 Receipt view; 2 Collect fees; 8 Refund request; 9 Ad-hoc charge; the request detail of an approval

## Fields and content
- **Year** select (current year by default; earlier years read only).
- Summary strip: **Billed**, **Concessions**, **Paid**, **Refunded**, **Balance**, **Credit**.
- Ledger table, newest first: **Date**, **Entry** (Billed, Concession, Receipt, Cancelled receipt, Refund, Credit added, Credit used, Charge, Fine, Waiver, Cheque bounced), **Detail** (for example "Term 1 tuition", "Receipt BOP/26/000124 · UPI", "Request REQ-0042"), **Amount** (plus or minus), **Balance after**, **By**. A receipt entry links to 3; a request entry links to its detail.
- Filters: **Entry type** chips (All, Billed, Paid, Adjustments).
- Buttons by role: **Collect fees** (Cashier, Accountant; opens 2 with the student fixed), **Add a charge** (Accountant, 9), **Refund credit** (Accountant, only when credit exists, 8).
- Credit note line: "Credit Rs 1,200 will be used on the next due." with the reason (from Flow 11).

## Rules and validation
- Ledger entries are append only; a correction is a new entry. The list is built from the stored entries; the balance after is the running balance of the item totals, so the last row equals the Balance in the strip.
- Entries before Flow 12 exist only for billing events: Billed and Concession entries are created at read time from fee items so older demo data shows a ledger too; Paid entries start at the first Flow 12 receipt. The Flow 10 admission advance shows as "Advance paid at admission" in the opening part.
- Refund and Add a charge buttons are hidden for other roles; Collect is disabled with a reason on a closed year ("This academic year is closed.") and for "No approved structure" when there is nothing to collect.
- A student who left shows "Left school" and the balance; collecting stays possible.
- Phone: entries stack (date and entry on top, amounts below).

## States to build
Default, Loading, Empty ("No entries yet."), Year changed, Closed year (read only), Credit present, Left school, Error with retry.

## Locked fields
All entries (read only).

## Exact copy
- Ledger
- Billed
- Concessions
- Paid
- Refunded
- Balance
- Credit
- Advance paid at admission
- Credit Rs <amount> will be used on the next due.
- No entries yet.

## Components
Card, summary tiles, DataTable with cards under 640, Badge, Select, chips, Button, EmptyState, Skeleton.

## Research notes
Brief section 3 (Ledger entry in data dictionary), 4 R6; Flow 11 doc 19 (Fees tab); `release8-feature-map.md` section 7 (Student fee ledger).
