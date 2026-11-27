# E1. Substitutions: the board of a day

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3n, 3o, 3p, 4F R47 to R57, 11 screen 19, 12) | Part: **13e** | Surface: responsive web (tiles, one card per away teacher, period rows that become a grid on a wide card).

Role: **Principal, Vice Principal, Coordinator, Section Head, Administrative Officer** (act, inside their scope: a Coordinator or Section Head only for the classes they run; the Administrative Officer only while the school switch is on). **Trustee** (read only, with the reason shown). Everyone else gets the calm "no access" state (`NOT_ALLOWED`). HR Executive reaches the log and the allowance, not the board.

Route: `/schools/:schoolId/substitutions?date=` (menu: "Substitutions"). The other proxy screens (Printed sheet, Log and allowance, Rules) sit in one row of links under the title (`SubstitutionNav`).

## Purpose
See which teachers are away on a day, which of their periods still have no one, and give each period a substitute or another way to be covered, before the period starts.

## Fields and content
- Title **Substitutions**, one line under it, then the tab links. A small line "You see: {scope}" tells a Coordinator which classes are theirs.
- Header buttons, left to right: **Proxy rules** (link, only when the role may change rules), **On duty** (opens the On duty drawer; every reader, change buttons only when `can.onDuty`), **Print sheet** (link to `./sheet?date=`), **Auto-assign (N)** (primary, last; only when `can.manage`; N is the server's `autoCount`). Read-only roles see only the three links and a note with `can.readOnlyReason`.
- **Date**: Previous day, a date field limited to the range the server sends (today to today plus 14 days), Next day, **Today**. The long date shows under the field with the line "You can plan today and the next 14 days." The date lives in the address bar (`?date=`); the server keeps it inside the range.
- A day with a `dayNote` (holiday, weekly off, no timetable): one calm note "{dayNote}" with "Pick another day above." instead of tiles and cards.
- **Tiles** (figures only): Teachers away, Periods to cover, Assigned, Still open. Under them: "Proxy limits: 2 per day, 4 per week."
- **Banners** (from the server): "N periods start within M minutes with no one to take them: first is 7-A P3 at 10:20." (warning); other `info` lines. The "arrived" and "cancelled" lines are shown on the teacher's own card, not repeated at the top.
- A day with nothing to cover (no cards, no day note): a success note "Nothing to cover on {date}" and, when the server lists them, "Away with no period to cover": name and source text per person. Warnings from the server (for example a division with no published timetable) are listed as a warning note above the cards.
- **One card per away teacher**: name, staff code, designation; a source chip with the server text ("Approved leave · CL", "Pending leave · CL", "Marked absent", "Not punched", "On duty · Exam duty · P3, P4"); under a pending leave "Leave not approved yet."; for a long leave "On leave until {date}" and "This is a long leave. Consider handing the seats over in Teacher allocation."
- A card whose `note` is set ("Teacher has arrived: the proxies can be released.", "Leave cancelled: ...") shows it as a warning with **Release all proxies** (for the people who run those classes). Nothing is released silently.
- **Period rows** inside the card, in time order: period and time ("P3 · 10:20 to 11:00"), class and subject ("7-A · Mathematics"; an elective block says "Elective: this teacher's subject only"; a whole day says "Whole day"), the cover status as a chip with text:
  - **Needs cover** (open), with "Starts soon" when `openSoon`.
  - **Assigned to {name}** (a teacher), or **Fallback: {coverText}** for Merge, Library, PE or games, Supervised study ("Merged with 7-B", "Library with {name}").
  - **Needs attention: {attention}** ("Cannot take: Meeting", "Teacher has arrived", "Substitute is away") with the person who still holds the period.
  - Small chips: **Notified**, **Assigned after the period started**, "Limit passed: {override reason}", "by {name}".
- Row buttons (only when `can.manage`): open: **Assign**, **Choose another way**; covered or needs attention: **Change**, **Remove**, **Choose another way**. Each button names the period for screen readers ("Assign a substitute for 7-A Mathematics, P3"). A period outside the person's scope shows its buttons disabled with the line "This class is outside your scope."
- A whole-day need (pre-primary class teacher away) says "Whole day: Auto-assign never picks for this. Assign a teacher yourself."
- **Auto-assign** runs on the open periods of the date and shows the server's summary as a toast ("5 periods assigned, 1 with no free teacher.") and, when some were not covered, a note listing each one with **Close**.
- **Remove** opens a dialog: "Remove the proxy for 7-A Mathematics, P3?" with a **Reason** (5 to 200 characters, `removeSchema`). **Release all proxies** opens a confirm dialog naming the teacher and the number of proxies; there is no reason field because the release contract has none.

## Rules
- R47 to R57 of the brief are worked out by the server; this page only shows and sends. Candidates, limits, clashes and the month lock are re-checked by the server on every change.
- Auto-assign never overrides a limit and never assigns a whole-day need (R53). It is disabled with its reason when nothing can be filled automatically: "Every period is covered." or "Auto-assign skips whole-day classes. Assign those by hand."
- Pending leave is covered but tagged "Leave not approved yet" (Q13). Half-day and on-duty absences show only the periods in the away part (R55).
- A locked month: the server refuses a change with `MONTH_LOCKED`. The first refusal turns on a banner "This month is closed" and disables every row button and the header actions for that date, with the line "No change can be made on this day. Ask HR to reopen the month."
- A change refreshes the tiles and the cards. After a refusal that means the board is out of date (`NOT_AWAY`), the board is refreshed.

## States to build
Loading skeleton; error with **Try again** (and a refresh error above the cards when old data is on screen); no access (`NOT_ALLOWED`: "You do not have access to the substitution chart."); day note; nothing to cover; read only (Trustee); out of scope rows; locked banner; submitting on the dialogs and Auto-assign (button shows loading, repeat clicks blocked); success toasts; fetching (cards dim, `aria-busy`); 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Read only except the date, the buttons above and the Remove reason. Disabled controls always show their reason in text: the date arrows (the range line), Auto-assign (the line under the date bar), the row buttons (scope line, month-closed banner).

## Responsive
375: one column; tiles two across; header buttons wrap; each period is a stacked block (time and class, status, chips, 44 px buttons). 768: tiles four across, period blocks keep one column. 1440 and 1920: when the card is 720 px wide or more the period row becomes a grid (time and class | status | buttons); content capped at the content maximum. No horizontal page scroll at any width.

## Accessibility
One `h1`; each teacher is an `h2`; tab links in a `nav` with a label; tiles are plain figures in a list with a label; the period list is a list with each row named by its class and period; status is always text (never colour alone); each row button names the class and period; the dialogs return focus to the opening button; the card list has `aria-busy` while it refreshes; toasts are announced.

## Downstream
Writes substitution rows (the proxy log, weekly and monthly counts, the allowance of Flow 17, the printed sheet, the notices to teachers, the substitute's right to mark the period's register in the student flow). Reads the away list that comes from leave (13a, 13c), staff attendance (13d) and on-duty entries.

## Exact copy
- Substitutions · Proxy rules · On duty · Print sheet · Auto-assign · Today · Previous day · Next day
- You can plan today and the next 14 days. · Proxy limits: 2 per day, 4 per week.
- Teachers away · Periods to cover · Assigned · Still open
- Needs cover · Assigned to {name} · Fallback: {cover} · Needs attention: {reason} · Starts soon · Notified · Assigned after the period started
- Assign · Change · Remove · Choose another way · Release all proxies
- Nothing to cover on {date} · Away with no period to cover
- This is a long leave. Consider handing the seats over in Teacher allocation.
- This class is outside your scope. · Whole day: Auto-assign never picks for this. Assign a teacher yourself.
- This month is closed · No change can be made on this day. Ask HR to reopen the month.
- You do not have access to the substitution chart. · Try again
