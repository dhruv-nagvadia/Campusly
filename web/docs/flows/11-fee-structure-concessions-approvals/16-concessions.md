# 16. Concessions

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 18 (US-18-09, 10, 13, 15, 16, FL-18-05, 06) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/concessions` (menu `/school/concessions`). Trustees open it from `/trust/fees` (school picker), rules shown for the Trust.

Role: Trustee Owner or Approver (rules), Accountant (grants), Principal (view, approves within limit)

## Purpose
Show the discount policy and what has been given, by rule and by hand, with the cost.

## Entry and exit
- Comes from: sidebar Fees, Home
- Goes to: 17 Grant a concession, 18 End a concession, 2 Request detail, 19 Student fee plan

## Fields and content
- Two tabs: **Rules** and **Granted by hand**.
- **Rules:** one row each for Sibling concession, Staff ward, RTE 12(1)(c), Merit scholarship, Hardship support: how it works (text), **Automatic** or **With approval**, percent (or "by request"), heads, students, **Value this year** in rupees, **On** switch. Class filter changes the counts and values. The RTE note says "RTE fees are claimed from the State under Section 12(2) of the RTE Act." Banner "Set by the Trust" for people who cannot change them.
- Defaults: Sibling 10 percent on tuition, automatic, for every child except the eldest of the family in the same school (twins: the earlier admission number is the eldest); RTE 100 percent on tuition, computer and lab, examination, automatic, replaces the sibling concession; Staff ward, Merit, Hardship by approval.
- **Granted by hand:** table of student, concession, value for the year, source of funds, reason, raised by, status (Pending, Approved, Rejected, Ended), request number. Buttons **Grant a concession** (Accountant), **End concession** on Approved rows, filter by status and class.
- Banner for the Accountant when a staff member has left: "<n> children have a staff ward concession and their parent no longer works here. Review them." (worked out from Flow 5 staff status when read; each row opens screen 18).

## Rules and validation
- Only a Trustee with Owner or Approver level changes a rule (on or off, percent, heads). Every change is a request to **another** Trustee (action type "concession rule", maker never approves) and applies from the next unpaid instalment; paid instalments and receipts never change (working rule; the SRS asks for approval of a mid-year percent change). Switching a rule off stops it for unpaid instalments only.
- Sibling needs the children linked in one family record in this school; unlinked families get no sibling concession (merge the families in Flow 9 first). A sibling in another school of the Trust does not count.
- A concession never exceeds the item amount. Rules apply in the order: RTE, sibling, approved hand-granted, then the cap.
- Other roles see the switches disabled with the line "Set by the Trust".

## States to build
Rules default, Rule off, Change pending approval, No other trustee to approve ("Another Trustee must approve this change."), Read only, Granted by hand default, Empty, Staff-left banner, Class filter, Loading, Error, Phone cards.

## Locked fields
- Rule switches and percent: disabled for non-trustees ("Set by the Trust") and for Full access and View only. Grant a concession: Accountant only.

## Exact copy
- Concessions
- Rules
- Granted by hand
- Set by the Trust
- Value this year
- RTE fees are claimed from the State under Section 12(2) of the RTE Act.

## Components
Page header, tabs, table (cards on phone), switch, badge, alert banner, filter select, button, `QueryState`.

## Research notes
Brief sections 3, 4 and 11; SRS US-18-09, US-18-10, US-18-13, US-18-15, US-18-16, BR-18-05 to BR-18-10.
