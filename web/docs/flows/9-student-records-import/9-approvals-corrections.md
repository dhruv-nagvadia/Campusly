# 9. Approvals: record corrections

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal, Trustee Owner

## Purpose
Decide correction requests with old value, new value and document in front of you.

## Entry and exit
- Comes from: sidebar Approvals; notification
- Goes to: 3 student profile

## Fields and content
- List: student, field, old value, new value, reason, raised by, date, document link; tabs Pending, Decided
- Buttons Approve, Reject (reason)

## Rules and validation
- Approve disabled for the person who raised it
- Reject needs a reason
- On approve: student field changes, request Approved, log with old and new, warning about issued certificates

## States to draw
Default, Approve done (toast), Reject modal, Maker view (Disabled approve).

## Locked fields
- Approve: Disabled for maker with "You raised this request. Another approver must decide."

## Exact copy
- Record corrections
- Approve
- Reject
- You raised this request. Another approver must decide.
- Certificates issued with the old value: <list> (flow 10b certificates are out of scope for now, user 2026-10-18; the list stays empty until they exist)

## Components
Table, badge, modal, toast, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Route `/schools/:schoolId/students/corrections` (menu redirect `/school/corrections`), page `src/features/students/pages/CorrectionsInboxPage.tsx`, title "Record corrections". Tabs Pending and Decided with counts, 25 per page. Each request shows the student (link to the Corrections tab), field, the current and correct value side by side, reason, who raised it and when, document name, and for decided ones who decided and why. Approve writes the value and thanks with a toast; Reject opens a modal that needs a reason. Approve and Reject are disabled with the reason line for the person who raised the request ("You raised this request. Another approver must decide."), for roles that may not decide and for a frozen school. The parent is told by WhatsApp. The issued-certificates warning stays empty until certificates exist.
