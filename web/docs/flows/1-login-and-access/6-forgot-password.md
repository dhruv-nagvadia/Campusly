# 6. Forgot password

Flow folder: `1-login-and-access` | Role: Staff on web | SRS: SRS Phase 1, FL-01-01, US-01-02

## Purpose
Start a reset for an email account.

## Entry and exit
- Comes from: 5 Sign in with email
- Goes to: 7 Reset link sent

## Fields and content
- Email
- Send reset link
- Back to sign in

## Rules and validation
- Always show success; never reveal whether the email exists

## States to draw
Default, sending, error (invalid email).

## Exact copy
- Neutral: "If this email has an account, we sent a link."

## Components
Input, button, link.

## Research notes
Avoid account enumeration.
