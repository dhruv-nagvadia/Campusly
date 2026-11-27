# D5. Staff attendance actions: Manual punch, Mark absent and Undo, Punches for review

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3i, 3j, 4D R36, R39, R40, R41, R44, R45, 12) | Part: **13d** | Surface: responsive web (two drawers and one dialog on D4; the drawers fill the screen on a phone, the dialog fills the width).

Role: **HR Executive** does all three. The Principal, Vice Principal, Administrative Officer and Trustee open **Punches for review** and read it, but its Accept and Reject buttons are not shown to them ("Only the HR Executive can accept or reject.").

## D5a. Manual punch (drawer, opened by **Add punch** on a row)

Purpose: add the punch of a person whose device or phone did not record it (a staff member without a phone, a device that was down). Both the new and the old punches stay (R36, BR-35-08).

Fields:
- **Person**: disabled and filled when opened from a row, with the line "Fixed because you opened this from a row." Without a row it is a list of the school's staff (name and code).
- **Date** (required): not after today, not before the day attendance starts; starts as the date on D4.
- **Time** (required): `HH:mm`, 24-hour.
- **Punch** (required): **In** or **Out**.
- **Reason** (required): 5 to 200 characters, counter shown. Button **Add punch**; **Cancel**.

Validation (exact): Person "Required" · Date "Pick a date" · Time "Use a time like 09:30" · Reason "Write at least 5 characters" / "Use 200 characters or fewer". Server answers (shown on the date field): `FUTURE_DATE` "Pick today or an earlier day." · `BEFORE_START` "Attendance is not kept for this date." · `NOT_EXPECTED` "This person was not on the staff list that day." · `MONTH_LOCKED` "{Month} is closed. Ask HR to reopen it." Anything else shows as an alert at the top with **Try again**.

Success: toast with the server text ("Punch In at 09:40 added for Isha Menon."), the drawer closes, the row shows the new time with source **Manual**. A punch on a leave day gives the flag Punched on leave; on a holiday, Worked on holiday.

## D5b. Mark absent and Undo absent (dialog)

**Mark absent** is offered on a row that has no punch and no approved leave (status Not punched, Leave pending or Not yet). The dialog names the person and the date ("Mark Isha Menon absent for 14 Oct 2026?") and says, in plain words:
- An Absent mark holds only while the person has **no punch** and **no approved leave** for the day. A punch or an approved leave overrides it.
- A leave that is only waiting for a decision does not override it.
- Absent counts as loss of pay unless an approved leave later covers the day. You can undo the mark while the month is open.

Field: **Reason** (required, 5 to 200 characters, counter). Buttons **Cancel**, **Mark absent** (danger).

**Undo absent** is offered on a row HR marked Absent. The dialog says the day goes back to what the punches and leave say (for example Not punched). Field: **Reason** (optional, up to 200 characters). Buttons **Cancel**, **Undo absent**.

Server answers (inline alert in the dialog, never swallowed): `NOT_WORKING` "This day is not a working day for this person." · `HAS_PUNCH` "This person punched in that day." · `ON_LEAVE` "This person is on leave that day." · `ALREADY_MARKED` "This day is already marked Absent." · `FUTURE_DATE` "Pick today or an earlier day." · `NOT_MARKED` "This day is not marked Absent." · `MONTH_LOCKED` "{Month} is closed. Ask HR to reopen it." For the four state conflicts the list is refreshed so the row shows the true state. Success: toast with the server text ("Isha Menon is marked Absent for 14 Oct 2026."), dialog closes.

Both write `logEvent` (`staff_marked_absent`, `staff_absent_undone`). Downstream: day status Absent, loss of pay days for payroll, month close blockers (a Not punched day blocks the close until HR settles it).

## D5c. Punches for review (drawer, opened by **Punches for review (N)**)

Purpose: settle punches that do not count yet because the phone clock differed by more than 5 minutes, or the punch reached the server more than 7 days late (R38). They stay on record either way.

Content: a list, newest first. Each item: person (or "Device user 120" when unmapped), date, time, source, flags as chips ("Clock differs more than 5 minutes", "Older than 7 days"), and the reason or note when there is one. For HR each item also has **Note** (optional, up to 200 characters) and the buttons **Accept** (counts from now) and **Reject** (stays on record, does not count).

Rules: one decision per punch; a decided punch leaves the list. A punch of a closed month cannot be decided (`MONTH_LOCKED`). A punch someone else already decided shows "This punch is not waiting for review." and the list refreshes. Success: toast ("Punch accepted. It counts now." / "Punch rejected. It stays on record and does not count."). Logs `staff_punch_accepted` or `staff_punch_rejected`.

Downstream: Accept recalculates the day (status, late minutes, Out missing) and removes one month close blocker.

## States to build (all three)
Loading skeleton (review list); error with **Try again**; empty ("Nothing is waiting for review."); validation per field; submitting (`loading` on the button, drawer and dialog cannot be closed meanwhile); success toast; locked month; read only for roles that are not HR; 375 / 768 / 1440 / 1920, Dark.

## Responsive
The manual punch drawer is 480 wide and the review drawer 640 on desktop; both fill the screen on a phone; fields stack; Date and Time sit side by side from 640. The review items are cards at every width; Accept and Reject wrap under the note on a phone, with 44 px targets.

## Accessibility
Labelled fields tied to their helper and error text; the first field with an error takes focus after a failed save; Esc and the close button close a drawer (blocked while saving); Accept and Reject name the person ("Accept punch of Isha Menon, 14 Oct, 09:40"); chips are text.

## Exact copy
- Add punch · Mark absent · Undo absent · Accept · Reject · Note (optional)
- Fixed because you opened this from a row.
- Nothing is waiting for review.
- Only the HR Executive can accept or reject.
- Write at least 5 characters
