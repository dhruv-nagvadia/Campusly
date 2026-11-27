# C12. Lesson plan review

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.6, 4 R27 to R29, R35, 7, 11 screen c12, 20 "as written") | Part: **14c-3** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **C12 Lesson plan review** | `/schools/:schoolId/syllabus/lesson-plans?week=&tab=&classId=&teacherId=&plan=` | Button **Lesson plans** on c8, the c8 tile, the Home card "Plans to review", `/school/syllabus/lesson-plans` |

Code: `src/features/syllabus/pages/LessonPlanReviewPage.tsx` (stub exists), parts `LessonPlan*.tsx` in `src/features/syllabus/parts/`, helpers in `lessonPlanUi.ts` (paths, labels, tab order). Calls: `GET /lesson-plans?week=&state=&classId=&teacherId=`, `GET /lesson-plans/:pid`, `POST /lesson-plans/:pid/decision`, `POST /lesson-plans/approve-all`, `POST /lesson-plans/:pid/export`, `POST /lesson-plans/compliance/export`.

Who sees it: the Principal, the Vice Principal, a Coordinator and a Section Head (the teachers who have a block in their classes; the Vice Principal and the Principal see every teacher); a Trustee reads. Teachers and the Administrative Officer get "You cannot see this page." (`NOT_ALLOWED`).

## Purpose
Let the reviewer see in one screen who has sent the plan for the week, who has not, and approve or return each plan with the syllabus progress beside it.

## Content, top to bottom
1. **Header**: "Lesson plans", subtitle "Review the plans teachers send.", actions **Compliance file** (opens the range dialog), **Syllabus settings** (c13), and **My lesson plan** when `mine` is not null (c11).
2. **Year and scope line**: `scopeLine`; the server says when the school does not ask for lesson plans (`requiredFor` none): an empty state "Your school does not ask for lesson plans." with a link to the settings and nothing else.
3. **Week switcher**: select of `weeks` ("19 Oct to 25 Oct, this week", with "(2 waiting)"), previous and next arrows, heading "Week of 19 Oct 2026", the due line `due.text`. `otherWeeks` as a line of links "Also waiting: week of 12 Oct (2)".
4. **Tiles** (`tiles`): Sent or approved "6 of 9", Waiting for review, Returned, Not submitted, On leave, Late. Each is words plus a number plus an icon; a tile with a number opens its tab.
5. **Filters** (`?classId=&teacherId=`): Class and Teacher selects from `filters`; **Clear filters**. They change only the rows.
6. **Tabs** (`?tab=`): Submitted, Approved, Returned, Not submitted, On leave and, when its count is above 0, Not due yet; each with its count. The default tab is Submitted when it has plans, else Not submitted when it has teachers, else Approved.
7. **Approve all N** bar on the Submitted tab: shown when `can.approveAll` and `approvable.count` > 0. It opens a confirmation "Approve 6 lesson plans for the week of 19 Oct? Plans changed since you opened this page are left for you to read." and sends `approvable.seen`. Result toast: the server message; a line under it for any skipped plan.
8. **Rows**, one per teacher (a table from 1024, cards below): teacher name, subjects ("7-A Mathematics, 7-B Science and 2 more"), state chip, **Late** badge, "Version 2, sent 24 Oct, 5:12 pm", reviewer and time for decided rows, the Return remark on a Returned row, `note` for On leave. Buttons **Open**, **Approve**, **Return**. Disabled buttons keep the server's `readOnlyReason` as text ("You cannot approve your own plan.", "Already approved by Sunita Mehta.").
9. **Detail drawer** (`?plan=<id>`, `GET /lesson-plans/:pid`): header with the teacher, week, number `LP/26/0012`, status, version, Late flag; the Return remark if any; **blocks** read only, each with chapter, topic, method, activity, homework or "No class this week: Exam"; **beside each block** the planned chapter with its dates and status, the chapter now being taught, the figures chip ("Behind by 2") and `matchText` ("Chapter 7 comes after the chapter now being taught (Chapter 5)."); a **Versions** section (version rows with their lines, remarks and who decided); buttons **Approve**, **Return**, **Reopen** (Approved plans), **Print sheet** and **Download CSV** (`can.export`). Closing the drawer removes `?plan=`.
10. **Return dialog**: required **Remark** (10 to 500 characters, counter), helper "The teacher sees this at the top of the plan.", **Cancel** and **Return plan**. **Reopen** dialog: the same, title "Reopen this plan?" with "It goes back to the teacher as Returned." **Approve** needs no dialog (a toast); an optional remark is not offered in this release.
11. **Compliance dialog**: From week and To week (selects of weeks, default the last four weeks to the shown week), **Download CSV**, error text for more than 26 weeks.
12. **Print sheet** (A4, `@media print`): school name, "Lesson plan: Isha Menon, week of 19 Oct 2026", number, status, version, reviewer, remark, the blocks; opening it calls the export with `format: print` for the audit event.

