# C6. Planned dates, my planned dates, date-change requests

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.4, 3.5, 4 R10 to R16, 11 screen c6, 18 "as written") | Part: **14c-1** | Surface: responsive web, three pages that belong together.

| Page | Route | Menu |
|---|---|---|
| **C6 Planned dates** (one division and subject) | `/schools/:schoolId/syllabus/dates/:divisionId/:subjectId` | opened from the planner (division chips) and from the teacher list |
| **C6a My planned dates** (teacher entry list) | `/schools/:schoolId/syllabus/dates` (menu: Teacher "Syllabus", `/school/syllabus/dates`) | Teacher menu |
| **C6b Date-change requests** (list) | `/schools/:schoolId/syllabus/requests` | link from the planner's pending count; no menu item |

Code: `src/features/syllabus/pages/{PlannedDatesPage,MyPlannedDatesPage,PlanRequestsPage}.tsx`, parts `plan*.tsx` in `src/features/syllabus/parts/`. Calls: `GET /plan`, `PUT /plan` (also `dryRun`), `POST /plan/spread`, `PUT /locks`, `GET /my-plans`, `GET and POST /plan-requests`, `POST /plan-requests/:id/withdraw`, `POST /plan-requests/:id/decision` (section 18 of the brief). The pages hold no rule of their own except the checks written under "Rules and validation"; every other rule is the server's answer (`can`, `readOnlyReason`, warnings, capacity).

