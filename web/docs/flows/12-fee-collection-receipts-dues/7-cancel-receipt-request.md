# 7. Cancel receipt request

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4 R7, R13) | SRS: Phase 19 and 21 (BR-21-01) | Surface: client web staff app, **modal** over screens 3 and 4. Part of **Flow 12a**.

Role: Cashier and Accountant raise it (the maker). The Principal approves (matrix `receipt_cancel`, one band Principal; a code above Rs 10,000); a Principal who is also the maker goes to a Trustee. The decision is made in the shared Approvals inbox (Flow 11), not here.

## Purpose
Ask for a wrong receipt to be cancelled, with a reason, without anyone being able to cancel their own mistake alone.

## Entry and exit
- Comes from: 3 Receipt view (Request cancel), 4 Receipts (row menu)
- Goes to: back to the receipt, now "Cancel requested"; the request appears in My requests (Flow 11) and the approver's inbox

## Fields and content
- Title **Request cancel**, description "<Receipt no.> · <Student> · Rs <total> · <date>".
- Summary lines: what will happen on approval: "The receipt is marked Cancelled. Rs <total> becomes due again on the lines below. Rs <credit> credit used returns to the student." and a small list of the lines.
- **Reason** (text area, required, 10 to 200 characters, example "Wrong student chosen at the counter").
- **Attachment** (optional, up to 5 files, PDF, JPG, PNG, 5 MB each; for example a parent's letter).
- Approver note: "This goes to the <Principal> for a decision. You cannot approve it yourself."
- Buttons **Cancel** (closes), **Send request** (primary).

## Rules and validation
- Reason: "Write at least 10 characters." under 10; "Use 200 characters or fewer." over 200 (counter shown).
- One open request per receipt ("A cancel request is already waiting for this receipt.").
- Not available for Cheque or online receipts (use bounce or refund), for a Cancelled receipt, or when a refund is open on it; the button in 3 and 4 is disabled with the reason.
- Approval effect (done by the engine, tested on the server): receipt status Cancelled with decision data; lines reopen (item `paid` lowered, ledger entries "Cancelled"), credit used returns, number kept; a log event; message to the maker and, if the payment was sent to a parent, to the parent (outbox). Rejection keeps the receipt Valid and notifies the maker with the note.
- The effect is applied once even if two approvers act together (Flow 11 rule).
- If the item's balance changed since (for example a later Flow 11 revision lowered it), approval applies only what can be reopened and records the rest as credit; the approver sees this in the request detail.
- A receipt of a **closed day** can be cancelled; the effect is dated the next open day with a note.
- OTP: when the amount is above the limit the approver enters a code (Flow 11 behaviour).
- Closed year: "This academic year is closed."

## States to build
Default, Reason too short, Attachment errors, Already requested, Not allowed (cheque or online), Sending, Sent toast "Cancel request <REQ-nnnn> sent.", Error.

## Locked fields
Receipt summary (read only).

## Exact copy
- Request cancel
- Reason
- Attachment
- This goes to the Principal for a decision. You cannot approve it yourself.
- Send request
- Write at least 10 characters.
- A cancel request is already waiting for this receipt.
- Cancel request <REQ-nnnn> sent.

## Components
Modal, TextArea, file input (shared attachment control from Flow 11), Alert, list, Button, `useToast`.

## Research notes
`roles-and-approvals.md` (A6 pattern, maker and checker); Flow 11 brief section 3 (Approval request) and action type registry (`receipt_cancel`).
