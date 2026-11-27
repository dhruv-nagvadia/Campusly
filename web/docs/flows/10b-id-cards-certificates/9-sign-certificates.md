# 9. Sign certificates (Principal)

Flow folder: `10b-id-cards-certificates` | Brief: `0-requirements.md` | SRS: Phase 16 | Surface: client web staff app (1440 x 900), with sidebar (School level)

Role: Principal, Vice Principal (named signing authority)

## Purpose
Sign waiting certificates one by one or all together.

## Entry and exit
- Comes from: Approvals inbox category Certificates to sign (page 10 board 23), Principal home
- Goes to: 7 Certificate view, 10 Cancel

## Fields and content
- Count "N certificates waiting"
- List: Serial no., Type, Student, Purpose, Language, Prepared by, Date, Open
- Buttons: Sign all, Open (each)
- Result toasts "<no.> signed. Parent notified." and "4 certificates signed"

## Rules and validation
- Signature image must be set up in settings; otherwise Sign is Disabled with reason
- Vice Principal sees the list only if named signing authority
- Principal-issued certificates never appear here (signed at issue)

## States to draw
Default (4 waiting), Empty (nothing waiting), Signature not set up, Signed toast.

## Locked fields
- Sign all and Sign digitally: Disabled until the signature image is uploaded in 8 Settings.

## Exact copy
- Certificates to sign
- Sign all
- 4 certificates signed
- Nothing is waiting for your signature

## Components
Page header, table, button, empty state, banner, toast.

## Research notes
Brief sections 3 to 10; SRS Phase 16; artifact reference in `docs/reference/release8-feature-map.md` section 5.
