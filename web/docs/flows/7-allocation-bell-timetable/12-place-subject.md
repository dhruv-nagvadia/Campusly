# 12. Place subject

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Modal to put a subject, a double period or an elective block into one period.

## Entry and exit
- Comes from: 11 (a cell)
- Goes to: 11

## Fields and content
- Title: day, period, time, division
- Subject rows: colour, name, allocated teacher, placed/required, reason line (Teacher free · fits all rules, warning, or blocked reason)
- Room select for special rooms
- Double period tick when the subject is marked double
- Elective block row: group name, each subject with teacher and room, all checked together
- Footer: Make this a free period, Cancel

## Rules and validation
- Blocked subjects shown Disabled with the reason; soft warnings can be picked
- Double fills the next period or is refused with the reason
- Teacher busy at another branch: Busy at <branch name> at this time

## States to draw
Default, With blocked and warning rows, Elective block, Room blocked.

## Locked fields
- None

## Exact copy
- Teacher free · fits all rules
- Aarav Sharma is teaching 8-B at this time
- Busy at Demo School Vesu at this time
- English would be 3 times on Monday (limit 2)
- Computer lab is used by 8-A at this time
- No teacher allocated for this subject

## Components
Modal, list item, select, checkbox, badge, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
