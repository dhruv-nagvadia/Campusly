# 5. Approval rules

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phase 21 (US-21-01, 02, FL-21-01, BR-21-03, 10) | Surface: client web staff app (1440 x 900), with sidebar. Route: `/trust/approval-rules` (menu "Approval rules", Trust group).

Role: Trustee Owner edits; Trustee Full access and Approver read only. Trustee View only has no menu item.

## Purpose
Set, per Trust, who approves what by amount, and when an OTP is needed.

## Entry and exit
- Comes from: sidebar Approval rules
- Goes to: the Delegation card (screen 6) on the same page

## Fields and content
- Table, one row per action type: **Concession / scholarship, Receipt cancellation, Refund, Late fine waiver, Fee structure, Ad-hoc charge above limit.** Columns: Up to this amount, Approver, Above it, OTP above, Used by (Flow 11, Flow 12).
- Defaults: Concession up to Rs 5,000 Principal, above it Trustee; Receipt cancellation Principal; Refund any amount Trustee; Late fine waiver up to Rs 2,000 Principal, above it Trustee; Fee structure fixed "Principal, then Trustee"; OTP above Rs 10,000 (waiver Rs 5,000, refund always).
- A row with one band shows "Any amount" in the first column. **Add band** (up to 3 bands; the last band has no limit). Fee structure has no editable bands.
- Line "Trustee approvers": names of the members at Owner and Approver level.
- Buttons **Save rules**, **Cancel**. Delegation card below (screen 6).
- Actions raised only by Flow 12 (cancellation, refund, waiver, ad-hoc charge) are marked "Used when fee collection is live".

## Rules and validation
- Amounts are whole rupees, zero or more; each band higher than the one before; OTP above: zero means always. Errors next to the field: "Enter a whole number of rupees.", "Must be more than the band before.".
- An amount equal to a band limit belongs to the lower band. With no row for an action, requests go to the Principal.
- A request raised by the Principal for a Principal-level band goes to a Trustee instead (shown as a note under the table).
- Only an Owner saves. For other levels all fields and Save rules are disabled with the line "Only an Owner can change approval rules."
- Saving applies the OTP limit to pending and new requests; a band change applies to new requests only (pending requests keep their routed role; working rule, not in the SRS). The save writes `logEvent` "Updated approval rules" with old and new values.

## States to build
Default, Edited and unsaved, Saving, Saved ("Approval rules saved"), Field errors, Read only for Full access and Approver, Loading, Error, Phone (rows become cards).

## Locked fields
- All fields: disabled for non-Owners with the reason above. Fee structure approver: fixed.

## Exact copy
- Approval rules
- Save rules
- Approval rules saved
- Any amount
- Only an Owner can change approval rules.

## Components
Page header, editable table or card list, number field, select, button, info alert, toast, `QueryState`.

## Research notes
Brief sections 3, 4 and 13 (Q3, Q8); SRS US-21-01, US-21-02, BR-21-03, BR-21-10 and the default set in the Phase 21 data notes.
