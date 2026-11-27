# 9. Adjust balance (drawer)

Flow folder: `13-attendance-leave-proxy` | Brief: section 3d | Part: **13a** | Surface: drawer on screen 8.

Role: HR Executive.

## Fields
Staff (fixed from the row), Leave type, **Kind** (Opening or Adjustment), Days (signed, steps of 0.5, -60 to +60; Opening 0 to 365), Reason (10 to 200 characters), optional document. Preview "CL: 9 now, 10 after approval". Send for approval (creates `balance_adjustment`, shows `REQ-0052`).

## Rules
- A balance can go negative only through an approved adjustment; the preview shows "This makes the balance negative." in red.
- A pending adjustment on the same staff and type: "An adjustment is already waiting."
- On approval the ledger gets one entry (kind Opening or Adjustment) with the request number, and the person is told.

## States
Validation, saving, conflict, read only, 375/768/1440/1920, Dark.
