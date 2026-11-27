# F1. Period-wise attendance switch (change to B5, Attendance rules)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.1, 4 R14, 11 screen 17, questions Q2 and Q3) | Part: **13f** | Surface: responsive web. Changes the screen of `b5-attendance-rules.md`; nothing else on B5 changes.

Role: the same as B5. The Principal and the Administrative Officer change the switches; the Vice Principal and the Coordinator read them. Route `/schools/:schoolId/attendance/rules` (unchanged).

## Purpose
Let a school choose, per class group, whether attendance is taken once a day by the class teacher (the default for every group, Q2) or period by period by each subject teacher.

## Fields and content
A new card **Attendance mode** sits between "School defaults" and "Cut-off by class group".

| Group | Control | Default | Notes |
|---|---|---|---|
| Pre-primary (Nursery to Sr KG) | switch, always Off and disabled | Off | Visible reason under it: "Pre-primary attendance is always daily." |
| Primary (Classes 1 to 5) | switch **Primary (Classes 1 to 5) takes attendance period by period** | Off | |
| Middle and Secondary (Classes 6 to 12) | switch **Middle and Secondary (Classes 6 to 12) takes attendance period by period** | Off | |

- Intro line, one plain sentence each: "Daily: the class teacher takes one register for the whole day. Period-wise: each subject teacher marks their own period."
- Helper under each active switch: Off "The class teacher takes one register a day."; On "Each subject teacher marks their own period."
- Inline note under the switches: "The first period of the day also marks the day. A class teacher marks the day only when they teach the first period. A change takes effect from the next register; registers already taken stay as they are."
- The card "Cut-off by class group" no longer says that period-wise attendance comes later.
- "In short" (the sentence under the form): a group that is period-wise gets one more sentence after its usual one: "Primary takes attendance period by period: each subject teacher marks their period, and the first period marks the day."
- The value saved is `periodGroups` (a list of `primary` and `upper`) inside `rules`, sent with the rest of the rules on **Save rules**. Nothing is saved before that.

## Rules and validation
- Pre-primary can never be period-wise. The server refuses it with "Pre-primary attendance is always daily. Choose Primary or Middle and Secondary." (`periodGroups`); the screen cannot send it, but shows the server text in a danger alert in the card if it arrives.
- Switching takes effect from the next register. A register already taken (daily or period) is never rewritten and no data is lost. Subject-wise attendance (F4) counts only the days that have a period register.
- Switching a group to period-wise turns the daily Mark attendance page of its divisions into a pointer to **My periods** ("5-A takes attendance period by period. Open My periods and mark your period."). Switching back to daily does the reverse.
- The day status, absent alerts, follow-up and the percentage come from the first period of the day (Q3 default); later periods feed only the subject-wise percentage.
- Changing the switches follows the same rights, audit event and dirty guard as the other rules.

## States to build
Loading, error with Retry, read-only (every switch disabled, the reason shown at the top of the page and again under the switches), saving (switches disabled), validation (server error in the card), saved toast "Attendance rules saved", dirty guard ("Leave without saving?"), 375 / 768 / 1440 / 1920, Dark.

## Locked fields
All three switches for roles that only read: "Only the Principal and the Administrative Officer change attendance rules." (the text from the server when it sends one). The Pre-primary switch for everyone: "Pre-primary attendance is always daily."

## Responsive
One column of switches on a phone, each with its helper under it; from 640 the Pre-primary, Primary and Middle and Secondary switches stay in one column (they carry long labels) with the note below. Buttons keep the B5 layout (full width on a phone).

## Accessibility
Each switch is a real switch with its label and helper tied to it. The disabled Pre-primary switch keeps its reason as visible text, not only as a tooltip. The "In short" sentences stay in the polite live region.

## Downstream
- Mark attendance (B1), Daily attendance (B4) and the home cards read the mode per division.
- My periods and Mark a period (F2, F3) open only for divisions of a period-wise group.
- Subject-wise attendance (F4) and the **By subject** section of the student tab (B7) show only for those divisions.

## Exact copy
- Attendance mode · Pre-primary attendance is always daily.
- Primary (Classes 1 to 5) takes attendance period by period
- Middle and Secondary (Classes 6 to 12) takes attendance period by period
- Daily: the class teacher takes one register for the whole day. Period-wise: each subject teacher marks their own period.
- The class teacher takes one register a day. · Each subject teacher marks their own period.
- The first period of the day also marks the day. A class teacher marks the day only when they teach the first period. A change takes effect from the next register; registers already taken stay as they are.
- Primary takes attendance period by period: each subject teacher marks their period, and the first period marks the day.
