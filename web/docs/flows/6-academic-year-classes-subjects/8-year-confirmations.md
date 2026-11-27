# 8. Make current, Close year, Reopen

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
Confirmations for the year status changes.

## Entry and exit
- Comes from: 2
- Goes to: 2 with new status

## Fields and content
- Make current: 2026-27 will be closed and become read-only.
- Close year: explanation and Close button
- Reopen: reason field (at least 10 characters), trustee only

## Rules and validation
- At most one Current year
- Reopen reason required

## States to draw
Make current, Close year, Reopen, Reopen error (static).

## Locked fields
- None

## Exact copy
- 2027-28 is now current
- 2026-27 closed
- 2026-27 reopened

## Updated 2026-10-17 (build)
Make current and Close year list what changes: the year being closed with its classes, divisions and holidays, what is locked and what stays open, who can reopen, a warning when the new year has no classes, and an "I understand" tick that enables the button (brief section 13 item 2).

## Components
Modal (Confirm), text field, button, alert.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
