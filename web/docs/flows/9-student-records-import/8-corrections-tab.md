# 8. Corrections tab and Request correction

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer (raise), Principal (see)

## Purpose
Change name, date of birth or gender only with a document and approval.

## Entry and exit
- Comes from: 3 (Corrections tab, pencil next to name or date of birth)
- Goes to: 9 Approvals

## Fields and content
- Tab: list of requests (field, old, new, status, raised by, decided by, dates); button Request correction
- Modal Request correction: field (first, middle, last name, date of birth, gender), current value (Disabled), correct value, reason, document upload
- After approval: warning listing certificates and ID cards that carry the old value (**ID cards and flow 10b certificates are out of scope for now, user 2026-10-18; show this warning only once they exist**)

## Rules and validation
- Correct value, reason and document required
- One pending request per field per student
- Maker cannot approve

## States to draw
Default list, Modal default, Modal errors (static), Pending.

## Locked fields
- Current value: Disabled

## Exact copy
- Request correction
- Required
- Attach the supporting document
- Sent to the Principal for approval
- A request for this field is already pending

## Components
Modal (Form), select, text field, file upload, table, badge, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Tab Corrections and certificates (`?tab=corrections`), part `src/features/students/parts/CorrectionsTab.tsx` and the modal `parts/CorrectionModal.tsx` (also opened by the pencils on the Overview). The list shows field, current value, correct value, reason, document name, status badge, who raised and decided it and when. Request correction: field (a field with a pending request is disabled and says "request pending"), current value disabled, correct value (date picker for date of birth, select for gender), reason (5 to 200 characters), supporting document (PDF, JPG or PNG up to 5 MB). Toast: "Sent to the Principal for approval". The certificates warning is not shown (ID cards and certificates are out of scope).
