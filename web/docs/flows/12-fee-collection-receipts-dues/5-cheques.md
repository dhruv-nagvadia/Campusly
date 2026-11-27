# 5. Cheques

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4, 9, Q5) | SRS: Phase 19 | Surface: client web staff app, list with row actions and two small modals. Part of **Flow 12a**.

Role: Accountant (deposit, clear, bounce), Cashier (read own cheques). Route proposal `/schools/:schoolId/fees/cheques`.

## Purpose
Track every cheque taken at the counter from received to cleared, and reverse the receipt when a cheque bounces.

## Entry and exit
- Comes from: the menu, 1 Fee dashboard (Needs attention), 3 Receipt view (cheque details link)
- Goes to: 3 Receipt view; back to the list

## Fields and content
- **Tabs / filter chips:** All, **To deposit** (Received), **At bank** (Deposited), **Cleared**, **Bounced**.
- Table: **Received on**, **Student**, **Receipt no.**, **Cheque no.**, **Bank**, **Cheque date**, **Amount**, **Status** badge, row actions.
- Row actions by status: Received → **Mark deposited**, Deposited → **Mark cleared**, **Mark bounced**. Cleared and Bounced have none.
- Bulk: select rows then **Deposit selected** (only Received rows) with one deposit date.
- **Mark deposited** modal: **Deposit date** (today or earlier, not before received), Button **Mark deposited**.
- **Mark cleared** modal: **Cleared on** (not before deposit date, not in the future), Button **Mark cleared**.
- **Mark bounced** modal: **Bounce date**, **Reason** (select: Insufficient funds, Signature mismatch, Account closed, Stale cheque, Other) and **Note** (required for Other, up to 200), text "The receipt will show Cheque bounced and the fees will become due again. A bounce charge of Rs <amount> will be added." with a switch **Add bounce charge** (on), Button **Mark bounced** (danger).

## Rules and validation
- Only the Accountant changes a cheque; the Cashier sees buttons disabled with "Only the Accountant can do this."
- Order is fixed: Received → Deposited → Cleared or Bounced. Cleared and Bounced are only possible after Deposited ("Mark deposited first.").
- **Bounce effect (one action, one log event):** receipt status becomes Cheque bounced; its lines reduce `paid` by the line amounts (the items are due again, a fine may follow in 12b); credit used by that receipt returns; a ledger entry "Cheque bounced" is added; the **Cheque bounce charge** head item (amount from settings, default Rs 500, due today, source adhoc under the system head) is created when the switch is on and the charge amount is above 0; a message goes to the parent (outbox). The bounce is recorded on the **open** day even if the receipt's day is closed.
- A cleared cheque removes the "Cheque pending" badge from the receipt.
- Cheque rules from screen 2 still hold (6 digits, not post-dated, not older than 3 months).
- A bounce charge item waived later needs the waiver request (12b).
- Closed year: no changes ("This academic year is closed.").

## States to build
Default, Loading, Empty ("No cheques yet."), Each status, Bulk select, Three modals with field errors, Saving, Done toasts ("Cheque marked deposited.", "Cheque cleared.", "Cheque marked bounced. Fees are due again."), Cashier read only, Error.

## Locked fields
Student, receipt, amount, cheque number, bank and cheque date (read only here).

## Exact copy
- Cheques
- To deposit
- At bank
- Mark deposited
- Mark cleared
- Mark bounced
- Deposit selected
- Add bounce charge
- Only the Accountant can do this.
- Mark deposited first.
- Cheque marked deposited.
- Cheque cleared.
- Cheque marked bounced. Fees are due again.
- No cheques yet.

## Components
Tabs or chips, DataTable with tick boxes, Modal, Select, date field, TextArea, Switch, Badge, Button, Alert, `useToast`.

## Research notes
`release8-feature-map.md` section 7 (Cheques); brief sections 3 (Cheque), 4, 8 (Section 138).
