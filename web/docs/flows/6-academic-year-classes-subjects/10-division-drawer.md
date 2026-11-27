# 10. Add or edit division

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 8 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Add or edit a division.

## Entry and exit
- Comes from: 9
- Goes to: 9

## Fields and content
- Name (next letter suggested), Capacity, Room, Medium, Class teacher, buttons Save, Delete division (edit), Cancel

## Rules and validation
- Name unique in class; capacity 1 to 80; room one division; capacity above room warns
- Delete refused with students

## States to draw
Add, Edit, Error (static).

## Locked fields
- Class teacher Disabled, reason: Set in Teacher allocation

## Exact copy
- This division already exists
- Between 1 and 80
- Room already given to 8-A
- 9-C added. Allocate its teachers next.

## Components
Side panel, scrim, text field, select, alert, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
