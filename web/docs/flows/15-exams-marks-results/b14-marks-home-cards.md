# B14. Home cards for marks entry

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 5, 11 screen b14, 19 "Part 15b-1 contract", MC20, MC23) | Part: **15b-1** | Surface: responsive web. Written before the cards exist.

| Card | Route it opens | Where |
|---|---|---|
| **Marks to enter** (Teacher) | `/schools/:schoolId/exams/marks/mine` (b3) | Home page |
| **Pending sheets** (Coordinator, Section Head, Vice Principal, Principal) | `/schools/:schoolId/exams/marks?exam=<examId>` (b1) | Home page |
| **Marks changes waiting** (Principal, from 15b-2) | b1 and the Approvals inbox | Home page |

Code: `src/features/exams/marks/parts/MarksHomeCards.tsx` (stub exists, `MarksHomeCardsProps { schoolId }`), mounted in `src/features/home/HomePage.tsx` by the UI agent in the same place as the other flows' cards (Notes, Chat, Lesson plan). Calls: `GET /marks/home` (`MarksHomeDto`; a block is null when the caller gets no such card).

Who sees it: Teacher (own sheets), Coordinator, Section Head, Vice Principal and Principal (progress). **No card** for the Trustee, the Administrative Officer, parents, students or other staff.

## Purpose
Put the next thing to do about marks on the first page: a teacher sees how many sheets wait for them and by when, the exam cell sees how many are still pending.

## Content
- **Teacher, "Marks to enter":** "5 sheets to enter for Half-yearly." (draft and not started counted from `draft` and `notStarted`), "Deadline 8 Dec." (red "Deadline passed on 8 Dec." when `overdue`), button **Enter marks**. When every sheet is submitted the card shows the success line "All your marks for Half-yearly are submitted." with **View sheets**. With more than one exam open the card names the exam whose deadline is nearest.
- **Coordinator, Section Head, Vice Principal, Principal, "Pending sheets":** "12 of 56 sheets are not submitted." with the second line "3 are past the deadline. 2 have no teacher allocated." (each part only when above 0), button **See progress**. All submitted: "All 56 sheets are submitted." The numbers are for the leader's scope (the Principal and Vice Principal: every class).
- **Principal, "Marks changes waiting" (15b-2):** "2 marks changes wait for you." and "6 papers need grace." (parts hidden at 0); the card is hidden while both are 0. In 15b-1 the block exists and is always 0, so the card does not show.

## Rules and validation
- A card shows only while an exam is **open** for marks entry (a block is null otherwise). It never shows a mark or a student name.
- The card reads the same figures as b1 and b3 and refreshes by the `MarksProgress` tag.
- The first read after the reminder time releases the day's reminders (the Home read does it; no timer on the page).

## States to build
Loading (a card-sized skeleton); error "Marks could not be loaded." with **Try again**; nothing open (no card); all submitted (success line); overdue (danger tone with icon and text); several exams; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
None. The cards are links.

## Responsive
The cards follow the Home grid: one column at 375, two at 768, three from 1024; the button stays on the card's bottom row. No horizontal scroll.

## Accessibility
The card is a region named "Marks to enter" or "Pending sheets"; the overdue tone also has the words "past the deadline"; the button has a full name ("Enter marks for Half-yearly").

## Downstream
Opens b3 or b1. 15b-2 fills the Principal block.

## Role differences
As in the "Who sees it" line. A person with two roles (a Coordinator who teaches) gets both cards.

## Exact copy
- Marks to enter · Pending sheets · Marks changes waiting
- {n} sheets to enter for {exam}. · Deadline 8 Dec. · Deadline passed on 8 Dec. · All your marks for {exam} are submitted. · Enter marks · View sheets
- {n} of {m} sheets are not submitted. · {n} are past the deadline. · {n} have no teacher allocated. · All {m} sheets are submitted. · See progress
- Marks could not be loaded. · Try again

## Built (2026-10-23)
`MarksHomeCards` is mounted in `src/features/home/HomePage.tsx` after the lesson plan cards. It calls `GET /marks/home` only for the Teacher, Coordinator, Section Head, Vice Principal and Principal; every other role draws nothing. Cards: **Marks to enter**, **Pending sheets** and **Marks changes waiting** (hidden while both figures are 0). Loading is a card-sized skeleton; an error shows "Marks could not be loaded." with **Try again**; a 403 or 404 draws nothing.
