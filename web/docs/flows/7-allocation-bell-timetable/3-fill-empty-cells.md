# 3. Fill empty cells automatically

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 9 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Confirm and result of the automatic first draft of teachers.

## Entry and exit
- Comes from: 1 (button)
- Goes to: 1 with cells filled

## Fields and content
- Confirm: explains rule (least-loaded qualified teacher within the limit, preferred designation PRT 1-5, TGT 6-10, PGT 11-12), number of empty cells, buttons Fill, Cancel
- Result toast or modal: N cells filled; M left empty

## Rules and validation
- Filled cells are never changed
- Button Disabled when no empty cells
- Logged as Auto-allocated teachers with the count

## States to draw
Confirm, Result (filled), Result (nothing filled).

## Locked fields
- None

## Exact copy
- 40 empty cells will be filled with the least-loaded qualified teacher.
- 36 cells filled with the least-loaded qualified teacher
- No qualified teacher has spare capacity. Add teachers or raise limits.

## Components
Modal (Confirm), toast, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 9.

## Built (2026-10-18)
A modal on screen 1 (`parts/AllocationDialogs.tsx`, FillModal): choose this class or all classes, see how many seats it will fill, press Fill. It uses the smallest share of the weekly limit first and leaves a seat empty when nobody marked for the subject has room; the result says how many were left and for which subjects. Brief section 13, item 6.
