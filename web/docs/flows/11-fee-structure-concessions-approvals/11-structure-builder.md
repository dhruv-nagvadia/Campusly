# 11. Structure builder (new and edit)

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-05 to 07, 09, 10, FL-17-02) | Surface: client web staff app (1440 x 900), with sidebar; one long page with sections. Routes: `/schools/:schoolId/fees/structures/new?yearId=` and `/schools/:schoolId/fees/structures/:structureId/edit`.

Role: Accountant

## Purpose
Build one price list for a group of classes in a year: heads, amounts, instalments, due dates and the FRC limit.

## Entry and exit
- Comes from: 10 Fee structures (New structure, Edit), 14 (revision uses the same sections)
- Goes to: 12 Structure detail after Save draft or Submit for review

## Fields and content
1. **Name** (required, up to 60) and the year (read only).
2. **Classes**: tick list of the year's classes; a class already in another structure of the year is greyed with the hint "Greyed classes already have a structure this year".
3. **Instalment plan** (radio): Monthly 12, Quarterly 4, Half-yearly 2, Annual 1. Below it the instalments with default due dates (the 10th of the first month of each period) that can be edited.
4. **Amounts**: a table, one row per active Compulsory and One-time head (Optional service and Ad-hoc heads are not listed). Column **Base**; buttons **Add category column** for Boarder and Staff ward (leave a cell empty to use the base amount). One-time heads are marked "new students only".
5. **FRC**: switch "FRC applies"; when on, **FRC-approved annual fee** and **FRC order reference**.
6. **Totals**, always separate: Annual fee (compulsory), One-time (new students only), and the FRC line "Within" or "Above by Rs X".
- Buttons: **Save draft**, **Submit for review**, **Cancel**.

## Rules and validation
- Pick at least one class ("Pick at least one class"). At least one compulsory head with an amount. Amounts are whole rupees from 0 to 99,99,999.
- Per-instalment heads split evenly, rounded down to Rs 10, the remainder in the last instalment; Annual heads fall in the first instalment. The split is shown per instalment.
- Due dates: inside the academic year and later than the one before ("Due date must be inside the year and later than the one before.").
- FRC applies and no amount: "Enter the FRC-approved fee". Above the FRC fee the draft saves but Submit for review is disabled with "Above the FRC-approved fee. Get FRC approval first."
- Student category: one amount row is used per student, Boarder first, then Staff ward, else Base. RTE children are not a column; their covered heads become an RTE concession (screen 16).
- Edit only in Draft or Returned; each edit adds "Edited" with the name and date to the history. A year that is Closed cannot take a structure.
- If the Principal is the person who prepared it, the review step goes to a Trustee (shown after submit).

## States to build
New empty, Filled, Greyed classes, Category column added, Above FRC (Submit disabled), Field errors, Saving, Saved as draft ("Saved as draft"), Submitted ("Sent to the Principal for review"), Loading, Not found, Locked (opens read only), Phone layout (sections stack, the amounts table scrolls inside its card).

## Locked fields
- Submit for review: disabled with the FRC reason. Whole page read only unless the structure is Draft or Returned.

## Exact copy
- Saved as draft
- Sent to the Principal for review
- Pick at least one class
- Enter the FRC-approved fee
- Greyed classes already have a structure this year

## Components
Page header, section cards, checkbox list, radio group, number field, editable table with a scroll wrapper, switch, date field, alert, button, `WizardActions`-style footer.

## Research notes
Brief sections 3, 4 and 13 (Q1, Q4); SRS US-17-05 to US-17-10, FR-17-04 to FR-17-08, validation list of Phase 17.
