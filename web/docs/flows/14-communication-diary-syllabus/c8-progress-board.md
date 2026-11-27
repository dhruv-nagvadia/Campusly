# C8. Progress by class and subject (with the alerts section and the daily check)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.9, 3.11, 4 R16, R20 to R22, R30, 11 screen c8, 19 "as written") | Part: **14c-2** | Surface: responsive web. Route `/schools/:schoolId/syllabus/progress` (menu: the leaders' Daily item "Syllabus and lesson plans", `/school/syllabus/progress`). A Trustee reaches it from the Trust overview (c15), read only.

Code: `src/features/syllabus/pages/SyllabusProgressPage.tsx`, parts `board*` in `src/features/syllabus/parts/`. Calls: `GET /progress`, `GET /alerts`, `GET /check`, `POST /check/run`, `GET /plan-requests?status=pending` (only for the count on the link). The page holds no rule of its own: figures, status words, `can` flags and reasons are the server's answer.

Who sees it (the answer decides; the page never reads the role):
- **Principal, Vice Principal**: every class; Principal and Vice Principal can press **Run the check now**.
- **Coordinator, Section Head**: the classes of the scope (the server limits the rows; the header says "Your scope: Classes 6 to 10"); read the last check, cannot run it.
- **Trustee**: read only with the line "Trustees can read the syllabus but not change it."; may open the report.
- **Teacher, Administrative Officer and every other role**: the server's refusal in a "You cannot see this page." box.

## Purpose
One screen that shows which division-subject is behind the plan, before the exams: tiles with the school figures, a chip per class, a row per division-subject with its status, the subjects that have no teacher, and the alerts that went out.

## Entry and exit
Entry from the menu, from the Trust overview, and from a link on Home. A row opens the division-subject detail (c9). Header links: **Planner** (c1), **Date-change requests** (with the number waiting), **Coverage report** (c10), and from 14c-3 **Lesson plans** (c12, with the number waiting) and **Syllabus settings** (c13). These links replace the menu entries the leaders lost when the Daily item was repointed here.

