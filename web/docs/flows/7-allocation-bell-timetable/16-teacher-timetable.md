# 16. Teacher timetable

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Week of one teacher with load against limit, including draft placements.

## Entry and exit
- Comes from: 11 tab
- Goes to: 11

## Fields and content
- Teacher picker (name and subjects), chips N periods this week and Limit, six day cards with periods (division, subject, time, room), Free day, Busy at another branch markers, Print

## Rules and validation
- Includes draft; other branch shown only as Busy at <branch name>

## States to draw
Default, With other-branch busy, Over limit.

## Locked fields
- None

## Exact copy
- 28 periods this week · Limit 32
- Busy at Demo School Vesu · 10:00 to 10:40
- Busy at Demo School Vesu (in the grid cell)
- Free day

## Components
Tabs, select, card, list item, badge, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
