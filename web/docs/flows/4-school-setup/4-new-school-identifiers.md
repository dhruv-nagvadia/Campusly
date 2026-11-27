# 4. New school: Identifiers

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), NO sidebar (Setup bar, rule 8)

## Purpose
Step 3 of 4. Government identifiers; can be skipped now. UDISE is needed to go Live.

## Entry and exit
- Comes from: 3 School profile
- Goes to: 5 Review

## Fields and content
- UDISE+ code (11 digits), Board affiliation number, School code, Recognition number, Recognition date
- Info alert: The UDISE code is needed before you can go Live and for government reports.

## Rules and validation
- UDISE 11 digits; date not in the future; all optional, Next works with all empty

## States to draw
Default (empty with info alert), filled, error (UDISE short).

## Locked fields
None.

## Exact copy
- UDISE short: UDISE code is 11 digits
- Skip note: You can add these later from the school profile.

## Components
Setup bar, stepper, text field, date field, alert, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
