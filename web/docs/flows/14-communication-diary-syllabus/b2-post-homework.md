# B2. Post homework or classwork (and edit)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.1, 4 HW1, HW3 to HW9, 11 screen b2, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first.

Role: **Teacher** who holds a division and subject (an allocation covering today, or a period covered today by a substitution): the **covering teacher** posts for that pair on that date only. Nobody else posts: not the class teacher without the subject, the Coordinator, the Principal, the Administrative Officer, Trustees. API: `getHomeworkOptions`, `getHomeworkWarnings`, `postHomework`, `editHomework`.

Routes: `/schools/:schoolId/diary/homework/new` and `/schools/:schoolId/diary/homework/:homeworkId/edit`. Menu: **Post homework** on b1.

## Purpose
Let a teacher tell one or more divisions what to do at home, or what was done in class, in one step, and know exactly who will see it.

## Entry and exit
- Comes from: b1 **Post homework**, the Home card, b3 **Edit**.
- Goes to: b3 of the first item made (**View**), b1, or stays for **Post another**.

## Fields and content (post)
The form loads `getHomeworkOptions` (`HomeworkOptionsDto`). While it loads the form is a skeleton; if `canPost` is false the page shows `postReason` instead of the form ("You are not allocated to a division yet.", "Only a subject teacher can post homework.", "Trustees can read homework but not post it.").
- **Type** (switch, default Homework): **Homework** | **Classwork**. Changing it keeps the title, text and attachments and swaps the date field.
- **Division and subject** (a list of tick boxes, one line per pair): "8-A · English · 20 students"; a pair held only because the teacher covers a period today carries the chip **Cover today**. A teacher who has English in 8-A and 8-B ticks both: one item is made per division, they share the title, text and attachments (one batch). At least one pair is required. The line shows a number when a division already has homework today: "2 posted today".
- **Title** (required, 1 to 120 characters, counter from 100).
- **Instructions** (optional, up to 2,000, plain text, counter from 1,800).
- Homework: **Due date** (required). Default is the next school day. A Sunday, holiday or closed day is allowed with a notice (below).
- Classwork: **Taught on** (a choice of today and up to 2 school days back, `taughtOnFrom` is the oldest; default today) and **Period** (optional, the periods the teacher holds on that day from `slots`, "P3 · 10:00 to 10:40"). A period makes **Missed in class** exact for a period-wise division; with no period it follows the daily register. Changing the day reloads the periods (`getHomeworkOptions?date=`).
- **Students submit online** (a tick, homework only): shown for a pair only when `onlineAllowed` (the class is at or above the rule, Class 6 by default). With several pairs ticked it is shown when every ticked pair allows it, otherwise it is disabled with "Online submission is offered from Class 6." Classwork never has it. Not ticked: parents see **In notebook**.
- **Attachments** (optional, simulated): **Add photo**, **Add PDF**, **Add link**, **Record voice note**. The picker gives name and size only; a voice note is entered as a length in seconds; a link must start with `http://` or `https://`. Up to `limits.attachments` (5), `limits.fileMb` (10) each, voice up to `limits.voiceSec` (120), one voice note. Each file is a line with a **Remove** button. The page says "The demo keeps the file names, not the pictures."
- **Notices** (amber, never blocking), from `getHomeworkWarnings` when the ticked divisions or the due date change, and again from the result: **DAILY_LIMIT** "5-A already has 3 homework items today.", **DUE_HOLIDAY** "14 Oct is a holiday: Diwali", **DUE_SUNDAY** "18 Oct is a Sunday". They never stop **Post**.
- **Post homework** (primary; "Post classwork" for classwork) and **Cancel**. While sending the button is busy and the form is not editable.
- **Result**: the page shows `message` ("Posted to 38 students and their parents") with **View** (the first item) and **Post another**; any warnings from the result are listed under it.

## Fields and content (edit)
Same page, titled **Edit homework**. Type, division, subject and the day taught cannot change: they are shown as plain lines. The fields are **Title**, **Instructions**, **Due date** (homework), **Students submit online** (disabled with "Online submission cannot be changed after a child has submitted." once a submission exists; also disabled when not offered for the class) and **Attachments**. Button **Save changes**. Result "Changes saved", or "Saved. Families are told the due date changed." when `dueDateChanged`. Parents see **Edited** with the time; the earlier content is kept in the history on b3. A notice under the due date: "Changing the due date tells the families."

