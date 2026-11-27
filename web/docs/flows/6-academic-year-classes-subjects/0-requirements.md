# Flow 6: Academic year, classes, divisions, subjects: requirements brief

Role: Principal (main), with Coordinator, Administrative Officer and trustee actions on some screens.
SRS: Phase 7 (Academic year, terms and calendar) and Phase 8 (Classes, divisions, streams and subjects).
Surface: client web staff app (1440 x 900), School-level sidebar (Principal), not an onboarding flow.
Status: brief written 2026-10-09. Board-pack lists are research and must be marked "confirm with a school before launch" on screen docs and in the Platform console.

## 1. Purpose and roles
Every yearly record (classes, timetable, fees, attendance, marks) belongs to an academic year, so a year must exist first. Then the school builds its structure for that year: classes, divisions, Classes 11-12 streams, subjects with periods per week, rooms.

| Role | Can do (decision source) |
|---|---|
| Principal | Create/edit year, terms, working days; Make current; Close; holidays/events; all structure |
| Trustee, Owner / Full access | Everything Principal can, any school; the only role that can Reopen a closed year (reason at least 10 characters) |
| Trustee, Viewer | View only, all buttons Disabled |
| Vice Principal | View; holidays/events and structure only if the Principal gives the right |
| Coordinator | Divisions, subjects, electives, periods per week in own scope (answer 3) |
| Administrative Officer | Load Gujarat list, holidays, events, rooms; cannot create, close or reopen a year |
| Class/Subject Teacher, other staff | View, year switcher |
| Platform Admin | Holiday template and board packs (Platform console) |

## 2. Upstream data (already collected, prefill)
- School board(s), class range per profile, medium, short code (Flow 4). Year start month default per school (April CBSE/ICSE, June GSEB) and the working-days default (answer 1).
- Staff list for class teacher pick (Flow 5); class teacher itself is set in Flow 9.
- Mixed boards: one school can hold several class ranges (Flow 4 decision), so class names carry the board when two boards share a class number.

## 3. Screens' data (fields)
### 3a Academic year
Name (generated, not editable: start year + "-" + last two digits of next year), Start date, End date (must be after start; 10-13 months else confirm), Status (Upcoming, Current, Closed) plus "Reopened" tag (answer 8), Terms (name, start, end, order; default two, add more allowed, no overlap, inside the year), Working days Mon-Sat (Sunday always off), Saturday rule (2nd & 4th Saturday off | All Saturdays working | All Saturdays off), Load Gujarat list tick, Start classes: from school profile | copy from previous year | not yet. School days = days start..end minus Sundays, weekly offs, holidays. Audit: created by/at, closed by/at, reopened by, reopen reason.
### 3b Holidays and events
Holiday: date or from-to range (one holiday per working day), name (up to 60), type National | State | School, source template | manual. Event: name, date, note, "No teaching on this day" tick; events do not reduce school days.
### 3c Classes and divisions
Class: number (Nursery below 1), name, board, medium, display order, activity-based flag (pre-primary). Division: name (up to 20, unique in class, any case), capacity 1-80 (defaults 40, 25 pre-primary, set in Defaults card, answer 5), home room, medium (from school profile), stream (11-12), class teacher (filled Flow 9). Summary: "13 classes · 28 divisions · capacity 1,120 students"; per class: board, medium, divisions with enrolled/capacity, total capacity, class teacher status.
### 3d Streams and electives
CBSE streams: Science (PCM), Science (PCB), Commerce, Humanities. GSEB: Science (Group A), Science (Group B), General (Commerce), General (Arts). A stream division carries compulsory subjects. Elective group: name, class or stream, choose-N (default 1), at least two subjects, shared periods per week. Student choices are NOT recorded here (Flow 9).
### 3e Subjects and periods
Subject: name, optional Gujarati name (answer 6), short code 2-4 letters unique in school (saved capitals), default board code up to 6 characters (per class override, answer A below), type Scholastic | Language | Co-scholastic, status active/inactive. Periods per week 0-12 per class; Total per week vs bell schedule ("N of ?" until bell schedules exist, red when over, saving allowed). Division override (subjects/periods for one division).
### 3f Rooms
Name (unique), type Classroom | Lab | Computer lab | Library | Hall | Ground | Other, floor/building, capacity 1-2,000, status In use | Not in use, "can be home room" tick (labs not by default), used by (division).

