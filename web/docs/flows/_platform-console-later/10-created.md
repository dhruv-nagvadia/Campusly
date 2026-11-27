# 10. Organization created (invite status)

Flow folder: `2-organization-onboarding` | Path: B console | Role: Platform admin | Brief: `0-requirements.md`

## Purpose
Confirm creation and show invite delivery.

## Entry and exit
- Comes from: 7 Review (B)
- Goes to: 11 Organization detail, or 8 list

## Fields and content
- Title "Organization created"; invite status for SMS and WhatsApp (Sent, Not delivered); valid till date
- Buttons: Copy invite link; Resend invite; Open organization (copy link allowed, Q9b)

## States to draw
Default (both sent), delivery failed (Copy link and Resend highlighted).

## Exact copy
- Failed: "The invite could not be delivered. Copy the link and send it to the owner yourself, or try again."
- Copied toast: "Invite link copied"

## Components
Success alert, status rows, buttons, toast.

## Research notes
Brief rule 2, section 10; Q9b; FL-01-04.
