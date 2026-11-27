# B21. Home cards for homework and notes

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (section 11, screen b21 Home cards; 4 HW13, HW15) | Parts: **14b-I** (Homework half) and **14b-III** (Notes half, below) | Surface: responsive web (cards on Home, under the Circulars cards of 14a). Same pattern as `a-home-cards.md`. The Parent card **Homework due** belongs to the parent page and is written in `b6-parent-diary-homework.md`. The Parent card for new notes is described in the Notes half below.

Both cards read one call, `getDiaryHome` (`DiaryHomeDto`: `homeworkToReview`, `divisionsWithNoHomework`). It refreshes after a post, a review, a withdraw and a submission, because those calls invalidate the same tags (`Homework`, `Diary`). A field that is `null` means the role has no such card.

## Cards by role
| Role | Card | Content | Link |
|---|---|---|---|
| Teacher (also a class teacher) | **Homework to review** | The number of online submissions waiting for the person (`homeworkToReview`): "{n} submissions waiting for your review." ("Nothing to review." at 0; the card is shown with the 0 so a teacher always has the Homework entry on Home) | Opens b1, tab Mine |
| Coordinator, Section Head | **Divisions with no homework** | The number of divisions in scope that expected homework and have none posted in the last `noHomeworkDays` working days (`divisionsWithNoHomework`): "{n} divisions have posted no homework in 3 days." ("Every division has posted homework." at 0) | Opens b5 (the names are in its tile) |
| Principal, Vice Principal, Administrative Officer, Trustee, other roles | none | The server sends both fields as `null`; nothing is drawn. Their picture is b5 | |

A card shows a skeleton while loading and one small line "Homework could not be loaded." with **Try again** on an error. A role that has no card draws nothing. A card never blocks the rest of Home.

## Rules
- The number for a teacher counts submissions with the state **Submitted** only (not Redo asked, not Reviewed) on homework that is Posted, online, in the current year, where the person may review: they posted it, hold the same division and subject, or cover it that day. A withdrawn homework and a closed year count nothing.
- The number for a leader follows their scope and the rule `noHomeworkDays` (default 3) and the rule `homeworkFromClass` (Class 1): Nursery, Jr KG and Sr KG are never counted.
- No card is added to the Setup checklist. The Principal's and Vice Principal's overview stays b5.

## States to build
Loading, error with Try again, number above 0, number at 0, role without a card (nothing), Light and Dark, 375 / 768 / 1440 / 1920.

## Responsive
The card is one column on a phone and sits in the Home grid from 640. The whole card is one link, at least 44 px high.

## Accessibility
The card is one link whose name states the number and where it goes ("12 submissions waiting for your review. Open homework"); the number is text; errors use `role="alert"`.

## Exact copy
- Homework to review · {n} submissions waiting for your review. · Nothing to review.
- Divisions with no homework · {n} divisions have posted no homework in 3 days. · Every division has posted homework.
- Homework could not be loaded. · Try again

## Notes half (14b-III)

The staff cards read one call, `getNotesHome` (`GET /diary/home/notes`, `NotesHomeDto`: `needsReply`, `returned`, `notSeenInClass`, `toCheck`, `waitingForApproval`, `notSeenInSchool`, `month`, `notSeenDays`). A field that is `null` means the role has no such card; a role without a notes page (a Trustee, the Receptionist, the Accountant) and the Administrative Officer get every field `null` and nothing is drawn. It refreshes after a note is written, sent, decided, withdrawn, replied to, acknowledged or phoned about, because those calls invalidate the tags `Notes` and `Diary`. Reading it never writes anything (the one reminder of a note not seen is released only when the class teacher opens the Not seen list). The Parent card reads `newNotes` of the Diary child chips (`getParentDiary`), which already follows the parent's acknowledgements.

