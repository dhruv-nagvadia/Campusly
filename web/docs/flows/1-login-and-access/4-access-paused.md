# 4. Organization or school suspended

Flow folder: `1-login-and-access` | Role: All school roles | SRS: SRS Phase 1, FL-01-01, US-01-07, BR-01-05

## Purpose
Tell users clearly that access is paused while their data is kept.

## Entry and exit
- Comes from: 2 Enter OTP; 3 Choose workspace
- Goes to: 3 Choose workspace or sign out

## Fields and content
- Icon, title, reason line, support contact (phone, email)
- Button: Sign in to another workspace (if any)
- Sign out

## Rules and validation
- Shown for organization suspended and school suspended
- Another active workspace stays reachable

## States to draw
Organization suspended, school suspended, with and without another workspace.

## Exact copy
- "This organization is suspended. Contact Campusly support. (decided 2026-10-16)"

## Components
Empty/pause state (C8), button.

## Research notes
Do not show amounts owed to non-admin roles; owners may see a Billing overdue note with a pay link (later flow).
