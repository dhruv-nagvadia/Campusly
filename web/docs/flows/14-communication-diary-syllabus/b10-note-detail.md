# B10. Note and thread

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.4, 4 NT5 to NT7, PV1, PV4 to PV7, PV9, 11 screen b10, 20) | Part: **14b-II Notes to parents** | Surface: responsive web.

Role: the **writer**, the **class teacher** and **co-class teacher** (read, reply for a writer who has left, record a phone call), the **approver** (Coordinator, Section Head, Vice Principal, Principal named for this note; decides), **leaders in scope** (read). A note the caller may not see answers 404. The server sets `can` and the reasons; the page never works out a role. API: `getNote`, `editNote` (b9), `sendNoteAgain`, `decideNote`, `withdrawNote`, `replyToParent`, `informByPhone`.

Route: `/schools/:schoolId/diary/notes/:noteId`.

## Purpose
Show one note with who has seen it, what was delivered, the conversation with the family and everything that happened to it, and give the person the one action that fits the state.

## Entry and exit
- Comes from: a row of b8 or b11, the Check list (b14), the Approvals inbox panel, the student Notes tab.
- Goes to: b9 (**Edit**), b8 (breadcrumb), the Approvals inbox is refreshed.

## Fields and content
- Title "Note about {student}", subtitle "{division} · {category} · written by {writer}, {date}". Breadcrumb **Notes to parents**.
- **Chips** (text): status (**Waiting for check**, **Sent**, **Returned**, **Withdrawn**), seen state (**Seen**, **Not seen**, **Informed by phone**, **Could not deliver**), year name.
- **Actions** (only those the server allows):
  - **Edit** (`can.edit`, Awaiting or Returned) opens b9.
  - **Send again** (`can.send`, Returned): sends it again; raises a new request, or sends at once when its category no longer needs a check.
  - **Approve** and **Return** (`can.decide`): Approve is one tap ("Approved. Note sent to the parent."); Return opens a dialog with a reason of 5 to 300 characters. For the writer of an Awaiting note a disabled **Approve** is shown with `decideReason` ("You wrote this note. Someone else must approve it.") printed under it.
  - **Informed by phone** (`can.phone`, a Sent note not yet seen or informed) opens the phone drawer (b12).
  - **Withdraw** (`can.withdraw`) opens a dialog with a reason of 5 to 300 characters: "The parent will see that the school withdrew this note. Their replies stay in the thread."
  - When none is allowed, `actionReason` is printed.
- **Banners**: Awaiting "Waiting for a check by {approverNames}. {requestNo}"; Returned "Returned: {returnedReason}. Edit the note and send it again."; Withdrawn "Withdrawn by {withdrawnBy}, {date}: {withdrawnReason}."; could not deliver (`undelivered`) "This note could not be delivered. Please contact the family."; `readOnlyReason` as an info alert.
- **Note card**: the full text in its own script (`lang` set), the voice note line ("Voice note, 40 s. The demo keeps the length, not the sound."), the language name.
- **Seen card**: acknowledgements ("Seen by Nirav Sharma, 14 Oct, by tapping Acknowledge" or "by replying"); the phone record ("Informed by phone by Isha Menon on 16 Oct: {remark}", with the guardian when one was named); "Nobody has seen it yet. {n} school days since it was sent." while none.
- **Delivery card** (Sent and Withdrawn notes): one line per guardian: name, relation, channel (App, WhatsApp, SMS), **Delivered** or **Failed**, "Opened 14 Oct, 9:12 am" or "Not opened". No phone number anywhere.
- **Conversation** (Sent and Withdrawn notes, or any note that has replies): the thread, oldest first, parent replies and teacher replies visibly different by name and side; "No replies yet."; the **Reply to the parent** box (`can.reply`: 1 to 1,000 characters, counter, **Send reply**, "Reply sent"). When it cannot be used the `replyReason` is printed in place of the box ("This note was withdrawn by the school.", "This year is closed.", "Only the writer answers.").
- **History** (collapsed, count): created, sent for approval, approved, returned, sent, edited (with a "Before the change" block holding the old category and text), withdrawn, phone, with who and when and the reason.

