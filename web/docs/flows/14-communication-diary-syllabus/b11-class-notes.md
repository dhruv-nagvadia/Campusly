# B11 and B12. Notes for my class, "Informed by phone"

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 4 PV7, PV9, 11 screens b11 and b12, 20 A4, A11, Q12, Q13) | Part: **14b-II Notes to parents** | Surface: responsive web.

Role: **Class teacher** and **co-class teacher** of a division (a Coordinator, Section Head, Vice Principal or Principal in scope when the division has no class teacher, as the server decides). The server sets `can.phone` and answers `NOT_ALLOWED` for anyone else; the page shows the denied state. API: `getNotes` (`scope=class`), `getNotSeenNotes`, `getFamiliesNotOpened`, `informByPhone`.

Route: `/schools/:schoolId/diary/notes/class` (`?divisionId=`, `?view=notes|not_seen|families`, `page`). b12 is a drawer on it.

## Purpose
Let the class teacher see every note written about the children of the division by any teacher, call the families that have not seen a note and record that, and find the families that never open the Diary.

## Entry and exit
- Comes from: b8 **My class**, the Home card "Notes not seen in 2 days" (b21).
- Goes to: b10 (a note), b8 (breadcrumb).

## Fields and content
- Title **Notes for my class**, subtitle "Notes about the children of {division}, by any teacher." **Division** select when the person may pick more than one (`divisions`), else the division is a plain line.
- **Tabs with counts**: **All notes** (`total` of the class list), **Not seen in {n} days** (`total` of `getNotSeenNotes`, the rule's days), **Families not opened** (`total` of `getFamiliesNotOpened`). The tab is `view` in the address, default All notes.
- **All notes**: filters Category and Seen; cards as on b8 with the teacher's name always shown ("Written by Kavita Desai") and the last reply line; paging; each card opens b10.
- **Not seen** (cards): student ("Aarav Sharma · Roll 12"), category, "Written by {teacher}", "Sent 14 Oct · {n} school days", chip **Reminder sent** when `reminderSent`; the guardians: name, relation and the **masked mobile** ("98250 XXXXX", never the full number); **Informed by phone** button (`can.phone`, opens b12); **View note** link. The note text is not shown here.
- **Families not opened** (cards): student and roll, "Last opened 14 Oct · 4 school days ago" or **Never opened**, the guardians with masked mobiles. No action; the line "Call from the school phone. Numbers are hidden here." (Q12).
- A line above the lists: "Mobile numbers are hidden. Ask the office, or call from the school phone."

## B12. Informed by phone (drawer on the Not seen list)
Title "Informed by phone", subtitle "{student} · {category} note". Fields: **Guardian told** (optional select of the row's guardians, "Not named"), **Date of the call** (date, default today, not in the future, not before the note was sent), **Remark** (5 to 300 characters, counter, required). Buttons **Record** and **Cancel**. Result toast "Recorded: informed by phone." and the note leaves the list (it shows "Informed by phone" on b8 and b10). Remark empty: "Write a remark."; under 5: "Write at least 5 characters."; over 300: "Use at most 300 characters."; server `ALREADY_INFORMED` "This note already has a phone record.", `ALREADY_ACKNOWLEDGED` "A parent has already seen this note." (the list refreshes), `NOTE_NOT_SENT`, `NOT_ALLOWED`; field errors `remark`, `onDate`. One record per note (A11). Whether it counts as Seen: it removes the note from the list but is not an acknowledgement (Q13).

## Rules and validation
- Read only except b12. Counts come from the server; nothing is worked out on the device except the date range of the drawer.
- Not seen means a Sent note with no acknowledgement after the rule's school days and no phone record. Phone records and acknowledgements take a note off the list at once (tag `Notes`).
- Families not opened: no Diary visit for the rule's school days (`lastOpenedAt` null means never).
- A division the person may not read answers 404: "This class was not found."

## States to build
Loading; error with **Try again** per list (one failing list does not blank the others; the tab count shows a dash); empty All notes (**No notes have been written about this class yet.**); empty Not seen (**Every note has been seen.**); empty families (**Every family has opened the Diary.**); empty for filters; refreshing; denied (**You cannot open this page.** with the server words); not found; drawer states (submitting, field errors, server error); read-only reason line when given; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Informed by phone** is hidden when `can.phone` is false and the reason (`readOnlyReason`) is printed above the list. In the drawer the date has the limits above.

## Responsive
375: tabs scroll in their strip, cards full width, the guardians stacked, the drawer fills the width, buttons at least 44 px. 768: filters in two columns. 1440 and 1920: cards in one readable column capped at the content maximum, the guardians in a row. No horizontal page scroll.

## Accessibility
One `h1`; labelled tab strip; each list is a `ul`; the masked number is text with the guardian's name; the drawer traps focus and closes on Esc; errors use `role="alert"`.

## Downstream
**Record** writes the phone record on the note and refreshes `Notes` and `Diary` (Home card, overview "not seen" figure). Nothing else is written.

## Role differences
Class teacher and co-class teacher: all three tabs and the phone record. A leader in scope for a division with no class teacher: the same. Subject teachers, Administrative Officer, Trustee: denied.

## Exact copy
- Notes for my class · All notes · Not seen in {n} days · Families not opened · Reminder sent · Never opened
- Informed by phone · Guardian told · Date of the call · Remark · Record · Cancel · Recorded: informed by phone.
- Mobile numbers are hidden. Ask the office, or call from the school phone.
- Every note has been seen. · Every family has opened the Diary. · No notes have been written about this class yet.

## Built (2026-10-20)
Built by the 14b-II UI session. Page `src/features/diary/pages/ClassNotesPage.tsx` (`ClassNotesPage`), drawer `parts/InformByPhoneDrawer.tsx` (b12, see [b12-informed-by-phone.md](b12-informed-by-phone.md)), cards `NoteCards.tsx` (with the writer always named); route `/schools/:schoolId/diary/notes/class` with `?view=not_seen|families`, `?divisionId=`, `category`, `seen`, `page`. The three lists load separately, so one failing list shows its own **Try again** and the others keep working; a tab count is left out until its list has loaded. Denied or not found is shown only when no list answered.