## Rules and validation
Each rule is checked on the device with the same function the server uses, and the server's answer wins. Messages are exact.
- Title empty: "Give the homework a title" (classwork: "Give the classwork a title"); over 120: "Use at most 120 characters."; instructions over 2,000: "Use at most 2000 characters."
- No pair ticked: "Choose a division and subject" (field `targets`).
- Homework without a due date: "Choose a due date"; due date before today: "Due date is in the past" (code `DUE_PAST`); outside the academic year: "Due date must be inside the academic year".
- Classwork day not offered: "Choose the day it was taught" (field `taughtOn`); a period that is not a period of that subject that day: "Choose a period of this subject" (field `slot`).
- Online submission where it is not offered: "Online submission is not offered for 5-A." (code `ONLINE_NOT_ALLOWED`, field `onlineSubmission`); on classwork: "Classwork has no online submission."
- Files: "Attach up to 5 files." (`ATTACHMENT_LIMIT`), "Attach one voice note.", "A voice note can be up to 120 seconds.", "A link must start with http:// or https://", "Photos and PDFs up to 10 MB are allowed" (`FILE_INVALID`); all shown under the files (field `attachments`).
- A pair the teacher does not hold today: 403 `NOT_ALLOCATED` "You are not allocated to this division and subject." (field `targets`); nobody in that division and subject: 400 `NO_STUDENTS` "Nobody is in this division and subject yet." (field `targets`).
- Closed year (no current year): 409 `YEAR_CLOSED` "This year is closed."; the form shows the notice and the button is disabled. A role that cannot post: 403 `NOT_ALLOWED` or `READ_ONLY`.
- Edit only: `NOT_EDITABLE` (409) "A withdrawn homework cannot be edited."; `SUBMISSIONS_EXIST` (409, field `onlineSubmission`).
- The page sends a new `clientRequestId` when the form opens and again only after the server refused, so a double tap makes one post (the server answers a repeated request with the first result).
- Posting never writes to WhatsApp or SMS: parents are told in the app only, and the server counts the guardians reached (`notified`) on the homework. No message credits are used.
- Several divisions: if one pair is refused the whole post is refused and nothing is made.

## States to build
Loading; error with **Try again**; cannot post (`postReason`); form (empty); validation errors on the fields (and a summary alert at the top that names the first problem); warnings; submitting; success with **View** and **Post another**; refused by the server (alert with the server's message, form kept); edit mode and its locked fields; closed year; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Edit mode: type, division, subject and taught-on day are plain text. **Students submit online** is disabled with its reason once a child has submitted or when the class is below the rule.

## Responsive
375: one column, the pair list full width with 44 px lines, the attachment buttons in a wrapping row, the **Post** button in a sticky bottom bar. 768: two columns for date and online tick. 1440 and 1920: the form is capped at a readable width, the notices sit beside it. No horizontal page scroll.

## Accessibility
One `h1`; each field has a visible label; the pair list is a `fieldset` with a legend; errors are linked to their field and announced (`role="alert"` for the summary); counters are text; the busy button keeps its name and is `aria-busy`; chips carry words.

## Downstream
Writes one homework per division (shared batch id), with the guardians reached counted. Parents see it in their Diary at once (b6); the Home figures, the overview (b5) and the lists refresh. No outbox rows.

## Role differences
Teacher and covering teacher only (the covering pair exists for that day only; on another day the same post is refused `NOT_ALLOCATED`). Edit: the author only; a covering teacher edits what they posted.

## Exact copy
- Post homework · Edit homework · Homework · Classwork · Division and subject · Cover today · {n} posted today
- Title · Instructions · Due date · Taught on · Period · Students submit online · Online submission is offered from Class 6.
- Attachments · Add photo · Add PDF · Add link · Record voice note · Remove · The demo keeps the file names, not the pictures.
- Post homework · Post classwork · Save changes · Cancel · View · Post another
- Posted to 38 students and their parents · Changes saved · Saved. Families are told the due date changed.
- Give the homework a title · Choose a division and subject · Choose a due date · Due date is in the past
- Online submission cannot be changed after a child has submitted. · You are not allocated to a division yet.
