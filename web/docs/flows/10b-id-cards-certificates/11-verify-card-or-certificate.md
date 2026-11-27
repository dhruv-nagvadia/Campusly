# 11. Verify a card or certificate (public)

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: public mobile web (390 x 844), no sidebar

Role: Anyone with the paper; no sign-in

## Purpose
Check by QR or by typing the 6-character code that the document is genuine.

## Entry and exit
- Comes from: QR on a card or certificate
- Goes to: none

## Fields and content
- School name and logo, "Check a document"
- Code field (6 characters) + Check
- Results: Genuine / Valid (school name, document type, serial number, date of issue, student first name and class), Cancelled (date), This card has been replaced (date), Not valid (reason), No certificate found
- Never shows address, mobile or date of birth

## Rules and validation
- More than 20 wrong codes from one device in an hour: "Try again later"
- Card scan outside school shows school name, student first name, class and Valid or Not valid only

## States to draw
Default, Genuine certificate, Valid card, Cancelled, Card replaced, Not valid (left school), Not found, Too many tries.

## Locked fields
- None.

## Exact copy
- Check a document
- Genuine
- Cancelled
- This card has been replaced
- No certificate found. This document may not be genuine.
- Too many tries. Try again later.

## Components
Mobile top bar, auth layout, text field, button, alert, badge.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
