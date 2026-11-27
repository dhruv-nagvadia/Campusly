# 5. Plan and free trial
> **MOVED on 2026-10-17.** Sign-up no longer asks for a plan, add-ons or price. This screen is replaced by the **Plan step and Review and pay of New school** in flow 4 (`docs/flows/4-school-setup/0-requirements.md`, section 15; model in `docs/reference/billing-model.md`). Kept for history only; the page was removed from the app.

Flow folder: `2-organization-onboarding` | Path: A self sign-up and B step 3 | Role: Owner (A) or Platform admin (B) | Brief: `0-requirements.md` (section 15 for prices)

## Purpose
Choose a plan and see exactly what each plan includes. The 14-day free trial starts with no card and no payment. Every field shows a one-line "Why we ask".

## Entry and exit
- Comes from: 4 Owner details
- Goes to: 6 Add-ons and price

## Fields and content
- Three plan cards: name, price per student per year, an "Estimate" tag, and a feature list (see brief section 15). Selected card is highlighted. Prices and feature lists are settings from the plan catalogue.
- Link "Compare all features" opens a comparison list (static panel)
- Trial note: "Start free for 14 days. No payment now. You choose a plan before day 14."
- Block note: "If you do not pay by day 14, your workspace is blocked until you pay. Your data is kept for 1 year."
- Back; Save draft; Next
- B only: admin may switch module flags on or off (Why: "Turn on only what this Trust bought.")

## Rules and validation
- Trial only if no earlier trial exists for the same PAN or owner mobile (BR-23-09); otherwise the trial note is replaced by the not-available warning and a paid plan must be chosen
- Prices shown are estimates until the final price list is set (SRS open question)
- All prices are shown without GST; GST is added on the next screen (rate is a setting, Q3)
- The trial clock stops while Suspended (Q11)

## States to draw
Default (Standard selected), trial not available (static), comparison open.

## Exact copy
- Estimate tag: "Estimate"
- Not available: "A free trial was already used with this PAN or mobile number. Choose a paid plan to continue."

## Components
Plan card, alert, link, stepper, wizard shell.

## Research notes
Brief sections 13 and 15; P23; Indian school ERP price benchmarks (vendor sites, secondary).
