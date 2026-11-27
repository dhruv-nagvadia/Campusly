# C11. My lesson plan (teacher)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.6, 4 R24 to R29 and R32 to R35, 7, 11 screen c11, 20 "as written") | Part: **14c-3** | Surface: responsive web, phone first (tap targets 44 px). Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **C11 My lesson plan** | `/schools/:schoolId/syllabus/lesson-plan?week=yyyy-mm-dd` | Tab or button **Lesson plan** on c7 (My syllabus), the Home card "Lesson plan", `/school/syllabus/lesson-plan` |

Code: `src/features/syllabus/pages/LessonPlanPage.tsx` (stub exists), parts `LessonPlan*.tsx` in `src/features/syllabus/parts/`, helpers in `src/features/syllabus/lessonPlanUi.ts`. Calls: `GET /lesson-plans/mine?week=&copyFrom=` and `PUT /lesson-plans/mine`. The page holds no rule beyond the checks under "Rules and validation"; `state`, `can`, `reason`, `readOnlyReason`, `due` and `history` are the server's.

Who sees it: any school staff account that is asked for a plan: a **subject teacher**, and a **Coordinator or Section Head who teaches**. Everyone else (Principal, Vice Principal, Administrative Officer, a teacher with no allotment, a school with the setting None) gets the page with the server's `reason` and no form. A Trustee is refused ("Trustees do not write lesson plans.").

## Purpose
Make the weekly plan a short routine: one block per division-subject, prefilled with the chapter and topic that come next, sent to the coordinator before the due time.

## Content, top to bottom
1. **Header**: "Lesson plan", subtitle "Your plan for the week.", button **My syllabus** (back to c7).
2. **Week switcher**: previous and next arrows and a select of `weeks` ("26 Oct to 1 Nov, this week", "2 Nov to 8 Nov, next week", earlier weeks with their state chip). The week follows `?week=`; without it the server picks the week. Heading "Week of 26 Oct 2026".
3. **Due line**: `due.text` ("Due Saturday 18:00", after the time "Was due Saturday 18:00") and the state chip with an icon (Not due yet, Draft, Submitted, Approved, Returned, Not submitted, On leave, Not required, No school). A **Late** badge when `late`.
4. **Status banner** by state:
   - Returned: warning alert, "Your coordinator returned this plan." with the remark and who returned it and when, at the top of the form.
   - Submitted: info, "Sent to the coordinator on 24 Oct, version 2. You can still change it until it is reviewed."
   - Approved: success, "Approved by Anjali Mehta on 25 Oct." The form is read only (`readOnlyReason`).
   - Not submitted: danger, "The due time has passed. You can still send this plan until 1 Nov."
   - `reason` (not asked, On leave, No school, not open yet): an info empty state with the server's sentence and no form.
5. **Blocks**, one card per `lines` entry, in the order of the server: heading "7-B Mathematics" (stream in brackets), "Class 7, 5 periods this week". Fields:
   - **Chapter** (select of `chapters`: "Chapter 5. Linear equations", with a tag Now, Done or In progress and the planned dates; required when `chapterRequired`). Picking a chapter fills **Topic** with its `nextTopic` when the topic was not typed over.
   - **Topic** (text area, required, counter 500), **Teaching method** (required, 500), **Activity or teaching aid** (optional, 500), **Homework planned** (optional, 500).
   - **No class this week** (checkbox). When ticked: a **Reason** select (Exam, Revision test, Activity week, Other, required) and the other fields are disabled with the line "No class this week. The fields are not needed."
   - A block with `prefilled` shows "Suggested from your syllabus." under the chapter.
   - A division-subject whose syllabus is not published shows a plain topic box and "The syllabus is not published yet."
6. **Action row** (sticky at the bottom on a phone): **Copy last week** (disabled with `copy.reason`; on press it calls `?copyFrom=` and fills the form, with a note "Copied from the week of 19 Oct. Chapters and topics are the current ones. Nothing is saved yet."), **Save draft**, **Submit to coordinator** (or **Save changes** on a Submitted plan). Under the row: "Last saved 24 Oct, 5:12 pm."
7. **History** button **Versions** (shown when `history` is not empty): a drawer listing each row newest first: "Version 2, edited by you, 24 Oct", "Returned by Anjali Mehta: remark", with a **View** of the lines of that version (read only).

