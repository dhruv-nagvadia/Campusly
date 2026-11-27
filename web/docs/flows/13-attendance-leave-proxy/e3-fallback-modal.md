# E3. Choose another way to cover a period

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3n, 3o, 4F R56, 11 screen 21, 12) | Part: **13e** | Surface: centred dialog opened from **Choose another way** on a period row of the board (E1).

Role: the people who run the chart for that class (see E1).

Route: none. It opens over `/schools/:schoolId/substitutions`. Component `FallbackModal({ schoolId, needKey, onClose })`; open while `needKey` is set.

## Purpose
When no teacher is free, cover the period without one: merge with another division, library, PE or games, or supervised study. The period counts as covered and is saved with its type.

## Fields and content
- Title **Choose another way to cover this period**; under it the class, period and time ("7-A · P3 · 10:20 to 11:00") and "These options need no substitute teacher."
- When the period is covered now, a note "Now: {cover}. Choosing an option here replaces it."
- **Options** as one radio group (legend "How will the class be covered?"), each with a name and its hint:
  - **Merge with another division**: the class joins another division of the same class that has its own teacher at this time.
  - **Library period**: the class goes to the library with a librarian or supervisor.
  - **PE or games**: the class goes to the ground with the PE teacher or a supervisor.
  - **Supervised study**: the class stays in its room under a supervisor.
  An option that cannot be chosen is disabled and its reason shows under it ("No other division of this class has a teacher at this time."). A caution shows as a note under the option ("No one is free to supervise. You can still choose this and name someone later.").
- **Merge**: a required list "Which division will take the class?" Each choice reads "7-B · teacher Rahul Shah · 38 students, 71 together". A choice above the merge limit says "above the limit of 80".
- **Library, PE or games, Supervised study**: an optional list "Who will look after the class?" with "Decide later" first, then the free people with their designation.
- **Too large** (`TOO_LARGE`): when the two divisions together are above the limit, a warning "Together that is 86 students, above the limit of 80." and a checkbox **I understand and want to merge anyway**. The button stays disabled until it is ticked. The same warning and checkbox appear if the server answers `TOO_LARGE`.
- No way at all (every option disabled, or `NO_FALLBACK`): "No other way to cover this period." with "Close this and assign a teacher, or ask the Principal." and only **Close**.
- Footer: **Cancel** and **Use this option**. Until an option (and a division for Merge) is picked the button is disabled and the line "Pick an option to continue." or "Pick the division that will take the class." shows.

## Rules
- R56: Merge needs a division of the same class with a teacher at that time; both rows then show the same teacher and room. Library, PE and Supervised study need no room or person in this demo beyond what the server lists. Early release is not built.
- Fallback rows carry no allowance (R60); a named supervisor is told but is not paid in this demo.
- The server re-checks at the moment of saving: `NO_FALLBACK` "That division cannot take this class at this time.", `CANDIDATE_BUSY` (a named supervisor became busy: the list is refreshed and the pick cleared), `NOT_AWAY`, `MONTH_LOCKED` ("This month is closed. Ask HR to reopen it.", the button stays disabled), `TOO_LARGE` as above.

## States to build
Loading skeleton; error with **Try again**; options; disabled option with reason; merge list; too-large confirm; no way at all; submitting (dialog locked, button loading); each error code above; success toast with the server's message ("7-A P3: Merged with 7-B.") and the dialog closes; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
The class, period and date are fixed. While sending, every control is disabled.

## Responsive
The dialog is capped at the dialog width and scrolls inside itself on a short phone screen; lists are one column; buttons are 44 px tall on a phone; text wraps, no horizontal scroll.

## Accessibility
A dialog named by its title; the options are a radio group with a legend; each disabled option explains itself in text next to it, not in hover text alone; the confirm checkbox is a real labelled checkbox; errors are announced; focus returns to the opening button.

## Downstream
The saved row feeds the board (covered, with its type), the proxy log, the printed sheet ("Merged with 7-B", "Library with {name}"), the notice to a named supervisor, and the register holder of the student flow for a merged division.

## Exact copy
- Choose another way to cover this period · How will the class be covered?
- Merge with another division · Library period · PE or games · Supervised study
- Which division will take the class? · Who will look after the class? · Decide later
- I understand and want to merge anyway
- No other way to cover this period. · Pick an option to continue.
- Use this option · Cancel · Close · Try again
