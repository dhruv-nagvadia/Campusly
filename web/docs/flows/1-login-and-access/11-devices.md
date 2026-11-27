# 11. Devices

Flow folder: `1-login-and-access` | Role: All signed-in users | SRS: SRS Phase 1, FL-01-01, US-01-04, FL-01-03

## Purpose
See where the account is signed in and end sessions.

## Entry and exit
- Comes from: Profile menu
- Goes to: 12 Session expired

## Fields and content
- Rows: device name, platform, city, first seen, last active, current device tag, Sign out
- Log out everywhere button

## Rules and validation
- Log out everywhere ends other sessions within 1 minute
- Confirm modal for both actions

## States to draw
Default, one device, many, confirm sign out, confirm log out everywhere, success toast, new-device alert SMS preview.

## Exact copy
- New device SMS: "Your account was used on a new device (<device>, <city>) at <time>. If this was not you, open Devices and log out everywhere."

## Components
Table row (C1), confirm modal (C6), badge, toast.

## Research notes
Show city, not IP address.
