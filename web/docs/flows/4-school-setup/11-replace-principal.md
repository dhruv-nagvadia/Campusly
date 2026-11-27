# 11. Replace Principal

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 4 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Drawer to hand over to a new Principal with an effective date.

## Entry and exit
- Comes from: 9 Leadership (Replace)
- Goes to: 9

## Fields and content
- Warning alert: Priya Nair will lose Principal access to this school on the chosen date. Their history is kept.
- New Principal picker, Effective date (today or later)

## Rules and validation
- Old access and sessions end on the date; waiting approvals move to the new Principal; past principals list updated

## States to draw
Default, future date set, errors.

## Locked fields
None.

## Exact copy
- Alert as above.

## Components
Side panel, alert, select, date field, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
