# 4. Leave requests in the Approvals inbox

Flow folder: `13-attendance-leave-proxy` | Brief: sections 4C, 10 (D3, D4), 11 screen 7 | Part: **13a** | Surface: the existing Flow 11 Approvals page (`/schools/:schoolId/approvals`, `/trust/approvals`), new category.

Role: reporting heads (Coordinator, Section Head, Vice Principal, Administrative Officer, a department head, any staff member named as an approver), Principal, Trustee Owner and Approver. Approvals is added to the menu of Coordinator, Section Head and Administrative Officer.

## Purpose
Decide leave in the same inbox as fee requests, one engine: request numbers, maker never approves, delegation, My requests.

## Engine extension (decision D3, built once in 13a)
- A request can name **people** as its current approvers (`approverIds`), besides the roles Principal and Trustee. "Reporting head" resolves to people (R26).
- A matrix row has a **unit** (`paise` or `days`) and a band can carry a **chain of up to 3 steps**. The default `leave` row: up to 30 days: Reporting head, then Principal; above 30 days: Reporting head, then Principal, then Trustee. Days rows never ask for an OTP.
- New action keys: `leave`, `leave_shorten`, `balance_adjustment`. (`regularisation`, `late_waiver`, `attendance_reopen`, `proxy_allowance`, `comp_off` are registered by the later parts.)
- A step approval moves the request to the next step (history "Step approved", status stays Pending); the last approval finishes it. A Principal as maker goes to a Trustee in one step. Fee actions and structures work as before.
- People who only decide leave (Coordinator, Section Head and others) see **only** leave requests where they are the maker or a step approver; they never see fee requests.

## Fields and content
- Category filter gets **Leave**. Row: person, type, days, dates, applied date, step ("Step 1 of 2"). The detail panel shows the leave summary and chain from screen 3, with Approve, Reject, Ask for information.
- **Approval rules** page (Owner): the leave row is listed with the unit "days" and its chain; the Owner edits the day limit and picks the chain (Reporting head only; Reporting head then Principal; Reporting head, Principal then Trustee). Fee rows are unchanged.

## Rules and validation
- Approver text: "Needs Anjali Mehta", "Needs Principal", "Needs Trustee".
- Same refusal codes as the engine (MAKER_CHECKER, WRONG_APPROVER, ALREADY_DECIDED).
- A reporting head who left the school after the request was raised: the request is moved to the Principal with a note.

## States to build
As the existing inbox; new category empty state "No leave requests."; 375/768/1440/1920, Dark.

## Exact copy
- Leave
- Step 1 of 2
- Goes to Anjali Mehta, then Kiran Desai
