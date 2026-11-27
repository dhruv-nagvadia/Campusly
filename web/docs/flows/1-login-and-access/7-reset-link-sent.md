# 7. Reset link sent

Flow folder: `1-login-and-access` | Role: Staff on web | SRS: SRS Phase 1, FL-01-01

## Purpose
Confirm the reset email was sent.

## Entry and exit
- Comes from: 6 Forgot password
- Goes to: 8 Set new password (from the email link)

## Fields and content
- Message, Resend (after 30 s), Back to sign in

## Rules and validation
- Link valid 30 minutes

## States to draw
Default, resent toast.

## Exact copy
- "Check your email"

## Components
Confirm state, button, toast.

## Research notes
-
