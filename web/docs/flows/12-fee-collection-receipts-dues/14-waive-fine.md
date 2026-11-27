# 14. Waive a late fine

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3 "Late fine rule", 4 R9, 12) | SRS: Phase 20 | Surface: client web staff app, modal. Part of **Flow 12b**.

Role: Accountant raises the request; the Principal approves up to Rs 2,000, a Trustee above that (matrix row `fine_waiver`, code (OTP) above Rs 5,000). The maker never approves. Opens from the **Late fines** card of the student's Fees tab (and from the fine line in the Ledger).

## Purpose
Ask for a late fine to be reduced or removed, with a reason, through the approvals engine.

## Entry and exit
- Comes from: the student's Fees tab, **Late fines** card, button **Waive** on a fine row.
- Goes to: the request in Approvals (link in the toast), back to the Fees tab.

## Fields and content
- Title "Waive late fine". Read-only summary: child, class, the fine's period ("Instalment 2"), **Fine charged**, **Paid**, **Waived already**, **Still due**.
- **Amount to waive** (rupees; default the full "Still due"; whole rupees; 1 up to Still due).
- **Reason** (required, 10 to 200 characters) with a counter.
- Info line: "Up to Rs 2,000 the Principal decides. Above that a Trustee decides. A code is needed above Rs 5,000." (taken from the approval rules of the Trust, so it follows the matrix).
- Buttons **Send for approval** (primary), **Cancel**.

## Rules and validation
- Only a fine with a balance above zero can be waived; a fine already paid cannot ("This fine is paid. Use a refund if money must go back.").
- One open waiver request per fine: "A waiver request for this fine is already waiting." The Fees tab shows the chip "Waiver requested REQ-0007" on that row.
- Amount: "Enter an amount from 1 to <still due>." Reason: "Write at least 10 characters."
- On approval the fine's concession rises by the amount (never above what is still due then), a Waiver entry is written in the ledger, the parent gets a message "A late fine of Rs <x> was waived for <child>." (outbox) and the maker is told. If the fine was paid meanwhile the request cannot be applied ("This fine is paid now. Reject the request.").
- A waived fine keeps growing only on the part not waived: the calculation never lowers the concession and never makes the fine smaller than what was waived plus paid.
- Reject or withdraw: nothing changes.
- Closed year: read only.

## States to build
Open, Field errors, Saving, Sent (toast "Waiver request <REQ-no> sent for approval." with link), Open request chip, Paid fine (button disabled with reason), Read only for non-Accountants (button hidden; the Principal sees fines without Waive).

## Locked fields
Summary figures.

## Exact copy
- Waive late fine
- Fine charged
- Waived already
- Still due
- Amount to waive
- Reason
- Send for approval
- A waiver request for this fine is already waiting.
- This fine is paid. Use a refund if money must go back.
- Waiver request <REQ-no> sent for approval.

## Components
Modal, TextField (rupees), TextArea, Alert, Button, Badge, `useToast`, shared approval request toast helper as in screens 7 to 9.

## Research notes
Same approach as screens 7 (cancel), 8 (refund) and 9 (ad-hoc charge) of Flow 12a.
