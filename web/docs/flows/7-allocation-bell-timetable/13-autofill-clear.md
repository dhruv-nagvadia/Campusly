# 13. Auto-fill and Clear

Flow folder: `7-allocation-bell-timetable` | Brief: `0-requirements.md` | SRS: Phase 10 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal or Coordinator with the timetable right

## Purpose
Confirm and results for auto-fill of periods and for clearing a draft.

## Entry and exit
- Comes from: 11
- Goes to: 11

## Fields and content
- Auto-fill result: N periods placed, division complete or M could not be placed; Clear confirm with effect text

## Rules and validation
- Fills only empty cells, never changes placed cells, breaks no rule; doubles first; logged

## States to draw
Result complete, Result partial, Clear confirm.

## Locked fields
- None

## Exact copy
- 50 periods placed. 7-A is complete.
- 38 periods placed. 7 could not be placed without breaking a rule: place them by hand or adjust allocation.
- Clear the timetable for 7-A?

## Components
Modal (Confirm), toast, button.

## Research notes
Brief sections 3 to 8 and 10; SRS Phase 10.
