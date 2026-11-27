# 8. Staff profile

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 6 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
One person: details, job, documents and access in tabs.

## Entry and exit
- Comes from: 6, My profile link
- Goes to: 7 Edit, 9 Documents, 11 status actions

## Fields and content
- Header: avatar, name, code, designation, department, status badge, actions Edit, Mark as On notice, Mark as Left, Resend invite
- Tabs: Details, Job, Documents, Access
- Details: contact and address, PAN and Aadhaar masked with Show for HR
- Job: manager (from designation), employment, subjects, period limit per school

## Rules and validation
- Left record is read-only with Reinstate for 7 days
- Show on PAN logs the view
- Vice Principal and Coordinator see no documents

## States to draw
Active, On notice, Left (read-only), View only.

## Locked fields
- Left: all fields Disabled with reason: Left on 12 Oct 2026. Read-only record

## Exact copy
- Reinstate possible until 19 Oct 2026

## Components
App shell, page header, tabs, card, key-value row, badge, avatar, button, alert.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
