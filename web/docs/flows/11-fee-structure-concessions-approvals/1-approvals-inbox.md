# 1. Approvals inbox

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phases 21 (US-21-07, FR-21-12) | Surface: client web staff app (1440 x 900), with sidebar. Routes: `/schools/:schoolId/approvals` (menu `/school/approvals`) and, for trustees, `/trust/approvals` (all schools, with a school filter).

Role: Principal, Trustee (Owner, Approver), Vice Principal (only while delegated). Trustee Full access sees the list and no buttons. Trustee View only has no Approvals item.

## Purpose
One place to clear every approval in a few minutes: what waits for me first, then what waits for others.

## Entry and exit
- Comes from: sidebar Approvals (the badge shows the count "for you"), Home "Waiting for you", a notification
- Goes to: 2 Request detail, the record behind a request, the old screens for corrections and admissions (see Rules)

## Fields and content
- Header "Approvals". One card "Requests" with the line "N for you · M with others".
- Two tabs: **Waiting for you** and **With others** (Waiting for you is first and selected).
- Filter chips by type: All, Fee structures, Concessions, Student corrections, Admissions, Receipts (shown once Flow 12 raises them). School filter on the Trust page.
- Row: type badge, title (for example "Hardship support Rs 6,000 · Aarav Mehta"), amount where there is one, raised by, school, date, request number REQ-nnnn, state label ("Needs Principal", "Needs Trustee", "Info requested", "Already approved").
- Row buttons for a request the person can decide: **Ask info**, **Reject**, **Approve** (or **Approve with OTP** when the amount is above the OTP limit of that action). Row click opens screen 2.
- A request the person cannot decide shows the reason in place of the buttons: "Needs the Trustee", "You raised this request. Someone else must approve it.", "Already approved", "Your access level cannot approve."
- Button for the Principal: **Delegation while away** (opens screen 6, Principal version). Trustee Owners find delegation on screen 5.

## Rules and validation
- The list is the engine's requests plus, as links, the older approvals that keep their own screens (user decision, 2026-10-18): student record corrections (Flow 9), admission decisions awaiting the Principal or Trustee (Flow 10), registration receipt cancellations (Flow 10). Those rows show "Open" and take the person to the existing screen; they have no Approve button here.
- A Principal sees only the requests of the school they work in. A Trustee with Owner or Approver level sees all schools of the Trust and may also decide Principal-level requests. A Vice Principal sees Principal-level requests of the school only while a delegation is on.
- Deciding applies the change at once, in the same step (screen 3 gives the messages). Two approvers at the same moment: the second sees "Already approved".
- The menu badge counts "for you" across the engine and the old screens and replaces the static badge.

## States to build
Default, Nothing waiting, Loading, Error with retry, Filter with no match, Request the person raised, Request needing the Trustee seen by a Principal, Delegate view, Full access view (no buttons), Phone cards.

## Locked fields
- Approve and Reject: not shown for the maker; for a level that cannot approve, disabled with "Your access level cannot approve."

## Exact copy
- Approvals
- N for you · M with others
- Waiting for you
- With others
- Nothing waiting
- Needs the Trustee
- You raised this request. Someone else must approve it.
- Already approved

## Components
Page header, card, tabs, filter chips, list row, badge, button, empty state, error with retry (`QueryState`).

## Research notes
Brief sections 3 to 5, 13 (Q6); SRS Phase 21 US-21-07, FR-21-12; `docs/reference/roles-and-approvals.md` sections 1, 3 and 5.