## 4. Board packs (research, 2026-10-09)
Mark every pack: **Starter list. Confirm with a school before launch.** Codes below are from public board circulars and subject-code lists as recalled in research; a code not confirmed by a primary source is shown "verify".

### CBSE (codes by class level)
| Subject | Short | Class 10 code | Class 12 code | Type |
|---|---|---|---|---|
| English Language and Literature | ENG | 184 | - | Language |
| English Core / Elective | ENG | - | 301 / 001 | Language |
| Hindi (Course A / B) | HIN | 002 / 085 | 002 / 085 | Language |
| Gujarati | GUJ | verify | verify | Language |
| Sanskrit | SAN | 122 (Class 10) | 322 (verify) | Language |
| Mathematics (Standard / Basic) | MAT | 041 / 241 | 041 | Scholastic |
| Science | SCI | 086 | - | Scholastic |
| Social Science | SST | 087 | - | Scholastic |
| Information Technology | IT | 402 | - | Scholastic |
| Artificial Intelligence | AI | 417 | 843 (verify) | Scholastic |
| Physics, Chemistry, Biology | PHY, CHE, BIO | - | 042, 043, 044 | Scholastic |
| Computer Science, Informatics Practices | CS, IP | - | 083, 065 | Scholastic |
| Physical Education | PE | - | 048 | Co-scholastic (Classes 1-10), Scholastic elective (11-12) |
| Economics, Business Studies, Accountancy | ECO, BST, ACC | - | 030, 054, 055 | Scholastic |
| History, Political Science, Geography, Psychology, Sociology | HIS, POL, GEO, PSY, SOC | - | 027, 028, 029, 037, 039 | Scholastic |
Classes 1-8 (no board codes, school subjects): English, Hindi, Gujarati, Mathematics, EVS (Classes 1-5), Science and Social Science (Classes 6-8), Computer, Art and Craft, Physical Education, General Knowledge, Moral Science.

### GSEB (Gujarat board; board codes are not public per subject, left blank)
- Std 1-8: Gujarati (first language), Hindi, English, Mathematics, Environmental Studies (Std 1-5), Science and Social Science (Std 3-8 as schools run it), Art, Physical Education, Computer (school subject).
- Std 9-10: First Language (Gujarati), Second Language (Hindi), Third Language (English), Mathematics, Science and Technology, Social Science, Sanskrit (optional), Computer (school), Physical Education.
- Std 11-12 Science: Physics, Chemistry, Biology or Mathematics, English, Gujarati, Computer.
- Std 11-12 General: Commerce (Accountancy, Business Management, Economics, Statistics, Secretarial Practice) and Arts (Gujarati, Hindi, English, History, Geography, Psychology, Sociology, Economics, Political Science, Logic, Philosophy).

### ICSE (CISCE)
Group I: English, Second language (Hindi/Gujarati), History Civics and Geography. Group II: Mathematics, Science (Physics, Chemistry, Biology). Group III: Computer Applications, Art, Physical Education, Environmental/Work Education (school choice). No per-subject board code is used at school level; left blank.

### Periods per week (starter values)
No official national periods-per-week table exists for CBSE, GSEB or ICSE; schools decide inside the bell schedule (usually 40-48 periods a week). Starter values (answer B): SRS example for Class 3 (English 8, Gujarati 6, Hindi 5, Mathematics 8, EVS 6, Computer 2, Art and Craft 2, Physical Education 3; total 40), and a similar pattern for other classes, scaled to a 40-48 period week. Every cell is editable and the page says "Starter values. Confirm with your school's bell schedule."

