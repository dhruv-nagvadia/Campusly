# 8. Set new password

Flow folder: `1-login-and-access` | Role: Staff on web | SRS: SRS Phase 1, FL-01-01, US-01-02

## Purpose
Choose a new password after a reset link or a first invite on web.

## Entry and exit
- Comes from: Email link
- Goes to: 1 Sign in

## Fields and content
- New password
- Confirm password
- Rules shown as helper text under New password ("At least 8 characters, with a letter and a number"); the error state names the unmet rule. A separate checklist component is not in the library.
- Save password

## Rules and validation
- Must meet policy and match confirm
- Link is single use

## States to draw
Default, rules partly met, mismatch, link expired, success.

## Exact copy
- Policy error shows the unmet rule

## Components
Password input with rule list, button.

## Research notes
-
