# 12. Structure detail and approval view

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-10 to 14, FL-17-04) and Phase 21 (US-21-12) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/structures/:structureId`.

Role: Accountant (prepares and submits), Principal (reviews), Trustee Owner or Approver (approves and locks), others view

## Purpose
Show one structure with its approval steps and history, and let each person do their step.

## Entry and exit
- Comes from: 10 Fee structures, 11 after saving, 1 and 2 (request detail link), a notification
- Goes to: 11 (Edit), 14 (Create revision), 3 (decision boxes)

## Fields and content
- Header: name, year, classes, status badge, "Locked" when approved, version.
- Step line: **Draft, Principal review, Trustee approval, Approved** with the current step marked; Returned shows the reason from the last Return or Reject.
- Heads table with amounts by Base and category columns; totals Annual fee (compulsory), One-time (new students only); optional heads listed without totals.
- FRC card: FRC-approved fee, order reference, "Within" or "Above by Rs X" (or "FRC not applied").
- Instalments: label, months, due date, amount per head.
- Billing card (Approved only): "Billing <n> students" and the classes billed.
- Full history, newest first, each with date, text and name: Created, Edited, Copied from 2026-27 with 8% increase, Submitted, "Reviewed by Principal; sent to Trustee", "Returned: <reason>", "Approved by Trustee; locked for the year", Superseded by version <n>.
- Buttons by status and role: Draft or Returned, Accountant: **Edit**, **Submit for review**. Principal review, Principal: **Send to Trustee**, **Return**. Trustee approval, Owner or Approver: **Approve & lock**, **Reject**. Approved, Accountant: **Create revision**. Versions list (current and Superseded) when revisions exist.

## Rules and validation
- Edit is hidden while the status is Principal review or Trustee approval; to change it an approver returns it first.
- Send to Trustee, Return, Approve & lock and Reject use screen 3 (notes of 10 or more characters for Return and Reject) and the request engine: the maker is the Accountant who submitted; the Principal can never give the final approval; if the Principal prepared the structure the Principal step is skipped and the request goes to a Trustee.
- When approved: status Approved, locked for the year, fee items are created for every Active student of the covered classes in that year (for an Upcoming year, the students already admitted into it), by head, category and instalment; the Accountant and Principal are notified.
- Billing rules: RTE students owe nothing for the covered heads and the full amount becomes an RTE concession; one-time heads only for students who joined in this year; sibling and hand-granted concessions apply as in screen 19.
- A student who joins a covered class later is billed from the same structure when the admission is confirmed or the class changes.
- Closed years are read only. Approved structures are never edited, only revised.

## States to build
Draft, Principal review (as Accountant, as Principal), Trustee approval (as Trustee, as Principal), Approved and locked, Returned with reason, Superseded, Closed year, Cashier view (approved only), Loading, Error, Not found, Phone layout.

## Locked fields
- Edit: not shown when waiting or approved. Banner when locked: "Locked for <year>. Changes need a revision approved the same way."

## Exact copy
- Send to Trustee
- Return
- Approve & lock
- Reject
- Create revision
- Locked for <year>. Changes need a revision approved the same way.
- Reviewed by Principal; sent to Trustee
- Approved by Trustee; locked for the year

## Components
Page header, step line, table, key-value list, timeline list, badge, alert, button group, decision dialogs (screen 3), `QueryState`.

## Research notes
Brief sections 3 and 4; SRS US-17-10 to US-17-14, FR-17-09 to FR-17-11, FL-17-04, US-21-12, BR-17-01 to BR-17-04, BR-21-09.
