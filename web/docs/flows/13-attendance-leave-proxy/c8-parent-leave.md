# C8. Parent: Apply for leave

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.6, 4 R22 to R24 and R28, 11 screen 16) | Part: **13c** | Surface: responsive web (parent workspace, phone first).

Role: Parent (a guardian of the child).

Route: `/parent/leave` (menu: Family "Leave").

## Purpose
Ask for leave in advance, or explain an absence afterwards, and follow the answer.

## Fields and content
- Form: **Child** (one request per child), **From** and **To** (the next working day is filled in), **Reason type**, **Reason** (3 to 200 characters), **Attachments** (up to 3 files, PDF, JPG or PNG, 5 MB each; names only in the demo). A date before today is an **explanation of an absence** (up to the school's limit, default 7 days) and says so on the form.
- List of requests: number, child, dates, working days, status chip (Pending, **Waiting for the Principal**, Approved, Rejected with the teacher's note, Cancelled), document line for medical leave ("Please send the doctor's certificate within 3 days of return."), **Cancel** for Pending or Approved leave before the first day.

## Rules
- Validation (R24): to on or after from; reason 3 to 200; at least one working day; at most 60 calendar days; no overlap with another Pending or Approved leave (`LEAVE_OVERLAP`); at most 5 Pending per child (`LEAVE_LIMIT`); not in a Closed year; not for a Left child. Leave starting today is allowed while the school switch is On.
- A started leave cannot be cancelled. Cancelling tells the class teacher and removes the future pre-fill.

## States to build
Loading, no child linked, empty list ("You have not asked for leave yet."), validation per field, submitting, sent (toast "Leave request LVR/26/0007 sent to the class teacher."), error with Retry, 375 first, 768 / 1440 / 1920, Dark.

## Locked fields
The child is fixed when only one child exists. A decided request is read only.

## Exact copy
- Apply for leave · Send request · Cancel leave
- Check the dates · Write a reason · These dates have no school days
- This child already has leave on these dates.
- Leave cannot start in the past.
