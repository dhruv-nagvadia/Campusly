# 12. Home by access level

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Approver, View only

## Purpose
The Trust-level home after setup, different by access level.

## Entry and exit
- Comes from: sign-in once setup is done
- Goes to: Trust profile, Documents, Members, schools

## Fields and content
- Owner / Full access: schools summary cards, setup reminders, trial or plan strip with next bill, members with pending invites
- Approver: the same read-only plus a "Waiting for you" area (empty until requests exist from Release 3)
- View only: read-only summary with the banner

## Rules and validation
- Buttons for setup actions hidden or disabled for Approver and View only
- Trial strip shows days left; when blocked, see flow 2 screen 14

## States to draw
Owner (default, trial), Approver, View only.

## Exact copy
- Banner: "You have view-only access. You cannot change anything here."

## Components
App shell, page header, card, badge, alert, key-value row, empty state.

## Research notes
SRS US-02-09; artifact role-based workspaces.
