# E2. Assign or change a substitute

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (sections 3n, 4F R47, R50, R51, R52, 11 screen 20, 12) | Part: **13e** | Surface: right-side drawer opened from a period row of the board (E1).

Role: the people who run the chart for that class (see E1). The drawer is never shown to a read-only role.

Route: none. It opens over `/schools/:schoolId/substitutions` while a period is picked. Component `AssignDrawer({ schoolId, needKey, onClose })`; it is open while `needKey` (`date|divisionId|slot`) is set.

## Purpose
Pick the best free teacher for one period, with the reason for each suggestion, and keep the weekly fairness limits honest.

## Fields and content
- Title **Assign a substitute** (**Change the substitute** when someone covers the period now). Subtitle: class, subject, period and time, and "for {absent teacher}".
- A line with the limits: "A teacher can take 2 proxies a day and 4 a week."
- When someone covers now: a note "Now covered by {name}. Choosing someone else replaces them and tells both teachers." (for a fallback cover: "Now covered another way.")
- A whole-day need says "This class has no period timetable. One teacher covers the whole day and it counts as 1 proxy."
- **Teachers who can take this period**: up to 6 people from the server, one radio option each:
  - Name, designation and department. The first one that needs no override has a star and the text **Suggested**.
  - The reason in words, for example "Teaches Mathematics · Class teacher of this class · 1 period today · 0 proxies this week".
  - Warnings as text chips, for example "Would teach 4 periods in a row".
  - A person over a limit is listed after the others with a chip **Over the limit** and the server text ("Already at the weekly limit of 4").
  - "N more teachers are free but not shown." when `more` is above 0.
- **Reason for passing the limit**: shown only for a person marked over a limit (10 to 200 characters, `overrideReasonProblem`, count shown). It is logged. A clash is never overridden.
- **Not free at this time**: people who are busy in another branch, "Busy at {branch}" with the reason, never the class they teach. They cannot be picked.
- No one free: "No free teacher for this period." with "Close this and use Choose another way: merge classes, library, PE or games, or supervised study."
- Footer: **Cancel** and **Assign {name}** (**Change to {name}** when replacing). Until someone is picked, the button is disabled and the line "Pick a teacher to continue." shows. For a person over a limit it stays disabled until the reason is valid, with the line "Write a reason of 10 to 200 characters to choose {name}."
- **Replace step**: when the period is covered already, **Change to {name}** first shows "Replace {current} with {name}? Both are told." with **Replace** and **Back**. The call then carries `confirm: true`. If the server answers `CONFIRM_REPLACE` (someone else assigned meanwhile) the same step shows.

## Rules
- R50: only the server's candidates can be chosen; it re-checks at the moment of saving.
- R51: order and reasons come from the server; this drawer never re-ranks.
- R52: one call per period; no acceptance is needed from the substitute.
- Answers shown in words, with the list refreshed where the facts changed: `CANDIDATE_BUSY` "{name} is busy at that time. The list has been refreshed." (selection cleared); `OVER_LIMIT` opens the reason field with the message; `EXEMPT`, `NOT_TEACHER`, `ALREADY_ASSIGNED`, `NOT_AWAY` as the server's message in a note (for `NOT_AWAY`: "This period does not need cover any more." and only **Close**); `MONTH_LOCKED` "This month is closed. Ask HR to reopen it." and the button stays disabled.

## States to build
Loading skeleton; error with **Try again**; empty (no free teacher); candidates; over-limit selected with reason; replace step; submitting (button loading, drawer locked); each error code above; success toast with the server's message (for example "Anjali Mehta will take 7-A P3.") and the drawer closes; 375 / 768 / 1440 / 1920, Dark.

## Locked fields
Everything in the drawer is editable until sending. While sending, every control is disabled. The period, date and absent teacher are fixed and shown in the title and subtitle.

## Responsive
The drawer is full width on a phone and 480 px wide from 640 px. Options stack in one column; the reason and the star never overflow (text wraps). Buttons are 44 px tall on a phone.

## Accessibility
The drawer is a dialog named by its title; the options are a radio group with the legend "Teachers who can take this period" and each radio is named by the person; the star is decorative and the word **Suggested** carries the meaning; error notes are announced; the reason field names the person ("Reason for passing the limit, {name}"); focus returns to the row button that opened the drawer.

## Downstream
The saved row feeds the board, the proxy counts ("3 of 4"), the log and the allowance rate (frozen at assigning), the printed sheet, the notice to the substitute and, when someone was replaced, to the removed teacher.

## Exact copy
- Assign a substitute · Change the substitute · Teachers who can take this period · Suggested · Over the limit
- Reason for passing the limit · Not free at this time · Busy at {branch}
- No free teacher for this period. · Pick a teacher to continue.
- Assign {name} · Change to {name} · Replace · Back · Cancel
- This month is closed. Ask HR to reopen it. · Try again
