# B8. Lock and unlock marks (dialogs on b1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 4 M18 to M22, 21 "15b-2 contract", ML1 to ML5, MK1 to MK3) | Part: **15b-2** | Surface: responsive web.

| Dialog | Route | Entry |
|---|---|---|
| **B8 Lock marks** | `/schools/:schoolId/exams/marks?exam=...&panel=lock` | Header button **Lock marks** on b1 (shown once marks entry is open for the exam) |
| **B8 Unlock** | `/schools/:schoolId/exams/marks?exam=...&panel=unlock&unlock=<classId>` | **Unlock Class 9** inside the lock dialog (Principal only) |

Code: `src/features/exams/marks/parts/MarksLockDialog.tsx` (`MarksLockDialog`, `MarksUnlockDialog`), wired in `pages/MarksProgressPage.tsx`. Calls: `GET /marks/exams/:eid/lock-preview`, `POST /marks/exams/:eid/lock`, `POST /marks/exams/:eid/unlock`.

Who sees it: the **exam cell in scope** and the **Principal** lock; only the **Principal** unlocks. Everyone else sees the button off with the reason.

## Purpose
End marks entry for a class once every sheet is submitted, and let the Principal undo it with a reason before any result is published.

## Content: Lock
1. Heading "Lock marks for {exam}?" and the line "Choose the classes to lock. A class locks only when every sheet is submitted." (when the school locks the whole exam at once: "This school locks the whole exam at once (see Marks settings).").
2. One row per class of the exam: "Class 9, 24 of 24 sheets submitted" with a chip **Ready**, **Not ready**, **Locked** or **Not open**. A class that can lock has a tick box (ticked at first: the class the board shows, else every ready class). A class that cannot says why in red ("3 subjects are not submitted yet") with the list of blocking sheets ("9-A Mathematics: Draft, 12 of 20 entered"). A ready class lists its Check flags as notes (information only). A locked class says "Locked by {name}, {date and time}." and, for the Principal, the button **Unlock Class 9**.
3. The confirmation tick: "Teachers can no longer edit marks. Any later change needs a request approved by the Principal. Results can be published after the lock."
4. Buttons **Lock {n} classes** (or **Lock the whole exam** when the school locks all at once), disabled until the tick is set and at least one ready class is chosen; **Cancel**.
5. Result: toast "Locked Class 9. Teachers can no longer edit these marks." (or "Locked Class 9. 1 class is not ready yet.") and the board shows Locked.

## Content: Unlock
1. Heading "Unlock Class 9?" and "Teachers can edit the marks again and are told why. Lock again when the corrections are done."
2. **Why are you unlocking?** (required, 10 to 200 characters, counter).
3. Buttons **Unlock** (danger, disabled until the reason is valid) and **Cancel** (back to the lock dialog).
4. Result: toast "Class 9 is unlocked. Teachers can edit the marks again."

## Rules and validation
- Ready means open, not locked and every sheet submitted (M18); a sheet with no teacher that is not submitted blocks. The server answers `SHEETS_PENDING` with the list when the page is out of date, and the dialog re-reads.
- The exam is Locked only when every class with a marks paper is locked; one unlock puts it back to Marks entry (ML4).
- Unlock only before a result is published (`RESULT_PUBLISHED`: "A result is already published. Raise a marks change instead."); the button is off with that reason.
- A new `clientRequestId` per dialog; a double press locks once.
- Teachers, the exam cell and the Principal are told on lock and on unlock (the unlock message carries the reason).

## States to build
Loading preview (skeleton), preview error with **Try again**, no class ready (button off and "No class is ready to lock yet."), whole-exam mode, locking spinner, server error inside the dialog, a class that locked since the page opened (the preview re-reads), read only roles (button off with the reason), closed year; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
The confirmation tick and the class ticks are disabled with the reason for a caller who cannot lock. **Unlock** is disabled with "Only the Principal unlocks marks." or "A result is already published. Raise a marks change instead."

## Responsive
375: the dialog fills the width with the class rows stacked and full-width buttons; 768 and up: a centred dialog about 40 rem wide. No horizontal scroll.

## Accessibility
Focus goes into the dialog; the class list is a labelled list ("Classes of the exam"); blockers are lists labelled "What blocks Class 10"; Escape closes (not while saving).

## Downstream
Locks the sheets (b4 read only, "Request a change" instead of Save), shows Locked on b1 and b7, opens grace (b11), the register final badge (b12) and, in 15c, the result publish. Writes the audit log and the sheet history.

## Role differences
Exam cell in scope and Principal lock; Principal unlocks; Trustee and office read b1 only.

## Exact copy
- Lock marks for {exam}? · Choose the classes to lock. A class locks only when every sheet is submitted. · Ready · Not ready · Locked · Not open
- Teachers can no longer edit marks. Any later change needs a request approved by the Principal. Results can be published after the lock.
- Lock {n} classes · Lock the whole exam · Unlock {class} · Why are you unlocking? · Unlock {class}? · Only the Principal unlocks marks.

## Built (2026-10-24)
Built with the 15b-2 UI. UI tests in `src/features/exams/marks/marksLock.ui.test.tsx` (lock dialog lists the classes, unlock with a reason).
