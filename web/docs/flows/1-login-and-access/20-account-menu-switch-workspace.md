# 20. Account menu and Switch workspace

Flow folder: `1-login-and-access` | Role: Anyone signed in on the web | SRS: SRS Phase 1, US-01-03, US-01-04, FL-01-02 | Artifact: Release 8 `menuView()` (user menu with Switch workspace list and Sign out)

## Purpose
The menu that opens from the person's name at the bottom of the sidebar (and the top-bar avatar). It switches workspace without a new OTP, opens the person's own profile and devices, and signs out. It exists on every web shell, once per role page (the sidebar behind it changes with the role).

## Entry and exit
- Comes from: user block in the sidebar footer on any shell
- Goes to: another workspace's landing (opens that role's page), 11 Devices, My profile, 1 Sign in (after Sign out)

## Fields and content
- Header: person name, mobile (last 4 digits visible)
- Section "Switch workspace": one row per active workspace: avatar initials, organization or school name, role and level; the current one has a check and is not clickable
- Section "Account": My profile, Devices
- Sign out (this device only)

## Rules and validation
- Only active assignments inside their dates are listed (BR-01-08); suspended organization row is disabled with "Access paused" (screen 4)
- One workspace only: the "Switch workspace" section is hidden
- Switching writes a security event and remembers the last used workspace (US-01-03)
- Sign out ends this session only; "Log out everywhere" is on Devices (screen 11)
- The Release 8 demo items "Sign out (try another person)" and "Reset demo data" are demo-only and are not drawn

## States to draw
Default (2 workspaces, one current; decided 2026-10-16 to match the demo cast), single workspace (no switch section).

## Exact copy
- "Switch workspace", "Account", "My profile", "Devices", "Sign out"
- Paused row hint: "Access paused"

## Components
Menu (popover), list item with avatar, divider, badge (Current), the role's sidebar.

## Role pages
Drawn on the page of each role that has a Home (Principal, Trustee, Counsellor, Receptionist; Officer on page 9): same menu, own sidebar and own workspace list.

## Research notes
Slack and Notion style switcher; the last used workspace is the one the next sign-in opens (screen 3).
