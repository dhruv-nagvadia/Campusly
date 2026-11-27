# 13. Suspend and reactivate

Flow folder: `2-organization-onboarding` | Path: B console | Role: Platform admin | Brief: `0-requirements.md`

## Purpose
Block or restore sign-in for an organization.

## Entry and exit
- Comes from: 11 Organization detail
- Goes to: back to 10

## Fields and content
- Confirm dialog with a required reason (text up to 300); buttons Suspend and Cancel; a matching reactivate dialog
- The trial clock stops while suspended (Q11)

## States to draw
Suspend confirm, reactivate confirm, done toast.

## Exact copy
- "Nobody in this organization can sign in until it is reactivated. Data is kept. Free trial days stop counting while it is suspended."

## Components
Dialog, textarea, buttons, toast.

## Research notes
US-01-07; Q6, Q11.
