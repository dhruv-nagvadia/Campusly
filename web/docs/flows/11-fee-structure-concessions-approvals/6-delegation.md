# 6. Delegation while away

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 21 (US-21-13, FL-21-06, BR-21-07) | Surface: client web staff app; a card on screen 5 (Trust Owner) and a side panel opened from screen 1 (Principal).

Role: Trustee Owner (Trustee requests); Principal (Principal-level requests of the school, to a Vice Principal)

## Purpose
Keep requests moving while an approver is away, with a clear record.

## Entry and exit
- Comes from: 5 Approval rules (card), 1 Approvals inbox ("Delegation while away")
- Goes to: back to the same page

## Fields and content
- Card "Delegation while away": Member (select), Until (date), tick **Delegation on**, button **Save delegation**, status label "Active until <date>" or "Off".
- Trustee version: members are accepted members of the Trust at Owner, Full access or Approver level, never the person themself (working rule: a View only member cannot approve, so is not offered).
- Principal version: the staff of the school who hold a Vice Principal leader record, for Principal-level requests of that school only.
- After saving: "<name> can approve Trustee requests until <date>" (or "Principal requests"). Unticking and saving shows "Delegation off" and stops it at once.

## Rules and validation
- Until: today or later ("Pick today or a later date."). Delegate must be another accepted member.
- The delegate sees the requests of that role in screen 1 and approves them; the OTP goes to the delegate's own mobile; the history reads "Approved by <delegate> (delegate of <person>)".
- A delegate can never approve a request they raised.
- The delegation turns off by itself the day after the Until date (worked out when read; no timer in the mock).
- Only an Owner changes the Trustee delegation; only the school's Principal changes the Principal delegation. Others see the card disabled.
- Saving and turning off write `logEvent`; Owners and the delegate are notified (outbox).

## States to build
Default off, On, Expired (shows "Off"), Field error, Saving, Saved, Read only for non-Owners, No other members to choose.

## Locked fields
- Save delegation: disabled for roles that cannot set it, with "Only an Owner can set a delegate." or "Only the Principal can set a delegate."

## Exact copy
- Delegation while away
- Delegation on
- Save delegation
- Delegation off
- Active until <date>

## Components
Card, select, date field, checkbox, button, status badge, toast.

## Research notes
Brief sections 3 and 4; SRS US-21-13, FL-21-06, BR-21-07.
