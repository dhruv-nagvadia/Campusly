# 3. Leave detail (drawer)

Flow folder: `13-attendance-leave-proxy` | Brief: sections 3e, 4A, 4C (R27 to R35), 8 | Part: **13a** | Surface: drawer from 1 My leave, 8 Leave balances, and the Approvals inbox (screen 4).

Role: the staff member, their approvers, HR Executive, Principal, Administrative Officer (read). Medical files only for the staff member, the approvers in the chain and HR (every other view is refused).

## Fields and content
- Header: number `LV/26/0042`, status chip, "Step 1 of 2" when Pending, the request number `REQ-0041`.
- **Summary**: person, designation, department, type parts (type, dates, days), reason, contact, expected delivery (Maternity), applied on (and "Applied by HR for ...", reason, when on behalf), **Applied late** flag when applied after the first day started.
- **Chain**: one row per step: step name (Reporting head, Principal, Trustee), who may decide (names), state (Waiting, Approved, Rejected, Skipped with "<name> is on leave"), who and when and the note.
- **Balance effect**: "Takes 3 CL, 6 left" and the ledger lines after approval.
- **Documents**: file names, "Add certificate" (Sick, when due), "Document due by 30 Oct 2026".
- **History** (newest first): raised, asked for information, replied, approved, rejected, cancelled, shortened.
- Actions for the **maker**: **Cancel** (Pending, or Approved and not started; no new approval, the ledger gets Restored), **Ask to shorten** (Approved and started: choose the return date; raises `leave_shorten` to the reporting head), **Add certificate**, **Reply** when information was asked.
- Actions for an **approver** (the Approvals inbox panel is the same): **Approve**, **Reject** (reason 10 to 500), **Ask for information**. The maker's Approve is disabled with "You raised this request. Someone else must approve it."
- **Recall leave** for the Principal on an Approved leave that has not ended (reason 10 to 200): same effect as cancel, the person is told.

## Rules and validation
- Final approval re-checks the balance (`BALANCE_CHANGED`: the approver may reject or ask for a split).
- Cancel of a locked month is refused (the check exists now; months can only lock from Flow 13d).
- Cancelling an Approved leave that has not started restores the days; a started leave cannot be cancelled, only shortened.
- A step whose approvers are all on approved leave for the request date is Skipped (R30).

## States to build
Loading, Error, not found, read only for others, submitting, success, conflict, 375/768/1440/1920, Dark.

## Exact copy
- Cancel leave
- Ask to shorten
- Recall leave
- Applied by HR for a staff member without a phone
- You raised this request. Someone else must approve it.
