# 15. Platform console two-step verification

Flow folder: `1-login-and-access` | Role: Platform admin, Support, Finance | SRS: SRS Phase 1, FL-01-01 | Brief Q5

## Purpose
Second factor for console users. An authenticator app code is the default, an SMS OTP is the fallback, and a backup code is the last resort.

## Entry and exit
- Comes from: 14 Console sign in
- Goes to: Console Overview (flow 2); 19 Authenticator setup if none is set up yet

## Fields and content
- 6 code cells, label "Code from your authenticator app"
- Links: "Send a code by SMS instead" (masked mobile), "Use a backup code"
- Verify button

## Rules and validation
- Authenticator code: 30 s window; one step either side is accepted
- SMS fallback: same OTP rules as flow 1 (5 min, 5 tries, 15 min block)
- Backup codes: 10 per person, each works once. Using one is logged, and a warning shows when 2 or fewer are left
- 5 wrong codes lock console sign-in for 15 minutes and alert the other platform admins

## States to draw
Authenticator default, wrong code, SMS fallback sent, backup code entry, locked.

## Exact copy
- Wrong: "Incorrect code"
- Locked: "Too many attempts. Try again in 15 minutes."

## Components
OTP cell, Link, Button, Toast, Auth layout.

## Research notes
TOTP is safer than SMS for staff who can see every customer (SIM-swap risk); SMS stays as the fallback.
