# F2. My periods (the periods of a day that take attendance)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.3, 3.11, 4 R13, R14, 11 screen 17, Q2, Q3) | Part: **13f Period-wise attendance** | Surface: responsive web, phone first for the teacher (cards on a phone, a row grid from 640 up).

Role: **Teacher** (the periods they teach, plus the periods they cover as a substitute); **office roles** (Principal, Vice Principal, Administrative Officer, Coordinator, Section Head, inside their scope) see the periods of the period-wise divisions and may mark them. Other roles that may read attendance (Trustee Owner, Full access, Approver) see the list read only; the server sets `canMark` and the `reason` on each row, the page never guesses.

Route: `/schools/:schoolId/attendance/periods?date=YYYY-MM-DD&divisionId=` (`date` optional: today when missing; `divisionId` optional, office only). Menu: Teacher **My periods** (`/school/my-periods`), office roles **Period attendance** (same path); `/school/my-periods` redirects to the active school.

## Purpose
Show a person the periods they must mark for a day, in time order, and take them to the register of one period in one tap. Also show the office which periods of a day were marked, are open or were missed.

## Entry and exit
- Comes from: the menu, the daily screens of a period-wise division (button **My periods**), the Home card.
- Goes to: F3 (register of one period) for every row.

## Fields and content
- Title **My periods** (office: **Period attendance**), subtitle with the long date and the year ("Tuesday, 20 Oct 2026 · 2026-27").
- **Date stepper**: **Previous day**, the date, **Next day**. Both arrows follow the server (`prev`, `next`: the previous school day and the next school day, never after today); an arrow with no day is disabled and the date line stays as the reason. Changing the date keeps the division filter.
- **Division filter** (office only, `office` true): a select **Division** with **All divisions** and every period-wise division the person may open (`divisions`). A teacher has no filter.
- **Period rows**, in time order, one card per row on a phone and a grid row from 640 up:
  - Time: "08:00 to 08:40" and the period ("P1").
  - Class and subject: "5-A · Mathematics".
  - Teacher: the timetable teacher; when the period is covered "Covered by Sunil Trivedi" (and "for Isha Menon" when the timetable teacher is known).
  - **Role chip**: **Your period** (`mine`), **You are covering** (`cover`), **Office** (`office`). Text always, never colour alone.
  - **State chip**: **Upcoming** (not started), **Open** (started, not marked), **Marked**, **Missed** (a past day nobody marked).
  - When marked: "Marked by Isha Menon at 08:12" and the counts "37 present, 2 absent, 1 late, 1 on leave" (zero parts left out).
  - When `first` is true: "First period: also marks the day." (the daily register is written from the first period of the day).
  - When the person cannot mark now, the server `reason` as a visible line ("A period register can be changed on the same day only. ...").
  - One action: **Mark** (can mark, not marked yet), **Open** (can mark, already marked: the same-day edit), **View** (cannot mark: opens the read view with the reason). Every action is a link to F3 and names the period for screen readers ("Mark 5-A P1").

## Rules and validation
- The list is read only; nothing is saved here. Marking happens in F3.
- Only the subject teacher of the period, the teacher covering it (from a substitution, Flow 13e) or an office role may mark. The teacher who is away is not the marker of a covered period (R13).
- A period is marked on its own day only. A past period shows **Marked** or **Missed** and **View**, never **Mark** (R14).
- Only divisions that the school switched to period-wise (Attendance rules, groups Primary and Middle-Secondary) have rows. Pre-primary is never period-wise (Q2).
- A teacher whose classes are all daily sees the note from the server ("None of your classes takes attendance period by period."), not an empty list.

## States to build
Loading skeleton; error with **Try again**; a refresh error above the list when old data is on screen; no school (holiday: "No school on 20 Oct 2026: Diwali." from `noSchool`, the stepper stays); nothing to show (`note` from the server, with a plain line when the note is empty: "No periods to mark on this day."); list; fetching (list dims, `aria-busy`); filter with no result for the division ("No period of this division on this day."); denied or locked rows show their reason as text; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All content is read only. **Mark** is not drawn for a row the person cannot mark; the row shows **View** and the reason as a line. **Previous day** and **Next day** are disabled at the ends of the year or at today, and the visible date line explains why.

## Responsive
375: one column, a card per period, the action full width at 44 px, the stepper wraps. 768: a row grid (time, class and subject, people and chips, action). 1440 and 1920: the same grid, content capped at the content maximum; the division filter sits beside the stepper. No horizontal page scroll at any width.

## Accessibility
One `h1`; the list is a list (`ul`) with an accessible name; each row is a list item whose action names the class and period; chips are text; the stepper buttons have labels; the list has `aria-busy` while it refreshes; errors use `role="alert"`.

## Downstream
Nothing is written here. The action opens F3, which writes the period register and, for the first period, the daily register (see F3).

## Exact copy
- My periods · Period attendance · Previous day · Next day · Division · All divisions
- Your period · You are covering · Office · Upcoming · Open · Marked · Missed
- Covered by Sunil Trivedi · First period: also marks the day.
- Mark · Open · View
- None of your classes takes attendance period by period.
- No periods to mark on this day. · No period of this division on this day.
