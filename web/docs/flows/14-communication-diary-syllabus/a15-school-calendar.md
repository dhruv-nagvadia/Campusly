# A15. School calendar (staff)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.7, 3.9, 4 R39 to R42, 11 screen a15, 22 "14a-3 contract") | Part: **14a-3 School calendar** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A15 School calendar** | `/schools/:schoolId/communication/calendar?year=&month=&type=&classId=&visibility=&q=&view=month\|list&entry=&panel=` | Menu **School calendar** (`/school/calendar`: Daily group for the Principal, Vice Principal, Section Head, Coordinator and Administrative Officer; Today or My work for every other staff role); the banner on a3 "Open in the calendar" |

Code: `src/features/communication/pages/SchoolCalendarPage.tsx` (stub exists), parts in `src/features/communication/parts/`, paths in `calendarUi.ts`. Calls: `GET /communication/calendar`, `POST /communication/calendar/export`; the drawers use the calls of A15b and A16.

Who sees it: **every school staff role** reads it, hidden entries included (so a teacher sees the staff-only dates); the **Principal, Vice Principal and Administrative Officer** change it; a Trustee reads a school's calendar by the address and sees "Trustees read the calendar." A parent and a student get "You cannot see this page." (`NOT_ALLOWED`). The server decides: `can` and `readOnlyReason` are used as they come.

## Purpose
One place for the dates of the school year: the Flow 6 holidays, weekly offs and events, the exams, meetings, events and activities the office adds, and the closing dates of polls and consent forms, with the switch that decides what parents see.

## Content, top to bottom
1. **Header**: "School calendar", subtitle "Holidays, exams, meetings and events, and what parents can see." Actions: **Add to the calendar** (opens A16 with `?entry=new`; hidden when `can.create` is false, or drawn disabled with `readOnlyReason` as a visible line when the reason is a closed year), **Flow 6 dates** (opens A15b; with the number from `tiles.flow6NotShown` when above 0), **Print**, **Download CSV**.
2. **Read-only line**: `readOnlyReason` as a quiet line ("Only the Principal, Vice Principal and Administrative Officer change the calendar.", "2025-26 is closed. It is read-only.", "Trustees read the calendar.").
3. **Year and month bar**: a **Year** select (`years`, with the status word: "2026-27 (Current)"), previous and next month buttons (`prev`, `next`; disabled at the ends of the year), the heading `label` ("October 2026"), **Today** (jumps to the month of today when it is inside the year), and the **Month / List** switch (`view`). When the year is not Current the line "Parents see the calendar of the current year only." (`parentsSee` false).
4. **Tiles** (`tiles`): School days this month, Items this month, Shown to parents, Not shown to parents. Words plus numbers, never colour alone. The Not shown tile sets the filter **Not shown to parents**.
5. **Banner**: when `tiles.flow6NotShown` is above 0 and `can.publishSources`: "6 Flow 6 dates are not shown to parents." with the button **Show them** (opens A15b); for a reader: the same sentence without the button.
6. **Filters** (change `items` and the cell chips only): **Type** (All, Holiday, Exam, PTM, Event, Activity, Closing date), **Applies to** (All classes, or one class of `classes`), **Shown to parents** (All, Shown, Not shown), a search box (300 ms after the last key), **Clear filters**.
7. **Month view** (a grid of 7 columns, Sunday first like the Flow 6 calendar): each cell shows the day number, the day kind in words when it is not a working day ("Weekly off", "2nd Saturday", the holiday name, "No teaching"), up to three item chips (title, a type icon, a small "Not shown" mark for an item parents cannot see, a strike-through for a cancelled item) and "+2 more" when the cell has more (opens the day sheet). A cell outside the year is dimmed. Colours of day kinds come with a legend (Weekly off, Holiday, No teaching, Half day, Today) and never carry the meaning alone.
8. **List view** (and the list under the grid on a phone): items grouped by date, newest date last: a date heading ("Tue 20 Oct 2026"), then one row per item.
9. **Item row**: title, a **type chip** (Holiday, Exam, PTM, Event, Activity, Closing date), the dates ("20 Oct", "28 Oct to 1 Nov"), the classes ("All classes", "Class 7 and Class 8"), a **Shown to parents** or **Not shown to parents** chip, a **Cancelled** chip and the reason on a cancelled row, a **Date changed** line ("Moved from 12 Oct to 14 Oct, parents told") for 14 days, the series text ("3 of 8"), the linked circular as a link ("CIR/26/0012 Annual day"), the source line for a Flow 6 copy ("Flow 6 holiday list") and for a Flow 6 row that has no entry yet the button **Show to parents** (when `can.publish`), and for a `deadline` the line "Closes 25 Oct, 260 of 412 answered" with a link **Results** (`href`). Selecting a row opens A16 (`?entry=<entryId>`); a Flow 6 row with no entry opens A15b at that row; a deadline opens its results page.
10. **Day sheet** (dialog from a cell): the date, the day kind, and every item of that day as a row (same as 9). Closing it returns focus to the cell.
11. **Print** (A4 landscape, white paper whatever the theme): school name, "School calendar October 2026", the month grid with the item titles, then the list. The button asks the server to write the audit event (`format: print`) and then opens the browser print dialog. **Download CSV** asks for the year (or the range picked in a small dialog: From, To, default the whole year) with the filters; the page saves the file with the byte order mark and says "The calendar was downloaded."

