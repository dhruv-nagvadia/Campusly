# 10. Make owner (OTP)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner

## Purpose
Give Owner level to another Active member, confirmed with an OTP. A Trust can have at most 2 Owners.

## Entry and exit
- Comes from: 7 Governance members
- Goes to: 7 Governance members

## Fields and content
- Title "Make {name} an Owner"
- Text: "Owners control billing and ownership, and can archive schools. You stay an Owner unless you change your own level afterwards."
- OTP field (6 digits) with "OTP sent to {masked mobile}" and Resend
- Buttons: Cancel, Confirm with OTP

## Rules and validation
- Wrong OTP: "Incorrect OTP" and nothing changes
- Not offered when two Owners exist

## States to draw
Default, OTP filled, wrong OTP (static), done toast.

## Exact copy
- Toast: "{name} is now an Owner"

## Components
Modal, text field, button, alert, link.

## Research notes
SRS US-02-10, BR-02-03, BR-02-08; max 2 from brief Q1.
