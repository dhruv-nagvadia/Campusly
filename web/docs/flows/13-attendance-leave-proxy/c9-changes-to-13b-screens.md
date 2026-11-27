# C9. Changes 13c makes to the 13b screens

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R7, R26, R29, R32 to R37, 11) | Part: **13c** | Surface: responsive web (the existing pages).

No new page: these lines are what the build adds to screens that already exist.

## Register of a day (B1, B2)
- **Leave pre-fill (R7).** An unmarked register lists every child with an approved leave that covers the date as **Leave** (LV); the cycle for such a child is Leave, Present, Absent, Late, Half day, Present. A child turned Present is saved as Present (the leave stays on record). A saved Leave row is never removed by an edit unless the teacher chooses Present.
- **Leave cards on top**: pending leave for the division with Decide (opens C2).
- **Tags**: **Explained** on an Absent row covered by an "after" leave; Leave rows show the reason type only.
- History kinds **Leave** (an approved leave changed the day) and **Leave conversion** (correction).

## Request correction (B3) and Approvals
- New correction kind **Leave conversion**, raised by the system when an approved leave covers locked Absent days. It appears in the Principal's inbox as "Attendance correction", lines old to new, with the leave number in the detail.

## Attendance rules (B5)
- New fields: **Absent alert time** (default 10:45; before the cut-off asks for a confirmation), **Absent alert goes to** (All guardians or Primary only), **Follow-up after N absent working days** (3), **Second level** (7), **Review enrolment level** (30), **Follow-up call due** (2 working days), **Approved leave counts as absent for the follow-up** (Off), **Approved leave counts as present in the percentage** (Off), **Long leave starts above N working days** (5), **A parent may explain an absence up to N days afterwards** (7; 0 turns it off), **A parent may apply for leave that starts today** (On), **Warn when a child is Late N times in a month** (5; stored, no message in 13c).

## Student Attendance tab (B7)
- Leave list of the child (number, dates, status), open follow-up with its level, **Explained** days with their reason type and document status, for the roles that may read them.

## Home cards (B8)
- Teacher card: "N leave requests waiting". Administrative Officer: "Follow-ups to call". Parent: one card per child ("Aarav: Present today, 95.6%").

## Menus
- Teacher: Attendance, **Leave requests**. Daily (leaders): Student attendance, Leave requests, Follow-ups, Absent alerts, Low attendance. Parent (Family): Fees, Receipts, **Attendance**, **Leave**.
