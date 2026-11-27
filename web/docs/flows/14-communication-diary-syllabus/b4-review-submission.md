# B4. Review a submission (drawer on b3)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.3, 4 HW12, HW13, 11 screen b4, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first.

Role: the **author**, a teacher allocated the same division and subject, or a covering teacher of that date review. The class teacher, co-class teacher and leaders can open the drawer and read; their buttons are not shown and the reason is printed. API: `getSubmission` (`SubmissionDto`), `reviewSubmission` (`ReviewInputDto` → `ReviewResultDto`).

Route: a drawer on `/schools/:schoolId/diary/homework/:homeworkId`; the child is in the address as `?student=<id>` so a refresh or a shared link opens the same child.

## Purpose
Let the teacher look at what a parent sent for one child and either accept it or send it back with a note.

## Entry and exit
- Comes from: a roll row with a submission on b3, **Next** and **Previous** in this drawer.
- Goes to: back to b3 on Close; the next or previous child with a submission.

## Fields and content
- Title "{child name}'s work", subtitle "{homework title} · Roll {roll}".
- **State line**: **Submitted**, **Reviewed**, **Redo asked**, with **Late** added when `late`. "Sent 14 Oct, 4:05 pm by {uploadedByName}" (a guardian; later a student, Q2).
- **Files** (`files`): kind, name, size ("Photo · page-1.jpg · 780 KB"). The demo keeps names and sizes only, so there is a placeholder box with the file name and the line "Files open in the real app."
- **Teacher's remark** (when set): "Reviewed by {name}, 15 Oct: {remark}" or "Asked to redo by {name}: {remark}".
- **Earlier uploads** (`history`, collapsed, newest first): time, files, the state it had and its remark. A child who sent again replaced the files; the earlier ones are kept here.
- **Remark** (a text box, up to 200 characters, counter from 160), shown when `can.review`.
- Buttons (when `can.review`): **Review** (primary) and **Ask to redo** (secondary). Under them **Previous child** and **Next child** (`prevStudentId`, `nextStudentId`, only children who have a submission; disabled at the ends). A review moves on to the next child that is still Submitted when there is one, and the toast says so.
- When `can.review` is false the buttons are replaced by the line in `readOnlyReason`: "Teachers of other subjects can only read.", "Already reviewed.", "Waiting for the child to send it again.", "Withdrawn homework cannot be reviewed.", "This year is closed."

## Rules and validation
- **Review** accepts an empty remark (the parent sees "Reviewed"); a remark is shown to the parent as "Teacher's remark: ...".
- **Ask to redo** needs a remark: empty gives "Write what to do again" (code `VALIDATION_ERROR`, field `remark`); the drawer keeps the text.
- A remark over 200: "Use at most 200 characters." (field `remark`).
- Results: **Review** "Reviewed" (status `reviewed`); **Ask to redo** "Asked to redo" (status `redo`). The parent's card changes at once: Reviewed closes the work, Redo asked reopens the upload with the remark.
- The server refuses: 409 `ALREADY_REVIEWED` "This submission is already reviewed."; 409 `AWAITING_REDO` "This child was asked to redo it and has not sent it again."; 404 `NO_SUBMISSION` "This child has not submitted yet."; 409 `HOMEWORK_WITHDRAWN` "Withdrawn homework cannot be reviewed."; 409 `YEAR_CLOSED`; 403 `NOT_ALLOWED` "Only the teacher who posted it, or a teacher of this subject in this division, can review."; 400 `VALIDATION_ERROR` (field `decision`) for a decision that is neither. The message shows in the drawer (the remark stays), then the submission is read again because it probably changed.
- A submission that arrives while the drawer is open (the child sent again) shows the new files after the next read; the state line then says Submitted.

## States to build
Loading (skeleton for the files); error with **Try again**; not found (404 `NO_SUBMISSION`: "This child has not submitted yet." with **Close**); states Submitted, Late, Reviewed (with remark), Redo asked (with remark), with history, read only (each reason above); busy buttons; validation on the remark; refused by the server; success toast; first child (Previous disabled) and last child (Next disabled); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Review buttons are removed when `can.review` is false and the reason is printed in their place; the remark box is not shown then.

## Responsive
375: a full-height sheet, files stacked, buttons full width in a sticky footer, Previous and Next above the footer. 768: a side drawer 480 px wide. 1440 and 1920: a side drawer 560 px wide beside the roll list. No horizontal page scroll; long file names wrap.

## Accessibility
The drawer is a dialog named "{child name}'s work" that traps focus and returns it to the row; the state words are text; Previous and Next name the child ("Next child: Diya Shah"); the remark has a visible label and a counter that is read when near the limit; errors use `role="alert"`.

## Downstream
A review writes the status, the remark, who and when, and an event. The roll row, the figures on b3, the **To review** tile on b1, the Home card and the parent's card (b6) change at once.

## Role differences
Author and same-pair teachers: review. Class teacher, co-class teacher, leaders, Vice Principal, Principal, Administrative Officer: read only. Trustees: no page.

## Exact copy
- {name}'s work · Roll {n} · Submitted · Late · Reviewed · Redo asked · Files open in the real app.
- Remark · Review · Ask to redo · Previous child · Next child · Earlier uploads
- Reviewed · Asked to redo · Write what to do again · Use at most 200 characters.
- Teachers of other subjects can only read. · Already reviewed. · Waiting for the child to send it again. · Withdrawn homework cannot be reviewed. · This child has not submitted yet.
