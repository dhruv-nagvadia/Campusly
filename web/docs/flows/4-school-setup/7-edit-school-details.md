# 7. Edit school details

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Drawer to edit name, address, contacts, boards and identifiers. Principal sees the limited version.

## Entry and exit
- Comes from: 6 School profile
- Goes to: back to 6 with Branch details saved toast

## Fields and content
- Same fields as wizard steps 2 to 4 in one scrolling form
- Principal variant: only phone, email, address; the rest Disabled with reason

## Rules and validation
- Name required; short code Disabled once a number is issued (reason shown)
- Changing a range never removes classes or students
- Audit entry with old and new values

## States to draw
Default (Owner), Principal (locked fields), errors.

## Locked fields
Principal: name, code, board, identifiers. All: short code after first number.

## Exact copy
- Principal note: As Principal you can change contact details and timings. Ask a trustee to change identifiers.
- Code reason: Locked because numbers have been issued.

## Components
Side panel, scrim, text field (Disabled), select, alert, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
