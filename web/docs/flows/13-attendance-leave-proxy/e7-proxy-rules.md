# E7. Proxy rules and exempt staff

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3o, 4F R47 to R60, 11 screen 23, 12) | Part: **13e** | Surface: responsive web (cards, drawer, dialogs).

Role: Principal edits. Vice Principal, Coordinator, Section Head, Administrative Officer, HR Executive and Trustee read the same form disabled. Other roles do not see the page (403: "Your role cannot open the substitution chart.").

Route: `/schools/:schoolId/substitutions/rules` (last link of the Substitutions row: Board, Printed sheet, Log and allowance, Rules).

## Purpose
Say how many proxy periods one teacher may be asked to take, who is never asked, who may run the chart, when the chart warns about an open period, how big a merged class may be, and whether a proxy is paid.

## Data shown (`GET /substitutions/rules`)
1. **Notes at the top**
   - Reader line when `can.rules` is false: the `can.readOnlyReason` of the server, else "Only the Principal changes these rules." Shown as an info alert, so it is visible text and not only a tooltip.
   - When `saved` is false: warning "Starter values. Confirm with your school. The Principal saves the rules to confirm them." (`starterNote` is the first sentence).
   - "Last saved by <name>." when `updatedByName` is set.
2. **Rules form** (one Save), cards:
   - **Limits for one teacher**: most proxy periods a day (1 to 8), most a week (1 to 40, not below the daily limit). The week runs Monday to Saturday.
   - **Who runs the chart and what counts**: switch "The Administrative Officer may run the substitution chart" (the Coordinator in own section, the Vice Principal and the Principal always can); switch "A leave that is not approved yet creates periods to cover" (they carry the tag Leave not approved yet).
   - **Alerts**: minutes before a period starts to warn that it is open (1 to 60); evening notice time (`HH:mm`).
   - **Merging classes**: largest merged class in students (10 to 200).
   - **Proxy allowance**: Allowance (No allowance, Per proxy period), rate for one proxy period in whole rupees (0 to 5,000; 1 to 5,000 when Per proxy period), free proxies a month before the allowance starts (0 to 40). Rate and free count are disabled while the option is No allowance, with the line "Used only when the allowance is Per proxy period."
   - **Long leave**: a leave is long above this many school days (2 to 60). Seats in Teacher allocation then show "On leave until".
   - **Never asked to take a proxy (by designation)**: a checkbox per designation of the school; the starter set is Principal, Vice Principal, Administrative Officer, Counsellor and Wellness.
   - **In short**: sentences that read the typed values back ("A teacher can take up to 2 proxies a day and 4 a week (Monday to Saturday). Each proxy period pays Rs 100 ...").
3. **Teachers left out for a time** (own card, list of `exemptions`): name, designation, reason, range ("From 1 Nov 2026" or "1 Nov 2026 to 31 Jan 2027"). **Remove** per row (Principal only). **Add a teacher** button. Empty: "No one is left out by name."

## Add a teacher (drawer, `POST /substitutions/exemptions`)
| Field | Rule and exact message |
|---|---|
| Teacher | required, a teaching staff member who is not already left out. "Pick a person" |
| Reason | required, 5 to 100 characters. "Give a reason of 5 to 100 characters" |
| From | date, required, default today. "Pick a date" |
| To | optional date; blank means until removed. "The last day cannot be before the first day" |
- Buttons **Cancel**, **Add teacher** (loading while saving). Toast "Exemption added". Server field messages show under the matching boxes, anything else as a danger alert in the drawer.
- Remove opens a confirm: "Stop leaving out Isha Menon?" "Isha Menon can be asked to take proxies again." Buttons **Keep**, **Stop leaving out**. Toast "Exemption removed".

## Rules and live checks
- Each number box takes digits only. Checks run with `rulesProblems` of `src/domain/substitution.ts` on the first Save and on every change after that; messages: "Enter a number from 1 to 8", "The weekly limit cannot be less than the daily limit", "Enter a time like 18:00", "Pick an allowance option". Save moves the keyboard to the first box with a message.
- Server field messages (`fields`, keyed by the rule name) show under the same box.
- **Save rules** is disabled until something changed; **Discard changes** puts the saved values back; "You have changes that are not saved." Leaving with changes asks "Leave without saving?" (Stay here, Leave and discard). Success toast: "Proxy rules saved".
- A change applies from the next time the chart is worked out. Proxies already assigned are never removed by a new limit.

## States to build
Loading skeleton, error with **Try again**, no access, default, read only, starter values, field errors (client and server), saving, saved, unsaved-changes dialog, add drawer (empty, validation, submitting, server error), remove confirm. 375 / 768 / 1440 / 1920, Dark.

## Locked fields (disabled with a reason, never silently hidden)
- Every box, switch, checkbox and the Allowance choice are disabled unless `can.rules`; the reason is the alert at the top.
- **Add a teacher** is disabled for readers with the same reason line under it. The Remove buttons and the Save buttons are not shown to readers.
- The rate and free count are disabled for the Principal too while the allowance is off.

## Responsive
- 375: one column, cards full width, buttons stack full width, the drawer fills the screen, tap targets 44 px.
- 768: number boxes in two columns, checkboxes in two columns.
- 1440 and 1920: number boxes in three columns, designations in three columns, content capped at the shell width.
- No horizontal page scroll; long names and reasons wrap.

## Accessibility
Every box has a visible label with helper or error text tied by `aria-describedby`; the designation list is a group with a legend; Remove buttons carry the person ("Remove the exemption of Isha Menon"); the "In short" list is announced politely; the drawer and dialogs trap focus, close with Esc and return focus to the button.

## Downstream
The daily and weekly limits and the period limit feed candidate checks and Auto-assign (R50, R53); the pending switch decides which absences create needs (R48); the alert minutes drive the open-period banner (R57); the evening notice time drives the planned-proxy message; the merge limit drives the Merge warning (R56); the allowance mode, rate and free count drive the monthly allowance (R60, screen E9); the long leave days tag allocation seats (R57); exempt designations and named people are never suggested (R50). Every save and every exemption writes an audit event.

## Exact copy
Title "Proxy rules". Subtitle "Set how many proxy periods a teacher may be asked to take, who is left out, and whether proxies are paid." Reader line "Only the Principal changes these rules." Buttons "Save rules", "Discard changes", "Add a teacher". Toasts "Proxy rules saved", "Exemption added", "Exemption removed".
