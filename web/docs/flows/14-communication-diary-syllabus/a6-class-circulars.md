# A6. Class circulars (the teacher's own circulars)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 1, R1, R21 to R25, D11, screen a6) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, phone first for the teacher.

Role: **Teacher** (class teacher or teacher of a division). Any other role that opens the route sees its own circulars only (the server returns `own`). The teacher can never see other people's circulars here.

Route: `/schools/:schoolId/my-circulars?status=&page=` (menu: Teacher **Class circulars**, `/school/my-circulars` redirects to the active school).

## Purpose
Let a teacher write a circular to the parents of an own division, see what happened to each one (waiting for approval, sent and how many read it, returned, cancelled) and fix a returned one.

## Entry and exit
- Comes from: the menu, the Home card Awaiting approval.
- Goes to: A2 (**Write a circular**, **Edit and send again**), A3 (a card).

## Fields and content
- Title **Class circulars**, subtitle "Write to the parents of your classes. An approver reads it before parents do."
- **Write a circular** (primary, in the header): a link to A2, which offers the teacher's own divisions only. When `can.send` is false it stays disabled with the `sendReason` as a visible line ("You are not a class teacher or a teacher of a division yet.").
- **Status tabs**: **All**, **Awaiting approval**, **Sent**, **Returned**. The tab sets the `status` filter on the server (so paging stays right); Cancelled and Withdrawn circulars show under **All**.
- **Cards**, newest first, each with:
  - Title (link to A3), number, date and time, audience "7-B parents · 38 families".
  - A status tag as text: **Awaiting approval**, **Sent**, **Returned**, **Cancelled**, **Withdrawn**.
  - Sent: the read bar and "318 of 412 read (77%)"; Awaiting approval: "Waiting for approval. Parents do not see it yet."; Returned: "Returned by the approver. Open it to see why." with **Edit and send again**; Cancelled: "Drawn back. Nothing was sent."
- **Paging**: **Previous page** and **Next page** with "Page 1 of 2".

## Rules and validation
- Read only list. The composer (A2) holds the checks.
- Teachers write kind Circular only, to own divisions only, and send for approval when the rule is on (R21, R22, D11); with approval off the button in A2 reads **Send** (R24).
- A teacher sees the delivery numbers of own circulars, never a mobile number (R21).

## States to build
Loading skeleton; error with **Try again**; refresh error above the list; nothing written yet ("You have not written a circular yet." with **Write a circular** when allowed); empty tab ("Nothing here." with the tab name: "No circular is waiting for approval."); list; fetching (dims); 375 / 768 / 1440 / 1920, Light and Dark.

## Locked fields
**Write a circular** disabled with its reason when the teacher has no division. Nothing else is editable here.

## Responsive
375: one card per row, buttons 44 px high and full width. 768: two cards across. 1440 and 1920: three across, content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; the tabs follow the kit pattern; the cards are a list with a name; the tag is text; the read bar has a text equivalent; the pager buttons have labels.

## Downstream
Nothing is written here.

## Exact copy
- Class circulars · Write a circular · All · Awaiting approval · Sent · Returned · Cancelled
- You have not written a circular yet. · No circular is waiting for approval.
- Waiting for approval. Parents do not see it yet. · Returned by the approver. Open it to see why. · Edit and send again · Drawn back. Nothing was sent.
