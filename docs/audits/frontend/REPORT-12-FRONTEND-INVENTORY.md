# REPORT-12 — Frontend Inventory

## Repository and framework

- Monorepo: pnpm workspace and Turbo.
- Frontend: Next.js `16.5.1`, React `19.2.0`, App Router.
- Localization: `next-intl` `4.5.3`.
- Theme: `next-themes` `0.4.6`.
- State: Zustand `5.0.8`.
- Forms: React Hook Form `7.62.0` with Zod `4.1.12`.
- Styling: Tailwind CSS `4.1.17` plus custom CSS and shared UI tokens.
- Shared UI package: `@castaminofen/ui`.
- API base: configurable through `NEXT_PUBLIC_API_BASE_URL`, defaulting to `http://localhost:4000/api/v1`.

## Route inventory

The source contains 25 locale route files. With localePrefix `always`, each route exists conceptually in English and Persian unless explicitly generated/not found. Total route instances = 50.

| Route | Page source |
|---|---|
| `/[locale]` | `apps/web/src/app/[locale]/page.tsx` |
| `/[locale]/explore` | `.../explore/page.tsx` |
| `/[locale]/search` | `.../search/page.tsx` |
| `/[locale]/podcasts/[slug]` | `.../podcasts/[slug]/page.tsx` |
| `/[locale]/episodes/[id]` | `.../episodes/[id]/page.tsx` |
| `/[locale]/playlists/[slug]` | `.../playlists/[slug]/page.tsx` |
| `/[locale]/library` | `.../library/page.tsx` |
| `/[locale]/library/playlists/[id]` | `.../library/playlists/[id]/page.tsx` |
| `/[locale]/dashboard` | `.../dashboard/page.tsx` |
| `/[locale]/studio` | `.../studio/page.tsx` |
| `/[locale]/community` | `.../community/page.tsx` |
| `/[locale]/community/posts/[postId]` | `.../community/posts/[postId]/page.tsx` |
| `/[locale]/community/saved` | `.../community/saved/page.tsx` |
| `/[locale]/groups` | `.../groups/page.tsx` |
| `/[locale]/groups/[groupId]` | `.../groups/[groupId]/page.tsx` |
| `/[locale]/messages` | `.../messages/page.tsx` |
| `/[locale]/messages/[conversationId]` | `.../messages/[conversationId]/page.tsx` |
| `/[locale]/profiles/[handle]` | `.../profiles/[handle]/page.tsx` |
| `/[locale]/profiles/id/[userId]` | `.../profiles/id/[userId]/page.tsx` |
| `/[locale]/creators/[handle]` | `.../creators/[handle]/page.tsx` |
| `/[locale]/settings/notifications` | `.../settings/notifications/page.tsx` |
| `/[locale]/admin` | `.../admin/page.tsx` |
| `/[locale]/login` | `.../login/page.tsx` |
| `/[locale]/register` | `.../register/page.tsx` |
| global error/loading | `[locale]/error.tsx`, `[locale]/loading.tsx` |

## Components

- 59 component source files directly under `apps/web/src/components`.
- Additional route-local and library modules exist under `app` and `lib`.

## Stylesheets

- 22 CSS files in `apps/web/src/app`.
- 5 CSS `@import` dependencies from `globals.css`.
- 17 page/feature stylesheets are not referenced by an import from any source CSS file.
- The root-level `desktop-experience.css` is not imported.

## Assets

Brand and PWA assets are under `apps/web/public/`, including logos, mascot, icons, offline page, manifest generation, and service worker.

## Tests

- 7 Vitest spec files under frontend source.
- No Playwright, Cypress, or browser visual regression configuration was found.
- 1 Vitest component discovery spec.
- Existing npm verification scripts cover desktop, responsive community, social UI, player, listener identity, and many backend workflows, but are source-level verification scripts rather than browser test suites.
- `verify-desktop-experience.mjs` passed 8/8 source assertions.
- `verify-css-architecture.mjs` failed because it found 0 ordered domain CSS modules instead of at least 10.

