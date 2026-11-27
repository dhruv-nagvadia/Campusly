# A4. Grading scales

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (sections 3.3, 4 R14 to R16, 8, 11 screen a4, 19 "Part 15a-1 contract", EX21 to EX27, EXD6 to EXD9, EXD11) | Part: **15a-1** | Surface: responsive web. Written before the page exists.

| Page | Route | Entry |
|---|---|---|
| **A4 Grading scales** | `/schools/:schoolId/exams/grading?year=&scheme=<schemeId>` | The tab **Grading scales** of the exam pages; links in the not-Ready banner of A1 and from A5 |

Code: `src/features/exams/pages/GradingScalesPage.tsx` (stub exists), parts in `src/features/exams/parts/`. Calls: `GET /exams/grading`, `POST /exams/grading`, `PUT /exams/grading/:sid`, `DELETE /exams/grading/:sid`, `POST /exams/grading/:sid/ready`.

Who sees it: the **Principal** changes scales and marks them Ready. The Vice Principal, Coordinator, Section Head and named exam cell members read. Everyone else: "You cannot see this page."

## Purpose
Decide once how a subject's percent becomes a grade and what the pass mark is, for each exam group; and see which scales are Ready. A scale that is not Ready blocks marks entry for its groups.

## Content, top to bottom
1. **Header** "Grading scales", subtitle "How marks become grades, and the pass mark." Actions: **Add a scale** (Principal).
2. **Tab strip** as on A1, **Year picker**, the Closed-year banner.
3. **Starter note** above the list when the year has no scale: "Starter list. Confirm with a school before launch." and the starters.
4. **Scale list** (cards, one per scale): name, type chip (8-point, 9-point, ...), status chip **Draft** or **Ready** (with who and when in a tooltip), **In use** tag, "Version 3", a one-line **band strip** (grade labels coloured by band, below-pass bands marked), pass mark ("Pass mark 33"), the groups ("Classes 3 to 5, Classes 6 to 8", or "Not attached to any group"), the problems count when there are any. Selecting a card opens the editor (`?scheme=`): beside the list from 1024, full screen on a phone.
5. **Editor:**
   - **Name** (1 to 60), **Type** (select; changing it asks for confirmation when bands exist: "Changing the type replaces the bands."). 
   - **Bands table** (not for Percentage only): rows best grade first: **Grade** (1 to 20), **From %** and **To %** (whole 0 to 100; not shown for a co-scholastic scale), **Grade point** (optional, 0 to 10; required for a CGPA scale), **Description** (up to 60), a tag **Below pass** worked out from the pass mark, **Remove**; **Add band** within the type's count (8, 9 or 5 exactly for the point scales: the table shows "An 8-point scale has 8 bands." and the add and remove buttons are disabled for those types; 2 to 12 for CGPA; 2 to 6 for descriptive and co-scholastic).
   - **Coverage bar** 0 to 100 above the table: each band as a coloured segment; a **gap** in danger colour with the text "No band covers 41 to 50."; an overlap in warning colour with "Bands B1 and B2 overlap." Recalculated as the person types.
   - **Pass mark** (whole 0 to 100, default 33; not shown for descriptive and co-scholastic: "This scale never fails a student."). A pass mark inside a band shows "Pass mark 35 falls inside the band D. Split the band so the pass mark is where a band starts."
   - **Applies to** (checkboxes of the exam groups, each with the scale it has now: "Classes 3 to 5 (now CBSE 8-point)"; a group marked No formal exams is disabled: "Pre-primary has no formal exams."). Attaching moves the group from its current scale of the same use.
   - **Reason** box (10 to 200) only when the scale is **In use**, with the line "Marks entry has started for Half-yearly. A change needs a reason and is logged. The scale stays Ready."
   - Buttons: **Save** (Draft or in-use changes), **Mark Ready** (Principal; disabled with the first problem or "The Principal marks this Ready." for others), **Delete** (disabled with "This scale is used by an exam group. Detach it from its groups first." or "Only a Draft scale that no group uses can be deleted."), **Cancel**.
