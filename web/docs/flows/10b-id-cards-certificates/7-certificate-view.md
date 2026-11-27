# 7. Certificate view

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer (send, print), Principal (sign, cancel)

## Purpose
Read the certificate document, then send it to the parent or print it.

## Entry and exit
- Comes from: 5, 6, 9
- Goes to: 10 Cancel (Principal), 5

## Fields and content
- Document: header (school name, address, board and affiliation, UDISE), title, body from template, purpose, date, serial number, QR with verification code, "Prepared by", "Digitally signed, Principal" with signature image
- Status chip Awaiting signature / Issued / Cancelled with CANCELLED stamp
- Buttons: Send to parent, Print, Download PDF; Principal also: Sign digitally, Cancel certificate

## Rules and validation
- Unsigned certificate cannot be sent or downloaded: "Awaiting Principal's signature"
- Cancel button only for Principal
- Send logs "PDF sent to the parent app and WhatsApp"

## States to draw
Awaiting signature (Officer), Issued, Cancelled, Principal (Sign digitally and Cancel visible), Gujarati document, Print on letterhead (header space blank).

## Locked fields
- Send to parent and Download: Disabled while Awaiting signature with reason.

## Exact copy
- Awaiting Principal's signature
- Sign digitally
- Send to parent
- Cancel certificate
- CANCELLED
- PDF sent to the parent app and WhatsApp

## Components
Document preview (demo), page header, badge, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
