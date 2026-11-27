# E6. On duty entries (drawer)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3g, 4F R48, R54, R55, 11 screen 22, 12) | Part: **13e** | Surface: responsive web (right-side drawer on the board; full width on a phone).

Role: **Principal, Vice Principal, Coordinator, Section Head, Administrative Officer** add and remove entries (`can.onDuty` and `can.manage` on the board). **HR Executive and Trustee** may read the list; for them the form is shown disabled with the reason. Opened from the board button **On duty**; the drawer gets `canChange` from the board.

Route: none of its own. It opens over the board (`/schools/:schoolId/substitutions`) and closes back to it.

## Purpose
Mark a teacher as on duty (exam duty, training, a trip, a meeting) for some days, for the whole day or chosen periods, without an approval. The teacher's periods in that time become replacement needs on the board, and the teacher counts as present.

## Fields and content
- Title **On duty entries**, subtitle "A teacher on duty is not in class. Their periods then need cover."
- When the person cannot change entries: a banner with the reason (the server's `readOnlyReason`, else "Only the people who run the substitution chart can add or remove On duty entries."), the form below is shown disabled, and Remove is not drawn.
- **Current and coming entries** (list, newest first; from the server): for each entry the person (name and code), the kind as a chip, the dates ("22 Oct to 24 Oct 2026"), the periods ("Whole day" or "P3, P4"), the reason, "Added by Kiran Desai", and **Remove** (only when the person may change and the entry has not ended). **Remove** shows a confirm inside the card: "Remove this entry? Isha Menon is no longer on duty on these days. Proxies given because of it are removed and the substitutes are told." with **Yes, remove** and **Keep**.
- **Ended in the last 30 days**: the entries that have ended, as plain lines with no Remove. A note: "Ended entries stay in the record."
- **Add an entry** (form):
  - **Teacher** (required): the teachers the server lists (name and code), with a placeholder "Choose a teacher".
  - **From** and **To** (required; dates; first day is today; To not before From); a helper "An entry can cover up to 60 days."; From starts as the day on the board.
  - **Time**: **All day** or **Chosen periods**. With chosen periods a group of tick boxes appears, one per period label the school uses (P1 to P8, Z1 and so on, from the server); at least one must be ticked.
  - **Kind** (required): Exam duty, Training, Field trip, Meeting, Other.
  - **Reason** (required): 5 to 200 characters, with a live count ("5 to 200 characters (0 written)").
- Footer: **Close** and **Add On duty entry**.

## Rules
- No approval: the person entering decides and it is logged (the same rule as Flow 7 allocation). The new entry is a source of absence ("On duty") on the board straight away (R48).
- Only a teaching staff member can be picked. A person already on **approved full-day leave** on any of the days cannot be added ("Isha Menon is already on approved leave on 22 Oct 2026."). An entry that overlaps an existing one for the same person ("already has an On duty entry for these days.") is refused. Both answers show on the Teacher field.
- The start day cannot be in the past. A closed academic year or a locked month refuses the entry with a message at the top of the form.
- Removing an entry removes its substitutions at once and tells the substitutes (R54). An entry that has ended cannot be removed.
- A change refreshes the list and the board (tag `Substitutions`).

## States to build
Loading skeleton for the list and the form's choices; error with **Try again** (the whole drawer cannot work without the list, so the form is not drawn); empty list ("No On duty entries right now."); read-only banner with the form disabled; field errors from the zod schema and from the server `fields` (teacher, from, to, periods, kind, reason) with focus on the first error; form error with **Try again**; adding (button loading, drawer locked); removing (the card's buttons loading); remove confirm; success toasts ("On duty entry added for Isha Menon." and the server message for a removal); after an add the form keeps the dates and clears the teacher, periods and reason so the next entry is quick; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
For a reader (HR, Trustee) every control of the form is disabled and the banner says why; **Add On duty entry** is disabled. While an entry is being added the form is disabled. An ended entry has no Remove (the line "Ended entries stay in the record." explains).

## Responsive
Drawer is full width on a phone and 480 px from 640. 375: From and To stacked, tick boxes in one column with 44 px rows, footer buttons full width. 640 and up: From and To side by side, tick boxes in two columns. No horizontal scroll inside the drawer.

## Accessibility
Drawer has a title and traps focus, closes on Esc (not while adding), returns focus to the board button. Each Remove names the person and the dates ("Remove On duty entry for Isha Menon, 22 Oct to 24 Oct"). The tick boxes sit in a fieldset with the legend "Periods". Status and kind are words. Errors use `role="alert"`; focus goes to the first field with an error.

## Downstream
An entry makes the person **On duty** on those days and periods: the board creates needs for those periods (R49, R55), the person is not offered as a substitute for them (R50), the staff attendance day shows On duty (R40), and the proxy log notes the source. Removing it reverses all of this.

## Exact copy
- On duty entries · A teacher on duty is not in class. Their periods then need cover.
- Current and coming entries · Ended in the last 30 days · Ended entries stay in the record. · No On duty entries right now.
- Add an entry · Teacher · Choose a teacher · From · To · An entry can cover up to 60 days. · Time · All day · Chosen periods · Periods · Kind · Reason
- Exam duty · Training · Field trip · Meeting · Other
- Add On duty entry · Close · Remove · Yes, remove · Keep
- Only the people who run the substitution chart can add or remove On duty entries.
- Pick at least one period · Start from today or a later day
