# 9. Edit member (drawer)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access

## Purpose
Change a member's governance role, access level or branch access.

## Entry and exit
- Comes from: 7 Governance members
- Goes to: 7 Governance members

## Fields and content
- Name and mobile shown read only
- Governance role, Access level (Owner shown only on an Owner's own row), Branch access as in the invite drawer
- Buttons: Cancel, Save changes

## Rules and validation
- Full access cannot edit an Owner
- A change applies from the member's next action

## States to draw
Default, changed, saved toast, owner row read-only (static).

## Exact copy
- Toast: "Changes saved"

## Components
Side panel, text field, select, radio, checkbox, button.

## Research notes
SRS US-02-08.
