# 9. Ad-hoc charge

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4) | SRS: Phase 19 and 21 | Surface: client web staff app, **drawer** opened from the child's Fees tab and from 10 Student ledger. Part of **Flow 12a**.

Role: Accountant raises it (the maker). The Principal approves (matrix `adhoc_charge`, one band Principal, code above Rs 10,000); a Principal who is the maker goes to a Trustee. Cashier, Administrative Officer and others do not see the button.

## Purpose
Add a charge that is not in the fee structure (a duplicate ID card, a damaged book, a trip) as a due that can be collected at the counter.

## Entry and exit
- Comes from: the child's Fees tab (Add a charge), 10 Student ledger
- Goes to: back to the Fees tab with a "Charge requested" line; after approval the item is a normal due

## Fields and content
- **Student** (fixed when opened from a child).
- **Fee head** (select of active heads of type Ad-hoc; shows the receiving account name under it; "Add heads in Fee heads" link for the Accountant when the list is empty).
- **Amount** (rupees, whole, 1 to 99,99,999).
- **Reason** (required, 10 to 200 characters, example "Duplicate ID card").
- **Due date** (today or later, within the academic year; default today plus 7 days).
- **Attachment** (optional, up to 5 files, PDF, JPG, PNG, 5 MB).
- Approver note: "The Principal approves every charge. You cannot approve it yourself."
- Buttons **Cancel**, **Send request**.

## Rules and validation
- Required: head, amount, reason, due date. "Pick a fee head", "Enter an amount.", "Write at least 10 characters.", "Choose a date from today to the end of the year."
- The head's type must be Ad-hoc and active; a head of another type is refused by the server (`VALIDATION_ERROR`).
- One open charge request per student and head at a time ("A request for this charge is already waiting.").
- Until approved nothing is billed (BR-21-02 on every path including the API). On approval the engine creates a fee item with source `adhoc`, instalment 0 and `label` set to the head name (so the item is told apart from an opening balance by its source, never by the instalment number; build note: `instalmentLabel` must read `label` first) and the chosen due date, the request number set, a ledger entry "Charge" and a message to the parent (outbox).
- A charge is a normal item afterwards: concessions do not apply to Ad-hoc heads unless a rule names the head (none do); it can be collected on screen 2, and a late fine can follow in 12b.
- A charge never lowers or changes receipts. To undo an approved unpaid charge the Accountant raises a **waiver** request in 12b (not in 12a: shown as "Waive" disabled with "Coming with Dues").
- Closed year: "This academic year is closed."
- Every step writes a log event.

## States to build
Default, Student fixed, No ad-hoc heads, Field errors, Duplicate open request, Sending, Sent toast "Charge request <REQ-nnnn> sent.", Pending line on the Fees tab, Approved, Rejected note, Error.

## Locked fields
Student when opened from a child.

## Exact copy
- Add a charge
- Fee head
- Amount
- Reason
- Due date
- The Principal approves every charge. You cannot approve it yourself.
- Send request
- Pick a fee head
- Enter an amount.
- Write at least 10 characters.
- Choose a date from today to the end of the year.
- A request for this charge is already waiting.
- Charge request <REQ-nnnn> sent.

## Components
Drawer, Select, TextField (rupees), date field, TextArea, attachment control, Alert, Button, `useToast`.

## Research notes
Brief section 3 (Ad-hoc charge); Flow 11 brief C7 (the action type is registered, no screen raised it); matrix `adhoc_charge`.
