# C7. My syllabus (teacher) and the "My class" tab

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.8, 4 R15 to R21, 11 screen c7, 19 "as written") | Part: **14c-2** | Surface: responsive web, phone first (tap targets 44 px).

| Page | Route | Menu |
|---|---|---|
| **C7 My syllabus** | `/schools/:schoolId/syllabus/mine` (second tab: `?tab=class`) | Teacher "Syllabus" (`/school/syllabus/mine`) |

Code: `src/features/syllabus/pages/MySyllabusPage.tsx`, parts `progress*.tsx` and `tick*.tsx` in `src/features/syllabus/parts/` (the card, the tick panel, tick options, the undo dialog, the status chip, the shared tick calls). Calls: `GET /mine`, `GET /divisions/:did/subjects/:sid/progress` (only for the date and substitute helper of a card), `POST .../ticks`, `POST .../ticks/undo`. The page holds no rule of its own beyond the checks under "Rules and validation"; the rest is the server's answer (`can`, `readOnlyReason`, `undoNeedsReason`, figures).

Who sees what (the `can` flags and reasons decide; the page never reads the role):
- **Subject teacher** (allotted to the division-subject today, any part): one card per own division-subject; ticks and undoes.
- **Class teacher and co-class teacher**: the same cards for own teaching, **plus the tab My class** with every subject of the own division, read only unless also allotted.
- **Every other role** (office, Trustee, Administrative Officer): the server answers `NOT_ALLOWED`; the page shows "You cannot see this page." They use c8 and c9.

## Purpose
Let a teacher keep progress up to date with one tap after class: see what is being taught now, tick a topic or the whole chapter, undo a mistake, and see at once whether the division-subject is behind the plan.

