# C3. Record leave for a parent (drawer on C1)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R30, 11 screen 11) | Part: **13c** | Surface: responsive web (drawer, full screen on a phone).

Role: the class teacher or co-class teacher of the child's division, the Administrative Officer, the Principal.

## Purpose
Write down a leave the parent gave by phone, letter or in person.

## Fields and content
- **Student** (search by name or admission number; a teacher sees own divisions).
- **From**, **To** (a leave of one day: the same date), **Reason type** (Medical, Family function, Travel, Sports or competition, Religious or festival, Other), **Reason** (3 to 200 characters), **Received by** (Phone, Letter, In person), **Date of the call or letter** (not in the future), **Attachments** (up to 3 files, PDF, JPG or PNG, 5 MB each; the demo keeps name and size).
- Button **Save leave**. The leave is created **Approved** with "Recorded by {name}" in its history; a long leave still goes to the Principal (Pending, step Principal).

## Rules
- Same dates, overlap, limit and working-day rules as a parent request (R24). May start in the past only as an explanation up to the "explain" limit (default 7 days); then the Absent days become Explained.
- Not self-approval: the parent is the maker (R30). The log keeps who typed it.

## States to build
Empty form, validation per field (messages below), submitting, saved (toast "Leave LVR/26/0007 saved."), error with Retry, 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Student is fixed when opened from a row.

## Exact copy
- Record leave · Save leave · Received by
- Check the dates · Write a reason · These dates have no school days
- This child already has leave on these dates.
- Leave cannot start in the past.
