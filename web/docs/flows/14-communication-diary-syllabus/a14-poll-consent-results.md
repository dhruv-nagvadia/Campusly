# A14. Poll results and consent received (and the form extensions of A2, A3 and A1)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.4, 4 R27 to R29, 6, 11 a13 to a14b, 20) | Part: **14a-2 Polls and consent forms** | Surface: responsive web.

Role: the **sender** of the poll or consent form, the approver roles, **Principal**, **Vice Principal**, **Administrative Officer** and a **Coordinator** in scope; **Trustees** read only. The server decides who may open it (403 `NOT_ALLOWED`) and sets every `can` flag, `closeReason`, `paperReason` and `readOnlyReason`; the page never works them out. A Student has no access. A teacher sends no poll or consent form (R2), so a teacher never reaches this screen.

Routes:
- `/schools/:schoolId/circulars/:circularId/responses`: the page `CircularResponsesPage`.
- `/schools/:schoolId/circulars/:circularId?tab=responses`: the same body (`ResponsesPanel`) as the **Responses** tab of A3.

## Purpose
Show how many families (poll) or children (consent form) answered, what they answered, who has not, let the sender close the form early, download the answers, print the consent list for the trip in charge, and open the drawer that records a signed paper slip (A14b). Staff can add a paper slip but can never edit or delete an answer (US-29-07).

## Entry and exit
- Comes from: the **Responses** tab of A3 (with a link "Open the results on their own page"), the "Results" link on a poll or consent row of A1, the success of sending a form (through A3).
- Goes to: A3 (breadcrumb), A14b (**Record paper consent**), the browser print dialog (**Print consent list**), a CSV file (**Download**).

## Fields and content
- Header (page only): title of the circular, subtitle "CIR/26/0012 · All parents · Poll", breadcrumb Circulars, the number (A3), Responses.
- **State line**: a chip **Open** or **Closed**, and the text "Closes on 25 Oct 2026 at 11:59 pm", "Closed on 20 Oct 2026, 3:10 pm by Anil Kumar" (early) or "Closed on 25 Oct 2026 (the closing date)". A closed form is never reopened: "A closed form cannot be opened again. Send a new one."
- **Banners**: a Withdrawn circular ("This circular was withdrawn. The answers stay on record."); `readOnlyReason` as a quiet line.
- **Summary** card: `respondedText` ("260 of 412 families responded", "38 of 41 children answered") with a bar.
  - **Poll**: one row per option in the order written: the option text, a bar, "112 families · 43%". The percent is of the families that answered, whole and cut down, so the bars may not add to 100 (R27). "Families who have not answered: 152."
  - **Consent form**: three counts, each with text and number (never colour alone): **Consent given**, **Consent not given**, **No answer**; the line "A child with no answer by the closing date counts as no consent." (BR-29-07).
- **Actions** (hidden for a Trustee; the flags decide):
  - **Close form** (`can.close`): confirmation "Close this poll now?" / "Close this consent form now?", "Parents can no longer answer or change their answer. It cannot be opened again." **Close** (danger) / **Keep it open**. Not allowed: the button is drawn disabled with `closeReason` as a visible line ("This form is already closed.") when a reason exists, otherwise not drawn.
  - **Record paper consent** (consent form only; `can.recordPaper`): opens A14b. Disabled with `paperReason` as a visible line ("The 7 days after closing are over.") when a reason exists, otherwise not drawn.
  - **Print consent list** (consent form only; `can.print`): asks the server for the three groups (the preparation is logged), then opens the print dialog. On paper only the list is left: school, number, title, audience, closing, prepared on; the three groups **Consent given**, **Consent not given**, **No answer** each with a count and a table by roll number (roll, student, class and division, guardian, date and time, "Recorded by office"), and a line "Trip in charge: ________ Signature: ________".
  - **Download** (`can.download`): **Download everything** (`all`), **Download answers** (`answers`), **Download who has not answered** (`no_answer`). The server builds the CSV (names and answers, never a mobile number) and logs it; the page saves the file and says "The list was downloaded."
- **Responses list** (one row per family for a poll, per child for a consent form), 25 per page, in class, division and roll order:
  - Filter chips with counts from the server (ignoring the filter): poll **All**, **Answered**, **No answer**; consent form **All**, **Consent given**, **Consent not given**, **No answer**.
  - A poll has a select **Option** (all options, or one); a consent form has a select **Division** (the divisions of the audience when the person may read them); a search box **Search by child or guardian name** (300 ms after the last key).
  - Row: child ("Aarav 7-B, Diya 9-A" for a poll; "Aarav Sharma" with "5-A, roll 12" for a consent form), the answer as a chip with text (**I give consent**, **I do not give consent**, the option text, or **No answer**), the guardian who gave the latest answer ("Nirav Sharma (father)"), date and time, the source chip **Recorded by office** with "Slip: {file name}, recorded by {name}" or nothing for the app, and "Changed 2 times" when `changes` is not 0. **History** opens the history of that row.
  - Wide container: a table; narrow: a card per row (the A1 pattern).
- **History** (dialog): every answer ever given for that family or child, newest first: the answer, the guardian, the source, for the office the date on the slip, the file name and who recorded it, and **Current** on the one that stands. Read only.
- Paging: "Page 2 of 5 · 112 families" with **Previous page** and **Next page**.

