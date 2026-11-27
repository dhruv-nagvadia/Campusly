# 8. Registration fees

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Accountant, Administrative Officer

## Purpose
Account for every registration fee with receipt, mode and reference.

## Entry and exit
- Comes from: sidebar Admissions
- Goes to: 10 Application detail

## Fields and content
- Counters: Today, This season, Cash, UPI and card
- Table: application no., child, amount, mode, reference, collected by, time, receipt, status
- Action: Request cancel (approval)

## Rules and validation
- Receipts are never edited or deleted; cancel needs approval
- RTE applicants do not appear (no fee)
- Until the fee module is live the reference is typed

## States to draw
Default, Cancel request modal, Empty.

## Locked fields
- Request cancel: Disabled for Counsellor with reason

## Exact copy
- Registration fees
- Request cancellation
- Receipts are never deleted. A cancellation needs approval.

## Components
Page header, KPI tile, table, badge, modal (Destructive), empty state.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/schools/:schoolId/admissions/fees`. Four counters (Today, This season, Cash, UPI and card), a table of receipts (cards on phone and tablet) and an info banner "Receipts are never deleted. A cancellation needs approval.". Request cancellation (reason of at least 5 characters) is available to the Administrative Officer and the Principal and disabled with the reason for others; the Accountant or Principal then sees Review request and can approve or refuse; the person who asked can never decide (brief question Q1). RTE children have no fee and are not listed.
