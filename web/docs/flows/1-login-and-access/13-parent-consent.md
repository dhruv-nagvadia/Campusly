# 13. Parent consent (first sign in)

Flow folder: `1-login-and-access` | Role: Parent | SRS: SRS Phase 1, FL-01-01, Phase 12 consents

## Purpose
Collect verifiable parental consent for a child's data (DPDP Act) at the first sign in.

## Entry and exit
- Comes from: 2 Enter OTP (first time as Parent)
- Goes to: Pick child, then Parent home (later flow)

## Fields and content
- Purposes with toggles (order on screen): school records of your child (required), Aadhaar number (optional), photos and videos, WhatsApp updates, APAAR ID (optional). Every toggle starts Off: DPDP Act section 6(1) needs a clear affirmative action, so nothing is pre-selected
- Link to the privacy notice
- Accept and continue; Decline

## Rules and validation
- The required purpose must be accepted
- Each consent stores wording version, method, date

## States to draw
Default, required missing, accepted, declined (explain the impact).

## Exact copy
- Required missing: "Turn on School records of your child to use the app. The other choices are up to you."
- Accepted (toast): "Your choices are saved"
- Declined: title "You declined consent"; text "Without consent for school records you can't use the parent app. Your child's records stay with Demo School Bopal. You can agree any time by signing in again." Buttons: Review my choices, Sign out
- All consent text carries "Draft: legal review pending"

## Components
Switch, list, button; mobile layout 390x844.

## Research notes
Verification: OTP on the school-registered guardian mobile (DPDP Rules 2025, Rule 10 "reliable details"). All consent text carries a "Draft: legal review pending" tag until a legal adviser confirms it (brief Q8). Comes after 17 Privacy notice.
