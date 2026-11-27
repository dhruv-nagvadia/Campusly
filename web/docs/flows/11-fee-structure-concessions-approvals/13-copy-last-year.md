# 13. Copy last year

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-08, FL-17-03) | Surface: client web staff app; dialog on screen 10.

Role: Accountant

## Purpose
Create draft structures for a new year from last year's, with a percentage increase, without retyping.

## Entry and exit
- Comes from: 10 Fee structures (button "Copy 2026-27 + 8%")
- Goes to: back to 10 with the new drafts listed

## Fields and content
- Title "Copy 2026-27 structures". Increase in percent (number, default 8, 0 to 50). A note: "Compulsory heads go up by this percent and are rounded to Rs 100. One-time heads are copied without change."
- Buttons **Copy 2026-27 + 8%** (the label follows the number) and **Cancel**.
- Result message: "Drafts created. Check the FRC limit before submitting." and, if any class does not exist in the new year, "Skipped classes: <list>".

## Rules and validation
- Offered only when the chosen year has no structure and an earlier year has structures. The earlier year can be any year with structures (default the latest).
- One Draft per old structure: same classes (minus classes missing in the new year), same plan with due dates moved to the new year, FRC switch and FRC fee copied. Each draft's history reads "Copied from 2026-27 with 8% increase".
- A copied amount above the FRC fee shows "Above by Rs X" on the draft, so the Accountant fixes it before submitting.
- Percent outside 0 to 50: "Enter a percent from 0 to 50."
- Writes `logEvent`.

## States to build
Default, Zero percent, Error, Submitting, Done with skipped classes, Nothing to copy (button not shown).

## Locked fields
- Button not shown for roles without fee setup.

## Exact copy
- Copy 2026-27 + 8%
- Drafts created. Check the FRC limit before submitting.

## Components
Modal, number field, alert, button.

## Research notes
Brief section 3; SRS US-17-08, FL-17-03, FR-17-07.
