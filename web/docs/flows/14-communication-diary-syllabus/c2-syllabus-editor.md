# C2. Syllabus editor

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 3.2 to 3.7, 4 R2 to R5 and R9, 11 screen c2, 18) | Part: **14c-1** | Surface: responsive web. Route `/schools/:schoolId/syllabus/planner/:classId/:subjectId?stream=` (opened from c1, and from the class Subjects link of Flow 6).

Who sees it: the same roles as c1. Coordinator and Section Head inside their scope, Vice Principal and Principal everywhere; read only for a Trustee and for a leader outside the scope ("This class is outside your section."), and for every role in a closed year ("This year is closed.").

## Purpose
Build the units, chapters, topics and learning outcomes of one class and subject, publish them to every division, and change a Published syllabus later with a reason that is kept in the change log.

## Entry and exit
The page first asks `GET /slot` for the class, stream and subject. No syllabus yet: an empty state with **Start a syllabus** (the c3 modal of c1). Exit: breadcrumb "Syllabus planner", or after **Delete draft**. Leaving with unsaved changes asks "Leave without saving?".

## Content
- Header: breadcrumb (Syllabus planner, "Class 7 Mathematics"), title "Mathematics, Class 7", subtitle with year, status chip (Draft or Published), "Version 3" for Published, and the source ("Imported from maths-7.xlsx"). Stream is shown in brackets for Classes 11 and 12.
- Actions (right): **Publish** (Draft), **Edit published syllabus** (Published), **Import into this draft** and **Delete draft** (Draft). All disabled with the reason line when the person may not.
- Alerts: `readOnlyReason`; for a Draft "Teachers do not see this until you publish."; for a Published one "Teachers see this syllabus. Every change needs a reason and is written to the change log."; the last result of a change ("Changes saved. 4 teachers told.") and, if any, "The order changed in 7-B. Please check the planned dates."
- **Totals row**: Units, Chapters, Topics, Outcomes, Planned periods (derived from the tree on screen; for a Published syllabus the server's totals).
- Two tabs: **Structure** and **Change log** (with the count).

### Structure tab
A tree. Each **unit** is a card with a collapse button (all units start collapsed on a phone, expanded on wider screens; **Expand all** and **Collapse all** above the tree). A unit has a name (up to 120), an optional term (the year's terms), Move up and Move down, and **Remove unit** (Draft only; a unit with chapters asks first).
Inside a unit, **chapters** in order. A chapter row shows the running number and "Unit 2, Chapter 3", the name, **Planned periods** (1 to 99; a Draft may leave it blank), Move up, Move down, and **Drop chapter** (Published) or **Remove chapter** (Draft). A chapter has an expand button that shows:
- **Topics**: name boxes with Move up, Move down, **Drop topic** or **Remove topic**, and **Add topic**. A chapter with no topic counts as one topic with the chapter's own name (the helper says so).
- **Learning outcomes**: each with an optional code (blank gets LO-1, LO-2, ...), the text (up to 300), the topics it is linked to (ticks of the chapter's topics) and **Remove outcome**; **Add outcome**.
**Add chapter** sits under the chapters of each unit and **Add unit** under the tree. Move buttons are real buttons (keyboard and phone), not drag only.
Counters beside the buttons show the limits ("12 of 150 chapters"). A chapter, topic or outcome that is not saved yet carries the tag **New**.
**Dropped chapters** of a Published syllabus are shown in a separate section "Dropped chapters" (name, unit, reason, who and when), read only.
**Suggest periods** (Draft): a small box "Yearly periods for this subject" with a number; **Suggest** gives every chapter that has no periods an equal share (rounded, at least 1) and says how many were filled; nothing is saved until Save draft. (The server holds no yearly figure, so the person types it; open point 1.)

### Draft: save and publish
- The Draft is edited on the page and **Save draft** sends the whole tree (`PUT /structure`, ids kept). Save is enabled when something changed; **Discard changes** reloads the saved tree.
- **Publish** is disabled while there are unsaved changes ("Save your changes first.") and while the server lists problems; the **Publish checklist** card shows `publishProblems` as lines with links ("3 chapters have no planned periods": each chapter name jumps to its row and expands it). A clean Draft shows "Ready to publish." The Publish modal names the effect: "Every division of Class 7 gets this syllabus. The teachers of Mathematics are told to set planned dates." The result toast says "Syllabus published. 6 teachers told." and a line lists divisions with no teacher ("7-B has no teacher allotted. It is published anyway.").
- **Delete draft** opens a confirmation that names the object: "Delete the Draft syllabus of Class 7 Mathematics? Its 12 chapters are removed. This cannot be undone."

### Published: reasoned changes
**Edit published syllabus** switches the same tree to edit mode (a banner "You are editing a published syllabus. Nothing is saved until you press Save changes."). Allowed: rename, move within the same unit, change periods, add chapter (at the end of a unit that is already saved), add topic (at the end), edit outcomes, **drop** a chapter or topic (never delete), add a unit (its chapters can be added after the first save, open point 2). **Save changes** opens the reason modal: the list of what changes in words, a **Reason** box (10 to 200 characters, counter) and **Save changes**. One reason covers the whole batch. When a dropped chapter has progress in divisions (`divisionsWithProgress`), the modal says "3 divisions have completed this chapter. It will be marked Dropped and kept in the history." and the save needs the second confirmation (`CONFIRM_REQUIRED`). **Cancel editing** discards the batch.

### Change log tab
Newest first: version, kind in words ("Dropped chapter"), detail, reason, who, when, and "3 divisions had progress" when above 0. Draft steps show no reason. Empty: "No changes yet."

## Rules and validation
Checked on the page before sending and again by the server (`fields` such as `units.0.chapters.2.name` land on the right box and that row opens): names 1 to 120 characters, trimmed, not repeated inside the same parent (units in the syllabus, chapters in the unit, topics in the chapter); periods a whole number 1 to 99; outcome text required up to 300; outcome code up to 20 and unique in the chapter; limits 30 units, 150 chapters, 30 topics per chapter, 20 outcomes per chapter (from `limits`); reason 10 to 200. A name made of spaces is "required". Term is one of the year's terms. A Published syllabus is never deleted. Closed year: every control disabled with the reason.

## States to build
Loading skeleton; error with Try again; slot with no syllabus (start); Draft (empty tree with "Add the first unit", filled tree, dirty, saving, saved, validation messages, server field errors, leave guard); publish checklist (problems, ready, publishing, published); Published (read, edit mode, reason modal, drop warning, confirm, saving, saved, `SYLLABUS_PUBLISHED` after a stale page: "This syllabus was published meanwhile. Reload to see it." with Reload); read only (outside scope, closed year, Trustee) with the reason; change log (loading with the page, empty); Light and Dark; 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal, Vice Principal | everything | edit Draft, publish, delete Draft, change Published |
| Coordinator, Section Head | classes in scope | the same, inside the scope; outside: read only with the reason |
| Trustee | the tree and the log | read only |
| others | the server's refusal | nothing |
Buttons the person may not use are disabled with the server's `readOnlyReason`, never silently hidden (Publish, Edit published, Delete).

## Responsive
Phone: one column; the totals are a two-column grid; a chapter row stacks name, periods and buttons (each button at least 44 px); the actions of the header stack full width. From 640 the totals show five across, a chapter row puts name and periods side by side. From 1024 the expanded part shows Topics and Outcomes in two columns. The tree never makes the page scroll sideways; long names wrap.

## Accessibility
Every box has a visible or screen-reader label that names its row ("Chapter 3 name"); every icon button has a label that names the item ("Move Fractions up"); collapse buttons carry `aria-expanded` and `aria-controls`; the New tag, the Dropped section and the status chips use words; errors are `role="alert"` and focus goes to the first box with an error; the reason box shows its limit as text.

## Downstream
Published structure is what the planned dates (c6), progress (14c-2), lesson plans (14c-3), exams (Flow 15) and Home cards read. Learning outcomes are the list exams will link marks to.

## Exact copy
- Teachers do not see this until you publish. · Save your changes first. · Ready to publish.
- You are editing a published syllabus. Nothing is saved until you press Save changes.
- 3 divisions have completed this chapter. It will be marked Dropped and kept in the history.
- Reason for this change · Enter 10 to 200 characters.
- Delete the Draft syllabus of Class 7 Mathematics? Its 12 chapters are removed. This cannot be undone.
- No changes yet. · Dropped chapters · New
- Leave without saving? Your changes to this syllabus are not saved.

## Open points for the owner
1. Suggest periods needs the subject's yearly periods; the contract has none, so the page asks for the number.
2. A chapter cannot be added to a unit that is added in the same batch (the contract's `add_chapter` needs an existing unit id). The page asks the person to save the new unit first.
