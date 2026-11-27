# 5. Sign in with email and password (optional)

Flow folder: `1-login-and-access` | Role: Staff on web | SRS: SRS Phase 1, FL-01-01, US-01-02

## Purpose
Optional method a Trust can turn on for desktop users.

## Entry and exit
- Comes from: 1 Sign in (only if enabled)
- Goes to: 3 Choose workspace or role home

## Fields and content
- Email
- Password with show/hide
- Forgot password link
- Sign in button
- Use mobile and OTP instead link

## Rules and validation
- 5 wrong passwords lock the account (15 min)
- Password policy: min 8, letter and number

## States to draw
Default, filled, wrong password, locked (screen 9).

## Exact copy
- Locked: tell the user to use OTP sign in

## Components
Input, password input, button, link.

## Research notes
Same account as the mobile number; email must be verified before first use.
