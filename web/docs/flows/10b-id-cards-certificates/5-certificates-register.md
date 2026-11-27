# 5. Certificates register

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office Staff (issue), Principal

## Purpose
Search every certificate ever issued and issue a new one.

## Entry and exit
- Comes from: sidebar Students > Certificates
- Goes to: 6 Issue certificate, 7 Certificate view, Export

## Fields and content
- Four counts: Bonafide, Character, Study, Date of birth (not counting cancelled)
- Search: serial number, student name or purpose
- "N awaiting the Principal's signature"
- Table: Serial no., Type, Student (+ admission no.), Purpose, Language, Date, Status (Awaiting signature / Issued / Cancelled), View
- Buttons: Issue certificate, Export (date range, Excel or PDF)

## Rules and validation
- Series BON, CHR, STU, DOB per branch, type and calendar year
- Cancelled stays in the list
- Export for the selected dates

## States to draw
Default, Empty (no certificates), Search no results, Filter Awaiting signature, Export dialog.

## Locked fields
- None.

## Exact copy
- Certificates
- Issue certificate
- Search number, student or purpose
- No certificates yet
- No certificate matches your search

## Components
Page header, KPI tile, table toolbar, table, badge, empty state, modal (Form), button.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
