# 12. Subjects and periods per week

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 8 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Matrix of subjects by class with periods per week and total check.

## Entry and exit
- Comes from: sidebar Settings > Subjects
- Goes to: 13 Add subject, 14 Division override

## Fields and content
- Section filter, rows subjects (name, code, type), columns classes, cells 0 to 12, row Total per week (46 of 45 in red)
- Banner: Starter values. Confirm with your school's bell schedule.

## Rules and validation
- Whole number 0 to 12; red total allowed

## States to draw
Default, Over limit, Closed year.

## Locked fields
- Closed year: cells Disabled

## Exact copy
- Class 6 has 46 periods per week but the bell schedule has 45.

## Components
Page header, table, text field, alert, badge, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
