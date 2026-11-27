# 19. Console authenticator setup

Flow folder: `1-login-and-access` | Role: Platform admin, Support, Finance | SRS: Phase 1 console (US-01-05, US-01-06) | Brief Q5

## Purpose
At the first console sign-in, connect an authenticator app and save backup codes.

## Entry and exit
- Comes from: 14 Console sign in (no authenticator yet)
- Goes to: Console Overview

## Fields and content
- Step 1: QR code + "Can't scan? Enter this key" (key in groups of 4). Build note: the real QR keeps a light background and quiet zone in Dark OLED too, or scanners fail (the design shows a placeholder)
- Step 2: 6-digit code from the app
- Step 3: 10 backup codes, Download and Copy, checkbox "I saved my backup codes"
- Mobile for the SMS fallback (prefilled, masked)

## Rules and validation
- Setup is required before any console page opens
- Codes are shown once; generating new ones replaces all old codes (logged)
- A lost authenticator is reset by another platform admin (logged)

## States to draw
Scan QR, wrong code, backup codes, done.

## Exact copy
- "Save these codes somewhere safe. Each one works once."

## Components
Auth layout with Stepper, OTP cell, Button, Checkbox, Toast.

## Research notes
Standard TOTP enrolment (Google and Microsoft Authenticator); backup codes prevent lock-out.
