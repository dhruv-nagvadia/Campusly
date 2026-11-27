# 5. New school: Review

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), NO sidebar (Setup bar, rule 8)

## Purpose
Step 4 of 4. Summary of the entries and what will be loaded automatically. Create school.

## Entry and exit
- Comes from: 4 Identifiers
- Goes to: 6 School profile (status Setting up) with success message

## Fields and content
- Summary cards: Basics, School profile (ranges), Identifiers (UDISE missing flagged)
- What we will set up: academic year start month (default by board, editable here), departments from the template, subjects by board with codes, admission format BOP/{YYYY}/0001, receipt prefix SCH-BOP, status Setting up
- Button Create school

## Rules and validation
- One academic year per school (brief Q11): April if any CBSE or ICSE range, June if GSEB only; Edit month select
- Pre-primary range: no period timetable

## States to draw
Default (CBSE + GSEB, April), GSEB only (June), creating (loading).

## Locked fields
None.

## Exact copy
- Success: Demo School Bopal created. Departments and subjects loaded.

## Components
Setup bar, stepper, card, key-value row, select, alert, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
