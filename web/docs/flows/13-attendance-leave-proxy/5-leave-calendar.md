# 5. Leave calendar

Flow folder: `13-attendance-leave-proxy` | Brief: sections 3e, 11 screen 8, 4B R10 | Part: **13a** | Surface: client web. Route `/schools/:schoolId/leave/calendar`.

Role: every staff member (own department), department heads, Coordinator, Section Head, Vice Principal, Principal, Administrative Officer, HR Executive (whole school). Reasons and types are shown only to approvers and HR; everyone else sees names and dates only.

## Fields and content
- Month picker (previous, next, this month), **Department** filter (default own department; leaders and HR: All).
- Month grid: each date with school holiday or weekly off label, and chips of staff away (name, "Full day" or "First half"), "+3 more" opens a list. Pending leave is shown with a dashed chip "Pending" for approvers and HR only.
- Under the grid: **Away this month** list: name, designation, dates, days, type (approvers and HR only).
- Export CSV for HR and approvers (`leave_exported`).

## Rules
- Only Approved leave (and Pending for approvers and HR) appears; Cancelled and Rejected never.
- Names of the same department only for ordinary staff (default; partner list).

## States to build
Loading, Error, Empty month ("Nobody is on leave this month."), phone: list by date instead of a grid, 375/768/1440/1920, Dark.
