# B1. Mark attendance (the register of a day, taken by the marker)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.3, 3.4, 4 R1 to R10, R13, R16, 11 screen 1) | Part: **13b Student marking and registers** | Surface: responsive web, phone first for the teacher.

Role: **marker** = class teacher or co-class teacher of the division; Administrative Officer and Principal for any division; Coordinator, Section Head and Vice Principal for a division whose class is in the scope of their leader record (marked "Office"). Everyone else cannot mark (screens B2 and B4 give read access). Routes: `/schools/:schoolId/attendance/mark` (cards) and `/schools/:schoolId/attendance/mark/:divisionId?date=YYYY-MM-DD` (the register). Menu: Teacher **Attendance**; Principal, Administrative Officer and the leaders open it from the Daily attendance screen (B4, button **Mark**). `/school/attendance/mark` redirects to the active school.

## Purpose
Take the register of one division in about 30 seconds: everyone is Present, tap the exceptions, Submit.

## Entry and exit
- Comes from: the menu, the Home card (B8), the Daily attendance table (B4), a message.
- Goes to: B2 (the same page for a past date), B3 (Request correction), B6 (Monthly register link).

## Fields and content
- **Cards page**: one card per division the person may mark (a teacher of two divisions sees two cards; an office user sees every division, grouped by class, with a search). Card: division ("5-A"), class teacher, students, state chip (**Not marked**, **Marked 07:52**, **Marked late**, **No one to mark**), counts when marked, time left ("Until 10:30"), button **Take attendance** or **Open**. When the day is not a school day the page shows the reason ("No school today: Diwali.") and no cards.
- **Register page**: header "5-A · 14 Oct 2026", date arrows (previous working day, next up to today), the window line, counters **Present, Absent, Late, Half day, Leave** (Leave is 0 until student leave is built), **Mark all present**, the roll list, **Submit · 37 present, 2 absent**.
- **Roll list row**: roll number, name, tag **Medical** (child with a medical alert), tag **Joined 12 Oct** on the first day of a child who joined, one **status button** showing a letter and a word (P Present, A Absent, L Late, H Half day; never colour alone). One press moves Present, Absent, Late, Half day, Present. Late shows an optional **Came at** time; Absent, Late and Half day show an optional **Note** (up to 100 characters). Each row has an accessible name ("Aarav Sharma, Present. Press to change to Absent.") and works with Space and Enter.
- **Window line**: not marked: "Not marked. Cut-off is 10:30."; marked: "Marked at 07:52 by Isha Menon. You can change it until 10:30."; same day after the cut-off: banner "The cut-off has passed. Changes now are logged." ; locked: "This register is locked. Request a correction to change it."; frozen: "Attendance up to 12 Oct 2026 is locked by the Principal: {reason}".
- **Chips** when set: **Marked late**, **Corrected**, **Correction requested** (REQ number).

## Rules and validation
- One register per division and date; saving again is an edit of the same register (R1). The save carries `clientRequestId`; the same id twice changes nothing.
- Only exceptions are sent and stored. Present = total minus absent. Late and Half day count as present in the Submit button (R2, R8).
- A register opens only for a working day of the Current year, not in the future (R3). The list is the students with an Active or Detained enrolment in the division on that date (R4); roll order, no-roll children last.
- Windows (R10): **free** to the cut-off, **same day** from the cut-off to 23:59 (saved with "changed after cut-off", history "Late edit"), **locked** from the next day. With the approval switch off (B5) a past register can be edited directly for the set number of days. First register of a date after the cut-off on the same day: flag **Marked late**. A past date never marked needs a correction of kind Missed day (B3).
- Server errors shown inline: `NOT_MARKER`, `NO_SCHOOL_DAY`, `FUTURE_DATE`, `REGISTER_LOCKED` (button to B3), `ATTENDANCE_FROZEN`, `STUDENT_NOT_IN_DIVISION`, `YEAR_NOT_CURRENT`.
- After saving: "5-A: 37 present, 2 absent." (nobody absent: "Full attendance!").

## States to build
Loading, error with Retry, not marked, marked, same-day, locked, frozen, holiday or weekly off, future date, no students ("No students in this division yet."), no roll numbers ("Roll numbers are not applied yet."), not your division (controls disabled with "Only the class teacher of 5-A marks attendance."), closed year (read only), no divisions for this person ("You are not a class teacher in this school."), submitting, saved, 375 / 768 / 1440 / 1920, Dark. A status button has at least 44 px height on the phone.

## Locked fields
Statuses are read only (disabled with the reason above) outside the window or for a person who may not mark.

## Exact copy
- Attendance · Take attendance · Mark all present · Submit · 37 present, 2 absent · Full attendance!
- Marked at 07:52 by Isha Menon. You can change it until 10:30.
- The cut-off has passed. Changes now are logged.
- No school today: Diwali.
- Only the class teacher of 5-A marks attendance.
