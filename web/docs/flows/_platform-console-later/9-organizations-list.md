# 9. Organizations list

Flow folder: `2-organization-onboarding` | Path: B console | Role: Platform admin | Brief: `0-requirements.md`

## Purpose
Show all organizations with status, and let the admin open one or create one (US-01-06).

## Entry and exit
- Comes from: console home
- Goes to: 3 (New organization), 11 Organization detail

## Fields and content
- Columns: organization, city, owner, schools, active staff, plan, created, access status, billing state, invite pending [US-01-06]
- Search; filters: access status (Draft, Trial, Active, Suspended, Closed), billing state, plan
- Button New organization
- Drafts started by this admin appear in a Drafts tab with Resume

## Rules and validation
- No student, fee or staff records here
- Status chips use the two word sets from Q6

## States to draw
Default with data, empty, search with no result, long names.

## Exact copy
- Empty: "No organizations yet. Create the first one or wait for a Trust to sign up."

## Components
Table, filter chips, status chip, search, button, tabs.

## Research notes
US-01-06; Q6; Q10.
