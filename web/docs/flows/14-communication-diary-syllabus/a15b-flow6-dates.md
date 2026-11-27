# A15b. Show Flow 6 dates to parents (drawer on A15)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.9, 4 R39, 22 CR5, CD1 to CD3, CD7) | Part: **14a-3 School calendar** | Surface: responsive web. Written before the page exists.

Drawer on A15 (`?panel=flow6`, or `?panel=flow6&row=<key>` to open at one row), no route. File `src/features/communication/parts/CalendarSourcesDrawer.tsx` (stub exists). Calls: `GET /communication/calendar/sources`, `POST /communication/calendar/publish-sources`.

Who sees it: every role that reads A15 (to see what parents can see); only the **Principal, Vice Principal and Administrative Officer** get the selection and the button (`can.publish`).

## Purpose
The Flow 6 holiday list, the Gujarat list the school accepted, and the school events are maintained under Academic years. Parents see none of them until the office shows them. This drawer lists them for the year and shows many to parents in one step, without typing them again.

## Content
- **Header**: "Flow 6 dates", subtitle "Holidays and events from Academic years. Show the ones parents should see." and the year name.
- **Counter line**: "6 of 24 are not shown to parents." (`notShown` and the number of rows).
- **Filters**: **Not shown / Shown / All** (default Not shown), **Holidays / Events / Both**, a search box.
- **Rows** (`CalendarSourceRowDto`): a checkbox, the title ("Diwali vacation", "Dussehra", "Annual day"), the dates ("9 to 13 Nov"; one date for one day), "5 days" for a group of working days, a type chip (Holiday with its list kind National, State or School; Event), "No teaching on this day" for an event that has it, and the state chip **Shown to parents** or **Not shown to parents**. A group of working days of one name is **one row** (the weekly offs between are skipped).
- **Select all not shown** and **Clear selection**; the count "3 selected".
- **Applies to** (optional): all classes by default, or pick classes; the choice applies to the entries made now.
- **Note line**: "Nobody is messaged when a date is shown. To announce it, send a circular and link it to the date."
- **Footer**: **Close**, **Show to parents** (disabled until a row is ticked; "Show 3 dates to parents").
- **Result**: the server message ("3 dates are now shown to parents.") as a toast, the list refreshes; rows that already had an entry are counted ("1 was already there").

## Rules and validation
- Showing a row makes an entry that reads its title and dates from Flow 6 (CR5); the dates cannot be changed here. Hide or cancel the entry later in A16.
- Nothing is changed in Flow 6, in attendance or in the timetable.
- Errors: `ALREADY_PUBLISHED` ("Every date you picked is already shown to parents."), `SOURCE_NOT_FOUND` (a row was removed in Flow 6 meanwhile: the list refreshes and the row is gone), `YEAR_NOT_CURRENT` ("Parents see the calendar of the current year only." for an Upcoming year: the button is disabled with this line), `YEAR_CLOSED`, `ENTRY_LIMIT`, more than 200 rows ("Pick at most 200 dates at a time."), `VALIDATION_ERROR` on `items` ("Pick at least one date.").
- A cancelled entry made from a row stays cancelled; the row reads **Cancelled** and cannot be shown again here (add a new entry in A16 instead).

## States to build
Loading list; error with **Try again**; empty ("The Flow 6 calendar has no holidays or events in this year yet." with a link **Open Academic years** for a role that may edit it); every row shown ("Every Flow 6 date is shown to parents."); the Not shown filter with no rows; a read-only reader (no checkboxes, no button, `readOnlyReason` as a line); submitting (button `loading`, the drawer locked); a server error above the footer; partial result; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
For a reader every control except the filters is not drawn. The button is disabled with the reason as visible text for a Closed or Upcoming year.

## Responsive
375: the drawer is full width; rows are cards with the checkbox on the left at 44 px; the footer is pinned. 768 and up: 480 px wide (the `Drawer` default); rows are a compact list. No horizontal scroll.

## Accessibility
The list is a `ul` of labelled checkboxes ("Dussehra, 20 October 2026, holiday, not shown to parents"); the counter is a polite live region; the filters are toggle buttons with `aria-pressed`; focus returns to the A15 button that opened the drawer.

## Downstream
Creates entries (`calendar_sources_shown` in the log, no message). A15, A17 and the parent calendar refresh.

## Exact copy
- Flow 6 dates · Holidays and events from Academic years. Show the ones parents should see.
- {n} of {total} are not shown to parents. · Select all not shown · Clear selection · {n} selected
- Nobody is messaged when a date is shown. To announce it, send a circular and link it to the date.
- Show to parents · Show {n} dates to parents · {n} dates are now shown to parents. · {n} was already there.
- Every Flow 6 date is shown to parents. · The Flow 6 calendar has no holidays or events in this year yet. · Open Academic years

## Built (2026-10-23)
`CalendarSourcesDrawer.tsx` (styles `calendarDrawer.module.css`). It reads every Flow 6 row of the year once and filters by Not shown / Shown / All, Holidays / Events / Both and the search box in the page (the flags and counts come from the server). `?panel=flow6&row=<key>` opens at that row, scrolls to it and ticks it when it can be shown. Select all not shown, Clear selection, "{n} selected", Applies to (all classes or a pick), one `publish-sources` call; the result message and "{n} was already there." are toasts. The button is disabled with a visible line for an Upcoming year and for more than 200 rows. Gap: a source row carries no "cancelled" flag, so a cancelled copy looks like a hidden one and the server answer ("already there") tells the story. Not checked in a browser.
