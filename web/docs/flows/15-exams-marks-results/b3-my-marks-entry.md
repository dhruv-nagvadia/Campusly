# B3. My marks entry (teacher)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.2, 4 M2, M5, M7, M12, M31, 11 screen b3, 19 "Part 15b-1 contract", MC2, MC5, MC14) | Part: **15b-1** | Surface: responsive web, phone first (tap targets 44 px). Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **B3 My marks entry** | `/schools/:schoolId/exams/marks/mine?exam=<examId>&tab=division` | Menu **Marks entry** of the Teacher (`/school/marks`), the Home card "Marks to enter", the link **My sheets** on b1, the message "Marks entry for Half-yearly is open" |

Code: `src/features/exams/marks/pages/MyMarksPage.tsx` (stub exists). Calls: `GET /marks/mine?examId=`. Rows open b4; the tab **My division** opens b7.

Who sees it: any staff member who owns a sheet (a **Teacher**, and a Coordinator or Section Head who also teaches) and any class teacher or co-class teacher of a division. A staff member with neither sees the empty state. Parents, students, the Trustee and the Administrative Officer: "You cannot see this page."

## Purpose
Show a teacher exactly which mark sheets are theirs, what is left to enter, and by when, with one tap into the grid.

## Content, top to bottom
1. **Header** "Marks entry", subtitle "Your mark sheets for the exams that are open." Tabs **My sheets** and **My division** (the second only for a class teacher or co-class teacher, with a count of pending sheets).
2. **My sheets**: one **section per exam** (the exam in marks entry first; a picker `?exam=` narrows to one). Section header: exam name and term, the deadline chip ("Deadline 8 Dec", red "Deadline passed" while a sheet is pending), the summary "3 of 7 submitted", and the state when locked. Under it, one **row (a card on a phone) per sheet**: "7-B Mathematics" (the part tag Theory or Practical when the paper has two sheets), "Entered 38/40" with a thin bar, the status chip (Not started, Draft, Submitted, Locked), the Check chip when the server flagged the sheet, the line `onBehalfLine` ("Anjali Mehta entered these marks for you.") and a button: **Enter marks** (Not started), **Continue** (Draft), **Review** (Submitted, still editable until the lock), **View** (Locked or read only; the reason under the button).
3. **My division**: one card per division I am class teacher of ("5-A, class teacher", "5-B, co-class teacher") with "2 sheets are not submitted" and the button **Open class view** (b7, the first exam in marks entry).

## Rules and validation
- The list is the server's: only sheets whose owner (the allocation row valid today, MC2) is the caller. A sheet moves to the new teacher with all its draft marks when the allocation changes (M31); the old teacher no longer sees it.
- A sheet of an exam whose class is not open is not listed. A division with no student shows "No students in this division yet." on its row and no Enter button.
- The first read after the reminder time of the day releases the reminders (the page needs no timer).
- Deadline passed does not block entry; the chip is a reminder (M3).

## States to build
Loading; error with **Try again**; no allocation ("You do not teach a subject in any division yet."); nothing open ("No marks entry is open right now. You will get a message when it opens."); an exam with every sheet submitted ("All your sheets are submitted." with the submitted time); a Locked exam (read only rows); closed year (read only, "This school year is closed. Marks are read-only."); a sheet with a Check chip; a sheet entered by the exam cell; refreshing; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Buttons that cannot be used are replaced by the word **View** with the reason under them (locked, closed year). Nothing on the page is editable.

## Responsive
375: a single column of cards, the button full width; the exam section header stacks (name, then deadline chip, then summary). 768: two columns. 1024 and up: a table-like list with the columns sheet, entered, status, button; section headers stay above their rows. No horizontal scroll.

## Accessibility
Each row is named "7-B Mathematics, 38 of 40 entered, Draft, deadline 8 Dec"; the status chip has text and an icon; the tabs follow the shared Tabs component with arrow-key movement.

## Downstream
Opens b4 (the grid) and b7 (class view). The Home card "Marks to enter" (b14) shows the same figures.

## Role differences
Teacher and any staff owner: own sheets. Class teacher: the second tab. A leader who does not teach sees the empty state and is pointed to b1 ("Open Marks entry progress" link when the caller may see b1).

## Exact copy
- Marks entry · Your mark sheets for the exams that are open. · My sheets · My division
- Enter marks · Continue · Review · View · Open class view
- {n} of {m} submitted · Entered 38/40 · Deadline 8 Dec · Deadline passed
- Anjali Mehta entered these marks for you.
- You do not teach a subject in any division yet. · No marks entry is open right now. You will get a message when it opens. · All your sheets are submitted. · No students in this division yet.

## Built (2026-10-23)
`MyMarksPage`: tabs **My sheets** and **My division** (the second only when the server lists divisions, with the pending count), one section per exam with the deadline chip, the summary and the entry state, one row (card on a phone, table-like row from 1024) per sheet with the button **Enter marks**, **Continue**, **Review** or **View** (with the reason under it). A leader who does not teach gets a link to Marks entry progress. The exam picker shows when more than one exam is open.
