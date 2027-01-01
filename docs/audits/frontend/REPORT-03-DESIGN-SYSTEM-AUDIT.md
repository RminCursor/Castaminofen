# REPORT-03 — Design System Audit

## Tokens

The frontend imports `@castaminofen/ui/tokens.css` and defines aliases in `globals.css` and feature styles. Shared tokens include surfaces, text, borders, accent, radius, shadows, motion, and typography. The exact token surface should be reviewed after dependencies are restored.

## Color

- Primary, green accent, danger, success, surface, text, and border semantics are present.
- Several feature and legacy styles appear to use aliases such as `--bg`, `--surface`, `--ink`, `--muted`, `--accent`, while shared UI components use `--color-*` and `--text-*`.
- This dual naming system increases theme drift risk.

## Typography

- English uses DM Sans/Manrope/system fallback.
- Persian uses Vazirmatn with an RTL override.
- Font loading implementation must be validated because no local `@font-face` source was found in the inspected CSS entry.
- RTL removes English-style letter spacing for key text.

## Spacing and geometry

- `radius-*`, `touch-min`, shadows, and motion variables exist in the token system.
- Individual styles also hardcode card radii and spacing extensively.
- A canonical spacing scale is not evident from source imports.

## Components

The UI primitive layer includes buttons, cards, state panels, skeletons, and inputs in CSS. However, many components still use custom markup/styles, causing parity gaps across dialogs, menus, forms, tables, and cards.

## Theme

`next-themes` provides `data-theme`, dark default, and system support. Theme behavior should be browser-tested against every major surface, including popovers, player, dialogs, and offline assets.

