# 15. Import RTE list

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer

## Purpose
Bring the state allotment list in as tagged applications with fee waived.

## Entry and exit
- Comes from: 9 Applications
- Goes to: 9

## Fields and content
- Wizard: Upload (Excel or CSV, round number), Map columns, Preview (rows to add, skipped duplicates, errors), Result
- Source file kept for audit

## Rules and validation
- Rows need child name and date of birth
- Duplicates skipped (same first name + date of birth)
- Seats limited to RTE reserved seats in the entry class
- No fee, no test

## States to draw
Upload, Map, Preview with errors, Preview clean, Result, Failed (static).

## Locked fields
- Import: Disabled with reason while errors exist

## Exact copy
- Import RTE list
- Round
- <n> applications added. <m> skipped.
- Nothing is saved yet

## Components
Wizard shell, stepper, file upload, select, table, alert, progress bar, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/rte-import`. Four steps: Upload (round number, .xlsx or CSV, template download), Map columns (we guess from the headings; first name and date of birth are required), Preview (counts, rows with the problem, errors first; the first 100 rows are listed) and Result. The file is read in the browser and sent to the server with the mapping; nothing is saved until Import, and Import is disabled with a reason while any row has an error or when every row is a duplicate. Rows without gender are added as Other (QC4). Seats are limited to the RTE seats left in the entry class ("No RTE seat left"). The file name and round are kept in Earlier imports for audit. If the school has no RTE entry class or the year is locked, the page says why and links to Admission settings.
