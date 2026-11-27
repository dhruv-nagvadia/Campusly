# B6. Send back a sheet and enter marks on behalf (dialogs on b1 and b4)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15b-marks.md` (sections 3.2, 3.9, 4 M17, M21, 7, 11 screen b6, 19 "Part 15b-1 contract", MC12, MC13, MD14) | Part: **15b-1** | Surface: responsive web. Written before the page exists.

| Dialog | Route | Entry |
|---|---|---|
| **B6 Send back** | `/schools/:schoolId/exams/marks?exam=...` and `/schools/:schoolId/exams/marks/sheets/:sheetId` (a local dialog, no address of its own) | Row menu **Send back** on b1; button **Send back** on b4 |
| **B6 Enter on behalf** | `/schools/:schoolId/exams/marks/sheets/:sheetId` (a local dialog) | Asked once, before the first Save, Submit or Import by an exam cell member on a sheet they do not own and that has no recorded reason |

Code: `src/features/exams/marks/parts/MarksSendBackDialog.tsx` and `MarksBehalfDialog.tsx` (stubs exist). Calls: `POST /marks/sheets/:sid/send-back`; the behalf reason is sent as `onBehalfReason` on `PUT /marks/sheets/:sid` or `POST /marks/sheets/:sid/import`.

Who sees it: the **exam cell in scope** and the **Principal**. Never the owner teacher (the owner is not "on behalf"), the class teacher, the Trustee or the office.

## Purpose
Let the exam cell help a teacher who cannot enter marks, and return a submitted sheet for correction, with every such action explained and logged on both people.

## Content: Send back
1. Heading "Send 7-B Mathematics back to the teacher?" and the line "The sheet returns to Draft. Every mark stays. {Teacher} will be told." (when no teacher is allocated: "No teacher is allocated, so nobody will be told.")
2. **Note** (text area, required, 5 to 200 characters, counter, label "What should the teacher correct?").
3. Buttons **Send back** (disabled until the note is valid; spinner while saving) and **Cancel**.
4. Result: toast "Sheet sent back to the teacher." and the sheet is Draft in the grid and the board.

## Content: Enter on behalf
1. Heading "Entering marks for {Isha Menon}" and "7-B Mathematics". When nobody is allocated: "7-B Mathematics has no teacher allocated."
2. **Reason** (text area, required, 5 to 200 characters, counter) with suggestion chips: **Teacher on leave**, **Teacher has left**, **Late entry**, **Teacher asked the exam cell**; a chip fills the box and can be edited.
3. A line: "The reason is recorded once on this sheet. The history shows your name and the teacher's name for every change. The teacher is told."
4. Buttons **Continue** (the page then performs the save it held back, with `onBehalfReason`) and **Cancel** (nothing is saved).
5. After the first save the grid shows "Entered by Anjali Mehta for Isha Menon" under the title; the dialog does not appear again for this sheet.

## Rules and validation
- Send back needs a Submitted sheet (`NOT_SUBMITTED`: "This sheet is not submitted, so there is nothing to send back." and the page re-reads) and an exam that is not locked (`EXAM_LOCKED`). It keeps every value, sets Draft, adds a version and a history line with the note.
- Enter on behalf needs a reason of 5 to 200 characters the first time (`ON_BEHALF_REASON_REQUIRED` is the server's fallback); it is allowed at any time while the exam is in marks entry, not only when the teacher is on leave (D21, Q33). An exam cell member who is the owner of the sheet is never asked.
- Messages to the teacher (staff messages): "7-B Mathematics was sent back: {note}." and "Anjali Mehta entered 7-B Mathematics marks for you: {reason}."
- A new `clientRequestId` for each send back; a double press sends back once.

## States to build
Form invalid (counter and message); submitting; server error as an alert inside the dialog (`NOT_SUBMITTED`, `EXAM_LOCKED`, `YEAR_CLOSED`, network with **Try again**); no teacher allocated line; cancel with unsaved text asks "Discard this note?"; Light and Dark; 375, 768, 1440, 1920.

## Locked fields
**Send back** is hidden for a sheet that is not Submitted and disabled with the reason on a locked one ("Locked. Marks can only change through a request the Principal approves."). The sheet name and the teacher name are display only.

## Responsive
375: a bottom sheet with the buttons side by side; 768 and up: a centred dialog about 32 rem wide. No horizontal scroll.

## Accessibility
Focus goes to the text area; the counter and errors are announced; the suggestion chips are buttons; Escape cancels.

## Downstream
Both write the sheet history (b15) and the audit log; the progress board and the grid refresh by tags; the teacher's My marks entry (b3) shows the sheet as Draft or with "Anjali Mehta entered these marks for you."

## Role differences
Exam cell and Principal only.

## Exact copy
- Send {sheet} back to the teacher? · The sheet returns to Draft. Every mark stays. {Teacher} will be told. · No teacher is allocated, so nobody will be told. · What should the teacher correct?
- Entering marks for {Teacher} · {sheet} has no teacher allocated. · Teacher on leave · Teacher has left · Late entry · Teacher asked the exam cell
- The reason is recorded once on this sheet. The history shows your name and the teacher's name for every change. The teacher is told.
- Send back · Continue · Cancel · Sheet sent back to the teacher. · Discard this note?

## Built (2026-10-23)
`MarksSendBackDialog` (note 5 to 200 characters with a counter, "Discard this note?" when closed with text, the server's reasons shown in the dialog and the sheet re-read on `NOT_SUBMITTED`) and `MarksBehalfDialog` (reason with the four suggestion chips; asked by b4 and b5 before the first write, the reason is then sent as `onBehalfReason`). On b1 the row button **Send back** shows only for a Submitted sheet; on b4 a locked sheet shows the button disabled with the server's reason.
