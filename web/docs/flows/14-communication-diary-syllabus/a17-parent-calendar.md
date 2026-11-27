# A17. Parent: Calendar

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.7, 4 R39 to R41, 11 screen a17, 22 CR4, CR11 to CR13, CD6, CD17) | Part: **14a-3 School calendar** | Surface: responsive web, phone first.

Role: **Parent** (the Parent workspace; guardian found by mobile number). One calendar for the family: entries are for the classes of the children, and a child's name is added when it matters.

Route: `/parent/calendar?month=<yyyy-mm>&child=<studentId>`. Menu: Parent **Calendar** (under Family) and the **Calendar** tab of the Messages strip (`MessagesTabs` with `current="calendar"`). API: `GET /parent/calendar?month=&childId=` (`ParentSchoolCalendarDto`). File `src/features/parentMessages/pages/ParentCalendarPage.tsx` (stub exists), parts in `src/features/parentMessages/parts/`.

## Purpose
Let a parent see the school's dates for their children's classes: holidays, exams, meetings, events and activities that the office has shown, the days the school is closed, what has moved or been cancelled, and the closing dates of polls and consent forms they still have to answer.

## Entry and exit
- Comes from: the menu item **Calendar**, the Messages strip, the link "Open in the calendar" on a circular (A10), a WhatsApp or SMS about a change ("Open the app to see the calendar").
- Goes to: the linked circular (A10, with the answer block for a poll or consent form) and the deadline's circular; back to Circulars by the strip.

## Content, top to bottom
1. **Header**: "Calendar", subtitle "Holidays, exams, meetings and events for your children's classes." and the strip of tabs (Circulars, Chat, **Calendar** current; each is a link).
2. **Child chips** (only when the family has two or more children; `children`): **All children** and one chip per child ("Aarav", "Diya"); the chosen child narrows the month to that child's class and the all-classes entries (`?child=`). A line names the chosen child and class ("Aarav · Class 5-A").
3. **Month bar**: previous and next month (`prev`, `next`, disabled at the ends of the school year), the heading `label` ("October 2026"), **Today**; a line "School days this month: 22" (`schoolDays`) and, when `updates` is above 0, "2 dates changed in the last 14 days."
4. **Month grid** (7 columns, Sunday first): each cell shows the day number, the **closed-day kind in words** ("Weekly off", "Holiday: Dussehra" or "School closed", "No classes") and up to two item chips (the title, a type icon, the tag **Cancelled** with a strike-through, **Date changed**). A day with more items shows "+2" and opens the day sheet. Days outside the school year are dimmed. Closed days are marked in words and by a pattern, not by colour alone.
5. **List** (below the grid at every width; the only view on a phone): items grouped by date, each row one card: the title, a type chip (Holiday, Exam, PTM, Event, Activity, **Answer by** for a deadline), the dates ("20 Oct", "28 Oct to 1 Nov"), the **For Aarav** line when `forLabel` is set, the note, the tag **Date changed** with "Moved from 12 Oct to 14 Oct." or **Cancelled** with the reason for 14 days after the change, and a linked circular as a button **Open the circular** with its answer state as a chip (**Answer needed**, **Partly answered**, **Answered**, **Closed**, **Withdrawn**). A deadline row reads "Answer by 25 Oct: Annual day participation" and opens the circular.
6. **Day sheet** (dialog from a cell or a date heading): the date, the closed-day kind, and every item of that day as in 5.

