# 18. App unlock

Flow folder: `1-login-and-access` | Role: Trustee, Principal (Management app), Parent | SRS: US-25-01, BR-25-07, US-34-03, US-54-09 | Brief Q2

## Purpose
Protect money figures and the parent side of a shared phone with the phone's own lock.

## Entry and exit
- Comes from: Management app opened after 15 min idle (configurable); 16 parent card; outing approval in the Parent app
- Goes to: the screen that asked for it

## Fields and content
- Lock icon, "Unlock Campusly", system prompt (fingerprint, face or screen lock)
- Fallback when the phone has no lock or the prompt fails: "Use a code by SMS" (OTP cells as in 2)
- Sign out link

## Rules and validation
- No app PIN (brief Q2)
- 3 failed system prompts offer the SMS code
- Money figures stay hidden ("₹ ••••") until unlocked

## States to draw
Prompt shown, failed, no phone lock (SMS code), money figures hidden behind the lock, unlocked (figures shown: end of the happy path).

## Exact copy
- Lock screen: "Unlock Campusly" / "Use your fingerprint, face or screen lock to open the app." Buttons: Unlock, Sign out. The fingerprint/face prompt itself is drawn by the phone (system UI), not by Campusly, so it is not drawn
- Failed 3 times: "We couldn't confirm it's you after 3 tries. Use a code by SMS instead." Buttons: Use a code by SMS (primary), Try again, Sign out
- No lock: "Your phone has no screen lock, so we sent a 6-digit code to +91 98xxx x3210." OTP cells, "Resend code in 0:30", Verify, Sign out
- Amounts hidden (Management app, Today tab; tabs Today, Approvals, Dues per FR-25-01; demo tab bar until the library has it): Info alert "Amounts are hidden until you unlock the app." action Unlock; money tiles show "₹ ••••", non-money tiles stay visible

## Components
Empty state, Button, Link, OTP cell; mobile layout.

## Research notes
Indian banking apps use the device lock for re-entry; it avoids one more PIN to forget.
