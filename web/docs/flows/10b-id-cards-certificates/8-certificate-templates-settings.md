# 8. Certificate templates and settings

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal (edit), Administrative Officer (view)

## Purpose
Edit the wording of each certificate and set signing authority, signature image, letterhead default and charges.

## Entry and exit
- Comes from: 5 Register (Templates), sidebar
- Goes to: 5

## Fields and content
- Tab Templates: type and language select, title, body editor with merge fields (student name, son or daughter of, guardian, class and division, academic year, date of birth in figures and words, admission number, purpose), version list, Save
- Tab Settings: Signing authority (Principal or named Vice Principal), Principal signature image, Print on letterhead default, Charge for certificates and duplicate ID cards (switch, off by default, amounts per type and for duplicate card), note "Series by calendar year"

## Rules and validation
- Mandatory merge fields: student name, admission number
- Saving a template creates a new version; issued certificates are unchanged
- Signature image PNG or JPG up to 1 MB
- Changes logged

## States to draw
Templates default, Template error (missing mandatory field), Settings default, Charge on, View only (Officer).

## Locked fields
- Editor and settings: Disabled for Administrative Officer: "Only the Principal can change certificate wording and settings."

## Exact copy
- Certificate templates
- Templates
- Settings
- Signing authority
- Print on letterhead
- Charge for certificates and duplicate cards
- Template saved

## Components
Tabs, select, text editor, chips (merge fields), switch, file upload, text field, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
