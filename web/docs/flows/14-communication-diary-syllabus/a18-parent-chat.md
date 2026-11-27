# A18. Parent: Chat

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.5, 4 R31, R33 to R38, 11 screen a18, 24 "14a-4 contract", CH1 to CH25) | Part: **14a-4 Chat** | Surface: responsive web, phone first. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A18 Chat** (list) | `/parent/chat?child=<studentId>&filter=unread` | Menu **Chat** (under Family); the **Chat** tab of the Messages strip; the WhatsApp or SMS note "Open the app to read" |
| **A18 Chat** (one thread) | `/parent/chat/:threadId` | A row of the list; **New message** (opens or continues the thread); the same note |

Code: `src/features/parentMessages/pages/ParentChatPage.tsx` (stub exists; one component for both routes), parts in `src/features/parentMessages/parts/`, shared thread parts in `src/features/communication/parts/` (`ChatThreadView`, `ChatBubble`, `ChatComposer`, `ChatNoticeCard`), paths in `chatUi.ts`, words in `src/domain/chat.ts` (`CHAT_TEXTS`). Calls: `GET /parent/chats`, `/parent/chats/unread`, `/parent/chats/teachers`, `/parent/chats/:tid`; `POST /parent/chats/notice`, `/parent/chats/start`, `/:tid/messages`, `/:tid/read`, `/:tid/messages/:mid/report`.

Role: **Parent** (the Parent workspace; any guardian of the family whose link to the child is not blocked). A student, staff member or trustee who types the address sees "Page not found" (the same guard as the other parent pages).

## Purpose
Let a parent write to the teachers of their child, read the answers, and know when a message will arrive, without ever seeing a teacher's phone number or showing their own. One thread is one child and one teacher; both guardians of the family share it.

## Entry and exit
- Comes from: the menu, the Messages strip, a note on WhatsApp or SMS, the Home card "Chat (n)" if shown.
- Goes to: a thread; back to the list; the other tabs of the strip (Circulars, Calendar).

## Content, top to bottom (list)
1. **Header** "Chat", subtitle "Write to your child's teachers. Phone numbers are never shared." and the Messages strip with "Chat (2)" when `unread` is above 0.
2. **Notice card** (when `notice.accepted` is false): the text from the server and the button **I understand**. Until it is accepted **New message** and every send are disabled with the reason "Read and accept the chat notice before you write." (the page can still read).
3. **Child chips** (only when the family has two or more children): **All children** and one chip per child; `?child=`.
4. **Toolbar**: filter **All / Unread**, a search box (teacher or child name), and **New message** (disabled with `startReason`: "Chat is switched off by the school." / "The school lets only teachers start a chat. You can reply when a teacher writes to you." / "This school year is closed.").
5. **Rows** (newest message first): the teacher's name and role ("Isha Menon · Class teacher"), the child ("Aarav · 5-A"), the last message preview (80 characters, "You:" in front of your own), the time, a round unread count (and the words "2 new messages" for screen readers), tags **Closed** or **Read only**, and the line `awayText` ("Isha Menon is on leave until 25 Oct.") when set. A row opens the thread.
6. **New message** (dialog): step 1 choose the child (when more than one) and the teacher from `GET /parent/chats/teachers` (each teacher with the role, "Chat started" when a thread exists; a teacher who cannot be written to is disabled with the reason beside the name); step 2 the text box; **Send**. Sending to a teacher with a thread continues that thread.

## Content (one thread)
1. **Header** with a back arrow on a phone, the teacher's name, role, the child and class, the state tag, `awayText`, and `deskLine` ("Teachers usually reply on school days between 08:00 and 16:00.").
2. **Messages** (oldest first, grouped by day with a date heading, the newest in view): your side on the right and the teacher on the left; each bubble shows the sender's name for a guardian ("Nirav Sharma", "Meera Sharma"), the text (line breaks kept), the time, and for your own messages a tick state in words and an icon: **Sent** (held, with "Delivered at 07:00"), **Delivered**, **Read**. **Load older messages** when `hasOlder`. A **Report** control (a quiet text button with a menu icon) on each of the teacher's messages when `can.report` and `canReport`.
3. **Box**: a text area (1 to 1,000 characters, counter "182 of 1,000"), **Send** (also Ctrl+Enter), and under it the `hint` line: "Phone numbers are never shared." or, in quiet hours, "Quiet hours: your message is delivered at 07:00." After a send in quiet hours the bubble shows **Delivered at 07:00** at once and a toast "Quiet hours: your message is delivered at 07:00."
4. When `can.send` is false the box is replaced by `sendReason` on a calm card: "This chat is closed by the school." / "{Teacher} no longer teaches {child}. Start a chat with the new teacher." with the button **Write to {new teacher}** when a teacher can be started / "Chat is switched off by the school." / "This school year is closed. This chat is kept for reading." / "You have reached today's limit for this chat. You can write again tomorrow."
5. **Report dialog**: "Report this message?", an optional reason (0 to 200), **Report message**, **Cancel**. After: toast "Reported. The Coordinator will look at this chat."; the bubble shows **Reported**; the teacher is not told.

