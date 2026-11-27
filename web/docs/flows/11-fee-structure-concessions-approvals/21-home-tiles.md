# 21. Home tiles: Principal, Accountant, Trustee

Flow folder: `11-fee-structure-concessions-approvals` | Brief: `0-requirements.md` | SRS: Phases 17, 18, 21 | Surface: client web staff app (1440 x 900); extends the existing Home pages `/home` (`TrustHomePage`, school Home).

Role: Principal, Accountant, Trustee (Owner, Approver, Full access, View only)

## Purpose
Show each role the new fee and approval work on its Home, source-backed items only (`docs/reference/roles-and-approvals.md` section 5).

## Entry and exit
- Comes from: sign-in, sidebar Home
- Goes to: 1 Approvals inbox, 4 My requests, 10 Fee structures, 16 Concessions

## Fields and content
- **Principal:** card "Waiting for you" (count and the first 3 requests, link "Open Approvals"; counts the engine and the older approvals); card "Fee structures" (approved, waiting, classes with no structure).
- **Accountant:** card "My requests" (open count, Info requested highlighted); card "Fee structures" (Draft, Returned, classes with no structure for the current and upcoming year); card "Concessions" (pending, ending soon). Fees today, cancel requests and defaulters wait for Flow 12.
- **Trustee Owner and Approver:** card "Waiting for you" (Trustee-level requests: fee structures, concessions above the limit, management quota, and A8 items), with "Open Approvals". **Full access:** the same cards without buttons and the line "Your access level cannot approve." **View only:** read-only summary only (no Approvals).
- A delegate also sees "Waiting for you" while a delegation is on.

## Rules and validation
- Counts come from the server on every read. Empty cards say "Nothing waiting".
- Each card shows only data the role may see; a Principal's counts are for their own school.

## States to build
Default per role, Nothing waiting, Loading, Error with retry, Phone stack.

## Locked fields
- None; cards are links.

## Exact copy
- Waiting for you
- My requests
- Fee structures
- Nothing waiting

## Components
Home card, key number, list rows, link, `QueryState`.

## Research notes
Brief section 5; `docs/reference/roles-and-approvals.md` section 5; Flow 3 and Flow 10 Home pages.