### Cards by role
| Role | Card | Content | Link |
|---|---|---|---|
| Teacher | **Notes needing a reply** | "{n} notes are waiting for your reply." ("No note needs a reply." at 0): your own Sent notes whose last reply is the parent's. When `returned` is above 0 a second line "{n} notes were returned to you." follows | Notes to parents, tab Needs reply; the second line opens tab Returned |
| Class teacher, co-class teacher (also a Teacher) | **Notes not seen in {d} days** | "{n} notes about children of your division have not been seen." ("Every note has been seen." at 0): Sent notes of the own division with no tap, no reply and no phone record after the rule's school days | Notes for my class (b11) |
| Coordinator, Section Head, Vice Principal | **Notes to check** | "{n} notes are waiting for your check." ("Nothing to check." at 0): the notes the person can decide now | Check before sending (`/diary?tab=check`) |
| Principal | **Notes waiting for approval** | "{n} notes are waiting for a check." ("No note is waiting for a check." at 0): every waiting note of the school, whoever checks it | Check before sending |
| Principal | **Notes not seen in {d} days** | "{n} notes have not been seen." ("Every note has been seen." at 0), whole school | Notes overview (`/diary?tab=notes`) |
| Principal | **Notes this month** | "{n} notes in {month}: {a} appreciation, {b} behaviour." with "{p}% acknowledged." (a dash and "Nothing to measure yet" when the server sends no percent) | Notes overview |
| Parent | **Notes from school** | One row per child with a new note: the child's name (a link to `/parent/diary/notes?studentId=`) and a danger badge "1 new note" or "2 new notes" | Notes of that child (b16) |
| Administrative Officer, Trustee, every other role | none | | |

The Parent card is **hidden** when no child has a new note ("new" = no guardian of the family has acknowledged it, 14b-II A5). It never shows the text, the category or the teacher of a note, and it never shows points: nothing about behaviour reaches a parent. The Vice Principal gets only "Notes to check", the Principal only the three Principal cards (the Principal's own checking, when a Trustee wrote the note, is in Approvals).

A staff card shows a skeleton while loading and one small line "Notes could not be loaded." with **Try again** on an error. A card never blocks the rest of Home.

### Rules
- The Behaviour log does not have a card (points are for staff only and sit behind the Principal's switch, b20).
- No card is added to the Setup checklist.
- Each card is one link at least 44 px high; the staff figures use the server's numbers without any role guess in the page.

### States to build
Loading, error with Try again, number above 0, number at 0, role without a card (nothing), the Parent card hidden at 0, Light and Dark, 375 / 768 / 1440 / 1920.

### Accessibility
The card is one link whose name states the number and where it goes ("3 notes are waiting for your reply. Open notes needing a reply"); the number is text; the badge is text; errors use `role="alert"`.

### Exact copy
- Notes needing a reply · {n} notes are waiting for your reply. · No note needs a reply. · {n} notes were returned to you.
- Notes not seen in {d} days · {n} notes about children of your division have not been seen. · {n} notes have not been seen. · Every note has been seen.
- Notes to check · {n} notes are waiting for your check. · Nothing to check.
- Notes waiting for approval · {n} notes are waiting for a check. · No note is waiting for a check.
- Notes this month · {n} notes in {month}: {a} appreciation, {b} behaviour. · {p}% acknowledged. · Nothing to measure yet
- Notes from school · 1 new note · {n} new notes
- Notes could not be loaded. · Try again

### Built notes (14b-III, 2026-10-20)
- Files: `src/features/diary/parts/NotesHomeCards.tsx` (staff, one call `getNotesHome`, mounted in `HomePage` after `DiaryHomeCards`) and `src/features/parentDiary/parts/NewNotesHomeCard.tsx` (parent, reads the Diary child chips `newNotes`, so there is no new parent call). Only the roles Teacher, Coordinator, Section Head, Vice Principal and Principal ask the server; every other role asks nothing and draws nothing.
- To keep Home short the figures are grouped per role instead of one card each: **Teacher** one card **Notes to parents** with up to three links (waiting for your reply, returned for changes, in your class not seen in {d} school days; "No notes need you right now." when all are 0); **Coordinator, Section Head, Vice Principal** one card **Notes to check** ("{n} notes waiting for your check." or "No notes are waiting for your check."); **Principal** one card **Notes to parents, {month}** with the month line, "{p}% acknowledged by parents." (or "Nothing to measure yet."), the notes waiting for approval and the notes not seen in {d} school days. The sentences differ a little from the table above (the table is the first plan); the links are the same.
- **Parent**: card **New notes**, one line per child with a new note (the name links to that child's notes, an accent badge "1 new note" or "2 new notes") and an **Open notes** button to `/parent/diary/notes`; hidden when no child has a new note and while loading or on an error (the Diary itself explains problems). No text, category, teacher or point is ever shown.
- Tests: `src/features/diary/behaviour.ui.test.tsx` (Principal, Coordinator, class teacher and parent cards) and `src/mock/diaryBehaviour.test.ts` (the figures and that Home never writes).
