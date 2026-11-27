# B7. Parent: Submit work (drawer on b6)

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.3, 4 HW12, 11 screen b7, 18) | Part: **14b-I Homework and the parent Diary** | Surface: responsive web, phone first.

Role: **Parent** (a guardian of the child). A drawer on b6, opened by **Submit photo** or **Upload again** on a homework card that has online submission. API: `submitHomework` (`SubmitHomeworkInputDto` → `SubmitHomeworkResultDto`). Student uploads (`uploadedBy student`) wait for the Student workspace (Q2).

## Purpose
Let a parent send a picture or a PDF of the child's finished homework to the teacher.

## Entry and exit
- Comes from: b6 (the button of one card).
- Goes to: back to b6 on **Submit** (the card now shows **Submitted**) or **Cancel** / Close.

## Fields and content
- Title **Submit work**, subtitle "{homework title} · {subject}" and, under it, the child's name.
- **Notice lines** (only the ones that apply): the due date has passed: "The due date has passed. Your work will be marked late."; the child was asked to redo: "Teacher's remark: {remark}"; the work was sent before: "Uploading again replaces the files you sent. The teacher still keeps the earlier ones."
- **Files** (label "Photos or PDF"): a button **Choose photos or a PDF** (several files at once; JPG, PNG and PDF). Helper: "Up to 5 photos or 1 PDF, 10 MB each." and "The demo keeps the file names, not the pictures." The picker gives each file's **name and size** only.
- **List of chosen files**: kind (Photo or PDF), name, size, and **Remove {name}**. **Add more** is the same button.
- Footer: **Cancel** and **Submit** (busy while sending).

## Rules and validation
Checked on the device with the same function the server uses (`checkSubmissionFiles`), on every add and again on Submit:
- Nothing chosen: "Add a photo or a PDF".
- More than 5 photos: "Upload up to 5 photos."; more than 1 PDF: "Upload one PDF."; photos and a PDF together: "Upload photos or one PDF, not both."
- A wrong type (a file that is not JPG, JPEG, PNG or PDF): "Photos (JPG, PNG) and PDFs up to 10 MB are allowed".
- A file over 10 MB (or empty): "Photos and PDFs up to 10 MB are allowed".
- While a problem stands the message is shown under the files and **Submit** is disabled; removing the files that cause it clears it. Only the first problem is named. With nothing chosen the line "Add a photo or a PDF" is printed beside the disabled button.
- The server's answer is shown in the drawer when it refuses (an Alert; the files stay chosen): `ALREADY_REVIEWED` ("The teacher has already reviewed this homework."), `SUBMISSION_NOT_ALLOWED`, `HOMEWORK_WITHDRAWN`, `YEAR_CLOSED`, `FILE_INVALID`, `ATTACHMENT_LIMIT`, a network error ("Something went wrong. Please try again.").
- **Submit** sends `{ studentId, files: [{ name, size, kind }], clientRequestId }`. The request id is made once when the drawer opens and made again only after the server refused, so a double tap sends one submission.
- A submission after the due date is accepted and marked **Late** by the server (the notice above says so first).
- A submission is never deleted; a second one while **Submitted** replaces the files (HW12).

## States to build
Opened empty (Submit disabled with the line "Add a photo or a PDF"); files chosen; too many; wrong type; too large; mixed; submitting; success (the server's message in a toast: "Photo uploaded. The teacher will review it."; drawer closes; the card refreshes); server refusal; redo, resubmit and late notices; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
**Submit** is disabled while nothing is chosen or a problem stands, with the reason printed beside it (nothing chosen) or under the files (a problem). Nothing else is locked.

## Responsive
375: the drawer fills the width, the file rows wrap their names, **Choose** and both footer buttons are full width and at least 44 px high. 768 and wider: the drawer is 480 wide on the right. No horizontal scroll.

## Accessibility
Focus goes into the drawer and returns to the button that opened it (the drawer's own behaviour); the file input is a real input behind a button; each Remove button names its file; errors use `role="alert"` and are tied to the files control by `aria-describedby`.

## Downstream
Writes the submission (files by name and size, late flag, who sent it, the guardian). The teacher's detail page (b3) and review drawer (b4) and the Coordinator overview read it; the teacher's review sends the remark back to b6.

## Role differences
Parent only. A parent who is not a guardian of the child gets the server's refusal (`NOT_ALLOWED`).

## Exact copy
- Submit work · Photos or PDF · Choose photos or a PDF · Add more · Remove {name}
- Up to 5 photos or 1 PDF, 10 MB each. · The demo keeps the file names, not the pictures.
- The due date has passed. Your work will be marked late.
- Uploading again replaces the files you sent. The teacher still keeps the earlier ones.
- Add a photo or a PDF · Upload up to 5 photos. · Upload one PDF. · Upload photos or one PDF, not both.
- Photos (JPG, PNG) and PDFs up to 10 MB are allowed · Photos and PDFs up to 10 MB are allowed
- Photo uploaded. The teacher will review it. · Cancel · Submit
