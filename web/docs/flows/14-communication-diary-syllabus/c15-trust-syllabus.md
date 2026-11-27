# C15. Trust overview of the syllabus

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14c-syllabus.md` (sections 4 R22, 11 screen c15, 19 "as written", decision 9) | Part: **14c-2** | Surface: responsive web. Route `/trust/syllabus` (inside the Trust guard). Menu: the Trustee's Daily item "Syllabus". The Home cards of c15 (teacher, leaders) belong to the Home page, not to this screen.

Code: `src/features/syllabus/pages/TrustSyllabusPage.tsx`, parts `trust*` in `src/features/syllabus/parts/`. Call: `GET /trust/syllabus`.

Who sees it: every Trustee (Owner, Full access, Approver, View only), read only. The server limits the cards to the schools the trustee may open. Anyone else is refused by the route guard.

## Purpose
Show a Trustee, in one screen, which schools are on plan and which are behind, and open any school's progress board (c8, read only).

## Content
- **Header**: "Syllabus across schools", subtitle "Syllabus covered and behind-plan counts for each school.", breadcrumb "Trust" then "Syllabus".
- **One card per school**: school name, board and year badges; **Syllabus covered** (percent with a bar and the number beside it), **Planned by now** (percent), **Behind by 2+ chapters** (number with icon, or "None behind" with a tick), **Plans missing**, **No teacher allotted**, **Lesson plans this week** ("5 of 9 sent", or "Not available yet." when the server sends null); button **Open progress** to `/schools/:id/syllabus/progress`.
- A line under the header: "Trustees can read the syllabus but not change it."

## Lesson plan numbers (14c-3)
"Lesson plans this week" reads `lessonPlans` (`submitted` of `required` for `weekLabel`); `null` reads "Not asked by this school." instead of "Not available yet.". The Trust page shows no review button: a Trustee reads plans in c12 of a school, read only.

## Home cards (14c-3, in `parts/ProgressHomeCards.tsx`, from `GET /home` `lessonPlans`)
- **Teacher, and a leader who teaches**: card "Lesson plan": the state of `mine` ("Week of 26 Oct: Not started. Due Saturday 18:00." / "Submitted" / "Approved" / "Returned: open it to read the remark" / "On leave"), link to c11. Hidden when `lessonPlans` or `mine` is null.
- **Principal, Vice Principal, Coordinator, Section Head**: card "Lesson plans": "3 plans to review" (`toReview`, link to c12) or "Nothing is waiting for review." Hidden when `lessonPlans` is null.

## Rules
- Figures are the server's; the page never adds schools together.
- A school whose figures are all zero is shown as it is (0%, none behind).

## States to build
Loading skeleton cards; error with Try again; empty (the server's `reason`, "No school of the Trust has a published syllabus yet."); one school; many schools; Light and Dark; 375 / 768 / 1440 / 1920.

## Responsive
Phone: one card per row, figures two per row, button full width at 44 px. Tablet: two cards per row. Desktop: two per row beside the sidebar, large: three, content capped at the content width.

## Accessibility
Each card is an `article` with the school name as its heading; bars have names and the numbers are text; behind is words plus icon.

## Exact copy
- Syllabus across schools · Syllabus covered and behind-plan counts for each school.
- Open progress · None behind · Not available yet.
- No school of the Trust has a published syllabus yet.

## Built in 14c-3 (2026-10-20)
- Trust card: "Lesson plans this week" shows `submitted of required` with "Sent or approved, week of 19 Oct."; `null` reads "Not asked by this school." (`TrustSchoolCard.tsx`; `TrustSyllabusPage.tsx` needed no change).
- Home: `parts/LessonPlanLeaderHomeCards.tsx` draws the card "Lesson plans" for a Principal, Vice Principal, Section Head or Coordinator ("3 plans to review" opening c12, or "Nothing is waiting for review."); nothing while loading, on a failure, or when `lessonPlans` or `toReview` is null. Mounted in `HomePage.tsx` after the teacher's card.