## Content, top to bottom
1. **Header**: "Syllabus progress", subtitle "Chapters covered against the plan, by class and subject." Actions: Planner, Date-change requests (n), Coverage report. For a Trustee a breadcrumb "Syllabus" back to c15.
2. **Year line**: year badge (Upcoming, Current, Closed), "Academic year 2026-27", "Figures as of 20 Oct 2026", the server's `scopeLine`, and "Last check 20 Oct 2026, 4:03 pm: 4 behind." (or "No check has run yet.").
3. **Reason line**: the server's `readOnlyReason` as an info alert.
4. **Tiles**: Syllabus covered (66%, "20 of 30 chapters"), Planned by now (70%, "21 of 30 chapters"), **Behind by 2+ chapters** (a number with an icon; a button that filters to those rows), **Plans missing** (a button that filters to No plan), **No teacher allotted** (a link down to the list), **Lesson plans this week** (14c-3: "5 of 9 sent" for the week most recently due, with "2 to review" from `toReview`; the tile opens c12; `null` reads "Not asked by this school.").
5. **Class chips**: "Class 7: 2 behind" or "Class 5: on track", one button per class, toggling the Class filter. Icon plus words.
6. **Filters** (in the address bar `?classId=&subjectId=&teacherId=&status=&asOf=&sort=`): Class, Subject, Teacher, Status (All, Behind by 2 or more, 1 behind, On track, Ahead, No plan), As of (date, from the year start to today), Sort (Most behind first, Class and subject, Teacher, Least covered first). **Clear filters** when any is set. The tiles follow the filters because the server counts them.
7. **Rows**, one per division-subject: "7-B Mathematics" with the class (link to c9); teacher (and "Away today" when `teacherAway`); chapters done as a bar with "4 of 12 chapters (33%)" and "Planned by now: 6 (50%)"; **Now teaching** ("Chapter 5 Linear equations", planned dates) or "Revision" or "No chapters"; the **status chip** (Behind by 2 red with a warning icon, 1 behind, On track, Ahead, No plan) and "Last tick 18 Oct 2026" or "No tick yet".
8. **No teacher allotted** (when any): division and subject, "3 of 12 chapters have dates", link **Set planned dates** (c6). "They are left out of the figures and the alerts until a teacher is allotted."
9. **Alerts and the daily check** (a card): the check block (check time, today's state, the last run with counts, the subjects with no teacher and no plan, **Run the check now**) and the **alerts list** (counts by kind, period 7 or 30 days, kind filter, newest first, 10 at a time with **Show more**; it follows the Class filter).

## Rules and validation
- Figures and words are R20 and R21; the page only displays `statusLabel`. "Behind by N" is red and always has an icon and the words.
- As of: not after today and not before the year start (checked in the box; the server's `FUTURE_DATE` and `BEFORE_YEAR_START` show under the box too).
- **Run the check now**: only when `can.run`; otherwise disabled with the server's reason under it ("Only the Principal or the Vice Principal runs the check."). The result message goes to a toast ("Check done. 2 alerts sent."); `NOT_WORKING_DAY` and other refusals show in an alert in the card. Running twice in a day sends nothing new (the server says so).
- A teacher who is away stays in the rows with "Away today"; the alert text is the server's.
- Closed year, Trustee and frozen schools only change the reason line and the disabled buttons; nothing is edited on this page.

## States to build
Loading skeleton; error with Try again (a failed refresh keeps the old rows with a small error alert); denied (empty box with the server's text); no published syllabus in scope (empty with a link to the planner); filters with no match (Clear filters); as-of error; alerts: loading, empty, error with retry, hidden when the server refuses; check: loading, error with retry, hidden when refused, running; Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal, Vice Principal | all classes, check block | read, run the check, open the report |
| Coordinator, Section Head | scope only, check block read | read, open the report |
| Trustee | all classes of the school, check block if the server allows | read, open the report |
| Teacher, Administrative Officer, others | refusal box | nothing |

## Responsive
Phone: tiles two per row, chips wrap, filters one per row, rows are cards (name and status first, then teacher, bar, now teaching), buttons full width at 44 px. Tablet: tiles three per row, filters two per row, rows stay cards. Desktop (1024 and up): tiles six in a row, filters in three columns, rows are a table inside its own scroll container. Large: content capped at the content width.

## Accessibility
Filters sit in a `role="search"` form; tile and chip buttons use `aria-pressed`; the progress bar has a name and the numbers are text; status is words plus icon; the alert list has a heading; busy lists carry `aria-busy`.

## Downstream
c9 (detail) opens from the rows; c10 (report) and c1, c6 open from the header; the Home cards (other agent) read the same figures; 14c-3 fills the Lesson plans tile and the reminder counts of the run.

## Exact copy
- Syllabus progress · Chapters covered against the plan, by class and subject.
- Syllabus covered · Planned by now · Behind by 2+ chapters · Plans missing · No teacher allotted · Lesson plans this week · Not available yet.
- No subject matches. · Clear filters · Away today · Revision · No tick yet · No plan
- Run the check now · Alerts and the daily check · No alerts in these days.

## Built in 14c-3 (2026-10-20)
Header buttons **Lesson plans** (with the number waiting, from `tiles.lessonPlans.toReview`) and **Syllabus settings**. The Lesson plans tile is a link to c12 for the week of the tile ("Sent or approved, week of 19 Oct." and "2 to review"); `null` reads "Not asked by this school.". Plan reminder and not-submitted alert rows carry a link to c12 for their `week` (the not-submitted one opens the Not submitted tab). The daily check block shows the lesson plan counts and the next reminder, the reminder and not-submitted counts of the last run always, and after Run the check now what that press sent (`sent`). Code: `BoardTiles.tsx`, `BoardAlerts.tsx`, `SyllabusProgressPage.tsx`.
