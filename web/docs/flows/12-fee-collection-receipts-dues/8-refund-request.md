# 8. Refund request

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4 R8, Q7) | SRS: Phase 19 and 21 | Surface: client web staff app, **drawer** opened from a receipt line, the Ledger tab and the student's credit. Part of **Flow 12a**.

Role: Accountant raises it (the maker). A Trustee (Owner or Approver level) approves, always, with a code every time (matrix `refund`: one band Trustee, code above Rs 0). The Cashier cannot raise it. The payment out is recorded by the Accountant after approval.

## Purpose
Give money back to a parent: from a refundable fee already paid, or from credit the student holds.

## Entry and exit
- Comes from: 3 Receipt view (Refund on a line), 10 Student ledger (Refund credit), the Approvals inbox (after approval: "Record payment")
- Goes to: back to the ledger with "Refund requested"; after approval a **Record payment** step in the same drawer

## Fields and content
**Step 1: Request**
- **Refund from** (select: a paid line "Caution deposit, Rs 5,000 paid on 12 Jun" for refundable heads, or **Credit** "Rs 1,200 credit"). Only lines with refundable heads and paid money appear.
- **Amount** (rupees; default the whole paid amount or credit; not above it, not above what is already refunded).
- **Reason** (required, 10 to 200 characters).
- **Pay by** (Cash, Bank transfer, Cheque). For Bank transfer: **Account holder**, **Account number** (9 to 18 digits, shown masked afterwards), **IFSC** (11 characters). For Cheque: payee name.
- Approver note: "A Trustee must approve every refund. You cannot approve it yourself."
- Buttons **Cancel**, **Send request**.

**Step 2: Record payment** (after approval, Accountant)
- Banner "Approved by <name> on <date>."
- **Paid on** (today or earlier, not before approval), **Reference** (transfer reference or cheque number, required except Cash), Button **Record payment**. Result: status Paid, ledger entry, receipt line shows "Refunded Rs X".

## Rules and validation
- Amount: "Enter an amount." ; "Refund no more than Rs <max>." (max = paid minus already refunded for a line, or the credit held).
- A head that is not refundable cannot be chosen; an empty select shows "Nothing can be refunded for this student."
- IFSC and account number use the same checks and messages as the receiving account form (Flow 11): "IFSC is 11 characters: 4 letters, 0, then 6 letters or digits", "Account number is 9 to 18 digits".
- One open refund per line or credit; a refund cannot be raised while a cancel request is open on that receipt, and the other way round.
- Effect on approval and payment: item `paid` is lowered by the refund (so a refunded caution deposit shows balance 0 and "Refunded"), credit is reduced for a credit refund, ledger entries "Refund" are added; receipts are never edited. A refund does not change concessions.
- Approval needs a Trustee code every time; wrong code rules are Flow 11's (6 digits, 5 minutes, 5 tries then 15 minutes).
- Bank details are stored masked for display (last 4); full number only for the Accountant who typed it and the Owner (same masking rule as accounts).
- Rejection ends it; the money stays. Withdraw by the maker is allowed before a decision.
- Closed year: refunds of the closed year are allowed only for caution deposits (leaving students), with the same approval; otherwise "This academic year is closed."
- Every step writes a log event.

## States to build
Request default, From select empty, Over amount, Bank fields shown or hidden by mode, Field errors, Sending, Sent toast "Refund request <REQ-nnnn> sent.", Approved waiting to pay, Record payment, Paid toast "Refund recorded.", Rejected note, Withdrawn, Error.

## Locked fields
The source line or credit once chosen when opened from a line; amount maximum.

## Exact copy
- Refund request
- Refund from
- Pay by
- Account holder
- A Trustee must approve every refund. You cannot approve it yourself.
- Send request
- Record payment
- Refund no more than Rs <max>.
- Nothing can be refunded for this student.
- Refund request <REQ-nnnn> sent.
- Refund recorded.

## Components
Drawer, Select, TextField (rupees, IFSC, account number), TextArea, Alert, Button, `useToast`, shared attachment control not used.

## Research notes
Brief section 3 (Refund), 4 R8, Q7; Flow 11 matrix defaults; receiving account form validation (Flow 11 doc 9).