## Rules and validation
- Read only; nothing is saved. Opening a linked circular from here is the same call as from the Messages list and records the read there (A10), not here.
- A parent sees only published, active entries of the classes of any child (or all classes), cancelled ones for 14 days, and the deadlines of forms of the family (CR12, CR13). Hidden entries, staff names and other classes never reach the page.
- The grid always shows the closed days (weekly offs, Flow 6 holidays, "No teaching" events) so a parent never plans a school day on a holiday; a holiday's **name** appears only when the school showed it, otherwise the cell says "School closed" (CD6).
- Class-specific entries carry the child's name only when the family has children in different classes (`forLabel`).
- The month is limited to the current school year; the Previous and Next buttons stop at its ends. A month in the address outside the year is corrected to the default month (today's month, or the first month of the year).
- The page never renders HTML: titles and notes are text.

## States to build
Loading skeleton of the grid and list; error with **Try again**; no child linked (`emptyText`: "No child is linked to this mobile number. Ask the school office."); the school has no current year ("The school has not started a school year yet."); a month with no items (the grid with its closed days and "Nothing is planned in October."); items of every type and tag (holiday, exam, PTM, event, activity, moved, cancelled, deadline with each answer state, entry with and without a circular); a child filter with nothing; refreshing (dim, `aria-busy`); a day with many items; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Nothing to edit. The Chat tab of the strip links to the parent chat (A18).

## Responsive
375: one column; the grid becomes a month strip of day numbers (a dot for a day with items, the closed-day word under it) above the list; the list cards are full width with 44 px tap areas; the day sheet is a bottom sheet; the tabs strip scrolls inside itself. 768: the full grid with one chip per cell, the list below it. 1440 and 1920: the grid with up to two chips per cell; content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; the grid is a `grid` with roving focus (arrow keys move by day, Enter opens the day sheet) and each cell is named "Tuesday 20 October 2026, Dussehra, school closed, 1 item"; the list is a `ul` named "Dates this month"; tags and states are text; the month change announces the heading politely; the day sheet traps focus and closes with Esc; errors use `role="alert"`.

## Downstream
Nothing is written here. A circular's answer made on A13 refreshes the answer chip. The date-change and cancel messages (WhatsApp, SMS) lead here.

## Role differences
Parent only. A student, staff or trustee who types the address sees "Page not found" (the same guard as the other parent pages).

## Exact copy
- Calendar · Holidays, exams, meetings and events for your children's classes.
- All children · {name} · Class {division}
- School days this month: {n} · {n} dates changed in the last 14 days. · Today
- Weekly off · Holiday: {name} · School closed · No classes
- Date changed · Moved from {old} to {new}. · Cancelled · Answer by {date} · For {names}
- Open the circular · Answer needed · Partly answered · Answered · Closed · Withdrawn
- Nothing is planned in {month}. · The school has not started a school year yet. · No child is linked to this mobile number. Ask the school office.

## Built (2026-10-23)
`ParentCalendarPage` (`src/features/parentMessages/pages/`) with parts `ParentCalendarBody`, `ParentCalendarGrid`, `ParentCalendarDaySheet`, `ParentCalendarItemCard` (`parts/`), own CSS `calendar.module.css`, pure words and rules in `src/features/communication/parentCalendarText.ts`. Hook: `useGetParentSchoolCalendarQuery` only; read only.
- **Address**: `?month=yyyy-mm&child=<studentId>&type=<type>`. A month that is not `yyyy-mm` is dropped (the server corrects a month outside the year). A child that is not of the family answers 404: the page shows "We could not find that child." with **Show all children**.
- **Type filter** (added to the screen): a **Show** select (All types, Holidays, Exams, Meetings, Events, Activities, Answer by) narrows the grid chips, the list and the day sheet; closed days stay. A filter with nothing says "Nothing of this type in {month}." with **Show all types**.
- **Coming up strip** (added to the screen): up to three dates from today on in the month shown (cancelled ones left out), above the grid.
- **Grid**: `role="grid"`, one tab stop, arrow keys, Home and End move by day, Enter or click opens the day sheet; today has an accent ring and a filled day number and is named "today" in the cell name; closed days are hatched and named; on a phone the cell is the day number, a dot and the short closed word (Off, Holiday, No classes), from 640 the full words and one chip, from 1024 two chips and "+n". A day outside the school year is dimmed and does not open.
- **Day sheet**: the shared `Modal` (a centred dialog on every width; a bottom sheet on a phone needs a new align in the kit and was not added).
- **Messages strip**: the Calendar tab of `MessagesTabs` is a link and shows as current here; the Circulars tab keeps its unread count (read from the shared circulars cache).
- **Home card "Coming up"** (new, section 22.10 said none for this part): `src/features/communication/parts/ParentCalendarHomeCard.tsx`, mounted next to `NewNotesHomeCard` in `HomePage.tsx`: the next four dates (this month, and the next month when fewer than four are left), type tag, "Date changed", "For {names}"; hidden while loading, on error, with no child and with no school year; "Nothing is planned for the next few weeks." when empty. No staff card (the contract asks for none).
- Not done: browser check at 375, 768, 1440, 1920 and Dark.