## Rules and validation
- One answer per **family** for a poll (any guardian; the latest stands) and per **child** for a consent form (R27, R28). The page shows what the server sends and changes nothing.
- No mobile number appears anywhere on this screen or in a download (contract 20.4).
- Closing, downloading and printing are server decisions and are logged. `ALREADY_CLOSED` and `CIRCULAR_WITHDRAWN` show the server message in the confirmation and the page refreshes.
- A poll has no consent list: **Print consent list** is not drawn for it (`NOT_A_FORM` never reaches the person; for a plain circular the page says "This circular has no responses.").
- A form that closes at 23:59 of its date is released by the first read after that time (R30): the page simply shows `status` as the server says.

## States to build
Loading skeleton; error with **Try again**; not found (404: "This circular was not found."); denied (403 with the server reason); not a form (400 `NOT_A_FORM`); refresh error above the page; Open, Closed (on the date, early), Withdrawn, read only (Trustee); poll with no answers yet (bars at 0, "Nobody has answered yet."); consent form with no children ("Nobody is in this audience."); list loading, empty for a filter ("No family matches." / "No child matches." with **Clear filters**), error with retry; paging; the close confirmation with submitting and a server error; download and print in progress (button `loading`) and failed (toast); history loading, error with retry, empty; 375 / 768 / 1440 / 1920, Light and Dark, print preview of the consent list.

## Locked fields
Everything is read only. **Close form**, **Record paper consent** and **Print consent list** that the person may not use are not drawn, except **Close form** and **Record paper consent** when the server gave a reason: these stay disabled with the reason as a visible line.

## Responsive
375: one column, the summary first, actions wrap and are full width at 44 px, the filter chips wrap, one card per row, the history dialog scrolls inside itself. 768: two columns of cards; consent counts side by side. 1440 and 1920: summary and counts in a row, the list is a table; content capped at the content maximum. No horizontal page scroll. Print: A4, white paper whatever the theme, only the consent list.

## Accessibility
One `h1` on the page (the title); the summary is a `section` with a heading; poll bars are `progressbar`s with a text value; counts and states are text chips; the filter chips are toggle buttons (`aria-pressed`); the list is a table with a caption or a list with an `aria-label`; the dialogs trap focus and close with Esc; the live result of a refresh is not announced twice; errors use `role="alert"`.

## Downstream
**Close** sets `closedAt` and `closedBy`; **Download** and **Print** write `logEvent`; **Record paper consent** (A14b) appends to the history of the child. Parents see the closed state on A13. A consent register per event (Compliance, later) reads the same rows.

## Exact copy
- Open · Closed · Closes on {date} at 11:59 pm · Closed on {date} by {name}
- Close form · Close this poll now? · Close this consent form now? · Keep it open
- Parents can no longer answer or change their answer. It cannot be opened again.
- Consent given · Consent not given · No answer · A child with no answer by the closing date counts as no consent.
- Record paper consent · Print consent list · Download everything · Download answers · Download who has not answered · The list was downloaded.
- Recorded by office · Changed 2 times · History · Current
- Nobody has answered yet. · No family matches. · No child matches. · This circular has no responses.

---

## Extensions of A2, A3 and A1 (14a-2)

### A2. New circular (composer): kind, options, closing date
Brief: R2, R3, R27, R28, contract 20.1. File: `FormComposerFields.tsx`, used inside `NewCircularPage.tsx`.
- **Kind** (radio group, first field): **Circular**, **Poll**, **Consent form**, only the kinds the server allows (`options.kinds`). When only Circular is allowed (a teacher) the group is not drawn. In **edit** mode the kind is shown disabled with the line "The kind of a returned message cannot be changed." (disabled with a reason).
- **Poll**: **Poll options** (2 to 8, each 1 to 60 characters, no duplicates ignoring case), two empty rows at first, **Add an option** (disabled at 8: "A poll can have at most 8 options."), a remove button per row (disabled at 2). Messages: "Give at least two options", "An option can have at most 60 characters", "Each option must be different".
- **Consent form**: the fixed answers are shown as a read-only list (**I give consent**, **I do not give consent**) with the line "A consent form always has these two answers."
- **Closing date** (poll and consent form, required): a date field, today or later, helper "Parents can answer until 11:59 pm on this date." Messages: "Pick a closing date", "The closing date cannot be in the past", "The closing date must be inside this academic year" (the last one from the server, `fields.closeOn`).
- A poll or consent form has no **All staff** audience (R2): the choice is not drawn once a form kind is chosen; picking a form kind while All staff is chosen clears the audience.
- The Send button, count, channels, Emergency, Urgent and attachments are those of A2. The server refusal `KIND_NOT_ALLOWED` shows on the kind; `fields.options` and `fields.closeOn` go on their fields.
- Under the preview a block **How parents answer** shows the options (a consent form per child) and the notification text of section 7 ("Consent needed: {title}. Please answer in the app by {date}." / "Your answer is needed: {title}.").

### A3. Circular detail: Responses tab
- For a poll or consent form that was sent (or Withdrawn) a **Responses** tab is added (`?tab=responses`); for these kinds it is the tab that opens when the address has no `tab`. It shows `ResponsesPanel`.
- Under the header chips a line for a form: "Closes on 25 Oct 2026 · 260 of 412 families responded" (or "Closed"), from `form`.
- Above the panel a link **Open the results on their own page** to A14.
- Remind (A3) is unchanged: on a closed form the server answers `NOT_REMINDABLE` and A3 shows its reason.

### A1. Circulars list: form figures
- For a row with `form`: the column **Answers** (and a line on the card): "260 of 412 families responded" (a consent form: "children"), a small bar, "Closes on 25 Oct 2026" or the chip **Closed**, and a link **Results** to A14. Rows of plain circulars show a dash. The column is drawn only when a row of the page has `form`.
