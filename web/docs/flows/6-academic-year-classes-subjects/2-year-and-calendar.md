# 2. Academic year and calendar

Flow folder: `6-academic-year-classes-subjects` | Brief: `0-requirements.md` | SRS: Phase 7 | Surface: client web staff app (1440 x 900), School-level sidebar, role Principal

## Purpose
One year in detail: dates, terms, working days, school-day count, holidays and events, plus the status actions.

## Entry and exit
- Comes from: 1 (row)
- Goes to: 3 Edit, 4 Calendar, 5 Add holiday, 6 Add event, 8 Make current, Close, Reopen

## Fields and content
- Header: Year name, status badge, buttons Edit, Make current or Close year (by status), Reopen (trustee, closed)
- Cards: Dates, Terms (Term 1, Term 2), Working days (Mon to Sat, Saturday rule), School days in the year (count)
- Tabs: Holidays, Events. Holiday table: Date, Name, Type badge (National, State, School), Source. Buttons Load Gujarat list, Add holiday

## Rules and validation
- Closed: Add, Load, remove not shown; banner states read-only
- Reopened year keeps status with a Reopened tag
- Administrative Officer sees holidays buttons, not year actions

## States to draw
Current (Default), Upcoming, Closed (read-only), Closed and Reopened, View only.

## Locked fields
- Closed: all controls hidden, reason line: 2026-27 is closed. It is read-only.

## Exact copy
- 214 school days
- Review Gujarat list (opens a dialog of the draft list; the person unticks and accepts; changed 2026-10-17, brief section 13 item 7)
- N holidays added

## Components
App shell, page header, card, key-value row, tabs, table, badge, alert, button.

## Research notes
Brief sections 3 to 8; SRS US-07 and US-08 as listed in the brief.
