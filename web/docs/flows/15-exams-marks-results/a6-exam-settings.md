# A6. Exam settings, exam groups and the exam cell

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.1, 3.2, 4 R1 and R26, 11 screen a6, 19 "Part 15a-1 contract", EX35 to EX38, EXD2, EXD3, EXD19, EXD22) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A6 Exam settings** | `/schools/:schoolId/exams/settings` | The tab **Exam settings** of the exam pages |

Code: `src/features/exams/pages/ExamSettingsPage.tsx` (stub exists), parts in `src/features/exams/parts/`. Calls: `GET /exams/settings`, `PUT /exams/settings`, `GET /exams/groups`, `PUT /exams/groups`.

Who sees it: the **Principal** changes it. The Vice Principal, Coordinator, Section Head and named exam cell members read it with the reason why the boxes are locked. Everyone else: "You cannot see this page."

## Purpose
One page for how the school runs exams: the groups of classes that share a pattern, who is the exam cell, and the rules that the date sheet, hall ticket, seating and reminders will follow. Only rounding is used in this part; the rest is saved now and takes effect when those screens are built.

## Content, top to bottom
1. **Header** "Exam settings", subtitle "Exam groups, the exam cell and the rules for notices and hall tickets." Tab strip as on A1.
2. **Card: Exam groups** (`GET /groups`, saved with its own **Save groups**): a row per group: **Name** (1 to 40), **Board** (CBSE, GSEB; shown only when the school has two boards), **Classes** (from and to, consecutive), **No formal exams** switch, the read-only readiness ("Scale Ready, Term 1 formula Ready, Term 2 formula Draft" or "Ready for marks entry"), the scale name, the number of exams; **Add group** (a split), **Remove** (a merge: the classes go to another group; disabled with "{group} has exams. Move or delete them first."). A class of the school that is in no group is listed in a warning ("Class 7 is in no group.") until placed. A group whose classes cannot change shows the lock line "Marks entry has started for Classes 9 to 10."
3. **Card: Exam cell** (`members`, `leaders`, `staffChoices`; saved with the settings): the read-only list "Exam rights by role": Vice Principal (whole school), Section Head (Primary 1-5), Coordinator (Middle and Secondary 6-10); the editable list of **named members** (staff name and designation, **scope**: Whole school or chosen exam groups with ticks, **Remove**); **Add member** (a search over `staffChoices`). Helper: "A named person keeps their own role and menu. They can set up exams for the groups chosen. Only the Principal marks a scale or formula Ready." Limit 20.
4. **Card: Date sheet and reminders:** **Date sheet notice** (whole days 0 to 60, default 7) with **When it is late** (Warn and ask for a reason, Block: the Principal can still send), **Evening reminder time** (`HH:MM`, 16:00 to 20:30, never inside quiet hours: the helper names the school's quiet hours, "Quiet hours are 9:00 pm to 7:00 am."), **Report before the paper** (minutes 0 to 120, default 15).
5. **Card: Seating and invigilation:** **Seat numbers** (A seat number for each student / Room only), **Mix classes in a room** (Two classes in alternate rows / Each class in its own classroom / Up to three classes), **Invigilators per room** (1 to 4, default 2), **Office staff may invigilate** (switch, default off).
6. **Card: Hall ticket:** **Show the student's photo** (default on; "A blank frame is printed when there is no photo."), **Show the Principal's signature** (default on), **Instructions** (up to 600, with the counter and the default sentence as a **Use the usual text** link), **Students see their own date sheet from** (class select, default Class 1).
7. **Card: Marks and rounding:** **Show term totals as** (Whole marks, One decimal; "New formulas start with this."), **No classes during exams** (switch, default off: "Every day of an exam is a non-teaching day for the class, not only the days with a paper.").
8. **In short** card: the `preview` sentences in a polite live region; while changes are unsaved: "This summary changes after you save."
9. **Footer:** **Save settings** (settings and members together), **Discard changes**; "Last saved by {name}, {date and time}." when set; when never saved: "Using standard settings. Save to confirm them for your school."

## Rules and validation
- Settings: numbers whole and in range; times `HH:MM`; the reminder outside quiet hours (`REMINDER_IN_QUIET_HOURS`: "The reminder time falls inside quiet hours. Choose a time between 16:00 and 20:30 outside quiet hours."); instructions up to 600. The server checks the same and sends `fields` (`settings.reminderTime`, `members.2.staffId`): the first error is focused; an error for a field the page does not show goes into one danger alert.
- Members: unique, active staff, at most 20, not already exam cell by role ("{name} already has exam rights as Vice Principal."), at least one group when the scope is groups ("Choose at least one exam group.").
- Groups: every class of the school in exactly one group per board ("Class 7 is in no group.", "Class 7 is in two groups."), consecutive classes ("Choose classes that follow each other."), unique names; removing or emptying a group with exams is refused; the page prevents it first.
- Two separate saves: **Save settings** never saves the groups and **Save groups** never saves the settings; each card group shows its own dirty state; leaving with either unsaved asks "Leave without saving?".
- Only the Principal saves. For everyone else every box is disabled, the reason ("Only the Principal changes the exam settings.") is at the top and under both Save buttons.

## States to build
Loading skeleton; error with **Try again**; read only (role, frozen school); dirty (Save and Discard enabled, "You have changes that are not saved."); validation (per field and per row); saving; saved (toast "Exam settings saved." or "Exam groups saved."); unsaved defaults (`saved` false); groups: all placed, a class in no group, locked group, a group with exams cannot be removed, one board or two boards; members: none yet ("Nobody is named. The Vice Principal and the leaders already have exam rights."), at the limit, a member who has left (not offered); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Disabled, never hidden, with the reason under the box: every box for non-Principals, the classes of a locked group, the Remove of a group with exams, Block mode's helper "The Principal can still send."

## Responsive
375: one column, each card collapses to its title (open one at a time), group rows as stacked cards, sticky Save bar showing which card has changes. 768: two columns of cards. 1024 and up: cards in two columns, the group table as a real table, the preview card pinned at the side. 1920: content capped. No horizontal page scroll.

## Accessibility
One `h1`; each card is a `section` with a heading; every control has a label and its message in `aria-describedby`; the preview is `aria-live="polite"`; switches are real switches with state text; the member scope ticks are a group with a legend; dialogs (remove group) trap focus.

## Downstream
Rounding feeds new formulas (A5). Notice days and mode, reminder time and reporting minutes are read by the date sheet and reminders (15a-2); seating, invigilators, hall ticket values and student-from-class by 15a-2 and 15a-3; "No classes during exams" by syllabus planning (14c). The exam cell setting is read by every exam call (`examAccess`); the groups give the formula, the scale and (15c) the report card template their scope. Saving refreshes `Exams`.

## Role differences
Principal: edits. Vice Principal, Coordinator, Section Head, named members: read. Others: no page.

## Exact copy
- Exam settings · Exam groups, the exam cell and the rules for notices and hall tickets. · Save settings · Save groups · Discard changes · Add group · Add member · Use the usual text
- A named person keeps their own role and menu. They can set up exams for the groups chosen. Only the Principal marks a scale or formula Ready.
- Nobody is named. The Vice Principal and the leaders already have exam rights. · Exam rights by role
- The reminder time falls inside quiet hours. Choose a time between 16:00 and 20:30 outside quiet hours. · Quiet hours are {from} to {to}.
- {name} already has exam rights as {role}. · Choose at least one exam group. · Class {n} is in no group. · Class {n} is in two groups. · {group} has exams. Move or delete them first.
- Warn and ask for a reason · Block (the Principal can still send) · A seat number for each student · Room only
- This summary changes after you save. · Using standard settings. Save to confirm them for your school.
- Only the Principal changes the exam settings. · Exam settings saved. · Exam groups saved. · Leave without saving?

## Built
Built (2026-10-23): `ExamSettingsPage.tsx` with parts `ExamGroupsCard`, `ExamCellCard`, `ExamRulesCards`, `settingsDraft.ts`; styles `examSettings.module.css`. Two separate Save buttons (groups; settings with members), one leave guard for both. Group classes are From and To selects over the classes the school has. The cards do not collapse on a phone (they stack). Not browser-checked at the four widths or in Dark.
