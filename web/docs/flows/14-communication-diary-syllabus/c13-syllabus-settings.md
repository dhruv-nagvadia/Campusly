# C13. Syllabus settings

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.1, 4 R31, 11 screen c13, 18 decision 1) | Part: **14c-1** (the Daily check card with **Run the check now** is added in **14c-3**, see "Added in 14c-3") | Surface: responsive web. Route `/schools/:schoolId/syllabus/settings` (link in the header of c1).

Who sees it: the Principal changes the settings. The Vice Principal and the Coordinator read them, with a line that says why the boxes are locked (the server's `readOnlyReason`, or "Only the Principal changes the syllabus settings."). Other roles get the server's refusal.

## Purpose
One page where the school sets how lesson plans, reminders, lag alerts and "Spread evenly" behave. In 14c-1 the **planned finish date** and the **dating-back limit** are the values other screens already use; the rest is saved now and takes effect when lesson plans and alerts are built.

## Entry and exit
Entry from c1. Leaving with unsaved changes asks "Leave without saving?" (the guard of Communication rules).

## Fields (all sent together on **Save settings**)
| Card | Field | Control | Limits and copy |
|---|---|---|---|
| Lesson plans | Who sends a lesson plan | radio: All teachers who have a subject, Selected sections, None | Helper: "Teachers with no subject allotted are never asked." |
| | Sections | four ticks: Pre-primary, Primary 1-5, Middle and Secondary 6-10, Senior Secondary 11-12 | Shown and enabled only for Selected sections; disabled otherwise with "Used only for Selected sections." At least one when Selected: "Choose at least one section." |
| | How often | radio: Every week, For every chapter | **For every chapter is disabled** with "Not available yet." The saved value is shown and sent back unchanged |
| | Due day, Due time | select (Monday to Sunday) and time box `HH:MM` | Helper: "The plan for the coming week is due on this day." |
| Reminders | First reminder day and time | select and time | Helper: "Teachers who have not sent the plan are reminded." |
| | Second reminder time | time, on the due day | Helper: "On the due day." |
| Behind the plan | Alert the teacher at (chapters) | number 1 to 20 | Helper: "A teacher is told when a subject is this many chapters behind." |
| | Alert the Principal at (chapters) | number, more than the teacher level, up to 30 | Message when not larger: "Enter a number larger than the teacher level." |
| | Alert again after (days) | number 1 to 30 | Helper: "The same lag is not alerted again for this long unless it grows." |
| | Daily check time | time | Helper: "Lag is checked once on every working day at this time." |
| Dates | Planned finish date | date box | Inside the year ("Choose a date between 1 Jun 2026 and 31 Mar 2027."); a link **Use the usual date (28 Feb 2027)** sets `plannedFinishDefault`. Helper: "Spread evenly ends on this date. It is one date for the whole school." |
| | Ticks may be dated back (days) | number 0 to 30 | Helper: "A teacher may enter a completion date up to this many days ago." |
**In short** card: the server's `preview` lines in a polite live region; while changes are unsaved "This summary changes after you save." (the same as a4).

## Rules and validation
- Checked before sending: times are `HH:MM`; due day and first reminder day are weekdays; numbers are whole and in range; Principal level above teacher level; finish date is a real date inside the year; at least one section when Selected. The server checks the same and sends `fields` (shown under the box, the first gets focus); a message for a name the page does not show goes in one danger alert.
- **Confirmation** (`CONFIRM_REQUIRED`): choosing None, or changing the frequency, makes the server ask; the page opens a modal that names the effect ("Teachers will no longer see Lesson plan and no reminders will be sent.") with **Keep editing** and **Save anyway** (sends `confirm: true`).
- `FREQUENCY_NOT_AVAILABLE`: shown as the helper of the frequency box.
- Only the Principal saves. For everyone else every box is disabled, the reason is at the top and again under **Save settings**.
- Not saved yet (`saved` false): warning "Using standard settings." with "Save the settings to confirm them for your school."
- "Last saved by {name}, {date and time}." when `updatedBy` is set. Changes take effect from the next daily check.

## States to build
Loading skeleton; error with Try again; read only; dirty (Save and Discard enabled, "You have changes that are not saved."); validation; confirmation modal; saving; saved (toast "Syllabus settings saved"); leave guard; Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal | all cards | edit and save |
| Vice Principal, Coordinator | all cards, boxes disabled, reason line | read |
| any other role | the server's refusal message in an error box with Try again, no form | nothing |

## Responsive
One column of cards on a phone with one box per row; from 640 two per row, from 1024 three per row (the grid of Communication rules). Buttons stack full width on a phone with Save first. Date and time boxes use the browser's own pickers on a phone.

## Accessibility
Every box has a visible label and its helper tied with `aria-describedby`; radio groups and section ticks sit in a `fieldset` with a legend; disabled options keep their reason as text; the summary is a polite live region; focus moves to the first field with an error after a failed save.

## Added in 14c-3: the Daily check card
Below the form (a card "Daily check", for every role that can open the page; hidden when the server refuses `GET /check`) built in `parts/SettingsCheckCard.tsx` from `BoardCheck` of `parts/BoardAlerts.tsx` (c8 keeps its own copy of the block):
- **When**: "The check runs on every teaching day at 16:00." / "Today's check ran at 4:03 pm." / "Today's check is due. It runs when a screen next loads, or press Run the check now." / "Today is not a teaching day. The check does not run, but plan reminders still go out."
- **Lesson plans line** from `GET /check` `lessonPlans`: "Week of 19 Oct: 6 of 9 plans sent, 2 not submitted." and "Next: Second reminder: Sat 24 Oct, 12:00." (`next.text`), link **Review lesson plans** (c12). Not shown when the setting is None.
- **Last run** facts: subjects checked, behind by 2 or more, alerts sent, daily summaries, **plan reminders sent**, **not-submitted notices sent** (always shown now), the "No teacher allotted" and "No planned dates" lists.
- **Run the check now** (`can.run`: Principal and Vice Principal; disabled with `readOnlyReason` for others). The toast is the server message ("Check done. 2 alerts and 5 reminders sent."); `NOT_WORKING_DAY` shows "Today is not a teaching day, so the check does not run." Running twice in a day sends nothing new.
- A saved settings change makes the card refresh (tags), so "Changes take effect from the next daily check." stays true for alerts already sent.

## Downstream
"Spread evenly" (c6) reads the finish date; ticks (14c-2) read the dating-back limit; the daily check, reminders and alerts (14c-3) read the rest.

## Exact copy
- Syllabus settings · Set who sends lesson plans, when reminders and alerts go, and the date "Spread evenly" ends on.
- Using standard settings. Save the settings to confirm them for your school.
- Not available yet. · Used only for Selected sections. · Choose at least one section.
- Only the Principal changes the syllabus settings.
- Teachers will no longer see Lesson plan and no reminders will be sent.
- Syllabus settings saved · Use the usual date

## Built in 14c-3 (2026-10-20)
`parts/SettingsCheckCard.tsx` mounts the `BoardCheck` block (shared with c8, in `parts/BoardAlerts.tsx`) in a card under the form, from `SyllabusSettingsPage.tsx`; the card is left out when `GET /check` refuses the person. It shows the "Lesson plans, week of 19 Oct: 6 of 9 sent, 2 not submitted. Next: ..." line with a link **Review lesson plans**, the last run with reminder and not-submitted counts, and Run the check now (disabled with the server's reason when `can.run` is false). After a press an alert lists what was sent ("Sent now: 2 alerts, 5 plan reminders."), or says nothing was due.
