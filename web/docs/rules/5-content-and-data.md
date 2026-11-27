# 5. Content and demo data

## Demo names only
1. Never use the name of a real school, organization, company or person, in the UI, seed data, tests or docs.
2. Organizations: Demo Education Trust, Sample Vidya Society, Example Group of Schools. Schools: Demo School Bopal and similar clearly demo names.
3. Domains and email: `demo-school.example`, `campusly.example`, `name@demo-school.example`.
4. People: common, generic Indian names (Aarav Sharma, Priya Nair, Anil Kumar). One cast for the whole product: [demo-cast.md](../reference/demo-cast.md). Add to it before using a new name; do not invent a person on a page.
5. Mobiles, IDs, receipt numbers use clearly fake patterns (`98250 41234`, `ADM-2026-0142`, `RCPT-2026-00418`).
6. Seed data is **realistic, not minimal**: real lengths, long names, large numbers, empty values, and enough rows to need paging. No "Lorem ipsum", "Test 1" or "Label".

## Language and terms
7. English only for now (decision D2). Keep each sentence whole so translation is possible later.
8. The SRS says Trust and Branch; the UI says **Organization** (or Trust where the owner sees it) and **School**.
9. Indian context everywhere: ₹ with lakh grouping (`₹ 12,34,567`), dates `14 Aug 2026`, time `2:30 pm`, classes `5-A`, CBSE / GSEB, UPI, academic year `2026-27`. Use `src/lib/format.ts`; never format by hand.
10. Avatar initials always come from the name (`initialsOf`).

## Copy style
11. Short plain sentences. Labels in sentence case ("Add student", not "Add Student").
12. Buttons say what happens ("Save changes", "Send reminder"), never "OK" or "Submit".
13. Errors say what went wrong and how to fix it. Security-sensitive errors are deliberately vague and identical (wrong password and unknown email read the same).
14. Destructive confirmations name the object and the effect ("Sign out Redmi Note 13? That device is signed out within 1 minute.").
15. No record names, ids or role names in 404 / no-access text.
16. Legal text carries the tag **"Draft: legal review pending"** until a legal adviser confirms it.

## Roles in content
Every page states, in its screen doc, who sees it and what each role can do. Differences by role are real behaviour (hidden or disabled-with-reason controls), not just a different menu. See [roles-and-approvals.md](../reference/roles-and-approvals.md).
