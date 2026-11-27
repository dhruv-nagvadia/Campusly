# 1. Start your Trust (phone)

Flow folder: `2-organization-onboarding` | Path: A self sign-up | Role: New client (becomes owner) | Brief: `0-requirements.md`

## Purpose
First screen for a new client. It is flow 1 screen 1 reached with a number that has no workspace yet. Verifying the number comes first; nothing else is stored before it (Q10).

## Entry and exit
- Comes from: flow 1 screen 1, or a "Start your Trust" link on the sign-in page
- Goes to: flow 1 screen 2 (OTP, reused), then 3 Trust basics (or 2 Resume setup if a draft exists for this verified number)

## Fields and content
- Title "Start your Trust on Campusly"; sub text "Free for 14 days. No card needed."
- Mobile (+91, 10 digits). Why we ask: "We send a code to confirm it is your number. It is also your sign-in."
- Button Send code; link "Already have a workspace? Sign in"
- Three plain lines of what happens next: verify, tell us about your Trust, start the trial

## Rules and validation
- Format: 10 digits starting 6 to 9
- A number that already has a workspace goes to sign-in (flow 1)
- OTP rules as flow 1 screen 2 (reused, no new screen)

## States to draw
Default, filled, sending, format error, number already has a workspace.

## Exact copy
- Error: "Enter a 10 digit mobile number."
- Existing: "This number already has a workspace." Button: Sign in

## Components
Auth layout (no sidebar), text field, button, link, info alert.

## Research notes
Brief section 14 path A; Q9, Q10.
