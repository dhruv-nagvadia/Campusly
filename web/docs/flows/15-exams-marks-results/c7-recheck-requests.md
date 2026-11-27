# C7. Re-check requests

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P13, P19, 22 RS15, RS16, RS30, RSD15, RSD17) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C7 Re-check requests** | `/schools/:schoolId/exams/results/rechecks?exam=&status=&page=` | Tab **Re-checks**; the count line on c1; the Home card "Re-checks open" |

Code: `src/features/exams/results/pages/RechecksPage.tsx` (stub today). Calls: `GET /schools/:id/results/rechecks?examId=&status=&page=` (`useRechecksQuery`), `POST /results/rechecks/:rid/reply`, `POST /results/rechecks/:rid/reassign`, `POST /results/export` (kind rechecks), and the 15b `POST /marks/sheets/:sid/change-request` with `recheckId`.

Who sees it: the **subject teacher** (own division-subjects); the **exam cell** and **Principal** (the whole school, with reassign and reply on behalf). Others get 403.

## Purpose
Let a parent's request to check adding up and entry of a subject reach the right teacher, be answered in a few working days, and lead to a marks change when a mistake is found.

## Content
1. Heading "Re-check requests", filters **Open**, **Overdue**, **Answered**, **All** (`status`), an exam picker, an export button.
2. A table or card list: request number (RC-0012), student and division, subject, exam, the parent's reason, raised date, due date, assigned teacher, status chip (Open, Overdue, Answered), the reply and who answered (with "on behalf" when applicable), a link "Marks change" when one was requested (`change`).
3. Row actions (`RecheckRowDto.can`, with `canReason` when off): **Reply**, **Reassign**, **Request a marks change** (opens the 15b change dialog on the locked sheet with `recheckId`, so approval links back here).
4. **Reply** dialog: text 1 to 500 characters, "The parent is told. They read your reply under the subject."; **Reassign** dialog: a teacher picker listing teachers allotted to that subject.

## Rules and validation
- A re-check is a check of adding up and entry, not a re-evaluation; the sentence is shown on this page (`recheckWhat`).
- Reply needs text (`REPLY_REQUIRED`); a second reply is `ALREADY_ANSWERED`; reply on behalf is marked `onBehalf`.
- Reassign target must be allotted to the subject (`NOT_ALLOTTED`); an answered request cannot be reassigned.
- Overdue: more than `recheckReplyDays` working days old; the exam cell and Principal get one alert per day (RS15, RS30).
- A teacher sees only own requests; the lists survive a withdrawal of the result (RS15).

## States to build
Loading, error with **Try again**, empty ("No re-check requests."), overdue highlight, unassigned request (exam cell sees it), reply saving, answered, closed year (read only), 403; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Buttons the caller may not use are disabled with `canReason` ("Only the teacher of this subject answers. The exam cell can reply on their behalf.", "This request is already answered.").

## Responsive
375: cards with the reason expandable and actions in a menu; 768 and up: table with pagination (page size from the list DTO).

## Accessibility
Status chips have text; the reply dialog is labelled "Reply to re-check RC-0012"; the table has a caption; the page number is a labelled control.

## Downstream
A reply tells the guardian (App, then WhatsApp without the reply text) and shows under the subject in c9; a marks change (15b) updates the result and the corrections log (c8); the Home counts (c12) drop.

## Role differences
Subject teacher: own, reply. Exam cell and Principal: all, reply on behalf, reassign, export.

## Exact copy
- Re-check requests · Open · Overdue · Answered · Reply · Reassign · Request a marks change · on behalf
- A re-check is a check of adding up and entry, not a re-evaluation. · No re-check requests.
- Only the teacher of this subject answers. The exam cell can reply on their behalf.

## Built
Built (2026-10-25): `pages/RechecksPage.tsx` and `parts/RecheckDialogs.tsx`: Open, Overdue, Answered, All tabs with counts, exam picker, table plus cards, Reply (1 to 500) and Reassign dialogs, overdue tag, paging, export. 'Request a marks change' links to the locked sheet with `panel=change&student=&recheck=<id>`; `MarksChangeDialog` now sends `recheckId`. Not browser-checked. UI test: `results/results.ui.test.tsx`.
