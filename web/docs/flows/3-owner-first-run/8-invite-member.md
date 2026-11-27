# 8. Invite member (drawer)

Flow folder: `3-owner-first-run` | Brief: `0-requirements.md` | SRS: Phase 2 | Surface: client web staff app (1440 x 900), with sidebar (setup is done inside the school app shell for the Trust level) | Role: Owner, Full access

## Purpose
Invite a trustee, secretary, treasurer or the MD by mobile with a role, an access level and branch access.

## Entry and exit
- Comes from: 7 Governance members
- Goes to: 7 Governance members with the new row "Invite pending"

## Fields and content
- Full name. Why: "Shown in the member list and the invite message."
- Mobile number. Why: "The invite is sent here by SMS and WhatsApp. It is also their sign-in."
- Email (optional). Why: "A backup way to reach them."
- Governance role: Chairman, Managing Trustee, Trustee, Secretary, Treasurer, MD / Director, CEO
- Access level: Full access, Approver, View only; hint "Ownership is transferred separately"
- Branch access: All branches (including new ones) / Only selected branches with a tick list
- Buttons: Cancel, Send invite

## Rules and validation
- Mobile 10 digits; already a member of this Trust is refused
- Selected branches need at least one tick
- A mobile already on the platform in another Trust is linked and gets a second workspace after accepting
- Invite valid 7 days

## States to draw
Default, filled, errors (static), sending, sent toast.

## Exact copy
- Errors: "Enter the full name", "Enter a valid 10-digit Indian mobile number", "This person is already a member", "Pick at least one branch"
- Toast: "Invite sent to {mobile} by SMS and WhatsApp"

## Components
Side panel, text field, phone input, select, radio, checkbox, button, helper text.

## Research notes
Artifact Invite member drawer; SRS US-02-05, FL-02-04. Email optional for members (brief Q4).
