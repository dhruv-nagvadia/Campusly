# 11. Mark On notice, Mark as Left, Reinstate

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Modals for leaving.

## Entry and exit
- Comes from: 8 actions
- Goes to: 8 with updated status

## Fields and content
- On notice: last working day
- Left: leaving date, reason, checklist of what ends (access, class teacher, head of department)
- Reinstate: shows within 7 days, re-send invite, roles not restored

## Rules and validation
- Principal cannot be marked Left until replaced (blocked state with link to Leadership)
- Leaving ends access at once

## States to draw
On notice, Left, Blocked (Principal), Reinstate.

## Locked fields
- Leaving date cannot be before joining date

## Exact copy
- Ends access right now. This cannot be undone after 7 days.

## Components
Modal, date field, select, checkbox rows, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
