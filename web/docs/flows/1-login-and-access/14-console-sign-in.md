# 14. Platform console sign in

Flow folder: `1-login-and-access` | Role: Platform admin, Support, Finance | SRS: SRS Phase 1, FL-01-01, US-01-05

## Purpose
Separate entry for the SaaS team; not reachable from the school sign in.

## Entry and exit
- Comes from: Console address
- Goes to: 15 Two-step; 19 Authenticator setup on the first sign-in

## Fields and content
- Work email, password, Sign in
- Forgot password (screens 6-8 reused)

## Rules and validation
- Non-admins who open the console address get "Page not found" (US-01-06)

## States to draw
Default, error, locked, session locked.

## Exact copy
-

## Components
Same pattern as the school sign-in screens (Auth layout).

## Research notes
Build under this flow with Auth layout, Text field, Button and OTP input.
