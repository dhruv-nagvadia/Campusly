# 8. School settings

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Working days, school timings, number formats and the academic year start month.

## Entry and exit
- Comes from: 6 School profile (Timings and numbering)
- Goes to: back to 6

## Fields and content
- Working days chips Mon to Sun (Mon to Sat default)
- School start and end time
- Academic year start month
- Admission number format and start number; Receipt prefix and start number; Employee code prefix

## Rules and validation
- At least one day; end after start; format needs a running number
- A series already used: prefix changes only from next academic year (Disabled with reason)

## States to draw
Default, errors, series in use (locked prefix).

## Locked fields
Used number prefix.

## Exact copy
- Reason: Numbers have already been issued, so this prefix changes from next year.

## Components
App shell, card, checkbox, time field, text field (Disabled), select, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
