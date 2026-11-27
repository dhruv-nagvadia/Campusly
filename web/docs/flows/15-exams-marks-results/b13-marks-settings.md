# B13. Marks settings

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.8, 21 "15b-2 contract", MR2) | Part: **15b-2** | Surface: responsive web.

| Screen | Route | Entry |
|---|---|---|
| **B13 Marks settings** | `/schools/:schoolId/exams/marks/settings` | Menu **Marks settings** (Exams group; redirect `/school/marks-settings`), the tab **Settings** |

Code: `src/features/exams/marks/pages/MarksSettingsPage.tsx`. Calls: `GET /marks/settings`, `PUT /marks/settings`.

Who sees it: the **Principal** edits; the **exam cell** reads (disabled form and the reason). Nobody else sees it.

## Purpose
Let the school decide how marks work: half marks, locking, grace, the Check flag and reminders, and see what each choice means in plain words before saving.

## Content
1. Header **Marks settings**, the tab strip, an info alert with the reason when the form is read only.
2. **Marks entry**: **Allow half marks**, **Lock one class at a time**, **Check flag below (percent)** (10 to 90), **Reminder time**.
3. **Grace marks**: **Grace limit (marks)** (0 to 5, 0 switches grace off), **Subjects per student** (No limit, 1 to 10), the exam types that can get grace (checkboxes), **Who gives grace** (Only the Principal, or the Principal and named staff), the named staff (up to 10, shown only for the second choice), **Parents see that grace was given**.
4. **What this means**: a live preview, one sentence per topic (grace rule and who gives it, what parents see, half marks, locking, Check flag and reminders), plus "A change never alters grace already given. Each grace keeps the limit and pass mark of its day."
5. Buttons **Save settings** (off until something valid changed), **Undo changes**, **Use the defaults**; the line "Last saved by {name}, {date}."

## Rules and validation
- A wrong field shows its sentence ("Use a whole number from 0 to 5.", "Use a time such as 16:00.") and Save stays off; the preview keeps the saved values until the form is valid.
- "Only the Principal" saves no named staff. Saving nothing new answers "Nothing changed."; success says "Marks settings saved."
- A save is refused while the school is read only (billing, archived) with that reason.
- A change writes the audit log with the field names. It never rewrites a grace already given.

## States to build
Loading, error with **Try again**, read only with reason, invalid fields, saving, saved, nothing changed, named staff full (the rest of the ticks off with "At most 10 people."), Light and Dark; 375, 768, 1440, 1920.

## Locked fields
For the exam cell every control is disabled and the alert above says "Only the Principal changes marks settings."; the Save button also carries the reason as its title.

## Responsive
One column below 1024 with the preview under the form; from 1024 two columns (form and a sticky preview); field pairs side by side from 640. No horizontal scroll.

## Accessibility
Every control has a label and its error is read with it; the preview is a labelled region; the staff and exam type groups are fieldsets with legends.

## Downstream
Half marks decide how b4 reads a typed decimal; lock by class shapes b8; the grace values drive b11; the flag percent and reminder time drive b1, the reminders and the Check flag.

## Role differences
Principal edits; exam cell reads; others none.

## Exact copy
- Marks settings · How marks entry, grace and reminders work in this school. · What this means · Save settings · Undo changes · Use the defaults
- Only the Principal changes marks settings. · Marks settings saved. · Nothing changed.

## Built (2026-10-24)
Built with the 15b-2 UI. UI tests in `src/features/exams/marks/marksLock.ui.test.tsx` (preview, invalid field, save, read only).
