# B12. Informed by phone (drawer on the Not seen list)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 PV7, 11 screen b12, 13 Q12 and Q13, 20 A4 and A11) | Part: **14b-II Notes to parents** | Surface: responsive web, a right-side drawer (a full-width sheet on a phone). The page it opens on is b11 ([b11-class-notes.md](b11-class-notes.md)); the same drawer is also opened from the note page b10 (button **Informed by phone**).

Role: **Class teacher** and **co-class teacher** of the division; a Coordinator, Section Head, Vice Principal or Principal in scope when the division has no class teacher. The server sets `can.phone` (on the Not seen list and on the note) and answers `NOT_ALLOWED` for anyone else; the button is not drawn without it. API: `informByPhone` (`NotePhoneInputDto` → `NotePhoneResultDto`).

Route: none of its own. A drawer on `/schools/:schoolId/diary/notes/class?view=not_seen` and on `/schools/:schoolId/diary/notes/:noteId`. Component: `src/features/diary/parts/InformByPhoneDrawer.tsx` (`InformByPhoneDrawer`, props `{ schoolId, noteId, studentName, categoryLabel, sentOn, guardians, onClose }`).

## Purpose
Let the class teacher write down that a family was told about a note by phone (the family did not open the app), so the note leaves the "Not seen" list and the school can see who was told, when and what was said.

## Entry and exit
- Comes from: **Informed by phone** on a Not seen card (b11) or on the note page (b10).
- Goes to: closes back to the page it opened on. The note then shows **Informed by phone** on b8, b10, b11 and the student Notes tab.

## Fields and content
- Title **Informed by phone**; subtitle "{student} · {category} note".
- A plain line: "Call from the school phone. Mobile numbers are hidden here." (Q12). No number is ever typed or shown in full.
- **Guardian told** (select, optional): "Not named" then each guardian of the row as "Nirav Sharma (Father)". On b10 the guardians come from the note's recipients; with none the select is not drawn.
- **Date of the call** (date, required): default today, **not in the future** and **not before the day the note was sent** (`min` and `max` set on the control).
- **Remark** (text area, required): what was said, 5 to 300 characters, live counter "0 of 300".
- Buttons: **Record** (primary, loading while saving), **Cancel**.
- Result: toast "Recorded: informed by phone." (the server `message`) and the drawer closes.

## Rules and validation
Each rule is checked on the device and the server's answer wins. Messages are exact.
- Remark empty or only spaces: "Write a remark." Under 5 characters: "Write at least 5 characters." Over 300: "Use at most 300 characters." (field `remark`).
- Date after today: "The date cannot be in the future." Date before the note was sent: "The note was sent on {date}. Choose that day or later." (field `onDate`).
- Server refusals in words, shown as an alert at the top of the drawer, the form kept: `ALREADY_INFORMED` "This note already has a phone record.", `ALREADY_ACKNOWLEDGED` "A parent has already seen this note.", `NOTE_NOT_SENT`, `NOT_ALLOWED`, `YEAR_CLOSED` "This year is closed." After `ALREADY_INFORMED` and `ALREADY_ACKNOWLEDGED` the lists refresh by themselves (tag `Notes`) and the drawer offers only **Close**.
- One record per note (A11). A phone record takes the note off the Not seen list but is **not** an acknowledgement; the "Acknowledged" figure of the overview counts the parent's own button or reply only (Q13).
- A new `clientRequestId` is made when the drawer opens, and again only after the server refused, so a double tap records once.

## States to build
Form (empty); validation errors on the fields with focus on the first; submitting (fields and buttons locked, **Record** busy); server refusal (alert, form kept); already recorded (alert, only **Close**); success (toast, closed); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
The date has its limits printed under the control ("Today or an earlier day, from {sent date}."). While saving every field is locked. Nothing else is locked.

## Responsive
375: the drawer fills the width, fields stacked, buttons at least 44 px and stacked full width. 768 and up: a 480 px drawer from the right. No horizontal scroll.

## Accessibility
Opens as a dialog with a focus trap, closes on Esc and on **Close**; focus returns to the button that opened it; the title is the dialog name; each field has a visible label and a linked error; errors use `role="alert"`.

## Downstream
Writes the phone record on the note (who, when, remark, optional guardian) and a history line; refreshes `Notes` and `Diary` (Home card, overview "Not seen" tile). Nothing is sent to the family.

## Role differences
Class teacher and co-class teacher: the drawer. A leader in scope for a division with no class teacher: the same. Writer who is not the class teacher, subject teachers, Administrative Officer, Trustee: the button is not drawn.

## Exact copy
- Informed by phone · {student} · {category} note · Guardian told · Not named · Date of the call · Remark
- Call from the school phone. Mobile numbers are hidden here.
- Record · Cancel · Close · Recorded: informed by phone.
- Write a remark. · Write at least 5 characters. · Use at most 300 characters. · The date cannot be in the future.
- This note already has a phone record. · A parent has already seen this note.

## Built (2026-10-20)
Built by the 14b-II UI session: `src/features/diary/parts/InformByPhoneDrawer.tsx`, opened from `ClassNotesPage.tsx` (Not seen cards) and `NoteDetailPage.tsx`. The note page passes the guardians from the note's recipients.
