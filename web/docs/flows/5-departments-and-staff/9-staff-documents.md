# 9. Staff documents

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Documents tab with upload.

## Entry and exit
- Comes from: 8 Documents tab
- Goes to: upload drawer, back to 8

## Fields and content
- Table: Type, File name, Issued, Valid until, Status (OK, Expiring, Missing), Actions
- Upload: Type, file (PDF, JPG, PNG, 5 MB), Issue date, Valid until (police verification), Remarks

## Rules and validation
- Police verification Missing when the designation requires it
- Reminder 30 days before expiry
- Deletes logged

## States to draw
Default, Missing police verification, upload drawer, empty.

## Locked fields
- Staff see own documents read-only with Ask for a correction

## Exact copy
- Missing. Required for Driver.

## Components
Tabs, table, side panel, file upload, date field, badge, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
