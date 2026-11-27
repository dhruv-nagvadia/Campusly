# B7. Student Attendance tab

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.12, 4 R18 to R21, 11 screen 7) | Part: **13b** | Surface: responsive web (a tab on the Flow 9 student profile).

Role: every role that opens the student profile (Principal, Vice Principal, Administrative Officer, Coordinator and Section Head in scope, Receptionist, Counsellor, Accountant and Cashier see counts only) and the class teacher or co-class teacher of the child's division. Route: tab **Attendance** on `/schools/:schoolId/students/:studentId` (`?tab=attendance`).

## Purpose
One child's attendance for the year: percent, state, counts, how many days can still be missed, and a month calendar.

## Fields and content
- Header: **Attendance 89.1%** with the state chip **OK**, **Watch** or **Below** (shown after the minimum marked days; before that "Not enough days yet"); line "92 marked days in 2026-27".
- Counts: **Present equivalent, Absent, Late, Half day, Leave** (Leave is 0 until student leave is built).
- **Days that can still be missed** (R20): "46 more days can be missed to stay at 75 percent." (never below 0; "No more days can be missed." when 0). Shown for every class, since the minimum is one number for the school.
- **Month calendar**: month arrows within the year; each working day shows a letter and a word (P Present, A Absent, L Late, H Half day, a dot for not marked), holidays show their name, weekly offs are greyed; a day links to B2 for roles that can open it.
- **By month** table: marked days, absent, percent.
- Reasons and medical documents are not shown (student leave comes later).

## Rules and validation
- The same formula and rounding as B6 (cut down, never up). A child who joined later is counted from the joining date; days after leaving are left out; days nobody marked are not counted.
- Read only. A child with no enrolment in the Current year: "No attendance for this year."

## States to build
Loading, error with Retry, no marked days yet (dash instead of 0), counts-only view for fee roles, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All content.

## Exact copy
- Attendance · Days that can still be missed · Not enough days yet · Marked days
- 46 more days can be missed to stay at 75 percent.
