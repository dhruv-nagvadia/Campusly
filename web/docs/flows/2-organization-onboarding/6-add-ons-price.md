# 6. Add-ons and price
> **MOVED on 2026-10-17.** Sign-up no longer asks for a plan, add-ons or price. This screen is replaced by the **Plan step and Review and pay of New school** in flow 4 (`docs/flows/4-school-setup/0-requirements.md`, section 15; model in `docs/reference/billing-model.md`). Kept for history only; the page was removed from the app.

Flow folder: `2-organization-onboarding` | Path: A self sign-up and B step 4 | Role: Owner (A) or Platform admin (B) | Brief: `0-requirements.md` (section 15)

## Purpose
Show the optional features and every extra charge before the Trust agrees, so nothing is a surprise after the trial. Every line shows "Why we ask" or what it is used for.

## Entry and exit
- Comes from: 5 Plan and trial
- Goes to: 7 Review

## Fields and content
- Number of students (estimate for the price): number field, 1 to 20,000. Why: "Used only to show an estimate. You pay for the students you actually enrol."
- Optional features (checkboxes, each with its price and unit): message credits pack, live bus tracking, white-label parent app, data migration and training (one-time)
- Price summary: plan price x students, add-ons, subtotal, "GST extra", and an "Estimated yearly total" line with "Estimate" tag
- Notes: "Payment gateway charges are charged by the gateway, not by Campusly." "SMS and WhatsApp costs beyond your credits are billed at the rate shown."
- Back; Save draft; Next

## Rules and validation
- Nothing is charged during the 14-day trial
- Add-ons can be changed any time after the trial starts; changes apply from the next bill
- GST is shown as "+ GST as applicable" until the rate is set by the tax adviser (Q3)
- Student count 1 to 20,000 (whole number)

## States to draw
Default (no add-ons), add-ons selected, student count error (static).

## Exact copy
- Heading for add-ons: "Optional features (extra charges)"
- Total label: "Estimated yearly total (without GST)"
- Error: "Enter a whole number between 1 and 20,000."

## Components
Text field, checkbox rows, key-value rows, alert, stepper, wizard shell.

## Research notes
Brief section 15; Q3; market benchmarks for message credits and bus tracking (secondary).
