# B19. Family tab: Do not send notes

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.6, 4 PV1, 8 "Separated parents", 11 screen b19, 20 A16) | Part: **14b-II Notes to parents** | Surface: responsive web. A part of each guardian card of the Flow 9 Family tab: `/schools/:schoolId/students/:studentId?tab=family`.

Role: the **Administrative Officer** and the **Principal** set and clear the flag (`can.blockNotes` of the family tab). The reason and the letter reference are sent **only** to those two roles (`guardian.notesBlock` is absent for everyone else), so the chip never shows for anyone else. API: `setNotesBlock` (`NotesBlockInputDto`, `NotesBlockResultDto`); it also refreshes the Family tab and the student.

## Purpose
Let the school stop notes about one child from reaching or being shown to one guardian (a court order or a written request of the other parent), without that guardian ever learning that the flag exists.

## Entry and exit
Part of the guardian card. No page of its own. The reason is kept on the guardian record and written to the audit log (set and cleared).

## Fields and content
- **Chip** **Do not send notes** (warning tone, text always) on the guardian card when `notesBlock` is set, with a short line "{reason}. Set by {name}, {date}." and "Letter: {ref}" when there is one.
- **Switch** **Do not send notes** (only when `canBlock`), on when the flag is set. Helper while off: "This parent will not receive or see any note about this child." When the page is read only the switch is not drawn (the Family tab already says why).
- **Switch on** opens a drawer **Do not send notes** (subtitle "{guardian} · {child}"):
  - Warning: "This parent will not receive or see any note about this child. They are not told."
  - **Reason** (required, multi-line, 5 to 200 characters, counted). Helper: "Only the Administrative Officer and the Principal can read this."
  - **Letter or order reference** (optional, up to 60 characters). Helper: "For example the court order number or the date of the parent's letter."
  - **Cancel** and **Block notes** (danger, loading while saving).
- **Switch off** opens a confirmation **Send notes to {guardian} again?** with "Notes to this parent are switched on again. They see the notes sent from now on." and **Cancel** and **Switch on notes**.

## Rules and validation
- Reason: "Write a reason of 5 to 200 characters." Letter reference: "Use at most 60 characters." The server checks the same and may send `fields.reason` and `fields.letterRef`; they show under the box and the first one takes focus. A refusal that is not about a field (`NOT_ALLOWED`) shows in a danger box in the drawer.
- Success: a toast with the server's message ("This parent will not receive or see any note about this child." / "Notes to this parent are switched on again.") and the card updates from the refreshed family tab.
- The flag blocks notes only. Whether it also blocks homework, attendance alerts and fee messages is an open question for management and a lawyer (brief Q8); the page says nothing about it.
- A blocked guardian is never told and sees nothing different in the Parent workspace except that the child's notes are gone (404).

## States to build
No flag (switch off), flag set (chip, switch on), read only (chip without the switch), drawer (empty, errors, saving), confirmation (saving, error), success toast; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
The switch is not drawn for roles without `can.blockNotes`. While a save runs, the drawer buttons and fields are disabled.

## Responsive
The drawer fills the width on a phone; its buttons stack full width. On the card the chip and the switch wrap below the details; the switch row is at least 44 px high.

## Accessibility
The switch has a visible label and its helper; the chip is text; the drawer traps focus and returns it to the switch; errors are tied to their boxes with `aria-describedby`; the focus ring is always visible.

## Role differences
| Role | Sees |
|---|---|
| Administrative Officer, Principal | Chip with reason, the switch, the drawer |
| Every other role | Nothing: no chip, no switch (the DTO carries no flag for them) |

## Exact copy
- Do not send notes · This parent will not receive or see any note about this child.
- This parent will not receive or see any note about this child. They are not told.
- Reason · Only the Administrative Officer and the Principal can read this. · Letter or order reference
- Block notes · Send notes to {name} again? · Notes to this parent are switched on again. They see the notes sent from now on. · Switch on notes
- Write a reason of 5 to 200 characters. · Use at most 60 characters.
