# B14. Check before sending (tab of the Diary overview)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 NT4 to NT6, 11 screen b14, 13 Q30, 20 A2 and A6) | Part: **14b-II Notes to parents** | Surface: responsive web.

Role: the **named approvers** of a note (Coordinator, Section Head in scope, Vice Principal, Principal). The Principal and the Vice Principal also see the other waiting notes of their scope as read-only rows. The writer of a note sees it with the decision disabled. Everyone else: none (403 `NOT_ALLOWED`). The server sets `canDecide`, `reason` and `decidable` per row; the page never works out who may decide. API: `getNotesToCheck` (`NoteCheckDto`), `decideNote`, `approveNotes`.

Route: `/schools/:schoolId/diary?tab=check`. The tab strip is drawn by `DiaryOverviewPage` and shows **Check before sending** only for a role that has it; this screen is `src/features/diary/parts/NoteCheckTab.tsx` (`NoteCheckTab`). The same decision can be made from the Approvals inbox panel (Flow 11) and from the note page b10; all three have the same effect.

## Purpose
Let a senior read each note that must be checked and either send it to the parent or return it to the teacher with a reason, quickly and with the full text in front of them.

## Entry and exit
- Comes from: the **Check before sending** tab, the Waiting for approval tile of b13, the Home card "Notes to check" (b21), the approval message.
- Goes to: the note page b10 (**Open note**), the student's Notes tab; the Approvals inbox is refreshed.

## Fields and content
- Title **Diary**, subtitle "Notes that wait for a check before a parent sees them. {scopeLine}".
- A line under the title: "{n} notes wait for a check. You can decide {decidable} of them."
- **Rows**, oldest waiting first, one card each (list named "Notes to check"):
  - A tick box for a row the person may decide (`canDecide`); for other rows no tick, the reason is printed instead.
  - Student and class ("Aarav Sharma · 5-A"), the **category** tag, "Written by {teacher}", "Sent for a check {date}", the request number.
  - The **full text** of the note in its script (`lang` set), the language when not English, "Voice note, 40 s" when attached.
  - **Approve** (primary) and **Return** (secondary) for a decidable row; for a row the person may not decide both are drawn **disabled** with the server's `reason` under them: "You wrote this note. Someone else must approve it." for the writer's own note, "Waiting for the Coordinator." for a note that belongs to another approver.
  - **Open note** link.
- **Approve selected ({n})** (bar above the list, sticky at the bottom on a phone): works on the ticked rows; **Select all I can decide**, **Select none**. Disabled with "Tick the notes you want to approve." while none is ticked.
- **Approve**: one tap, no dialog; toast "Approved. Note sent to the parent." (the server message). The row leaves the list.
- **Return**: opens a dialog "Return this note?" naming the student and teacher, with **Reason** (5 to 300 characters, counter). Result toast "Returned. The teacher is told your reason."
- **Approve selected**: a dialog "Approve {n} notes?" that says "The parents of these children will see them now." and lists the names; the result is the server message ("Approved 3 notes."). Each note's own request is decided; a failure never blocks the rest. Notes that failed are shown in an alert "{k} notes could not be approved" with each student's name and the server's reason (already decided, year closed, the writer changed it), and stay in the list (refreshed).

## Rules and validation
- Return reason: "Write a reason." when empty, "Write at least 5 characters.", "Use at most 300 characters." (server `REASON_REQUIRED` and `VALIDATION_ERROR`, field `reason`).
- Server refusals in words: `SELF_APPROVAL`, `NOT_ALLOWED`, `ALREADY_DECIDED` ("Someone already decided this note."; the list refreshes), `REQUEST_CHANGED` ("The writer changed this note. Read it again."; the list refreshes), `YEAR_CLOSED` "This year is closed.".
- A return needs its own reason, so there is no "Return selected".
- The page never prints a mobile number. The approver reads the whole text here; the writer's name is shown because the approver must know whom to ask.
- Only the Approve and Return buttons change data. While one row is saving its buttons are busy and the others stay usable.

## States to build
Loading (skeleton rows); error with **Try again**; empty (**Nothing is waiting for your check.**); read-only reason line when given; row states: decidable, own note (disabled with the reason), other approver's note (disabled with the reason); approving (busy), returning dialog (field error, server error, submitting); bulk dialog (submitting) and bulk result with failures; denied (**You cannot open this page.** and the server words); refreshing; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Approve and Return on a row the person may not decide: disabled with the reason printed under them. Approve selected: disabled with "Tick the notes you want to approve." Ticks on rows the person may not decide are not drawn.

## Responsive
375: one card per note, buttons full width and at least 44 px, the bulk bar sticky at the bottom, dialogs fill the width. 768: the buttons side by side. 1440 and 1920: one readable column capped at the content maximum, the text and the buttons side by side from a wide container. No horizontal page scroll; Gujarati and Hindi text wraps.

## Accessibility
One `h1`; each card is a list item named by the student and category; the tick boxes have the student's name; disabled buttons keep their reason text next to them (not a tooltip only); dialogs trap focus and close on Esc; the bulk result is announced (`role="status"` or `alert`); statuses are text.

## Downstream
Approve makes the note Sent and builds its recipients and messages; Return makes it Returned and tells the writer. Both refresh `Notes`, `Approvals` and `Diary` (the parent's chips and the b13 tiles).

## Role differences
Coordinator or Section Head in scope: decide. Vice Principal, Principal: decide; also read the other waiting notes of their scope. The writer: sees own note disabled. The Administrative Officer, Trustees, teachers: none.

## Exact copy
- Check before sending · Notes that wait for a check before a parent sees them.
- Approve · Return · Approve selected · Select all I can decide · Select none · Open note
- Return this note? · Reason · Return note · Not now
- You wrote this note. Someone else must approve it. · Waiting for the Coordinator.
- Approved. Note sent to the parent. · Returned. The teacher is told your reason.
- Nothing is waiting for your check. · Tick the notes you want to approve. · The parents of these children will see them now.

## Built (2026-10-20)
Built by the 14b-II UI session: `src/features/diary/parts/NoteCheckTab.tsx` (`NoteCheckTab`) mounted by `pages/DiaryOverviewPage.tsx` for `?tab=check`; the Return dialog is `parts/NoteReasonDialog.tsx`. As written above.
