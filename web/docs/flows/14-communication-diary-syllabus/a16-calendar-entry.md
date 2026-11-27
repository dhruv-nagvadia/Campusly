# A16. Add or change a calendar entry (drawer on A15)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.7, 4 R39 to R42, 11 screen a16, 22 CR2 to CR11, CD7 to CD10, CD14, CD15, CD18) | Part: **14a-3 School calendar** | Surface: responsive web. Written before the page exists.

Drawer on A15 (`?entry=new` to add, `?entry=<entryId>` to open one), no route. File `src/features/communication/parts/CalendarEntryDrawer.tsx` (stub exists); extra parts `CalendarCancelDialog.tsx` and `CalendarLinkPicker.tsx`. Calls: `GET /communication/calendar/:eid`, `POST /communication/calendar`, `PUT /communication/calendar/:eid`, `POST .../preview`, `.../visibility`, `.../cancel`, `DELETE .../:eid`, `GET .../link-choices`.

Who sees it: every role that reads A15 opens an entry read only (all fields disabled, history visible); the **Principal, Vice Principal and Administrative Officer** add and change. The server sets `can` on the entry (`edit`, `changeDates`, `show`, `cancel`, `delete`) and `lockReason`; the drawer never works them out.

## Purpose
Add the exams, meetings, events and activities of the year, decide who sees them, and change, hide, cancel or delete them, telling parents only when a date they already know changes or is cancelled.

## Fields (add and change)
| Field | Rule | Notes |
|---|---|---|
| **Title** | required, 1 to 120 characters, trimmed; counter | "Required"; plain text |
| **Type** | Holiday, Exam, PTM, Event, Activity (radio group) | A Holiday carries the hint "This does not make the day a holiday in attendance or the timetable. Add it under Academic years for that." |
| **From** and **To** | dates inside the academic year; To not before From; To fills in with From for a one-day entry | "Pick a date", "The end date cannot be before the start", "These dates are outside 2026-27." (`DATES_OUTSIDE_YEAR`) |
| **Applies to** | **All classes** (default) or pick classes (checkbox list of `classes`) | helper "Parents of these classes see it." |
| **Show to parents** | switch; default off for a new entry | disabled with the reason when the year is not Current ("Parents see the calendar of the current year only.") |
| **Note** | 0 to 300 characters, plain text; counter | helper "Put the time or place here, for example 10:00 to 13:00 in the classrooms." |
| **Link a circular** | picker of sent circulars, polls and consent forms of the year with no entry (`link-choices?kind=circular`); **Remove link** | helper "Parents can open the circular from the calendar. Link a poll or consent form to collect answers." |
| **Remind parents the day before** | switch; offered for Exam, PTM, Event, Activity; default off | helper "One message at 4:00 pm the day before." (not shown for a Holiday) |
| **Repeat** (add only, one-day Event or Activity) | None, Every week, Every month; **Until** date | "A series can have at most 52 dates." (`REPEAT_TOO_MANY`), "Only a one-day Event or Activity can repeat." (`REPEAT_NOT_ALLOWED`); the line "This makes 8 entries." |

**Who will be told** (the preview line, shown under the fields and before **Save**, **Cancel entry** and **Hide**): for a change of dates of an entry parents can see: "Parents of 3 classes will be told: moves from 12 Oct to 14 Oct." with "412 families, up to 598 messages" and the credit warning of the preview; when the WhatsApp copies would wait for the quiet hours: "WhatsApp and SMS wait until 7:00 am."; for everything else: "Parents are not told." with the reason ("A new entry is silent. Link a circular to announce it."). The line is asked from `POST .../preview` 300 ms after the dates or classes change and is never a reason to block saving.

## Buttons
- **Save** (add: "Add to the calendar"): primary. A series says "Add 8 entries". A saved change with `told` shows the server message in a toast ("Saved. 412 families in 3 classes were told about the new date.").
- **Show to parents / Hide from parents**: a switch inside the drawer for an existing entry; Hide asks "Hide this entry from parents? Hiding does not tell parents. To tell them it is off, cancel it instead." **Hide** / **Keep it shown**. For a series entry the choice **This date only / This and the later dates** (`scope`).
- **Cancel entry** (`can.cancel`): opens the dialog "Cancel {title}?" with a required **Reason** (5 to 300 characters; "Give a reason of at least 5 characters."), the preview line ("Parents of 3 classes will be told: cancelled."), and for a Flow 6 copy the line "This only changes what parents see. The day stays a holiday in attendance and the timetable. To open school on that day, remove the holiday under Academic years."; buttons **Keep it** and **Cancel entry** (danger). A series entry offers the scope choice. The result is the server message; the drawer shows the entry as Cancelled.
- **Delete** (`can.delete`, an own entry that was never shown to parents): confirmation "Delete this entry? It cannot be undone." **Delete** (danger) / **Keep it**; a series entry offers the scope. When parents saw it the button is drawn disabled with "This entry was shown to parents. Cancel it instead so they are told." A Flow 6 copy has no Delete: "A Flow 6 date cannot be deleted here. Hide or cancel it."

