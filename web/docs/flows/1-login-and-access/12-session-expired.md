# 12. Session expired

Flow folder: `1-login-and-access` | Role: All | SRS: SRS Phase 1, FL-01-01, US-01-04

## Purpose
Idle timeout (12 h web, 30 days mobile, same for every app; brief Q1) or forced logout.

## Entry and exit
- Comes from: Any screen
- Goes to: 1 Sign in

## Fields and content
- Message, Sign in again; return to the same workspace

## Rules and validation
- Causes: idle, signed out from Devices, log out everywhere, removed or Left (sessions end at once), role ended
- After sign-in, return to the same workspace and page if it is still allowed

## States to draw
Idle timeout, forced logout by an admin, signed out everywhere.

## Exact copy
- "You were signed out. Sign in again to continue."

## Components
Pause state, button.

## Research notes
-
