# B3. Homework detail and submissions

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.9, 4 HW2, HW9 to HW13, HW17, 11 screens b3 and b4, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first.

Role: the **author**, a teacher allocated the **same division and subject** (or covering it that day), the **class teacher** and co-class teacher of the division (read only), a **leader** in scope (read only), the **Vice Principal, Principal and Administrative Officer** (read; the Principal can also withdraw). The server sets every `can` flag and a `readOnlyReason`; the page never works them out.

Route: `/schools/:schoolId/diary/homework/:homeworkId`. A homework the caller may not see (another division, another school, a wrong id) answers 404 and the page shows "This homework was not found." API: `getHomework` (`HomeworkDetailDto`), `withdrawHomework`, `reviewAllSubmissions`, `exportSubmissions`. The submission drawer is b4.

## Purpose
Show one homework or classwork as the parents see it, who has seen it and who has sent work, and let the teacher review, edit or withdraw it.

## Entry and exit
- Comes from: b1, b5 (latest table), the result of a post (**View**), the Home card.
- Goes to: b2 in edit mode (**Edit**), b4 (a row with a submission), b1 or b5 (breadcrumb).

## Fields and content
- **Header**: title, "8-A · English", "Posted by Isha Menon, 14 Oct, 9:12 am". Tags: **Classwork**, **Edited** (with the time), **Withdrawn**, **Cover** (posted by a covering teacher).
- Banner (one, for the state): Withdrawn: "Withdrawn by {name}: {reason}." (the server's `withdrawnBy`, `withdrawnReason`, `withdrawnAt`); `readOnlyReason` as a quiet line ("This year is closed.").
- **Details**: due line ("Due 14 Oct" or "Was due 14 Oct"; classwork: "Taught on 14 Oct" and the period when `slotLabel`), **Instructions** (plain text, line breaks kept), **Attachments** (kind, name, size; a link as a link; "Files open in the real app.").
- **Submission line**: online: "Parents send a photo or PDF. 24/38 submitted"; notebook: `notebookNote` "Done in the notebook; no online submission."; classwork: the same line.
- **Figures** (tiles): **Seen by parents** (percent and "31 of 38"), and for online homework **Submitted**, **To review**, **Reviewed**, **Redo asked**, **Late**.
- **Roll list** (`studentRows`, in roll order, a table on 640 and wider, cards below): roll, name, **Seen** (Seen by {guardian name}, time) or **Not seen**, and for online homework the work state: **Not submitted**, **Submitted**, **Late**, **Reviewed**, **Redo asked** (with the file count and time). A row with a submission is a button that opens b4. No mobile number is shown anywhere.
- **History** (collapsed, newest first): "Edited by Isha Menon, 14 Oct, 3:10 pm" with the earlier title, text and due date (`before`); "Withdrawn by ... : reason".
- **Actions** (header, only what `can` allows):
  - **Edit** (`can.edit`, the author): b2 in edit mode.
  - **Mark all as reviewed ({n})** (`can.reviewAll`, `reviewAllCount` = rows that are Submitted, not Redo asked): a dialog "Mark {n} submissions as reviewed?" with an optional **Remark** (up to 200, default "Checked") and **Mark reviewed** / **Not now**. Result "All submissions marked reviewed".
  - **Download submissions** (`can.review`, online homework): the server builds the CSV (roll, student, status, late, reviewed on, remark); the page saves it and says "The list was downloaded."; logged by the server.
  - **Withdraw** (`can.withdraw`, the author or the Principal): a dialog "Withdraw this homework?" explaining "It disappears from every Diary and stays on the school record as Withdrawn. Families that had opened it are told." with **Reason** (required, 5 to 300 characters, counter) and **Withdraw** (danger) / **Keep it**. Result "The homework was withdrawn." and the server's `notified` ("2 families were told").

## Rules and validation
- Withdraw reason: empty: "Write a reason."; under 5: "Write at least 5 characters." (field `reason`, code `VALIDATION_ERROR`); over 300: "Use at most 300 characters." Already withdrawn: 409 `ALREADY_WITHDRAWN` "This homework is already withdrawn."; closed year: 409 `YEAR_CLOSED`; not allowed: 403 `NOT_ALLOWED` "Only the teacher who posted it, or the Principal, can withdraw it."
- Mark all as reviewed: 409 `NOTHING_TO_REVIEW` "Nothing is waiting for review."; 409 `HOMEWORK_WITHDRAWN`; 403 `NOT_ALLOWED`; remark over 200: `VALIDATION_ERROR` (field `remark`).
- Reviewing is for the author, a teacher of the same division and subject, and a covering teacher of the date. The class teacher and leaders read only (their `can.review` is false and the roll rows are not buttons for review, only for reading).
- Seen is derived, never stored as a percent: the count is children who could see it (HW2), a child who joined after it was posted counts only if it is still due.
- A withdrawn homework: submissions stay visible, nothing can be reviewed, edited or withdrawn again.
- A closed year: everything read only; the buttons are disabled with `readOnlyReason`.
- The page never renders HTML.

## States to build
Loading (header and roll skeleton); error with **Try again**; not found (404); homework: posted, edited, notebook, online with each row state, classwork (no submission line), withdrawn, cover, closed year; dialogs (confirm, busy, error kept in the dialog, success toast); a row without parents who have seen it; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
All buttons the server does not allow are **hidden** when the role never has them (Edit for a leader) and **disabled with the reason printed** when the state blocks them (closed year, withdrawn). Mark all as reviewed is hidden when nothing is waiting.

## Responsive
375: the roll list is a list of cards (name, roll, seen line, work state), the actions are a row of buttons that wraps, dialogs are full width sheets. 768: roll table. 1440 and 1920: figures in a row, roll table with the work state at the right. No horizontal page scroll.

## Accessibility
One `h1`; figures are a labelled list; the roll table has a caption and column headers (cards are a `ul`); a row that opens b4 is a real button named "Review {name}'s work" for a teacher who may review, otherwise "View {name}'s work"; dialogs trap focus and return it; errors use `role="alert"`; state words are text, not colour.

## Downstream
Withdraw hides the homework from every Diary at once, writes the record and counts the families told. Mark all as reviewed closes every Submitted row with the remark. The Home card **Homework to review**, b1, b5 and the parent's list (b6) refresh.

## Role differences
Author and same-pair teachers: everything except edit (author only). Class teacher, co-class teacher and leaders: read. Principal: read and withdraw. Vice Principal and Administrative Officer: read. Trustees: no page.

## Exact copy
- Posted by {name}, 14 Oct, 9:12 am · Classwork · Edited · Withdrawn · Cover · Due 14 Oct · Was due 14 Oct · Taught on 14 Oct
- Done in the notebook; no online submission. · Files open in the real app.
- Seen by parents · Submitted · To review · Reviewed · Redo asked · Late · Seen · Not seen · Not submitted · Seen by {name}
- Edit · Mark all as reviewed ({n}) · Download submissions · Withdraw · Reason · Keep it · Not now
- All submissions marked reviewed · The homework was withdrawn. · The list was downloaded.
- This homework was not found. · This homework is already withdrawn. · Nothing is waiting for review.
