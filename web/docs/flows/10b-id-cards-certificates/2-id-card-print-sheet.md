# 2. ID card print sheet

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office Staff (if given the right), Class Teacher (preview only)

## Purpose
Check one division and export a print-ready A4 PDF for in-house printing.

## Entry and exit
- Comes from: 1 Designer
- Goes to: 3 Vendor export, student photo list (flow 9 profile), 1 Designer

## Fields and content
- Division select with enrolled count (7-B (38))
- Line: "N students without photo, M without blood group" with link to the list
- Option: Skip students without photo
- Card grid: first 12 cards, "+ 26 more in the exported file"; click a card to preview large (front and back)
- Button: Export print-ready file for 7-B (38)

## Rules and validation
- Division with no enrolled students is not offered
- Sorted by roll number; 10 cards per A4 sheet, fronts and backs aligned for two-sided printing
- No photo: initials placeholder, card marked; empty blood group line left out; empty roll number warned
- Export logged "Exported ID cards"; large division prepared in background with a ready message

## States to draw
Default, Missing photos and blood groups, Skip option on, Roll numbers missing warning, Exporting (background), Export ready, No divisions.

## Locked fields
- Export button: Disabled when no student is enrolled in the division.

## Exact copy
- Print sheet
- Export print-ready file for
- students without photo
- + 26 more in the exported file
- Skip students without photo
- Your file is ready

## Components
Page header, select, banner (warning), card preview (demo), checkbox, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
