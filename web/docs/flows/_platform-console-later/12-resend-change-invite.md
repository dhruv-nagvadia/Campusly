# 12. Resend or change invite

Flow folder: `2-organization-onboarding` | Path: B console | Role: Platform admin | Brief: `0-requirements.md`

## Purpose
Send the owner invite again or change the owner number.

## Entry and exit
- Comes from: 11 Organization detail
- Goes to: back to 10

## Fields and content
- Current owner and invite status; Resend invite (new 7 days, old link cancelled); Change number (new mobile, reason required, platform support only); Copy link

## Rules and validation
- Change number needs a reason (R15); old invite cancelled; audited

## States to draw
Default, change number form, sent toast, expired invite.

## Exact copy
- Toast: "Invite sent to 98765 43210"
- Expired: "This invite has expired. Send a new one."

## Components
Side panel, text field, textarea, buttons.

## Research notes
Brief rules 4 and 5; edge cases.
