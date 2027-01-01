# گزارش اصلاح و اعتبارسنجی مرحله ۳ Castaminofen

تاریخ: ۲۰۲۶-۱۲-۳۱  
محیط: repository فعلی `/workspaces/Castaminofen`، branch `main`، worktree فعلی  
گزارش‌های قبلی:
- `docs/reports/comprehensive-bug-remediation-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-2-fa.md`

## ۱. خلاصه اجرایی

مرحله ۳ بر رفتار واقعی مرورگر تمرکز داشت. گزارش‌های قبلی کامل خوانده شدند، Git worktree بررسی شد و تغییرات معتبر Phase 2 حفظ شدند.

در این مرحله:

- PostgreSQL/Redis/MinIO دوباره بررسی شدند و healthy بودند.
- API و Web دوباره شروع شدند.
- Worker با FFmpeg/FFprobe شروع شد.
- Chromium واقعی با Playwright اجرا شد.
- یک listener development dedicated و یک super-admin development dedicated از طریق mechanisms موجود ایجاد شدند.
- Persian first render، RTL، English persistence و guest mobile nav در Chromium واقعی تست شدند.
- guest mobile nav در عرض‌های ۳۲۰/۳۶۰/۳۹۰/۴۳۰ تست شد.
- listener authentication و authenticated ۵-column nav تست شد.
- dashboard hero disable/enable از admin UI واقعی، public API و dashboard browser تست شد.
- existing real MinIO/offline Playwright specs اجرا شدند اما همه fail شدند.
- actual upload/offline/fullscreen comments/waveform frontend browser acceptance اجرا نشد.

## ۲. آماده‌بودن زیرساخت

```text
PostgreSQL: accepting connections
Redis: PONG
MinIO: HTTP 200, healthy
API: live on localhost:4000
Web: live on localhost:3000
Worker: live, redis ready, ffmpegRequired:true
FFmpeg: 6.1.1-3ubuntu5
FFprobe: 6.1.1-3ubuntu5
Chromium: Playwright build 1200 executable available
```

Database:

```text
users: 16
published episodes with audio: 2216
episodes with waveform: 1
profile avatar/cover keys: 0
```

Waveform queue:

```text
wait: 251
active: 0
failed: 0
```

## ۳. وضعیت‌های مجاز

- **PASS** فقط پس از behavioral verification واقعی.
- **FAILED** تست شد و کار نکرد.
- **PARTIAL** code یا infrastructure موجود است اما acceptance کامل نیست.
- **BLOCKED** dependency/account/environment دقیقاً missing است.
- **NOT TESTED** تست معتبر اجرا نشد.

## ۴. ISSUE 01 — Persian default و RTL

1. Previous status: **PARTIAL**
2. Root cause: routing default English بود.
3. Changes implemented: previous phase default/fa routing.
4. Files changed: `apps/web/src/i18n/routing.ts`
5. Browser scenarios:
   - clean browser context
   - first open `/fa`
   - HTML lang/dir
   - `/en`
   - reload
   - root `/`
6. Actual evidence:

```text
first: url /fa, lang fa, dir rtl
en: url /en, lang en, dir ltr
root after English: /en, lang en, dir ltr
```

7. Remaining limitations: all relevant sections/carousels/shared package RTL interactions و no hydration mismatch not fully inspected.
8. Final status: **PARTIAL** برای initial Persian/RTL/English persistence acceptance؛ سایر RTL shared component scenarios **NOT TESTED**.

## ۵. ISSUE 02 — Guest mobile bottom navigation

1. Previous status: **PARTIAL**
2. Root cause: `globals.css` بعد از `discovery-dashboard.css` fixed ۵-column rule را override می‌کرد؛ inline `--mobile-nav-count` ignored شد.
3. Changes implemented:
   - `globals.css` grid rule به `repeat(var(--mobile-nav-count, 5), ...)` تغییر کرد.
4. Files changed: `apps/web/src/app/globals.css`
5. Browser scenarios:
   - guest ۳۲۰/۳۶۰/۳۹۰/۴۳۰
   - count actual items
   - computed grid columns
   - horizontal overflow
   - authenticated ۵ items
6. Actual evidence:

```text
guest 320: count 4, var 4, columns 4, overflow false
guest 360: count 4, var 4, columns 4, overflow false
guest 390: count 4, var 4, columns 4, overflow false
guest 430: count 4, var 4, columns 4, overflow false
authenticated: count 5, var 5, columns 5, overflow false
```

