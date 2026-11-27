# 4. Change teacher

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Mid-year change of a subject teacher or class teacher with effective date and reason.

## Entry and exit
- Comes from: 1 / 2 in a Current year
- Goes to: 1 (cell shows changes on date for a future date)

## Fields and content
- Subject and division (Disabled), Current teacher (Disabled), New teacher (select with load/limit), Effective date, Reason, note: the timetable of this division will show Changes not published, buttons Save, Cancel

## Rules and validation
- Effective date today or later (earlier only with the Principal's back-date permission), inside the year
- Reason at least 5 characters
- Old row ends the day before; new starts on the date; no approval step

## States to draw
Default, Future date (note shown), Error (static).

## Locked fields
- Subject, division, current teacher Disabled, reason: Part of the existing allocation

## Exact copy
- Date must be inside 2026-27
- Add a reason (at least 5 characters)
- Changes on 01 Oct 2026

## Components
Side panel, scrim, select, date field, textarea, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.

## Built (2026-10-18)
Drawer `parts/ChangeSeatDrawer.tsx`, shared with screen 2 (the teacher list with load and limit). In a running year it shows "Starts on" and a Reason of 5 to 200 characters; in an Upcoming year it simply saves. **Going over the weekly limit is refused here** (brief BR-09-03 says warn and save; design-partner question #7). **A person who is already class teacher of another division can be chosen after a confirmation** (warning in the drawer, button "Save anyway"; #8). Brief section 13, items 2 to 4.
