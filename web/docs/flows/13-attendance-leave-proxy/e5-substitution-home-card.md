# E5. Substitutions on Home (card)

Flow folder: `13-attendance-leave-proxy` | Brief: `0-requirements-staff-leave-proxy.md` (section 11 "Home tiles (26)", 4F R57) | Part: **13e** | Surface: responsive web (one card on Home, after the staff attendance card).

## Who sees it
- **Principal, Vice Principal, Coordinator, Section Head, Administrative Officer** (and a Trustee, read only, when Home is a school view): the tiles **Away today**, **Still open** and, when above 0, a line about periods that start soon. These are the roles the server gives `chart` to.
- **Anyone with a proxy today** (usually a Teacher): the strip **Your proxies today** with the number and the next period. The server gives `mine` to a person with a staff record; the card draws the strip only when the number is above 0.
- One person can have both (a Coordinator who is asked to cover): both parts sit in one card.
- Everyone else, and a day with nothing to say (nobody away and nothing open for a manager, no proxy for a teacher): **nothing is drawn**, no empty box.

## Data
`GET /schools/:id/substitutions/home` (`SubHomeDto`): `chart` (`away`, `open`, `openSoon`) or null, `mine` (`today`, `next` with `timeText`, `divisionLabel`, `absentName`) or null, `can`. Asked only in a school workspace for a role that is not parent or student. It shares the `Substitutions` cache with the board and My proxies, so an assignment or a "cannot take" refreshes the card.

## Card
- Title **Substitutions today** for a manager, **Your proxies today** for a teacher with no chart part. With both parts the title is **Substitutions today** and the strip has its own sub-heading.
- Manager part: three tiles in a grid: **Away today** (teachers away), **Still open** (periods with no cover), **Starting soon** (open periods that begin within the alert time). **Still open** is a link to the board when above 0 and the person may open the board; the others are figures. Under the tiles, when `openSoon` is above 0: "N periods start soon and have nobody to take them." as a warning line (text with an icon, not colour alone).
- Button **Open substitutions** to `/schools/:schoolId/substitutions` (only when the person may open the board: `can.manage` or `can.log`).
- Teacher part: "You have 2 proxies today." and "Next: 10:20 to 11:00, 7-A, for Isha Menon." (or "That was the last one for today." when none is left). Button **Open my proxies** to `/schools/:schoolId/substitutions/mine` (only when `can.mine`).

## States
- Loading: a skeleton card, drawn only for the roles that normally have something (Teacher, Principal, Vice Principal, Coordinator, Section Head, Administrative Officer). Other roles draw nothing while loading.
- Failure: for the same roles, one small line "Substitutions could not be loaded." with **Try again**. It never blocks the rest of Home. Other roles draw nothing.
- Nothing to show: the card renders nothing.
- 375 / 768 / 1440 / 1920, Dark.

## Rules
The card never decides anything: it shows the server's figures and links. It does not repeat the board's lists.

## Access
The server gives `chart` only to the roles that run the chart (and a read-only view to a Trustee); `mine` only to a person with a staff record. A parent or student is never asked.

## Responsive
375: tiles in one column (three short tiles), buttons full width at 44 px. 640: tiles in three columns, buttons side by side. 1024 and 1536: the card shares the Home grid width and nothing stretches past the content maximum.

## Accessibility
The card is a section with its heading; the tile link names what it opens ("Still open: 3 periods. Open substitutions"); the warning line is plain text with an icon marked `aria-hidden`; buttons have visible names.

## What it creates
Nothing.

## Exact copy
- Substitutions today · Your proxies today · Away today · Still open · Starting soon
- N periods start soon and have nobody to take them.
- You have N proxies today. · Next: 10:20 to 11:00, 7-A, for Isha Menon. · That was the last one for today.
- Open substitutions · Open my proxies · Substitutions could not be loaded. · Try again
