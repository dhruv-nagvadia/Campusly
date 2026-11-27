# C2. Decide leave (modal on C1 and on the register)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R25 to R29, R31, 11 screen 10) | Part: **13c** | Surface: responsive web (modal, full screen on a phone).

Role: the people who may decide the request in C1.

## Purpose
Approve or reject one leave and show what will change in the registers.

## Fields and content
- Summary: student, division, dates, working days, reason type and reason (for those who may read it), channel and who asked, document status.
- **What will change**: the days that become Leave in the next registers; days of today already marked Absent inside the edit window that change to Leave at once; days **already locked** that need the Principal ("2 days are already marked Absent and locked. The Principal will be asked to change them to Leave."); for an **after** leave (an explanation) the Absent days that become **Explained** and stay Absent.
- A long leave at step 1 shows "The Principal will be asked next."
- Buttons **Approve** and **Reject**; **Reject** needs a note of 3 to 200 characters. Approve may carry an optional note.

## Rules
- Approve at step 1 of a long leave moves it to the Principal (status stays Pending); approve at the last step makes it Approved, pre-fills the future registers (R7), changes today's open register to Leave (history kind Leave) and raises one correction of kind `leave_conversion` per locked register that holds an Absent day of the child (it goes to the Principal, or to a Trustee when the Principal decides).
- A reject writes the note the parent reads. Both write `logEvent` and a message to the parent.
- An open follow-up of the child closes with "Leave started" when the leave covers today.

## States to build
Loading summary, submitting, validation (note), error with Retry, `ALREADY_DECIDED` (page refreshes), 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Everything except the note is read only. Approve is disabled with a reason when I am the guardian or the step is the Principal's.

## Exact copy
- Approve · Reject · Reason for rejecting
- What will change
- The Principal will be asked next.
- Leave for Aarav (3 Nov to 5 Nov) is approved. / is not approved: {note}.
