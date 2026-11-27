# 6. Issue certificate

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Office Staff, Principal

## Purpose
Create a certificate by choosing the student, type, language and purpose; text is filled from the record.

## Entry and exit
- Comes from: 4 Student tab, 5 Register
- Goes to: 7 Certificate view

## Fields and content
- Student (search by name or admission number; pick from list)
- Certificate type (Bonafide, Character, Study, Date of birth)
- Language (English, Gujarati)
- Purpose (up to 100)
- Print on letterhead (switch, default from settings)
- Charge line when the setting is on
- Buttons: Cancel, Issue
- Principal variant: "You are the Principal: the certificate is signed digitally when issued."

## Rules and validation
- Purpose required; student must be picked from the list; student must be Active
- Missing merge field (guardian name, Name in Gujarati) stops issue and names the field, with an inline field to fill
- Number and QR created on Issue; status Awaiting signature (Officer) or Issued (Principal)

## States to draw
Default, Errors (empty purpose, no student picked), Student left, Missing field (Name in Gujarati), Principal variant, Created toast.

## Locked fields
- Language Gujarati: Disabled with reason until Name in Gujarati is filled inline.

## Exact copy
- Issue certificate
- Enter the purpose
- Pick a student from the list
- This student has left. Use the TC flow.
- Name in Gujarati is needed for a Gujarati certificate
- <no.> created; waiting for the Principal's signature

## Components
Modal (Form), select with search, segmented control, text field, switch, banner, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
