# B10. Approve or reject a marks change (Approvals inbox)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 4 M25 to M27, 21 "15b-2 contract", ML6, ML7, MK4, MK5) | Part: **15b-2** | Surface: responsive web. No page of its own: the **Approvals** inbox of Flow 11 shows the request.

| Surface | Route | Entry |
|---|---|---|
| **B10 Marks change request** | `/school/approvals?type=marks&request=<requestId>` (Trustee: `/trust/approvals`) | Home card "Marks changes waiting", the link on b4, the Approvals menu |

Code: `src/features/approvals/` (`ApprovalsPage` type filter **Marks changes**, `parts/RequestPanel.tsx`, `parts/DecisionModals.tsx`, `parts/helpers.ts`); engine action `marks_change` in `src/mock/marksChange.ts`. Calls: `GET /approvals?type=marks`, `POST /approvals/:rid/approve`, `/reject`, `/withdraw`.

Who sees it: the approver the engine picks (the Principal, or a Trustee when the Principal asked) and the maker.

## Purpose
Let someone other than the maker approve a change to a locked mark with every fact in front of them.

## Content
1. Title "Marks change, Aarav Patel, Mathematics, Periodic Test 1: 18 to 19" with status chip and number (REQ-0245).
2. The record: student, class and division, subject, part, exam, old mark, new mark, reason, who asked and when, and a link to the sheet.
3. Buttons **Approve** and **Reject**; the maker sees **Withdraw**. **Ask for information is not offered** (the panel says so).
4. **Approve** confirms with "Approve REQ-0245" and "{title}. The mark changes at once and both values are logged."; **Reject** is titled "Reject REQ-0245", asks "Reason (sent to {maker})" and needs 3 to 200 characters.
5. After approval: toast "Approved. The mark is changed and both values are logged." and the maker is told; the sheet shows "Corrected, was 18".

## Rules and validation
- The maker never approves (`MAKER_CHECKER`: "You raised this request. Someone else must approve it."); a Principal's request goes to a Trustee of level Owner or Approver.
- Approve fails with `STALE_MARK` when the mark changed since the request, and with "The class was unlocked. Reject this request and edit the mark directly." when the class was unlocked; the panel shows the sentence and Reject stays available.
- A grace on the paper is cancelled when the new total falls below the total it was given on.
- A waiting request blocks publishing the result of that class (15c) and shows on the grace panel (b11).

## States to build
Waiting, Approved, Rejected, Withdrawn, apply problem (stale, unlocked), no right to decide (buttons off with the reason), empty list text "No marks changes."; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Every field of the record is read only. **Approve** is off with the reason when the caller is the maker or the apply check fails.

## Responsive
As the Approvals inbox: list and panel side by side from 1024, one at a time below.

## Accessibility
As the inbox: the panel is a labelled region, the decision dialogs trap focus and Escape closes them.

## Downstream
Writes the cell (new revision and version), the sheet history (`change_approved` with both values), the audit log, totals and grades, the staff message to the maker, and in 15c the reissue message for a published report card.

## Role differences
Principal approves a teacher's or exam cell's request; a Trustee approves the Principal's request; nobody else.

## Exact copy
- Marks changes · Marks change, {student}, {subject}, {exam}: {old} to {new} · The mark changed since this request was made. Reject it and ask again.
- Ask for information is not offered for marks changes.

## Built (2026-10-24)
Built with the 15b-2 UI (type filter, panel, decision copy). Backend tests in `src/mock/marksLock.test.ts`.
