# 4. Calendar

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Month view of the year with holidays, events and weekly offs.

## Entry and exit
- Comes from: 2 (Calendar), top bar
- Goes to: 5, 6 (add on a date), back to 2

## Fields and content
- Month title with previous and next arrows (limited to the year), legend (Holiday, Event, Weekly off)
- Grid Mon to Sun; Sundays shaded; labels Weekly off, 2nd Saturday, 4th Saturday, Half day (all Saturdays half day rule, the default since 2026-10-17)

## Rules and validation
- Cannot move outside first and last month
- Staff without rights see no add buttons

## States to draw
October 2026, View only, Closed year.

## Locked fields
- Add buttons hidden for staff and closed year

## Exact copy
- Weekly off
- Gandhi Jayanti

## Components
Page header, card, calendar grid (Demo / Calendar month if missing), badge, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
