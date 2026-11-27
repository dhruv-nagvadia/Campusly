# C4. Send, publish, schedule and the Approvals card (dialogs on c1)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15c-results-reportcards.md` (sections 4 P2 to P4, P9, 22 RS3 to RS6, RS30, RSD4 to RSD6, RSD9) | Part: **15c-1** | Surface: responsive web.

| Dialog | Route | Entry |
|---|---|---|
| **C4 Send for approval** | `/schools/:schoolId/exams/results?exam=&panel=send&class=&division=` | **Send for approval** on c1 |
| **C4 Publish** | `?panel=publish&class=&division=` (or `all=1` for every class) | **Publish**, **Publish all {n} classes** |
| **C4 Schedule** | `?panel=schedule&class=&division=` | **Schedule** (Principal) |
| **C4 Approvals card** | `/school/approvals?type=results&request=` | The inbox of the Principal (and the maker's own list) |

Code: `src/features/exams/results/parts/ResultPublishDialogs.tsx` (to build); the Approvals card in `src/features/approvals/parts/RequestPanel.tsx` and `helpers.ts` (to extend; type filter `results`). Calls: `POST /results/send`, `POST /results/publish`, `PUT` and `DELETE /results/publications/:pid/schedule`, `POST /approvals/:rid/approve` (with `publishAt`) and `/reject`.

Who sees it: the **exam cell** sends (approval on) or publishes now (approval off); the **Principal** publishes, schedules, approves and rejects. Others do not see the buttons.

## Purpose
Move a locked class result to families safely: a maker proposes, the Principal decides, and the Principal may choose a time. Nothing reaches a family until it is Published.

## Content: Send
1. Heading "Send {exam} results for Class 7 to the Principal?"; the line "The Principal will approve it before parents see anything."
2. Summary lines: divisions included, students, class average, below pass (never a student name or mark).
3. Divisions that cannot go listed with the reason and left out.
4. Buttons **Send for approval**, **Cancel**. Result toast: "Sent for approval. You will be told when the Principal decides."

## Content: Publish
1. Heading "Publish {exam} results for Class 7?" (or "for all {n} classes").
2. "Every parent of {n} students gets a message with the result link. Marks are not in the message." and the quiet-hours line when it applies ("Messages after 21:00 wait until 07:00.").
3. Buttons **Publish now**, **Schedule instead** (Principal), **Cancel**.

## Content: Schedule
1. Date and time pickers (school time), the sentence "Parents see the result at this time. Marks are read when it publishes."
2. Buttons **Schedule**, **Cancel**; for a Scheduled row also **Change time** and **Cancel schedule**.

## Content: the Approvals card
Title "Publish Half-yearly results, Class 7"; lines: exam, class and divisions, students, average percent, below pass; the maker and date; an optional **Publish at** date and time on **Approve**; **Approve**, **Reject** (note 3 to 200 characters), link "Open Results to parents". A request nothing in which can be published shows "Nothing in this request can be published now." and Approve is disabled.

## Rules and validation
- RS3 (who does what), RS4 (the request), RS5 (schedule and holds), RS6 (what publishing sends); the maker never approves ("You raised this request. Someone else must approve it.").
- `at` must be in the future (`TIME_IN_PAST` on field `at`); exactly one of class or all.
- Errors from the server are shown inside the dialog with their sentence; a 409 with details lists the divisions and request numbers.
- A new `clientRequestId` per dialog.

## States to build
Loading, sending spinner, error inside the dialog, nothing ready, a division skipped, scheduled with Held ("Held: a marks change is waiting"), request already decided, Ask info not offered, closed year; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
Schedule and Publish are disabled with the reason for roles that may not use them ("Only the Principal chooses a time to publish.").

## Responsive
375: full screen dialogs with full-width buttons; 768 and up: centred dialog about 36 rem wide; date and time stack on a phone.

## Accessibility
Dialogs labelled by their heading; the date and time pickers are native inputs with labels; errors announced with `role="alert"`; focus returns to the row.

## Downstream
Publishing creates the family lists (c9, c10), the messages, the tracker (c6) and the Home cards (c12); approvals write the Approvals history and tell the maker.

## Role differences
Exam cell: Send (or Publish now with approval off). Principal: Publish, Schedule, Approve, Reject; the Principal's own Send is refused.

## Exact copy
- Send for approval · Publish now · Schedule instead · Cancel schedule · Change time · Approve · Reject
- The Principal will approve it before parents see anything. · Marks are not in the message.
- Sent for approval. You will be told when the Principal decides.
- Only the Principal publishes. Send it for approval. · You can publish this yourself.

## Built
Built (2026-10-25): `parts/ResultPublishDialogs.tsx` (send, publish one or all, schedule and change time, cancel schedule; quiet-hours note; 'Schedule instead'; left-out list from `reasons`; CHANGE_PENDING lists the divisions) and, in Approvals, the `result_publish` card (approve now, or 'Publish at a chosen time' with date and time sent as `DecideBody.publishAt`; Reject note 3 to 200, no Ask info) plus the `results` type filter. Approvals also reads `?type=` for its first filter. Not browser-checked. UI test: `results/results.ui.test.tsx`.
