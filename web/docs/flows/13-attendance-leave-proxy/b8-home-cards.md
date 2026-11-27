# B8. Home cards for attendance

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (section 11 screen 8) | Part: **13b** | Surface: responsive web (cards on Home, under the Leave card).

Role and content:
- **Teacher (class or co-class teacher)**: card **Attendance to mark**: each division with its state ("5-A: not marked, cut-off 10:30" or "5-A: marked, 37 present, 2 absent") and a button **Take attendance** or **Open**. A teacher with no division sees no card.
- **Principal, Vice Principal**: card **Attendance today**: Present percent (a dash when nothing is marked), "24 of 28 divisions marked", names of divisions not marked (up to 3, "and 2 more"), link **Open daily attendance**.
- **Administrative Officer, Coordinator, Section Head**: the same card, limited to the classes in scope for leaders; the Administrative Officer also gets **Mark** buttons for divisions not marked.
- No card on a holiday ("No school today: Diwali." in one line) or for roles that cannot read attendance. No new step in the Setup checklist.

## Rules
Cards read `GET /attendance/today` and `/attendance/daily` (the same data as B1 and B4). Each card is one component, loading shows a skeleton, an error shows a small retry line; the card never blocks the rest of Home.

## States to build
Loading, error with Retry, nothing to show (the card is omitted), 375 / 768 / 1440 / 1920, Dark.

## Exact copy
- Attendance to mark · Attendance today · Take attendance · Open daily attendance
