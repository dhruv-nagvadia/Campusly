# A9. Syllabus of a paper (drawer of A7)

Flow folder: `15-exams-marks-results` | Brief: `0-requirements-15a-exams-datesheets.md` (section 21 "Part 15a-2 contract") | Part: **15a-2** | Surface: responsive web. **Built 2026-10-24.**

| Page | Route |
|---|---|
| **A9** | `?paper=<paperId> on A7` |

Who sees it: The exam cell edits and accepts. The subject teacher of the paper suggests. Everyone who reads A7 may open it read only.

## Purpose
Say what a paper covers: chapters from the syllabus progress of Flow 14c and free text.

## Content, top to bottom
1. Title with the subject.
2. The chapter picker (chapters of the subject and class, each with its covered state from 14c) and the free text box.
3. A waiting suggestion with **Accept** (exam cell).
4. Buttons Save (exam cell) or **Suggest to the exam cell** (subject teacher).

## Rules and validation
- Free text is trimmed; limits are shown with a counter.
- On a Sent sheet a saved change is a change notice to the families ("Syllabus saved. 38 families told.").
- A teacher who is not the subject teacher of the paper gets "Only the subject teacher of this paper or the exam cell can suggest a syllabus." 

## States to build
Loading; error; empty chapters (free text only); suggestion waiting; saving busy; saved; read only; Light and Dark.

## Locked fields
Anything the person may not change is shown disabled with the reason from the server (`readOnlyReason`), not hidden.

## Responsive and accessibility
375: cards in one column, buttons wrap, dialogs full width. 768: two columns where there is room. 1024 and up: the wide layout. No horizontal page scroll at 375, 768, 1440 and 1920. Targets are 44 px; one `h1`; status is text plus colour; errors use `role="alert"`; light and dark follow the tokens.
