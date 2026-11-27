# 1. Departments and designations

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 5 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
One place to see the 14 departments and their designations, switch departments on or off, and open the editors. Trust-level departments are listed with a Trust label.

## Entry and exit
- Comes from: sidebar Staff > Departments; checklist step Departments (flow 8)
- Goes to: 2 Add or rename department, 3 Add or edit designation, 4 Reporting lines, 5 Set head of department

## Fields and content
- Page header: title Departments and designations, buttons Reporting lines, Add department
- Left list: department name, head (or Not set), staff count, In use switch, Trust badge where shared
- Right table for the selected department: Designation, Level, Reports to, Default access role, App login, Police verification, Staff count, Actions
- Button Add designation

## Rules and validation
- Department with active staff cannot be switched off (message in drawer or inline)
- Template departments: rename or switch off only; custom: delete only when empty
- Trust departments are read-only here for school users

## States to draw
Default (Academic selected), Hostel off for a Day school, View only (all actions disabled), Trust department selected (read-only), no designations.

## Locked fields
- View only and Trust departments: controls Disabled, reason: Managed by the Trust
- Hostel switch off for Day school with reason: Not needed for a day school

## Exact copy
- Not set (head)
- Move or mark as left the 4 active staff in this department first

## Components
App shell, page header, list rows, switch, table, table row, badge, button, alert, empty state.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