## Rules and validation
- Return reason: "Write a reason." when empty, "Write at least 5 characters.", "Use at most 300 characters." (server `REASON_REQUIRED`, `VALIDATION_ERROR`, field `reason`). Withdraw reason the same.
- Reply: "Write a reply" for empty or only spaces; over 1,000: "Use at most 1000 characters." (`text`). `NOTE_NOT_REPLYABLE` and `YEAR_CLOSED` are shown as an alert; the box then goes.
- Server refusals shown in words: `SELF_APPROVAL`, `ALREADY_DECIDED` ("Someone already decided this note."), `REQUEST_CHANGED` ("The writer changed this note. Read it again."; the page refetches), `NOTE_NOT_EDITABLE`, `ALREADY_WITHDRAWN`, `NOT_ALLOWED`, `YEAR_CLOSED`.
- A new `clientRequestId` per reply and per phone drawer open; a refusal gets a new one.
- The thread is between one family and the writer; the class teacher and the approver read it (BR-30-11). The page never prints a mobile number.

## States to build
Loading; error with **Try again**; 404 "This note was not found." with a link back; denied (403); one state per status (Awaiting, Sent seen, Sent not seen, Sent informed by phone, Sent undelivered, Returned, Withdrawn); the dialogs (submitting, field error, server error); reply sending; closed year; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Approve for the writer: disabled with the reason line. Reply and actions: replaced by the reason line, not hidden silently. Everything on the page is read only except the reply box and the dialogs.

## Responsive
375: one column, the actions wrap and fill the width, dialogs and the drawer fill the width, the reply box under the thread. 768: figures in two columns. 1440 and 1920: the note and conversation in the main column, the Seen, Delivery and History cards beside them, capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; each card has a heading; the thread is an ordered list named "Conversation", each reply with the name and time as text; the dialogs trap focus and close on Esc; statuses are text; errors use `role="alert"`.

## Downstream
Decide, return, withdraw and send again refresh the lists, the Approvals inbox and the parent's chips (`Notes`, `Approvals`, `Diary`). A teacher reply refreshes `Notes` only. A phone record refreshes `Notes` and `Diary` and takes the note off the b11 Not seen list.

## Role differences
Writer: Edit, Send again, Withdraw, Reply (and Informed by phone when also class teacher). Class teacher: read, phone record, reply when the writer has left. Approver: Approve, Return. Principal and Coordinator in scope: Withdraw. Vice Principal, Section Head: read.

## Exact copy
- Note about {student} · Waiting for check · Sent · Returned · Withdrawn · Seen · Not seen · Informed by phone · Could not deliver
- Edit · Send again · Approve · Return · Withdraw · Informed by phone · Reply to the parent · Send reply · Reply sent
- You wrote this note. Someone else must approve it. · Approved. Note sent to the parent. · Returned. The teacher is told your reason.
- Seen · Delivery · Conversation · History · Before the change · No replies yet. · Not opened · This note was not found.

## Built (2026-10-20)
Built by the 14b-II UI session. Page `src/features/diary/pages/NoteDetailPage.tsx` (`NoteDetailPage`), parts `NoteThread.tsx` (conversation and reply box), `NoteReasonDialog.tsx` (Return and Withdraw reasons), `InformByPhoneDrawer.tsx` (b12), history labels in `noteHelpers.ts`; route `/schools/:schoolId/diary/notes/:noteId`. As written above. Approve is one tap; for the writer of an Awaiting note a disabled **Approve** is shown with `decideReason` under it; after a refusal that means the page is out of date (`REQUEST_CHANGED`, `ALREADY_DECIDED`, `NOTE_NOT_EDITABLE`, `ALREADY_WITHDRAWN`) the note is read again. Phone acknowledgements are listed through the phone record line, not twice.
