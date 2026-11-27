# A2. New circular (the composer)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.2, 7, R1 to R9, R11, R14, R22 to R26, screen a2) | Part: **14a-1 Circulars and staff notices** | Surface: responsive web, one column on a phone, form and preview side by side from a wide container.

Role: **Principal, Vice Principal, Administrative Officer** (any audience the rules allow), **Coordinator** (classes and divisions of the leader scope), **class teacher or teacher of a division** (kind Circular, own divisions only, through approval when the rule is on). Others never see the screen: the server answers with no audience types and the page shows the denied state. Trustees cannot send.

Routes (one page, three modes):
- `/schools/:schoolId/circulars/new`: a new circular.
- `/schools/:schoolId/circulars/:circularId/edit`: edit and send again a **Returned** circular (same row, a new approval request, R23).
- `/schools/:schoolId/circulars/new?corrects=<circularId>`: **Send a correction** of a Sent circular (R8). The first circular stays on record; the new one points at it.

## Purpose
Let a sender write a message, choose exactly who gets it, see how many families that is and what it costs in message credits, check how parents will see it, and send it (or send it for approval) in one step. Nothing is saved until Send is pressed (R9: no draft).

## Entry and exit
- Comes from: A1 and A6 (**New circular**, **Write a circular**), A3 (**Edit** on a Returned circular, **Send a correction**), the menu.
- Goes to: A3 of the new circular after a successful send (the success message shows as a toast); **Cancel** goes back to where the person came from (A1, or A6 for a teacher).

## Fields and content
Title **New circular**, **Edit circular** or **Send a correction**; subtitle with the mode ("Write it once. Parents get it in the app first, then on WhatsApp if they have not read it."). A correction shows a banner "This corrects CIR/26/0004: {title}. The first circular stays on record." and starts with the title "Correction: {title}" and the audience of the first.
1. **Title** (required, 1 to `titleMax` characters, counter "12 of 120").
2. **Message** (required, 1 to `bodyMax` characters, counter, line breaks kept, plain text). Helper: "Do not write a child's name, marks or health details in a circular."
3. **Send to**: a radio group of the audience types the server allows (`types`, never Route): **All parents**, **A class**, **A division**, **All staff**. A Coordinator sees the `scopeLine` ("Your scope: Classes 6 to 8"). A class or division choice shows a checkbox list of the allowed classes or divisions (several may be ticked). A teacher sees only **A division** and own divisions.
   - **Live count** under the choice (`audience-count`, asked again when the audience or channels change): "412 families, 598 guardians" (staff: "58 staff"), "Up to 1,196 WhatsApp and SMS messages" when WhatsApp or SMS is ticked, "311 guardians have an email" when Email is ticked, "6 families have no guardian who receives messages. They are listed under Could not deliver." when `unreachable` is not zero, "WhatsApp and SMS use message credits. Your balance is 1,164." and the server `creditWarning` as a warning alert. While the count loads the line shows a skeleton; when it fails the line says "We could not count the audience." with **Try again**. No families: "Nobody is in this audience." and Send is disabled with that reason.
4. **Channels** (checkboxes): **App**, **WhatsApp**, **SMS**, **Email**; App and WhatsApp ticked at first (`channelsDefault`). None ticked: "Pick at least one channel". For **All staff** only App is offered, the others are disabled with the line "Staff notices go in the app only."
5. **Emergency** (switch, only when `canEmergency`): "Sent on every channel at once, even in quiet hours." Not drawn for other senders. 
6. **Urgent** (switch): "App and WhatsApp go together at once, without the wait."
7. **Attachments** (optional, names and sizes only): up to `limits.attachments` files of `limits.fileMb` MB; PDF, JPG, PNG, DOCX or XLSX. The same file may be added twice. Each file shows its name, size and a remove button. A line under the picker repeats the limits.
8. **Preview**: "How parents will see it" (title, tags Emergency and Urgent, message, attachment names) and the exact outgoing text for each ticked channel:
   - App: the circular as above.
   - WhatsApp: "New circular from {school}: {title}. Open the app to read." and the per-parent link.
   - SMS: "{school}: new circular. Read it here: {link}" (the SMS never carries the title).
   - Email: the title as the subject and the full message with the attachment link.
   - Staff: "Staff notice: {title}."
   The link is shown as "[link]" and the screen says "A different link goes to each parent."
