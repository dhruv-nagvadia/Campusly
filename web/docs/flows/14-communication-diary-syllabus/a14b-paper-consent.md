# A14b. Record paper consent (drawer)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.4, 4 R28, 11 a14b, 20.2, 20.4) | Part: **14a-2 Polls and consent forms** | Surface: right-hand drawer on A14, no route.

Role: **Administrative Officer**, **Principal**, **Vice Principal** and the **sender** of the consent form. The server sets `can.recordPaper` and `paperReason` on A14; the drawer is only opened when `can.recordPaper` is true. A poll has no paper slip (`NOT_A_FORM`).

## Purpose
A guardian who cannot use the app signs a paper slip. The office records the child's answer from that slip, with the file name of the scan and the date written on it. The record is marked **Recorded by office**, keeps the person who recorded it, and is added to the history of the child. No answer is ever edited or deleted: a slip that replaces an earlier answer becomes the latest one and the earlier answer stays in the history.

## Entry and exit
- Comes from: A14, the button **Record paper consent** (consent form only).
- Goes to: back to A14 with the list and counts refreshed; the drawer closes after a successful save with the toast from the server ("Recorded by office: Aarav Sharma, consent.").

## Fields and content
Title **Record paper consent**, subtitle with the form ("CIR/26/0013 · Annual day participation"). Step 1 is the form, step 2 appears only after `ANSWER_EXISTS`.

**Step 1: the slip**
1. **Find a child** (search box, 300 ms after the last key): by name or roll number. Under it the choice **Child** as a list of radio options "Aarav Sharma, 5-A, roll 12", up to 20 (`PaperOptionsDto.students`). Each option shows what stands now as a second line: "Answered in the app on 14 Oct 2026, 6:42 pm: I give consent" or "No answer yet". When more children match (`more`): "More children match. Type more of the name or the roll number."
2. **Guardian who signed**: a select of the guardians of the chosen child by name and relation ("Nirav Sharma (father)"); chosen at once when there is one. No mobile number is shown.
3. **Answer** (radio group, the fixed consent options): **I give consent**, **I do not give consent**.
4. **Date on the slip**: a date field between the day the form was sent and today (`receivedMin`, `receivedMax`).
5. **Signed slip**: one file, PDF, JPG or PNG; the demo keeps the name only (up to 120 characters). Shows the name and size with a remove button. Helper: "PDF, JPG or PNG. The scan is kept by name in this demo."
6. A line "The record is marked Recorded by office and keeps your name. You can record slips until 1 Nov 2026." (`paperUntil`).
- Footer: **Cancel** and **Record paper consent** (primary).

**Step 2: an answer already stands** (after `409 ANSWER_EXISTS`)
- A warning: "{Child} already has an answer: {answer}, given in the app on 14 Oct 2026, 6:42 pm. Record the slip anyway?" and "The slip becomes the answer that stands. The earlier answer stays in the history."
- Footer: **Go back** (to step 1, the typed values kept) and **Record the slip anyway** (sends the same values with `replaceExisting: true`).

## Rules and validation
- All five fields are required: "Choose the child", "Choose the guardian who signed", "Choose the answer", "Pick the date on the slip", "Choose the signed slip". The date must be inside `receivedMin` to `receivedMax`: "The date must be between 12 Oct 2026 and 20 Oct 2026." Only PDF, JPG or PNG: "Only PDF, JPG or PNG files are allowed." (the server `FILE_INVALID` goes on the slip field). A file name over 120 characters is refused.
- `ANSWER_EXISTS` is not an error: it opens step 2. `PAPER_WINDOW_OVER` ("The 7 days after closing are over."), `NOT_IN_AUDIENCE`, `NOT_ALLOWED`, `READ_ONLY`, `CIRCULAR_WITHDRAWN` show as an alert at the top of the drawer; nothing is saved.
- Server `fields` (`studentId`, `guardianId`, `answer`, `receivedOn`, `scanName`) go on their fields.
- A double press records once: one `clientRequestId` per attempt; after a refusal from the server a new one is made, after a dropped connection the same one is kept.
- The same answer recorded again for the same child changes nothing and adds no history row (server).
- No mobile number is shown or sent by this drawer.

## States to build
Loading the children (skeleton under the search); error loading the children with **Try again**; no child matches ("No child matches. Try part of the name or the roll number."); more than 20 match; the form with each field error; submitting (buttons `loading`, fields locked); step 2 and its submitting; server alert; success (toast, drawer closes); 375 / 768 / 1440 / 1920, Light and Dark.

## Locked fields
While saving, every field is locked. The guardian select is disabled with the line "Choose the child first." until a child is chosen. In step 2 the typed values are shown as a read-only summary.

## Responsive
375: the drawer is full width, the footer buttons are full width at 44 px with the primary on top. 768 and up: a right-hand panel 480 wide. The child list scrolls inside the drawer. No horizontal scroll.

## Accessibility
The drawer traps focus and closes with Esc (not while saving); every field has a visible label; the child list is a radio group with a legend; errors use `role="alert"` and focus moves to the first field with an error after a failed save; the search results announce their count politely.

## Downstream
A new row in the history of the child (source Office, file name, date on the slip, person who recorded it); the counts and the list of A14 and the parent's A13 change at once; `logEvent` is written by the server.

## Exact copy
- Record paper consent · Find a child · Child · Guardian who signed · Answer · Date on the slip · Signed slip
- Choose the child · Choose the guardian who signed · Choose the answer · Pick the date on the slip · Choose the signed slip
- Only PDF, JPG or PNG files are allowed. · No child matches. Try part of the name or the roll number.
- {Child} already has an answer: {answer}, given in the app on {date}. Record the slip anyway? · Go back · Record the slip anyway
- The slip becomes the answer that stands. The earlier answer stays in the history.
