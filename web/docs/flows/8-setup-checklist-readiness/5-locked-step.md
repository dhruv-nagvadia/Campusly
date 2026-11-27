# 5. Locked step screen

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), full screen in place of a school-level step; any role with the step right

## Purpose
Explain what to finish first when a user opens a locked step from the menu or a link.

## Entry and exit
- Comes from: sidebar item marked locked, a link, the checklist
- Goes to: the steps that must be finished first

## Fields and content
- Empty state Locked: title "<Step> is locked", sentence "Finish <step A> and <step B> first.", buttons that open each needed step (with its status)
- Existing data is not hidden: line "Data already entered is kept." when the step has data

## Rules and validation
- Lock depends on the dependency table in the brief
- The screen never offers the work itself
- Unlocks when the needed steps are Done, no refresh action

## States to draw
Classes and divisions locked (needs Academic year), Teacher allocation locked (needs Add staff and Subjects).

## Locked fields
- Whole screen replaced

## Exact copy
- {Step} is locked
- Finish {step A} and {step B} first.
- Data already entered is kept.
- Timetable is locked. Finish teacher allocation and bell schedules first.

## Components
App shell, page header, empty state, list item row, button.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
`src/features/setup/parts/StepGate.tsx` (the gate) and `LockedStepPage` in the same file. Used as a layout route around classes (and streams), subjects, teacher allocation, bell schedules and timetable (and the division builder) in `src/app/router.tsx`. Shown only when the step is Locked and has no data. It lists each unfinished step it needs with Open buttons and a link back to the checklist; it never offers the work. It unlocks by itself when the checklist refreshes after the needed steps are Done.
