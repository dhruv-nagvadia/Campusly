# 5. Add holiday

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Add a holiday or vacation range.

## Entry and exit
- Comes from: 2, 4
- Goes to: 2 with Holiday added

## Fields and content
- Name, Type (National, State, School), Date or From and To dates, buttons Save, Cancel

## Rules and validation
- Name up to 60; date inside the year, not already a holiday
- Range creates one holiday per working day

## States to draw
Default, Error (static).

## Locked fields
- None

## Exact copy
- Outside 2026-27
- Already a holiday
- Holiday added

## Components
Side panel, scrim, text field, select, date field, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
