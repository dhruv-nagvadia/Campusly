# A4. Communication rules

Flow folder: `14-communication-diary-syllabus` | Brief: `0-requirements-14a-circulars.md` (sections 3.1, 3.8, 4 R7 and R32, 11 screen a4, 12) | Part: **14a-1** | Surface: responsive web. Route `/schools/:schoolId/communication/rules` (menu "Communication rules", `/school/communication-rules`).

Who sees it: the Principal changes the rules. The Vice Principal and the Administrative Officer read them, with a line that says why the boxes are locked. Other roles do not get the menu item; a direct visit shows the server's refusal as a message.

## Purpose
One page where the school sets how messages go out: quiet hours, who may send to everyone, who may mark Emergency, whether teacher circulars need approval, how long to wait before WhatsApp, reminders, attachments, and from which class students see notices. The page also shows the message credits the school has left.

## Entry and exit
Entry from the menu, or the Principal's Home. Exit by the menu. Leaving with unsaved changes asks "Leave without saving?" (the same guard as Attendance rules).

## Fields (all sent together on **Save rules**)
| Card | Field | Control | Limits and copy |
|---|---|---|---|
| Quiet hours | From, To | two time boxes `HH:MM` | Different from each other; may cross midnight. Helper: "WhatsApp, SMS and email wait until the quiet hours end. The app shows a circular at once. Emergency ignores quiet hours." |
| Who may send to the whole school | Principal, Vice Principal, Administrative Officer, Coordinator | four ticks | Helper: "Everyone ticked here can send a circular to all parents." Class and division audiences follow the sender's role and scope, not this list. |
| Emergency | Principal, Vice Principal, Administrative Officer | three ticks | Helper: "These roles can mark a circular Emergency. It goes on every ticked channel at once, even in quiet hours." |
| Teacher circulars | Need approval | switch | On by default. Off: a teacher's circular goes at once (still only to own divisions). |
| | Approver | select: Coordinator, Principal, Either | Disabled while approval is Off ("Used only when approval is On."). Helper: "Coordinator of the class's scope; the Principal when there is none." |
| Wait before WhatsApp | Minutes | number | Whole minutes 5 to 240. Helper: "Parents who have not read the circular get WhatsApp after this wait." |
| Reminders | Most per circular | number | 1 to 5 |
| | Hours between reminders | number | 1 to 72 |
| Attachments | Files per circular | number | 1 to 5 |
| | Largest file (MB) | number | 1 to 10 |
| Student notices | From class | number | 1 to 12. Helper: "Students of this class and above see school notices on their own login." |
| Parent chat | Chat is on; Parents can start a chat; Chat with; Who can open a chat; Teachers usually reply from and until | switch, switch, select (Class teacher only, Class teacher and subject teachers), select (Any chat, each opening recorded; Only chats with a reported message), two `HH:MM` boxes | Principal edits, others see them disabled with "Only the Principal changes the communication rules." Switching **Chat is on** off asks "Parents and teachers will not be able to send messages until you switch chat on again." (Keep chat on, Switch chat off). Reply hours: two different times on the same day ("Enter a time like 08:00.", "Reply hours need two different times."); shown to parents only, nobody is held to them. A live preview of two lines under the boxes follows what is typed (the saved summary stays in "In short"). Section 24.5 of the 14a brief. |

**Message credits** card (read only, from `getCredits`): balance in large type, the period ("1 Oct 2026 to 31 Mar 2027"), "of 2,000 granted", a **Low** badge (text and icon, never colour alone) with "Fewer than {warnAt} credits left. WhatsApp and SMS stop at 0; the app notification is still sent." when `low`, and the ledger as a list of rows (kind and note, date and time, signed credits; newest first, 8 rows, then **Show all**). Kinds read: Granted, Used, Top-up, Adjustment. A used row is shown with a minus sign.

**In short** card: the lines of `preview` from the server, as a list, in a polite live region. They describe the **saved** rules; while there are unsaved changes the card adds "This summary changes after you save."

## Rules and validation
- Checked on Save before sending: both times valid `HH:MM`; From not equal To ("Quiet hours need two different times."); wait, reminders, hours, files, size and class are whole numbers inside the limits above (message "Enter a whole number from 5 to 240."). The server checks the same and sends `fields`; a field message is shown under its box and the first one gets focus. A message for a name the page does not show is joined into one danger alert.
- Only the Principal saves. For everyone else every box is disabled and the reason shows at the top and once more under **Save rules** (the server's `readOnlyReason`, or "Only the Principal changes the communication rules." when it sends none).
- A saved change applies to messages sent **after** the save; messages already sent keep the rules they were sent with. The page says so under the buttons.
- Not saved yet (`saved` false): a warning line "Using standard settings." with "Save the rules to confirm them for your school."
- Updated by line: "Last saved by {name}, {date and time}." when `updatedBy` is set.

## States to build
Loading skeleton, error with Try again (rules and credits fail separately: credits show one small retry line and never block the rules), read-only, dirty (Save and Discard enabled, "You have changes that are not saved."), validation (field messages), saving (boxes and buttons disabled, Save shows the spinner), saved (toast "Communication rules saved"), leave guard, credits Low, credits ledger empty ("No credit changes yet."), Light and Dark, 375 / 768 / 1440 / 1920.

## Role differences
| Role | Sees | Can |
|---|---|---|
| Principal | all cards | edit and save |
| Vice Principal, Administrative Officer | all cards, boxes disabled, reason line | read |
| any other role | the server's refusal message in an error box with Try again, no form | nothing |

## Responsive
One column of cards on a phone; the number boxes sit one per row, the role ticks in a single column. From 640 the number and time boxes go two per row, from 1024 three per row (the Attendance rules grid). The ledger is a list of rows at every width (text left, credits right). Buttons stack full width on a phone with Save first.

## Accessibility
Every box has a visible label and its helper tied with `aria-describedby`; role ticks sit in a `fieldset` with a legend; the ledger list has a label and the credits carry the word "credits" for screen readers; the Low badge carries text; the live region for "In short" is polite; focus moves to the first field with an error after a failed save.

## Downstream
The composer (a2) reads the limits and the approver line; the delivery engine reads quiet hours, wait and reminders; Student notices (a12) read the class; the credits balance feeds the Home cards.

## Exact copy
- Communication rules · Set when messages go out, who may send them, and how many reminders and files are allowed.
- Using standard settings. Save the rules to confirm them for your school.
- Quiet hours need two different times.
- Chat is on · Parents can start a chat · Who can open a chat · Teachers usually reply from · Teachers usually reply until · Switch chat off?
- Communication rules saved
- Message credits · Low · Show all · No credit changes yet.
- Only the Principal changes the communication rules.
- Changes apply to messages sent after you save.
