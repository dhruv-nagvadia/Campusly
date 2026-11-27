# A15. Seating plan

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 22 "Contract and routes as written (15a-3)") | Part: **15a-3** | Surface: responsive web. **Contract written 2026-10-24, not built yet.**

| Page | Route |
|---|---|
| **A15** | `/schools/:schoolId/exams/seating?exam=&sitting=&dialog=generate|rooms|move|replace|final` (menu `/school/exam-seating`) |

Who sees it: Principal, Vice Principal and the exam cell inside scope make and change plans. Coordinator, Section Head and a named member outside scope, and the Administrative Officer, read and print. A class teacher sees the seats of the own division only and changes nothing. A subject teacher, the Trustee and every other role get "You cannot see this page." (the Trustee: "Trustees can read exams but not seating or duties.").

## Purpose
Decide in which room and at which seat every student sits each paper, without two students of one class side by side where the school mixes classes, and give the plan to the hall tickets once it is final.

## Content, top to bottom
1. Header "Seating plan" with the exam picker (the exams that have sittings; the nearest one first), the year, and buttons **Room lists**, **Door notices** (open A18), **Invigilation duties** (A16), **Export CSV**.
2. Rule line from Exam settings: "Two classes in a room (alternate rows). Each student gets a seat number. 2 invigilators in a room." with a link to Exam settings.
3. Sittings by date: a card per sitting with date and day, time, the classes and papers ("Class 7 Maths, Class 9 English"), the number of students, the plan chip (**No plan**, **Draft**, **Final**, **Needs a new plan**) and the duties chip ("3 of 12 unfilled"). Tapping a card opens it below (or full screen on a phone).
4. Tiles for the open sitting: Students, Seated, Rooms, Without a seat.
5. Banners: the draft note ("This plan is a draft. Families see a room and a seat only after it is Final."), the final note, why the plan needs a new one, "The date sheet of Class 10 is a draft. This sitting may change.", the read-only reason, "This sitting is over. It cannot change.".
6. Actions: **Make plan** (or **Make a new plan**), **Move a student**, **Replace a room**, **Make plan final**. Each disabled with the reason from the server.
7. A card per room: name, type and floor, "34 of 40 seats", the classes with roll ranges ("Class 7: roll 1 to 12, 25 to 36"), the invigilators from A16, a closed-room tag "Room not available", and the seat grid (numbers row by row, six to a row; the class shows as text and a tint, never by colour alone). Tapping a seat opens **Move a student**. On a phone the grid becomes a list of seat, roll and name.
8. Card **Without a seat** (students who joined after the plan was made) with a Seat button each.
9. Card **Log**: made, made again, moved, replaced room, final, with who and when.

## Dialogs
- **Make plan** (A15 dialog `generate`): rooms in the order they fill (a list with capacity, the divisions that own the room, "Used by Periodic Test 1 at the same time" and a disabled tick for a busy room; classrooms ticked, a lab or the hall unticked), the mix rule select (default from Exam settings), the line "96 students, 120 seats chosen". When a plan exists the dialog asks "Make a new plan? The old plan is replaced; its summary stays in the log.". A shortage shows "12 seats are short. Add rooms, or allow three classes in a room." with the two buttons.
- **Move a student**: student, room, seat (blank: first free seat). The same dialog swaps two students. A third class in a two-class room asks to confirm; on a final plan it says how many hall tickets carry a seat and that the family is told.
- **Replace a room**: from room, to room (capacity and busy shown).
- **Make plan final**: counts, "The room and seat go on the hall tickets. N families with a hall ticket are told." and the refusals in words (students without a seat, a closed room, a plan that needs a new one).

## Rules and validation
- Seats are numbered 1 to the capacity row by row, six to a row; "Room only" mode shows no seat number.
- Two classes sit in alternate rows; the same class may sit together; each division in its own room in "Each class in its own classroom".
- A seat is never above the room's capacity; a seat holds one student; a room used by another sitting at the same time cannot be chosen.
- A shortage saves nothing; the person adds rooms or allows three classes.
- Families see a room and seat only from a final plan. The date sheet's own room text is not changed.
- Sending a request twice does the same once.

## States to build
Loading; error with Try again; no access; no exam with dated papers ("No exam has dated papers yet."); exam with no sittings ("No paper has a date, a start time and an end time yet. Make the date sheet first."); sitting with no plan; Draft; Final; needs a new plan; sitting over; read only (role, Closed year, frozen school); class teacher view; students without a seat; closed room; dialogs with busy and failure states; shortage; saving busy; saved toast; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: sitting cards and room cards in one column, the seat grid as a list, dialogs full width. 768: two columns of room cards. 1024 and up: the wide layout with the sitting list beside the open sitting. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; the seat grid is keyboard reachable with arrow keys; light and dark follow the tokens.

## As built (UI, 2026-10-24)
- Files: `src/features/exams/seating/pages/SeatingPlanPage.tsx`, parts `ExamGate` (exam and year picker, shared with a16 and a18), `SittingList`, `SittingPanel`, `PlanRoomCard`, `SeatGrid`, `RoomChoiceList`, `GenerateSeatingDialog`, `MoveSeatDialog`, `ReplaceRoomDialog`, `FinalPlanDialog`; css `seating.module.css`.
- Address: `?exam=&sitting=&dialog=generate|rooms|move|replace|final` plus `student`, `room` and `seat` (they fill the Move and Replace dialogs). `rooms` opens the same dialog as `generate` (the room list is part of Make plan). Without `sitting` the first sitting that is not over is shown on desktop; on a phone the list shows first and **All sittings** brings it back.
- Layout: below 1024 the sitting list and the open sitting are one screen at a time; from 1024 they sit side by side. Room cards are one column on a phone and two from 640. The seat grid (six to a row, arrow keys, Home and End) shows from 640; a phone, "Room only" mode, the class teacher view and a role that cannot see names get the list of seat, roll and name instead.
- A class never shows by colour alone: each seat writes its division and roll, the room card lists the class with its roll ranges, and three soft tints tell the classes apart.
- Action row: hidden for a class teacher and for roles that only read (`readOnlyReason` is the role sentence); disabled with the server's reason for a person who may change plans but is blocked (closed year, sitting over). Make plan final is closed with `finalReason`, or "This plan is already final.".
- Make plan: classrooms are ticked, labs and the hall are not, a busy room cannot be ticked (its line says which exam uses it), a ticked room has up and down buttons for the fill order. A shortage shows "N seats are short." before sending; after the server's `NOT_ENOUGH_SEATS` the dialog offers **Add rooms** (ticks free rooms in list order until the seats are enough, then the person presses Make plan again) and **Allow three classes in a room** (sets the rule and tries at once). Nothing is saved on a shortage. A plan that exists sends `confirm: true` after the dialog's regenerate sentence.
- Move a student: student (with a find box above 12 students), room (busy rooms disabled), seat (blank: first free seat). A taken seat offers **Swap** as two moves in one request. `MIX_LIMIT` and `CONFIRM_REQUIRED` show the server's sentence and turn the button into "Move anyway" or "Move and tell the families".
- Export CSV exports the whole exam. Room lists and Door notices open a18 for the open sitting.