## Rules and validation
- Text 1 to 1,000 characters after trimming; empty: "Write a message"; no attachments, photos or voice. A phone number in the text: "Phone numbers cannot be sent in chat. Ask the school office to arrange a call." under the box; the text stays so the parent can edit it.
- Opening a thread calls `POST .../read` once the thread is on screen and visible; the list's unread numbers refresh from the cache tag.
- The same text sent twice by a double click is saved once (`clientRequestId`).
- A held message of the teacher is never shown (the server does not send it). A held message of the parent shows with its delivery time.
- Both guardians see the same thread; your side is on the right and labelled "You" or the guardian name, so who wrote is always in words.
- A thread of a child the parent is blocked for, or another family's thread, answers 404: the page shows "We could not find that chat." with **Back to Chat**.
- The page never renders HTML. Messages that look like links stay text.

## States to build
Loading skeletons (list and thread); error with **Try again**; no child linked (`emptyText`: "No child is linked to this mobile number. Ask the school office."); the chat is switched off (`enabled` false: a calm banner "Chat is switched off by the school." above the list, rows still open); no chats yet ("No chats yet. Choose New message to write to a teacher." or, when parents cannot start, "No chats yet. When a teacher writes to you it appears here."); filter Unread with nothing ("No unread messages."); notice not accepted; sending (button busy, bubble appears at once as Sent and is replaced by the saved one; on failure the bubble shows "Not sent. Try again." with **Resend**); quiet-hours hold; closed; read only; daily limit; reported; older messages loading; refreshing (dim, `aria-busy`); a thread with many messages; a held-only thread; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
The box is replaced by its reason line in every state where sending is not allowed (above). **New message** and the teacher rows are disabled with their reasons printed beside them, never just greyed. The notice cannot be skipped.

## Responsive
375: the list is the page; a thread is its own page with a back arrow, the box sticks to the bottom above the keyboard, bubbles take up to 85 percent of the width, the strip scrolls inside itself, 44 px tap areas. 768: the same, with larger bubbles. 1024 and up: two columns, the list (about 360 px) on the left and the open thread on the right; with no thread open the right side says "Choose a chat." 1920: content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; the list is a `ul` named "Chats"; a row is a link named "Isha Menon, Class teacher, about Aarav, 2 new messages, last message 14:05"; the thread is a `log` region (`aria-live="polite"`) named "Messages with Isha Menon"; each bubble is named "You, 14:05, Read" or "Isha Menon, 09:12"; the tick state is text as well as an icon; the box has a visible label "Message"; errors use `role="alert"`; the dialogs trap focus and close with Esc; focus returns to the box after sending.

## Downstream
Sending, reading and reporting refresh the `Chats` tag (the list, the strip count and the Home card). A report tells the Coordinator (a20). A message held in quiet hours is released by the first read after the quiet end.

## Role differences
Parent only. Nothing here shows a teacher's number or another family. The teacher cannot see that a parent reported a message.

## Exact copy
- Chat · Write to your child's teachers. Phone numbers are never shared. · Chat (2)
- New message · Choose a child · Choose a teacher · Chat started · Send · Write a message · {n} of 1,000
- Phone numbers are never shared. · Quiet hours: your message is delivered at {time}. · Delivered at {time} · Sent · Delivered · Read · Not sent. Try again. · Resend
- Teachers usually reply on school days between {from} and {to}. · {Teacher} is on leave until {date}.
- I understand · Read and accept the chat notice before you write.
- Report this message? · Report message · Reported · Reported. The Coordinator will look at this chat.
- This chat is closed by the school. · {Teacher} no longer teaches {child}. Start a chat with the new teacher. · Chat is switched off by the school. · This school year is closed. This chat is kept for reading. · You have reached today's limit for this chat. You can write again tomorrow.
- The school lets only teachers start a chat. You can reply when a teacher writes to you. · The school lets you chat with the class teacher only.
- No chats yet. Choose New message to write to a teacher. · No unread messages. · Choose a chat. · We could not find that chat. · Load older messages

