# 9. New or edit bell schedule

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Create or edit a schedule with its slots.

## Entry and exit
- Comes from: 8
- Goes to: 8

## Fields and content
- Schedule name, Applies to, Days (Mon to Sat), Valid from, Valid until (optional), slot rows (type, name, start, end, remove), buttons Add period, Add break, Add zero period, Add extra class, Save, Cancel

## Rules and validation
- Name required up to 60; slot name up to 20; end after start; no overlap
- At least one day and one period; at most 10 teaching slots
- Periods renumbered P1, P2 in time order
- Same classes and days must not share dates with another schedule

## States to draw
Add, Edit, Error (static).

## Locked fields
- None

## Exact copy
- End time must be after start time
- Overlaps the slot before it
- Pick at least one day
- Add at least one period
- "Primary · Mon-Fri" already covers some of these days for these classes
- Bell schedule saved

## Components
Side panel, scrim, text field, select, checkbox, date field, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
