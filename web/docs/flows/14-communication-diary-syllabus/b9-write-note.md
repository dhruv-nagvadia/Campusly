# B9. Write a note (and edit)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.4, 4 NT1 to NT6, NT8, 11 screen b9, 20 A1, A12, A13) | Part: **14b-II Notes to parents** | Surface: responsive web, phone first.

Role: **Teacher** who may write (rule "All subject teachers": allocated any subject in the division, or class teacher or co-class teacher; rule "Class teachers only": class teacher or co-class teacher). Nobody else. API: `getNoteOptions`, `writeNotes`, `getNote`, `editNote`.

Routes: `/schools/:schoolId/diary/notes/new` and `/schools/:schoolId/diary/notes/:noteId/edit`. Menu: **Write a note** on b8.

## Purpose
Let a teacher tell the guardians of one or more children something private, in under a minute, knowing exactly who will see it and whether a senior checks it first.

## Entry and exit
- Comes from: b8 **Write a note**, b10 **Edit**, the student page.
- Goes to: b10 (**View note**, one note) or b8 (several), or stays for **Write another**.

## Fields and content (write)
The form loads `getNoteOptions` (`NoteOptionsDto`) and again with `divisionId` when a division is chosen. While it loads the form is a skeleton; if `canWrite` is false the page shows `writeReason` ("You are not allocated to a division yet.", "This year is closed.", "Only the class teacher writes notes at this school.") instead of the form.
- **Division** (select from `divisions`; preselected when there is one). Changing it clears the ticked students.
- **Students** (a fieldset with one tick per child of the roll list, "12 · Aarav Sharma"), a counter "3 of 10 selected" (`maxStudents`), and **Select none**. A child with `selectable: false` (the teacher's own child) is shown disabled with the printed `reason`. When the limit is reached the other ticks are disabled and the line says "You can choose up to 10 students in one note."
- The line **Only the selected child's parents will see it.** One note is made per child.
- **Category** (radio group of the five): Appreciation, Academic, Behaviour, Health, General. A category that needs a check carries the word "Needs a check" next to it. The standing banner of the category (Behaviour: "For safety or protection concerns, speak to the Principal.") shows when it is chosen.
- **Approval banner** when the chosen category `needsApproval`: the server's `approvalBanner` ("Behaviour notes go to the coordinator for a check before the parent sees them."), and the division's `approverText` ("Checked by the Section Head of Primary.").
- **Template chips** for the chosen category (active templates; the chip shows the language when it is not English). A chip fills the box when it is empty, else adds to the end. The teacher may edit.
- **Note** (text, 8 to 1,000 characters, counter, any script). Hint: "Write {n} where the child's first name should go. Each family gets its own child's first name."
- **Language** (select: English, Gujarati, Hindi). Default follows the script of the text (Gujarati letters give Gujarati, Devanagari gives Hindi, else English); once the teacher chooses, the choice stays. Helper: "The parent sees the note in the same script."
- **Voice note** (simulated): entered as a length in seconds (up to `limits.voiceSec`, 120), **Add voice note**, **Remove**; one only. "The demo keeps the length, not the sound." A voice note makes the text optional.
- **Button**: **Send for approval** when the chosen category needs a check, else **Send to parents**; **Cancel**.
- **Result**: the server `message` ("Sent to the parents of 3 students" or "Sent to the coordinator for a check") with the count line, **View note** (when one note was made, else **Back to notes**), **Write another**.
- A side panel (beside the form from a wide container): "This goes to the parents of {n} students", the names, and what happens next (sent at once, or waits for a check).

## Fields and content (edit)
Same page titled **Edit note**, route with the note id. The student and division are plain lines ("Aarav Sharma · 5-A. The student cannot change."). Fields: Category, Note, Language, Voice note. Buttons **Save changes** and **Cancel**. Notices by status:
- **Awaiting approval**: "Saving sends the note for a check again. The open check is withdrawn and gets a new number." Result `message` and the new `requestNo`.
- **Returned**: the return reason is shown ("Returned: {reason}"); saving only keeps the changes; the note stays Returned until **Send again** on b10.
- If saving changes the category so no check is needed any more, the server sends it at once (A1); the result message says so.
A Sent or Withdrawn note cannot be edited: the page shows `actionReason` ("A note that was sent cannot be edited.") and a link back.

## Rules and validation
Each rule is checked on the device and the server's answer wins. Messages are exact.
- No student: "Select at least one student" (field `studentIds`). More than the limit: "You can choose up to 10 students in one note." (`TOO_MANY_STUDENTS`, field `studentIds`). A student no longer in the division: the server message names the child (`STUDENT_NOT_IN_DIVISION`, `studentIds`). The teacher's own child: `OWN_CHILD`, "This is your own child. Another teacher writes this note." (`studentIds`).
- No category: "Choose a category" (`category`). No division: "Choose a division" (`divisionId`).
- Text empty and no voice note: "Write the note" (`text`); text of 1 to 7 characters: "Write at least 8 characters, or leave it empty and attach a voice note."; over 1,000: "Use at most 1000 characters."
- Voice note: whole seconds from 1, up to the rule: "A voice note can be up to 120 seconds." (`voice`).
- Closed year: 409 `YEAR_CLOSED` "This year is closed."; the page shows it as an alert and the button is disabled. A teacher who may not write: 403 `NOT_ALLOWED`.
- The page sends a new `clientRequestId` when the form opens, and again only after the server refused, so a double tap makes one set of notes.
- Nothing is typed into WhatsApp or SMS: parents are told with no note text, and no child name outside the app (server rule).

## States to build
Loading; error with **Try again**; cannot write (`writeReason`); roll loading when the division changes; division with no students ("Nobody is on the roll of this division."); form (empty); validation errors on the fields with a focus on the first; submitting (fields locked, button busy); success with the buttons; refused by the server (alert, form kept); edit mode (Awaiting, Returned) and the locked states (Sent, Withdrawn, closed year); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Edit mode: student and division are plain text with the reason. The teacher's own child in the roll is disabled with its reason line. Ticks beyond the limit are disabled with the limit line. The voice field is disabled once one is attached ("One voice note is attached.").

## Responsive
375: one column, 44 px tick lines, the buttons in a sticky bottom bar. 768: category radios in two columns. 1440 and 1920: the form beside a side panel, capped at the content maximum. No horizontal page scroll; Gujarati and Hindi text wraps.

## Accessibility
One `h1`; the roll is a `fieldset` with a legend and a live counter; the categories are a radio group; each field has a visible label; errors are linked and the first gets focus; the summary alert uses `role="alert"`; chips are buttons with words.

## Downstream
Writes one note per child (and one approvals request per child when a check is needed). Parents see a Sent note in the Diary (b16); the lists, the Approvals inbox and the parent's chips refresh (`Notes`, `Approvals`, `Diary`).

## Role differences
Teacher and class teacher only. Edit: the writer only (the server sets `can.edit`).

## Exact copy
- Write a note · Edit note · Division · Students · Only the selected child's parents will see it.
- Category · Appreciation · Academic · Behaviour · Health · General · Needs a check
- Note · Language · English · Gujarati · Hindi · Voice note · Add voice note · Remove
- Send for approval · Send to parents · Save changes · Cancel · View note · Write another · Back to notes
- Sent to the parents of 3 students · Sent to the coordinator for a check
- Select at least one student · Write the note · Choose a category · Choose a division

## Built (2026-10-20)
Built by the 14b-II UI session. Page `src/features/diary/pages/WriteNotePage.tsx` (`WriteNotePage`, write and edit), parts `NoteRollPicker`, `NoteTemplateChips`, `NoteVoiceField`, `noteHelpers.ts`, styles `parts/note.module.css`; routes `/schools/:schoolId/diary/notes/new` and `/schools/:schoolId/diary/notes/:noteId/edit`. As written above, with these choices: the roll is read with `getNoteOptions?divisionId=` and shows a skeleton while it loads; the category starts empty so "Choose a category" is a real check; a language the teacher picks stays, otherwise it follows the script of the text; the edit page finds the division from the note's division label; a leave guard ("Leave without saving?") stops the teacher losing a written note (not shown after Send or Save); the result keeps **Write another** and clears the form.
