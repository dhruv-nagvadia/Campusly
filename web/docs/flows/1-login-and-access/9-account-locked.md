# 9. Account locked

Flow folder: `1-login-and-access` | Role: Staff | SRS: SRS Phase 1, FL-01-01, US-01-02

## Purpose
Explain a lock after too many failed attempts and the way back.

## Entry and exit
- Comes from: 5 Sign in with email; 2 Enter OTP (blocked)
- Goes to: 1 Sign in

## Fields and content
- Message, time remaining, Use OTP instead, Contact support

## Rules and validation
- Auto unlock after 15 minutes (configurable)

## States to draw
Email lock, OTP block.

## Exact copy
- "Too many attempts. Try again in 15 minutes or use OTP sign-in."

## Components
Pause state, button.

## Research notes
-