6. **Add a scale** (dialog): the starter scales (CBSE 8-point, CBSE 9-point, GSEB 9-point, Co-scholastic A to C, Descriptive 3-level, Percentage only), each with its note and "Added" when the year already has one; **Start from scratch** (name, type; for a 5-point or CGPA scale an empty table). **Add** creates a Draft and opens the editor.

## Rules and validation
- Bands are checked on the page for speed and by the server: whole numbers, from not above to, label unique, count by type, points for CGPA; **overlap is refused** (`BANDS_OVERLAP`), **gaps are saved** and shown (`problems`), and **Ready is refused** while a gap, a pass mark inside a band or a wrong count exists (`BANDS_INCOMPLETE`: "Fix the gaps in the bands first.").
- A change of bands, points, pass mark or type on a Ready scale that is not in use sets it back to Draft; the page says so before Save: "This scale goes back to Draft. The Principal marks it Ready again."
- A scale in use keeps its Ready status after a change; the reason is required and the change is logged.
- Name unique in the year ("A scale named CBSE 8-point already exists in 2026-27.").
- Only the Principal changes anything; for others every box is disabled with "Only the Principal changes grading scales." at the top and under Save.
- Leaving with unsaved changes asks "Leave without saving?".

## States to build
Loading (list and editor skeletons); error with **Try again**; empty year (no scales, starters offered); no scale selected (editor placeholder "Choose a scale to see its bands."); Draft with problems; Ready; In use (reason box); saving; saved (toast "Scale saved."); Ready (toast "Scale marked Ready."); delete confirmation and deleted; validation (first error focused, row-level messages); closed year, read only (role, Trustee), frozen school; an attached scale whose group is locked ("Detaching is not possible while marks entry is open for Classes 9 to 10."); Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
Disabled, never hidden, each with its reason: type and bands cannot change shape for the point scales (count fixed), groups that cannot be attached, every field for roles that cannot edit, a closed year.

## Responsive
375: the list, then the editor full screen with a back button; the bands table becomes stacked rows (grade and range on one line, point and description below); sticky Save bar. 768: list and editor stacked, bands as two-column cards. 1024 and up: list left (about 340 px) and editor right, bands as a real table. 1920: content capped. No horizontal page scroll.

## Accessibility
One `h1`; the coverage bar has a text alternative listing the bands and the gaps; each band row is a group with labelled inputs; below-pass and gap use text as well as colour; dialogs trap focus; the Ready button announces the result (`role="status"`).

## Downstream
Marks entry (15b) reads the pass mark and uses the scale's readiness; results and report cards (15c) read the bands, points and the co-scholastic scale; the calculator on A5 uses the group's scale. Saving refreshes `Exams` (list readiness, A5).

## Role differences
Principal: everything. Vice Principal, Coordinator, Section Head, named members: read. Others: no page.

## Exact copy
- Grading scales · How marks become grades, and the pass mark. · Add a scale · Start from scratch · Add band · Save · Mark Ready · Delete
- Starter list. Confirm with a school before launch. · Choose a scale to see its bands. · Not attached to any group
- Bands {a} and {b} overlap. · No band covers {from} to {to}. · Pass mark {n} falls inside the band {label}. Split the band so the pass mark is where a band starts. · An 8-point scale has 8 bands.
- This scale never fails a student. · Pre-primary has no formal exams. · Fix the gaps in the bands first.
- Marks entry has started for {exam}. A change needs a reason and is logged. The scale stays Ready. · This scale goes back to Draft. The Principal marks it Ready again.
- Only the Principal changes grading scales. · The Principal marks this Ready. · This scale is used by an exam group. Detach it from its groups first.
- Scale saved. · Scale marked Ready. · Leave without saving?

## Built
Built (2026-10-23): `GradingScalesPage.tsx` with parts `ScaleCards`, `ScaleEditor`, `BandsEditor`, `CoverageBar`, `AddScaleDialog`, `gradingDraft.ts`; styles `grading.module.css`. Band checks (count, overlap, gaps, pass mark inside a band) use the same pure functions as the server (`src/domain/examGrading.ts`). "Start from scratch" opens the editor with an empty table and saves with the first Save (`?scheme=new`). Changing the type asks first and replaces the bands with empty rows. The band rows are cards with labelled boxes (one line from 1024), not a table. Not browser-checked at the four widths or in Dark.
