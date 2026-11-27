# A19. Teacher: Chat with parents

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.5, 4 R31, R33 to R38, 11 screen a19, 24 "14a-4 contract", CH1 to CH25) | Part: **14a-4 Chat** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A19 Chat with parents** (list) | `/schools/:schoolId/chats?filter=unread&q=` | Menu **Chat with parents** (`/school/chats`, Teacher "My work" group); the Home card "Unread chats" if shown |
| **A19 Chat with parents** (one thread) | `/schools/:schoolId/chats/:threadId` | A row of the list; **New message** |

Code: `src/features/communication/pages/TeacherChatPage.tsx` (stub exists; one component for both routes), parts in `src/features/communication/parts/` (shared with A18: `ChatThreadView`, `ChatBubble`, `ChatComposer`), paths in `chatUi.ts`, words in `src/domain/chat.ts`. Calls: `GET /chats`, `/chats/unread`, `/chats/students`, `/chats/:tid`; `POST /chats/start`, `/chats/:tid/messages`, `/chats/:tid/read`, `/chats/:tid/messages/:mid/report` (all under `/schools/:schoolId`).

Who sees it: a **Teacher** (class teacher, co-class teacher or subject teacher), own threads only. Coordinators, the Principal and the other staff roles do not have this page (they oversee on A20; "You cannot see this page." `NOT_ALLOWED`). Another teacher of the same child does not see these threads. A parent, student and trustee get "You cannot see this page."

## Purpose
Let a teacher answer parents and, when needed, write first about a child they teach, in a record the school keeps, without ever seeing or sharing a phone number and without being pushed to answer at night.

## Content, top to bottom (list)
1. **Header** "Chat with parents", subtitle "Write to the parents of the children you teach. Phone numbers are never shared." Actions: **New message** (disabled with `startReason`: "Chat is switched off by the school." / "You do not teach any child yet." / "This school year is closed.").
2. **Toolbar**: filter **All / Unread**, search (child or guardian name).
3. **Rows** (unread first, then newest message): "Nirav Sharma · parent of Aarav", the class "5-A", the last preview ("You:" for own), the time, an unread count with "2 new", tags **Closed** (by the school) or **Read only** (with the reason in the thread). From 1024 the list is the left column and the thread opens on the right; on a phone the thread is its own page with a back arrow.
4. **New message** (dialog): a list of the children I teach (`GET /chats/students`) with a search box, a division filter, the roll number, the guardian names ("Nirav Sharma and Meera Sharma", never a number) and my role ("Class teacher", "Mathematics teacher"); a child with a thread shows **Open chat**; a child nobody can be reached for is disabled with "No parent of this child can use chat. Ask the school office."; step 2 the text box and **Send**.

## Content (one thread)
1. **Header**: "Nirav Sharma · parent of Aarav" (both names when both guardians use the thread: "Nirav Sharma and Meera Sharma · parents of Aarav"), "5-A", the state tag. No contact details.
2. **Messages**: as in A18 with the sides reversed (mine on the right); each parent bubble names the guardian who wrote; ticks on my own messages (Sent, Delivered, Read); a **Report** control on the parent's messages; day headings; **Load older messages**.
3. **Box**: the same text rules, counter, the `hint` line ("Phone numbers are never shared." or "Quiet hours: your message is delivered at 07:00." for a message to a parent at night) and **Send**. When sending is not possible the box is replaced by `sendReason`.
4. **Report dialog** as in A18 (the parent is not told).

