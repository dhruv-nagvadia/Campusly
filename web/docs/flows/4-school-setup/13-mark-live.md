# 13. Mark school Live

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Confirm going Live. Blocked until the UDISE code and the readiness checklist are complete.

## Entry and exit
- Comes from: 6 School profile
- Goes to: 6 with status Live

## Fields and content
- Modal with checklist: UDISE code, setup readiness (flow 8), Principal assigned
- Button Mark Live

## Rules and validation
- Disabled while UDISE is missing, with the reason Add the UDISE code to go Live

## States to draw
Blocked (UDISE missing), Ready, Live success.

## Locked fields
Mark Live button when blocked.

## Exact copy
- Blocked: Add the UDISE code to go Live.

## Components
Modal, list item, alert, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