## Built (2026-10-23)
- **Files.** Page `src/features/parentMessages/pages/ParentChatPage.tsx` (both routes, one component; address keeps `child`, `filter`, `q`, `page`, and `new=1[&child=&teacher=]` for the dialog); parts in `src/features/parentMessages/parts/`: `ParentChatList`, `ParentChatRow`, `ParentChatNewDialog`, `ParentChatNotice`, `ParentChatThreadPane`, `parentChatText.ts`; CSS `parentChat.module.css`. The thread itself is the shared `ChatThreadView` family in `src/features/communication/parts/` (`ChatThreadView`, `ChatThreadMessages`, `ChatThreadBubble`, `ChatThreadComposer`, `ChatThreadReportDialog`, `chatThreadText.ts`, `ChatThread.module.css`), reused by a19.
- **Layout.** Under 1024 the list or one thread is the page (the title block and the strip give way to the thread header with an "All chats" back link, the box sticks to the bottom); from 1024 the list (5 parts) sits left and the thread (7 parts) right in a panel with its own scrolling, "Choose a chat." when none is open.
- **Messages strip.** `MessagesTabs` now reads `useGetParentChatUnreadQuery` itself (the `chatUnread` prop is gone), so "Chat (2)" shows on all three tabs; on the chat page the count refreshes every 20 seconds.
- **Refresh.** The list, the open thread and the unread count ask again every 20 seconds while the tab is in focus (`CHAT_POLL_MS`); a send, a read and a report refresh the `Chats` tag at once. Held messages are released by the server on those reads.
- **Sending.** The text clears at once and a bubble shows "Sending"; the saved message replaces it. A lost connection leaves "Not sent. Try again." with Resend (same `clientRequestId`); a refusal by the server (phone number, limit, closed) puts the text back with the sentence under the box. Ctrl+Enter sends; Send is disabled while the box is empty ("Write a message to send it."). A held message shows "Sent" and "Delivered at 07:00" with a dashed bubble and a toast with the quiet-hours sentence.
- **Notice.** The first-use notice is a card on the list and, instead of the box, in the thread until **I understand** (so a phone user in a thread sees it). **New message** is disabled with its reason printed beside it (chat off, parents cannot start, notice).
- **States built.** Loading, error with Try again, no child (`emptyText`), chat off banner, year closed banner, no chats (two texts), no unread, no search match, 404 chat ("We could not find that chat."), 404 child, 403 ("You cannot see this page."), closed, read only (with "Write to {teacher}" or "Open chat with {teacher}" when another teacher can be written to), daily limit and chat off through `sendReason`, reported mark, older messages (Load older messages), a thread with no delivered messages.
- **Deviations.** The "New message" dialog is one form (child, teacher, text), not two steps. A guardian blocked by "Do not send notes" sees `emptyText` as if no child were linked and nothing about why (contract CHD12). The bubble name is the guardian's name; the DTO does not say which guardian of the family is the caller, so "You" is not written (own side is on the right). Phone numbers are not checked in the form (the server refuses them); add the pure check from `src/domain/chat.ts` when the backend writes it.
- **Home card (built 2026-10-23).** "Chat (n)" on the Parent Home: `ParentChatHomeCard` + shared `ChatHomeCardView` (`parts/`), style `chatHome.module.css`, mounted in `HomePage`. Reads `useGetParentChatUnreadQuery`; shows "{n} unread messages in {m} chats." with **Read messages** (or "No unread messages." with **Open chat**) to `/parent/chat`; loading skeleton; "Chat could not be loaded." with **Try again**; "Chat is switched off by the school." when the school switched chat off. The menu item **Chat** carries the unread number (`isChat` in `navigation.ts`, drawn in `AppShell`).
- Not done: browser check at 375, 768, 1440, 1920 and Dark.
