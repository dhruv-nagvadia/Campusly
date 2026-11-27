# 5. Share enquiry link and QR

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 14 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Give parents one link and QR code for this branch.

## Entry and exit
- Comes from: 1 Enquiries board
- Goes to: nothing (modal)

## Fields and content
- Modal: branch link, QR image, Copy, Download QR, source tag field (for example hoarding) that adds a tag to the link
- Status line: admissions open or closed

## Rules and validation
- Closed admissions: "Admissions are closed: the link shows a closed message"
- Tag letters, digits and dash only

## States to draw
Default, With tag, Admissions closed.

## Locked fields
- Copy and Download: Disabled never

## Exact copy
- Share enquiry link
- Link copied
- Admissions are closed: the link shows a closed message

## Components
Modal (Form), text field, button, alert, toast.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Modal opened from the board. The link is built from the page address plus `/admission/<school code>` and, with a source tag, `?tag=<tag>`. The tag is checked (letters, digits, dash) and the link and QR follow it after a short pause. The QR picture is made in the browser by `src/lib/qr.ts` (see QC6 in the brief: tested against reference values, not yet scanned with a phone). Download QR saves an SVG file; Copy link shows the toast "Link copied". Closed admissions show the warning "Admissions are closed: the link shows a closed message" but copy and download stay enabled.
