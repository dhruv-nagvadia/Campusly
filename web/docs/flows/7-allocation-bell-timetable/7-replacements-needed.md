# 7. Replacements needed

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
List of allocations of a staff member who is leaving, to hand over.

## Entry and exit
- Comes from: banner on 1 or notification
- Goes to: 4 per row

## Fields and content
- Header: name, last working day, count of subject-divisions and class teacher duties; rows with division, subject, periods, suggested teacher select; button Save all with effective date next day

## Rules and validation
- Effective date is the day after the last working day
- Allocations of Left or On notice staff stay until handed over

## States to draw
Default, Partly handed over.

## Locked fields
- Effective date Disabled, reason: The day after the last working day

## Exact copy
- Riddhi Patel leaves on 30 Sep 2026. 5 subject-divisions and 1 class teacher duty need a replacement.

## Components
Side panel, scrim, list item, select, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.

## Built (2026-10-18)
**Not built as a separate drawer.** A seat held by a person on notice or who has left shows an "On notice" or "Has left" tag on screen 1, and the person is replaced with Change (screen 4). Brief section 13, items 5 and 18.
