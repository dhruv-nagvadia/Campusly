# 10. Import staff

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Upload a sheet, dry run, import valid rows.

## Entry and exit
- Comes from: 6 (Import)
- Goes to: 6 after import with a summary

## Fields and content
- Steps: Upload, Check, Import. Download template. File drop (xlsx or csv, 2000 rows)
- Dry run table: Row, Name, Mobile, Designation, Result (OK or error)
- Counts: 118 OK, 4 errors; Download error file; button Import 118 valid rows

## Rules and validation
- No invites for designations with app login No
- Duplicate mobile in file flagged

## States to draw
Upload, dry run with errors, importing, done.

## Locked fields
- None

## Exact copy
- 4 rows have errors. Fix them in the file or import the valid rows only.

## Components
Wizard shell or page, stepper, file upload, table, badge, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
