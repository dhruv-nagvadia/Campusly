# 2. Request detail

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 21 (US-21-03, 07, 08, 11, 15, FR-21-02, 13) | Surface: client web staff app (1440 x 900); side panel on screens 1 and 4, also reachable at `?request=REQ-nnnn`.

Role: maker, approver, any person who may see the request (same school, or a trustee)

## Purpose
Show one request with everything needed to decide, and its full history.

## Entry and exit
- Comes from: 1 Approvals inbox, 4 My requests, a notification, the record behind the request
- Goes to: 3 Decision boxes, the structure (screen 12), the student fee plan (screen 19) or the concession

## Fields and content
- Title (for example "Review fee structure: Classes 6-8 · 2027-28"), request number REQ-nnnn, type badge, school, amount (for a percent concession, the rupee value for the rest of the year), raised by, raised on, state label ("Needs Principal", "Needs Trustee"), status badge.
- Detail text, then attachments (PDF, JPG, PNG, up to 5 files; opening one is logged).
- Summary of the record: structure (heads, compulsory total, FRC line, instalment chips, "Open structure") or concession (student, class, concession, percent or amount, heads, value for the year, source of funds, reason, document).
- **Info requested** shows the approver's question in a highlighted box.
- History, newest first: Raised, Asked for information, Replied, Approved, Rejected, Withdrawn, each with name, note, date, and "Approved by <delegate> (delegate of <Trustee>)" when a delegate acted. Never editable.
- Buttons by person: approver gets Ask info, Reject, Approve (or Approve with OTP); maker gets Withdraw (Pending or Info requested, before any decision) and Reply (only when Info requested); everyone else sees the reason line instead.

## Rules and validation
- The server checks again on every action: still Pending, the person holds the approver role for the school, is not the maker (also not as delegate or in another workspace of the same person).
- The approver cannot approve while the request is Info requested. Only the maker replies.
- If the record changed and the change cannot be applied (student left, concession already ended), the request cannot be approved and the reason is shown; the approver rejects it.

## States to build
Pending as approver, Pending as maker, Pending as another person, Info requested (approver, maker), Approved, Rejected, Withdrawn, Request needing OTP, Cannot be applied, Loading, Error, Not found.

## Locked fields
- Approve: disabled for the maker with "You raised this request. Someone else must approve it." (a line in place of the button).

## Exact copy
- You raised this request. Someone else must approve it.
- Already approved
- Already rejected
- Withdraw
- Reply

## Components
Side panel, key-value list, badge, timeline list, file link, alert (highlighted question), button group, `QueryState`.

## Research notes
Brief sections 3 and 4; SRS US-21-03, US-21-06, US-21-08, US-21-11, US-21-15.
