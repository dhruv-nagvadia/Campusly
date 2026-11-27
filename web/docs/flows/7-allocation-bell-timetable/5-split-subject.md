# 5. Split subject into theory and practical

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Give one subject of one division two teachers with their own share of the periods.

## Entry and exit
- Comes from: 1 (cell menu)
- Goes to: 1

## Fields and content
- Subject and division (Disabled), total periods per week (Disabled), parts Theory and Practical each with periods and teacher, running total, buttons Save, Cancel, Remove split

## Rules and validation
- Parts add up to the subject's periods per week
- Each teacher's load goes up by their own share
- Timetable shows two entries

## States to draw
Default (Physics 6 = 4 + 2), Error (static).

## Locked fields
- Subject, division, total Disabled, reason: Set in Subjects and periods

## Exact copy
- Parts must add up to 6 periods
- Physics (Theory) 4 · Physics (Practical) 2

## Components
Side panel, scrim, text field, select, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.
