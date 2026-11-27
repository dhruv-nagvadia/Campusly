# 4. Owner details

Flow folder: `2-organization-onboarding` | Path: A self sign-up and B step 2 | Role: Owner (A) or Platform admin (B) | Brief: `0-requirements.md`

## Purpose
Record who owns the organization. Every field shows a one-line "Why we ask" under it, taken from the brief field table (section 3).

## Entry and exit
- Comes from: 3 Trust basics
- Goes to: 5 Plan and trial

## Fields and content
- Owner full name, 2 to 80. Why: "Printed on messages and used in the invite."
- Owner mobile. A: already verified, read-only with a tick. B: typed by the admin. Why: "This is the owner sign-in. Only platform support can change it later."
- Owner email, required for A. Why: "For sign-in by email and for invoices." Not asked in B; the owner adds it at first sign-in.
- Back; Save draft; Next

## Rules and validation
- B: the invite goes to this number; a number that already owns an organization is allowed, but the second trial is refused
- Email format check; confirmed by a link later

## States to draw
A default (mobile read-only), A email error, B default, B filled, B number already owns a Trust (info).

## Exact copy
- Email error: "Enter a valid email, for example owner@demo-trust.example."
- B info: "This number already owns a Trust. A new trial will not be given."

## Components
Stepper, text field with read-only variant, helper text, alert.

## Research notes
Brief fields 3, 4, 5; Q2; R15.
