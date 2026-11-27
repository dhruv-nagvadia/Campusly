# 11. Timetable: division

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Weekly grid of one division with its side panel.

## Entry and exit
- Comes from: sidebar SETUP > Timetable; checklist
- Goes to: 12 Place subject, 13, 14, 15, 16, 17, 18

## Fields and content
- Header: title Timetable, N of M divisions published, button Publish all complete (hidden in Locked and View only)
- Tabs: Division timetable, Teacher timetable, Room timetable, Rules
- Division picker with status mark (published, draft or changes not published, empty); week switch Week A / Week B when alternate weeks are on; date picker for the season
- Grid: rows periods and breaks with times (zero and extra rows), columns Mon to Sat, off days marked (off), cell shows subject colour, subject, teacher, room; elective block cell lists subjects
- Side: status badge, Periods placed x / y with bar, buttons Auto-fill empty periods, Clear, Publish; Subjects this week (teacher, placed/required); Rule problems list

## Rules and validation
- Hard clash blocks publish
- Timetable locked until allocation and weekday schedules are complete
- Pre-primary has no period timetable
- Closed year read-only

## States to draw
Draft (Class 7 A, 38 of 50 placed: 9 teaching slots Mon to Fri = 45, plus 5 on Saturday), Complete, Published, Changes not published, Week B, Locked, View only, No bell schedule for this class.

## Locked fields
- Locked: grid replaced by Timetable is locked with links to allocation and bell schedules

## Exact copy
- Timetable is locked. Finish teacher allocation and bell schedules first.
- 7 of 12 divisions published. Teachers see only published timetables.
- No bell schedule covers this class on weekdays
- Showing the schedule valid on 15 Oct 2026

## Components
App shell, page header, tabs, chip, segmented control, date field, grid cell (Demo / Timetable cell if library lacks), badge, progress bar, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
