# 20. Student fee category

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-06) | Surface: client web staff app; side panel on screen 19.

Role: Administrative Officer, Accountant (edit); Principal and trustees (read)

## Purpose
Say which fee category a child belongs to, so the right amounts and concession rules apply. Visible to fee roles only.

## Entry and exit
- Comes from: 19 Student fee plan (Edit fee category)
- Goes to: back to 19 with dues recalculated for unpaid items

## Fields and content
- **Staff ward** (checkbox) and **Staff member** (search select of Active staff of the Trust; required when ticked).
- **Day scholar or boarder**: read only. "Day scholar", or "Boarder" while the child has an Active enrolment on a service that makes the child a boarder (11b, built; the seeded Hostel). Shown here with "Set by the Hostel service."
- **New or existing**: read only, from the date of joining ("New this year" or "Existing").
- **Management quota**: read only, from the admission.
- Buttons **Save**, **Cancel**.

## Rules and validation
- Staff ward needs a staff member: "Pick the staff member." The staff member must be Active; a Left member makes the row appear in the Concessions staff-left banner.
- Saving recalculates unpaid items only (category row, Staff ward amounts). The change is logged (`logEvent`) with old and new value.
- The category is not shown on the profile Overview or to teachers, Receptionist or Counsellor (privacy: it reveals a parent's job).
- The category only picks which amounts apply. A staff ward discount is a separate Staff ward concession if the school gives one (screen 17); if both a category amount and a concession exist, both apply and the concession is capped at the item amount.

## States to build
Default, Staff ward ticked, Missing staff member error, Saved, Read only, Joined this year.

## Locked fields
- Day scholar or boarder, New or existing, Management quota: read only with their source line.

## Exact copy
- Fee category
- Staff ward
- Pick the staff member.
- Set by the Hostel service.

## Components
Drawer, checkbox, search select, key-value list, button.

## Research notes
Brief section 13 (Q4, C3) and the decisions of 2026-10-18; SRS US-17-06 and FR-17-05.
