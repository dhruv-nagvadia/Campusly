# C1. Syllabus planner (with the start modal c3 and the template picker c5)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.2, 4 R1 to R8, 11 screens c1, c3, c5, 18) | Part: **14c-1** | Surface: responsive web. Route `/schools/:schoolId/syllabus/planner` (menu: the leaders' Daily item "Syllabus and lesson plans", `/school/syllabus/planner`). c3 and c5 are modals, not routes.

Who sees it: Coordinator and Section Head (classes of their scope), Vice Principal and Principal (all classes), read only for a Trustee who opens the school. The Administrative Officer gets the server's refusal (brief Q10 default: no). Teachers do not get this page (their entry is `/syllabus/dates`).

## Purpose
One list of every class and subject of the Current year with the state of its syllabus: No syllabus, Draft or Published, what it holds, where it came from, and which divisions have a teacher and dates. From here a leader starts a syllabus, opens the editor, or goes to the dates of a division.

## Entry and exit
Entry from the menu. A row opens the editor (c2) or the start modal (c3). A division chip opens the planned dates (c6, UI B). Links in the header: **Syllabus settings** (c13) and, when requests wait, **Date-change requests** (`/syllabus/requests`).

## Content
- Header: "Syllabus planner", subtitle "Build and publish the syllabus of every class and subject." Under it: the year ("2026-27") with its status badge, and the server's `scopeLine` ("Your scope: Classes 6 to 8") for a Coordinator or Section Head.
- Alerts: `readOnlyReason` of the planner (closed year, Trustee) as an info alert. When `pendingRequests` is above 0: a line with a link, "2 date-change requests are waiting."
- **Tiles** (from `tiles`): No syllabus, Draft, Published (counts of subjects in scope).
- **Filters**: Class group, Class, Status (No syllabus, Draft, Published) in the address bar (`?group=&classId=&status=`); **Clear filters** when any is set. Filtering is done on the page from the one answer, so the tiles always count the whole scope.
- **One card per class**: title "Class 7" with the board ("CBSE"). Inside, one row per subject:
  - Subject name, with the stream in brackets for Classes 11 and 12 ("Physics (Science)").
  - Status chip: **No syllabus** (neutral), **Draft** (warning), **Published** (success). The word is always in the chip.
  - Counts "3 units, 12 chapters, 38 topics" for a Draft or Published syllabus; "Nothing started." for No syllabus.
  - Source line: "Typed in by hand", "Imported from {file}", "Board template: {title}", "Copied from {source}" (the server's `sourceName`).
  - **Divisions** (Published only): a chip per division, "7-A", with the teacher ("Isha Menon") or **No teacher allotted** (warning text with an icon), plus "No dates yet" or a lock icon with "Locked" where the server says so. A chip is a link to the dates of that division and subject. A Draft shows "Teachers see this after you publish."
  - Action: **Open** (Draft or Published) or **Start** (No syllabus). When the person may not (`can.open` or `can.start` false), the button is disabled and `readOnlyReason` shows under the row ("This class is outside your section.").

## Start a syllabus (c3, modal)
Title "Start the syllabus of Class 7 Mathematics". Four choices in a radio group; each has a helper line, and a choice that cannot be used is disabled with its reason:
| Choice | Helper | Becomes | Disabled when |
|---|---|---|---|
| Add by hand | "Start with an empty Draft and type the units, chapters and topics." | **Start** creates an empty Draft and opens the editor | never |
| Import from Excel | "Upload the school's own sheet. You see a check before anything is saved." | **Continue** opens the import page (c4) for this class, stream and subject | never |
| Use a board template | "A starter list for the board, class and subject. You can change everything." | **Continue** opens the template picker (c5) | The server says none ("No board template for CBSE Class 7 Mathematics yet.") |
| Copy from another year or class | "Copy the units, chapters and topics of a syllabus the school already has." | A list of sources with counts: **Copy and start** | None to copy ("There is no earlier syllabus to copy.") |
The copy list shows, for each source, the year, class, stream, subject, status and "12 chapters, 38 topics"; the one of the same class and subject in the earlier year is first and selected ("Same class and subject, last year"). A line under the list: "{n} dropped chapters are not copied." when it applies. Copy never carries dates or ticks.

## Board template picker (c5, modal)
A list of Active templates for the board, class and subject: title, edition ("2026-27"), counts, and the source note ("Starter list. Confirm with a school before launch."). One is selected. **Preview** reads the template (`getBoardTemplate`) and shows its units, chapters and topics as an indented read-only list (no dates, no ids). **Use this template** creates a Draft (`source: template`) and opens the editor. **Back** returns to the four choices.

## Rules and validation
- A syllabus exists once per year, class, stream and subject (R1). If someone else started it a moment ago, the server answers `SYLLABUS_EXISTS` and the modal says "A syllabus for this subject was just started. Open it." with an **Open** button.
- Start is refused in a closed year (`YEAR_CLOSED`) and outside the person's scope (`OUT_OF_SCOPE`): the server's text is shown in the modal.
- Every start sends a `clientRequestId`, so a double click makes one Draft.
- Copy and template make a Draft only; nothing is published, nobody is told.

## States to build
Loading skeleton; error with Try again (a failed refresh keeps the old list with a small error alert); no class in scope (empty, with the server's reason); filters with no match (Clear filters); closed year and Trustee (read only, buttons disabled with the reason); start modal: loading the options, templates and copy sources each loading separately, no template, no source, submitting, server error inside the modal, `SYLLABUS_EXISTS`; template picker: loading, none, preview loading, preview error; Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal, Vice Principal | all classes | start, open, change |
| Coordinator, Section Head | classes of the scope (the server limits the list) | start, open and change inside the scope |
| Trustee | read only | open (read), cannot start |
| Administrative Officer and others | the server's refusal in an error box with Try again | nothing |
Outside the scope a row can still be shown with the reason; it is the server that decides `can`.

## Responsive
Phone: one column; each subject is a card block (name and chip, counts, source, division chips, buttons full width, 44 px). Tablet: filters two per row, subject blocks stay one column. Desktop and large: a subject row is a four-part row (name and chip, counts and source, divisions, actions). Division chips wrap. Modals fill the width on a phone.

## Accessibility
Filters are in a `role="search"` form; each class card has a heading; the status chip carries text; disabled buttons keep the reason in text under the row (not only in a tooltip); the radio group has a legend and each radio its helper; focus moves into the modal and back to the button that opened it; the copy list is a radio group.

## Downstream
Editor (c2) and import (c4) open from here; the planned dates pages (c6) open from the division chips; the progress pages (14c-2) will read the same classes.

## Exact copy
- Syllabus planner · Build and publish the syllabus of every class and subject.
- No syllabus · Draft · Published · Nothing started. · No teacher allotted · Teachers see this after you publish.
- No class to show. · No subject matches. · Clear filters
- Start a syllabus · Add by hand · Import from Excel · Use a board template · Copy from another year or class
- No board template for CBSE Class 7 Mathematics yet. · There is no earlier syllabus to copy.
- {n} dropped chapters are not copied.
- Draft started with 12 chapters. (the server's message, shown as a toast)
