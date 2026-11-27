# A8. Staff notices

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.6, 4 R18, 11 screen a8, 12) | Part: **14a-1** | Surface: responsive web. Route `/schools/:schoolId/notices` (menu "Notices", `/school/notices`).

Who sees it: every staff role, teachers included (the menu item sits under Today). Parents and students never see a staff notice.

## Purpose
Read the notices the Principal and the office send to staff, and mark them read just by opening them. The sender sees "Read by 41 of 58" on the circular detail (a3).

## Entry and exit
Entry from the menu or the Home card **Notices (n)**. Opening a notice shows it in place; there is no second page.

## Content
- Header: "Notices", subtitle "Notices from the Principal and the office." and, when there are unread ones, a line "3 unread".
- A list, newest first. Each notice is a card with a heading button: **title**, sender ("Anil Kumar, Principal"), date and time, number (`CIR/26/0004`). Unread: a filled dot plus the visible word "Unread" before the title (never colour alone), and a bold title. Tags: **Emergency** (red badge with an alert icon) and the server's `tag` (for example **Withdrawn**, warning badge).
- Closed notice: a two-line start of the text (plain text, line breaks kept). Open notice: the whole text, then **Attachments** as a list of names and sizes ("Fire drill plan.pdf, 240 KB"). The demo keeps names and sizes only, so there is no download.
- Opening an unread notice calls the read endpoint once; the dot and the count update when the server answers. Opening a read notice, or closing one, calls nothing. Opening a Withdrawn notice still marks it read.

## Rules and validation
- A notice is never edited or deleted here. A withdrawn one stays in the list with its tag.
- Text is shown as text: no HTML, links are not made clickable.
- A failed "mark as read" shows a toast with the server message and the notice stays unread; opening it again tries again.
- A staff member with no app login cannot read notices (shared number, Flow 5); they have no page, so nothing is built for them here.

## States to build
Loading skeleton; error with Try again; empty "No notices yet." with "Notices from the Principal and the office appear here."; unread and read cards; open and closed; Emergency; Withdrawn; marking as read (the card keeps its place, no jump); read error toast; Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
None: every staff role sees only the notices addressed to them. Roles that send (Principal, Vice Principal, Administrative Officer) also get a link under the header, **Open circulars and notices**, to the circulars list (a1).

## Responsive
One column at every width; the content is capped at the reading width (`--size-content-max`) and centred on large screens. The heading button is the whole top of the card (44 px high or more on a phone); sender and date wrap below the title on a phone and sit on one line from 640.

## Accessibility
The heading is a real button with `aria-expanded` and `aria-controls`; the unread state is in the button's text ("Unread"); the unread count is a polite live region; focus stays on the button after opening; attachments are a list.

## Downstream
The read mark feeds "Read by n of m" on the circular detail (a3), the staff read list, and the Home card **Notices (n)**.

## Exact copy
- Notices · Notices from the Principal and the office.
- No notices yet. · Notices from the Principal and the office appear here.
- Unread · Emergency · Withdrawn · Attachments
- {n} unread · Everything is read.
- We could not mark this notice as read.
