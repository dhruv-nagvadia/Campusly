# 16. Divisions and roll numbers

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Coordinator, Administrative Officer, Principal

## Purpose
Place every student in a division, balance, give roll numbers and lock them.

## Entry and exit
- Comes from: 1, Setup checklist
- Goes to: Balance preview, Bulk division change, 13

## Fields and content
- Class tabs with "<n> unplaced"
- Division columns: strength and capacity, boys, girls, class teacher, lock status, student list with roll numbers and a division selector
- List Not in a division yet with buttons Place them automatically, Place one
- Roll number rule select (default from settings) and Apply
- Buttons Balance divisions (preview modal), Bulk division change (modal: source, students, target, effective date, reason), Lock, Unlock (reason)
- Pin student to a division

## Rules and validation
- Full division refuses; locked division adds at the end
- All divisions unlocked before balancing; all locked blocks Apply
- Unlock after marks or hall tickets exist: Principal approval
- Bulk change: seats, date inside the year, same class

## States to draw
Default, Unplaced students, Balance preview, Bulk change modal, Locked, Unlock reason, Full division, Errors (static).

## Locked fields
- Lock and Apply: Disabled with reason when not allowed

## Exact copy
- Divisions and roll numbers
- Not in a division yet
- Place them automatically
- Balance divisions
- Unlock every division in Class <name> before balancing
- All divisions are locked. Unlock one to renumber.
- Roll nos. locked
- <division> is full (<capacity>)
- <n> students placed in the least-full divisions

## Components
Tabs, card, list item, select, modal, side panel, badge, alert, button, segmented control.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/divisions` (menu redirect `/school/divisions`), page `src/features/placement/pages/DivisionsRollPage.tsx`. Unplaced students pool with auto-place and manual placement; division student cards with roll numbers and pin toggle; gender/percentage balancing with preview modal; roll number assignment rules (first name, surname, boys first, girls first, admission number); division lock/unlock with required reason.

