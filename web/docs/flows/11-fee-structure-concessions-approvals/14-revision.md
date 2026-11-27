# 14. Revision of a locked structure

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-14, FL-17-05) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/structures/:structureId/revision`.

Role: Accountant (prepares), Principal and Trustee (approve through the engine)

## Purpose
Change an approved structure during the year (a new FRC order, an error) with the same approval and a clear record.

## Entry and exit
- Comes from: 12 Structure detail (Create revision)
- Goes to: 12 for the new version

## Fields and content
- Two columns: **Approved version** (read only) and **Revision** (editable): amounts by head and category, due dates.
- Fields: **Effective from** (select an instalment that is still unpaid for all, working rule: the first instalment not yet due), **Reason** (required), **FRC order reference**, FRC-approved fee.
- Differences are highlighted line by line. A summary: heads changed, new annual compulsory total, FRC line.
- Buttons **Save draft** and **Submit for review**; **Cancel**.

## Rules and validation
- Only for a structure that is Approved and locked, in a year that is not Closed. One open revision per structure.
- Reason at least 10 characters. Due dates keep the order and stay in the year.
- The approved version keeps billing until the revision is approved. The revision goes through Principal review and Trustee approval like a new structure (action type "structure revision").
- On approval: the old version becomes Superseded; only unpaid and future instalments from the chosen one are re-billed; receipts and paid amounts do not change; an amount already paid above the new figure becomes **credit** on the student's plan; parents are notified (outbox, Flow 12 shows the dues).
- A revision of only a due date follows the same approval; the late fine counts from the new date (Flow 12).
- A rejected revision leaves the approved version unchanged and returns the draft with the reason.

## States to build
Default, Changed lines highlighted, Above FRC (Submit disabled), Reason missing, Submitted, Rejected, Approved (shows Superseded), Loading, Not found, Phone layout (columns stack).

## Locked fields
- Approved version column: read only. Submit for review: disabled above the FRC fee.

## Exact copy
- Create revision
- Effective from
- Reason for the change
- Superseded

## Components
Page header, two-column compare table, select, text area, alert, button, `QueryState`.

## Research notes
Brief sections 3, 4 and 9; SRS US-17-14, FL-17-05, BR-17-04, BR-18-09.
