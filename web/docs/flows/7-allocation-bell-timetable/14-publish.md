# 14. Publish timetable

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Publish one division or all complete divisions with an effective date.

## Entry and exit
- Comes from: 11
- Goes to: 11 (status Published), 15

## Fields and content
- Division name, Effective from (date), periods placed, incomplete warning, Publish, Cancel; Publish all complete variant lists divisions

## Rules and validation
- Effective date today or a later working day; hard clash refuses; incomplete needs Publish anyway

## States to draw
Complete, Incomplete (warning), Publish all, Refused (static).

## Locked fields
- None

## Exact copy
- 7-A published. Teachers can see it now.
- Publish an incomplete timetable?
- 38 of 50 periods are placed. Missing periods will show as free periods.
- No complete unpublished timetables

## Components
Modal, date field, alert, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.

## Built (2026-10-18)
Modal `PublishModal` in `parts/BuilderDialogs.tsx`. **An incomplete timetable can be published after a warning** (user, 2026-10-18): the dialog says how many periods are not placed and the button reads "Publish version N anyway" (`CONFIRM_INCOMPLETE`, then `anyway: true`). The version records the periods left and Versions shows "Published with N periods not placed". Clashes and extra periods are still refused (section 13, item 12). The effective date is limited to today or later in a running year (earlier only for the Principal or a trustee), inside the year and after the previous version starts.