## Content, top to bottom
1. **Header**: title "My syllabus", subtitle "Your chapters and topics: tick them done after class.", button **My planned dates** (opens C6a).
2. **Reason line** (info alert) when `readOnlyReason` is set: "This year is closed." or "Ticks start when the year starts."
3. **Tabs** (only when `myClass` is not null): **My subjects** (count) and **My class** (count). The tab follows `?tab=class`.
4. **Summary line**: "3 division-subjects. 1 behind the plan." (rows with "Behind by N" or "1 behind"), and today's date.
5. **Cards**, one per division-subject (one column on a phone, two from 1024):
   - Header: "7-B Mathematics" (stream in brackets for Classes 11 and 12), "Class 7", and the **status chip** with the server sentence ("Behind by 2", "1 behind", "On track", "Ahead", "No plan"). Every chip has an icon and words, never colour alone.
   - **Progress**: bar with the text "4 of 12 chapters, 33% covered" and "Planned by today: 6 chapters".
   - **Now teaching**: "Now: Chapter 5 Linear equations", the unit, "Planned 12 Nov to 20 Nov" (or "No dates yet"), and an **Overdue** badge when the planned end has passed.
   - **Tick panel** (the teacher's own cards): the topics of the current chapter, each with its state ("Not done", "Done 14 Oct by Dhaval Barot", "Taught by a substitute") and a button **Tick** or **Undo**; the button **Mark chapter done** under them ("Ticks every topic that is not ticked yet."). A chapter without topics has only **Mark chapter done**.
   - **Date and note** (folded; the line above it says "Saved for today (20 Oct 2026)"): **Completed on** (today by default, back up to the limit the server sends) and the checkbox **Taught by a substitute**. When the proxy record shows a substitute on the chosen date the helper says "A substitute covered this class on 15 Oct: Dipti Thakkar." (a suggestion, never ticked for the teacher).
   - Footer: **All chapters** (opens C9).
   - **Stage Revision**: "Revision: every chapter is done." instead of Now and the panel.
   - **No syllabus published**: "The syllabus is not published yet. It appears here when the Coordinator publishes it." and no figures.
   - **No teacher allotted** (My class): "No teacher allotted."
   - **Read only** (My class, closed year): the topics are shown with their state, no buttons, and the card's `readOnlyReason` as a line ("Only the teacher of 7-B Maths ticks progress.").

## Tick, undo and the dialog
- **Tick** a topic or **Mark chapter done** saves at once with the date and substitute choice of the card (a new `clientRequestId` every tap; a repeated key is saved once). Success: toast with the server message ("Chapter 5 marked done."); the card then shows the next chapter as "Now". A topic tick before the last topic changes only the topic state (lag counts chapters).
- **Undo** opens a dialog. Same day (`undoNeedsReason` false): "Undo this tick? Nothing else changes." with **Cancel** and **Undo tick**. Later day: the same dialog with a required **Reason** (10 to 200 characters, counter) and the line "This tick was saved on an earlier day. The Coordinator is told why you undo it." Chapter undo (no topic): "Undo Chapter 5? Every tick of this chapter is removed, so it is no longer done."
- Server messages go where they belong: date errors (`FUTURE_DATE`, `BEFORE_YEAR_START`, `DATE_TOO_OLD`) on the date field (the fold opens); `REASON_REQUIRED` and a reason outside 10 to 200 on the reason box; every other error as a red line on the card (`CHAPTER_DROPPED`: "This chapter was removed from the syllabus. Your tick was not saved."), after which the card reads again so it is never stale.

## Added in 14c-3: the lesson plan link
When `MineDto.lessonPlan` is not null the header gets a button **Lesson plan** (c11) and, above the tabs, a one-line banner "Lesson plan for the week of 26 Oct: Not started. Due Saturday 18:00." built from `state`, `weekLabel` and `dueText` (words plus icon). The teacher menu item is now "Syllabus and lesson plans" and still opens this page. When `lessonPlan` is null nothing is drawn.

## Rules and validation
- **Date**: not in the future, not before the year start, not more than the dating-back days before today. The input carries `min` and `max`; outside them: "Choose a date from 13 Oct to 20 Oct." and the tick buttons do not send. The server repeats the checks.
- **Reason**: 10 to 200 characters ("Write at least 10 characters so the Coordinator knows why.").
- Buttons are disabled while a save runs; the clicked one shows loading.
- A tick on an Upcoming or Closed year, or by a person not allotted, is not offered: `can.tick` false and the reason line shows.

## States to build
Loading skeleton; error with Try again; no access ("You cannot see this page."); no subject allotted (server reason, "You have no subject allotted yet."); cards with each chip; not published; revision; no active chapters; no teacher; read only with reason; closed year; saving; saved (toast); date error; reason error; stale or dropped chapter; My class tab with and without items; light and dark; 375 / 768 / 1440 / 1920.

## Locked fields
Anything the person cannot do is shown disabled with the line saying why (the card's reason line); only the buttons of a card the person may not tick are left out, because the reason line replaces them.

## Responsive
One column on a phone with full-width buttons of at least 44 px; two columns from 1024; content stays inside the page width at 1920. Topic rows wrap: name and state on top, the button under them on a phone, beside them from 640. Long chapter names wrap.

## Accessibility
Each Tick and Undo button is named with its topic or chapter. The tab strip is keyboard operable. Toasts announce results; errors use alerts. Dialogs trap focus and close with Esc.

## Downstream
A tick or undo refreshes c8, c9, the planner, the planned-dates list and the Home card. Chapters done and lag follow R20 to R21 of the brief.

## Contract gaps found while writing this
1. `MineCardDto` has no `substituteDays`, year start or limits, so the substitute suggestion and the minimum date come from a second read of the card's `ProgressDetailDto` (cached under the same tags). The minimum date falls back to "today minus `backDateDays`".

## Exact copy
- My syllabus · My subjects · My class · My planned dates · All chapters
- Mark chapter done · Tick · Undo · Undo tick · Cancel · Completed on · Taught by a substitute
- Saved for today ({date}) · Now: Chapter 5 Linear equations · Planned by today: 6 chapters · Overdue
- You have no subject allotted yet. · The syllabus is not published yet. It appears here when the Coordinator publishes it. · No teacher allotted. · Revision: every chapter is done.

## Built for 14c-3 (2026-10-20)
`MySyllabusPage.tsx` draws the header button **Lesson plan** and, above the tabs, an alert "Lesson plan for the week of 26 Oct 2026: [state chip] Due Saturday 18:00." with **Open lesson plan** (warning when Returned, danger when Not submitted, info otherwise) whenever `MineDto.lessonPlan` is not null; the state chip is `parts/LessonPlanWeekChip.tsx`. The Home card **Lesson plan** is `parts/LessonPlanHomeCards.tsx` (mounted in `HomePage.tsx` after the syllabus cards): week, state chip, Late badge and due text from `HomeLessonPlansDto.mine`, linking to c11; it draws nothing while loading, on a failure or when `mine` is null.
