# 7. Governance members

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access (manage); Approver and View only (view)

## Purpose
List the people who run the Trust with their governance role, access level, branch access and invite status. Matches the demo artifact: a members table and an Access levels card.

## Entry and exit
- Comes from: 1 Checklist; sidebar "Members"
- Goes to: 8 Invite member, 9 Edit member, 10 Make owner, 11 Remove member

## Fields and content
- Table: Member (avatar, name, mobile, "You" tag), Role, Access (badge), Schools, Status (Active with last active, Invite pending with sent date, Expired), actions (Resend, Edit, Make owner, Remove)
- Right card "Access levels": Owner, Full access, Approver, View only, each with one line of what it can do
- Header button "Invite member"
- Owner count note: "2 of 2 owners" when two Owners exist

## Rules and validation
- Edit on an Owner row disabled for non-owners: "Only an Owner can edit another Owner"
- Remove disabled for the last Owner: "A Trust must keep at least one Owner"; for yourself: "You cannot remove yourself"
- Make owner shown only for Active members who are not Owners, and hidden when two Owners exist ("A Trust can have at most 2 Owners.")
- Expired invite shows a Resend button

## States to draw
Default, only the Owner (empty state with prompt), invites pending and expired, two Owners, no results, read-only role.

## Exact copy
- Subtitle: "Chairman, trustees, MD and other governance roles, with what each can do."
- Empty: "You are the only member. Invite the people who run the Trust."

## Components
App shell, page header, table toolbar, table, badge, button, card, empty state, filter chip.

## Research notes
Artifact Governance members; SRS US-02-05 to US-02-11, BR-02-02 to BR-02-05; max 2 Owners from the user (brief Q1).
