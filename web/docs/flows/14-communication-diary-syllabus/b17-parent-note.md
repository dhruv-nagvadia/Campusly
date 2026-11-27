# B17. Parent: one note, Acknowledge and reply

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 PV2, PV5, PV6, 11 screen b17, 20 A3, A5) | Part: **14b-II Notes to parents** | Surface: responsive web, phone first.

Role: **Parent** (a guardian who is a recipient of the note). Route: `/parent/diary/notes/:noteId`. API: `getParentNote` (`ParentNoteDto`), `markNoteOpened`, `acknowledgeNote`, `replyToTeacher`. Opened from b16.

## Purpose
Let a parent read one note in full, tell the school it was read, and talk to the teacher about it in a private thread. No phone numbers, no group chat.

## Entry and exit
- Comes from: **Open note** on b16, a link in a message.
- Goes to: back to b16 (**Back to Notes**, with the child chosen).

## Fields and content
- Title **Note**, breadcrumb Diary, Notes, the category.
- **Note card**: tags (category, **New** while nobody in the family has acknowledged, **Withdrawn**), the line "From Kavita Desai · 14 Oct 2026, 3:10 pm", the child ("Aarav Sharma · Class 5-A"), the full text in its own script (`lang` set), plain text, line breaks kept. A voice note shows the placeholder "Voice note · name · 0:45" and "Voice notes play in the real app." A withdrawn note shows a warning "This note was withdrawn by the school" in place of the text.
- **Acknowledge** block:
  - The people who acknowledged, one line each: "Nirav Sharma acknowledged this note, 14 Oct 2026, 4:05 pm" ("You acknowledged..." for this guardian), and the server's `readLine` ("The teacher can see that you have read it").
  - **Acknowledge** (primary) with the line "Tell the teacher you have read it. This cannot be undone." when `canAcknowledge`. When the guardian already did it the button is drawn **disabled** and says **Acknowledged**; when it is not possible for another reason (withdrawn, year closed) it is disabled and the server's `acknowledgeReason` is printed under it.
- **Thread** (heading **Messages with the teacher**): the replies in time order, each with the name (guardian or teacher), the time, and the text. The guardian's own replies are on the right (marked "You"), the teacher's on the left. A reply held for quiet hours says "Reaches the teacher in the morning." No phone number on either side. Empty: "No replies yet."
- **Reply box** when `canReply`: **Reply to the teacher** (multi-line), helper "Up to 1,000 characters. Sending a reply also tells the teacher you have read the note." (the second sentence only while this guardian has not acknowledged), the line "You can send {n} more replies on this note today.", the server's `quietHoursLine` when present, and **Send reply** (primary). When `canReply` is false: no box; the server's `replyReason` is printed in its place ("This note was withdrawn by the school.", "This year is closed."). With 0 replies left the box and the button are drawn **disabled** with "You have sent the most replies allowed on this note today. Try again tomorrow."

## Rules and validation
- **Opened:** after the note has loaded and it is Sent, the page calls `markNoteOpened` once (the recipient `readAt`). A GET never writes (D3). A failure is silent. A note that is not found never calls it.
- **Acknowledge:** one tap, cannot be undone; loading while sending; success toast with the server's message; `ALREADY_ACKNOWLEDGED` is treated as done (the page reloads); other refusals show their message in a danger box.
- **Reply:** empty or spaces only: "Write a reply"; over 1,000 characters: "Use at most 1,000 characters." The box counts the characters. The server checks the same and may send `fields.text`. `RATE_LIMIT` (429), `NOTE_NOT_REPLYABLE` and `YEAR_CLOSED` show their messages in a danger box and the page reloads so the box matches the server. A double tap is safe: one `clientRequestId` per attempt, renewed after an answer. On success the box is emptied, the toast says "Reply sent" and the thread shows the new reply.
- A note that is not a recipient's, awaiting, returned or of another family answers 404: the page says "This note was not found." with **Back to Notes**.
- Plain text only; nothing the parent types or the teacher wrote is rendered as HTML.

## States to build
Loading; error with **Try again**; not found; note (New, read); withdrawn; acknowledging; acknowledged; thread empty and with replies; reply box (empty, typing, error, sending, 0 left, closed reason); Light and Dark; 375 / 768 / 1440 / 1920.

## Responsive
375: one column, buttons full width and at least 44 px high, the reply bubbles up to the full width. 768 and up: one readable column; buttons side by side. No horizontal page scroll; long words wrap.

## Accessibility
One `h1`; the thread is an ordered list named "Messages with the teacher"; each reply's author is text; the reply box has a visible label tied to its helper and error; the acknowledge result and the reply result are announced as status messages; errors use `role="alert"`; the focus ring is always visible.

## Downstream
Acknowledge and a reply write the acknowledgement that makes the note "Seen" for the school and refresh the notes lists and the chips (`newNotes`). A reply tells the writer; a reply when the guardian had not tapped Acknowledge also records an acknowledgement with source "reply".

## Role differences
Parent only. A parent whose guardian row has "Do not send notes" gets 404 for every note of that child and cannot tell why (b19).

## Exact copy
- Note · Back to Notes · Messages with the teacher · No replies yet.
- Acknowledge · Acknowledged · Tell the teacher you have read it. This cannot be undone.
- {name} acknowledged this note, {date and time} · The teacher can see that you have read it
- Reply to the teacher · Send reply · Reply sent · Write a reply · Use at most 1,000 characters.
- Up to 1,000 characters. Sending a reply also tells the teacher you have read the note.
- You can send {n} more replies on this note today. · You have sent the most replies allowed on this note today. Try again tomorrow.
- This note was withdrawn by the school · This note was not found.
