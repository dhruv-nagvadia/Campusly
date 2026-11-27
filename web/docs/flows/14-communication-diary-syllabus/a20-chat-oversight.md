# A20. Chat oversight

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.5, 4 R37, 11 screen a20, 24 "14a-4 contract", CH14 to CH25, CHD12 to CHD17) | Part: **14a-4 Chat** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A20 Chat oversight** | `/schools/:schoolId/communication/chats?state=&q=&classId=&page=&thread=<id>&log=1` | Menu **Chat oversight** (`/school/chat-oversight`, Daily group of the Principal, Vice Principal, Section Head and Coordinator); the Home tile "Reported chats" if shown |

Code: `src/features/communication/pages/ChatOversightPage.tsx` (stub exists), parts in `src/features/communication/parts/`, paths in `chatUi.ts`. Calls: `GET /communication/chats`, `GET /communication/chats/access-log`, `POST /communication/chats/access-log/export`, `POST /communication/chats/:tid/open`, `/close`, `/reopen`, `/reports/:mid/resolve`, `/export` (all under `/schools/:schoolId`).

Who sees it: **Principal and Vice Principal** (every thread of the school), **Coordinator and Section Head** (threads of children in the leader scope). Only the **Principal** reads the whole access log and downloads a chat. Reopening is for the Principal and Vice Principal. The Administrative Officer, teachers, other staff, parents, students and trustees get "You cannot see this page." (`NOT_ALLOWED`). A leader who is also the teacher of a thread cannot open or close that thread (`OWN_THREAD`).

## Purpose
Give the school a controlled way to look after chats: see which are reported, closed or waiting for a reply; read one when there is a reason; close it if needed; and keep a record of every reading. The list never shows what people wrote.

## Content, top to bottom
1. **Header** "Chat oversight", subtitle "Reported messages, closed chats and chats waiting for a reply. Every time a chat is opened it is recorded." Actions: **Access log** (Principal), **Chat settings** (link to the rules page, `can.settings`).
2. **Mode line** (`modeText`): "You can open any chat. Every opening is recorded and the parent notice says so." or "You can open a chat only after a message in it is reported." If `enabled` is false: a banner "Chat is switched off by the school. Existing chats can still be read."
3. **Tiles** (also filters): Open, **Reported** (threads with an unresolved report, accent), Closed, **Waiting for a reply** (2 school days or more), Read only.
4. **Filters**: state (All chats, Reported, Open, Closed by the school, Read only, Waiting for a reply), class (only the classes in my scope), search (student or teacher name).
5. **List** (table from 1024, cards below): student and class, guardian names, teacher and role, state tag, messages count, last message date, **Reported** tag with the number of open reports, "Waiting 3 school days". Each row has **Open chat** (disabled with the reason "This school lets leaders open a chat only after a message in it is reported." when the mode is `reported_only` and the thread has no report; with "You are a teacher in this chat, so another leader must review it." for my own thread). No preview and no message text appear in the list.
6. **Open chat** (dialog): "Why are you opening this chat?" with a text box (5 to 200 characters), or, for a thread with an unresolved report, the line "Reason: Reported message" and no box needed; the line "This will be recorded." **Open chat**, **Cancel**. Choosing it calls `POST .../open`; each opening is recorded again.
7. **Review drawer** (`?thread=`): header with student, class, teacher, guardian names and state; the messages (oldest first, `truncated` note "Showing the latest 300 messages."); held messages marked "Held until 07:00"; a reported message has the tag **Reported** with who reported it and why, and **Resolve** (dialog with an optional note) or "Resolved by {name}"; **Who has opened this chat** (the last 20 entries: name, role, time, reason); buttons **Close chat** (dialog: reason 5 to 300, "Both sides will see that the school closed this chat. They will not see your reason."), **Reopen chat** (Principal and Vice Principal, only when closed; reason 5 to 300), **Download chat** (Principal, with a reason 5 to 200; CSV).
8. **Access log** (`?log=1`, Principal): a table of every opening, close, reopen, resolve and download: time, person and role, thread, reason, action; filter by thread, search by name; **Download CSV**.

## Rules and validation
- A Coordinator or Section Head sees only threads of children in their scope; a class outside scope answers 404 and is not in the class filter.
- Opening a chat always needs a reason except for a reported thread; the reason is stored with the person and the time; the same person opening again writes a second entry.
- Closing needs a reason of 5 to 300 characters; a closed chat accepts nothing and the parent cannot start another with the same teacher for the child until it is reopened.
- Resolving needs no reason; the note is optional (0 to 300).
- The drawer keeps the opened messages in page state only: closing the drawer forgets them, reopening writes a new entry. A bookmark of `?thread=` shows the "Why are you opening this chat?" dialog, never the messages.
- Nothing is edited or deleted; a reviewer never writes into a thread.

