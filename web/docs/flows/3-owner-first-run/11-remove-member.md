# 11. Remove member (confirm)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access

## Purpose
Remove a member's access, or cancel a pending invite.

## Entry and exit
- Comes from: 7 Governance members
- Goes to: 7 Governance members

## Fields and content
- Title "Remove {name}?"
- Text: "They lose access to {Trust name} immediately. Their past actions stay in the activity log." For a pending invite: "The invite link will stop working."
- Buttons: Cancel, Remove (danger)

## Rules and validation
- Disabled for the last Owner and for yourself (messages in screen 7)
- Sessions for this Trust end at once

## States to draw
Default (member), default (pending invite).

## Exact copy
- Toast: "Access removed"

## Components
Modal, button, alert.

## Research notes
SRS US-02-11, FR-02-14.
