# A16. Invigilation duties

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 22 "Contract and routes as written (15a-3)") | Part: **15a-3** | Surface: responsive web. **Contract written 2026-10-24, not built yet.**

| Page | Route |
|---|---|
| **A16** | `/schools/:schoolId/exams/duties?exam=&date=&dialog=generate|assign|add|publish&duty=&sitting=&room=` (menu `/school/exam-duties`) |

Who sees it: Principal, Vice Principal and the exam cell inside scope make duties, assign by hand and publish. Coordinator, Section Head, named members outside scope and the Administrative Officer read and print. A teacher sees only the own duties on A17.

## Purpose
Give every room of every sitting its invigilators, fairly, without a teacher in a room where they teach, on leave or in two rooms at once; see what is unfilled and fix it; then tell the teachers.

## Content, top to bottom
1. Header "Invigilation duties" with the exam picker and buttons **Make duties**, **Publish**, **Roster** and **Export CSV** (A18 and CSV), **Seating plan** (A15).
2. Date tabs with the number of sittings and a red count of unfilled duties.
3. Summary tiles: Duties needed, Assigned, Unfilled, Not published.
4. Banners: the read-only reason, "This sitting is over. Duties cannot change.", "Rooms come from the seating plan" or "No seating plan yet: rooms are the own classrooms of the divisions.", why Publish is disabled ("There is nothing new to publish.").
5. A card per sitting: date, time, classes, a row per room (name, classes, students) with its invigilators; each duty shows the person and designation, a tag Draft or Published, a red **Unfilled** chip, conflict chips (teaches a class in this room, double booked, on leave, room closed, room not in the plan), "Earlier: Room 7-A" after a change of a published duty, and the buttons **Assign**, **Remove**. Reserves are listed under the rooms; **Add invigilator** and **Add reserve**.
6. Card **Duties per teacher**: name, designation, count, days, with the line "Most duties for one teacher: 3. Fewest: 2.".
7. Card **Conflicts**: every conflict of the exam in one list with the place and the sentence.
8. Card **History**: made, replaced ("Replaced Isha Menon by Dev Patel in Room 7-B on 2 Nov"), published, fell empty ("Dev Patel is on leave"), with who and when.

## Dialogs
- **Make duties**: all sittings or chosen ones, **Fill** (keep what is assigned, fill the gaps) or **Make them all again** (replaces everything; asks to confirm once any is published), reserves per sitting (0 to 3, default 1). The result line says how many duties were made, how many are unfilled and the spread.
- **Assign**: the people for the slot with their count in the exam, the day's load and every conflict; free people first, a person on leave is shown but cannot be chosen, a person with a warning asks "Check this duty before you confirm" and lists the warnings, then **Assign anyway**. A choice **Leave unfilled**.
- **Publish**: counts of duties and teachers, the line about unfilled duties ("3 duties are still unfilled. Publish anyway.") and what the teachers get; "Their other periods appear on the proxy board as On duty."

## Rules and validation
- A room has 1 to 4 invigilators (Exam settings) and a sitting 0 to 3 reserves; a room keeps at least one invigilator.
- Automatic choice: teachers only (unless Exam settings allow non-teaching staff); never the Principal, Vice Principal, Coordinator or Section Head; never a teacher of a class seated in the room; never someone on leave or on duty; never two overlapping duties; fewest duties first.
- Changes to a published duty tell the teacher at once; drafts tell nobody.
- A teacher who goes on leave after the assignment makes the duty Unfilled at the next read and the exam cell is told.
- Publishing makes the On duty entries of the proxy board (Flow 13e) for invigilators; a reserve makes none.
- Sending a request twice does the same once.

## States to build
Loading; error with Try again; no access; no exam with dated papers; no sittings; no plan (rooms from classrooms); no room at all; nothing made yet; all assigned; unfilled; conflicts; published; sitting over; read only (role, Closed year, frozen school); dialogs with warnings and failures; saving busy; saved toast; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: sitting cards in one column, each room as its own block, dialogs full width. 768: two columns. 1024 and up: sitting cards beside the counts card. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour (Unfilled is a word as well as red); errors use `role="alert"`; light and dark follow the tokens.

## As built (UI, 2026-10-24)
- Files: `pages/DutyRosterPage.tsx`, parts `DutySittingCard`, `DutyRow`, `DutyCounts`, `CandidatePicker`, `AssignDutyDialog` (Assign, Change and Add in one dialog), `GenerateDutiesDialog`, `PublishDutiesDialog`, `RemoveDutyDialog`; css `duties.module.css`.
- Address: `?exam=&date=&dialog=generate|assign|add|publish&duty=&sitting=&room=`. `add` with a `room` adds an invigilator to that room, without `room` a reserve. Remove asks in a small dialog (kept in the page, not in the address).
- Date tabs: **All dates** first, then each date; the number on a date is the unfilled duties of that date (a line under the tabs says so). Choosing a date asks the server for that date only.
- A duty row shows the person and designation or the red word **Unfilled**, Draft or Published, "On proxy board" when a Flow 13e entry exists, the conflicts as "Check" or "Problem" with the sentence, and "Earlier: ..." after a change. Remove is closed with "A room keeps at least one invigilator." for the last invigilator of a room (unless its room is flagged as dropped).
- Assign: free people first, a person who cannot be chosen is shown with the reason and cannot be picked, a person with a warning asks "Check this duty before you confirm" with the sentences and the button becomes **Assign anyway** (the same list also comes from a 409 `DUTY_WARNINGS`). **Leave unfilled** is a choice.
- Make duties: all sittings that are not over or a chosen few, Fill or Make them all again, reserves 0 to 3; "again" on published duties needs a tick. The result (made, filled, kept, unfilled, teachers, spread, warnings) stays in the dialog until Done.
- Publish: whole exam or one date, the number of duties and teachers, an example of the message, "Their other periods appear on the proxy board as On duty.", and a tick "Publish with unfilled duties" while any duty is unfilled. The button is closed with "There is nothing new to publish." when nothing is new.
- Readers (`readOnlyReason` is the role sentence) get no row buttons; the header buttons stay disabled with the reason. From 1024 the sitting cards sit beside the cards Duties per teacher, Conflicts and History.
