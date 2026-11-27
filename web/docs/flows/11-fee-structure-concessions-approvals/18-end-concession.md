# 18. End a concession

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 18 (US-18-15, FL-18-07) | Surface: client web staff app; dialog on screens 16 and 19.

Role: Accountant (maker). Approved by the Principal or a Trustee by the matrix.

## Purpose
Stop a discount when the reason no longer holds (staff member left, wrong document).

## Entry and exit
- Comes from: 16 Concessions (Granted by hand, End concession), the staff-left banner, 19 Student fee plan
- Goes to: 2 Request detail

## Fields and content
- Shows the student, the concession and its remaining value.
- **Ends from instalment** (select of instalments not yet paid), **Reason** (required, at least 10 characters).
- Note: "The concession stays in force until this is approved."
- Buttons **Send for approval**, **Cancel**.

## Rules and validation
- Only for an Approved concession. The request type is "concession end"; the amount is the value removed (matrix: concession bands).
- On approval the concession is removed from unpaid instalments from the chosen one; paid instalments and receipts stay; the status becomes Ended; parents are notified (outbox).
- Rejection leaves the concession unchanged.
- One open request per concession.

## States to build
Default, Reason missing, Submitting, Sent, Already has an open request.

## Locked fields
- End concession: Accountant only; hidden for Ended or Rejected rows.

## Exact copy
- End concession
- Ends from instalment
- The concession stays in force until this is approved.

## Components
Modal, select, `TextArea`, button.

## Research notes
Brief sections 3, 4; SRS US-18-15, FL-18-07, BR-18-09.
