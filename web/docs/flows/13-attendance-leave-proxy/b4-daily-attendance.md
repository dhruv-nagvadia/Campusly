# B4. Daily attendance (dashboard of a day)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.12, 4 R6, 11 screen 4) | Part: **13b** | Surface: responsive web.

Role: Principal, Vice Principal, Administrative Officer, Coordinator and Section Head (classes in their scope), Trustee Owner, Full access, Approver and View only (read, every school they open), Receptionist and Admission Counsellor (counts only, no names of markers). Route `/schools/:schoolId/attendance` (menu **Student attendance** under Daily; `/school/attendance` redirects by role: a teacher goes to B1).

## Purpose
Show at a glance how many children are in school today, which divisions are not marked yet, and open any register.

## Fields and content
- Date picker (default today, not future, working days of the Current year; arrows). Last six working days as buttons (a day shows a small dot when a division is not marked).
- **Tiles**: **Present** (percent of the students of marked divisions, a dash when nothing is marked), **Absent** (count, with "3 late, 1 half day" below), **Divisions not marked** (count with the cut-off, names in a list), **Marked** ("24 of 28 divisions").
- **Division table** (cards on a phone): class and division, class teacher, state (**Marked 07:52 by Isha Menon**, **Marked late**, **Not marked**, **No one to mark**), students, present, absent, late, half day, leave; row opens B2; button **Mark** (division not marked yet) or **Open** (already marked) for those who may mark. Filter by class group and state; search a division. Coordinators and Section Heads see only classes in their scope.
- **No one to mark** appears when the class teacher and the co-class teacher are on approved staff leave that day (Flow 13a) and nobody else is named for the day (R6); the Administrative Officer, the Principal or a leader in scope marks it as Office.
- Link to the Monthly register and to Attendance rules.

## Rules and validation
- Percent present = present divided by students of the divisions that have a register; divisions without a register are left out and listed under Not marked.
- Read only for everyone except the Mark button. A holiday or weekly off shows "No school today: {reason}" instead of tiles.
- Absent alerts and follow-ups come in a later part (13c); there is no tile for them yet.

## States to build
Loading, error with Retry, holiday, no divisions ("No divisions are set up for this year."), nothing marked yet, all marked, filtered empty, scope note for a leader, counts-only view, closed year, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All content; Mark is hidden for roles that cannot mark.

## Exact copy
- Student attendance · Present · Absent · Divisions not marked · Not marked · No one to mark · Marked late
- No school today: Diwali.
