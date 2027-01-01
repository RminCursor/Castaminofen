# REPORT-08 — Performance Audit

## Rendering and bundle risks

- Home performs seven parallel server-side catalog requests, though failures are handled by `catalogGet` defaults.
- `AppShell` is a client component and fetches navigation/UI configuration after hydration.
- `GlobalPlayer` is mounted globally and fetches auth-sensitive and waveform data for active tracks.
- The root layout mounts theme, i18n, auth bootstrap, shell, and service worker.
- Large components such as admin, community, creator studio, and player can increase hydration and interaction work.
- The dependency list is modest, but no bundle analysis was possible.

## Asset risks

- Service worker and offline page exist.
- Artwork and audio URLs depend on API/CDN behavior.
- No browser profiling evidence is available for LCP, INP, CLS, or TTFB.
- Font loading strategy and Persian font hosting could affect CLS and first render.

## State risks

- The player uses module-level audio state and many Zustand actions and asynchronous saves.
- Progress saves deduplicate requests and preserve pending listened seconds.
- API failure is allowed to continue playback while queueing work for a later checkpoint.

## Validation needed

- Next.js production build and route bundle reports.
- Chrome Lighthouse or equivalent for all major route templates.
- Network waterfall and Core Web Vitals at 1280×720 and 390×844.
- Measure initial bundle, route chunk, CSS bytes, image bytes, and font transfer.
- Verify no duplicate API requests across hydration and locale switch.

