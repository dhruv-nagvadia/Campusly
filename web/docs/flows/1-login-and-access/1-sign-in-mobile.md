# 1. Sign in (mobile number)

Flow folder: `1-login-and-access` | Role: All school roles | SRS: SRS Phase 1, FL-01-01, US-01-01

## Purpose
First screen of the product for every school user. One mobile number is one person and one login (BR-01-02).

## Entry and exit
- Comes from: App or web launch; sign-out; session expired
- Goes to: 2 Enter OTP; Create a Trust account (flow 3)

## Fields and content
- Mobile number (+91 fixed prefix, 10 digits)
- Send OTP button
- Links: Sign in with email (only if the organization allows), Create a Trust account (14-day trial)

## Rules and validation
- 10 digits, first digit 6-9; leading +91 or 0 removed
- No active account: show the no-account message, send nothing
- OTP limit: 5 per number per hour

## States to draw
Default, focused, filled, invalid number, no account, sending (button loading), too many requests (shows when to retry), organization suspended.

## Exact copy
- Invalid: "Enter a valid 10-digit mobile number"
- Unknown: "No active account uses this number. Check it, or contact your school office to add it." Below it: "Starting a new school? Create a Trust account" (brief Q4)

## Components
Auth card layout (brand panel + form), phone input, button, checkbox, link, toast.

## Research notes
India expects phone-first sign-in. No "Remember this device" option: the session rule is fixed (web 12 h, mobile 30 days idle; brief Q1). Keep the card narrow; mask the number on the next screen.
