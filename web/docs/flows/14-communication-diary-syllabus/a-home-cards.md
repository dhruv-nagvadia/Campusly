# A. Home cards for circulars and notices

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (section 11, Home cards paragraph; section 7 delivery trouble; R30, R32) | Part: **14a-1** | Surface: responsive web (cards on Home, under the Substitutions and Leave cards). Same pattern as `b8-home-cards.md`. The Parent Home card belongs to the parent pages and is not built here.

All cards read one call, `getCommunicationHome` (`waitingForApproval`, `unreadPercent`, `couldNotDeliver`, `myAwaiting`, `unreadNotices`, `credits`). It refreshes after a send, an approval decision, a read of a notice and Run due steps now, because those calls invalidate the same tags.

## Cards by role
| Role | Card | Content | Link |
|---|---|---|---|
| Principal | **Circulars** | Tile **Circulars waiting** (waiting for approval); tile **Unread rate** (a dash when the server sends none); tile **Could not deliver** | Circulars waiting opens Approvals (when above 0); Unread rate opens Circulars; Could not deliver opens the list |
| Vice Principal, Coordinator, Section Head | **Circulars** | Only when `waitingForApproval` is above 0: tile **Circulars waiting** | Approvals |
| Administrative Officer | **Could not deliver** | Tile with the number of families; the line "Check their mobile numbers." ("Every family can be reached." at 0) | The list (a5) |
| Principal, Administrative Officer | **Message credits** (its own card, when the server sends a balance) | "{n} credits left" and the button **Run due steps now** | Run due steps now calls `runDueSteps` and shows its message in a toast |
| Teacher | **Awaiting approval** | "{n} of your circulars waiting for approval." Only when above 0 | Class circulars |
| every school role except Parent and Student | **Notices ({n})** | "{n} unread notices." Only when above 0; for the plain Staff role the card is always shown ("No unread notices.") | Notices (a8) |

Roles that normally have a card see a skeleton while loading and one small line "Circulars could not be loaded." with **Try again** on an error. Any other role draws nothing until the server says there is something. A card never blocks the rest of Home.

## Rules
- The tile **Unread rate** shows what the server sends in `unreadPercent` as a whole percent with a % sign ("23%"); a dash with the text "Nothing to measure yet" when it is null.
- **Run due steps now** is shown only to the Administrative Officer and the Principal. There is no clock in the demo, so the button is the way to release the WhatsApp, SMS and reminder steps; when nothing is due the server says "Nothing is due." in the toast.
- A credits figure of 0 or the server's `low` state is not known to this card (only the balance is sent), so the card shows the balance and nothing about "Low"; the Low state is on the rules page (a4).
- No card is added to the Setup checklist.

## States to build
Loading, error with Try again, nothing to show (the card is omitted), button busy while the steps run, success toast (the server's message: "Released 3 steps: 214 WhatsApp, 12 SMS." or "Nothing is due."), failure alert with Try again, Light and Dark, 375 / 768 / 1440 / 1920.

## Responsive
Tiles are one column on a phone and sit in a row from 640; the credits row stacks its button under the text on a phone.

## Accessibility
Tiles are a labelled list; a tile that is a link names its target ("3 circulars waiting. Open approvals"); the credits button names what it does.

## Exact copy
- Circulars · Circulars waiting · Unread rate · Could not deliver · Message credits · Awaiting approval · Notices ({n})
- Check their mobile numbers. · Nothing to measure yet · No unread notices.
- {n} credits left · Run due steps now
- Circulars could not be loaded. · Try again
