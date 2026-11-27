# 1. My leave (balances, my applications)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3d, 3e, 4A, 4B, 4C, 11 screen 1) | Part: **13a Staff leave** | Surface: client web, responsive (phone first for teachers and staff).

Role: every staff member who has a staff record in the school and a workspace: Teacher, Staff, Department staff, Driver, Coordinator, Section Head, Vice Principal, Principal, Administrative Officer, HR Executive, Accountant, Cashier, Librarian, Receptionist, Counsellor. Route `/schools/:schoolId/leave` (menu **Leave**, `/school/leave` redirects to the active school). A Trustee with no staff record has no leave here ("You have no staff record in this school.").

## Purpose
Show how many days of each leave type are left, what is waiting for approval, and let the person apply, follow and cancel their own leave.

## Entry and exit
- Comes from: the menu, the Home card **My leave**, a message ("Your CL is approved").
- Goes to: 2 Apply for leave (button), 3 Leave detail (a row), 5 Leave calendar (link).

## Fields and content
- Header: leave year ("2026-27"), line "Balances reset on 1 Apr 2026".
- **Tiles** (one per type the person may use, in the school's sort order): code and name, **left** ("9 left of 12"), "2 pending" when days are held, "Used 1". Types the person cannot use are shown disabled with the reason ("Earned leave starts 240 days after joining. Eligible from 21 Jun 2027."). Types without a balance (On duty, Leave without pay) show "No limit".
- **Apply for leave** button (primary). Disabled with a reason when the person is Left ("You have left this school.") or the year is closed.
- **My leave** list, newest first, filter **All, Pending, Approved, Rejected, Cancelled** (default All): number (`LV/26/0042`), type chips (one per part), dates ("22 Oct 2026" or "22 to 24 Oct 2026"), days ("3 days", "0.5 day"), status chip, and for Pending "Step 1 of 2: Anjali Mehta". Approved leave that has ended shows "Taken". 25 rows a page.
- **Upcoming** strip above the list: the next Approved leave ("Next: CL 22 Oct 2026, 1 day").
- Link **Leave calendar** (screen 5).

## Rules and validation
- Balances: left = balance minus pending (brief 3d). Pending days are held, the balance changes on final approval.
- Nothing here is editable; cancel and shorten are on the detail drawer.
- A person with a staff record in two schools sees only this school's balances.

## States to build
Loading, Error with Retry, Empty list ("You have not applied for leave yet."), No staff record, Left, Closed year (read only banner), Phone cards instead of a table, 375/768/1440/1920, Dark.

## Locked fields
All content is read only; the Apply button is disabled with its reason when it cannot work.

## Exact copy
- My leave
- Apply for leave
- 9 left of 12
- 2 pending
- No limit
- Step 1 of 2: Anjali Mehta
- You have not applied for leave yet.
- Starter values. Confirm with your school.
