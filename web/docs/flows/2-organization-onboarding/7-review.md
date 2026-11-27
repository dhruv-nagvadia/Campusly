# 7. Review and start

> **Changed on 2026-10-17.** Sign-up is now 3 steps (Trust, Owner, Review). Review shows no price; it has a "Plan and free trial" note instead: price and payment are asked per school when a school is added (flow 4).

Flow folder: `2-organization-onboarding` | Path: A self sign-up and B step 5 | Role: Owner (A) or Platform admin (B) | Brief: `0-requirements.md`

## Purpose
Let the person check everything before the organization is created. Every field shows a one-line "Why we ask" under it, taken from the brief field table (section 3).

## Entry and exit
- Comes from: 6 Add-ons and price
- Goes to: 8 Welcome (A) or 10 Created (B)

## Fields and content
- Summary cards with Edit links: Trust (name, city, PAN), Owner (name, mobile, email), Plan and trial (plan, add-ons, estimated total, trial end date)
- A: checkbox "I agree to the Terms of use and the Privacy notice" with links. Why: "Needed to create your workspace."
- B: invite preview "Aarav Sharma will get an SMS and WhatsApp link valid for 7 days."
- Buttons: Create organization (A: Start my free trial); Back; Save draft

## Rules and validation
- Create is one action: organization, storage folder, owner role (A) or invite (B), audit event
- Trial end date = today plus 14 days

## States to draw
Default, creating, A terms not ticked (button disabled).

## Exact copy
- Button A: "Start my free trial"; B: "Create organization"
- Creating: "Setting up your workspace..."

## Components
Summary card, checkbox, buttons, loading state.

## Research notes
Brief section 8 rule 2; section 14; privacy notice from flow 1 screen 17.
