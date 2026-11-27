# C6. Low attendance

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R18 to R20 and R34, 6, 11 screen 14) | Part: **13c** | Surface: responsive web (list, cards on a phone).

Role: Principal, Administrative Officer, Vice Principal, Coordinator, Section Head (scope), class teacher (own division). Trustees read.

Route: `/schools/:schoolId/attendance/low` (menu: Daily "Low attendance").

## Purpose
List the children who are Below or on Watch, with what the school needs for a shortage case.

## Fields and content
- Filters: class, division, state (**Below**, **Watch**, both), **as of** date (default today).
- Row: student, division, marked days, present equivalent, **percent** (cut down to one decimal), state chip, **days that can still be missed**, absent days, **explained days** with the document status of each.
- Button **Export shortage worksheet** (CSV built from the rows; the export writes an audit event).

## Rules
- The state shows only after the minimum number of marked days (default 20). A section with no marked days shows blank, never 0.
- Explained days stay Absent and are counted in the percentage (R29); the worksheet lists them for the condonation case.
- When a save moves a child into Watch or Below the guardians and the class teacher get one message; the same state gets no new message for 14 days (R34).

## States to build
Loading, empty ("No child is below the limit."), error with Retry, no access, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All read only.

## Exact copy
- Low attendance · Below · Watch · As of
- Export shortage worksheet
- No child is below the limit.
