# 1. ID card designer

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer (edit), Principal (edit), Class Teacher (read only)

## Purpose
Design the ID card of the branch once: layout, colour, details shown, with a live preview of front and back.

## Entry and exit
- Comes from: sidebar Students > ID cards
- Goes to: 2 Print sheet, 3 Vendor export

## Fields and content
- Preview card pair (front and back) for a sample student
- Design panel: Design name, Layout (Vertical / Horizontal), Colour (5 presets + own hex), Logo (default school logo, Replace), Card size (CR80 / Custom width and height mm), Show on card (Photo, Blood group, Date of birth, Emergency contact, Address, Bus route, QR code, Principal signature), Applies to classes
- Always shown (not switchable): school name, city, academic year, student name, class and division, roll number, admission number
- Back: "If found, please return to" + address and phone; "Valid for <year>. Non-transferable."
- Buttons: Save design, Add design for classes, Open print sheet

## Rules and validation
- Logo PNG or JPG up to 1 MB; custom size 40 to 120 mm
- Bus route is empty until transport exists: tick allowed, line left out
- A second design must name a class range that no other design covers
- Save writes to the activity log

## States to draw
Default (vertical), Horizontal, View only (all controls Disabled with reason), Logo error, Saved toast, Second design (pre-primary).

## Locked fields
- Design controls: Disabled when the user may not edit student data for the branch ("You can view the card design. Ask the Principal or Administrative Officer to change it.")

## Exact copy
- ID cards
- Design
- Show on card
- Preview
- Use a PNG or JPG up to 1 MB
- ID card design saved

## Components
Page header, Card preview (demo), segmented control, colour swatch, checkbox, select, file upload, button, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
