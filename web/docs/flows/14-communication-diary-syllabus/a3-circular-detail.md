# A3. Circular detail (text, delivery and who read it)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.3, 6, R5, R8, R10 to R13, R15 to R21, R43, screen a3) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web.

Role: the senders of A1 (Principal, Vice Principal, Administrative Officer, Coordinator), the **writer** (a teacher sees own circular; delivery tabs are read only and carry no mobile numbers), and **Trustees** (read only). The server sets every `can` flag and a `readOnlyReason`; the page never works them out.

Route: `/schools/:schoolId/circulars/:circularId` (tab in the URL: `?tab=families|history`). A circular the caller may not see answers 404 and the page shows "This circular was not found."

## Purpose
Show one circular as it went out, whether it reached and was read by the families, what happens next, and the actions on it (remind, download the unread list, correct, withdraw, cancel, edit, print).

## Entry and exit
- Comes from: A1, A6, the success of a send, the Approvals inbox (**Open circular**), Home cards.
- Goes to: A2 (**Edit**, **Send a correction**), the circular it corrects or that corrected it, A1 or A6 (breadcrumb), Could not deliver (the not delivered count).

## Fields and content
- Header: title, number "CIR/26/0004", `audienceLabel`, "Sent 20 Oct 2026, 2:30 pm by Anil Kumar (Principal)". Chips: status text, **Emergency**, **Urgent**, and the kind when it is not a circular.
- **Banners** (alerts, one for the state that applies):
  - Awaiting approval: "Waiting for approval before it goes to parents." and `approval.text` ("Waiting for the Coordinator").
  - Returned: "Returned: {reason}." with **Edit** (the writer).
  - Withdrawn: "Withdrawn by {name}: {reason}."
  - Cancelled: "This circular was drawn back before it was decided. Nothing was sent."
  - Corrects: "This corrects CIR/26/0004: {title}" (link). Corrected: "This circular was corrected by CIR/26/0009: {title}" (link).
  - `readOnlyReason` as a quiet line when set.
- **Message**: the full text (line breaks kept, never rendered as HTML) and **Attachments** (name and size).
- **Delivery** (shown once the circular was sent): the summary "318 of 412 read (77%)" with a bar; the split **App, WhatsApp, SMS, Email, Not yet read** as a list with numbers; "6 families could not be reached" with a link to Could not deliver when `notDelivered` is not zero; **Reminders**: "1 of 2 sent" and, when `nextAt`, "Next one can go at 14:30".
- **Steps** (ordered list): label ("WhatsApp after the wait"), "Due 3:00 pm" or "Done 3:00 pm: 214 sent, 3 failed"; a step that is `held` says "Held until quiet hours end."
- **Tabs**: **Families** (only when `can.seeFamilies`) and **History**.
  - Families: filter **All**, **Read**, **Delivered**, **Failed**, **Not delivered** with the counts; per family the students ("Aarav 7-B, Diya 9-A") and each guardian: name, relation, mobile as the server sends it (full for the Administrative Officer and Principal, masked otherwise: "98250 XXXXX"), a state chip and, for a read, the channel and time "Read on WhatsApp, 20 Oct, 3:12 pm". Paged.
  - History: newest last, time and text ("Sent to 412 families", "Approved by Anil Kumar", "Reminder 1 sent to 94 on WhatsApp and SMS").
- **Actions** (header, only what the flags allow):
  - **Remind N who have not read** (N = families not yet read): shown when `can.remind` or a `remindReason` exists; disabled with the reason as a visible line ("Sent 2 of 2 reminders.", "Everyone has read this."). A confirmation first: "Remind 94 families who have not read it? A reminder goes on WhatsApp and SMS and uses message credits." **Remind** / **Not now**. The result shows as a toast with the server message ("Reminder sent to 94 on WhatsApp and SMS"); when `creditsShort`, a warning "Message credits ran out. Some reminders were not sent."
  - **Download unread list**: the server builds the CSV (the mobile rule is applied there); the page saves it as a file and says "The list was downloaded." The download is logged by the server.
  - **Send a correction** (`can.correct`): A2 in correction mode.
  - **Withdraw** (`can.withdraw`): a dialog "Withdraw {number}?" explaining "It stays on record with the tag Withdrawn. Parents see the tag and your reason. Nothing is sent by this.", a **Reason** box (5 to 300 characters, counter) and **Withdraw** (danger) / **Keep it**.
  - **Cancel circular** (`can.cancel`, the writer, Awaiting approval): "Cancel this circular? It is not sent and the approval request is withdrawn." **Cancel circular** / **Keep it**.
  - **Edit** (`can.edit`, Returned): A2 in edit mode.
  - **Print**: the browser print dialog; the print stylesheet hides the buttons, tabs and menu and prints the header, text, attachments, the delivery summary and the steps.

## Rules and validation
- A sent circular is never edited or deleted (R8). A correction is a new circular. Withdrawing sends nothing by itself.
- A Withdrawn circular, or any circular that is not Sent, has no Remind (R20); the reason says so.
- Remind, Withdraw and Cancel are server decisions; errors (`REMINDER_LIMIT`, `REMINDER_TOO_SOON`, `NOBODY_TO_REMIND`, `CREDITS_LOW`, `NOT_CANCELLABLE`, `ALREADY_WITHDRAWN`) show the server message in the dialog or as a toast and the page refreshes.
- The reason of a withdrawal is required, 5 to 300 characters; the server `fields.reason` goes on the box.
- A student opening a circular never counts as a read (R18); nothing on this page changes a read.

## States to build
Loading skeleton; error with **Try again**; not found (404); denied (403); refresh error above the page; the page for each status (Sent, Awaiting approval, Returned, Withdrawn, Cancelled); a circular nobody was reached (empty audience dash instead of a percent); families tab loading, empty ("No family in this group."), error with retry, filtered; paging; each dialog with submitting, field error and server error; remind and download in progress (button `loading`); 375 / 768 / 1440 / 1920, Light and Dark, print preview.

## Locked fields
All content is read only. Buttons the person may not use are not drawn, except **Remind**, which stays disabled with its reason when there is one.

## Responsive
375: one column; the actions wrap and the primary ones are full width at 44 px; the families tab is a card per family. 768: the delivery card and steps sit side by side. 1440 and 1920: header, message and delivery in two columns (message wide), families in a table-like grid, content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; the tabs follow the kit's tab pattern with a labelled panel; the steps and history are ordered lists; states are chips with text; the read bar has a text equivalent; dialogs trap focus and close with Esc; the reason box has a counter tied to it; errors use `role="alert"`.

## Downstream
Remind writes reminder attempts and credits (server); Download writes the log; Withdraw sets the tag parents see; Cancel withdraws the approval request.

## Exact copy
- Waiting for approval before it goes to parents. · Returned: {reason}. · Withdrawn by {name}: {reason}.
- Delivery · Steps · Families · History · All · Read · Delivered · Failed · Not delivered
- Remind 94 who have not read · Download unread list · Send a correction · Withdraw · Cancel circular · Edit · Print
- Held until quiet hours end. · Everyone has read this. · Sent 2 of 2 reminders.
- This circular was not found.
