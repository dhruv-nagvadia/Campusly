# 3. Create or edit academic year

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Drawer to create a year or edit dates, terms and working days.

## Entry and exit
- Comes from: 1, 2
- Goes to: 2 on Save

## Fields and content
- Year name (generated, Disabled), Start date, End date, Terms (name, start, end, add term), Working days Mon to Sat checkboxes, Saturday rule select
- Start classes: from school profile, copy from 2025-26, not yet
- Note: holidays are added after saving with Review Gujarat list on the year page (changed 2026-10-17; the tick was removed)
- Buttons Save, Cancel

## Rules and validation
- End after start; 10 to 13 months else confirm
- Terms inside the year, no overlap
- At least one working day; Sunday not shown as editable
- Name unique: 2026-27 already exists
- Defaults from school settings (answer 1)

## States to draw
Create (suggested dates), Edit, Errors (static).

## Locked fields
- Year name Disabled, reason: Generated from the start date

## Exact copy
- Must be after the start date
- Term 2 must start after Term 1 ends
- 2026-27 already exists

## Components
Side panel, scrim, date field, text field, select, checkbox, radio, alert, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
