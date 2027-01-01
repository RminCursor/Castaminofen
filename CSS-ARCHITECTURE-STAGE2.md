# CSS architecture refactor — Stage 2

## Scope

- Split the former `apps/web/src/app/globals.css` body into ordered, domain-focused modules under `apps/web/src/app/styles/`.
- Kept the global import order for UI tokens, Tailwind, shell, player, and design-reference styles unchanged.
- Preserved every original CSS body byte and its sequence across the new modules; only the entrypoint imports changed.
- Removed only redundant or invalid duplicate token declarations in `brand-assets/tokens.source.css`.
- Added `scripts/verify-css-architecture.mjs` and the root command `pnpm css:architecture:verify`.

## Module order

1. `apps/web/src/app/styles/foundation.css` (10,365 bytes)
2. `apps/web/src/app/styles/ui-primitives.css` (3,162 bytes)
3. `apps/web/src/app/styles/account-listener.css` (14,176 bytes)
4. `apps/web/src/app/styles/creator-studio.css` (2,961 bytes)
5. `apps/web/src/app/styles/community-foundation.css` (6,238 bytes)
6. `apps/web/src/app/styles/admin-surfaces.css` (3,241 bytes)
7. `apps/web/src/app/styles/premium-account.css` (21,206 bytes)
8. `apps/web/src/app/styles/social-network.css` (14,148 bytes)
9. `apps/web/src/app/styles/messaging-groups.css` (9,023 bytes)
10. `apps/web/src/app/styles/listener-workspaces.css` (13,094 bytes)
11. `apps/web/src/app/styles/podcast-detail-player.css` (8,367 bytes)
12. `apps/web/src/app/styles/discovery-dashboard.css` (26,147 bytes)
13. `apps/web/src/app/styles/creator-refinements.css` (4,553 bytes)
14. `apps/web/src/app/styles/sitewide-visual-system.css` (41,037 bytes)
15. `apps/web/src/app/styles/home-billboard.css` (10,155 bytes)
16. `apps/web/src/app/styles/page-rails-community.css` (31,002 bytes)
17. `apps/web/src/app/styles/typography.css` (11,991 bytes)

## Selector audit

A syntax-aware selector inventory across the global, shell, player, design-reference, desktop-experience, and newly split stylesheets found **2,649 qualified CSS rules**, **1,795 distinct selector strings**, and **431 selector strings repeated at least once** (854 repeat occurrences). This is an audit signal, not a deletion count: many repeats are responsive or state overrides whose order is behaviorally significant. No selector rules were deleted or merged in this stage.

## Token correction

The canonical token source contained a self-referential `--surface-overlay: var(--surface-overlay)` assignment in both the root and light-theme blocks. Those assignments overrode valid preceding values and could make the custom property invalid at computed-value time. They were removed. Repeated identical definitions of `--surface-elevated` and motion tokens were also deduplicated without changing their resolved values.

## Deliberately deferred

- Selector deduplication and removal of unused selectors: requires component-usage and runtime-state verification.
- Renaming global selectors or introducing CSS Modules: requires component-by-component migration to avoid breaking dynamic class names and portal content.
- Design-token value redesign: no visual values were changed in this stage.
- Full browser visual regression and production build: must be run in an environment with the repository's pinned Node/pnpm toolchain and installed dependencies.