## Rules and validation
- A teacher sees only own threads and only children taught (current year). A child that is not taught is not in the picker and the API answers `NOT_YOUR_STUDENT`.
- Text 1 to 1,000 characters, no attachments, no phone numbers (`PHONE_NUMBER_NOT_ALLOWED` shown under the box), at most 40 messages a day per thread.
- Messages sent between the quiet hours are held and delivered at the quiet end; the parent gets no notification before. The teacher is never held to the reply hours and is not notified of a parent's night message until the morning (the message itself is delivered at the quiet end).
- A teacher can start a chat although parents cannot (the school's setting only stops parents starting).
- Opening a thread on screen marks the parents' delivered messages read (`POST .../read`); the unread numbers in the menu and the list refresh from the cache tag.
- If I stop teaching the child, I am Left, or the year closes, the thread becomes **Read only** with the reason.
- A thread closed by the school shows "This chat is closed by the school." and no box.

## States to build
Loading; error with **Try again**; no children taught ("You do not teach any child yet."); no chats yet ("No chats yet. Choose New message to write to a parent."); filter with nothing ("No unread messages."); chat switched off; sending, failed send with **Resend**; quiet-hours hold; closed; read only; daily limit; reported; picker loading, empty search ("No child matches 'xyz'."), child with no reachable parent; refreshing; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
The box and **New message** are replaced or disabled with their reason printed beside them. The guardian names are display only.

## Responsive
375: list page, then thread page; the box above the keyboard. 768: the same with the picker as a full-width dialog. 1024 and up: two columns (list about 360 px, thread). 1920: content capped. No horizontal page scroll.

## Accessibility
As A18; the list row is named "Nirav Sharma, parent of Aarav, 5-A, 2 new messages"; the picker is a listbox with a search label "Find a child".

## Downstream
Sending, reading and reporting refresh the `Chats` tag. A report is shown on A20 and tells the Coordinator.

## Role differences
Teacher only. There is no Coordinator or Principal view of the same page; leaders use A20 and never write into a thread.

## Exact copy
- Chat with parents · Write to the parents of the children you teach. Phone numbers are never shared.
- New message · Find a child · Open chat · Nirav Sharma and Meera Sharma · parent of Aarav · parents of Aarav
- You do not teach any child yet. · No chats yet. Choose New message to write to a parent. · No unread messages.
- No parent of this child can use chat. Ask the school office. · You can only chat about children you teach.
- The sentences of A18 for quiet hours, ticks, report, closed, read only, off and the limit.

## Built (2026-10-23)
`TeacherChatPage.tsx` (one component for both routes) with parts `TeacherChatList`, `TeacherChatThread` and `TeacherChatNewDialog`; the thread itself is the shared `ChatThreadView` of a18 (bubbles, ticks, composer, report dialog, load older, pending and Resend); styles `chatStaff.module.css`.
- List: tabs **All / Unread (n)**, search, rows as links (name and role, class, last words with "You:", time, "2 new", Closed or Read only), paging. The list and the open thread ask the server again every 20 seconds while the tab is in view. From 1024 the list is the left column (22.5 rem) and the thread the right; below it the list or the thread, with **All chats** as the way back.
- **New message** is a dialog: step 1 "Find a child" (search, class filter when the teacher teaches more than one, paging by 30), each child with class, roll number, role and guardian names; a child with a thread offers **Open chat**, a child nobody can be reached for is disabled with the server's reason; step 2 the text box (1 to 1,000 characters, server errors such as the phone number rule under the box) and **Send**. One `clientRequestId` per dialog, so a second press or a retry is saved once. The thread opens afterwards and the toast carries the server's notice (held for the quiet hours or sent).
- The reply-hours line sits in the shared composer and shows only when the thread carries `deskLine` (the contract gives it to the parent side only, so a teacher normally sees none).
- States: loading, error with Try again, no children taught or no chats yet, no unread, no match, chat switched off banner (threads stay readable), year closed note, thread not found, no permission.
- Not browser-checked at 375, 768, 1440, 1920 or in Dark.
- **Home card (built 2026-10-23).** "Parent chats" on the Teacher Home (role Teacher only): `TeacherChatHomeCard` + shared `ChatHomeCardView`, mounted in `HomePage`. Reads `useGetTeacherChatUnreadQuery`; "{n} unread messages in {m} chats." with **Read messages** (or "No unread messages." with **Open chat**) to `/schools/:schoolId/chats`; skeleton; "Chat could not be loaded." with **Try again**; "Chat is switched off by the school." when off. The menu item **Chat with parents** shows the unread number (`isChat` in `navigation.ts`, drawn in `AppShell` next to the Approvals number). Test: `chatHome.ui.test.tsx` (group `14a-4-ui`).
