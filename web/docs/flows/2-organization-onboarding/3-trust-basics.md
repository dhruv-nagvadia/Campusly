# 3. Trust basics

Flow folder: `2-organization-onboarding` | Path: A self sign-up and B step 1 | Role: Owner (A) or Platform admin (B) | Brief: `0-requirements.md`

## Purpose
Collect the minimum to create the organization record: Trust name, city, PAN. Every field shows a one-line "Why we ask" under it, taken from the brief field table (section 3).

## Entry and exit
- Comes from: 1 Start (A) or 9 Organizations list, New organization (B)
- Goes to: 4 Owner details

## Fields and content
- Organization (Trust) name, 3 to 120. Why: "Shown on your invoices and in messages to parents."
- City, 2 to 60. Why: "Used to find duplicates and as the default place of supply for tax."
- PAN of the Trust, 10 characters AAAAA9999A. Why: "Needed for invoices and to give one free trial per Trust. We ask for the PAN card later to confirm it."
- Step indicator "Step 1 of 5"; Save draft; Next

## Rules and validation
- Name trimmed; same name and city shows a warning with a link to the existing organization, allowed after confirm
- PAN format only (no online lookup decided); a PAN with an earlier trial refuses a second trial on screen 5
- Save draft: A is tied to the verified number, B to the admin

## States to draw
Default, filled, PAN format error, duplicate name warning, saving draft, draft saved.

## Exact copy
- PAN error: "Enter a 10 character PAN, for example ABCTE1234F."
- Duplicate: "A Trust with this name in Ahmedabad already exists. Check it before you continue."
- Draft saved: "Draft saved. You can finish later."

## Components
Stepper, text field, helper text, button, alert, link. Wizard layout (no sidebar for A, console layout for B).

## Research notes
Brief section 3 fields 1, 2, 4b; Q15 (PAN required); BR-23-09. Organization type, registration number, GSTIN and documents are asked in flow 3.
