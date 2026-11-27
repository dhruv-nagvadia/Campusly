# C4. Follow-ups (long absence)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.8, 4 R36 and R37, 11 screen 12) | Part: **13c** | Surface: responsive web (list and drawer, cards on a phone).

Role: the class teacher (own divisions), the Administrative Officer, the Principal, leaders in scope; the Receptionist and Admission Counsellor see the list and log calls but no reasons.

Route: `/schools/:schoolId/attendance/follow-ups` (menu: Daily "Follow-ups"; the Administrative Officer Home card "Follow-ups to call" links here).

## Purpose
Make sure no child stays away unnoticed: a task per child absent for several working days in a row.

## Fields and content
- Tabs **To call**, **Parent contacted**, **Closed**. Row: student and division, **absent since**, days in a row, **level** chip (Level 1, Level 2, **Review enrolment** for level 3), primary guardian name and mobile (masked for a teacher, Flow 9), owner (class teacher), last note, **Escalated** chip.
- **Log call** (drawer): the notes in order (who, when, outcome), a new note (1 to 500 characters), outcome **Reached**, **Not reachable**, **Message left**. A first **Reached** or **Message left** sets Parent contacted; **Not reachable** keeps it open and tells the office to try the second guardian or the emergency contact (shown in the drawer).
- **Close follow-up** (by hand, a reason: Closed by staff, Left school). At level 3 the Principal sees **Review enrolment** with a link to the student's Change status (Flow 9): the system never marks a child Left by itself.

## Rules
- A follow-up opens when a save leaves the child Absent for the set number of working days in a row (default 3; holidays, weekly offs and unmarked days are skipped; Late and Half day break the run; approved leave days are skipped unless the switch is On). It closes by itself when the child is next marked Present, Late or Half day ("Returned") and when a leave starts ("Leave started").
- Escalation: no call logged within the set working days (default 2) or the run reaching the second level (7): the Coordinator and the Principal are told. Level 3 (30 days): the Principal is told to review the enrolment.

## States to build
Loading, empty per tab ("No follow-ups to call."), error with Retry, validation (note), submitting, no access, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Student, dates, level and owner are read only. A closed follow-up is read only.

## Exact copy
- Follow-ups · To call · Parent contacted · Closed
- Log call · Reached · Not reachable · Message left
- Review enrolment
- No follow-ups to call.
