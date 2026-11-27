# A7. Circular in Approvals (the approver reads, sends or returns)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (R22 to R26, screen a7) | Related: Flow 11 screens 1 to 3 (inbox, request panel, decision dialogs) and `4-leave-in-approvals.md` (the same pattern for leave) | Part: **14a-1 Circulars and staff notices** | Surface: the shared Approvals inbox, no new page.

Role: the **approvers named on the request** (the Coordinator of the division's scope and/or the Principal, by the communication rule; the Principal when no Coordinator is in scope). The **writer** (teacher) sees the request in My requests, read only. The writer never decides (maker never approves). A Trustee with Full access reads.

Where: the inbox row of action **Circular** (Approvals, `/schools/:schoolId/approvals`), the side panel of the request, and My requests. The panel is the existing request panel; only the parts below change for this action.

## Purpose
Let the approver read the whole circular exactly as parents would, see who it goes to, and either send it or return it with a reason, without leaving the inbox.

## Fields and content (panel for action Circular)
- Title "Circular to 7-B parents: {title}", subtitle "REQ-1047 · {school}".
- **Banner** while the request is open: "Waiting for approval before it goes to parents."
- Standard rows: Type, State, Raised by, Raised on, School.
- **Audience and numbers** (the request `lines`): Audience ("7-B"), Families ("38 families"), Channels, Attachments.
- **Message**: the full text of the circular (the request `detail`, line breaks kept, plain text) under the heading **Message**.
- **Attachments** (names and sizes), **Open circular** (link to A3 from `recordHref`).
- History, as for every request.
- Inbox rows of this action show **Return** and **Approve & send** (no **Ask info**, no **Withdraw**); the panel footer carries the same two buttons.
- Buttons (panel footer): **Return** (danger soft) and **Approve & send** (primary, last). There is no **Ask info** and no OTP for this action. The writer's own **Withdraw** is not drawn: the writer uses **Cancel circular** on A3 (the panel links to it).

## Decision dialogs
- **Approve & send**: title "Approve & send REQ-1047", text "{title}. Parents get it at once." Buttons **Cancel** and **Approve & send**. Success toast "Approved. Circular sent to parents."
- **Return**: title "Return REQ-1047", **Reason (sent to {writer})**, required, **5 to 300 characters** with a counter and the helper "5 to 300 characters"; buttons **Cancel** and **Return** (danger). Success toast "Returned to {writer}." The writer sees the circular as Returned with this reason and may edit and send again (a new request number).
- Both go through the existing decision call of the approvals engine; a server error shows in the dialog (a circular that is no longer waiting, a school year that closed, the maker as approver).

## Rules and validation
- The reason of Return is required and between 5 and 300 characters (R23); the server `fields.note` goes on the box.
- A Coordinator who also wrote the circular is not an approver of it (R22, E2); the panel shows the engine reason instead of the buttons.
- A circular decided or cancelled meanwhile shows the engine's state and the reason line in place of the buttons.
- The inbox gets a **Circulars** chip in the type filter; with no circular waiting it says "No circular requests."

## States to build
Panel loading, error with retry, not found; open (buttons), decided (state badge, no buttons), not allowed (reason line); each dialog idle, invalid reason, submitting, server error, success; the inbox chip with results and empty; 375 / 768 / 1440 / 1920, Light and Dark.

## Locked fields
Everything in the panel is read only. The buttons are not drawn for a person who cannot decide; the reason line is drawn instead.

## Responsive
The panel is the standard drawer (fills the width on a phone). Buttons stack full width at 44 px on a phone with the primary on top. No horizontal scroll.

## Accessibility
The banner is a status alert; the message section has a heading; the reason box has a label, helper and counter; dialogs trap focus and close with Esc.

## Downstream
Approve sets the circular to Sent and starts its delivery steps; Return sets it Returned with the reason (A3, A6).

## Exact copy
- Waiting for approval before it goes to parents. · Message · Open circular
- Approve & send · Return · Reason (sent to {writer}) · 5 to 300 characters
- Approved. Circular sent to parents. · Returned to {writer}. · Circulars · No circular requests.
