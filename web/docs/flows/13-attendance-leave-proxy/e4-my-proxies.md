# E4. My proxies

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3n, 4F R52, R58, R59, 11 screen 6, 12) | Part: **13e** | Surface: responsive web (cards, one column on a phone).

Role: **Teacher** and every other person who has a staff record in the school and may be asked to cover a period (the server says so with `can.mine`). A person with no staff record sees a calm "no staff record" state. Leaders do **not** see the board tabs here: this page is for the person who takes the period, not for the person who runs the chart.

Route: `/schools/:schoolId/substitutions/mine?date=` (menu for the Teacher: "My proxies"). `date` is optional: today when missing; it can be any day from today to 14 days ahead.

## Purpose
Show a teacher the periods they have been asked to take, so nobody is surprised at the door, and let them say "I cannot take this" with a reason when there is a real clash. Also lead to the class register when the proxy gives them the right to mark it.

## Fields and content
- Title **My proxies**, one line under it: "Periods you are asked to take, today and in the next two weeks."
- **Day picker**: Previous day, a date field (first day = today, last day = today plus 14 days, from the server `firstDate` and `lastDate`), Next day, **Today**. A line under it: "You can look from 20 Oct to 3 Nov." Previous day is disabled on the first day and Next day on the last day; the line is the visible reason.
- **Week summary** (a card): "3 of 4" in large text with the label "proxies this week" (`weekText`, limit from the school rules), and a line "N proxies this month" (`monthCount`, with `proxiesText`). Over the limit is possible only when the Principal overrides, so the line reads "You are at the weekly limit of 4." when `weekCount` reaches `weekLimit`. A person who is exempt sees "You are exempt from proxies, so the office will not ask you to cover a period." in place of the figures.
- **Today** (or the chosen day's long date) heading and one **card per period**, in time order:
  - Title: class and period, for example "7-A, P3", and the time "10:20 to 11:00" (`period.timeText`); subject when there is one.
  - "Covering for Isha Menon" (`absentName`).
  - Status as a word: **Assigned to you** (state Assigned) or **Needs attention** (state Needs attention), always text, never colour alone.
  - Cover type when it is not Teacher (for example "Supervised study"): "You are named as the supervisor."
  - A note when the cause changed (`period.attention`): "Teacher has arrived", "Cannot take: Meeting" and so on, shown as plain text under the status.
  - "Assigned after the period had started." when `period.late`.
  - A line "Told to the office: you cannot take this (Meeting)." when `cannotTake` is set, with "The office will pick someone else."
  - Buttons: **I cannot take this** (when `canFlag`) and **Take attendance** (link to `/schools/:schoolId/attendance/mark/:divisionId`, only on today, only when `marksRegister`, the register of that class is the person's to mark, R58).
- **Coming days**: the proxies after the chosen day, grouped under one heading per date (the long date), same cards. They have no Take attendance link.
- **I cannot take this** opens a dialog: the period named at the top ("7-A, P3, 10:20 to 11:00, 20 Oct"), **Reason** (one of Lab practical, Exam correction duty, Meeting, Unwell, Other), **Note** (up to 100 characters; required when the reason is Other, otherwise optional), **Send** and **Cancel**. Helper: "The office is told straight away and picks someone else. The period stays yours until they do."

## Rules
- A proxy stands without acceptance (R52): the page never has an Accept button. "I cannot take this" is the only reply (R59). After it, the period becomes **Needs attention**, the chart managers are told and the row stays until reassigned; it still counts toward the limits until removed.
- The reply can be sent once per period. After it the button is replaced by the line saying what was sent (see above). It can be sent only for today or a later day and only for a Teacher cover.
- The Take attendance link follows the server's `marksRegister`: true only when the person is the register holder of that class that day (R58). A substitute of a single period who is not the register holder marks that period in the register screen itself.
- The page reads only this person's proxies. It never shows who else is covering.
- The week count uses Monday to Saturday (R50) and the school's weekly limit.

## States to build
Loading skeleton; error with **Try again** (and a refresh error above the list when old data is on screen); no staff record (`can.mine` false: "You have no staff record in this school."); nothing today ("You have no proxies today." with the coming days still listed); nothing at all ("You have no proxies in the next two weeks."); list; fetching (list dims, `aria-busy`); cannot-take dialog with field errors (reason, note) and a form error (for example the day has passed, the proxy is no longer yours) with **Try again**; sending (button loading, dialog locked); success toast with the server message; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
In the dialog all fields are editable. On a card, **I cannot take this** is not drawn for a period that is not a Teacher cover or that was already flagged; the card says why in a visible line instead (see Fields). Previous day, Next day and Today are disabled at the ends of the window with the line under the day picker as the reason.

## Responsive
375: one column, cards full width, buttons stacked full width at 44 px, day picker controls wrap. 768: cards in one column with the buttons in a row. 1440 and 1920: the summary card sits beside the list of periods (two columns: list wide, summary narrow), content capped at the content maximum. No horizontal page scroll at any width.

## Accessibility
One `h1`; each day heading is an `h2`; each card is a list item with an accessible name that includes the class, the period and the absent teacher; the buttons name the period ("I cannot take 7-A, P3 on 20 Oct", "Take attendance for 7-A"); status is text; the dialog traps focus, closes on Esc and returns focus to the button that opened it; form errors use `role="alert"`; the list has `aria-busy` while it refreshes.

## Downstream
**I cannot take this** writes the reason on the substitution row, sets it to Needs attention, tells the chart managers (outbox) and appears on the board card ("Cannot take: Meeting") and in the proxy log. Nothing else is written. The week and month counts feed the board limits and the allowance in the log screen.

## Exact copy
- My proxies · Periods you are asked to take, today and in the next two weeks. · proxies this week · Coming days
- Previous day · Next day · Today · You can look from 20 Oct to 3 Nov.
- Covering for Isha Menon · Assigned to you · Needs attention · Take attendance · I cannot take this
- You are exempt from proxies, so the office will not ask you to cover a period.
- You have no proxies today. · You have no proxies in the next two weeks. · You have no staff record in this school.
- Why can you not take it? · Lab practical · Exam correction duty · Meeting · Unwell · Other · Note · Tell us the reason · Send · Cancel
- The office is told straight away and picks someone else. The period stays yours until they do.
