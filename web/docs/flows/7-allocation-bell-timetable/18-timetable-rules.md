# 18. Timetable rules and workload limits

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9, 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Rule values, alternate-week setting and weekly limits by designation.

## Entry and exit
- Comes from: 11 tab, 1 (limits link)
- Goes to: 11

## Fields and content
- Card Timetable rules: max periods per teacher per day, default max per week, max in a row, max of one subject per day
- Card Alternate weeks: switch per class group and Week A starts on date
- Card Weekly limit by designation (Principal, Vice Principal, Coordinator, PGT, TGT, PRT, general) with note Starter values. Confirm with your school.
- Note: hard rules block placement, soft rules warn; Save rules

## Rules and validation
- Whole numbers 1 to 59; personal limit on the staff record wins; saving re-checks all timetables and logs old and new values

## States to draw
Default, Error (static), View only.

## Locked fields
- View only: all inputs Disabled with reason

## Exact copy
- Every rule must be a number between 1 and 59
- Rules saved. Existing timetables are re-checked.
- Week A starts on Monday 06 Apr 2026

## Components
Tabs, card, text field, switch, date field, table, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9, 10.
