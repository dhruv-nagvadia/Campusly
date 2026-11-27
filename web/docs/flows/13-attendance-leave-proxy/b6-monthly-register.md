# B6. Monthly register (grid, print, export)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R18 to R21, 6, 11 screen 6) | Part: **13b** | Surface: responsive web, print page A4 landscape.

Role: class teacher and co-class teacher (own division), leaders in scope, Principal, Administrative Officer, Vice Principal; Trustees read. Route `/schools/:schoolId/attendance/register?divisionId=&month=YYYY-MM`.

## Purpose
The paper-register view of a month for one division, with each child's percent for the year, ready to print and sign.

## Fields and content
- Pickers: division (the person's own, or any in scope) and month (within the Current year; arrows).
- **Grid**: one row per student in roll order (no-roll children last); one column per working day of the month (holidays and weekly offs are not shown); cell letter **A, L, H** (LV when leave exists), blank for present, a dot for a day nobody marked. Sticky name column; horizontal scroll inside the grid on a phone.
- Row totals: **Absent in month**, **Late**, **Half**, and **Year %** (one decimal, cut down; a dash when there are no marked days); red text and the word **Below** under the minimum, **Watch** between the minimum and the warn level (only after the minimum marked days).
- Footer: days marked in the month, class totals.
- Buttons: **Print** (A4 landscape: school, class and division, month, grid, totals, lines for the class teacher's and the Principal's signature), **Export CSV** (writes an audit event).

## Rules and validation
- Percent = present equivalent / marked days x 100, cut down to one decimal, never rounded up; present equivalent = marked days minus absent minus leave minus half of the half days; Late counts as present; days before a child joined or after they left are left out (R18, R19). Opening attendance (seeded totals before the first register) is added.
- Nothing is editable here; a cell links to the register of that day (B2).

## States to build
Loading, error with Retry, no registers this month ("Attendance was not taken in October 2026."), division with no students, no division chosen, print layout, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All content.

## Exact copy
- Monthly register · Print · Export CSV · Year % · Below · Watch
- Class teacher signature · Principal signature
