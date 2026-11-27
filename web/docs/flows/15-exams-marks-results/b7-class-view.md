# B7. Class view (sheets of a division and the student-wise grid)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.2, 4 M9, M12, M37, 6, 11 screen b7, 19 "Part 15b-1 contract", MC25, MD11) | Part: **15b-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **B7 Class view** | `/schools/:schoolId/exams/marks/class/:divisionId?exam=<examId>` | Tab **My division** on b3 (class teacher), a division name on b1 (exam cell, Principal) |

Code: `src/features/exams/marks/pages/MarksClassViewPage.tsx` (stub exists). Calls: `GET /marks/divisions/:did/class-view?examId=`, `POST /marks/export` (`kind: student_wise`, `format: print`).

Who sees it: the **class teacher and co-class teacher of that division**, the **exam cell in scope** and the **Principal**. Read only for all. A class teacher of another division, the Trustee, the Administrative Officer, parents and students get "We could not find that." (the same words as for a division that does not exist).

## Purpose
Let the class teacher see how every subject of their division stands and check each student across subjects before a parent meeting, without being able to change anything.

## Content, top to bottom
1. **Header** "5-A marks", subtitle "Class teacher: Isha Menon." Button **Print** (A4 student-wise page, writes an audit event). Exam picker (`exams` of the class in marks entry; `?exam=`).
2. **Tiles**: Sheets submitted "5 of 7", In draft, Not started.
3. **Sheets of 5-A** (`sheets`, pending first): one row per sheet: "Mathematics" and the part tag, teacher (or **No teacher allocated**, **On leave**), "Entered 38/40", the status chip and the Check chip. The row opens b4 (**Open**; read only unless it is the caller's own sheet, in which case it says **Enter marks**). A class teacher sees the Check chip for their division.
4. **Student-wise grid** (`students` by `subjects`): sticky columns Roll and Student; one column per subject with the paper maximum under the name and, when the paper is not fully submitted, the line "1 of 2 submitted"; each cell shows the paper total "63 / 80" with the percent small, the code **AB** as a chip ("Absent"), **Left out** for ML or EX throughout, and "Not submitted" in a muted tone while any sheet of that paper is not Submitted (the marks of an unsubmitted sheet are never shown, MD11). A last column holds the chip **AB in 2 papers** (hidden at 0). A student who left is greyed with "Left on 12 Nov".

## Rules and validation
- Values are shown only for papers whose every sheet is Submitted (or Locked); drafts of other teachers stay private (MD11). Status and counts are always visible.
- ML and EX are left out of a paper's maximum, so the maximum shown is the one that remains (a student with ML in a 20-mark component shows "36 / 60" in an 80-mark paper); the percent is of that maximum. AB counts zero.
- The page has no edit control. Print writes `logEvent` and opens the print view.
- A division with no student shows "No students in this division yet."

## States to build
Loading; error with **Try again**; no exam open ("No marks entry is open for this class right now."); sheets but none submitted yet; division with no students; a paper with two sheets where one is pending; a student with AB; a student left out in a paper; denied ("We could not find that."); closed year (read only, same view); refreshing; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Everything is display only. Row buttons that open b4 say **Open** and the grid there is read only for a non-owner.

## Responsive
375: the sheets list as cards; the student-wise grid as a table that scrolls **inside its own container** with the Roll and Student columns sticky (or, below 480, one card per student with a chip per subject: "Maths 63/80", "Science AB"); 768: the table with a narrow subject column; 1024 and up: the full table; 1920: capped width. Print: A4 landscape. No horizontal page scroll.

## Accessibility
The grid is a table with row and column headers; AB and Left out have text, not only colour; the status and flag chips have text and icons; the exam picker is a labelled select.

## Downstream
Opens b4 for each sheet. Nothing is written except the audit event of a print.

## Role differences
Class teacher and co-class teacher: own division. Exam cell: every division in scope. Principal: every division. Everyone else: no access.

## Exact copy
- {division} marks · Class teacher: {name}. · Sheets of {division} · Open · Enter marks · Print
- 5 of 7 sheets submitted · 1 of 2 submitted · Not submitted · Left out · AB in 2 papers · Left on 12 Nov
- No marks entry is open for this class right now. · No students in this division yet. · We could not find that.

## Built (2026-10-23)
`MarksClassViewPage`: tiles, the sheets of the division as cards (button **Open** or, for the person's own sheet, **Enter marks**), the student-wise table with sticky Roll and Student columns inside its own scroll box, a Print button (audit event, then the A4 landscape print), and the exam picker. The phone card per student appears **below 640** (the project allows only the breakpoints 640, 1024 and 1536). A paper's cell says "Not submitted" until every sheet of the paper is submitted (the server sends no marks before that).
