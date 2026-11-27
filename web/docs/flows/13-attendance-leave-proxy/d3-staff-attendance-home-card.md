# D3. Staff attendance on Home (cards)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (section 11 screen 26 part, 4D) | Part: **13d** | Surface: responsive web (cards on Home, under the student attendance card).

## Who sees it
- **Everyone with a staff record** (Teacher, Department staff, Driver, HR Executive, Principal, Vice Principal, Section Head, Coordinator, Administrative Officer): card **My attendance today**.
- **HR Executive, Principal, Vice Principal, Administrative Officer**: also the block **Staff today** in a card of its own. These roles are the ones the server gives the school figures to (`school` is present).
- Trustees, parents, students and any role with neither: nothing is drawn (no empty box).

## Data
`GET /schools/:id/staff-attendance/home` (`StaffAttHomeDto`): `mine` (the punch card, same shape as D1), `school` (`total, present, late, onLeave, notPunched, reviewCount`), `can`. It is asked only in a school workspace for a role that is not parent or student. It shares the punch cache with D1 (`StaffAttendance` tag), so a punch on either screen refreshes both.

## Card: My attendance today
- Header **My attendance today**, action link **Open** to D1.
- Body: status chip with the word, In and Out ("In 07:42 · Out not yet"), "Late by 12 min" when late, flag chips, `dayNote` (holiday, on leave), the shift line.
- **Punch in** and **Punch out** buttons: exactly the same control block as D1 (one shared component and one shared hook: location line, the visible reason when a button is disabled, the inline error for LOCATION_OFF, LOCATION_OUTSIDE, LOCATION_FAKE, APP_PUNCH_OFF, MONTH_LOCKED, ALREADY_IN and NO_IN, the "Punch again?" confirm, the offline queue and "N waiting to send", the success toast). They cannot drift apart.
- When the day is **blocked** (device-only staff, no shift, closed month, not on the staff list) the buttons are not drawn; the line shows the reason and the link **Open my attendance**.
- No staff record: this card is omitted.

## Block: Staff today
Four numbers in a row of small tiles: **Present** (with "N late" under it), **On leave**, **Not punched**, **Total staff**. The **Not punched** tile is a link to the Today page (`/schools/:id/staff-attendance`) when above 0; when 0 it reads "0" with no link. A line "N punches for review" (link to the same Today page) appears only above 0. A button **Open staff attendance** goes to the Today page.

## States
- Loading: skeleton card.
- Failure: one small line "Staff attendance could not be loaded." with **Try again**. It never blocks the rest of Home.
- Nothing to show (no `mine`, no `school`): the card renders nothing.
- Punching, punch error, offline (queue count), success: as D1.
- 375 / 768 / 1440 / 1920, Dark.

## Rules
The card never decides what a person may do: it follows `canPunchIn`, `canPunchOut` and `blocked` from the server. It sends the punch with `phone` and `phoneTime` from the simulated phone. A queued punch (no network) is sent once when the network is back, from whichever of the two screens is open.

## Access
Same as D1. The school figures are for readers of all staff only; a Teacher never receives `school`.

## Responsive
At 375 the buttons stack full width at 44 px and the tiles are two columns; at 640 the buttons sit side by side and the tiles are four columns; at 1024 and 1536 the cards share the Home grid width and nothing stretches past the content maximum.

## Accessibility
Each card is a section with its heading; buttons have visible names; the not-punched and review links name what they open; errors are `role="alert"`; the confirm dialog traps focus and closes on Esc.

## What it creates
Nothing of its own: a punch from the card creates the same punch, status and audit event as D1.

## Exact copy
- My attendance today · Staff today · Punch in · Punch out · Open my attendance · Open staff attendance
- Present · On leave · Not punched · Total staff · N punches for review
- Staff attendance could not be loaded.
