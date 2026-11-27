# 10. Delete bell schedule

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Confirmation before deleting a schedule that timetables use.

## Entry and exit
- Comes from: 8
- Goes to: 8

## Fields and content
- Title "Delete this bell schedule?"; description names the schedule, says which classes have no bell schedule from its valid-from date, and that past timetable versions stay. Buttons Delete schedule, Cancel

## Rules and validation
- Nothing deleted until confirmed; logged

## States to draw
Default.

## Locked fields
- None

## Exact copy
- Delete this bell schedule?
- Schedule deleted

## Components
Modal (Confirm, Destructive), button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
