# 11. Organization detail

Flow folder: `2-organization-onboarding` | Path: B console | Role: Platform admin | Brief: `0-requirements.md`

## Purpose
Show profile, plan, flags, usage and actions of one organization (US-01-06).

## Entry and exit
- Comes from: 8 list, 9 created
- Goes to: 12 Resend or change invite, 13 Suspend, plan edit, activity log

## Fields and content
- Header: name, city, access status, billing state, trial end
- Profile: PAN, owner, owner invite status, documents "n of 5" (P2)
- Plan, module flags (switches), usage counts (schools, staff, students as counts only)
- Actions: Edit plan, Change flags, Resend invite, Suspend, Activity log
- Each field shows who last changed it

## Rules and validation
- No student, fee or staff records [SRS access]
- Edits are audited; owner mobile change by support only with a reason (R15)

## States to draw
Trial, Active, Suspended (banner), Blocked unpaid, Invite pending.

## Exact copy
- Suspended: "Nobody in this organization can sign in until it is reactivated. Data is kept."
- Blocked: "Payment is due. All actions are blocked until the Trust pays. Data is kept until <date>."

## Components
Header with chips, definition list, switch row, buttons, banner.

## Research notes
US-01-06, 07, 08; Q6, Q12, Q13.
