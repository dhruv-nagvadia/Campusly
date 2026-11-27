# B18. Student page: Notes tab

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14b-diary.md` (sections 3.4, 3.8, 4 NT7, PV8, PV9, BL2, 11 screen b18, 20 A7 and A8) | Part: **14b-II Notes to parents** | Surface: responsive web. A tab of the Flow 9 student page: `/schools/:schoolId/students/:studentId?tab=notes`.

Role: the class teacher and co-class teacher of the division, the Coordinator and Section Head in scope, the Vice Principal, the Principal and the Administrative Officer read the notes. **Every other role who can open the student page sees the tab with a card that says the notes are not for them** (the server answers 200 with `visible: false`, the words in `hiddenText`, and no note data at all). The page never works out the role. API: `getStudentNotes` (`StudentNotesDto`; `yearId` picks a year).

## Purpose
Keep every note about a child in one place on the record: the year's notes with their replies and whether a parent has seen them, the withdrawn ones marked, the behaviour points for staff who may see them, and the notes of earlier years read only.

## Entry and exit
- Comes from: the student page tab **Notes**, a row of the Coordinator notes overview (b13).
- Goes to: nowhere (the notes are shown in full here). Switching the year stays on the tab.

## Fields and content
- **Hidden card** (`visible` false): one card titled **Notes** with the text "Notes are visible to the class teacher, coordinators and the office." (the server's `hiddenText`). Nothing else is drawn, no count, no filter.
- **Year switcher** (select **Academic year**): each year of the child that has notes or enrolment, "2026-27 (current)". Choosing a Closed year loads it with the notice "This year is closed. Notes are read only." (`readOnlyReason`) and tags each note with the year.
- **Summary**: "{n} notes this year" (`count`), then the count by category as small tags ("Appreciation 2", "Behaviour 1").
- **Behaviour points** (only when `behaviourPoints` is not null): "Behaviour points this year: +1" and "Points are for staff only." Never drawn for the others, never in the Parent or Student workspace.
- **Notes**, newest first, one card each:
  - Category tag, status tag (**Waiting for check** with the request number, **Returned**, **Withdrawn**; Sent has none), the year tag for a Closed year.
  - "Written by Kavita Desai · 14 Oct 2026".
  - The text in its own script (`lang` set), line breaks kept; a voice note shows the placeholder line "Voice note · name · 0:45".
  - **Seen** line for a Sent note: "Seen by Nirav Sharma, 14 Oct 2026", "Not seen", "Informed by phone", "Could not deliver".
  - A Withdrawn note: "Withdrawn by Kavita Desai" and the reason.
  - **Replies** ("2 replies"): a list of "Nirav Sharma (parent) · 14 Oct 2026, 4:05 pm" with the text, and the same for the teacher. Names only, no phone number.

## Rules and validation
- Notes are never listed anywhere else for the student (PV8). The page only reads. No edit, no withdraw: those are on the note page for the people allowed (b10).
- Withdrawn notes stay on the record with their text (staff only); the points of a withdrawn note are not counted (the server derives them).
- Awaiting and Returned notes are shown only to staff who read them (the server decides what is in `items`).
- Nothing in this tab is printed on a transfer certificate or used for promotion (brief section 5).

## States to build
Loading; error with **Try again**; hidden card; empty (**No notes this year.**, "Notes written about {name} appear here."); list; year switching (list dims, `aria-busy`); Closed year; each note state above; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
The year switcher is disabled while it is loading. A Closed year is a notice, not a hidden tab.

## Responsive
375: one column, summary tags wrap, the select is full width, cards full width. 768: same, the select at a readable width. 1440 and 1920: one column inside the page width. No horizontal page scroll; long text and names wrap.

## Accessibility
The tab is a real tab of the student page strip; the year select has a visible label; each note is an `article` with a heading of its category and date; statuses are text; the list is a `ul` named "Notes"; the focus ring is always visible.

## Downstream
Reads the same notes the teacher, class teacher and approver see; the Coordinator overview (b13) rows link here. The behaviour log (b20, part 14b-III) uses the same points.

## Role differences
| Role | Sees |
|---|---|
| Class teacher, co-class teacher (own division), Coordinator and Section Head in scope, Vice Principal, Principal | The notes, with points when the log is on |
| Administrative Officer | The notes, read only; no points |
| Everyone else who can open the student page | The hidden card only |

## Exact copy
- Notes · Notes are visible to the class teacher, coordinators and the office.
- Academic year · {n} notes this year · Behaviour points this year: {+1} · Points are for staff only.
- This year is closed. Notes are read only. · No notes this year. · Notes written about {name} appear here.
- Seen by {name}, {date} · Not seen · Informed by phone · Could not deliver · Withdrawn by {name} · {n} replies
