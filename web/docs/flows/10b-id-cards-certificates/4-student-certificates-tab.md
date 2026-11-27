# 4. Student certificates tab and Reprint ID card

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer (actions), Principal (cancel and reissue)

## Purpose
See one student's certificates and ID cards, issue a certificate, reprint a card, and fill the certificate details.

## Entry and exit
- Comes from: Student profile (flow 9 screen 3, tab Corrections and certificates)
- Goes to: 6 Issue certificate, 7 Certificate view

## Fields and content
- Card Certificate details: Name in Gujarati, Name as on birth certificate (editable by Officer, audited)
- Table: certificates of this student (serial no., type, purpose, language, date, status) with View
- Table: ID cards (academic year, card code, reissue count, status Valid / Replaced / Expired)
- Buttons: Issue certificate, Reprint ID card
- Warning after an approved correction: certificates and cards carrying the old value, with Cancel and reissue (Principal)
- Modal Reprint ID card: Reason (Lost, Damaged, Details changed), charge line when the charge setting is on, Print

## Rules and validation
- Reprint marks the old QR "This card has been replaced"
- Student status not Active: Issue certificate Disabled with "This student has left. Use the TC flow."
- Reprint needs a reason

## States to draw
Default, With old-value warning, Reprint modal, Reprint modal with charge, Student left (actions Disabled).

## Locked fields
- Issue certificate: Disabled when the student status is not Active.

## Exact copy
- Certificate details
- Name in Gujarati
- Name as on birth certificate
- Issue certificate
- Reprint ID card
- Reason
- Reprint card

## Components
Tabs (flow 9 profile shell), card, key-value row, table, badge, modal (Form), select, button, banner.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
