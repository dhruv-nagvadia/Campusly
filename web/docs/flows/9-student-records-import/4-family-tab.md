# 4. Family tab and guardians

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer, Principal

## Purpose
Keep guardians, primary contact, siblings and authorised pick-up persons correct.

## Entry and exit
- Comes from: 3 (Family tab)
- Goes to: Add or Edit guardian drawer, other sibling's profile 3, Move to another family

## Fields and content
- Guardians list (up to 4): name, relation, mobile, email, primary contact tag, emergency tag, buttons Edit
- Siblings in this school: name, class and division, admission no., Open
- Address summary
- Authorised pick-up persons: name, relation, mobile, photo, ID proof, valid till, Add person
- Drawer Add guardian: name, relation, mobile, email, occupation, income band, education, Primary contact, Emergency contact, Can pick up child, Receives messages
- Button Move to another family (reason required)

## Rules and validation
- Fifth guardian refused: "A student can have at most 4 guardians."
- Ticking Primary contact clears the tick on the others; changing it sends the SMS and removes parent app access of the old number (logged)
- Mobile of another family: "This number belongs to another family (<name>)" and not saved
- Pick-up person needs ID proof and valid-till date

## States to draw
Default, Drawer add guardian, Drawer errors (static), Limit reached, Move to another family.

## Locked fields
- Add guardian: Disabled at 4 guardians with reason

## Exact copy
- Guardians
- Primary contact
- This number belongs to another family (<name>)
- A student can have at most 4 guardians.
- Guardian saved
- The primary contact for <student> at <school> is now <name>.

## Components
Card, list item, drawer (Side panel), text field, phone input, select, switch, file upload, badge, modal, button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Tab Family (`?tab=family`), part `src/features/students/parts/FamilyTab.tsx` (also holds the guardian drawer, pick-up drawer and the Move modal). Guardian cards with Primary contact and Emergency tags, Edit and Remove; Add guardian is disabled at 4 with "A student can have at most 4 guardians."; the drawer warns that a new primary sends an SMS to the old and new number. A mobile of another family is refused with `This number belongs to another family (<name>)`. Siblings in this school link to their profiles. Family address, Move to another family (mobile of a guardian of the other family, reason). Authorised pick-up persons (name, relation, mobile, ID proof, valid till, Valid or Expired badge) with Add person (limit 6) and Remove. Removing the primary contact is refused: make another guardian primary first. Read-only roles see the cards without buttons and the reason banner.
