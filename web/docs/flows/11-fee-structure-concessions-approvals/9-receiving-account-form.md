# 9. Add or edit receiving account

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-01) | Surface: client web staff app; side panel on screen 7, tab Receiving accounts.

Role: Trustee Owner

## Purpose
Record a legal entity that receives money, with its own bank details and receipt series.

## Entry and exit
- Comes from: 7 Fee heads and receiving accounts
- Goes to: back to 7

## Fields and content
- Account holder name (required, up to 100), Short name (up to 20)
- Bank (required), Account number (required, 9 to 18 digits), IFSC (required), PAN (required)
- Receipt prefix (required, up to 12 characters; letters, digits, slash and dash; for example `TRN/26-27/`)
- Active (edit only)

## Rules and validation
- IFSC: 11 characters (4 letters, 0, 6 letters or digits). PAN: 10 characters, 5 letters, 4 digits, 1 letter. Errors next to the field: "IFSC must be 11 characters.", "PAN must look like ABCDE1234F.".
- Receipt prefix unique in the Trust.
- A new account starts its series at 000001 and shows "Last receipt number 0".
- After the first receipt the prefix cannot change and the account cannot be deleted; it can be made inactive.
- A trustee who is not an Owner and every other role see the account number as the last 4 digits and no Add or Edit.
- The Main account cannot be deleted and has no prefix field here (it follows each school's prefix).

## States to build
Add, Edit, Edit used account (prefix disabled), Field errors, Duplicate prefix, Saved, Read only.

## Locked fields
- Receipt prefix: disabled once used, reason line "Receipts already use this series."

## Exact copy
- Add receiving account
- Receiving account saved
- Receipts already use this series.
- Last receipt number

## Components
Drawer, text field, button, alert.

## Research notes
Brief sections 3, 13 (C2, Q7); SRS US-17-01 and BR-17-09.
