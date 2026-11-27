# B16. Parent: Diary, Notes

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 1, 4 PV1, PV2, PV5, PV8, 11 screen b16, 20 A5 and A14) | Part: **14b-II Notes to parents** | Surface: responsive web, phone first.

Role: **Parent** (the Parent workspace; guardian found by mobile number). Route: `/parent/diary/notes` (`?studentId=` picks the child). The Notes tab of the same Diary strip as b6. API: `getParentDiary` (child chips), `getParentNotes` (`ParentNotesListDto`), `acknowledgeNote`. The note itself is screen b17.

## Purpose
Show a parent the private notes teachers wrote about one child, newest first, make the ones nobody has read stand out, and let the parent tell the school "I have read it" in one tap.

## Entry and exit
- Comes from: the tab **Notes** on the Diary page, the Home card (the count "1 new note" arrives with b21), a link in a message.
- Goes to: b17 (**Open note**), back to b6 (tab **Homework**).

## Fields and content
- Title **Diary**, subtitle "Notes from the school about your child."
- **Strip of tabs**: **Homework** (a link to `/parent/diary?studentId=`) and **Notes** (current). The label shows the count of new notes of the chosen child: **Notes (1)**; no number at 0. Same strip as b6.
- **Child chips** (only with 2 or more children) and the line that names the child, the same part as b6. The chosen child is in the address.
- A **notice** when the server sends `readOnlyReason` ("This year is closed.").
- **Cards**, newest first (`sentAt`), one per note. A card is an `article`, never one big link:
  - Tags: the category (Appreciation, Academic, Behaviour, Health, General); **New** when nobody in the family has acknowledged it; **Withdrawn** for a withdrawn note.
  - Heading "Appreciation note · 14 Oct 2026, 3:10 pm" and the line "From Kavita Desai".
  - The text in its own script (`lang` set), line breaks kept, plain text only. A long note is cut at 300 characters with "…" and the card says "Open the note to read all of it." A voice note shows a placeholder line "Voice note · name · 0:45" and "Voice notes play in the real app."
  - A **withdrawn** note shows only "This note was withdrawn by the school" (the server's `withdrawnText`) and the meta line; no text, no buttons except **Open note**.
  - Status line: "Seen by Nirav Sharma, 14 Oct 2026" when a guardian acknowledged (the first one), "You acknowledged this note." when it was this guardian; "2 replies" when there is a thread.
  - **New** notes have a highlighted (accent) border and the button **Acknowledge** (primary). **Open note** (secondary) is on every card.
- **Pager** (**Newer**, **Older**, "Page 1 of 2") when there is more than one page.

## Rules and validation
- Only Sent and Withdrawn notes of the guardians that are recipients are listed; a note awaiting a check, returned, or about a guardian with "Do not send notes" does not exist for the parent (PV2). A child of another family, or a wrong `studentId`, gives the not-found state.
- **Acknowledge** is one tap and cannot be undone: the button says so in its line "Tell the teacher you have read it. This cannot be undone." While sending the button shows loading. On success a toast with the server's message ("Thank you. The teacher can see that you have read it.") and the card changes (New and the button go). `ALREADY_ACKNOWLEDGED` is treated as done and the list reloads. Any other refusal (`YEAR_CLOSED`, `NOTE_NOT_REPLYABLE`) shows its message above the list.
- Opening this list never marks a note read; only b17 does (D3).
- Notes never show points, rankings or another child (PV8, BL2).

## States to build
Loading (skeleton for chips, then list); error with **Try again**; **no linked child**; **child not found**; empty (**No notes yet.**, "When a teacher writes a note about {child}, it shows here."); list; refreshing (list dims, `aria-busy`); Closed year notice; New card; read card; Withdrawn card; acknowledging; acknowledge refused; pager; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Acknowledge** is not drawn on a note the family already acknowledged or that is withdrawn (nothing to do); the reason is in the status line.

## Responsive
375: one column, chips and tabs scroll inside their own strip, buttons full width, at least 44 px high. 768: same, wider cards, buttons side by side. 1440 and 1920: one readable column capped at the content width. No horizontal page scroll; long words wrap.

## Accessibility
One `h1`; each card has an `h3` of its category and date; the list is a `ul` named "Notes"; the tab strip is a labelled list with `aria-current="page"`; **New** and **Withdrawn** are text, not colour only; the acknowledge toast is a status message; the focus ring is always visible.

## Downstream
**Acknowledge** writes the acknowledgement (source button) that makes the note "Seen" for the teacher, the class teacher list and the Coordinator overview, and lowers `newNotes` on the chips (the Diary tag is refreshed).

## Role differences
Parent only; anyone else who types the address sees "Page not found". The Student workspace never shows notes (BR-30-01).

## Exact copy
- Diary · Notes from the school about your child. · Homework · Notes · Notes (1)
- New · Withdrawn · Acknowledge · Open note · Newer · Older · Page 1 of 2
- This note was withdrawn by the school · Seen by {name}, {date} · You acknowledged this note. · {n} replies
- Tell the teacher you have read it. This cannot be undone. · Open the note to read all of it. · Voice notes play in the real app.
- No notes yet. · When a teacher writes a note about {child}, it shows here.
- No child is linked to this mobile number. Ask the school office. · This child was not found. · Open Diary
