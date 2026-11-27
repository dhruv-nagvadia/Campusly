# 17. Photo bulk upload

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer

## Purpose
Put photos on profiles in one go, matched by admission number.

## Entry and exit
- Comes from: 14 (Photos), 1
- Goes to: 1

## Fields and content
- Upload zip (JPG or PNG, 2 MB each)
- Preview: matched, not matched, rejected, students still without a photo; replace existing (default yes)
- Result and download list of students without a photo

## Rules and validation
- File name is the admission number
- Oversized zip refused: split by class

## States to draw
Upload, Preview, Result, Error (static).

## Locked fields
- Confirm: Disabled until a preview exists

## Exact copy
- Upload photos
- Matched
- Not matched
- Replace existing photos
- <n> photos added

## Components
File upload, table, badge, switch, progress bar, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/photos`, page `src/features/studentImport/pages/PhotoUploadPage.tsx`. In-browser ZIP archive extraction (custom central directory parser in `src/features/studentImport/zip.ts`), matches image file names to student admission numbers, shows matched/unmatched/rejected counts preview, toggle for replacing existing photos, and batch submission.

