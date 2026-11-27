# 3. Choose a workspace

Flow folder: `1-login-and-access` | Role: Anyone with 2+ roles | SRS: SRS Phase 1, FL-01-01, FL-01-02, US-01-03

## Purpose
A person with several active roles picks the organization, school and role to work in. The same list is used from the profile menu to switch without OTP.

## Entry and exit
- Comes from: 2 Enter OTP; profile menu
- Goes to: Role home (Platform console, Trust home, School home, Teacher Today, Parent home)

## Fields and content
- Cards: organization name, school name (if school scope), role, scope, last used
- Search (when more than 6)
- Sign out link

## Rules and validation
- Only active role assignments inside their start and end dates
- One role skips this screen
- A suspended organization shows a disabled card with the reason

## States to draw
Default (2 cards, matches the demo cast, decided 2026-10-16), single card, many cards with search, one suspended, none, opening (picked card shows a spinner and "Opening Demo School Bopal"; continues on the chosen role's page, see `docs/reference/consistency-audit-flows-1-10b.md` section 5).

## Exact copy
- Empty: "This person has no active workspace"

## Components
Workspace card (list item), search input, avatar, button.

## Research notes
Slack/Notion style switcher; remember the last used workspace and list it first.
