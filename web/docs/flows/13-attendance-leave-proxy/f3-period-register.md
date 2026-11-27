# F3. Period register (mark one period) and the daily screens of a period-wise division

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.3, 3.11, 4 R1, R13, R14, R16, 11 screen 18, Q2, Q3) | Part: **13f Period-wise attendance** | Surface: responsive web, phone first for the teacher.

Role: the **subject teacher** of the period, the **teacher covering it** (Flow 13e) and the **office roles** (Principal, Vice Principal, Administrative Officer, Coordinator, Section Head, inside their scope) mark it. Anyone else who may read attendance (the class teacher, leaders, Trustee Owner, Full access, Approver) opens the same page read only with the reason shown. The server says which (`can.mark`, `can.read`, `readOnlyReason`).

Route: `/schools/:schoolId/attendance/periods/:divisionId/:slot?date=YYYY-MM-DD` (`date` optional: today when missing).

## Purpose
Take the attendance of one period in about 30 seconds: everyone is Present, tap the exceptions, Submit. The first period of the day also fills the daily register.

## Entry and exit
- Comes from: F2 (every row), the previous or next period of the same division, a link from the daily screens.
- Goes to: F2 (**Back to My periods**), the previous and next period of the division.

## Fields and content
- Header: "5-A · P2" (title), subtitle "Mathematics · 08:40 to 09:20 · 20 Oct 2026 · 2026-27". A facts line: **Teacher** (the timetable teacher) and, when covered, **Covered by** the substitute. Breadcrumb: Attendance, My periods, the period.
- **Stepper**: **Previous period** and **Next period** (the other periods of the division on the date, `prevSlot`, `nextSlot`; disabled with the period name missing when there is none), and a link **Back to My periods**.
- **First period note** (`firstNote`): "This is the first period: it also marks the day." shown as an information banner. On later periods the daily register is not touched.
- **Marked by** line: "Marked by Isha Menon (Subject teacher) at 08:12", tag **Version 2**.
- **Counters**: **Present, Absent, Late, Leave** (live while editing). Present counts Late (a child who is late is in the room).
- **Roll list** (title "Roll list (38)"): roll number, name, tag **Medical**, one **status button** (letter and word: P Present, A Absent, L Late, LV Leave; never colour alone). One press moves Present, Absent, Late, Present. A child pre-filled as **Leave** shows the leave number and reason ("Leave LVR/26/0004 · Fever") and moves to Present on the first press ("in the room"); a button **Back to Leave** undoes it ("The leave stays on record."). Late shows an optional **Came at** time. A child who was Absent in the first period shows the tag **Absent in period 1** (later periods only). There is no Half day and no note field in a period.
- **Mark all present** (editable only), enabled when any row is not Present.
- Sticky bar: **Submit · 37 present, 2 absent** (loading while saving). Disabled with "No changes to save." once marked and not changed.

## Rules and validation
- One register per division, date and period; saving again is an edit of the same register and carries `clientRequestId` (the same id twice changes nothing; a changed register gets a new id).
- Statuses are Present, Absent, Late, Leave. **Leave** comes only from an approved student leave and is pre-filled; a teacher cannot choose it. Only exceptions are sent; a Leave child who is in the room is sent as Present (the leave row goes, the leave stays on record).
- Marking is **same day only** (R14). A past period is read only: "A period register can be changed on the same day only. Ask the class teacher or the Principal to correct the day." A future date shows "This date has not come yet."
- The **first period of the day** also writes the daily register of the division (the day status for alerts, follow-up and the percentage comes from it, Q3). A child Absent in the first period and Present or Late in a later period becomes **Late** in the daily register and gets no second alert (server rule). Later periods feed the subject-wise percentage only.
- Server errors shown inline above the list, with the server text: `PERIOD_LOCKED` (the day has passed), `NOT_MARKER` ("Only the teacher of 5-A P2, the teacher covering it, or the office marks this period."), `NOT_COVERING`, `NO_SCHOOL_DAY`, `FUTURE_DATE`, `ATTENDANCE_FROZEN`, `YEAR_NOT_CURRENT`. After these the page reloads the register so the screen is current. A network failure shows **Try again** and keeps the edits.
- After saving, the toast shows the server message (for example "5-A P1: 37 present, 2 absent. The day is marked.").
- Leaving the page, stepping to another period or going back with changes not submitted asks first ("You have changes that are not submitted. Leave this period without saving them?"). Closing the tab shows the browser prompt.

## The daily screens for a period-wise division
- The daily register route is refused by the server for a period-wise division (`PERIOD_WISE`, 409) and the register and the cards carry `periodWise: true` with `can.mark` false.
- **Register of a day** (B1/B2 page): no **Submit** bar, no **Mark all present**, no status buttons. Instead a banner **Period-wise attendance** with the server text ("5-A takes attendance period by period. Open My periods and mark your period.") and a button **My periods** (to F2 for that date). The register is still read: the filled day (from the first period), counts, who marked, history, print, **Monthly register**. If the first period is not saved yet the page says "Not filled yet" with the same button instead of "Attendance was not taken". **Request correction** stays as it is (a locked day or a missed day is corrected on the daily register).
- **Cards page** (`Attendance`, B1 cards): the card of a period-wise division shows the line "Period-wise: filled from the first period" and two buttons, **My periods** (primary) and **Open** (read the day). It has no **Take attendance**.
- **Home card** (teacher): the line for a period-wise division reads "5-A: period-wise" with a **My periods** button instead of **Take attendance**.

## States to build
Loading skeleton; error with **Try again**; not allowed (`can.read` false: the reason as text, no list); holiday ("No school on 20 Oct 2026: Diwali."); future date; no students ("No students in this division yet."); no roll numbers ("Roll numbers are not applied yet."); not marked and editable; marked and editable (same day); read only (reason shown as text in a banner, status shown as chips); past period (locked reason); submitting (list and buttons locked, button loading); success toast; save error (server text, **Try again** for a network failure); 409 stale (reload with the server text); unsaved-changes guard; period with no neighbour (stepper disabled); 375 / 768 / 1440 / 1920, Dark. A status button is at least 44 px high on the phone.

## Locked fields
Statuses are read only (chips) when `can.mark` is false, with the reason as a visible banner; the Submit bar is not drawn then. A Leave row cannot be set to Absent or Late from Leave directly: the first press moves it to Present.

## Responsive
375: one column, the roll list as cards (name and status button on one line, Came at under it), counters in a row of four, the Submit bar sticky and full width. 768: same list with more padding, the stepper in one row. 1440 and 1920: content capped at the content maximum, the list sizes itself from its own width (container query), the Came at field sits beside the name. No horizontal page scroll at any width.

## Accessibility
One `h1`; the list has an accessible name; each status button is named ("Aarav Sharma, Present. Press to change to Absent."); a polite live region announces each change; the save error uses `role="alert"`; the stepper buttons name the period; status is a letter and a word.

## Downstream
Saving writes the period register (by period, with version and who) and, for the first period, the daily register and its alerts and follow-up. Every other period feeds the subject-wise percentage (F4) only. A leave row removed because the child came stays on the leave record.

## Exact copy
- Period register · Previous period · Next period · Back to My periods
- Teacher · Covered by
- This is the first period: it also marks the day. · Absent in period 1
- Roll list (38) · Mark all present · Came at · Back to Leave · The leave stays on record.
- Submit · 37 present, 2 absent · No changes to save.
- You have changes that are not submitted. Leave this period without saving them?
- Period-wise attendance · My periods · Not filled yet · Period-wise: filled from the first period