## 5. Downstream check (what later flows read)
| Later flow | Needs from Flow 6 |
|---|---|
| 7 Classes -> students/admission | Class, division, capacity, medium, stream |
| 8 Fees | Academic year, terms (instalments), class list |
| 9 Teacher allocation, class teacher | Divisions, class_subjects, periods per week, elective groups |
| 10 Bell schedule, timetable | Working days, Saturday rule, holidays, rooms, periods per week, home rooms |
| 13 Student placement / promotion | Divisions with capacity, next year structure (copy), Make current |
| 14 Attendance | School days, holidays, "no teaching" event flag |
| 15 Exams, board registration | Terms, subjects, board code per class |
| Everywhere | Year switcher, read-only banner for closed year |

## 6. Rules and lifecycle
- Status moves Upcoming -> Current -> Closed; at most one Current per school; Principal clicks Make current (answer 4, reminder on start date; no automatic switch). Make current warns (does not block) if year-end work is pending (from the later release).
- Closed = read-only for every role and API ("This year is closed"). Closed data stays viewable and exportable.
- Reopen: Owner/Full access trustee only; reason at least 10 characters; keeps its status and gets a "Reopened" tag; closed manually (no auto-close, no fourth status) (answer 8).
- Year cannot be deleted once it has data.
- One calendar per school (answer 2). Working days: school default in School settings, year starts from it, Principal can change for that year (answer 1).
- Class unique per year + class number + board; division name unique per class and year; home room: one room, one division; deleting a division with students refused; empty division delete also deletes allocation and timetable.
- Subject in use cannot be deleted, only set inactive; room in use cannot be deleted, only marked Not in use.
- Total periods above the bell schedule: red warning, saving allowed.
- Copy from previous year copies classes, divisions, streams, elective groups, periods, overrides, bell schedules; not class teachers, allocations, timetables, students; refused when the target already has classes; works from a Closed source.
- Pre-primary: activity-based, no subjects table, no period timetable.

## 7. Notifications (App)
Year created (Principal, Owner); year made Current (all staff); year closed; year reopened with reason; holiday added/removed after start (all staff); classes created/copied (Principal, Coordinator); division added (Coordinator of section); division deleted (Principal); class total above bell schedule (on-screen flag).

## 8. Edge cases
No year yet; no classes in the year; profile has no class range (link to Flow 4); two boards on one campus; copied room now Not in use; capacity lowered below enrolled count (confirm); division capacity above room capacity (warn); holiday outside year or duplicate; Gujarat list not published yet; elective group with fewer than two subjects; year over 13 months (confirm).

## 9. Screens (draw list; page "6 Academic year and structure")
1 Academic years (list; Empty) | 2 Academic year and calendar (details, terms, working days, school days, holiday list tab) | 3 Create / Edit academic year (drawer; Error static) | 4 Calendar (month view) | 5 Add holiday (drawer) | 6 Add event (drawer) | 7 Year switcher (open in top bar) and non-current year label | 8 Confirm: Make current, Close year, Reopen (with reason) | 9 Classes and divisions (Default, Empty, Closed-year banner, View only) | 10 Add / Edit division (drawer, Delete) | 11 Streams and electives (Class 11) | 12 Subjects and periods per week (matrix, red total) | 13 Add subject (drawer) | 14 Division override (drawer) | 15 Rooms | 16 Add / Edit room (drawer).

