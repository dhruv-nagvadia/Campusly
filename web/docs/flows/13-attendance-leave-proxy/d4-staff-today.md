# D4. Staff attendance: Today

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3i to 3m, 4D, 4E, 11 screen 9, 12) | Part: **13d** | Surface: responsive web (tiles, table, cards on a phone).

Role: **HR Executive** (reads and acts), **Principal, Vice Principal, Administrative Officer** (read; the Administrative Officer also reaches the devices page), **Trustee** (read only, in the school's view). Everyone else gets the calm "no access" state (`NOT_ALLOWED`). Only the HR Executive sees the row buttons and **Waive late marks**.

Route: `/schools/:schoolId/staff-attendance?date=&q=&status=&department=&page=` (menu: "Staff attendance and leave"). The other tabs of the same area (Shifts and settings, Devices and import, Months) sit in one row of links under the title.

## Purpose
See who is in school on a day, who has not punched, who is on leave, and fix a day: add a punch, mark a person absent, or settle punches that wait for review.

## Fields and content
- Title **Staff attendance**, then the tab links.
- Header buttons: **Import biometric punches** (link to Devices and import; only when the role may change settings), **Punches for review (N)** (opens D5; shown to every reader, with N from the server), **Unmapped punches (N)** (link to Devices and import; only when N is above 0), **Waive late marks** (opens D6; HR only, last).
- **Date**: a date field (first allowed date = the day attendance starts, last = today; future dates cannot be picked), Previous day and Next day arrows, **Today**. The long date shows under the field.
- Day notes (`kind`): **off** "Weekly off", **holiday** the holiday name, **before** "Attendance is not kept for this date.", **future** "This day has not come yet." Shown as a calm info note instead of tiles and table. A holiday or weekly off still lists a person who punched (flag Worked on holiday).
- **Tiles**: Present (with "N late"), On leave (with "N pending"), Not punched, Half day, Absent, On duty, Not yet. On leave, Not punched, Half day, Absent, On duty and Not yet are buttons that set the Status filter (pressed state shown; press again to clear). Present is a figure only (it adds Late and Half day; the Status filter has Present and Late separately).
- A note when some people have **no shift**: "N people have no shift, so no late or absent status is worked out for them." with a link to Shifts and settings.
- Filters: **Search** (name or staff code), **Status** (All, Present, Late, Half day, Not punched, Absent, On leave, Leave pending, On duty, Not yet, No shift), **Department**. All three and the date and page live in the address bar, so a refresh or a shared link shows the same list.
- **Table** (cards below a 960 px wide list): Name with staff code, Designation (department under it), Shift, In, Out (24-hour `HH:mm`, "-" when none), Source (Biometric, App · geo-fence, Offline punch, Regularised, Manual), Status chip (the server text, for example "Late 12 min", "On leave · CL", "Not in yet") with flags (**Out missing**, **Needs review**, **Worked on holiday**, **Punched on leave**, **Unmapped**), "Marked absent by HR" under an Absent mark, and the row buttons.
- Row buttons (HR only, on any day that is not before the start or in the future, never on a locked month): **Add punch** (opens D5 with the person fixed) and **Mark absent** (shown when the person has no punch and no leave) or **Undo absent** (shown when HR marked the day Absent). Both open D5 dialogs.
- **Pagination**: 25 a page, "Showing 1 to 25 of 64 people"; Previous and Next appear when there is more than one page.

## Rules
- Status of a day follows R40 and R41 of the brief; this page only shows what the server worked out. Absent counts as loss of pay unless approved leave covers it (R15, R40).
- A month that is closed (HR close, or the cut-off day passed) is **locked**: no row button works. A banner titled "This month is closed" says "No punch or mark can change on this day. Ask HR to reopen the month." and the row buttons are disabled; their hover text gives the reason with the month name ("September 2026 is closed. Ask HR to reopen it.").
- A pending leave shows **Leave pending** and counts as away for planning, but does not change the register (BR-27-08).
- A change on this page refreshes the tiles, the table and the review and unmapped counts.

## States to build
Loading skeleton; error with **Try again** (and a refresh error above the list when old data is on screen); no access (`NOT_ALLOWED`: "You do not have access to staff attendance."); day note (holiday, weekly off, before the start, future); empty per filter ("No staff match." with **Clear filters**; no staff at all: "No staff are on the list for this day."); locked banner; fetching (list dims, `aria-busy`); 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Read only except the filters and the buttons above. On a locked month the row buttons are disabled with the reason; for a role that is not HR they are not shown at all.

## Responsive
375: one column, tiles in one column, filters stacked, header buttons wrap, people as cards with 44 px buttons. 768: tiles in two columns, filters in two, cards in two columns. 1440: tiles in four columns (the seven wrap to a second row), filters in three; 1920: all seven tiles in one row, table when the list is 960 px wide or more (the sidebar takes a share of the screen), content capped at the content maximum. No horizontal page scroll at any width.

## Accessibility
One `h1`; tab links in a `nav` with a label; tiles that filter are buttons with `aria-pressed`; the table has a caption and column headers; status is always text, never colour alone; each row button names the person for screen readers ("Add punch for Isha Menon"); the list has `aria-busy` while it refreshes; focus returns to the opening button when a drawer or dialog closes.

## Downstream
Reads only. Every change it opens (D5, D6) writes punches, marks or a waiver request that feed the day status, late marks, the month close blockers and payroll (loss of pay, late marks).

## Exact copy
- Staff attendance · Import biometric punches · Punches for review · Unmapped punches · Waive late marks · Add punch · Mark absent · Undo absent
- This month is closed · No punch or mark can change on this day. Ask HR to reopen the month.
- Attendance is not kept for this date. · This day has not come yet.
- No staff match. · Clear filters · Try again
- You do not have access to staff attendance.
