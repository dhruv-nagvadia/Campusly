# 1. Teacher allocation

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
One screen to set class teachers and subject teachers for every division of a class, with the workload of every teacher beside it.

## Entry and exit
- Comes from: sidebar SETUP > Teacher allocation; checklist step; Classes and divisions (class teacher cell)
- Goes to: 2 Pick teacher, 3 Fill empty cells, 4 Change teacher, 5 Split subject, 6 History, 7 Replacements, 18 Rules (limits link)

## Fields and content
- Header: title Teacher allocation with year, subtitle, buttons Fill empty cells automatically, History
- Banner: N subject-divisions without a teacher (warning) or Every subject in every division has a teacher (success)
- Class tabs with N missing or a tick; pre-primary tabs show class teacher only
- Matrix card: rows divisions, column Class teacher (and co-class), columns subjects with N/week; cell shows teacher name and (load/limit), empty cell Not set
- Side card Teacher workload: name, designation, subjects, load/limit, bar (amber above 90%, red above limit), sorted most loaded first, overloaded count in the header

## Rules and validation
- Only Active teachers of the branch who have the subject (Show all teachers right adds the rest)
- Over limit saves with a red flag (warning)
- Same person as class teacher twice needs confirm; same person as class and co-class refused
- A teacher who no longer has the subject keeps the name with a mark
- Year Closed: whole matrix read-only

## States to draw
Default (Class 7, 4 missing), All set, Empty (No classes in 2026-27), Pre-primary tab (class teacher only), View only, Closed year.

## Locked fields
- View only and Closed year: cells and buttons Disabled, reason line: Your role can only view allocation / 2026-27 is closed. It is read-only.

## Exact copy
- 14 subject-divisions without a teacher. The timetable can only place subjects that have a teacher.
- Every subject in every division has a teacher.
- 3 teachers are over their weekly limit
- 34/32

## Components
App shell, page header, alert, chip (class tab), table / matrix cells, select, progress bar, avatar, badge, button, empty state.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.

## Built (2026-10-18)
Three tabs: By class, By teacher and **Teachers needed** (periods each subject needs, how many teachers are marked, how many more are needed; a teacher with several subjects is counted once). The Principal and the Trust can change who can teach a subject (button Teachers) or the subjects of a teacher (button Subjects on By teacher). Brief section 13, item 7b.
