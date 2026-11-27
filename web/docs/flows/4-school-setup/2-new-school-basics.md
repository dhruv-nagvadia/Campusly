# 2. New school: Basics

Flow folder: `4-school-setup` | Brief: `0-requirements.md` | SRS: Phase 3 | Surface: client web staff app (1440 x 900), NO sidebar (Setup bar, rule 8)

## Purpose
Step 1 of 4 of the wizard. Name, short code, city, optional address and logo.

## Entry and exit
- Comes from: 1 Schools list (New school)
- Goes to: 3 School profile step; Back returns to the list (entries kept)

## Fields and content
- Stepper: Basics, School profile, Identifiers, Review
- School name (required), Short code (required, 2 to 4 letters), City (required)
- Optional: Address, District, State (prefilled from Trust), PIN code, Phone, Email, Logo (File upload, PNG or JPG, 2 MB)

## Rules and validation
- Code stored in capitals; Use 2-4 letters; Another school uses this code (any letter case)
- PIN 6 digits; email format; Next disabled until required fields are filled

## States to draw
Default (prefilled state), filled, errors (code taken, PIN short).

## Locked fields
State is prefilled from the Trust profile and editable (not locked).

## Exact copy
- Helper under code: Shown on admission and receipt numbers, for example BOP. It cannot change after a number is issued.

## Components
Setup bar, stepper, text field, select, phone input, file upload, button.

## Research notes
Brief sections 4 to 7; SRS US-03/US-04 as listed in the brief.
