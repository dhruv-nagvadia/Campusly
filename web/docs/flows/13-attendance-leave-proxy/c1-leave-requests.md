# C1. Leave requests (staff)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 3.6, 4 R22 to R31, 11 screen 9) | Part: **13c** | Surface: responsive web (list and tabs, cards on a phone).

Role: the class teacher or co-class teacher of a division (that division's requests), the Administrative Officer and the Principal (every request; the Principal also decides the second step of a long leave). A Coordinator, Vice Principal or Section Head in scope reads the list with the reason type only (no free text, no files, R38). Trustees and the other roles do not see the page.

Route: `/schools/:schoolId/attendance/leave` (menu: Teacher "Leave requests" with a count; leaders under Daily). Buttons **Record leave** (opens C3) and **Decide** per row (opens C2).

## Purpose
See the leave that parents asked for, decide it, and record a leave a parent gave by phone, letter or in person.

## Fields and content
- Tabs **Pending** (waiting for me or for someone else), **Decided** (Approved and Rejected, newest first), **Past** (Cancelled, and Pending requests whose last day has gone).
- Row: student and division, dates and working days, reason type (the reason text for the people allowed to read it), who asked (guardian name and relation, or "Recorded by {staff}"), requested on, **document** chip (Pending or Received, medical leave of 3 or more working days), step chip (**Waiting for the class teacher**, **Waiting for the Principal**), number `LVR/26/0001`.
- Filters: division (own divisions for a teacher), search by name or number. A teacher sees a count on the menu item.
- Row actions: **Decide** (if I may), **Mark document received** (class teacher, Administrative Officer, Principal), **Cancel** (staff side, before the first day, with a note).

## Rules
- Who decides (R25): class teacher or co-class teacher of the division at the first step; the second step of a long leave (more than the long-leave days, default 5 working days) is the Principal. When the division has no class teacher the Coordinator in scope, the Administrative Officer or the Principal decides. A person who is a guardian of the child (same mobile) cannot decide it (`SELF_APPROVAL`): the request goes to the Principal.
- A pending leave never changes a register (BR-26-03).

## States to build
Loading, empty per tab ("No leave requests waiting."), error with Retry, no access, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Decide is disabled with a reason when I am the guardian ("You cannot decide leave for your own child.") or the step belongs to the Principal ("Waiting for the Principal.").

## Exact copy
- Leave requests · Record leave · Decide · Pending · Decided · Past
- Waiting for the class teacher · Waiting for the Principal
- No leave requests waiting.
