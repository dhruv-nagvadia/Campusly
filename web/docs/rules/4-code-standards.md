# 4. Code standards

## Commands
```bash
npm run dev           # app at http://localhost:5173 with the simulated backend + dev panel
npm run check         # typecheck + lint + token check + tests: run before saying "done"
npm run typecheck | lint | check:tokens | test | build
```
A change is not finished until `npm run check` and `npm run build` pass.

## TypeScript
- `strict`, `noUncheckedIndexedAccess`: handle `undefined` from index access. No `any`; use `unknown` and narrow.
- Types-only imports use `import type` (lint enforces it).
- DTOs (`src/api/dto`) describe the wire format; keep UI-only types next to the component.
- Prefer small pure functions in `src/lib` or next to the feature; unit-test rules (not markup).

## React
- Function components, named exports (`export function SignInMobilePage`). Default export only for lazy-loaded modules.
- Pages live in `src/features/<area>/` (or `.../pages/`). One page = one route = one screen doc. Page files may be long; extract a component when it is reused or hides the main flow.
- Server data: RTK Query hooks. Never `useEffect` + `fetch`. Mutations: `.unwrap()` in `try/catch`, show `errorMessage(e)`; map `fields` to inputs with `applyFieldErrors`.
- Forms: react-hook-form + zod (`zodResolver`). Reuse schemas from `src/lib/validation.ts`; add new shared ones there.
- Loading, error and empty states are part of the page, not optional.
- Redirects after sign-in go through `nextAuthPath`. Guards decide access, pages never re-check login.
- Strings shown to users are inline in the page for now (English only). Keep each sentence whole (no concatenated fragments) so a later i18n pass is mechanical.

## Styling
- CSS Modules, one `.module.css` next to the component; class names camelCase (`localsConvention: camelCaseOnly`).
- Tokens only ([3-design-system.md](3-design-system.md)). Compose classes with `cn()` from `src/lib/cn.ts`.
- No inline `style` except for values that are computed at runtime.

## Naming
| Thing | Pattern | Example |
|---|---|---|
| Page component | `<Screen>Page` | `EnterOtpPage` |
| Endpoint hook | RTK generated | `useGetDevicesQuery` |
| Slice | `<name>Slice.ts`, actions in past tense | `challengeStarted` |
| DTO | `<Thing>Dto` for responses, `<Action>Request` for bodies | `SessionDto`, `OtpRequest` |
| Mock handler file | `src/mock/handlers/<area>.ts` | `auth.ts` |
| Test | `<file>.test.ts(x)` beside the file | `nextStep.test.ts` |
| Route | kebab-case, nouns | `/forgot-password/sent` |

## Tests
- Business rules (routing decisions, validation, limits, lock-outs) are tested at unit level: `nextAuthPath`, schemas, and mock handlers through `handleMockRequest` with `useFreshMockDb()` and `setMockLatency(0)`.
- Components and pages: add a Testing Library test when a page has non-trivial behaviour (auto-submit, countdown, guarded redirect).
- Tests clear `localStorage` after each run (`src/test/setup.ts`). Never depend on real time without fake timers; pass `now` explicitly where a helper allows it.

## Accessibility
Keyboard-complete flows, visible focus, labels for every control, `role="alert"` for errors (Alert does this), modal focus trap and Esc (Overlay does this), 44 px touch targets on phone layouts.

## Do not
- Add a dependency without a reason recorded in PROJECT_STATE.md (decisions).
- Leave `console.log` (lint warns), commented-out code, or `TODO` without an entry in PROJECT_STATE.md "Known issues".
- Create documentation files outside the structure in `docs/README.md`.
