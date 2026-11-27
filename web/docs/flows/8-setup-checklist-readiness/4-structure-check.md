# 4. Structure check result

Flow folder: `8-setup-checklist-readiness` | Brief: `0-requirements.md` | SRS: Phase 11 | Surface: client web staff app (1440 x 900), modal over 2; role Trustee, Principal

## Purpose
List what blocks Structure ready and what is only a warning, each with a link.

## Entry and exit
- Comes from: 2 (Check structure)
- Goes to: any listed step screen, 2

## Fields and content
- Result headline: Not ready, Structure ready, or Structure ready with warnings
- Blocking items: step name, count text ("Teacher allocation: 14 subject-divisions without a teacher", "Timetables: 18 of 20 divisions published"), link Open
- Warnings (do not block): department without a head, staff invites not accepted, division without a class teacher, affiliation number missing
- Buttons: Check again, Close

## Rules and validation
- Reads all 10 steps from live data
- Only the 10 steps block; warnings never block (user answer)
- On first Structure ready: date and time stored, hours since sign-up stored, Owner Trustees and Principal notified
- Ready earlier, not now: label Needs attention with what changed

## States to draw
Not ready, Ready with warnings, Ready (no warnings), Needs attention.

## Locked fields
- None

## Exact copy
- Not ready
- Structure ready
- Structure ready with warnings
- Needs attention: {step} is no longer complete
- {School} is structure ready. All timetables are published.

## Components
Modal (Form), list item, badge, alert, link, button.

## Research notes
Brief sections 4 to 10; SRS Phase 11.

## Built (2026-10-18)
Modal `src/features/setup/parts/StructureCheckModal.tsx`. It runs when it opens and again on "Check again". Headline badge (Not ready, Structure ready, Structure ready with warnings, Needs attention), "Finish these first (N)" with an Open link per step, "Warnings, these do not block (N)" with a Review link per warning. The first Structure ready is stored by any read of the checklist, not only by this check (brief section 13 item 2).