9. **Approval line** (only when `needsApproval`): "Your circular goes to {approverText} first. Parents get it only after it is approved."
10. Buttons: **Cancel** and the primary **Send** or **Send for approval** (`needsApproval`). The button is disabled with a visible reason while a check fails or the count says nobody is in the audience.

## Rules and validation
- R3: title and message required ("Write a title", "Write a message"); a message of spaces only is empty; no channel: "Pick at least one channel"; attachment over the limit: "This file is too large. The limit is 10 MB." (the number follows `limits.fileMb`); wrong type: "Only PDF, JPG, PNG, DOCX or XLSX files are allowed."; too many: "Attach up to 5 files." (follows `limits.attachments`). A refused file is not added. Nothing is sent and nothing is saved when a check fails.
- R1, R2: the server decides the audience types and kinds; the composer only draws what it is given. The composer sends kind Circular (polls and consent forms are 14a-2).
- R4, R6, R7: the count and the credit estimate come from the server. A low balance warns and still lets the sender send (the app step goes, WhatsApp and SMS wait).
- R14: Emergency is offered to roles ticked in the communication rules only.
- R22 to R26: the button text follows `needsApproval`; the server raises the approval request.
- Edit mode only opens for a Returned circular (`can.edit`); correct mode only for a Sent circular the caller may correct (`can.correct`). Otherwise the page says why and links back.
- Server errors with `fields` (title, body, channels, audience) go on the fields; any other error shows in an alert above the buttons and the form keeps what was typed. A double press sends once (one `clientRequestId` per opened form).

## States to build
Loading (options, the circular being edited or corrected); error with **Try again**; denied ("You cannot send circulars." with the server reason; a teacher with no division: "You are not a class teacher or a teacher of a division yet."); not editable or not correctable (reason and a link back to the circular); form; each field error; count loading, error, empty audience, credit warning; submitting (button `loading`, form locked); success (toast with the server message: "Sent to 412 families", "Sent for approval", "Sent to 58 staff"; then A3); server error alert; 375 / 768 / 1440 / 1920, Light and Dark.

## Locked fields
Channels other than App are disabled for a staff audience with a reason line. Emergency is not drawn when not allowed (the Principal sets who may in the communication rules). Audience types the person may not use are not drawn.

## Responsive
375: one column, the preview under the form, buttons stacked full width at 44 px with the primary on top. 768: one column with a readable width. 1440 and 1920: the form and the preview side by side (preview sticks while the form scrolls), content capped at the content maximum. No horizontal page scroll.

## Accessibility
One `h1`; every field has a visible label; counters and helpers are tied with `aria-describedby`; the audience choice is a `fieldset` with a legend; the count line is a polite live region; errors use `role="alert"` and the keyboard moves to the first field with an error after a failed submit; remove buttons name the file.

## Downstream
**Send** writes the circular (status Sent, or Awaiting approval with a `REQ` number), the audience snapshot, the credits estimate and the first delivery step. A3 shows what happened.

## Exact copy
- New circular · Edit circular · Send a correction · Title · Message · Send to · Channels · Emergency · Urgent · Attachments · Preview
- All parents · A class · A division · All staff · Your scope: Classes 6 to 8
- App · WhatsApp · SMS · Email · Pick at least one channel · Staff notices go in the app only.
- Write a title · Write a message · Nobody is in this audience.
- Do not write a child's name, marks or health details in a circular.
- This file is too large. The limit is 10 MB. · Only PDF, JPG, PNG, DOCX or XLSX files are allowed. · Attach up to 5 files.
- WhatsApp and SMS use message credits. · A different link goes to each parent.
- Send · Send for approval · Cancel