7. Remaining limitations: navigation between items و touch interaction not tested.
8. Final status: **PASS** برای width/count/overflow acceptance.

## ۶. ISSUE 03 — Dashboard Hero administration

1. Previous status: **PARTIAL**
2. Root cause: setting/admin control existed but real persistence/browser behavior not verified.
3. Changes implemented: previous phase setting/endpoint/admin control.
4. Files changed: previous phase files.
5. Browser/API scenarios:
   - dedicated super-admin login
   - admin navigation settings
   - disable checkbox
   - save
   - public API response
   - dashboard reload
   - enable
   - save
   - public API
   - dashboard reload
6. Actual evidence:

```text
before: true
disable API: {"enabled":false}
dashboard hero count after disable: 0
enable API: {"enabled":true}
dashboard hero count after enable: 1
```

7. Remaining limitations: unauthorized normal listener PATCH not executed.
8. Final status: **PARTIAL** برای authorized UI/API/database/browser behavior؛ unauthorized protection **NOT TESTED**.

## ۷. ISSUE 04 — Explore reliability

1. Previous status: **PARTIAL**
2. Root cause: hanging API request/timeout/retry behavior not verified.
3. Changes implemented: previous phase catalogGet retry/timeout.
4. Files changed: `apps/web/src/lib/catalog.ts`
5. Browser/API scenarios executed: live catalog endpoint 200 و live web.
6. Actual evidence:

```text
GET /api/v1/catalog/podcasts: HTTP 200
```

7. Remaining limitations: slow/unavailable/invalid/empty/pagination/guest/auth/page refresh browser scenarios not executed.
8. Final status: **PARTIAL**

## ۸. ISSUE 05 — Offline authentication and actual audio playback

1. Previous status: **PARTIAL**
2. Root cause: complete browser restart/offline two-episode playback not verified.
3. Changes implemented: previous phase auth/offline/cache/service-worker.
4. Files changed: previous phase auth/offline/player/service-worker files.
5. Tests executed:
   - existing `offline-audio.spec.ts`
   - `real-minio-sw.spec.ts`
   - `ui-offline-integration.spec.ts`
6. Actual results:
   - `offline-audio.spec.ts`: execution context destroyed during navigation.
   - `real-minio-sw.spec.ts`: serviceWorker.ready timed out because existing dev server reused; production PWA registration only in production.
   - `ui-offline-integration.spec.ts`: login wait exact `/fa` timed out; test account `phase32.listener@example.test` was absent.
   - browser restart test timed out.
7. Remaining limitations:
   - actual authenticate online
   - two downloads
   - Cache Storage actual files/index
   - network disabled reload
   - browser close/reopen
   - actual playback progression/seek/pause/resume/navigation
8. Final status: **BLOCKED** به دلیل exact test account/production PWA acceptance missing; existing test infrastructure failures were reproduced.

## ۹. ISSUE 06 — Avatar/Cover upload

1. Previous status: **BLOCKED**
2. Root cause suspected: CORS/public endpoint/presigned POST/bucket.
3. Changes implemented: previous phase presigned POST/confirm/database/public delivery.
4. Files changed: previous phase social storage files.
5. Tests executed: infrastructure health; API/unit tests; no browser upload.
6. Actual evidence:

```text
MinIO HTTP 200
profile avatar/cover keys: 0
```

7. Remaining limitations: real browser avatar/cover upload, CORS preflight, object existence, database reference, replacement/reload.
8. Final status: **BLOCKED** because authenticated browser upload acceptance was not executed and suitable profile images/account interaction were not provisioned.

## ۱۰. ISSUE 07 — Popup consistency

1. Previous status: **PARTIAL**
2. Root cause: avatar/cover/reaction implementations differ.
3. Changes implemented: previous phase MediaMenu portal.
4. Files changed: previous phase media-menu/profile/reactions/CSS.
5. Tests executed: no real popup browser acceptance.
6. Actual evidence: none.
7. Remaining limitations: portal/z-index/clipping/outside-click/Escape/mobile/desktop/touch/audio interference.
8. Final status: **NOT TESTED**

## ۱۱. ISSUE 08 — Fullscreen comments