## Rules and validation
- A decision names the **version** the drawer shows (`LessonPlanDecisionInputDto.version`). `PLAN_CHANGED`: the drawer re-reads and shows "The teacher saved a newer version. Read it before you decide." `ALREADY_DECIDED`: "Already approved by Sunita Mehta." and the lists refresh. `SELF_APPROVAL`, `OUT_OF_SCOPE`, `READ_ONLY`, `YEAR_CLOSED` show as one danger alert in the drawer or dialog.
- Remark: 10 to 500 characters for Return and Reopen, checked before sending ("Write at least 10 characters so the teacher knows what to change.").
- Buttons are disabled while a call runs; the clicked one shows loading. A new `clientRequestId` for each press.
- The page never decides who may act: `rows[].can`, `detail.can` and `readOnlyReason` do.

## States to build
Loading skeleton; error with Try again; no access; school does not ask for lesson plans; empty week ("No teacher is asked for a plan this week." for a vacation week); each tab empty ("Nothing is waiting for review."); rows in every state; own row disabled; Late; On leave note; approve all (confirm, running, result with skips); drawer loading and error; decision dialogs with validation; saving; saved (toast); changed since opened; read only for a Trustee ("Trustees can read lesson plans but not decide them."); closed year; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Approve and Return on a row the person cannot decide are disabled with the reason as text next to them, never hidden; the Return remark box never loses typed text when an error comes back.

## Responsive
Phone: tiles two per row, tabs scroll inside their strip, each teacher is a card with the buttons full width (44 px) under the facts, the drawer is a full-screen sheet. Tablet: tiles three per row, cards two per row. Desktop: tiles in one row, rows as a table, drawer as a side panel about a third of the width. Large: content capped at the page width. No sideways page scroll.

## Accessibility
Tabs are keyboard operable with counts in their names; each row button is named with the teacher ("Approve Isha Menon's plan"); state is words plus icon; the drawer traps focus and returns it to the row on close; toasts announce results; dialogs close with Esc.

## Downstream
A decision messages the teacher, refreshes this list, the c8 tile, the Home cards and the Trust numbers. The compliance file is the school's record for the year (brief section 6).

## Exact copy
- Lesson plans · Review the plans teachers send. · Compliance file · Approve all 6 · Approve · Return · Reopen · Print sheet
- 6 lesson plans approved. · Lesson plan approved. · Lesson plan returned to Isha Menon.
- You cannot approve your own plan. · Already approved by Sunita Mehta. · Your school does not ask for lesson plans. · Nothing is waiting for review.
- The teacher saved a newer version. Read it before you decide.

## Built (2026-10-20)
`LessonPlanReviewPage.tsx` with parts `LessonPlanWeekBar`, `LessonPlanTiles`, `LessonPlanRows` (table from 1024, cards below), `LessonPlanDrawer`, `LessonPlanDecisionModals` (Return and Reopen dialog), `ApproveAllBar`, `ComplianceDialog`, `LessonPlanSheet` (A4, printed only), `lessonPlanReviewUi.ts` (decision call, remark check, icons) and `lessonPlanReview.module.css`.
- The list is read once for the week (all states) and the tab filters the rows, so tab counts and tiles never wait for a second call. The class and teacher filters change only the rows; changing the week clears the tab and the open plan. The default tab is Submitted, else Not submitted, else Approved. A tile with a number opens its tab; Sent or approved and Late have no tab.
- Approve (row or drawer) needs no dialog and sends the version the row or drawer shows. Return and Reopen use one dialog with a remark of 10 to 500 characters; the typed text is kept by the page, so a server error, a newer version or closing the dialog never loses it. `PLAN_CHANGED` and `ALREADY_DECIDED` re-read the lists, the dialog then offers **Read the new version** (opens the drawer with the warning) instead of sending the old version again. Other refusals are one danger alert in the dialog, drawer or above the rows.
- While a dialog is open on the drawer the drawer is locked (Esc closes only the dialog).
- Approve all keeps a snapshot of `approvable.seen` taken when the button is pressed; the toast is the server message and an alert under the bar lists every skipped plan (changed, decided, own, outside the classes). `NOTHING_TO_APPROVE` shows in the dialog and reads the list again.
- Print sheet writes the `print` audit event, then the drawer closes for the print and comes back after it; the page's screen part is `no-print`.
- The compliance dialog defaults to the last four weeks of the weeks list up to the week shown; it uses the page's class and teacher filters and says so.
- Not done: no Light/Dark or 375/768/1440/1920 check in a browser yet.
