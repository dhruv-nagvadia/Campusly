# 15. Import history

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Prove what was imported, continue a draft, or roll back a wrong file.

## Entry and exit
- Comes from: 1, 14
- Goes to: 14 (continue draft), Roll back confirm

## Fields and content
- Table: file name, type, date, user, rows, status (Draft, Imported, Failed, Rolled back), actions Continue, Roll back
- Roll back modal with count

## Rules and validation
- Roll back within 24 hours and only when no student has fees, attendance or marks
- Draft expires after 7 days

## States to draw
Default, Roll back confirm, Roll back refused, Empty.

## Locked fields
- Roll back: Disabled after 24 hours or when data exists, with reason

## Exact copy
- Import history
- Draft
- Imported
- Rolled back
- Roll back
- This import cannot be rolled back because <reason>.

## Components
Table, badge, modal (Destructive), alert, empty state.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/imports`, page `src/features/studentImport/pages/ImportHistoryPage.tsx`. Lists import jobs with status (Draft, Imported, Rolled back), row counts, user and date, and provides a 24-hour Roll back button with confirmation modal (refused with reason if subsequent edits were made; retired admission numbers stay permanently archived).