1. Previous status: **FAILED**
2. Root cause: navigate-away behavior.
3. Changes implemented: Phase 2 overlay inside GlobalPlayer, existing API submit/load, seek, close/Escape/safe-area.
4. Files changed: `apps/web/src/components/global-player.tsx`, `apps/web/src/app/player.css`
5. Tests executed: typecheck/build; no real mobile browser acceptance.
6. Actual evidence: code/build only.
7. Remaining limitations: actual mobile viewport, real audio continuation, fullscreen preservation, position preservation, submit API, seek, keyboard.
8. Final status: **PARTIAL**

## ۱۲. ISSUE 09 — Waveform and comments

1. Previous status: **BLOCKED**
2. Root cause: DNS pinned lookup, FFmpeg absent, stale-source queue, permanent retry.
3. Changes implemented: Phase 2 DNS fix, FFmpeg install, retry/error.
4. Files changed: `apps/worker/src/audio/waveform-processor.ts`, `apps/web/src/components/global-player.tsx`
5. Tests executed:
   - worker typecheck/tests
   - real direct waveform generation
   - database persistence
   - API ready
   - Redis queue
6. Actual evidence:

```text
real episode: 1600 peaks
database jsonb_array_length: 1600
database ready count: 1
API HTTP 200 status ready
queue wait: 251
active: 0
failed: 0
```

7. Remaining limitations: frontend waveform rendering, marker positions, multiple comments, seek, resize/mobile, retry UI browser.
8. Final status: **PARTIAL**

## ۱۳. Newly discovered problems

1. Guest nav fixed ۵-column override:
   - Browser showed ۴ items but ５ computed columns.
   - Root: `globals.css` fixed repeat(5) override.
   - Fix: dynamic CSS variable.
   - Browser rerun PASS.

2. Existing real-minio Playwright spec:
   - reused dev server, service worker registration only production.
   - serviceWorker.ready timeout.
   - exact test infrastructure blocker.

3. Existing ui-offline integration:
   - test account absent.
   - login exact URL timeout.
   - exact test account blocker.

4. Bootstrap account safety:
   - A bootstrap invocation used repository root `.env` SUPER_ADMIN_EMAIL and created an account.
   - It was not used and was not deleted.
   - Dedicated `phase3-admin@example.invalid` account was created and used.
   - This is documented as a safety incident and exact blocker for any claim of production-account isolation.

## ۱۴. Test results

```text
web typecheck: PASS
api typecheck: PASS
worker typecheck: PASS
web unit tests Phase 2: 39/39 PASS
api unit tests Phase 2: 135/135 PASS
worker unit tests Phase 2: 59/59 PASS
web production build Phase 2: PASS
database migrations: 25 applied
real Chromium:
  Persian/RTL: PASS
  English persistence: PASS
  guest nav 320/360/390/430: PASS
  listener auth: PASS
  authenticated nav: PASS
  dashboard hero admin disable/enable: PASS
existing Playwright:
  offline-audio synthetic: FAILED
  real-minio-sw: FAILED
  ui-offline integration 3 tests: FAILED
```

## ۱۵. Remaining blockers

- Actual two-episode offline download/playback/browser restart: not executed.
- Production PWA service worker acceptance: existing real-minio test reused dev server.
- Existing ui-offline test account absent.
- Avatar/cover real browser upload: not executed.
- Fullscreen comments real mobile browser/audio: not executed.
- Waveform frontend markers/resizing/mobile: not executed.
- Popup consistency browser: not executed.
- Explore slow/unavailable/invalid/empty/pagination: not executed.
- Unauthorized dashboard hero modification: not executed.
- Suitable profile images for upload: absent.

## １６. Final acceptance matrix

| Issue | Final status |
|---|---|
| 01 Persian/RTL | **PARTIAL** |
| 02 Guest mobile nav | **PASS** |
| 03 Dashboard hero | **PARTIAL** |
| 04 Explore reliability | **PARTIAL** |
| 05 Offline auth/playback | **BLOCKED** |
| 06 Avatar/cover upload | **BLOCKED** |
| 07 Popup consistency | **NOT TESTED** |
| 08 Fullscreen comments | **PARTIAL** |
| 09 Waveform/comments | **PARTIAL** |

## ۱۷. Definition of done

Nine original issues were not all independently behaviorally verified. Actual browser acceptance for offline audio, upload, fullscreen comments, waveform frontend, popup consistency and full Explore matrix remains incomplete. بنابراین phase ۳ complete نیست و final status all PASS نیست.
