# 1. Architecture

Campusly is a React single-page app with a **simulated backend inside the browser**. The goal: it looks and behaves like the finished product, and turning it into a working app means writing the server, not rewriting the app.

## Stack
| Part | Choice | Why |
|---|---|---|
| Build | Vite 7, React 19, TypeScript 5.9 strict | Fast, standard, typed |
| State | Redux Toolkit + RTK Query | One store; RTK Query owns server data (cache, loading, errors) |
| Routing | react-router-dom 7 (`createBrowserRouter`) | Nested layouts and guards |
| Forms | react-hook-form + zod 4 | One schema for the form and the mock server |
| Styles | CSS Modules + CSS variable tokens | No runtime cost, tokens enforced by a script |
| Icons | lucide-react | One icon set |
| Font | Plus Jakarta Sans (fontsource, self-hosted) | Brand font |
| Tests | Vitest + Testing Library (jsdom) | Same toolchain as Vite |

TypeScript flags that matter: `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (use `import type`), path alias `@/*` → `src/*`.

## Layers (dependencies point down only)
```
pages (src/features/*)        screens; read state with hooks, call endpoint hooks
   │
components (src/components)   ui kit (shared), layout (shell, auth layout)
   │
app (src/app)                 store, router, guards, navigation, persistence
   │
api (src/api)                 RTK Query endpoints, DTO types, base query (mock or http)
   │
mock (src/mock)               the simulated backend (db, routes, handlers, seed)   <- replaced by a real server later
```
- `src/domain`: plain types and constants shared everywhere (roles).
- `src/lib`: pure helpers (format, validation, ids, hooks, forms). No imports from features.
- `src/design`: `tokens.css` and `global.css`. The only place colours, sizes and fonts are defined.
- `src/dev`: developer panel; loaded lazily, mock mode only, never in production.

## Folder map
```
src/
  api/          baseApi.ts, baseQuery.ts, dto/*.ts (types of every request/response), endpoints/*.ts
  app/          store.ts, router.tsx, guards.tsx, navigation.ts (role menus), schoolPaths.ts, flows.ts, persist.ts, hooks.ts
  apps/         the demo phone apps: shared/ (phone shell, tabs, entry, More), family/ (Campusly Family), staff/ (Campusly Staff)
  components/
    ui/         shared kit, one folder-less file + .module.css each, exported from index.ts
    layout/     AppShell, AuthLayout, AuthCard, AccountMenu, Logo
  design/       tokens.css, global.css
  dev/          DevTools (mock inbox, demo accounts, reset)
  domain/       roles.ts
  features/     one folder per flow area: auth, account, console, home, ... (pages + slices + tests)
  lib/          cn, format, forms, hooks, ids, validation
  mock/         db.ts, seed.ts, server.ts, services.ts, http.ts, totp.ts, handlers/*.ts
  test/         setup.ts
```

## Where state lives
| State | Lives in | Persisted |
|---|---|---|
| Server data (lists, records) | RTK Query cache (`api` slice) | No: fetched again after a refresh |
| Who is signed in (token, session snapshot) | `session` slice | Yes (localStorage `campusly.state.v1`) |
| Multi-screen sign-in steps (OTP challenge, invite) | `authFlow` slice | Yes |
| Theme, collapsed sidebar, toasts | `ui` slice | Theme and sidebar yes, toasts no |
| Form input | react-hook-form (local) | No |
| The simulated database | `src/mock/db.ts` in memory | Yes (localStorage `campusly.mockdb.v2`, packed by `src/mock/dbStorage.ts`, versioned by `DB_VERSION`) |

Rule: server-owned data is never copied into a hand-written slice. Add a slice only for client-only state.

## Routing and access
- The route table is one file: `src/app/router.tsx`.
- Guards (`src/app/guards.tsx`): `PublicOnly`, `RequireSession`, `RequireReady`, `RequireConsole`, `NotFoundRoute`.
- After sign-in, **one pure function** decides the next screen: `nextAuthPath(session)` in `src/features/auth/nextStep.ts` (privacy notice → who is using → workspace → consent → home). Never hard-code a post-sign-in path elsewhere.
- Menus are defined once per role in `src/app/navigation.ts`. An item whose screen is not built points to `/planned/<slug>` and names the flow that builds it. When a flow ships a screen, change `to` to the real path.

## Swapping the mock for a real API
1. Set `VITE_API_MODE=http` and `VITE_API_URL`.
2. Implement the same REST contract on the server (listed per flow in `docs/flows/<n>/0-requirements.md` and in `src/api/endpoints/*.ts`).
3. Delete `src/mock` and `src/dev` when the server is stable.
No page, slice or component changes. Details: [2-api-and-mock.md](2-api-and-mock.md).
