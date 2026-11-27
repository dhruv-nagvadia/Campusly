# 2. Enter OTP

Flow folder: `1-login-and-access` | Role: All school roles | SRS: SRS Phase 1, FL-01-01, US-01-01

## Purpose
Verify the 6-digit code sent by SMS (WhatsApp as second channel).

## Entry and exit
- Comes from: 1 Sign in
- Goes to: 3 Choose workspace if several roles, else the role home

## Fields and content
- Six OTP cells
- Masked number "+91 98xxx x1234" with Change number link
- Resend OTP (after 30 s, countdown shown)
- Verify button

## Rules and validation
- Valid 5 minutes
- 5 wrong tries then blocked 15 minutes, event logged
- Resend after 30 s, SMS plus WhatsApp
- Paste of 6 digits fills all cells

## States to draw
Default, filling, filled, verifying, wrong OTP (cells in error), expired, blocked (timer), too many requests.

## Exact copy
- Wrong: "Incorrect OTP"
- SMS: "<OTP> is your Campusly sign-in code. Valid for 5 minutes. Do not share it." The last line carries the app hash (Android SMS Retriever) and "@<domain> #<OTP>" (WebOTP) so the code fills itself. The template is DLT-registered.

## Components
OTP cell (library: Default/Focus/Filled/Error/Disabled), link, button, toast.

## Research notes
Auto-advance and paste matter on mobile; support OTP autofill chips; never show the OTP in the UI.
