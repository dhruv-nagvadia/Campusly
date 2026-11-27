# 3. Vendor export

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal (not Office Staff)

## Purpose
Give the card vendor one Excel file and a photo ZIP for a division, a class or the whole school.

## Entry and exit
- Comes from: 2 Print sheet
- Goes to: 2

## Fields and content
- Scope: Division, Class, Whole school
- Included columns (from the saved design): admission no., name, class, division, roll no., date of birth, blood group, emergency contact, address, bus route, QR text
- Photos ZIP named by admission number
- Confirmation: "This file has children's personal data. Share it only with your card vendor."
- Buttons: Cancel, Prepare file

## Rules and validation
- Unticked design fields are left out of the file
- Only Administrative Officer or Principal
- Logged with who, when, count
- Large export prepared in background

## States to draw
Default, Confirmation, Preparing, Ready, Not allowed (Office Staff, button hidden).

## Locked fields
- None.

## Exact copy
- Vendor export
- Scope
- This file has children's personal data. Share it only with your card vendor.
- Prepare file
- Download

## Components
Modal (Form), segmented control, checkbox list, banner, button.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
