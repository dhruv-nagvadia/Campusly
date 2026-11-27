# 17. Grant a concession

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 18 (US-18-11, 13, FL-18-06) and Phase 21 (US-21-03, 05) | Surface: client web staff app; side panel on screens 16 and 19.

Role: Accountant (maker). Approved by the Principal or a Trustee by the matrix.

## Purpose
Give a special-case concession (staff ward, merit, hardship) with a reason, a source of funds and a document, but only with approval.

## Entry and exit
- Comes from: 16 Concessions, 19 Student fee plan (Grant a concession)
- Goes to: 2 Request detail (after "Sent to the Principal (REQ-1047)" or "Sent to the Trustee (REQ-1047)")

## Fields and content
- Student (search by name or admission number; Active students with an approved structure only).
- Concession (select of rules that are On and With approval: Staff ward, Merit scholarship, Hardship support).
- Value: radio **Percent of tuition** or **Fixed amount**; the heads it applies to (default tuition).
- **Funded from** (required; the Trust's sources: Trust scholarship fund, Welfare fund, Alumni fund, Government scholarship, Waived with no fund). Government scholarship adds Scheme name and Reference.
- Reason (required, at least 10 characters). Supporting document (PDF, JPG, PNG, up to 5 MB; mark sheet, staff ID, income proof).
- Live line: "Value for this year: Rs 6,000" and "Needs the Principal" or "Needs the Trustee" from the matrix (the rupee value for the remaining instalments counts).
- Note: "Nothing changes on the student's dues until it is approved."
- Buttons **Send for approval**, **Cancel**.

## Rules and validation
- Percent more than 0 and up to 100, or a fixed amount more than 0 and not above the yearly total of the target heads; never both: "Enter a percent or an amount".
- Reason empty: "Required". Short: "Write at least 10 characters."
- One hand-granted concession of the same type per student per year: "This student already has this concession this year. End it first."
- Staff ward needs the student's fee category Staff ward (screen 20): otherwise "Set the student's fee category to Staff ward first."
- A fixed amount is spread over the target items in proportion to their amounts; a concession never exceeds an item amount.
- The concession is saved as Pending with the request; it does not touch dues until approved. A request already open for that student and type is refused with its number.
- Does not carry to the next year; raise it again.

## States to build
Empty, Filled percent, Filled fixed, Government scholarship extra fields, Field errors, Submitting, Sent (two messages), Student without approved structure, Already has concession.

## Locked fields
- Student picker: students without an approved structure are listed disabled with "No approved fee structure for <class> in <year>."

## Exact copy
- Grant a concession
- Funded from
- Send for approval
- Sent to the Principal (REQ-1047)
- Nothing changes on the student's dues until it is approved.
- Enter a percent or an amount

## Components
Drawer, search select, radio group, number field, select, `TextArea`, file field, alert, button.

## Research notes
Brief sections 3, 4 and 13; SRS US-18-11, US-18-13, US-21-03, US-21-05, BR-18-07, BR-18-08, BR-18-10.
