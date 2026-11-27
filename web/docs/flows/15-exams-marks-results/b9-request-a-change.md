# B9. Request a change to a locked mark (dialog on b4)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 4 M24 to M27, 21 "15b-2 contract", ML6, ML7, MK4, MK5) | Part: **15b-2** | Surface: responsive web.

| Dialog | Route | Entry |
|---|---|---|
| **B9 Request a change** | `/schools/:schoolId/exams/marks/sheets/:sheetId?panel=change` (optional `&student=<studentId>`) | Header button **Request a change** on b4 for a locked sheet |

Code: `src/features/exams/marks/parts/MarksChange.tsx` (`MarksChangeDialog`, `MarksChangesList`), wired in `parts/MarkSheetView.tsx`; the corrected marker is in `parts/MarkGrid.tsx`. Call: `POST /marks/sheets/:sid/change-request`.

Who sees it: the **owner teacher**, the **exam cell in scope** and the **Principal**. Never a Trustee, the office or another teacher.

## Purpose
Correct a locked mark without opening the whole class: the change is asked, approved by someone else and logged with the old and the new mark.

## Content
1. Heading "Request a change to a locked mark" and the line "A change goes to the Principal and is logged with the old and new marks."
2. **Student** (select of the students on the sheet who have not left; label "7. Aarav Patel"), **Part** (only when the sheet has more than one part: "Theory (out of 60)").
3. **Current mark**: a disabled field with the stored value ("18" or "Empty") and the reason "Locked. A locked mark changes only through a request the Principal approves."
4. **New mark** (0 to the part maximum, or AB, ML, EX; half marks when the school allows them): wrong value shows the usual sentence; the same value shows "The new mark is the same as the old mark."
5. **Why is the mark changing?** (required, 10 to 300 characters, counter).
6. Buttons **Send request** (disabled until valid) and **Cancel**.
7. Result: toast "Sent to the Principal (REQ-0245)" (or "Sent to a Trustee (REQ-0245)" when the Principal asks) and the sheet lists the request.

Under the grid, **Changes after the lock** lists the requests of the sheet, waiting ones first: student, part, old to new, status chip (Pending, Approved, Rejected, Withdrawn), who asked and when, who decided and the note, and a link **Open REQ-0245 in Approvals** for a waiting one. An approved cell shows "Corrected, was 18" under the mark.

## Rules and validation
- The class must be locked (`NOT_LOCKED`: "This sheet is not locked. Edit the marks directly."); one open request per student and subject (`REQUEST_PENDING`: "A change for this student and subject is already waiting.").
- A request that changes nothing is refused; a typed value is checked exactly like b4 (`parseMarkValue`).
- The request is an approvals action `marks_change` (see b10). The Principal who asks goes to a Trustee.
- A new `clientRequestId` per dialog; a double press asks once.

## States to build
Form invalid (counters and sentences), submitting, server error inside the dialog (field errors under their fields), student without marks (current "Empty"), a sheet with one part (no Part select), a sheet whose class was unlocked meanwhile (error and the page re-reads), cancel; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
**Current mark** is always disabled with the reason. The button **Request a change** is off with the reason for a caller who cannot ask (for example "Only the teacher of this subject or the exam cell can ask for a change.").

## Responsive
375: the dialog fills the width, buttons full width; 768 and up: centred, about 40 rem. The changes list is a stack of cards at every width.

## Accessibility
Labels on every field, errors read with the field, the counter is polite live text, Escape closes (not while saving).

## Downstream
Creates the approval request (b10 and the Approvals inbox, type filter `marks`), a staff message to the Principal, the sheet history and the audit log; the board's "Changes after lock" and the Principal's Home card count it.

## Role differences
Owner teacher, exam cell, Principal ask; Trustee approves when the Principal asks.

## Exact copy
- Request a change to a locked mark · A change goes to the Principal and is logged with the old and new marks. · Current mark · New mark · Why is the mark changing? · Send request
- Sent to the Principal (REQ-0245) · The new mark is the same as the old mark. · Say why (10 to 300 characters). · Changes after the lock

## Built (2026-10-24)
Built with the 15b-2 UI. UI tests in `src/features/exams/marks/marksLock.ui.test.tsx` (send a request, same value refused, waiting change listed).
