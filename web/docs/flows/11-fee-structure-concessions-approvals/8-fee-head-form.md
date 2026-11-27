# 8. Add or edit fee head

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 17 (US-17-02, US-17-03, FL-17-01) | Surface: client web staff app; side panel on screen 7.

Role: Accountant

## Purpose
Create or change one fee head.

## Entry and exit
- Comes from: 7 Fee heads (Add fee head, Edit)
- Goes to: back to 7 with "Fee head saved"

## Fields and content
- Name (required, up to 60 characters)
- Code (3 capital letters; left empty it becomes the first 3 letters of the name in capitals)
- Type (radio): Compulsory, One-time, Optional service, Ad-hoc
- Billing (select, the options depend on the type): Compulsory: Per instalment or Annual. One-time: One-time. Optional service: Monthly (service) or One-time. Ad-hoc: As charged.
- Paid into (select of the Trust's active receiving accounts, "Main account" first; required)
- Refundable (checkbox, offered for One-time heads such as a caution deposit)

## Rules and validation
- Name unique in the Trust, any letter case: "A head with this name exists".
- Paid into required: "Pick the account this fee is paid into."
- A head already used in a structure: Type is disabled and the other fields can still change (name, code, billing only until used, refundable, account).
- Optional service heads can be created now; they are used by services in 11b.
- The three system heads cannot be edited here.

## States to build
Add, Edit, Edit used head (Type disabled), Duplicate name error, Missing account error, Submitting, Saved.

## Locked fields
- Type: disabled once the head is used, reason line "Used in <n> structure(s), so the type is fixed."

## Exact copy
- Add fee head
- Fee head saved
- A head with this name exists
- Paid into

## Components
Drawer, text field, radio group, select, checkbox, button.

## Research notes
Brief section 3; SRS US-17-02, US-17-03 and the validation list of Phase 17.