Who sees what (the `can` flags and `readOnlyReason` of the answers decide; the page never reads the role):
- **Subject teacher** of the division-subject: sets dates, spreads, reorders and marks "Not for this division" while the plan is not locked; when it is locked sends a date-change request and can withdraw an open one.
- **Coordinator and Section Head** (in scope), **Vice Principal**, **Principal**: all of the above for any division in scope, even when locked; lock and unlock; approve and reject requests.
- **Class teacher** (not allotted), **Trustee**, any other role: read only, with the reason line "Only the teacher of 7-B Maths sets these dates." (or the server's text).
- **Administrative Officer and every other role**: no access; the server's `NOT_ALLOWED` message is shown ("You cannot see this page.").

## C6. Planned dates

### Purpose
Give each chapter of one division-subject a planned start and end, see at once what is wrong with the dates (holiday, overlap, after the finish date, not enough periods), spread the dates evenly in one step, and keep the plan stable with a lock and a request route.

### Entry and exit
Entry from the planner (division chips), from C6a, or by address. Breadcrumb back: "Syllabus planner" for a person who can lock (office roles), "My planned dates" for everyone else. A chapter row with an open request links to C6b with the request number.

### Content, top to bottom
1. **Header**: title "Planned dates", subtitle "7-B · Mathematics · Teacher: Isha Menon" (or "No teacher allotted" when the server sends none); button **Spread evenly**.
2. **Reason line** (info alert) when the server sends `readOnlyReason` ("This year is closed.", "Only the teacher of 7-B Maths sets these dates.", "No teacher allotted.").
3. **Lock banner** while any lock exists. For a teacher: "Dates are locked for Term 1 by Anjali Mehta. Change a date with Request change." For an office role: "Dates are locked for Term 1. You can still change them directly."
4. **Summary card**: "8 of 12 chapters have dates", the finish date ("Planned finish: 28 Feb 2027"), and the **capacity line** from the server ("100 periods planned, 74 available before 28 Feb. Shorten some chapters or confirm." as a warning alert when `short` or `noPeriods`; a plain line otherwise). While the person edits, the capacity and warnings come from the check call (below), not from the saved plan.
5. **Date-change requests** card (only when open requests exist): the open requests of this division-subject with Approve and Reject (office) or Withdraw (the teacher who raised it). Same card as C6b.
6. **Lock card** (only when `can.lock`): the locks now on this class and subject, each with **Unlock**; a **Term** select ("Whole year" and the year's terms) and **Lock dates**. The text names the reach: "This locks the dates of every division of Class 7 for Mathematics."
7. **Chapter list** in this division's order. One row per chapter: order buttons (**Move up**, **Move down**, named with the chapter), running number and name ("3. Linear equations", unit name beneath), periods ("8 periods"), **Start** and **End** dates, status chip (No date, Planned, In progress, Done with date), and actions: **Request change** (teacher, locked chapter), **Not for this division**, **History**. Under a row: its warnings, each with the server message and, when the server gives a next teaching date, a one-tap button **Move to 13 Nov**. A chapter with an open request shows "Change requested: 12 Nov to 20 Nov" and **Withdraw** for its raiser. A chapter marked "Not for this division" is dimmed, shows "Not for this division: {reason}" and **Include again**; it takes no dates. History lists "Set by Isha Menon, 4 Oct 2026, 10:12 am. 12 Nov to 20 Nov, was 10 Nov to 18 Nov."
8. **Save bar** (shows while there are unsaved changes; sticky at the bottom): "3 unsaved changes", **Discard changes**, **Save dates**.

### Spread evenly (drawer, large)
- Opens with a preview already loaded using the server defaults (start: later of today and the year start; finish: the planned finish date). Fields: **Start**, **Finish**, button **Update preview**; helper text "Completed chapters, chapters that are not for this division and dropped chapters keep their dates."
- **Other divisions** (checkboxes, only when there are any): the other divisions of this class and subject the person may spread ("7-A, 7-C"). Office roles see them from the planner; a teacher sees only own divisions from the teacher list. A locked division is shown disabled with "Locked".
- **Preview** per division: chapters with periods, "was" dates, new dates and teaching days; "{n} chapters left out"; that division's warnings and capacity line.
- Warnings or a capacity shortfall in the preview need one tick: **I have read these warnings and want to save.** **Save these dates** stays disabled until then. Unsaved edits on the page are replaced by the saved dates; the drawer says so when there are some.
- Server messages (no teaching dates, finish before start, plan locked) show in an alert at the top of the drawer; the finish message also sits on the Finish field.
- Success: toast with the server message ("Dates saved for 7-A and 7-B."), drawer closes, the page shows the saved dates.

### Request change (drawer, medium; teacher only)
Opened from **Request change** on a locked chapter. Shows the current dates (read only) and asks for **New start**, **New end** and **Reason** (10 to 200 characters, counter, "Why do the dates need to change?"). Button **Send request**. Success toast "Request sent to the Coordinator." Server messages: an open request exists for the chapter (the drawer closes and the row shows it), the chapter is not locked, dates out of range (on the date fields), reason too short (on the reason).

### Not for this division (dialog)
Reason required, 10 to 200 characters, counter; button **Mark not for this division**. It only changes the draft; it is saved with the dates.

## C6a. My planned dates (teacher entry)
List of the teacher's own division-subjects (`GET /my-plans`), one card each: "7-B Mathematics", "Class 7", a bar "8 of 12 chapters have dates", chips **Locked**, **2 open requests**, **Syllabus not published**, and the button **Open planned dates** (disabled with "The syllabus is not published yet." when it is not). Summary line at the top: "5 division-subjects. 2 need dates." (those with fewer dated chapters than chapters). Empty state: the server's reason ("You have no subject allotted yet."). Loading skeleton, error with Try again.

## C6b. Date-change requests (list)
Tabs **Pending** and **Decided** with counts, from the server. A card per request: number (`PCR/26/0004`), "7-B Mathematics · Chapter 3 Linear equations", old dates, an arrow, new dates, reason, "Asked by Isha Menon, 18 Oct 2026, 4:05 pm", status badge, and for a decided one "Approved by Anjali Mehta, 19 Oct 2026" with the note. Buttons by the `can` flags: **Approve** (primary), **Reject** (danger soft), **Withdraw** (the teacher who raised it); a link **Open planned dates**. When Approve and Reject are not available the server's `readOnlyReason` is shown in place of the buttons ("You cannot decide a request you raised." or the server's text).
- **Approve** (dialog): "Approve PCR/26/0004? The dates of Linear equations for 7-B Maths change to 12 Nov to 20 Nov at once, and Isha Menon is told." Buttons **Cancel**, **Approve**. Toast: the server message.
- **Reject** (dialog): **Note (sent to Isha Menon)**, required, 3 to 200 characters, counter; buttons **Cancel**, **Reject** (danger). The server's `fields.note` goes on the box.
- **Withdraw** (dialog): "Withdraw PCR/26/0004? The chapter keeps its current dates." Buttons **Keep request**, **Withdraw request**.
- Empty: Pending "No date-change requests are waiting."; Decided "No requests have been decided yet."

## Rules and validation
- **Both dates or none** per chapter ("No date yet" is both blank). One date alone: "Enter both dates, or clear both." (page rule, so a half date is never sent.)
- **End not before start**: "End cannot be before the start." **Inside the year**: "Use a date from 1 Apr 2026 to 31 Mar 2027." (the year of the answer). The date inputs also carry `min` and `max`. The server repeats these (`DATE_RANGE`, `chapters.N.end`); its field messages are shown on the row.
- **Checks while editing**: after the person stops typing for about half a second the page sends the plan with `dryRun: true`; the answer's warnings and capacity replace the saved ones until the changes are saved or discarded. A failed check shows a quiet line "Could not check the dates just now." and never blocks saving.
- **Warnings never block** (R13). On **Save dates**, if any warning is shown, a dialog lists them: "Save with 2 warnings?" with **Go back** and **Save anyway**; **Save anyway** sends every shown warning key as `acknowledged`. A `CONFIRM_REQUIRED` answer opens the same dialog with the warnings the server lists. No warnings: the save goes straight through.
- **Order**: Move up and Move down change the draft order. On save the page sends the original order numbers handed out again in the new sequence, so a gap or a different first number from the server is kept. The class syllabus does not change (R15).
- **Locked** (R14): for a person who cannot lock, the dates of a locked chapter are disabled with "Locked for Term 1. Send a request to change it." and **Request change** is shown. An office role edits directly.
- **A teacher's lock never blocks reading**; the server answers `PLAN_LOCKED` on a save for a chapter locked meanwhile: the page shows the message, reloads the plan and keeps nothing silently.
- **Excluded chapters** keep their place in the list and send `excluded: true` with the reason; **Include again** sends `excluded: false`.

## States to build
- **C6**: loading skeleton; error with Try again; "no syllabus" and "not published" (`NO_SYLLABUS`, `NOT_PUBLISHED`: the server message and a link back, no retry); no access (`NOT_ALLOWED`, `OUT_OF_SCOPE`, 404: the server message); read only with the reason line; locked (teacher and office wording); closed year (reason line, every control disabled); no teacher allotted; chapters without dates; saving (button loading); saved (toast); validation errors on rows; warnings; capacity short; no periods ("No periods in the timetable"); open request on a row; spread drawer: loading preview, preview, error, applying, success, no other divisions; request drawer: idle, invalid, sending, server error, success; dialogs: idle, invalid note, sending, server error.
- **C6a**: loading, error, empty (server reason), rows (with each chip), not published row.
- **C6b**: loading, error, denied, empty per tab, rows by status, approve, reject, withdraw.
- Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Everything the person cannot change is rendered, not hidden: the dates and buttons are disabled with a line saying why (the reason under the dates, or the banner), the Spread evenly button carries the reason in its tooltip text and the line under the header ("You cannot spread while the dates are locked. Send a request instead."). Only the lock card is hidden for people who cannot lock (the banner shows the state instead).

## Responsive
One markup for the chapter list. Phone (below a container width of 960): each chapter is a card, order buttons and name on top, the two dates side by side from 640 and stacked below, actions under the dates, tap targets at least 44 px, the save bar stacks its buttons full width with Save on top. From a container width of 960: a grid row per chapter (order, chapter, periods, start, end, status, actions) under a column header row. Drawers fill the width on a phone. Request and list cards: one column, two from 1024. No horizontal page scroll at any width; long chapter names wrap.

## Accessibility
Every date input has a label that names its chapter ("Start date, Chapter 3 Linear equations"); the visible "Start" and "End" captions on a phone are decoration. Order buttons name their chapter and direction. Warnings are in a status region; row errors are tied to the inputs; status chips carry text, never colour alone; dialogs and drawers trap focus and close with Esc; the save bar is reachable by keyboard and does not hide the last row (the list has bottom padding).

## Downstream
Dates saved here feed the planned-by-today and lag figures of 14c-2 (R20 to R22), the capacity check, and the teacher's progress page (c7). An approved request changes the chapter dates at once. Locks are read by the same save and spread calls.

## Contract gaps found while writing this (reported, not worked around in the contract)
1. `PlanDto` has no `stream`. The lock call needs it for Classes 11 and 12. The page uses the stream of an existing lock, else an empty stream. Needed: `stream` and `streamLabel` on `PlanDto`.
2. The planner has no "mine" flag, so the teacher's "other divisions" for Spread come from `GET /my-plans` (same subject and class label), and the office roles' from `GET /planner`. If the server refuses a division, its message is shown.

## Exact copy
- Planned dates · Spread evenly · Update preview · Save these dates · Save dates · Discard changes
- Request change · Send request · Request sent to the Coordinator. · Withdraw request · Keep request
- Not for this division · Mark not for this division · Include again
- Lock dates · Unlock · Whole year · This locks the dates of every division of Class 7 for Mathematics.
- Enter both dates, or clear both. · End cannot be before the start. · Could not check the dates just now.
- Save with 2 warnings? · Save anyway · Go back · I have read these warnings and want to save.
- Date-change requests · Pending · Decided · No date-change requests are waiting. · No requests have been decided yet.
- Approve · Reject · Open planned dates · My planned dates · You have no subject allotted yet.
