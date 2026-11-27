# A5. Could not deliver

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 4 R16 and R17, 6, 11 screen a5, 12) | Part: **14a-1** | Surface: responsive web. Route `/schools/:schoolId/communication/undelivered` (menu "Could not deliver", `/school/undelivered`).

Who sees it: the Administrative Officer and the Principal. Other roles are refused by the server and see its message ("You cannot see this page.").

## Purpose
List the families no message could reach, so the office can correct the mobile number in Flow 9 and the next circular goes through.

## Entry and exit
Entry from the menu, from the Home card **Could not deliver**, or from a circular's detail with `?circularId=` (the page opens with that circular chosen). Each row has **Fix number**, which opens the Flow 9 page given by the server (`fixHref`). Exit by the menu or the back button.

## Content
- Summary line (from the server, in a card at the top): "6 families could not be reached. Please check their mobile numbers." With a filter on, a second line "Showing 2 of 6." The summary is never edited by the page.
- Filters (one row, wraps): **Circular** (All circulars, then each circular that appears in the list), **Reason** (All reasons, No mobile number, Not receiving messages, Every message failed). **Clear filters** shows only while a filter is set. Filters work on the loaded list; nothing is sent to the server for them.
- Button **Download CSV** (builds the file in the browser from the rows shown after the filters; disabled when there are none). File name `could-not-deliver-{date}.csv`. Columns: Family, Guardian, Relation, Mobile, Reason, Circular. A cell that starts like a formula is kept as text. The mobile is exactly what the server gave (the full number for the office); the page never reformats or unmasks it.
- Table (wide container) or cards (narrow): Family (student labels, e.g. "Aarav 7-B, Diya 9-A"), Guardian (name and relation), Mobile (a dash with "No number" when empty), Reason (the server's `reasonText` with a badge: No mobile number, Not receiving messages, Every message failed), Circular (title, or "Not tied to a circular"), and the **Fix number** link. The link carries the family in its accessible name ("Fix number for Aarav 7-B, Diya 9-A").

## Rules and validation
- Read only: the page changes nothing; the fix happens in Flow 9. When the office comes back after fixing a number the list reloads (the Circulars and Communication tags refresh it).
- A family appears once per guardian row the server sends; the page does not merge or hide rows.
- A circular id in the address that is not in the list is ignored (All circulars).

## States to build
Loading skeleton; error with Try again; refusal for a role without access (no retry); empty "Every family can be reached." with one line "No message has failed for any family."; no match for the filters ("No families match these filters." with Clear filters); reading with a filter; downloading (the file is made at once, a toast says "Downloaded {n} rows"); Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
The Administrative Officer and the Principal see everything. No other role has the page; the server's `NOT_ALLOWED` message is shown.

## Responsive
Cards (one column, two from 640) below a container width of 960, a table above it, the same switch as Absent alerts. The filter boxes stack on a phone and sit in a row from 640. Buttons are at least 44 px high on a phone.

## Accessibility
Filters are real selects with labels; the table has a caption; the count of rows shown is in a polite live region; the Fix number links are real links with the family in their name; the reason is text in a badge, never colour alone.

## Downstream
Flow 9 guardian correction (target of `fixHref`); the Home card **Could not deliver** counts the same list.

## Exact copy
- Could not deliver · Families that no message could reach. Check their mobile numbers and correct them.
- Every family can be reached.
- No families match these filters. · Clear filters
- Download CSV · Fix number · No number · Not tied to a circular
- No mobile number · Not receiving messages · Every message failed
