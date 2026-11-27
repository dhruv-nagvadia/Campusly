# B3. Request correction (drawer on B2)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.7, 4 R11 to R13, R35, 11 screen 3) | Part: **13b** | Surface: responsive web (drawer, full screen on a phone).

Role: a person who may mark the division (B1). The Principal decides in the Approvals inbox (category **Attendance**); a Principal who raises it sends it to a Trustee. A teacher sees the answer on the register chip and in a message.

## Purpose
Change a locked register, or record a day that was never marked, with a reason and an approval.

## Fields and content
- Kind (decided by the page): **Change** (a register exists) or **Missed day** (no register).
- Lines, up to 10: student (search inside the division), **now** (the current status, or "Not marked"), **change to** (Present, Absent, Late, Half day), remark (up to 100). For Missed day the lines list only the exceptions; every other child is Present. Button **Add student**, remove a line.
- **Reason** (5 to 200 characters), counter.
- Button **Send for approval**. After sending: "Correction REQ-0012 sent to the Principal." (or "to a Trustee" when the maker is the Principal) and the register shows the chip **Correction requested**.

## Rules and validation
- One open correction per register (`CORRECTION_PENDING`). A line that changes nothing is refused (`SAME_STATUS`: "This is already the status."). Not for a frozen date (`ATTENDANCE_FROZEN`), a Closed year, a holiday or a future date.
- Until decided the register keeps the old statuses (R12). On approval the register takes the new statuses, gets the tag **Corrected**, keeps every old entry in the history (kind Correction, with REQ number), and the percentage is recomputed. Approve or reject is for the whole request (decision D9). A rejection note shows on the register chip.
- The request goes through the approvals engine as action `attendance_correction` ("Attendance correction"): one step, the Principal, amount-free, never needs a code, fixed route (not editable on Approval rules).

## States to build
Loading list, empty (no line yet), validation per field, submitting, sent, error with Retry, open-correction block, frozen block, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Student, old status and kind are read only; Send is disabled with its reason when a correction is already open or the date is frozen.

## Exact copy
- Request correction · Add student · Send for approval
- Reason for the change
- Correction REQ-0012 sent to the Principal.
- This is already the status.