## 10. Decisions
User answers 2026-10-09: (1) working days school default, year can change; (2) one calendar per school; (3) Principal, trustees, Coordinators in own scope edit; (4) Principal clicks Make current; (5) default capacity in Defaults card on Classes and divisions; (6) optional Gujarati subject name; (7) research board packs with sources, confirm before launch; (8) reopened year keeps status plus "Reopened" tag, manual close. Board code stored as a default on the subject and overridable per class (A). Starter periods per week from SRS example values (B).
SRS applied as written (user may change): streams for Classes 11-12 are stream divisions; elective groups defined only; terms configurable (default 2); division override included (Should); home room one room one division; Principal closes a year (trustee same rights); Administrative Officer cannot create/close/reopen a year.
Conflict resolved from the SRS itself: US-08-01 says capacity 40 for every class up to 10, BR-08-04 says 25 for pre-primary; BR-08-04 is used.

## 11. Sources
SRS Phase 7 (US-07-01..12, FL-07-01..05, FR/BR-07) and Phase 8 (US-08-01..11, FL-08-01..06, FR/BR-08); Flow 4 decisions; Flow 5 staff data; CBSE and CISCE public subject lists and circulars, GSEB public syllabus pages (search, 2026-10-09). Code values marked "verify" were not confirmed from a primary source.

## 12. Navigation (decision 2026-10-10)
User feedback: Academic years, Classes and divisions, Subjects and Rooms were only reachable through one Settings item with no visible way to move between them. Reference: the demo artifact lists setup pages as one flat, ordered group in the sidebar ("Branch setup": Branch profile, Staff, Academic years, Classes & divisions, Subjects ...).
Applied: sidebar group **SETUP** between SCHOOL and MORE with four items in setup order: Academic years (calendar icon), Classes and divisions, Subjects and periods, Rooms. The active page is highlighted. Settings stays under SYSTEM for school-level settings. Calendar belongs to Academic years, Streams and electives to Classes and divisions. Breadcrumb is Home > page > detail (no Settings level). Sidebar items are linked between the four list screens on the happy path.

## 13. Build decisions and findings (2026-10-17, built)
Built: screens 1 to 16 (years list, year and calendar, create or edit year, calendar, add holiday, add event, year switcher, year confirmations, classes and divisions, division drawer, streams and electives, subjects and periods, add subject, division override, rooms, room drawer). Where the brief or the screen docs were silent, this is what was done. **Items marked QUESTION need a yes or no from the user.**