## Rules and validation
- Lengths: 500 characters for topic, method, activity and homework (counters). Draft saves check only lengths.
- **Submit** needs topic and method on every block that is not "No class", a chapter when required, a reason on "No class" blocks. The page checks before sending ("Write the topic." / "Write the teaching method." / "Choose the chapter." / "Choose a reason."), the first error gets focus and its block scrolls into view; the server repeats the checks and answers `fields` such as `lines.2.topic`, mapped back to the block by position.
- Server codes: `LINES_INCOMPLETE` ("Reload the page. A subject was added to your timetable."; the page re-reads), `WEEK_CLOSED`, `WEEK_NOT_OPEN`, `PLAN_APPROVED`, `NOT_REQUIRED`, `ON_LEAVE`, `NO_TEACHING_WEEK`, `YEAR_CLOSED`, `YEAR_NOT_CURRENT` and `NOT_ALLOTTED` show as one danger alert above the form and the page re-reads the plan so it is never stale.
- A new `clientRequestId` for each press; a double press is saved once.
- Leaving the page with unsaved changes asks "Leave without saving?" (the guard of c13) with **Stay here** and **Leave and discard**.
- A plan that is read only (`can.edit` false) shows every field disabled with the line `readOnlyReason`, never hidden.

## States to build
Loading skeleton; error with Try again; no access (Trustee); not asked (each `reason`); On leave; No school; not open yet; empty form with prefilled blocks; Draft; Submitted (editable); Approved (read only); Returned (remark on top); Not submitted (can still send); Late flag; week over (`WEEK_CLOSED`); closed year; saving; saved (toast with the server message); validation errors; copy applied (unsaved note); version drawer; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Anything the person cannot change is disabled with the reason line (`readOnlyReason` under the action row and in the banner); Copy last week is disabled with `copy.reason`; the Per chapter frequency is not offered here.

## Responsive
One column of block cards on a phone with full-width fields and an action row stuck to the bottom (Submit full width, the others beside it from 640); two fields per row (method and activity, homework) from 1024 inside each card; blocks stay one per row at 1920 with the content capped at the page width. The week switcher collapses to the select on a phone. No sideways page scroll.

## Accessibility
Every field has a visible label and a counter tied with `aria-describedby`; errors are announced as alerts and move focus to the first one; the state chip carries an icon and words; the version drawer traps focus and closes with Esc; blocks are `fieldset`s with the division-subject as the legend.

## Downstream
A Submit puts the plan in the review list of c12 and messages the reviewers; the Home card and the c8 tile count it; the approved plan's "homework planned" is the suggestion 14b may offer in its composer (brief section 15).

## Exact copy
- Lesson plan · Your plan for the week. · Copy last week · Save draft · Submit to coordinator · Save changes · Versions · No class this week
- Lesson plan sent to the coordinator. · Draft saved. · Changes saved. The coordinator will see version 2.
- You cannot change this plan. · This plan is approved. Ask your coordinator to reopen it. · The week of 19 Oct is over. A plan can no longer be sent for it.
- Write the topic. · Write the teaching method. · Choose the chapter. · Choose a reason.
- Your plan has changes that are not saved. Leave without saving?

## Built (2026-10-20)
- Page `LessonPlanPage.tsx`; parts `LessonPlanForm.tsx` (all typed text, the action row, the leave guard and the save), `LessonPlanBlock.tsx` (one fieldset per division-subject), `LessonPlanBanner.tsx`, `LessonPlanHistoryDrawer.tsx` (Versions), `LessonPlanWeekChip.tsx` (state chip and Late badge, also used on c7 and Home), pure rules in `parts/lessonPlanDraft.ts` (tested in `lessonPlanDraft.test.ts`), styles `lessonPlan.module.css`.
- **Week switcher**: a select of `weeks` with previous and next arrows from 640 (the arrows are left out on a phone). The week is `?week=`; changing it with unsaved text asks "Leave without saving?" like leaving the page.
- **No-class checkbox** sits at the top of each block (not at the end) so the fields are disabled before they are filled; the line "No class this week. The fields are not needed." is its helper.
- **Chapter pick**: the topic follows the chapter's `nextTopic` only when it is empty or still holds the next topic of the earlier chapter; a topic the teacher typed is never replaced.
- **Typed text** lives in the form until a save answers; the answer (`plan` of the save result) is drawn at once and the re-read replaces it. A re-read after `LINES_INCOMPLETE` and the other stale codes keeps what was typed and adds the new blocks.
- **Retry**: the same `clientRequestId` is sent again only when nothing changed since a failed try; every other press makes a new one.
- **Submit on a Submitted plan** reads "Save changes" and is off until something changes ("Change something to save a new version."); Save draft is off with a line for a plan already sent.
- **Returned banner** reads "This plan was returned." with the reviewer, role, time and remark (the reviewer may be the Vice Principal or the Principal, so it does not say "coordinator").
- **Counters** never cut text: over 500 characters is an error ("Use at most 500 characters. You have 523.") on Draft and Submit.
- The action row is stuck to the bottom on a phone: Copy last week and Save draft side by side, Submit full width under them.
- Not checked in a browser (375 / 768 / 1440 / 1920, Dark).
