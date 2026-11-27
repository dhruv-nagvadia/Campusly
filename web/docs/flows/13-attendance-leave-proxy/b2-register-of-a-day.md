# B2. Register of a day (read view, history, who marked)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.3, 3.5, 4 R10 to R12, R16, 11 screen 2) | Part: **13b** | Surface: responsive web.

Role: whoever may read attendance of the division: the markers of B1, the leaders in scope, Principal, Administrative Officer; Trustee Owner, Full access and Approver (read only). Same route as B1: `/schools/:schoolId/attendance/mark/:divisionId?date=` (a date before today, or a person who may not mark, gets this read view).

## Purpose
See exactly what was recorded for a day, who recorded it, what changed, and start a correction.

## Fields and content
- The B1 header and roll list in read only form: every student with a status letter and word, remark, arrival time; filter chips **All, Absent, Late, Half day** (default All); counts line.
- **Marked by** line: "Marked by Isha Menon (Class teacher) at 07:52", or kind **Office** ("Marked by Rohan Patel for the office"), tags **Marked late**, **Corrected**, version ("Version 3").
- Button **History** opens a drawer: newest first, each line: time, who and role, student, "Present to Absent", kind (First, Edit, Late edit, Correction), reason and REQ number for a correction. The first entry of a day is never removed.
- Button **Request correction** (B3), shown when the register is locked or frozen and the person may mark; disabled with a reason when a correction is already open ("Correction REQ-0012 is waiting for the Principal.") or the date is frozen.
- Button **Print daily sheet**: a print page (A4, `@media print`): division, date, marker, counts, lists of absent, late and half day.
- Link **Monthly register** (B6).

## Rules and validation
- Nothing is edited here. A register and its history are never deleted (R16). A division move or a status change of a student never rewrites old registers.
- Students who left after the date are still listed on earlier dates (R4).

## States to build
Loading, error with Retry, no register for the date ("Attendance was not taken on 14 Oct 2026." with Request correction (Missed day) for a person who may mark), holiday, future date, frozen, correction open, history empty, print layout, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All content.

## Exact copy
- Marked by Isha Menon (Class teacher) at 07:52 · Marked late · Corrected · Correction requested
- History · Request correction · Print daily sheet
- Attendance was not taken on 14 Oct 2026.
