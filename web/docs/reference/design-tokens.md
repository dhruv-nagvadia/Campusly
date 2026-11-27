# Design tokens: summary

**The values live in `src/design/tokens.css`. This page explains how they are organised; it does not repeat the numbers.** Rules for using them: [../rules/3-design-system.md](../rules/3-design-system.md).

Direction (redesign 2026-11-21, brief [ui-design-brief.md](ui-design-brief.md); before it Lavender, 2026-10-08 to 2026-11-20): blue brand, white sidebar with a soft blue selected row, 1px borders, Inter plus Noto Sans Gujarati, radii 12 cards / 8 controls / 16 dialogs, controls 44px, Dark = deep navy (`#101827` canvas, `#1C293C` surfaces). Borders carry the structure and light navy-tinted shadows lift surfaces (`--shadow-xs` cards, `--shadow-md` menus and toasts, `--shadow-lg` modals and the auth card, `--shadow-accent` primary hover, `--shadow-focus` input focus halo); in Dark the shadows become a hairline glow. The sign-in brand panel uses `--gradient-brand` and the `--color-brand-*` glass tokens.

## Layers
| Layer | Names | Used by |
|---|---|---|
| Primitives | `--p-blue-*`, `--p-neutral-*`, `--p-green|amber|red|cyan-*` | Only inside `tokens.css` |
| Scales | `--space-*`, `--radius-*`, `--font-size-*`, `--font-weight-*`, `--font-family-*`, `--size-*`, `--z-*`, durations | Components |
| Semantic colours | `--color-*` (below) | Components. Light values on `:root`, Dark (navy) values under `[data-theme='dark']` |

## Semantic colour groups
| Group | Tokens |
|---|---|
| Background | `bg-canvas`, `bg-surface`, `bg-sunken`, `bg-sidebar`, `bg-hover`, `bg-selected`, `bg-overlay`, `bg-scrim` |
| Border | `border-default`, `border-strong` (input borders, 3:1), `border-focus` |
| Text | `text-primary`, `text-secondary`, `text-muted`, `text-on-accent`, `text-link` |
| Accent | `accent-default`, `accent-hover`, `accent-soft`, `accent-text` |
| Status | `success`, `warning`, `danger`, `info` each with `-default`, `-soft`, `-text` |
| State | `disabled-bg`, `disabled-text`, `control-knob`, `tooltip-bg`, `tooltip-text` |

## Contrast decisions (kept)
- Dark `border-strong` is a lighter neutral so input borders reach 3:1 (2026-10-09).
- Dark `text-muted` is lighter so it reaches 4.5:1 on cards (2026-10-09).
- Light `bg-hover` differs from `bg-selected` so hover and selected never look the same (2026-10-08).

## Changing a token
Edit the value in `tokens.css` and check both themes (toggle in the top bar). Never add a one-off value in a component; add a token instead and document the reason in this file.

## Breakpoints and touch size
Media queries cannot read CSS variables, so the three breakpoints are fixed numbers: **640px** (tablet starts), **1024px** (desktop starts), **1536px** (large starts); `max-width` queries use 639 / 1023 / 1535. `npm run check:tokens` rejects any other value. `--size-touch` (44px) is the smallest tap target on phone widths. Rules: `docs/rules/3-design-system.md` "Responsive".
