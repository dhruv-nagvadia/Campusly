# B8. Notes to parents (list)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 NT1, NT4, NT6, PV4, PV7, PV9, 11 screen b8, 20 A9) | Part: **14b-II Notes to parents** | Surface: responsive web, phone first for the teacher.

Role: **Teacher** and **class teacher** (own notes; the class teacher also has the link **My class** to b11). **Principal, Vice Principal, Coordinator, Section Head** may open the same page with scope `school` (notes of their scope, read only). Administrative Officer and Trustees: no page (403 `NOT_ALLOWED`, the server's words). The server sets every flag; the page never works out a role. API: `getNotes` (`NoteListDto`).

Route: `/schools/:schoolId/diary/notes` (`?scope=mine|class|school`, `?tab=sent|waiting|returned|needs_reply`, filters and `page` in the address). Menu: Teacher **Notes to parents** (`/school/notes`).

## Purpose
Let a teacher see every note they wrote, which ones the parents have seen, which wait for a check, which came back, and which have a parent reply waiting; and start a new note.

## Entry and exit
- Comes from: the menu item, the Home card "Notes needing a reply" (b21), the result of b9, a withdraw on b10.
- Goes to: b10 (a row), b9 (**Write a note**), b11 (**My class**, class teacher only).

## Fields and content
- Title **Notes to parents**, subtitle "Private notes to the parents of one child." (scope `school`: "Notes of your classes. You can read them here.").
- **Write a note** (primary, top right; a sticky button on the phone). **Hidden** (not disabled) when `can.write` is false (rule "Class teachers only", not allocated, year closed); the reason (`writeReason`) is printed as a line under the title and again in the empty state.
- **My class** link (secondary) when `hasClassTab`.
- **Tabs** with counts from `tabs`: **Sent** (Sent and Withdrawn notes), **Waiting for check**, **Returned**, **Needs reply**. The tab is in the address; changing it goes back to page 1.
- **Filters** (collapsible "Filters" on the phone): Category, Division (`divisions`), and on the Sent tab **Seen** (All, Seen, Not seen, Informed by phone, Could not deliver). **Clear filters**. Every change goes back to page 1.
- **Rows** (one card per note, the whole card opens b10), newest first:
  - Student name and division ("Aarav Sharma · 5-A"), roll when known.
  - Category tag, the date (sent date, else written date), "Written by Kavita Desai" when it is not mine.
  - First words (`preview`, 120 characters, in its own script); a voice-only note shows "Voice note".
  - Status line (text always): "Waiting for check · REQ-0412", **Returned**, **Withdrawn**, and for a Sent note **Seen by Nirav Sharma, 14 Oct**, **Not seen** (with "{n} school days" when `daysSinceSent`), **Informed by phone**, **Could not deliver**.
  - Chips **Needs reply** and the reply count ("2 replies").
- **Paging**: `pageSize` a page, **Newer** and **Older**, "Page 1 of 3".

## Rules and validation
- Read only; only filters are typed.
- A teacher sees only own notes (scope `mine`); the class teacher's view of other teachers' notes is b11. A scope the caller may not use answers `NOT_ALLOWED`: the page shows the denied state.
- A note withdrawn by its writer before a decision, and a Sent note later withdrawn, both appear in **Sent** with the status Withdrawn (A9).
- Awaiting and Returned notes never reach a parent; they are shown here to the writer only.
- `readOnlyReason` ("This year is closed.") shows as a notice at the top.

## States to build
Loading (skeleton); error with **Try again** (a refresh error with data keeps the list and shows an alert); empty Sent (**You have not written any notes yet.** with **Write a note** when allowed, else `writeReason`); empty Waiting (**Nothing is waiting for a check.**); empty Returned (**No note has been returned.**); empty Needs reply (**No parent is waiting for your reply.**); empty for the filters (**No notes match these filters.** with **Clear filters**); refreshing (list dims, `aria-busy`); denied (**You cannot open this page.** and the server words); closed year notice; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Write a note** is hidden when the rule forbids it, with the reason as a line (never a tooltip only). Nothing else is locked.

## Responsive
375: tabs scroll inside their strip, filters in a collapsible panel, cards full width, the Write button is a sticky bottom bar of at least 44 px. 768: filters in two columns. 1440 and 1920: content capped at the content maximum, cards in one readable column with the status on the right. No horizontal page scroll; long names and Gujarati text wrap.

## Accessibility
One `h1`; the tabs are a labelled tab strip; the list is a `ul` named "Notes"; each card is one link whose name starts with the student, then the category and status; statuses are text, never colour alone; errors use `role="alert"`; visible focus ring.

## Downstream
Nothing is written. Writing, sending, editing and withdrawing a note refresh this list (tag `Notes`).

## Role differences
- Teacher: **Mine**; class teacher: **Mine** and the link to b11; both with **Write a note** when the rule allows.
- Principal, Vice Principal, Coordinator, Section Head: scope `school`, read only, no **Write a note**.
- Administrative Officer, Trustee and every other role: no page.

## Exact copy
- Notes to parents · Private notes to the parents of one child. · Write a note · My class
- Sent · Waiting for check · Returned · Needs reply · Withdrawn
- Seen by {name}, {date} · Not seen · Informed by phone · Could not deliver · Voice note · {n} school days
- You have not written any notes yet. · Nothing is waiting for a check. · No note has been returned. · No parent is waiting for your reply. · No notes match these filters.
- Newer · Older · Clear filters · This year is closed. · You cannot open this page.

## Built (2026-10-20)
Built by the 14b-II UI session. Page `src/features/diary/pages/NotesListPage.tsx` (`NotesListPage`), cards `parts/NoteCards.tsx`, helpers `parts/noteHelpers.ts`, styles `parts/note.module.css`; route `/schools/:schoolId/diary/notes` as written above. Shows what the screen text above says: tabs with counts, collapsible filters on a phone, one card per note with the status as text, paging Newer and Older, every empty, error, denied and closed-year state. **Write a note** is hidden (not disabled) when `can.write` is false, with `writeReason` printed as a line.
