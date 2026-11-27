# E8. Substitution sheet (print)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 6 item 1, 7 "Sheet shared", 11 screen 24, 12) | Part: **13e** | Surface: responsive web; the sheet itself is an A4 print page (`@media print`).

Role: everyone who opens the chart can print: Principal, Vice Principal, Coordinator, Section Head, Administrative Officer, Trustee. **Share with teachers** only for those who run the chart (`can.manage`). Other roles do not see the page (403: "Your role cannot open the substitution chart.").

Route: `/schools/:schoolId/substitutions/sheet?date=yyyy-mm-dd&print=1` (second link of the Substitutions row: Printed sheet). `date` is today when missing; the server keeps it between today and 14 days ahead. `print=1` opens the browser print dialog once the sheet is on the screen (the link used by a Print shortcut on the board).

## Purpose
Give the staff room one page for the day: who is away, and for each period who covers it. Printed it goes on the notice board; shared it reaches each substitute.

## Data shown (`GET /substitutions/sheet?date=`)
Screen part (not printed):
1. Header "Substitution sheet" with **Print** (primary) and **Share with teachers** (secondary, only `can.manage`).
2. Date row: **Previous day**, a date box "Day", **Next day**. Previous is disabled on today and Next on the last day offered (today plus 14 days), each with the reason as text under the row ("Earlier days are on the Log tab.").
3. A warning when `open` is above 0: "2 periods still have no cover. Assign them on the Board before you print." with a link to the Board for that date.
4. Trustee or other reader line: `can.readOnlyReason`, else nothing. Printing stays allowed.

The sheet (shown on the screen as a page-like card and printed alone):
- School name, "Substitution sheet", the day (`dateText`, with the weekday on the printed copy through the date box), "Prepared by <preparedBy>".
- **Table by period** (the server gives one row per period in clock order): Period, Time, Class, Subject, Absent teacher, Covered by (`coverText`: the substitute, "Merged with 7-B", "Library with <name>", "Supervised study with <name>", or "Open: no cover yet" in bold).
- **Away today**: one line per person with the reason ("Isha Menon: Approved leave · CL").
- Empty (no rows): "No proxy is needed on this day." and, when `away` has people, they are still listed.
- A line "Printed from Campusly" at the foot.
Below a sheet width of 640 px the table becomes one card per period; on paper it is always the table.

## Actions
| Button | When | What it does |
|---|---|---|
| **Print** | always | `window.print()`; the menu, top bar, header, date row and buttons are hidden by `no-print` and the shell's print rules. |
| **Share with teachers** | `can.manage` | `POST /substitutions/sheet/share`. Toast: the server text, "The chart was sent to 4 teachers." or "No one has a proxy on this day yet." Everyone who covers a period gets one message. |

## Rules
- Reading and printing need no approval and write no audit event; Share writes `proxy_sheet_shared`.
- The date can only be a day the server offers; a different `date` in the link is brought back into range and the date box shows the day that was really loaded.
- After the sheet was shared, any proxy given, changed or removed makes the sheet show **Revised hh:mm** (the time of the last change, `SheetDto.revisedAt`); a sheet that was never shared, or has not changed since, shows no mark.
- Pre-primary whole-day needs read "Whole day" in the Period column.

## States to build
Loading skeleton, error with **Try again**, no access, empty day, open periods warning, sharing (button loading), shared (toast), share error (danger alert), print mode. 375 / 768 / 1440 / 1920, Dark, and print preview (A4).

## Locked fields and role differences
**Share with teachers** is not shown to readers; a line under the header says "Only the people who run the chart share the sheet." The date box and Print work for everyone.

## Responsive
- 375: sheet card full width, one card per period, buttons stack full width, date row wraps (Previous and Next side by side, the date box above).
- 768: buttons in a row; the sheet is a table once its own width reaches 640 px.
- 1440 and 1920: the sheet card is capped at 960 px and centred; the date row is one line.
- No horizontal page scroll; long names wrap. A very long table scrolls inside its own box only on screen.

## Accessibility
The sheet is a real table with a caption and column headers; the cards on a phone are a list with the period named in each; the date box has a visible label; Previous and Next say the day they go to; the open warning is text, not colour only; the Share result is announced by the toast. Paper uses system colours so Dark prints dark text on white.

## Downstream
The outbox gets one message per substitute (R52, section 7 "Sheet shared"); `notifiedAt` of each shared row is set so the board shows Notified. The print copy is what the staff room reads. Reports (Phase 62) will reuse the same rows.

## Exact copy
Title "Substitution sheet". Subtitle "The proxies of one day on a single page. Print it or share it with the teachers who cover." Buttons "Print", "Share with teachers", "Previous day", "Next day". Empty "No proxy is needed on this day." Open "N periods still have no cover. Assign them on the Board before you print."
