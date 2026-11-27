# 9. Classes and divisions

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 8 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Class table with divisions, capacity and class teacher status; defaults card.

## Entry and exit
- Comes from: sidebar Settings > Classes
- Goes to: 10 Add or edit division, 11 Streams and electives

## Fields and content
- Header: title with year, summary 13 classes, 28 divisions, capacity 1,120 students, buttons Create classes from profile or Add class
- Defaults card: division capacity 40, pre-primary 25, Save
- Table: Class, Board, Medium, Divisions (chips 9-A 38/40), Capacity, Class teachers (All set, 2 not set)

## Rules and validation
- Pre-primary marked Activity-based, no period timetable
- Closed year: banner and buttons Disabled

## States to draw
Default, Empty (No classes in 2026-27), Closed year, View only.

## Locked fields
- Closed year and View only: controls Disabled with reason

## Exact copy
- No classes in 2026-27
- Classes created with one division each. Add more divisions as needed.

## Components
App shell, page header, card, table, table row, chip, badge, alert, empty state, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