## Rules and validation
- The page shows what the server sends and works out nothing: the day kinds, the item flags (`can`), `shown`, the counts and the reasons come from the answer.
- A Flow 6 copy shows its title and dates as read-only with `lockReason`; a deadline, an exam or a PTM feed item is read only on this page.
- A hidden entry is visible to staff with the **Not shown to parents** chip; a cancelled entry stays struck through; a **Holiday** entry typed here carries the small note "Display only: attendance and the timetable do not change" (CD1).
- The month, year and filters are in the address, so a reload or a shared link opens the same view. A month outside the year in the address is corrected to the default month. Opening `?entry=` for an entry that does not exist shows the A16 not-found state.
- Show, hide, cancel and delete are in A16 and A15b, not on the grid (no drag and drop).

## States to build
Loading skeleton of the grid; error with **Try again**; denied (403 `NOT_ALLOWED`: "You cannot see this page."); school locked (the Flow 9 lock reason); a Closed year (read only line, no Add); an Upcoming year (the "Parents see the calendar of the current year only." line); a month with nothing in it (the grid with its day kinds and the line "Nothing is planned in October. Add an exam, a meeting or an event." with **Add to the calendar** for the roles that may); a filter with no match ("No item matches. Clear filters."); refreshing (the grid dims, `aria-busy`); items of every type and state (shown, not shown, cancelled, moved, series, linked circular, Flow 6 copy, Flow 6 row not shown, deadline); the day sheet with many items; export in progress and failed (toast with the server message); print; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Everything here is read only except the actions. **Add to the calendar**, **Show them** and **Show to parents** are not drawn for a role that may not change the calendar; they are drawn disabled with the reason as visible text for a Closed year. Dates and title of a Flow 6 copy are locked in A16.

## Responsive
375: one column; the grid is replaced by a compact month strip (day numbers with a dot for days that have items and a coloured bar only as a second sign) and the list below it, grouped by date; the tiles in two columns; filters in a "Filters" disclosure; buttons wrap and are 44 px high; the day sheet is a bottom sheet. 768: the grid with one chip per cell and "+n more"; tiles in a row of four. 1440 and 1920: the grid with up to three chips per cell, the list on the side when the **List** view is chosen; content capped at the content maximum. No horizontal page scroll at any width. Print: A4 landscape.

## Accessibility
One `h1`; the grid is a `table` with `scope` headers or a `grid` with roving focus (arrow keys move by day, Enter opens the day sheet); every cell has an accessible name "Tuesday 20 October 2026, Dussehra, holiday, 2 items"; chips carry text; the month change announces the new heading politely; dialogs trap focus and close with Esc; the legend is a list; errors use `role="alert"`; the year select and filters are labelled.

## Downstream
Reads `GET /communication/calendar` (refreshed by every calendar write, Flow 6 holiday and event changes, and circular sends and closes). Print and CSV write `calendar_exported`. Nothing is saved here.

## Role differences
Principal, Vice Principal, Administrative Officer: change. Every other staff role and Trustees: read, with the hidden entries visible and the buttons not drawn. Coordinators and Section Heads see all classes (no scope limit on reading). Parents and students: not allowed.

## Exact copy
- School calendar · Holidays, exams, meetings and events, and what parents can see. · Add to the calendar · Flow 6 dates · Print · Download CSV · Today · Month · List
- Shown to parents · Not shown to parents · Cancelled · Date changed · Closes {date} · Results · Display only: attendance and the timetable do not change.
- {n} Flow 6 dates are not shown to parents. · Show them · Show to parents
- Parents see the calendar of the current year only.
- Nothing is planned in {month}. Add an exam, a meeting or an event. · No item matches. · Clear filters
- Only the Principal, Vice Principal and Administrative Officer change the calendar. · Trustees read the calendar. · {year} is closed. It is read-only. · You cannot see this page.
- The calendar was downloaded.

## Built (2026-10-23)
`SchoolCalendarPage.tsx` with parts `CalendarMonthGrid` (table of days with up to three chips, one chip and "+n more" on a tablet, the phone strip, the legend), `CalendarList` and `CalendarItemRow` (list view, the list under the strip on a phone), `CalendarDaySheet`, `CalendarFilters` (a "Filters" button on a phone), `CalendarExportDialog` (From and To, CSV with the byte order mark), `CalendarPrintSheet` (A4 landscape, drawn only while printing), helpers `calendarStaffUi.ts`, styles `calendar.module.css` and `calendarPrint.module.css`. Year, month, filters, view, `entry` and `panel` are in the address. Add is drawn disabled (with the read-only line) for a Closed year and not drawn for a role that may not change the calendar. A deadline row shows "Closes {date}" and a Results link; it has no "answered" count because the DTO carries none. The month grid is a table (Tab moves between the day, chip and "more" buttons); arrow-key roving between days is not built. Not checked in a browser at 375, 768, 1440, 1920 or in Dark; no UI test (the mock handler had not landed).
