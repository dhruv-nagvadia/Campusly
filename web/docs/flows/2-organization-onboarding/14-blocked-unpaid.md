# 14. Blocked until payment (client view)

Flow folder: `2-organization-onboarding` | Path: A and B, client | Role: Owner and staff | Brief: `0-requirements.md`

## Purpose
When the trial ended or a payment is missed, every action is blocked; sign-in and the pay screen remain (Q12).

## Entry and exit
- Comes from: any sign-in while the billing state blocks use
- Goes to: pay screen (P23, later flow); data export request (owner only)

## Fields and content
- Title "Payment is needed to continue"; owner sees Pay now and Request my data; others see "Ask the owner to pay"
- Shows how long data is kept (1 year)

## Rules and validation
- After payment the workspace continues exactly as it was
- Only the owner can request an export (Q12)

## States to draw
Owner view, other-user view, export requested.

## Exact copy
- "Your workspace is blocked until payment. Your data is kept for 1 year from <date>. After you pay, everything continues as it was."
- Others: "Ask the owner of Demo Education Trust to pay."

## Components
Auth layout, alert, buttons.

## Research notes
Q12, Q13; replaces the SRS read-only rule (note to P23).
