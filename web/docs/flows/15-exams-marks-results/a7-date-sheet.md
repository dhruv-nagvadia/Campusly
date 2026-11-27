# A7. Date sheet

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A7** | `/schools/:schoolId/exams/:examId/datesheet?class=&dialog=send|postpone|suggest&paper=` |

Who sees it: Principal, Vice Principal and the exam cell inside scope edit. Coordinator, Section Head, Administrative Officer, Trustee and a teacher (own classes) read. An internal assessment shows "An internal assessment has no date sheet. Marks entry opens when the school decides."

## Purpose
Give every paper of a class a date, a start and an end time, a report-by time and a room, see at once what is wrong, send it to the families, and change it later with one message to the class.

## Content, top to bottom
1. Header "Date sheet" with the exam name, term and year; buttons Export CSV, Hall tickets, Postpone a day, Suggest dates, Send to families (each disabled with the reason when the person may not use it).
2. Class tabs (the classes of the exam the person may see) and the status line: Not started, Draft, or Sent, version N, with "Sent to parents and students on 12 Oct by Kiran Mehta" and the number of families told.
3. Banners: the Draft banner ("The date sheet is a draft. Parents cannot see it yet. Exams start in 12 days."), the read-only reason, "Sent with short notice: ..." when a reason was written.
4. Switch "Two papers a day for this class".
5. A card per paper: subject, stream, teacher text, tags (Moved from ..., Not saved, the check badge), fields Date, Start, End, Report by, Room, the syllabus line with the **Syllabus** button (opens A9) and "Suggestion waiting".
6. Error alert with the rows that failed, then the save bar: **Save draft** (Draft) or **Save and tell the families** (Sent, with an optional reason), **Discard changes**.
7. Card "Changes sent": every change with Urgent, version, hall ticket version, who, when and how many families were told; Export.

## Rules and validation
- The checks come from the server: warnings (no date, no teacher, outside the exam dates) never block; day off, outside the year, two papers on a day and a time clash block Send and the save of a Sent sheet (`CHECKS_FAILED`).
- The end time must be after the start time (checked as typed).
- Report by empty means the minutes before the start from Exam settings.
- A paper already held cannot change (`PAPER_OVER`); a dated paper cannot be removed from a Sent sheet.
- Saving a Sent sheet writes one message per class, replaces the hall tickets and moves the calendar entry silently.
- Leaving with unsaved changes asks first.

## States to build
Loading; error with Try again; no access (403 sentence); internal assessment; class with no papers; Draft with failures; Sent; read only (role, Trustee, Closed year, frozen school); dialogs A8, postpone, suggest; syllabus drawer A9; saving busy; saved toast; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
