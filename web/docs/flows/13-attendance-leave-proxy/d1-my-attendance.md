# D1. My attendance (page)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3h to 3m, 4D, 4E, screen 4) | Part: **13d** | Surface: responsive web, phone first. Route `/schools/:schoolId/staff-attendance/me?month=YYYY-MM` (menu: `/school/my-attendance`).

## Who sees it
Every person who has a staff record in the school: Teacher, Department staff, Driver, HR Executive, Principal, Vice Principal, Section Head, Coordinator, Administrative Officer. A person with no staff record here (a trustee, a parent) opens the page and sees the calm state "You have no staff record in this school." with a link back to Home. Nobody sees another person's page: it always reads the signed-in person's own record.

## Purpose
Punch in and out from the phone, see how the month looks day by day, see the totals that payroll will use, and send a missed punch to HR.

## Data read
`GET /schools/:id/staff-attendance/me?month=` (`MyAttendanceDto`): `staff`, `today` (punch card), `month`, `monthText`, `prev`, `next`, `firstWeekday`, `days[]`, `totals`, `locked`, `startsOn`, `regs {used, limit, windowDays}`, `requests[]`, `campusSet`. The month in the address is the source of truth: a missing or invalid month shows the current month; the server keeps it between the first month attendance is kept and the current month.

## Layout (top to bottom)
1. **Page header**: "My attendance", one line "Punch in and out, see your month and send a missed punch." Action: **Missed punch** (opens D2 with a date to pick). Disabled with the reason on the line below when the limit for the running month is used ("You have used both regularisations for this month. Ask HR.") or the limit is 0.
2. **Locked banner** (Alert, warning) when `locked`: "September 2026 is closed. Ask HR to reopen it." Punch and missed punch for that month are refused.
3. **Campus note** (Alert, info) when `campusSet` is false: "The school has not set its campus location yet. Your punch cannot be checked until it does. Ask the Administrative Officer." The punch buttons stay as the server says.
4. **Punch card** (Card "Today"): date (`dateText`), shift "Teaching staff, 07:30 to 14:00", status chip, In and Out times, "Late by N min" when `lateMin` > 0, flag chips, `dayNote`, the phone line, the buttons (shared with the Home card, see D3), the offline line.
5. **Month**: heading with Previous and Next month buttons, legend, calendar, totals.
6. **My missed punch requests**: newest first, up to 10.

## Punch card
- Chip tones: Present success; Late and Half day warning; Absent and Not punched danger; On leave, Leave pending and On duty info; Not yet and No shift neutral. A chip always carries the status word (`statusText`), never colour alone.
- **In** and **Out** show `HH:mm` (plain 24-hour as the server gives it) or a dash. Flags (Out missing, Needs review, Worked on holiday, Punched on leave, Unmapped) are shown as neutral or warning chips with the word.
- **Phone line**: icon, a sentence and a chip: "You are inside the school campus" (Inside the campus, success); "You are outside the school campus" (Outside the campus, warning); "Location is off. Turn it on to punch." (Location off, warning); "A fake location is on." (Fake location, danger). A chip "No network" (warning) when the phone is offline. The values come from the Dev panel switches (the phone simulation).
- **Buttons**: **Punch in** and **Punch out**. Enabled by `canPunchIn` and `canPunchOut`. When a button is disabled its reason is visible text under the buttons, not only a tooltip: `blocked` (for example "Your attendance comes from the school's device."); "You punched in at 07:42." when In is done; "Punch in first." when Out is asked before In. `dayNote` is shown as a line above the buttons.
- A press sends `action`, `phone` (the phone reading), `phoneTime` (the phone clock). While waiting the pressed button shows loading and both buttons are blocked.
- **Success**: a toast with the server message ("Punched in at 07:42."); the card and the month refresh. A punch that waits for HR (`needsReview`) shows the toast in warning tone ("Your phone clock is not right: HR will check this punch.").
- **Errors, shown inline in a danger alert under the buttons with the server's sentence (never a toast)**: `LOCATION_OFF` "Turn on location to punch in."; `LOCATION_OUTSIDE` "You are about 420 m from the campus. Punch in works only inside the campus."; `LOCATION_FAKE` "Your phone is using a fake location. HR has been told."; `APP_PUNCH_OFF`, `MONTH_LOCKED`, `ALREADY_IN` ("You punched in at 07:42."), `NO_IN` ("Punch in first."), `NOT_ALLOWED`, and any other failure ("Something went wrong. Please try again." for a lost connection). The alert has a Dismiss button.
- **Second press within a minute** (`CONFIRM_REPUNCH`, 409): a small confirm dialog "Punch again?" with the text "You punched a moment ago. Punch again?", buttons **Cancel** and **Punch again**; Punch again sends the same press with `confirm: true`.
- **No network** (Dev panel switch): the press does not call the server. The punch is saved on the phone with the phone time (`queuePunch`) and an info line shows "Saved on your phone. It will be sent when the network is back." and "N waiting to send" (always visible while N > 0). When the network is back the queue is sent once (`POST .../me/punch/offline`), emptied, and a toast shows the server message ("Punches sent: 2 saved, 1 waiting for HR."). A failed send keeps the queue and shows the error with a **Try again** button.

