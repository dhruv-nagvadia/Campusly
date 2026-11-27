# 9. Applications pipeline

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal, Counsellor, Accountant

## Purpose
See all applications of the year with stage, next step and seat availability.

## Entry and exit
- Comes from: sidebar Admissions; 7 after registration
- Goes to: 10 Application detail, 14 Waitlist, 15 Import RTE list

## Fields and content
- Seat availability strip per class: capacity, continuing, admitted, offers held, RTE reserved free, free
- Stage tabs with counts: Registered, Documents verified, Interaction, Awaiting Principal, Offer sent, Waitlisted, Admitted, Rejected
- Table: application no., child, class, quota, stage, next step, age flag, age of application (days)

## Rules and validation
- Seats left 0: row shows "No seat" and Principal approval is blocked except RTE within reserved
- RTE rows tagged
- Rejected and withdrawn kept in tab Closed

## States to draw
Default, Empty (new season), Filtered by stage, No seat in class.

## Locked fields
- Import RTE list: Disabled when RTE entry class not set with reason

## Exact copy
- Applications
- Seats
- Next step
- No applications yet. Register a child from an enquiry.

## Components
Page header, KPI tile, tabs, table toolbar, table, badge, progress bar, empty state, button.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/applications` (menu redirect `/school/applications`), page `src/features/admissions/pages/ApplicationsPage.tsx`. Header buttons Waitlist, Import RTE list (disabled with the reason when the RTE entry class is not set or the role cannot import) and Register a child. Card "Seats": one tile per class (free count, bar, capacity, continuing, admitted, offers held, RTE reserved free, waitlisted; "No seat" badge at 0). Tabs with counts: All open, Registered, Documents verified, Interaction, Awaiting Principal, Awaiting Trustee (only when someone waits), Offer sent, Waitlisted, Admitted, Closed (rejected, withdrawn, expired). Search from 2 letters, Class and Quota filters, Clear filters. Table from 1024px (application no., child, class, quota, stage, next step, flags, age of application), cards below; 25 per page. Flags: RTE and Management badge, "Below minimum age" or "Above usual age", "No seat". Empty states: "No applications yet. Register a child from an enquiry." and "No applications match.". Alerts for no year chosen, no classes in the year, admissions closed for the public links, read only. Questions: QD4.
