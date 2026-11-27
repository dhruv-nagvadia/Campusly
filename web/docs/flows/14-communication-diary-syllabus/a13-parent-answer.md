# A13. Parent: answer a poll or consent form

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.4, 4 R27, R28, R29, 11 screen a13, 20) | Part: **14a-2 Polls and consent forms** | Surface: responsive web, phone first.

Role: **Parent**. Not a page: a block inside the circular view A10 (`/parent/circulars/:circularId`), shown when the circular is a poll or a consent form. API: `getParentForm` (`ParentFormDto`) and `answerParentForm` (`ParentAnswerInputDto`, `ParentAnswerResultDto`). Part file: `src/features/parentMessages/parts/FormAnswerBlock.tsx`. The same part adds a marker and a count to A9 (the list) and to the Home card "Unread circulars".

## Purpose
Let a guardian answer a poll for the family, or give or refuse consent for each child, and change the answer until the school closes the form. After closing the block shows what stands, read only.

## Entry and exit
- Comes from: A10 (below the text and the attachments), reached from a row of A9 or the Home card.
- Goes to: nowhere. **Back to Messages** stays on A10.

## Fields and content
Card titled **Your answer** (poll) or **Your consent** (consent form), under the attachments of A10.
- **Closing line** while open: the server `changeNote` ("You can change your answer until 14 Oct 2026.").
- **Poll**: one group of radio buttons, **Choose one option**, the options in the order the school wrote them. One answer for the whole family: any guardian may answer and the latest answer stands. The saved option carries the helper **Saved answer**.
- **Consent form**: one group of two radio buttons for each child of the family in the audience (class and roll order), named by the child's label ("Aarav, 5-A"): **I give consent** and **I do not give consent**. A family with two children answers twice. A child can be saved on its own, the others can stay empty.
- **Who answered**: under a saved answer, one line: "You answered on 14 Oct 2026, 6:42 pm." or "Kavita Sharma (mother) answered on ..." (the other guardian) or "Paper slip signed by Nirav Sharma (father), recorded by the school office on ...". A child or family with no answer yet shows **Not answered yet.**
- **Save button**: **Save answer** the first time, **Change answer** when something is saved. It sends only what the parent changed.
- **Confirmation**: a success message above the buttons with the server text ("Saved. You can change it until the school closes the form."). It goes away when the parent picks a different option.
- **Closed or withdrawn** (`state` not `open`): the server `stateText` ("This poll is closed", "This form is closed" or "This circular was withdrawn.") as a message; the answers are shown read only: "Your answer: Option text" / "Aarav, 5-A: I give consent". Nothing answered: **You did not answer this poll.** or, per child, **No answer. This counts as no consent.** (BR-29-07). No radio buttons, no button.

## Rules and validation
- Open the block never marks the circular read (A10 does that). Reading the form needs no write.
- **Nothing to save**: **Save answer** is disabled with a visible reason: "Pick an answer to save." (nothing picked, nothing saved), "Pick an answer for at least one child." (consent form), or "Pick a different answer to change it." (everything picked equals what is saved).
- The server decides: `FORM_CLOSED` (409) and `CIRCULAR_WITHDRAWN` (409) show the server message and the block reloads, so it turns into the closed state. `VALIDATION_ERROR` shows `fields.answers` above the buttons and `fields.answer_<studentId>` under that child. `NOT_YOUR_CHILD`, `NOT_ALLOWED` and any other error show the server message above the buttons. The picks the parent made stay.
- **Same answer again** changes nothing on the server (no history row): the button is disabled in that case anyway.
- **Retry safety**: one `clientRequestId` per try; it is renewed after a refusal and after a save, kept after a lost connection so a repeat cannot double save.
- The parent can change the answer as often as wanted until closing; the old answer leaves the count (R27). Staff never edit it.
- A form of another family answers 404: the block says **We could not load this** with the server text and **Try again**; A10 itself shows its own not-found state first.

## States to build
Loading; error with **Try again**; poll open (nothing answered, answered, changed and not yet saved, saving, saved with confirmation, refused); consent form open with one child and with two children (none, some, all answered; per-child error); closed (answered, not answered); withdrawn; the other guardian's answer shown; office-recorded answer; Light and Dark; 375 / 768 / 1440 / 1920.

## Locked fields
After closing or withdrawal everything is read only and the sentence says why. The Save button is disabled with its reason while there is nothing to save.

## Responsive
375: one column; each radio row is the tap target (44 px); **Save answer** full width. 768 and wider: the same column capped at the page width, the button sits at the left at its own width. No horizontal page scroll; long option texts wrap.

## Accessibility
Each group is a `fieldset` with a legend (the child's label for a consent form); the radio buttons are native; the disabled reason is tied to the button with `aria-describedby`; the confirmation is a status message and errors are alerts (the Alert component); the Save button shows a busy state while saving; focus ring visible.

## List and Home markers (A9 and Home)
- **A9 row** (poll or consent form): next to the tags, a marker in words and a closing line: **Answer needed** (nothing answered), **Partly answered** (a consent form with some children answered), **Answered**, or **Closed**; with "Closes on 14 Oct 2026" except when closed.
- **A9 above the list**: when any form waits for an answer, one warning line: "2 polls or forms need your answer." (singular "1 poll or form needs your answer.").
- **Home card** "Unread circulars (n)": a second line with the same sentence when forms wait for an answer. The count is the rows with `answerState` `needed` or `partly` (the server's `awaitingAnswer` is not in the list call, so the page counts the rows).

## Downstream
Writes the family's answer (poll) or the child's answer (consent form) with the guardian who is signed in, source App, and a history row for every change. The sender's results (a14), the consent list and the CSV read it. An answer also refreshes the circular list and the Home cards.

## Role differences
Parent only (the guardian must have the Parent login). A Student sees A12 with "Your parent answers this in the parent app." and no block.

## Exact copy
- Your answer · Your consent · Choose one option · Saved answer · Not answered yet.
- I give consent · I do not give consent
- Save answer · Change answer
- Pick an answer to save. · Pick an answer for at least one child. · Pick a different answer to change it.
- You answered on <date and time>. · <Name> answered on <date and time>.
- Paper slip signed by <name>, recorded by the school office on <date and time>.
- You did not answer this poll. · No answer. This counts as no consent.
- Answer needed · Partly answered · Answered · Closed · Closes on <date>
- 2 polls or forms need your answer. · 1 poll or form needs your answer.