## Month
- Heading `monthText`; **Previous month** and **Next month** buttons. A button is disabled when the DTO gives null, with its reason as hidden text read by screen readers and, for the first month, the visible line "Attendance is kept from 1 Apr 2026." The current month needs no line.
- **Calendar**: seven columns Sun to Sat, `firstWeekday` blank cells first. Each day cell shows the day number, a **text code** (`code`: P, L, H, A, NP, LV, LP, OD, WO, HO or empty) and a colour. Colour is never the only sign: the legend lists every code with its word. From 640 px a cell also shows the In time (and the leave type code on a leave day); at 375 px a cell is the number and the code only, and the detail is in the drawer.
- Today has a thick accent border. Weekly off and holiday cells are tinted; before the start of attendance or in the future the cell is plain and not pressable.
- A cell with a flag (Out missing, Needs review) shows "!" with the flag in its accessible name. A cell with a missed punch request shows "MP" in small text.
- Every pressable cell is a **button** (keyboard focus, Enter or Space) with the accessible name "14 Oct 2026, Late 12 min, In 07:42, Out 14:05, Out missing". It opens the **day detail** drawer.
- **Day detail drawer** (title is the date): Status chip and `statusText`; In; Out; Hours worked ("6 h 23 min"); Late by; Leave type (on a leave day); Flags; the note (holiday name, "Weekly off"); the missed punch request for the day with its status chip, if any. At the bottom a **Missed punch** button: enabled when `canRegularise`; otherwise disabled with the reason as visible text: "A request for this day is waiting for a decision." (pending); "Nothing is missing on this day." (the day does not need one); "Missed punches can be sent within 7 days. Ask HR." (past the window); "You have used both regularisations for this month. Ask HR." (limit); "September 2026 is closed. Ask HR to reopen it." (locked); "This day is a holiday or a weekly off." Pressing it closes the drawer and opens D2 for that date.
- **Totals** (tiles, plain numbers, half days as 0.5): Present, Late, Half day, Absent, Not punched, On duty, one tile per leave type "CL 2" (days), Without pay (LWP), Late marks, Late deductions ("each is half a day"). A zero is shown as 0.

## My missed punch requests
Rows: date, request number (REQ-0042), In and Out asked, the reason (wraps), status chip (Pending warning, Approved success, Rejected danger, Withdrawn neutral). The list shows the latest 10 requests of any month. Empty: "You have not sent a missed punch." Decisions arrive through Approvals; the list refreshes when the page opens.

## States
Loading skeleton (card and calendar shapes); error with **Try again** (QueryState); an error on a refresh keeps the old data and adds a small alert with Try again; no staff record; no shift ("No shift is set for you yet. Ask HR." through `blocked`); device-only staff (no punch buttons, the reason visible); month locked; holiday or weekly off today ("Today is Diwali. A punch is kept as work on a holiday."); on leave today; submitting; offline with queue; punch error; success toast; Dark.

## Access
Any signed-in school role may open the page; a person with no staff record gets the empty state (the server returns `staff: null`, not a 403). The punch and missed punch calls answer 403 `NO_STAFF` for them. A school lock (suspended, archived) comes back as a 403 on the punch call and is shown inline.

## Responsive
- **375**: one column; punch buttons stack full width (44 px high); the calendar keeps seven columns with only the day number and code; legend wraps; totals in two columns; requests as cards; drawers fill the width.
- **768**: punch buttons side by side; calendar cells add the In time; totals in four columns.
- **1440**: one column inside the content width; calendar cells larger; totals in six columns.
- **1920**: content capped at the content maximum and centred; nothing stretches.
No horizontal page scroll at any width.

## Accessibility
Heading order (page h1, section h2); the calendar is a table with a caption, weekday headers with full names, and one button per day; month changes are announced (`aria-live` on the heading); errors use `role="alert"`; the confirm dialog traps focus and closes on Esc; every disabled control has its reason as text; focus returns to the pressed day when the drawer closes.

## What it creates or changes
Punches (source App, geo-fence or Offline punch, with the phone distance, flags for a wrong clock or an old punch), the day status and the late marks of the month, the late-rule deduction when the school's rule is on, an audit event for each punch and for a fake-location try (HR sees these in Today and Punches for review). Missed punch requests are created from D2.

## Exact copy
- My attendance · Punch in · Punch out · Punch again? · You punched a moment ago. Punch again? · Missed punch
- You are inside the school campus · You are outside the school campus · Location is off. Turn it on to punch. · A fake location is on.
- Saved on your phone. It will be sent when the network is back. · N waiting to send · No network
- You have no staff record in this school. · Attendance is kept from 1 Apr 2026.
