# 7. Fee heads and receiving accounts

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-01 to 04, FL-17-01) | Surface: client web staff app (1440 x 900), with sidebar. Routes: `/schools/:schoolId/fees/heads` (new menu item "Fee heads" in the Fees group, `/school/fee-heads`) and, for trustees, `/trust/fees/heads` (same page, Trust data).

Role: Accountant (fee heads), Trustee Owner (receiving accounts), Principal, Cashier, Administrative Officer and other trustee levels (read only)

## Purpose
Define every kind of charge once, and say which legal entity's account and receipt series each one is paid into.

## Entry and exit
- Comes from: sidebar Fees, Fee structures ("Fee heads" link), Setup
- Goes to: 8 Add or edit fee head, 9 Add or edit receiving account

## Fields and content
- Two tabs: **Fee heads** and **Receiving accounts**.
- Fee heads table: name, code, type, billing, paid into, refundable (Yes or blank), used in (count of structures), status (Active, Inactive, System). Buttons: **Add fee head**, **Edit**, **Make inactive** (and **Make active**).
- Three system heads always exist (Late fine, Cheque bounce charge, Opening balance (previous year)) with type "System" and no Edit button; they show their receiving account.
- Receiving accounts table: name, bank, account number (last 4 only, except for an Owner), IFSC, PAN, receipt prefix, last receipt number, status. Button **Add receiving account** (Owner).
- The **Main account** is created with the Trust and has no prefix of its own: its receipts use each school's receipt prefix from School settings (Flow 4). Extra accounts (transport firm, caterer) carry their own prefix.

## Rules and validation
- Only the Accountant adds or edits fee heads; only a Trustee Owner adds or edits receiving accounts and changes the account of a system head. Everyone else sees the lists read only with the buttons disabled and the reason "Needs fee setup permission."
- A head or account that has been used is never deleted, only made inactive; an inactive head cannot be added to new structures but stays on old ones and receipts.
- A used account's prefix cannot change and the account cannot be deleted ("Receipts already use this series.").
- Changing the "Paid into" of a head that already has receipts needs Trustee approval and applies to later receipts only. No receipt exists until Flow 12, so in 11a the change is direct; the approval path is added with Flow 12.
- Every create, edit and inactive action writes `logEvent`.

## States to build
Default, Empty heads ("No fee heads yet" with Add), Empty accounts, Read only, Inactive heads shown dimmed, Loading, Error, Phone cards.

## Locked fields
- Add fee head, Edit: disabled for roles without fee setup with the reason above. System heads: no Edit.

## Exact copy
- Fee heads
- Receiving accounts
- Add fee head
- Add receiving account
- Needs fee setup permission.
- Receipts already use this series.
- Make inactive

## Components
Page header, tabs, table (cards on phone), badge, button, empty state, `QueryState`.

## Research notes
Brief section 3; SRS US-17-01 to US-17-04, FL-17-01, BR-17-08, BR-17-09; conflict C2 and Q7 in the brief.