1. **Who may do what** (one function, `accessFor` in `src/mock/handlers/academicYears.ts`, used by every Flow 6 handler; the screens read the resulting `can` flags). An Owner or Full access trustee does everything, including Reopen. The Principal manages years, calendar, classes, divisions, streams, electives, subjects, periods and rooms, but cannot reopen. The Administrative Officer manages the calendar (holidays and events) and rooms only. A Coordinator changes divisions, streams, electives and periods only for classes inside their own leader scope (`scopeCovers`; Anjali Mehta covers Middle and Secondary) and manages subjects. Everyone else (Vice Principal, Section Head, HR, teachers, Approver, View only) sees the pages read-only with the reason shown. A school that is suspended, archived or payment-blocked is read-only for everyone. **Not sure (user, 2026-10-17): keep this default and ask the design partner** ([design-partner-questions.md](../../reference/design-partner-questions.md) #4).
2. **Make current closes the previous Current year** in the same step. **Decided 2026-10-17 (user: yes, with a confirmation that says what changes).** The dialog names the year that will be closed with its dates and its number of classes, divisions and holidays, lists what gets locked (calendar, classes, divisions, streams, elective groups, periods per week), what stays open (subjects, rooms), who can reopen it, warns when the new year has no classes yet, and the button stays off until the person ticks "I understand". Close year shows the same list. A school has at most one Current year.
3. **Reopen is for an Owner or Full access trustee only, with a reason of 3 or more characters.** A reopened year keeps the status Closed with a "Reopened" tag and is edited like an open year; Close year then ends the reopening. The server answers `OWNER_ONLY` to anyone else and the button is hidden. **Not decided (user, 2026-10-17): keep as built and ask the design partner** (design-partner-questions.md #3). Brief decision 8 says only that a reopened year keeps its status plus a tag and closes by hand.
4. **A Closed year (not reopened) is read-only** (`YEAR_CLOSED`): calendar, classes, divisions, streams and periods cannot change. Subjects and rooms belong to the school, not to a year, so they stay editable.
5. **A year can be deleted only while it is Upcoming and has no classes** (`YEAR_HAS_DATA` otherwise); its holidays and events go with it. **Decided 2026-10-18 (user: option A, keep this rule).**
6. **Year dates.** Start before end, at least 30 days and at most 24 months. A length outside 10 to 13 months is allowed after a confirmation (`CONFIRM_LENGTH`, sent again as `confirmLength`). No overlap with another year (`YEAR_OVERLAP`, checked before the name); the name is unique per school and is suggested as `2026-27` from the start date. Terms: 1 to 6 (default 2 that split the year), names up to 30 characters and unique, each inside the year, in order. Working days are Monday to Friday plus the Saturday rule (2nd and 4th off, all working, all off); a year can override the school default. School days are counted by one shared function in `src/domain/academic.ts` (holidays that fall on working days only).
7. **Holiday template: a default list that a person reviews and accepts (user, 2026-10-17).** The year page has **Review Gujarat list**: a dialog shows the draft national and Gujarat state holidays that fall in the year, every date ticked and with its day; the person unticks what the school does not follow and presses "Accept N holidays". Nothing is added before that; accepted ones carry the source "Gujarat list" (a manual one is "Added by the school") and the log line names the person. The reviewer is whoever edits the calendar (Principal, Administrative Officer, trustees with edit access); creating a year no longer adds the list by itself. The dates in `src/domain/holidayTemplate.ts` are still a draft: movable festival dates are published only until `TEMPLATE_PUBLISHED_UNTIL = 2027-03-31`, and the dialog says so. Who reviews it each year is in the design-partner list (#5). API: GET `/years/:yid/holidays/template` and POST `/holidays/load-template` with `dates`.
8. **Default Saturday rule. Decided 2026-10-17 (user): all Saturdays working, half day.** The rule list now has "All Saturdays working, half day" (`all_half_day`); a school that works on Saturday starts a new year with it, otherwise "All Saturdays off". A half-day Saturday counts as a school day, and the calendar marks it "Half day". Flow 7 reads it for the bell schedule. The other three rules stay available.
9. **Classes.** A school's classes come from its class ranges and board (flow 4): Create classes offers the classes the profile allows that the year does not have yet (`NOT_IN_PROFILE`, `NO_PROFILE`), Add class adds one. **Copy from another year** fills an empty year with the classes, divisions, periods and electives of a year that has them (`YEAR_HAS_CLASSES` if the target already has classes). A class cannot be deleted while students are placed in its divisions (`CLASS_HAS_STUDENTS`; the count comes from flow 9, in the demo only the seeded divisions have any).
10. **Divisions.** Name unique within the class and stream (`DIVISION_EXISTS`), sorted by name and then stream (A, B, C). Capacity 1 to 80; the defaults are 40 and 25 for pre-primary (BR-08-04 wins over US-08-01, see section 10) and are changed on the Defaults dialog. Lowering the capacity below the students already placed asks for a confirmation (`CONFIRM_CAPACITY`). One room is the home of one division (`ROOM_TAKEN`). The last division of a class cannot be deleted (`LAST_DIVISION`) and a division with students cannot be deleted (`DIVISION_HAS_STUDENTS`). The class teacher stays empty until flow 7.
11. **Streams (Class 11 and 12).** A stream is a division with a stream. Elective groups are only defined here (name, choose N, 2 or more subjects, a subject in one group only, `SUBJECT_IN_GROUP`); students choose in flow 9.
12. **Subjects.** A school's subject list is loaded from its board pack when the school is created (`loadSubjectPack`; a school made through the wizard gets it too). Type is scholastic, language or co-scholastic; code 2 to 4 letters, unique, uppercased, and cannot change once the subject is used (`CODE_IN_USE`); name unique. A subject used in a class is made inactive instead of deleted (`SUBJECT_IN_USE`). Gujarati name is optional. The default board code is kept on the subject; **the per-class board-code override (section 10, answer A) is on the Subjects and periods page, under the matrix: pick a class and each subject shows its code; changing it keeps a code for that class only, clearing it keeps no code, typing the subject's own code goes back to the default (user, 2026-10-17).**
13. **Pre-primary gets four subjects. Decided 2026-10-17 (user: yes).** Nursery, Jr KG and Sr KG start with Language, Numeracy, Art and Craft and Play and Activity (6, 5, 3 and 6 periods, draft values), whatever the board. They are added to the school's subject list when it is created (codes LAN, NUM, ART, PLY). The new-school review says so. The classes are still marked "Activity based".
14. **Periods per week.** Whole numbers 0 to 12. Starter values are drafts from the SRS example, not from a board source. One matrix per class; every division follows it until a division gets its own override (screen 14; Remove override follows the class again). The matrix lists only the subjects the section teaches, with "Add a subject to this section". The total is shown but **not checked against the week yet**: the bell schedule belongs to flow 7 and the page says so while it is missing.
15. **Rooms.** Name unique, type (classroom, lab, computer lab, library, hall, ground, other), floor, capacity 1 to 2,000, "can be a home room", status In use or Not in use. A room that is the home of a division cannot be deleted (`ROOM_IN_USE`) and cannot be made unable to be a home or Not in use until the division has another room.
16. **Year switcher.** The top bar shows a year picker to people who work in a school with two or more years (hidden on phones; each page has its own year choice there). The choice is kept per school in the UI state (`yearChoice`), and defaults to the Current year, then the first year of the list. Bopal has Closed 2025-26, Current 2026-27 and Upcoming 2027-28. The Upcoming year has **no classes** (Create classes, Copy from another year fills it). **Decided 2026-10-18 (user): keep it empty**, so the empty state and the Make current warning can be seen..
17. **Flow 5 carry-over done.** Staff with a teaching designation have "Subjects they can teach": a checkbox list in the Add and Edit staff drawer (subjects of this school only; `Choose subjects of this school` otherwise) and a row on the Job tab. Designations that do not teach ignore it. Flow 7 reads it for teacher allocation. The own-scope staff view for a Vice Principal or Coordinator (Flow 5, item 7) is **still not applied**: staff have no class scope until allocations exist in flow 7. Accepted by the user (2026-10-17).
18. **Demo data (DB version 8).** Bopal has 28 divisions in the Current year, the subject list and starter periods; Sample Vidya has no rooms (empty state); Example Public School (billing blocked) and `sch_egs` (no year) cover the read-only and empty states.

## 14. API contract (REST the mock mirrors)
All paths are under `/schools/:id`. Every list and detail carries `can` flags and a `readOnlyReason` for the screen. Errors use `{ code, message, fields? }`.

| Method and path | Purpose | Notable errors |
|---|---|---|
| GET `/years` | Years with status, dates, counts, `can`, `readOnlyReason` | NOT_ALLOWED |
| POST `/years` | Add (name, dates, terms, working days, Saturday rule, `confirmLength`) | YEAR_OVERLAP, YEAR_EXISTS, CONFIRM_LENGTH, VALIDATION_ERROR, READ_ONLY |
| GET `/years/:yid` | One year with terms, holidays, events, school days | NOT_FOUND |
| PATCH `/years/:yid` | Edit | YEAR_CLOSED, YEAR_OVERLAP, CONFIRM_LENGTH |
| DELETE `/years/:yid` | Delete an Upcoming year with no classes | YEAR_HAS_DATA |
| POST `/years/:yid/status` | `make_current`, `close`, `reopen` (with a reason) | NOT_UPCOMING, NOT_CURRENT, NOT_CLOSED, OWNER_ONLY |
| POST `/years/:yid/holidays`, DELETE `/years/:yid/holidays/:hid` | Add (date or range, name, type) or remove | OUTSIDE_DATES, NO_DAYS, YEAR_CLOSED, VALIDATION_ERROR |
| GET `/years/:yid/holidays/template` | The draft Gujarat list for the year, each date marked `added` or not | NOT_ALLOWED, YEAR_CLOSED |
| POST `/years/:yid/holidays/load-template` | Adds the dates the reviewer accepted (`dates`; left out means the whole list) and returns how many were added | YEAR_CLOSED |
| POST `/years/:yid/events`, DELETE `/years/:yid/events/:eid` | Add (name, date, note, no teaching) or remove | OUTSIDE_DATES, YEAR_CLOSED |
| GET `/years/:yid/classes` | Classes with divisions, capacity defaults, rooms and scope flags | NOT_ALLOWED |
| POST `/years/:yid/classes`, POST `/years/:yid/classes/create` | Add one class, or create several (`source` `profile`, or `copy` with `fromYearId`) | CLASS_EXISTS, NOT_IN_PROFILE, NO_PROFILE, YEAR_HAS_CLASSES, YEAR_CLOSED |
| DELETE `/classes/:cid` | Delete a class | CLASS_HAS_STUDENTS, YEAR_CLOSED, OUT_OF_SCOPE |
| PUT `/division-defaults` | Default capacity for pre-primary and Class 1 onwards | VALIDATION_ERROR |
| POST `/classes/:cid/divisions`, PATCH `/divisions/:did`, DELETE `/divisions/:did` | Add, edit or delete a division | DIVISION_EXISTS, CONFIRM_CAPACITY, ROOM_TAKEN, LAST_DIVISION, DIVISION_HAS_STUDENTS, OUT_OF_SCOPE |
| GET `/classes/:cid/streams` | Streams and elective groups of Class 11 or 12 | NOT_FOUND |
| POST `/classes/:cid/electives`, PATCH and DELETE `/electives/:gid` | Elective groups (choose N of 2 or more) | GROUP_EXISTS, SUBJECT_IN_GROUP, SUBJECT_COMPULSORY |
| GET `/subjects`, POST `/subjects` | Subjects (`inUse`, `canDelete`) and add | CODE_TAKEN, NAME_TAKEN, VALIDATION_ERROR |
| PATCH `/subjects/:sid`, DELETE `/subjects/:sid` | Edit, make inactive, delete | CODE_IN_USE, SUBJECT_IN_USE |
| GET `/years/:yid/periods`, PUT `/years/:yid/periods` | Periods per week by class and subject; a cell's `boardCode` is `""` for none, `null` for the subject's default, left out to keep what the class has | YEAR_CLOSED, OUT_OF_SCOPE, SUBJECT_INACTIVE, VALIDATION_ERROR |
| GET, PUT, DELETE `/divisions/:did/override` | A division's own periods; delete to follow the class again | YEAR_CLOSED, OUT_OF_SCOPE |
| GET `/rooms`, POST `/rooms`, PATCH `/rooms/:rid`, DELETE `/rooms/:rid` | Rooms with `usedBy` | ROOM_EXISTS, ROOM_IN_USE, VALIDATION_ERROR |
| GET `/staff/options` (flow 5) | Now also returns the active `subjects` of the school | |
| POST and PATCH `/staff` (flow 5) | Now accept `subjectIds` | VALIDATION_ERROR (`subjectIds`) |

Client: `src/api/endpoints/academic.ts`, DTOs `src/api/dto/academic.ts`. Tags: `Years`, `Classes`, `Periods`, `Subjects`, `Rooms`; every mutation also refreshes `Schools` (the school profile card reads the Current year).
