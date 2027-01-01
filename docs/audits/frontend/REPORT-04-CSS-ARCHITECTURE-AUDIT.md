# REPORT-04 — CSS Architecture Audit

## Load graph

`apps/web/src/app/globals.css` imports:

1. `@castaminofen/ui/tokens.css`
2. Tailwind CSS
3. `shell.css`
4. `player.css`
5. `design-reference.css`

No imported CSS entry was found for:

- `desktop-experience.css`
- `styles/foundation.css`
- `styles/discovery-dashboard.css`
- `styles/home-billboard.css`
- `styles/listener-workspaces.css`
- `styles/creator-studio.css`
- `styles/creator-refinements.css`
- `styles/community-foundation.css`
- `styles/social-network.css`
- `styles/page-rails-community.css`
- `styles/messaging-groups.css`
- `styles/podcast-detail-player.css`
- `styles/premium-account.css`
- `styles/account-listener.css`
- `styles/admin-surfaces.css`
- `styles/sitewide-visual-system.css`
- `styles/typography.css`
- `styles/ui-primitives.css`

## Findings

### CSS cascade

- The shell is defined in `globals.css`, `shell.css`, and `design-reference.css`; the base, first override, and desktop refinement layers overlap.
- `design-reference.css` and `desktop-experience.css` independently set the desktop sidebar and page width.
- Many stylesheets use global selectors rather than component scopes.
- Multiple `!important` rules may exist inside the 22-file source surface; exact runtime conflict severity is unverified until build/browser validation.

### File boundary risk

The stylesheet names indicate intentional modularization, but the actual import graph is not visible. This is a confirmed architecture defect: files can be present and syntactically valid yet never enter the browser bundle.

### RTL

RTL handling is present in key shell and visual layers through `html[dir=rtl]` overrides and logical properties such as `inset-inline-*`, but consistent migration is not guaranteed across orphaned stylesheets.

## Safe target architecture

- One import-only entry file.
- Shared tokens from the UI package.
- One shell stylesheet.
- One player stylesheet.
- Page and feature styles in route/component boundaries.
- Global/reset/typography layers separated from component rules.
- A documented breakpoints file and one tokenized spacing scale.
- Migration by route, preserving existing visuals and browser-testing both locales after each batch.