## States to build
Loading (tiles and list); error with **Try again**; no chats yet ("No chats have been started yet."); a filter with nothing ("No chat matches these filters." with **Show all chats**); chat switched off; `reported_only` mode (open disabled with its reason); own thread; open dialog validation; opening (button busy); review drawer loading, error, truncated, held messages, reported messages (open and resolved), closed thread, read-only thread; close, reopen, resolve, download dialogs with validation and success toasts ("Chat closed. Both sides are told.", "Chat reopened.", "Report marked as looked at.", "Chat downloaded."); access log empty ("Nobody has opened a chat yet."); no permission; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Buttons the person may not use are shown disabled with the `reasons` text of the server ("Only the Principal can download a chat."), not hidden, except **Access log** and **Download** which are hidden for roles that cannot ever use them.

## Responsive
375: tiles two across, the list as cards, filters in a collapsible group, the drawer full screen. 768: tiles four across, cards two across. 1024 and up: the table, the drawer as a side panel about 480 px wide. 1920: content capped. No horizontal page scroll; the table never scrolls the page.

## Accessibility
One `h1`; tiles are buttons with the count in their name; the table has captions and sortable headers as text; the drawer is a dialog that traps focus and closes with Esc; reported messages carry the word "Reported" as text, not only a colour; errors use `role="alert"`.

## Downstream
Opening, closing, reopening, resolving and downloading write `logEvent` and an access entry and refresh the `Chats` tag (tiles, parent and teacher thread state). A close tells both sides (App). A resolved report clears the "Reported" tile when none is left.

## Role differences
Principal and Vice Principal: whole school; Coordinator and Section Head: scope; Principal only: whole log, download. Others: no access.

## Exact copy
- Chat oversight · Reported messages, closed chats and chats waiting for a reply. Every time a chat is opened it is recorded.
- All chats · Reported · Open · Closed by the school · Read only · Waiting for a reply · Waiting {n} school days
- Why are you opening this chat? · Reason: Reported message · This will be recorded. · Open chat · Who has opened this chat · Showing the latest 300 messages.
- Close chat · Both sides will see that the school closed this chat. They will not see your reason. · Reopen chat · Resolve · Download chat · Access log
- This school lets leaders open a chat only after a message in it is reported. · You are a teacher in this chat, so another leader must review it. · Only the Principal can download a chat.
- No chats have been started yet. · No chat matches these filters. · Nobody has opened a chat yet.

## Built (2026-10-23)
`ChatOversightPage.tsx` with parts `ChatOversightTiles` (five tiles that are also the state filter; choosing the chosen tile shows all chats), `ChatOversightRows` (table from a 960 px wide list container, cards below), `ChatReasonDialog` (one dialog for Open chat, Close chat, Reopen chat, Resolve and Download chat: text checked before sending, the server's sentence kept in the dialog), `ChatReviewDrawer` + `ChatReviewMessages` (messages by day, Reported mark as words and icon, held messages "Held until 07:00", Resolve, who has opened this chat), `ChatAccessLogPanel`; helpers `chatStaffUi.ts`, styles `chatStaff.module.css`.
- **Open chat** sets `?thread=` and asks the reason first; a thread with an unresolved report in the list shows only "Reason: Reported message" and the button. A bookmark of `?thread=` shows the same dialog. The opened messages live in page state; going back or closing the drawer forgets them. After Close, Reopen and Resolve the page patches the opened thread itself (a re-read would write a second access entry); the list and tiles refresh from the `Chats` tag.
- **Access log** (`?log=1`) replaces the list inside the page, with a Back to chats button, a search box, the table or cards, paging and Download CSV. A role that cannot read it gets "Only the Principal can read the access log." and the list.
- **Open chat off with a reason**: `reported_only` and no report on the row (the fixed sentence), or the page's `readOnlyReason`; "You are a teacher in this chat..." is the server's answer to the dialog (`OWN_THREAD`), shown inside it. **Download** is hidden unless the list says `can.exportThread`; inside the drawer it is disabled with `reasons.exportThread`.
- Phone: the filters sit behind a **Filters** button (with the number of active filters); from 640 they are always shown.
- Not browser-checked at 375, 768, 1440, 1920 or in Dark.
