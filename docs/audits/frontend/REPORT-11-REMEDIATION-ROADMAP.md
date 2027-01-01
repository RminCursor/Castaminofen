# REPORT-11 — Remediation Roadmap

## Phase 0 — Critical Production Blockers

- Restore dependencies and establish a reproducible build.
- Verify all routes in English/Persian.
- Validate auth and role boundaries.
- Fix any broken global player/navigation interactions.
- Add route-level smoke tests.

**Acceptance:** lint/typecheck/test/build pass in CI and supported routes have no fatal/runtime errors.

## Phase 1 — Frontend Architecture

- Consolidate shell layout definitions.
- Define one CSS entry and import graph.
- Move page styles into route/component boundaries.
- Decompose `AppShell`, `GlobalPlayer`, admin, community, and creator components.
- Centralize menu/dialog/focus primitives.

**Complexity:** XL. **Risk:** High.

## Phase 2 — Design System

- Remove legacy alias duplication.
- Standardize tokens and breakpoints.
- Normalize buttons, cards, fields, menus, dialogs, tables, and state panels.
- Verify dark/light themes and RTL variants.

**Complexity:** L. **Risk:** Medium.

## Phase 3 — Desktop Experience

- Canonical sidebar widths, topbar, max content width, player, and page padding.
- Test 1280 through 2560 widths.
- Normalize desktop navigation and dense workspace layouts.

**Complexity:** L. **Risk:** Medium.

## Phase 4 — Responsive Experience

- Test 320, 375, 390, 430, 768, 1024.
- Fix overflow, bottom navigation, popovers, player overlap, and safe-area behavior.
- Browser-test all major routes in both locales.

**Complexity:** L. **Risk:** Medium.

## Phase 5 — Accessibility

- Complete keyboard and focus handling for menus/dialogs/popovers.
- Audit headings, labels, contrast, touch targets, live regions, and focus order.
- Fix nested/invalid interactive markup.
- Add automated axe coverage.

**Complexity:** L-XL. **Risk:** Medium.

## Phase 6 — Performance

- Add bundle analysis.
- Audit fonts, images, route chunks, third-party scripts, and API waterfalls.
- Profile Core Web Vitals.
- Remove unneeded client boundaries.

**Complexity:** M-L. **Risk:** Medium.

## Phase 7 — Quality Assurance

- Add unit/component tests for critical primitives.
- Add browser E2E tests for major routes and journeys.
- Add visual snapshots for breakpoints and themes.
- Add RTL and LTR visual tests.
- Gate releases with CI smoke/build checks.

**Complexity:** XL. **Risk:** Low-Medium.
