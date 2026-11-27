# A1. Circulars (the list of what the school sent)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 1, 3.2, R1, R19, R43, screen a1) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, cards on a phone, a table from a wide container.

Role: **Principal, Vice Principal, Administrative Officer, Coordinator** (a Coordinator sees the circulars of own scope and own sends, the server decides) send and read. **Trustees** (Owner, Full access, Approver, View only) read every school's list and cannot send. A **teacher** who opens this route sees only own circulars (`own` true) and the page says so; the teacher's own screen is A6.

Route: `/schools/:schoolId/circulars?kind=&status=&classId=&q=&page=` (menu: **Circulars and notices**, `/school/circulars` redirects to the active school). Every filter lives in the URL so a link or a reload keeps it.

## Purpose
Show the school what it has sent, how many families each circular reached and how many read it, what waits for approval, and take the person to one circular or to the composer.

## Entry and exit
- Comes from: the menu, the Home cards (Waiting for approval, Unread rate), the success of a send, the breadcrumb of A3.
- Goes to: A2 (**New circular**), A3 (a row), the Approvals inbox (the Waiting for approval tile when it is not zero).

## Fields and content
- Title **Circulars** (own list: **My circulars**), subtitle "Everything the school has sent to parents and staff, and who has read it."
- **Tiles** (from `tiles`): **Sent this term** (number), **Average read rate** (percent after 24 hours, or a dash with "No circular is older than 24 hours yet." when `null`), **Waiting for approval** (number; with the number above zero it is a link to Approvals).
- **Filters** (one card): **Kind** (All kinds, Circular, Poll, Consent form), **Status** (All statuses, Awaiting approval, Sent, Returned, Withdrawn, Cancelled), **Class** (All classes and the classes the caller may use, from the audience options; hidden when the options are not available), **Search** (title or number; waits 300 ms after the last key). A **Clear filters** button appears while any filter is on. Changing a filter goes back to page 1.
- **Rows**, newest first (a table from a wide container, a card each below):
  - **Date and time**: "20 Oct 2026, 2:30 pm".
  - **Title** (a link to A3) with the number "CIR/26/0004" under it.
  - **Audience**: the `audienceLabel` and "412 families" (staff audience: "58 staff").
  - **Sender**: name and role.
  - **Channels**: one icon per channel with its name as text for a screen reader (App, WhatsApp, SMS, Email).
  - **Read**: a bar and the percent "77%", with "318 read" as text; a dash when `readPercent` is `null` (never sent or nobody in the audience).
  - **Status**: a chip with the status text (Sent, Awaiting approval, Returned, Withdrawn, Cancelled), plus **Emergency** (danger) and **Urgent** (warning) chips. Text always, never colour alone.
- **Paging**: **Previous** and **Next** with "Page 2 of 5 · 48 circulars"; a button at an end is disabled.
- **New circular** (primary, last in the header): a link to A2 when `can.send`. Otherwise it stays on screen disabled with the `sendReason` as a visible line under the header ("Trustees can read circulars but cannot send them.").

## Rules and validation
- The list is read only. Nothing is saved here.
- The page never decides who may send: `can.send` and `sendReason` come from the server (R1, R26).
- A teacher gets own circulars only (`own`). A Trustee reads the list of the school they opened.
- A Withdrawn circular stays in the list with its chip (R8). A circular is never deleted here.
- Average read rate is measured at 24 hours after sending (R19); it is not a live figure.

## States to build
Loading skeleton (tiles and rows); error with **Try again**; refresh error above the list when old data is on screen; denied (403: "You do not have access to circulars."); nothing sent yet (`total` 0 and no filter: "No circular has been sent yet." with **New circular** when allowed); no result (filter on: "No circular matches." with **Clear filters**); list; fetching (list dims, `aria-busy`); a page past the end after a filter change goes back to page 1; 375 / 768 / 1440 / 1920, Light and Dark.

## Locked fields
**New circular** is disabled with its reason when the caller may not send. Filters are always editable.

## Responsive
375: tiles one per row, filters one column, a card per circular with the read bar full width, buttons 44 px high. 768: tiles three across, filters two columns, cards in two columns. 1440 and 1920: the table appears when the list container is 960 px or wider, content capped at the content maximum. No horizontal page scroll at any width.

## Accessibility
One `h1`; tiles are a list; the filter card is a `form` role group named "Filter circulars"; the table has a caption; the card list has an accessible name; each title link has a real href; chips and the read percent are text; the pager buttons say "Previous page" and "Next page"; the list has `aria-busy` while it refreshes; errors use `role="alert"`.

## Downstream
Nothing is written here.

## Exact copy
- Circulars · My circulars · New circular · Sent this term · Average read rate · Waiting for approval
- Kind · Status · Class · Search · All kinds · All statuses · All classes · Clear filters
- Date and time · Title · Audience · Sender · Channels · Read · Status
- No circular has been sent yet. · No circular matches. · You do not have access to circulars.
- Previous page · Next page · Page 2 of 5
