# 5. Set head of department

Flow folder: `5-departments-and-staff` | Brief: `0-requirements.md` | SRS: Phase 5 | Surface: client web staff app (1440 x 900), with sidebar

## Purpose
Choose the head of a department.

## Entry and exit
- Comes from: 1 (head cell)
- Goes to: 1 on Save, notice sent to the person

## Fields and content
- Select: active staff of the department plus Principal, Vice Principal, Administrative Officer
- Current head and Not set option

## Rules and validation
- Becomes Not set when the head leaves; Principal is default head of Academic

## States to draw
Default, Not set, error (no eligible staff).

## Locked fields
- None

## Exact copy
- Head of department saved
- No eligible staff yet. Add staff first.

## Components
Side panel, select, alert, button.

## Research notes
Brief sections 4 to 9; SRS US-05/US-06 as listed in the brief.
