# 11. Record consent

Flow folder: `9-student-records-import` | Brief: `0-requirements.md` | SRS: Phases 12, 13 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Administrative Officer

## Purpose
Record parental consent before Aadhaar, category, religion or APAAR are stored.

## Entry and exit
- Comes from: 2 or 3 (Consent needed link)
- Goes to: back to the field

## Fields and content
- Modal: purposes (Aadhaar, category, religion, APAAR) ticks, guardian, method (signed form or app), date, wording version (read only), upload of form scan (signed form)
- Withdraw consent action with confirm

## Rules and validation
- At least one purpose; guardian required; scan required for signed form
- Withdrawal removes the stored value and is logged

## States to draw
Default, Errors (static), Withdraw confirm.

## Locked fields
- Wording version: Disabled

## Exact copy
- Record consent
- Guardian
- Method
- Signed form
- Withdraw consent
- The stored value will be removed.

## Components
Modal (Form), checkbox, select, date field, file upload, modal (Destructive), button.

## Research notes
Brief sections 3 to 10; SRS Phases 12 and 13.

## Built (2026-10-18)
Modals on the profile, part `src/features/students/parts/ConsentModals.tsx` (`RecordConsentModal`, `WithdrawConsentModal`); opened from the Overview (Record consent, Withdraw consent) and from the Edit drawer. Purposes are ticks (a purpose that already has consent is disabled), Guardian (primary preselected), Method (Signed form; In the Parent app is disabled until the app exists), date, wording version (disabled), scan of the signed form (required). Withdraw asks "The stored value will be removed." and logs it without numbers. The consent card on the Overview lists purpose, guardian, method, date and wording version.
