# 3. Receipt view and print

Flow folder: `12-fee-collection-receipts-dues` | Brief: `0-requirements.md` (sections 3, 4 R1, R7, 6, 8) | SRS: Phase 19 | Surface: client web staff app, one page that is also the print page (A5). Part of **Flow 12a**.

Role: Cashier and Accountant (any receipt of the school; the Cashier's own first), Principal, Trustees and Administrative Officer (read, no print of other people's if the school limits it: not in this release, all may print), Parent (own child's receipts in 12c, same layout). Route proposal `/schools/:schoolId/fees/receipts/:receiptId`.

## Purpose
Show one receipt exactly as the parent gets it, print it, and start a cancel request when it was wrong.

## Entry and exit
- Comes from: 2 (after Collect), 4 Receipts, the child's Ledger (10), the Approvals inbox (request detail link)
- Goes to: back to where it came from; 7 Cancel receipt request (modal); 2 Collect fees (Collect again)

## Fields and content
**Receipt (printed part)**
- School name and logo, address, phone; title **Fee receipt**; the receiving account holder name below ("Received for: Demo Education Trust").
- **Receipt no.**, **Date and time**, **Mode** and **Reference** (card shows last 4 only; cheque shows number, bank, date).
- **Student** (name, class and division, admission number, parent name), **Academic year**.
- Lines table: **Fee head**, **Period** (instalment label, or "Opening balance"), **Amount** (rupees). Tuition is always its own line (80C).
- **Total**, **Total in words** ("Rupees seventeen thousand five hundred only"), **Credit used** (if any), **Balance after this receipt**.
- **Collected by** (cashier name), a QR that opens a public check page (valid or cancelled, number, amount, date; no personal data), and the line "Computer generated receipt. No signature required."
- Status marks: **Valid** (no mark), **Cancelled** (diagonal "CANCELLED" over the receipt, with date and who), **Cheque pending** badge (cheque not cleared yet), **Cheque bounced** mark.

**Screen controls (not printed)**
- Buttons **Print**, **Send to parent** (writes an SMS and app message to the outbox; shows "Sent to <masked mobile>"), **Collect again**, **Request cancel** (see Rules).
- A side card **History**: Issued (who, when), Printed count, Sent, Cancel requested, Cancelled, Cheque events.
- If the payment made several receipts: a strip "Part of payment <id>: 2 receipts" with links, and **Print all**.

## Rules and validation
- A receipt is never edited or deleted (R1). Cancelled receipts stay visible, struck, with their number.
- **Request cancel** needs `canCollect`; hidden for the Principal and Trustees; disabled with a reason when: status is not Valid ("Already cancelled." / "A cancel request is waiting."), the mode is Cheque or the payment was online ("Use the cheque or refund steps for this receipt."), a refund is open on this receipt ("A refund is open on this receipt."), the year is closed.
- A cancelled receipt shows: "Cancelled on <date>. Request <REQ-nnnn>. Reason: <reason>."
- Printing: A5 portrait, no side menu, header repeats the school block, tokens only (greys, no colour needed for print); `@media print` hides buttons and History.
- The receipt view of a **registration** receipt (REG/YY/NNNN, Flow 10) keeps its own screen; this screen only shows Flow 12 receipts.
- The public check page shows no student name, only "Valid receipt <no> of Rs <amount> issued on <date> by <school>."
- Every view by someone other than the collector is not logged (it is not sensitive); print and send are logged.

## States to build
Valid, Cancel requested, Cancelled, Cheque pending, Cheque bounced, Paid from credit (total Rs 0), Several receipts in one payment, Print layout, Sent toast, Loading, Not found ("This receipt was not found."), Error with retry, Phone layout (lines stack).

## Locked fields
All fields (read only).

## Exact copy
- Fee receipt
- Receipt no.
- Collected by
- Total in words
- Balance after this receipt
- Computer generated receipt. No signature required.
- Print
- Send to parent
- Print all
- Request cancel
- CANCELLED
- Cheque pending
- Cheque bounced
- Paid from credit
- Already cancelled.
- A cancel request is waiting.
- Use the cheque or refund steps for this receipt.
- This receipt was not found.

## Components
Card, DataTable (print safe), Badge, Button, QR (`src/lib/qr.ts` from Flow 10), Alert, history list, `@media print` rules.

## Research notes
Brief sections 6 (documents), 8 (80C, retention); `src/lib/qr.ts`; Flow 10 registration receipt for tone.
