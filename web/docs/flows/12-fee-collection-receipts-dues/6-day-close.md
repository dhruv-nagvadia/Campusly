# 6. Day close

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4 R11, Q5) | SRS: Phase 19 | Surface: client web staff app, one page. Part of **Flow 12a**.

Role: Cashier (close the day for the counter), Accountant (close, reopen, see every day). Principal and Trustees read. Route proposal `/schools/:schoolId/fees/day-close`.

## Purpose
Match the cash in the drawer with what the system recorded, then lock the day so receipts cannot change after the money is counted.

## Entry and exit
- Comes from: the menu, 1 Fee dashboard (Close day, Needs attention "days not closed")
- Goes to: 4 Receipts for the day; back to the dashboard

## Fields and content
- **Date** (default today; the Accountant can pick an earlier open day, the Cashier only today).
- **System totals** table: rows Cash, UPI, Card, Cheque, Bank transfer: **Receipts** (count), **Amount**. A **Total** row. Cancelled receipts of the day are listed under "Cancelled today" with their amount (not in the totals); bounced cheques under "Bounced today".
- **Cash count:** **Cash counted** (rupees), **Difference** (counted minus system cash, shown with sign: "Short Rs 200" or "Over Rs 100" or "Matches"), **Remark** (up to 200; required when there is a difference).
- Status banner: **Open** or **Closed by <name> on <date and time>** with the counted cash and difference.
- Buttons: **Close and lock day** (primary), **Reopen day** (Accountant only, on a closed day; asks for a **Reason**, 10 or more characters), **Print day sheet** (print page with the table, counted cash, names).
- **Recent days** list: date, status, cash system, cash counted, difference, closed by.

## Rules and validation
- Cash counted is required, whole rupees, 0 or more, up to 99,99,999. "Enter the cash counted."
- A difference needs a remark: "Write why the cash does not match."
- Closing is allowed with a difference; it logs the event and sends a message to the Accountant and Principal (outbox).
- A closed day refuses new receipts (screen 2 `DAY_CLOSED`) and receipt cancellations dated that day (the cancel is applied on the next open day with a note). Cheque events (deposit, clear, bounce) do not need an open day except a bounce charge, which is dated the open day.
- A day cannot be closed twice; there is no future closing; a day before the first receipt of the school cannot be closed ("There is nothing to close for this date.").
- Reopen: only the Accountant, reason required, logged; reopening a day that has a later closed day is allowed and does not reopen the later one.
- The Cashier closes the whole counter's day (not per cashier) in this release.
- Closed year: read only.

## States to build
Open with no receipts, Open with receipts, Difference (short, over), Matches, Closed, Reopen modal, Recent days, Field errors, Saving, Done toasts ("Day closed.", "Day reopened."), Loading, Error, Read only for Principal and Trustees.

## Locked fields
System totals, difference, closed by and on (calculated).

## Exact copy
- Day close
- System totals
- Cash counted
- Difference
- Matches
- Short Rs <amount>
- Over Rs <amount>
- Remark
- Close and lock day
- Reopen day
- Print day sheet
- Enter the cash counted.
- Write why the cash does not match.
- There is nothing to close for this date.
- Day closed.
- Day reopened.

## Components
Card, DataTable, TextField (rupees), TextArea, Alert, Modal (reopen), Button, Badge, print styles, `useToast`.

## Research notes
`release8-feature-map.md` section 7 (Day close); brief sections 3 (Day close), 4.
