# 10. Invite landing

Flow folder: `1-login-and-access` | Role: Invitee: Owner, Principal, Trustee, Teacher, Staff | SRS: SRS Phase 1, FL-01-01, Phase 2 US-02-02, US-02-06

## Purpose
Where an invited person arrives from the SMS or WhatsApp link.

## Entry and exit
- Comes from: Invite message
- Goes to: 2 Enter OTP, then flow 3 or the role home

## Fields and content
- "Invited by <name> to <organization / school> as <role>"
- Valid until date
- Mobile prefilled (cannot change)
- Continue to OTP

## Rules and validation
- Valid 7 days; expired and revoked states
- A different mobile cannot accept

## States to draw
Valid, expired, revoked, already accepted.

## Exact copy
- Expired: "This invite has expired. Ask <name> to send a new one."

## Components
Auth card, badge, button.

## Research notes
Role-specific next step: an Owner goes to Trust setup (flow 3).
