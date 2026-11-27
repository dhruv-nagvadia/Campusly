# 10. Application detail

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Counsellor, Coordinator, Principal

## Purpose
Verify documents, hold the interaction, send to Principal and follow the timeline.

## Entry and exit
- Comes from: 9, 8
- Goes to: 11 Principal decision, 12 Offer, 13 Confirm admission

## Fields and content
- Header: child, class, quota, stage, application no.
- Documents card: checklist with status Missing / Uploaded / Verified / Rejected, Verify, Reject (reason), Upload
- Interaction card (non-RTE, class at or above setting): date, time, result, remarks
- Decision card
- Timeline
- Buttons: Send to Principal (all mandatory verified), Withdraw

## Rules and validation
- Documents verified only when every mandatory is Verified
- No interaction for RTE or entry class
- Send to Principal needs interaction result where required
- Withdraw keeps the record

## States to draw
Documents pending, Documents verified, Interaction scheduled, Awaiting Principal, Offer sent, Admitted, RTE application, Withdrawn.

## Locked fields
- Interaction: hidden for RTE with line "No test or interaction for RTE applicants"
- Send to Principal: Disabled until documents verified with reason

## Exact copy
- Application
- Verified
- Missing
- Send to Principal
- No test or interaction is held for RTE applicants.

## Components
Page header, card, list item, badge, file upload, date field, textarea, timeline item, button, alert.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/applications/:applicationId`, page `src/features/admissions/pages/ApplicationDetailPage.tsx` with `parts/DocumentsCard.tsx`, `InteractionCard.tsx` and `ActionModals.tsx`. Header: child name, application number, class, year, stage, quota, age and "No seat" badges; buttons Withdraw, Record admission fee, Extend offer, Send to Principal, Decision, Confirm admission (each shown only when the stage and role allow it; a button that is shown but off carries the reason as its title and in the "Next step" alert). Main column: Documents (progress bar, Verify, Reject with a reason in a dialog, Upload or Upload again, verified papers cannot be replaced, rejected papers show the reason), Interaction (schedule date, time, mode; record result and remarks; a line for RTE and for classes below the setting: "No test or interaction is held for RTE applicants."), Decision (decisions with notes, waitlist position, offer with validity, fee and payment, link to the Waitlist), Timeline (newest first). Side column: Child, Parents and address, Registration (receipt, enquiry link), Parent links with Copy link. Banners for Admitted (admission number and link to the student), Rejected, Withdrawn, Expired, age relaxation and No seat. Withdraw asks for a reason and keeps the record. Questions: QD3, QD8.
