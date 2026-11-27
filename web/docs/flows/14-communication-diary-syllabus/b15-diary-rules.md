# B15. Diary rules

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.1, 11 screen b15, 18) | Part: **14b-I** (the templates table and the notes settings joined in 14b-II, see "Built (2026-10-20)" at the end) | Surface: responsive web. Route `/schools/:schoolId/diary/rules` (opened from B5).

Who sees it: the **Principal** and the **Administrative Officer** change the rules. The other roles that open homework (Vice Principal, Coordinator, Section Head, teachers) read them with a line that says why the boxes are locked. Other roles get the server's refusal as a message. Calls: `GET /rules`, `PUT /rules`.

## Purpose
One page where the school sets how homework works: from which class students submit online, which classes are expected to get homework, the daily limit, the "no homework" check, and the attachment limits. The settings for notes to parents are kept here too (editable since 14b-II), and so are the note templates.

## Entry and exit
Entry from B5 and by address. Exit by the menu or breadcrumb. Leaving with unsaved changes asks "Leave without saving?" (the same guard as Communication rules).

## Fields (all sent together on **Save rules**)
| Card | Field | Control | Limits and copy |
|---|---|---|---|
| Homework | Students submit online from class | select: Off, 1 to 12 | Helper: "Students of this class and above can submit homework online when the teacher ticks it. Off means every homework is done in the notebook." |
| | Homework expected from class | number | 1 to 12. Helper: "Classes below this are not listed when a division has no homework." |
| | Most homework items a day for a division | number, may be empty | 1 to 20, empty means no limit. Helper: "The teacher gets a warning above this number and can still post." |
| | Days without homework before a division is listed | number | 1 to 10 working days. |
| Files | Files per homework | number | 1 to 10 |
| | Largest file (MB) | number | 1 to 25 |
| | Longest voice note (seconds) | number | 15 to 300 |
| | Allowed file types | three ticks JPG, PNG, PDF | At least one ("Allow at least one of JPG, PNG and PDF.") |
| Notes to parents | Who may write notes (Every subject teacher, Class teachers only), Notes checked before the parent sees them (Academic, Behaviour, Health), School days before a note is "not seen" (1 to 10), Students in one note (1 to 30), Behaviour log | select, ticks, numbers, switch | Editable from 14b-II. The **Behaviour log** switch is editable from 14b-III (Q10): On = staff see points from Sent Appreciation (+1) and Behaviour (-1) notes, Off = the log, the tab and every points line disappear and no note is deleted. Helper: "On: Sent Appreciation notes give +1 and Behaviour notes -1, and only staff see the points. Off: no points are shown. Notes are never deleted by this switch." The "In short" block adds a line saying whether it is on. |

**In short** card: the lines of `preview` from the server, as a list in a polite live region. They describe the **saved** rules; while there are unsaved changes the card adds "This summary changes after you save."

## Rules and validation
- Checked on Save before sending with the shared check (`checkDiaryRules`): whole numbers inside the limits ("Enter a whole number from 1 to 10."). The server checks the same and sends `fields`; a field message shows under its box and the first one gets focus. A message for a name the page does not show is joined into one danger alert.
- Only the Principal and the Administrative Officer save. For everyone else every box is disabled and the reason shows at the top and once more under **Save rules** (the server's `readOnlyReason`, or "Only the Principal or the Administrative Officer can change these rules.").
- A saved change applies to homework posted **after** the save; the page says so under the buttons.
- Not saved yet (`saved` false): a warning "Using standard settings." with "Save the rules to confirm them for your school."
- "Last saved by {name}, {date and time}." when `updatedBy` is set.

## States to build
Loading skeleton, error with Try again, read only, dirty (Save and Discard enabled, "You have changes that are not saved."), validation, saving (boxes and buttons disabled), saved (toast "Diary rules saved"), leave guard, Light and Dark, 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal, Administrative Officer | all cards | edit and save |
| Vice Principal, Coordinator, Section Head, teachers | all cards, boxes disabled, reason line | read |
| any other role | the server's refusal in an error box with Try again | nothing |

## Responsive
One column of cards on a phone, one box per row; from 640 two boxes per row, from 1024 three. Buttons stack full width on a phone with Save first.

## Accessibility
Every box has a visible label and its helper tied with `aria-describedby`; the file type ticks and the note categories sit in a `fieldset` with a legend; the "In short" region is polite; focus moves to the first field with an error after a failed save.

## Downstream
The post form (B2) reads the limits and the online rule; the overview (B5) reads the "expected" class and the number of days; the parent Diary and notes (14b-II) read the rest.

## Exact copy
- Diary rules · Set how homework works and how many files a teacher can attach.
- Using standard settings. Save the rules to confirm them for your school.
- Students submit online from class · Homework expected from class · Most homework items a day for a division · Days without homework before a division is listed
- Files per homework · Largest file (MB) · Longest voice note (seconds) · Allowed file types
- These settings decide who writes notes to parents and which notes are checked first. · On: Sent Appreciation notes give +1 and Behaviour notes -1, and only staff see the points. Off: no points are shown. Notes are never deleted by this switch.
- Diary rules saved · Leave without saving? · Changes apply to homework and notes written after you save.

## Built (2026-10-20): Flow 14b-II
**Notes settings** (card "Notes to parents") are edited with the rest and saved in the same call: *Who may write notes* (select, helper "The class teacher and the co-class teacher can always write a note about a child of their division."), *School days before a note is "not seen"* and *Students in one note* (numbers, checked by `checkDiaryRules`), *Notes checked before the parent sees them* (ticks Academic, Behaviour, Health; the line "Appreciation and General notes always go out at once."). A note keeps the decision it was written under (brief 3.1), so a change only touches notes written after saving.

**Note templates card** (`parts/NoteTemplatesCard.tsx`, props `{ schoolId }`, under the rules form; calls `GET /templates`, `POST /templates`, `PUT /templates/:templateId`):
- Title **Note templates**, a line "Teachers pick a template when they write a note and can change the words. Write {n} where the child's first name should go.", filters **Category** and **Language**, templates grouped by category ("Behaviour (3)"), each row with the language tag, **Active** or **Inactive**, the text in its own script (`lang` set) and "Changed by {name}".
- **Add template** (top right), **Edit** and **Deactivate** or **Activate** on each row. A template is never deleted; Activate and Deactivate send the same template with `active` flipped (toast "Template switched on" or "Template switched off").
- Drawer **Add template** or **Edit template**: Category and Language selects, **Template text** (8 to 300 characters from `limits`, counted, "Write a template of 8 to 300 characters."), switch **Active** (on for a new one). Server field messages (`text`, `category`, `language`) show under their boxes. Toasts "Template added" and "Template saved".
- **Read only** (no `can.edit`): the list is shown, **Add template** is drawn disabled with the server's `readOnlyReason` ("Only the Coordinator or the Principal can change templates.") as an info line and as the button's title, and the Edit and Activate buttons are not drawn.
- States: loading skeleton, error with **Try again**, no templates ("No templates yet."), no match for the filters ("No template matches." with **Clear filters**), list, saving, Light and Dark, 375 / 768 / 1440 / 1920 (one column on a phone, the buttons beside the text from 1024).
