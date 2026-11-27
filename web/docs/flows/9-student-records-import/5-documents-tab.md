# 5. Documents tab

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office staff (upload only), Principal

## Purpose
Know which papers are missing, collect them, and verify against the original.

## Entry and exit
- Comes from: 3 (Documents tab)
- Goes to: upload file picker, Remind parent

## Fields and content
- Table: document, why needed, status (Missing, Uploaded to verify, Verified), file name, uploaded by and date, verified by and date, actions Upload, Verify, Replace, Remind
- List built from category, RTE, CWSN, previous school and consent (Aadhaar card only if consent)
- Button Remind parent (all missing)

## Rules and validation
- Upload: PDF, JPG or PNG up to 5 MB; otherwise refused with allowed types
- Verify only by Administrative Officer or Principal; Office staff see it Disabled
- Replace keeps the old file as a previous version
- Not matching original: remark and back to Missing

## States to draw
Default, All verified, Upload error (static), Office staff view.

## Locked fields
- Verify: Disabled for Office staff with reason

## Exact copy
- Documents
- Missing
- Uploaded, to verify
- Verified
- Uploaded. Verify it against the original.
- Remind parent
- Please submit these documents for <student>: <list>.

## Components
Table, badge, file upload, button, toast, alert.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Tab Documents (`?tab=documents`), part `src/features/students/parts/DocumentsTab.tsx`. The list follows category, RTE, CWSN, previous school and consent (Aadhaar card only with consent). Table from 1024px, cards below. Per paper: status badge (Missing, Uploaded to verify, Verified), file name, version (earlier versions are kept), uploaded by and date, verified by and date, and the buttons Upload or Replace, Verify, Not matching (asks what does not match; the paper goes back to Missing). PDF, JPG or PNG up to 5 MB is checked in the browser and on the server. Office staff can upload; Verify and Not matching are disabled for them with the reason. Remind parent sends the WhatsApp text `Please submit these documents for <student>: <list>.` to the primary guardian. Alerts: upload error, all verified. Deviation: the Not matching remark is kept in the log and reply only (brief section 13, QA5).
