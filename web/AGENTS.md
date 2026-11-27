# AGENTS.md: start here (any AI tool or developer)

**Campusly** is a School ERP for Indian schools (Gujarat first; CBSE and GSEB). Multi-tenant: Platform → Organization (Trust) → School(s). This repository is a **production-close React + Redux front end with a simulated backend**: no real server yet, but every screen, rule and API call behaves as the finished product will, so adding the real backend means swapping one switch, not rewriting the app.

Working brand name: Campusly. Scope source: the SRS (68 phases) `https://claude.ai/artifact/GitBF4DzsJvRrTLDLiu3h5`. Layout reference: the Release 8 prototype `https://claude.ai/artifact/8EjPR2fVFnNRyMMuhN5kD4`.

## Read in this order
1. `PROJECT_STATE.md`: what is built, what is next, decisions, open questions. **Update it before you stop.**
2. `docs/README.md`: index of all docs.
3. `docs/rules/` (6 short files): architecture, API and mock, design system, code standards, content and data, working process.
4. The brief and screen docs of the flow you are working on: `docs/flows/<n>-<name>/`.

## Commands
```bash
npm install
npm run dev        # http://localhost:5173 (mock backend; OTPs pop up as a demo SMS, Alt+Shift+D shows the dev panel)
npm run test:flow -- 13   # tests of ONE flow only: use this while building a flow (list: npm run test:flow -- list)
npm run check      # typecheck + lint + token check + all tests, one flow at a time: run once when a flow is finished
npm run build      # must pass
```

## Rules that are never broken
1. **Tokens only.** No raw colour, size, radius or font in CSS outside `src/design/tokens.css` (`npm run check:tokens`).
2. **Shared components only.** Use `src/components/ui`; if a control is missing, add it there first. Never hand-build copies inside a page.
3. **Light and Dark (deep navy)** both work for every component and page.
4. **No backend assumptions in pages.** Pages call RTK Query hooks only; the mock mirrors the real REST contract and enforces the real rules (validation, limits, locks, permissions). `VITE_API_MODE=http` must stay possible.
5. **Demo names only**, from `docs/reference/demo-cast.md`. Never a real school, organization or person. Realistic data, not placeholders.
6. **Requirements first, no assumptions.** Each flow has a brief with sources before screens. Any gap, conflict or doubt is raised to the user as its own question; never decided silently.
7. **One flow at a time, in dependency order**, role by role. A screen doc exists before the screen is built.
8. **Role differences are real**: hidden, or disabled with a reason line. Maker never approves their own request.
9. **Every state is built**: loading, empty, error with retry, validation, submitting, success, locked or denied.
10. **Keep the repo clean.** No scratch files, no duplicate or stale docs. Docs live only where `docs/README.md` says. Fix or delete a wrong doc in the same change.
11. **Responsive everywhere (hard rule).** Every page and component works on phone, tablet, desktop and large screens, mobile first, only the breakpoints 640 / 1024 / 1536, no horizontal page scroll. Checked at 375, 768, 1440 and 1920 before a screen is done. Details: `docs/rules/3-design-system.md` "Responsive".
12. **Close the loop**: `npm run check` + `npm run build` green, then update `PROJECT_STATE.md`.
13. **Stay inside the project folder.** Work only inside this repository folder. Before creating, changing, moving or deleting anything outside it (other folders such as Documents or Desktop, global installs, system settings, files for other tools), ask the user and wait for a yes. Ask again for each new case; an earlier yes does not carry over.

## Where things are
```
src/api        endpoints + DTO types + base query (mock/http switch)
src/mock       simulated backend (db, seed, routes, handlers)
src/app        store, router, guards, role menus, persistence
src/components ui kit + layout (shell, auth layout)
src/features   pages per flow area (auth, account, console, home, ...)
src/design     tokens.css, global.css
src/lib        pure helpers; src/domain roles; src/dev developer panel
docs           rules, flows, reference
pitch          sales deck for schools (Campusly-Pitch.pptx, Campusly-school-demo.pdf) and the app screen images
```

## Do not
Publish pages or artifacts of this app, add dependencies without recording why in PROJECT_STATE.md, or start a new flow while the previous one has failing checks. Old Penpot-era design files were retired on 2026-10-17 (kept outside the repo); do not recreate them.
