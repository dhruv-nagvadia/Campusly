# 3. Design system

One look for the whole product (redesign started 2026-11-21, brief: [ui-design-brief.md](../reference/ui-design-brief.md)): **premium operational SaaS**. Blue brand (`#275DCE`), light neutral canvas, white cards, rich navy text, 1px borders with light navy-tinted elevation from the `--shadow-*` tokens only (never a hand-written shadow). Fonts: Inter, with Noto Sans Gujarati for Gujarati text. Controls are 44px (36px small, 48px large). Dark mode is deep navy surfaces, not pure black. Sample names stay the demo cast (rule 5), not the names in the brief. The source of truth for every value is `src/design/tokens.css`; the reference summary is [design-tokens.md](../reference/design-tokens.md).

## Tokens only (enforced)
1. No raw colour, font size, weight, family, radius, padding, margin or gap in any `.css` file except `src/design/tokens.css`. Use `var(--space-16)`, `var(--radius-lg)`, `var(--font-size-base)`, `var(--color-text-primary)`.
2. Components use **semantic** tokens (`--color-*`) only. Primitives (`--p-*`) exist only inside `tokens.css`.
3. `npm run check:tokens` fails on violations. Allowed exceptions: structural sizes (`width`, `height`, `max-width`, `gap` via tokens only) and `-1px` for visually hidden text.
4. Scale: spacing 0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64; radii xs 4, sm 6, md 10, lg 12, xl 16, full; control heights 32 / 40 / 48; sidebar 264 (72 collapsed); top bar 64; auth card 440; modal 440 / 560; drawer 480 / 640; content max 1200.
5. To change a value, edit its token. Never override it in a component.

## Themes
- `light` (default) and `dark` (deep navy). Selected by `data-theme` on `<html>`; applied before first paint from `localStorage 'campusly.theme'` (`index.html`) and kept in the `ui` slice.
- Every component and page must work in both. A page that only looks right in one theme is a bug.
- Contrast minimums: body text 4.5:1; large text (18 px+, or 14 px bold) 3:1; icons and input borders 3:1. Disabled controls are exempt.
- Selected and "on" states use the accent fill with `--color-text-on-accent`.
- A QR code keeps a light background and quiet zone in Dark too.

## Shared components (`src/components/ui`)
Always use the kit; never hand-build a copy of a control inside a page. Import from `@/components/ui`.

| Group | Components |
|---|---|
| Actions | Button (primary, secondary, ghost, danger, dangerSoft; sm/md/lg; `loading`), ButtonLink, IconButton (needs `label`) |
| Form | Form, TextField, PhoneField, PasswordField, OtpField, Select, Checkbox, Radio and RadioGroup, FileField and `FileInfo` (pick one file), Switch, Field (shell, ids) |
| Feedback | Alert (info, success, warning, danger), Toast (`useToast`), Spinner, Skeleton, EmptyState |
| Display | Badge, Avatar (initials come from the name), Card, DataTable, KeyValueList, ProgressBar, Tabs, Stepper, PageHeader |
| Overlays | Modal, Drawer (both on Overlay: focus trap, Esc, scroll lock) |
| Layout (`components/layout`) | AppShell, AuthLayout, AuthCard, AccountMenu, Logo, WizardLayout (`steps` and `homeTo` props; sidebar-free setup pages), WizardActions (Back / Save draft / Next row), QueryState (loading, error and retry around a query) |
| Form helper | `features/schools/resolver.ts` `resolverFor(parse)`: react-hook-form resolver over a shared zod schema (the same schema the mock server uses) |

Rules:
1. Need a control that is missing? Add it to the kit (with `.module.css`, tokens only, both themes, exported in `index.ts`), then use it. Do not build it inside the page.
2. Variants and states are props, not copies. Optional parts are optional props.
3. Every input has a visible label, helper or error text tied with `aria-describedby`; every icon-only button has an accessible name; focus ring is always visible (`:focus-visible`).
4. Never use colour alone to show a state: pair it with an icon or text.

## Layout
- Web staff app: AppShell = Sidebar (264, or 72 collapsed) + Top bar (64) + Content (24 padding). A page starts with `PageHeader` (breadcrumb, title, one-line description, actions; primary action last).
- Auth, onboarding and setup screens: `AuthLayout` (or a wizard), **no sidebar**. The full sidebar, limited by role, appears only after setup.
- Content is responsive at phone, tablet, desktop and large widths (see "Responsive" below, a hard rule). Mobile-first apps (Parent, Student, Teacher, Staff, Driver, Management) are the same codebase with phone-first routes; the exact approach per app is an open decision (see PROJECT_STATE.md).
- Long lists and tables: loading skeleton, empty state, no-results state, error state with retry.
- Destructive actions open a confirmation Modal that names the object and the effect.

## Responsive (HARD RULE: every page, every component)
Every page and component works on **phone, tablet, desktop and large screens**. No horizontal page scroll at any width, no clipped content, no overlapping text, no tap target under 44 px on touch widths. This is checked before a screen counts as done.

| Name | Width | Rules |
|---|---|---|
| Phone | 320 to 639 | One column. Sidebar becomes a drawer opened from the top bar. Tables become cards or scroll inside their own container. Buttons in a form may stack full width. Modals and drawers fill the width. |
| Tablet | 640 to 1023 | One or two columns. Sidebar stays a drawer. Forms keep a readable width. |
| Desktop | 1024 to 1535 | Full app shell (sidebar + content). Multi-column grids. |
| Large | 1536 and up | Same layout, content capped at `--size-content-max` and centred; never stretched edge to edge. Auth and wizard cards stay their token width. |

How to build it:
1. **Mobile first.** Write the base CSS for the phone, then widen with `min-width` media queries. Only these breakpoints are allowed in `@media`: **640px, 1024px, 1536px** (`npm run check:tokens` fails on any other value). A query that goes down from a breakpoint uses 1 px less: `max-width: 639px`, `1023px`, `1535px`.
2. Prefer fluid layout (`flex`, `grid` with `minmax(0, 1fr)`, `flex-wrap`, `max-width: 100%`) over breakpoints. Never fixed pixel widths on content; sizes come from tokens (`--size-*`).
3. Components own their responsiveness (the kit adapts itself). A page must not need special CSS just to fit a phone.
4. Long text wraps (`overflow-wrap: anywhere` where names or emails can be long). Wide tables sit in a scroll container, never widen the page.
5. Test at **375, 768, 1440 and 1920** in the browser (resize tool) for every new page, in Light and Dark, before calling it done. Note any width you could not check in PROJECT_STATE.md.

## Every page must include
Default, loading, empty/no-results (lists), error with retry, validation errors, submitting (buttons use `loading`), success feedback (toast or inline), and the permission-denied or locked state where it applies. Fields the user cannot edit are rendered `disabled` with a line saying why.