## What a copy of a Flow 6 date shows (Locked fields)
Title, type and dates are disabled with `lockReason` ("Dates come from the Flow 6 holiday list. Change them under Academic years.") and the source line ("From the Flow 6 holiday list: Dussehra, 20 Oct 2026"). Classes, Show to parents, Note, Link and Remind stay editable. An entry fed by a later flow (exam, PTM) shows "Dates come from the exam date sheet." and is locked the same way. A **cancelled** entry is read only with its reason ("Cancelled on 20 Oct 2026 by Anil Kumar: the ground is not ready."). An entry whose dates are over cannot change dates ("This entry is over. Its dates cannot be changed.").

## Other content
- **Header**: "Add to the calendar" / the entry title; chips for type, **Shown to parents / Not shown to parents**, **Cancelled**, the source, "3 of 8" for a series (and the line "Changes apply to this date only.").
- **History** (`CalendarEntryDetailDto.history`, newest first): "Created.", "Shown to parents.", "Moved from 12 Oct to 14 Oct. 412 families told.", "Cancelled: the ground is not ready.", "Removed from the school holiday list." with who and when ("System" for the Flow 6 hook).
- **Series dates**: a short list of the other dates of the series with their state.
- **Linked circular**: its number, title, kind and tag, as a link to A3 (or to the results page for a poll or consent form).

## Rules and validation
- Validation per field as above; the server's `fields` go on the same fields (`applyFieldErrors`); `ENTRY_CHANGED` (409: "Someone changed this entry. The latest version is shown.") re-reads the entry and keeps what the person typed above the form; `LINK_TAKEN` on the link field ("This circular is already linked to another entry."); `DATE_PASSED` on From ("The new date has passed."); `SOURCE_LOCKED`, `ENTRY_CANCELLED`, `YEAR_CLOSED` as a banner; `ENTRY_LIMIT` ("This year already has 500 entries.").
- Moving the dates of an entry that parents can see tells them; every other change tells nobody (CR6).
- A write carries `clientRequestId`; a double click saves once.
- Leave guard: closing the drawer with unsaved changes asks "Discard your changes?".

## States to build
Loading the entry; error with **Try again**; not found ("This entry was not found." with **Close**); read only (every field disabled, `readOnlyReason` as a line); add; change; changing dates of a shown entry (the preview line, the credit warning, the quiet-hours line); series add; copy of a Flow 6 date; fed entry; cancelled; over; submitting (drawer locked, button `loading`); field errors; conflict (`ENTRY_CHANGED`); cancel and delete dialogs with their errors; success toasts; Light and Dark; 375 / 768 / 1440 / 1920.

## Responsive
375: the drawer is full width, one column, the footer pinned with **Save** full width at 44 px, the class checklist in one column, dialogs are bottom sheets. 768 and up: the drawer is 480 px wide (the `Drawer` default); one column at every width. No horizontal scroll.

## Accessibility
Labels on every field; the type is a `radiogroup`; the switches are labelled ("Show to parents", "Remind parents the day before"); errors are linked with `aria-describedby`; the preview line is a polite live region; dialogs trap focus, close with Esc and return focus to the button that opened them; the drawer title is the heading and focus starts on the title field when adding.

## Downstream
Creates, changes, shows, hides, cancels and deletes `calendarEntries`; sends the messages of CR6, CR7 and CR9 through the delivery engine; writes `logEvent`. A15, A15b, A17, the Circulars detail (the link) and the credits refresh.

## Exact copy
- Add to the calendar · Calendar entry · Title · Type · From · To · Applies to · All classes · Show to parents · Note · Link a circular · Remove link · Remind parents the day before · Repeat · Until
- Parents of {n} classes will be told: moves from {old} to {new}. · Parents are not told. · WhatsApp and SMS wait until {time}.
- Hide this entry from parents? · Hiding does not tell parents. To tell them it is off, cancel it instead. · Hide · Keep it shown
- Cancel entry · Cancel {title}? · Reason · Keep it · This date only · This and the later dates
- Delete this entry? It cannot be undone. · Delete · This entry was shown to parents. Cancel it instead so they are told.
- This does not make the day a holiday in attendance or the timetable. Add it under Academic years for that.
- Dates come from the Flow 6 holiday list. Change them under Academic years. · This entry is over. Its dates cannot be changed.
- Someone changed this entry. The latest version is shown. · This circular is already linked to another entry. · This entry was not found.

## Built (2026-10-23)
`CalendarEntryDrawer.tsx` (loads the entry, not-found and retry states) and `CalendarEntryBody.tsx` (the form), with `CalendarEntryDialogs.tsx` (Cancel entry, Show or Hide, Delete, Discard your changes?), `CalendarLinkPicker.tsx`, `CalendarPreviewLine.tsx` and the pure `calendarEntryForm.ts` (draft, checks, request bodies, series count). The "who will be told" line is asked from the preview call 300 ms after the dates or classes of an existing entry change; a new entry shows the fixed "Parents are not told." line. The Show to parents switch of an existing entry is its own call (it asks first, and which dates for a series) and is not part of Save; Save sends the value the server holds. `ENTRY_CHANGED` re-reads the entry, shows the warning and keeps what was typed; the next Save uses the new version. Locked fields (Flow 6 copy, feed, over) are disabled with `lockReason`; a cancelled entry is read only with its cancel line. Cancel entry is disabled while there are unsaved changes (with a line saying so). Not checked in a browser; no UI test (the mock handler had not landed).
