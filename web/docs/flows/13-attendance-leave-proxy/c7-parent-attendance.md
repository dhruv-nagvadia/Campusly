# C7. Parent: Attendance

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 1, 4 R18 to R21, 11 screen 15) | Part: **13c** | Surface: responsive web (parent workspace, phone first).

Role: Parent. Sees every child of the family found by guardian mobile (as Flow 12c); another family's child answers 404.

Route: `/parent/attendance` (menu: Family "Attendance"). Link **Apply for leave** to C8.

## Purpose
Show how much each child attended and what happened today.

## Fields and content
- Child switcher (the login's own child first); the child's name, class and division.
- **Today** line: Present, Absent, Late, Half day, Leave, or **Not marked yet**; a holiday shows its name.
- Year **percent** with the state chip (OK, Watch, Below; only after the minimum marked days; a dash when no day is marked), counts (marked days, absent, late, half days, leave), and the line "N more days can be missed to stay at 75 percent."
- **Month calendar** with letters and colour (P, A, L, H, LV; holiday names; "Not marked yet", never colour alone), previous and next month.
- **Leave** list of the child (Pending, Approved, Rejected, Cancelled) with a link to C8.

## Rules
- A parent sees only own children; no reason text of anyone else, no teacher names, no remarks (R38). Explained days show as "Absent (explained)".
- No clock: the page reads the registers as they are.

## States to build
Loading, no child linked ("No child is linked to this mobile number. Ask the school office."), error with Retry, left child (read only note), 375 first, then 768 / 1440 / 1920, Dark.

## Locked fields
All read only.

## Exact copy
- Attendance · Today · Not marked yet · Apply for leave
- No child is linked to this mobile number. Ask the school office.
