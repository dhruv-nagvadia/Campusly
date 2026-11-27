# B12. Marks register

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 4 M32, 21 "15b-2 contract", MR1, MK8) | Part: **15b-2** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **B12 Marks register** | `/schools/:schoolId/exams/marks/register?exam=<examId>&division=<divisionId>` | Menu **Marks register** (Exams group and the teacher's My work; redirect `/school/marks-register`), the tab **Register** |

Code: `src/features/exams/marks/pages/MarksRegisterPage.tsx`. Calls: `GET /marks/register`, `POST /marks/export` (kind `register`, `csv` or `print`).

Who sees it: the **exam cell**, the **Principal**, the **class teacher of the division**, and, as a summary without names, a **Trustee** and the **office**.

## Purpose
One page per division with every paper's total, grace, grade and status of each student, to check, export and print.

## Content
1. Header **Marks register** with **Export** (Register CSV, Register print); the tab strip.
2. **Exam** and **Division** selects (the exam label names the classes: "Periodic Test 1, Term 1, Class 9 to Class 10").
3. A chip **Locked** ("This register is final. A change needs a request the Principal approves.") or **Not locked yet**; an info alert "2 papers are not submitted yet." when a paper is open.
4. Names roles: a table (from 640) with Roll, Student (sticky), one column per paper (total out of max, percent, "+1 grace", grade, "Corrected"), and Status ("Pass", "2 below pass", "AB in 1 paper", "Left out"); on a phone one card per student with a chip per paper. A paper not yet submitted says Pending. A student who left is greyed with the date.
5. No-names roles: the alert "This is a class summary without names." and only the summary.
6. **Class summary**: per subject the number of students, the average (and percent), the highest and how many are below pass.

## Rules and validation
- Marks of an unsubmitted paper are never shown (MD11); grace is added to the total and shown beside it; the grade is that of the rounded percent of the scale.
- CSV columns: Roll, Student, then total, grace and grade per paper, and Status; the summary CSV for a no-names role. Print is only offered with names and records an audit event; the A4 landscape page is hidden on screen.
- A class teacher sees only own divisions (404 otherwise); an exam outside an exam cell member's scope is not listed.

## States to build
Loading, error with **Try again**, no exam open ("No marks are open for a register yet."), no division ready ("No sheet of this division is submitted yet."), division with no students, pending papers, locked and not locked, no-names summary, read only closed year, Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Nothing is editable on this page.

## Responsive
Below 640 cards, from 640 the table inside its own scroll box with the first two columns sticky; the summary is 1, 2 then 3 columns. No horizontal scroll of the page.

## Accessibility
The table has a caption ("Marks register of 9-A") and row headers; the printed page is hidden from assistive technology; colour never carries a status alone.

## Downstream
Read only; the export and print write the audit log. Totals equal those of b4, b7 and the grace panel.

## Role differences
Names: exam cell, Principal, class teacher. Summary only: Trustee, office.

## Exact copy
- Marks register · The marks of one division, paper by paper. · This is a class summary without names. · {n} papers are not submitted yet. · Class summary · Register (CSV) · Register (print)

## Built (2026-10-24)
Built with the 15b-2 UI. UI test in `src/features/exams/marks/marksLock.ui.test.tsx` (table, grace, summary).
