# 4. My requests

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 21 (US-21-15, FR-21-13) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/schools/:schoolId/approvals/mine` (menu `/school/my-requests`).

Role: Accountant, Cashier, Administrative Officer, Counsellor, Receptionist (makers); any approver can also open it for requests they raised

## Purpose
Follow every request I raised, and see what waits and with whom.

## Entry and exit
- Comes from: sidebar My requests, Home tile
- Goes to: 2 Request detail

## Fields and content
- Header "My requests". Filters: **Open** (Pending and Info requested of my school), **Raised by me** (any status), **All** (everything of the school).
- Row: type badge, title, amount, raised by, date, number, state label ("Needs Principal", "Needs Trustee", "Info requested" in a highlight, "Approved", "Rejected", "Withdrawn").
- Button **Withdraw** on my own Pending or Info requested rows (asks for a reason, screen 3).
- Older requests the person raised (a correction, a registration receipt cancel) appear as link rows that open their existing screen.

## Rules and validation
- Open and All show the school's requests but with no decision buttons; only the maker withdraws, only before a decision.
- A maker who also holds the Principal role elsewhere still cannot approve here.
- Raising a second request for a record that already has an open one is refused; the message names the open request number.

## States to build
Default, Open with nothing ("Nothing here"), Info requested highlighted, Withdraw dialog, Loading, Error, Phone cards.

## Locked fields
- Withdraw: hidden once a decision exists.

## Exact copy
- My requests
- Open
- Raised by me
- All
- Nothing here
- Withdraw

## Components
Page header, segmented filter, list row, badge, button, empty state, `QueryState`.

## Research notes
Brief sections 3 and 4; SRS US-21-15, FL-21-02.
