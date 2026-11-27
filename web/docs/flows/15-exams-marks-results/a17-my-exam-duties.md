# A17. My exam duties

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 22 "Contract and routes as written (15a-3)") | Part: **15a-3** | Surface: responsive web. **Contract written 2026-10-24, not built yet.**

| Page | Route |
|---|---|
| **A17** | `/schools/:schoolId/exams/duties/mine` (menu `/school/my-exam-duties`) |

Who sees it: a teacher, or any staff member who was given an invigilation duty (a plain Staff member sees only the duty they were given; Department staff too). Nobody sees another person's duty. A person with no staff record (Trustee, parent, student) gets "You cannot see this page.".

## Purpose
Tell a teacher where and when they invigilate, what changed, and that their own periods are covered.

## Content, top to bottom
1. Header "My exam duties" and the line "Your next duty: Mon 2 Nov, 09:00, Room 7-B." (or nothing when there is none).
2. Card **Changes**: duty changes and cancellations of the last 14 days, newest first ("Invigilation on 4 Nov (Room 7-B) is cancelled.").
3. **Coming up**: a card per duty in date order: exam, date and day, time ("09:00 to 12:00"), "Report by 08:45", room and floor, the classes ("Class 7 and Class 9"), the role (Invigilator or Reserve), the tag Today, and the note "Changed: earlier Room 7-A" for 14 days.
4. The line "Your periods in this time are covered from the proxy board." with a link to My proxies when the duty has an On duty entry.
5. **Done**: the last 20 duties.
6. A **Print** button (the browser print dialog).

## Rules and validation
- Only published, assigned duties are shown; drafts and unfilled duties never appear.
- A reserve is shown as "Reserve: be free from 09:00 to 12:00" with no room.
- Opening the page runs the evening duty reminders that are due (they are also sent as messages the evening before).

## States to build
Loading; error with Try again; no access; no duties ("You have no exam duties."); duties not published yet ("No exam duties have been published for you yet."); today; upcoming; past; changed and cancelled notices; Light and Dark.

## Locked fields
Nothing here is editable.

## Responsive and accessibility
375: cards in one column with the time and room first. 768: two columns. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; light and dark follow the tokens.

## As built (UI, 2026-10-24)
- File: `pages/MyExamDutiesPage.tsx`; css `duties.module.css` (`my*` classes). The header line is the server's `nextText`; the Print button opens the browser print dialog and is closed with a reason when there is no duty.
- Cards show the time first, then the date, the room (a reserve reads "Reserve: be free from 09:00 to 12:00" and has no room), the role, **Today** or **Done**, the exam, the classes, "Report by 08:45" and the "Changed: earlier ..." tag. One column on a phone, two from 640.
- The proxy line (`coveredText`) shows under Coming up; a teacher also gets a link to My proxies. The Changes card shows only when there are notices.
- The Home card **Exam duties** (`parts/ExamDutyCard.tsx`, mounted in `ExamHomeCards`) shows the teacher's next duty, or for the exam cell the unfilled and not published counts; a 403 or 404 leaves it out.
