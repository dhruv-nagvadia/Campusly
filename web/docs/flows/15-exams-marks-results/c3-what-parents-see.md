# C3. What parents see (result settings)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P15, P16, P22, P23, 22 RS8, RS9, RS22, RS24) | Part: **15c-1** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **C3 What parents see** | `/schools/:schoolId/exams/results/settings` | Tab **What parents see** of the results tab strip |

Code: `src/features/exams/results/pages/ResultSettingsPage.tsx` (stub today). Calls: `GET /schools/:id/results/settings` (`useResultSettingsQuery`), `PUT /schools/:id/results/settings` (`useSaveResultSettingsMutation`).

Who sees it: the **Principal** edits; the **exam cell** reads. Others get 403.

## Purpose
Let the school decide what a family sees in a result (marks, grades, class figures, rank), how long a re-check may be asked, and from which class a student sees results.

## Content
1. Heading "What parents see" and the sentence "A change applies to results opened from now on."
2. **Show** (radio): Marks and grades, Grades only, Marks only (default Marks and grades).
3. Switches: **Class average** (on), **Highest marks** (off), **Rank** (off, with `RESULT_RANK_NOTE` beside it), **Answer sheets** (off, "Available with board results later").
4. **Approval needed to publish** (switch, default on): when off the exam cell publishes now.
5. Numbers: **Re-check window, days** (0 to 30, 3; 0 means re-check is off), **Re-check reply, working days** (1 to 10, 3), **Reminder after, days** (1 to 10, 2), **Smallest group for class figures** (2 to 20, 5), **Students see results from** (class picker, default Class 6), **Trustee sees students** (off).
6. A plain **preview** panel (`resultSettingsPreview`): one line per topic ("Parents see marks and grades. They see the class average. They do not see rank."), the rank note when on.
7. Buttons **Save**, **Reset to defaults** (fills the form, does not save).

## Rules and validation
- Validation as `resultSettingsProblems` (RS24); errors under the field from `fields`.
- Save with no change answers "Nothing changed."; the rank change writes its own audit line.
- The form is built on `RESULT_SETTINGS_DEFAULTS`.

## States to build
Loading, error with **Try again**, read only (exam cell), saving, saved toast "Saved. Applies to results opened from now on.", validation errors, closed year (still editable, it is a school setting); Light and Dark; 375, 768, 1440, 1920.

## Locked fields
For the exam cell every control is disabled with "Only the Principal changes these settings."

## Responsive
375: one column, preview panel under the form; 768 and up: form left, preview right; no horizontal scroll.

## Accessibility
Radios in a labelled group, switches with visible labels, number fields with units in the label, errors linked with `aria-describedby`.

## Downstream
Drives the columns and figures of every result (c2, c9, c10), re-check windows (c7, c9), reminders (c6) and the Student app start class (c10).

## Role differences
Principal edits; exam cell reads; no one else.

## Exact copy
- What parents see · Show · Marks and grades · Grades only · Marks only · Class average · Highest marks · Rank · Answer sheets
- Approval needed to publish · Re-check window, days · Re-check reply, working days · Students see results from
- Only the Principal changes these settings. · Nothing changed.

## Built
Built (2026-10-25): `pages/ResultSettingsPage.tsx`. Live preview from `resultSettingsPreview`, fields disabled with the reason for the exam cell, leave guard, Save, Reset to defaults, server field errors on the field; the rank switch carries `RESULT_RANK_NOTE`; Answer sheets is always off. 'Nothing changed.' is the server toast. Not browser-checked. UI test: `results/results.ui.test.tsx`.
