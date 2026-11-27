# 3. New school: School profile

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), NO sidebar (Setup bar, rule 8)

## Purpose
Step 2 of 4. Class ranges with board and medium, management type, campus type and who the school admits.

## Entry and exit
- Comes from: 2 Basics
- Goes to: 4 Identifiers; Back keeps entries

## Fields and content
- Preset select: CBSE Nursery-10, CBSE Nursery-12, GSEB 1-12, CBSE + GSEB on one campus, Pre-school only
- Class range rows: From, To, Board (CBSE, GSEB, ICSE, None for pre-primary), Medium; Add class range, remove row
- Management type (Private unaided, Government aided, Minority unaided; hint on RTE), Campus type (Day school, Day boarding, Residential), Students (Co-ed, Boys, Girls)

## Rules and validation
- At least one range: Add at least one class range
- From after To: error naming the row
- Same board and medium overlapping: message names the overlapping classes
- Day school: Hostel loaded but off

## States to draw
Default with preset CBSE + GSEB on one campus, errors (overlap, From after To), pre-school only.

## Locked fields
None.

## Exact copy
- Minority hint: Minority schools are exempt from the 25% RTE quota.
- Overlap: Classes 6 to 8 are in two CBSE English rows.

## Components
Setup bar, stepper, select, radio, class range row (Demo / Class range row if missing), button, alert.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
