# 3. Decision boxes: Approve with OTP, Reject, Ask info, Reply, Withdraw

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 21 (US-21-08 to 11, US-21-15, FL-21-03 to 05) | Surface: client web staff app; dialogs on screen 2 and on the rows of screen 1.

Role: approver (Approve, Reject, Ask info), maker (Reply, Withdraw)

## Purpose
Make the decision, with the note or the OTP it needs, and apply the change in the same step.

## Entry and exit
- Comes from: 1 Approvals inbox rows, 2 Request detail
- Goes to: back to the inbox or the detail with a toast; the changed record

## Fields and content
- **Approve** (no OTP): confirm button only. For the first step of a fee structure the button reads "Send to Trustee" and the dialog title "Review fee structure".
- **Approve with OTP** (amount above the OTP limit of the action): title "Approve REQ-1047 · Rs 6,000"; 6-digit code sent to the approver's own registered mobile (same code card as sign-in); Resend after 30 seconds; Confirm.
- **Reject:** "Reason (sent to <maker>)", required.
- **Ask info:** "What do you need from <maker>?", required.
- **Reply** (maker only): reply text, optional attachments (PDF, JPG, PNG, up to 5 files of 5 MB), required text.
- **Withdraw** (maker only): reason, required.

## Rules and validation
- Notes need at least 10 characters. Empty shows "Please write a note"; short shows "Write at least 10 characters."
- OTP: valid 5 minutes; a wrong code shows "Incorrect OTP" and the request stays Pending; 5 wrong tries lock approval of that request for that person for 15 minutes ("Too many tries. Try again in 15 minutes."); an old code shows "This code has expired. Send a new one."; a new code makes the old one stop working. The code is written to the dev panel inbox.
- On Approve the server applies the change in the same step (structure moves on or locks, concession applies, concession ends) and stores the request number on the changed record. If the change cannot be applied nothing is approved and the reason is shown.
- A fee structure Approve by the Principal creates the second request "Approve fee structure: <name> · <year>" for the Trustees; the maker stays the Accountant. Reject on either step returns the structure with the reason in its history.
- Ask info sets Info requested and notifies the maker; Reply returns it to Pending and notifies the approver.
- Every action writes the history and `logEvent`.

## States to build
Each dialog: default, empty note error, short note error, submitting, success, already decided, cannot be applied. OTP: default, wrong code, locked, expired, resend wait.

## Locked fields
- Reply and Withdraw: shown only to the maker. Approve: never shown to the maker.

## Exact copy
- Approved. Concession applied to the student's dues.
- Reviewed. Sent to the Trustee for approval.
- Approved. Structure approved and locked.
- Approved. Concession ended from the chosen instalment.
- Rejected
- Sent to <maker>
- Sent back for decision
- Withdrawn
- Please write a note
- Incorrect OTP

## Components
Modal (default and OTP), textarea (`TextArea`), file field, OTP entry card, toast, alert, button.

## Research notes
Brief sections 3, 4 and 13 (Q3, Q8); SRS US-21-08 to US-21-11, FL-21-03 to FL-21-05, BR-21-04, BR-21-05.
