# 10. Fee structures

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-05, 08, 13, 16, FL-17-02, 03) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/fees/structures` (menu `/school/fee-structures`). For trustees the menu item opens `/trust/fees`, one card per school (counts of structures by status, items waiting) that open this page for that school.

Role: Accountant (prepares), Principal and Trustee (view, decide on the card), Cashier and Administrative Officer (approved structures only)

## Purpose
See what every class pays this year, what is approved, what is waiting, and what has no structure.

## Entry and exit
- Comes from: sidebar Fee structures, Home, the setup checklist later
- Goes to: 11 Structure builder, 12 Structure detail, 13 Copy last year, 7 Fee heads

## Fields and content
- Year switch (the Flow 6 year picker): each year labelled Current, Upcoming or Closed.
- Banner when classes have no approved structure: "No structure yet for <classes> in <year>. Those students can't be billed."
- Buttons: **New structure**; **Copy <previous year> + 8%** while the chosen year has no structure and an earlier year has (opens screen 13); link "Fee heads".
- One card per structure: name, classes, status badge (Draft, Principal review, Trustee approval, Approved, Returned), "Locked" label when approved, plan chips (Q1 to Q4 or Term 1, Apr 2027 ...), **Annual fee (compulsory)** total, one-time heads marked "new students only", FRC line ("Within" green, "Above by Rs 3,300" red, or "FRC not applied"), "Billing <n> students" when approved, last 3 history events, link "Full history".
- Card buttons by status and role: Edit (Draft or Returned, Accountant), Submit for review (Draft or Returned, within FRC), Open, Create revision (Approved, Accountant). Waiting cards read "Waiting for Principal" or "Waiting for Trustee" with no Edit.
- Cashier and Administrative Officer see approved structures only.

## Rules and validation
- A class is in one structure per year. Closed years are read only for everyone.
- Submit for review is disabled when above the FRC fee, with the reason "Above the FRC-approved fee. Get FRC approval first." (switch "FRC applies" off removes this check).
- The Principal never sees Edit; the approval buttons live on screen 12 and in the inbox.

## States to build
Default, Year with nothing (Copy offer), No structure banner, Closed year read only, Cashier view, Loading, Error, Phone cards, Trust school picker.

## Locked fields
- Submit for review: disabled with the FRC reason. New structure and Edit: not shown for roles without fee setup.

## Exact copy
- Fee structures
- New structure
- No structure yet for <classes> in <year>. Those students can't be billed.
- Waiting for Principal
- Waiting for Trustee
- Annual fee (compulsory)
- Above the FRC-approved fee. Get FRC approval first.

## Components
Page header, year picker, alert banner, card, badge, chip, button, empty state, `QueryState`.

## Research notes
Brief sections 3, 4, 13 (Q1); SRS US-17-05, US-17-13, US-17-16, FL-17-02.
