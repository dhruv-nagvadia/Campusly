# 14. Import wizard

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Bring existing students in safely: nothing is saved until the whole file is clean.

## Entry and exit
- Comes from: 1 (Import from Excel); open draft from 15
- Goes to: 1 after commit, 15

## Fields and content
- Stepper: Upload, Map columns, Check and fix, Import
- Upload: template download, drag and drop .xlsx or .csv (5,000 rows), photos zip option links to 17
- Map columns: file column to system field table, required fields in red, optional columns (elective group, admission no., sensitive fields)
- Check and fix: summary (total, valid, errors, sibling links, "Nothing is saved yet"); row table with status; inline edit for up to 50 error rows; over 50: inline edit off, Download error file
- Sensitive columns: consent confirmation checkbox "Signed consent forms are held for every row"
- Result: students imported, linked to existing families, job id, Go to Students

## Rules and validation
- File type, 5,000 rows, required columns
- Import button disabled until 0 errors, text with the count to fix
- Technical failure: nothing saved, job Failed
- Draft kept 7 days; one per school

## States to draw
Upload, Mapping, Check with errors (inline edit), Check clean, Check too many errors (download only), Importing, Result, Failed (static).

## Locked fields
- Import: Disabled with reason while errors exist

## Exact copy
- Import from Excel
- Download template
- Nothing is saved yet
- <n> rows have errors. Fix them to import.
- More than 50 rows have errors. Download the error file, fix it and upload again.
- Signed consent forms are held for every row
- <n> students imported. <m> linked to existing families.

## Components
Wizard shell, stepper, file upload, table, select, switch or checkbox, alert, progress bar, badge, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/import`, page `src/features/studentImport/pages/ImportWizardPage.tsx`. Multi-step wizard: upload Excel/CSV up to 5,000 rows, column mapping with auto-detect, validation check with staging table, inline cell editing for up to 50 errors (or downloadable error file for >50 errors), consent confirmation for sensitive columns, and atomic single-transaction commit.

