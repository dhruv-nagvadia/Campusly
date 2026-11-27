# F4. Subject-wise attendance (report and the By subject section of the student tab)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-student-attendance.md` (sections 4 R14, R18, R19, 11 screen 18) | Part: **13f** | Surface: responsive web. Two places: a report page and a section of the B7 student tab.

Role: the roles that may open the attendance of a division in a period-wise group: Principal, Vice Principal, Administrative Officer, Coordinator and Section Head in scope, the class teacher and co-class teacher of the division, and the subject teacher of the division. The server decides; the division picker lists only the divisions the caller may open. Others get 403 and see "You do not have access to subject-wise attendance." Route `/schools/:schoolId/attendance/subjects?divisionId=&from=&to=`; menu item **Subject-wise attendance** at `/school/attendance/subjects` (redirects to the active school). Student tab: `GET /schools/:schoolId/attendance/students/:studentId/subjects`.

## Purpose
Show how each child attends each subject, so a teacher or the office sees which subject a child keeps missing, and which periods nobody marked.

## Part 1: the report page

Data: `GET /schools/:schoolId/attendance/subjects?divisionId=&from=&to=` (`SubjectReportDto`).

### Fields and content
- **Header** "Subject-wise attendance"; subtitle "How each child attends each subject, in the days that have period registers."; button **Export CSV** (disabled until there is a table).
- **Filters card**: **Division** (the divisions of the response; "Choose a division" until one is picked or the server defaults one), **From** and **To** (dates; the server fills the defaults, so the boxes show the response dates). From cannot be after To and neither can be in the future. Changing a filter writes it to the page address (replace, no history entry), so a link or a refresh shows the same report.
- **Summary line**: "5-A: 12 Oct 2026 to 20 Oct 2026. 7 school days have period registers; only these days are counted. Below means under 75 percent."
- **Table** (wide screens): one row per child in roll order (children without a roll last); columns **Student** (roll and name), one column per subject of `subjects` in timetable order, then **Overall**. A cell shows the percent and the state chip **OK**, **Watch** or **Below** (a letter-free word chip, never colour alone; no chip when the state is empty, for example before the minimum number of marked periods). A dash and no chip means no period of that subject was marked for the child. The counts of a cell (marked, absent, late, leave) are read out to screen readers and shown as the cell's title.
- **Cards** (phone and narrow containers): one card per child with the name, roll and Overall percent and chip, and under it one line per subject with the subject name, percent, chip and the counts as small text.
- **Periods not marked** card: "12 periods were not marked" (`unmarkedTotal`). A list of the newest ones (up to 100): "20 Oct 2026 · P3 Mathematics · 10:30" with the teacher's name under it ("Mrs Isha Menon"; "No teacher in the timetable" when there is none). When the list is shorter than the total: "Showing the latest 100 of 134." Nothing to list: "Every period of these days was marked."
- **Export CSV**: one line per child: Roll, Student, then for each subject the percent and the state, then Overall percent and state; a byte order mark first; a name that starts like a formula is saved as text. The file is named `subject-attendance-5-A-2026-10-12-to-2026-10-20.csv`; toast "Exported 38 students."

### Rules and validation
- A subject percentage is made from the periods marked for the child in that subject: marked periods minus absent minus leave (leave counts as present when the school switch says so), Late counts as present, **cut down to one decimal, never rounded up**, a dash when nothing is marked (same rule as the daily percentage, R19). Overall is the same sum over all subjects.
- Only school days that have at least one period register are counted (`periodDays`). A period of such a day that nobody marked is left out of the percentage and listed under Periods not marked.
- The report is read only. Nothing here changes a register; a teacher marks a period in F3.
- A range without a period register, or a division that is not period-wise, shows the `note` of the response instead of a table.

### States to build
- Loading skeleton; error with **Try again** (a refresh that fails while a table is on screen shows a danger alert with Try again above it); denied (403, lock icon, "You do not have access to subject-wise attendance."); busy (table dimmed while a new filter loads).
- No period-wise division in the school or for the caller: the `note` ("None of your classes takes attendance period by period." or the server text), no table.
- No division chosen: "Choose a division." with "Pick a division above to see its subject-wise attendance."
- Division with no students: "This division has no students."
- No period registers in the range: the `note`, or "No period was marked between 12 Oct 2026 and 20 Oct 2026." with "Change the dates above to look at other days."
- Table, cards, unmarked list, export (success toast, nothing to export).
- 375 / 768 / 1440 / 1920, Dark. No horizontal page scroll; a wide table scrolls inside its own frame.

### Locked fields
All content (read only). The division list is limited by the server to what the caller may open.

### Responsive
Phone: filters one per row, cards only. From 640: cards in two columns. From 1024: the three filters (division, from, to) sit in one row. From a 960 px wide container the table replaces the cards.

### Accessibility
The table has a caption, column headers with scope and a row header per child. The chip carries a word, so colour is never the only signal. The filters card is a labelled group; the busy state sets `aria-busy`. Dates use the native date control with labels.

## Part 2: the By subject section of the student tab (B7)

Data: `GET /schools/:schoolId/attendance/students/:studentId/subjects` (`StudentSubjectsDto`).

### Fields and content
- A card **By subject** under **By month**, shown only when `periodWise` is true. When it is false the section renders nothing at all (no card, no heading, no empty text).
- A line **Overall** with the percent and state chip of all subjects together (`overall`), and the sentence "Counted from the periods that were marked."
- A table (a list of cards on a phone): **Subject**, **Marked**, **Absent**, **Late**, **Leave**, **Percent** with the state chip. A dash and no chip when nothing is marked.
- Empty (period-wise child, nothing marked yet): the `note` of the response, or "No period has been marked yet."

### Rules and validation
- Same formula and cut-down rule as the report. Read only.
- The section is not shown in the counts-only view (Receptionist, Counsellor, Accountant and Cashier see counts only): the subject query is not even sent for them.

### States to build
Skeleton while loading; error with **Try again** (danger alert in the tab; the rest of the tab stays); empty note; section hidden for daily children and counts-only roles; 375 / 768 / 1440 / 1920, Dark.

## Downstream
- Uses F1 (which groups are period-wise) and F3 (the period registers).
- Percentages here never change the daily percentage, the follow-up or the absent alerts, which come from the first period (Q3).
- Report cards (Flow 15 onward) may read these figures later.

## Exact copy
- Subject-wise attendance · Export CSV · Overall · Periods not marked · By subject
- Choose a division. · Pick a division above to see its subject-wise attendance.
- This division has no students.
- Every period of these days was marked.
- You do not have access to subject-wise attendance.
- Counted from the periods that were marked.
- No period has been marked yet.
