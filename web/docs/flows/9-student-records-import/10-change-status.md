# 10. Change status

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Mark a student Left, Detained or back to Active with date and reason.

## Entry and exit
- Comes from: 3 (Change status)
- Goes to: 3

## Fields and content
- Modal: current status, new status (Active, Left, Detained; TC issued and Alumni not offered), effective date, reason, note about Transfer Certificate flow

## Rules and validation
- Reason required; date inside the academic year
- Left: leaves active lists from the effective date
- Detained: stays in the same class at promotion
- Back to Active restores the enrolment if a seat is free

## States to draw
Default, Errors (static), Division full on restore.

## Locked fields
- TC issued and Alumni: Disabled with reason

## Exact copy
- Change status
- Reason is required
- Students who leave normally go through the Transfer Certificate flow.
- Status updated

## Components
Modal (Form), select, date field, text area, alert, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Modal on the profile, part `src/features/students/parts/ChangeStatusModal.tsx`. Shows the current status; New status offers Active, Left and Detained (the current one is disabled; TC issued and Alumni are listed disabled with the reason). Effective date (must be inside the academic year) and reason are required. Notes appear for Left (Transfer Certificate flow), Detained and back to Active. A full division on restore shows the server answer `<division> is full (<capacity>)`. The seat counts of divisions, Classes and billing refresh. Toast: "Status updated".
