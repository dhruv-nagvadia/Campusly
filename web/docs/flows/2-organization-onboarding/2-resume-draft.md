# 2. Resume your setup

Flow folder: `2-organization-onboarding` | Path: A self sign-up | Role: Returning client | Brief: `0-requirements.md`

## Purpose
After OTP, a person with a saved draft continues where they left (Q5, Q10). Drafts are kept 1 year and belong to the verified number.

## Entry and exit
- Comes from: flow 1 screen 2 (OTP) with a draft for the number
- Goes to: the step where they stopped (3 to 6), or Start again

## Fields and content
- Title "Welcome back"; draft card: Trust name (if entered), step reached, saved date, "Kept until <date>"
- Buttons: Continue setup; Start again (confirm)

## Rules and validation
- Start again deletes the draft after a confirm
- A draft older than 1 year is deleted and a new one starts

## States to draw
Default, confirm start again, draft expired.

## Exact copy
- Text: "Your Trust setup is saved. Continue where you left."
- Confirm: "Start again? What you entered will be deleted." Buttons: Delete and start again, Keep my setup
- Expired: "Your saved setup was removed after 1 year. Start again to set up your Trust."

## Components
Auth layout, card, buttons, confirm dialog.

## Research notes
Q5, Q10. Deletion after 1 year is a product rule set by the user.
