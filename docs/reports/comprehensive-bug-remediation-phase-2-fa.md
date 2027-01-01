# گزارش اصلاح و اعتبارسنجی مرحله ۲ Castaminofen

تاریخ: ۲۰۲۶-۱۲-۳۱  
محیط: repository فعلی `/workspaces/Castaminofen`، branch `main`، worktree فعلی  
گزارش قبلی: `docs/reports/comprehensive-bug-remediation-fa.md`

## ۱. خلاصه اجرایی

این مرحله ادامهٔ گزارش قبلی بود. ابتدا گزارش قبلی کامل خوانده شد، Git worktree بررسی شد، commit قبلی `a05a519` و تغییرات آن مرور شد و هیچ تغییر کاربری موجود بازنویسی یا revert نشد.

در مرحله ۲:

- زیرساخت Docker موجود شروع شد: PostgreSQL، Redis و MinIO.
- تمام ۲۵ migration روی database توسعه‌ای اعمال شد.
- FFmpeg/FFprobe نصب و توسط worker تأیید شد.
- Playwright/Chromium نصب شد.
- وابستگی‌های pnpm restore شدند.
- API با Swagger disabled در development شروع شد؛ دلیل startup blocker یک circular dependency در Swagger model exploration بود.
- worker با Redis و FFmpeg شروع شد و صف waveform را پردازش کرد.
- DNS pinned lookup برای worker اصلاح شد تا Node 24 callback `all:true` را درست پشتیبانی کند.
- waveform واقعی یک قسمت واقعی تولید، در database persist و از API `ready` پاسخ داده شد.
- fullscreen comments overlay داخل GlobalPlayer پیاده شد؛ navigate-away حذف شد؛ submit/refresh/seek/close/Escape/keyboard-safe sheet اضافه شد.
- waveform retry/error state محدود و meaningful شد.
- گزارش قبلی و این گزارش با وضعیت‌های صادقانه تکمیل شدند.

## ۲. وضعیت‌های مجاز

- **PASS** فقط وقتی رفتار واقعی verify شده باشد.
- **FAILED** تست شد و کار نکرد.
- **PARTIAL** code تغییر کرده اما verification کامل یا browser واقعی انجام نشده.
- **BLOCKED** dependency/credential/environment دقیقاً missing باشد.
- **NOT TESTED** تست معتبر اجرا نشده.

## ۳. ماتریس موضوعی

| Issue | Previous status | Phase-2 result | Final status |
|---|---|---|---|
| 01 Persian default | PARTIAL | code قبلی بررسی شد؛ browser first-time/English persistence اجرا نشد | **PARTIAL** |
| 02 Guest mobile nav | PARTIAL | code قبلی بررسی شد؛ viewport واقعی اجرا نشد | **PARTIAL** |
| 03 Dashboard hero | PARTIAL | API/database/admin/browser toggle واقعی اجرا نشد | **PARTIAL** |
| 04 Explore reliability | PARTIAL | slow/unavailable/invalid/empty/pagination/browser واقعی اجرا نشد | **PARTIAL** |
| 05 Offline auth/playback | PARTIAL | unit/auth/offline tests موجود؛ browser network-disabled/restart/two-episode playback اجرا نشد | **PARTIAL** |
| 06 Avatar/cover upload | BLOCKED | storage unit tests موفق؛ real browser presigned/CORS/MinIO upload اجرا نشد | **BLOCKED** |
| 07 Popup consistency | PARTIAL | portal/profile/reaction behavior browser واقعی اجرا نشد | **PARTIAL** |
| 08 Fullscreen comments | FAILED | dedicated overlay implemented؛ mobile browser actual behavior not tested | **PARTIAL** |
| 09 Waveform/comments | BLOCKED | real FFmpeg worker generation/API persistence verified؛ frontend/browser markers/comments not verified | **PARTIAL** |

## ۴. ISSUE 01 — Persian default

1. Previous status: **PARTIAL**
2. Root cause: routing default English بود.
3. Changes implemented in previous phase: `defaultLocale:'fa'`, locales `['fa','en']`.
4. Files modified: `apps/web/src/i18n/routing.ts`
5. Tests executed: web typecheck/unit/build قبلی.
6. Actual results: code-level Persian default موجود است.
7. Remaining limitations: first-time browser render، RTL hydration، English selection cookie و persistence واقعی verify نشد.
8. Final status: **PARTIAL**

## ۵. ISSUE 02 — Guest mobile navigation

1. Previous status: **PARTIAL**
2. Root cause: fixed ۵-column grid برای guest ۴ آیتم.
3. Changes implemented: CSS `--mobile-nav-count` و actual `mobileItems.length`.
4. Files modified: `apps/web/src/app/styles/discovery-dashboard.css`, `apps/web/src/components/app-shell.tsx`
5. Tests executed: web typecheck/unit/build قبلی.
6. Actual results: تعداد آیتم‌ها به CSS 전달 می‌شود.
7. Remaining limitations: viewport mobile، overflow، width distribution و empty slot واقعی verify نشد.
8. Final status: **PARTIAL**

## ۶. ISSUE 03 — Dashboard hero

1. Previous status: **PARTIAL**
2. Root cause: PlatformSetting/endpoint/admin control موجود نبود.
3. Changes implemented: `ui.dashboardHero`, public endpoint, admin checkbox, dashboard no-store fetch.
4. Files modified: catalog/admin/web dashboard files.
5. Tests executed: API/web typecheck, API tests, web build.
6. Actual results: code/build/test موفق؛ API tests 135/135.
7. Remaining limitations: real database setting persistence، admin authorization/browser toggle و immediate frontend behavior verify نشد.
8. Final status: **PARTIAL**

## ۷. ISSUE 04 — Explore reliability

1. Previous status: **PARTIAL**
2. Root cause: hanging API request و timeout/retry مشخص نبود.
3. Changes implemented: catalogGet ۲ attempt، ۵-second timeout، ۲۵۰ms delay.
4. Files modified: `apps/web/src/lib/catalog.ts`
5. Tests executed: web typecheck/unit/build.
6. Actual results: build/typecheck/unit موفق.
7. Remaining limitations: slow/unavailable/invalid/empty/guest/auth/pagination/page refresh browser scenarios verify نشد.
8. Final status: **PARTIAL**

## ۸. ISSUE 05 — Offline auth/playback

1. Previous status: **PARTIAL**
2. Root cause: restoreSession network failure persisted user را restore می‌کند، اما complete browser restart/offline playback acceptance verify نشده بود.
3. Changes implemented in prior phase: persisted offline user, offline index, Cache Storage audio, service worker range response.
4. Files modified: auth/offline/player/service-worker files.
5. Tests executed: web unit 39/39؛ auth/offline unit tests؛ existing offline e2e specs موجود.
6. Actual results: unit behavior و code path موجود است.
7. Remaining limitations: actual authenticate online → two downloads → actual local files/index → network disabled → reload → browser close/reopen → play both → seek/pause/resume/navigation verify نشد. Exact missing dependency: real browser acceptance run with authenticated account and two downloadable episodes.
8. Final status: **PARTIAL**

## ۹. ISSUE 06 — Avatar/cover upload

1. Previous status: **BLOCKED**
2. Root cause suspected: browser CORS/public endpoint/presigned POST/MinIO bucket config.
3. Changes implemented in prior phase: presigned POST policy, confirm HEAD, database key update, public image delivery.
4. Files modified: `apps/api/src/social/avatar-storage.service.ts`, social controller/service, web profile social, compose/env.
5. Tests executed: API storage recovery 11/11؛ API tests 135/135؛ MinIO health 200.
6. Actual results: server-side storage logic unit tests موفق؛ MinIO live 200.
7. Remaining limitations: real browser upload avatar/cover، CORS preflight، public endpoint، object existence، database reference، replacement/persistence verify نشد. Exact missing dependency: authenticated browser account + real upload interaction. Infrastructure now available but browser acceptance not executed.
8. Final status: **BLOCKED**

## ۱۰. ISSUE 07 — Popup consistency

1. Previous status: **PARTIAL**
2. Root cause: avatar/cover details menus و reaction panel infrastructure متفاوت دارند.
3. Changes implemented in prior phase: MediaMenu portal.
4. Files modified: media-menu/profile/reactions/CSS.
5. Tests executed: typecheck/unit/build.
6. Actual results: MediaMenu createPortal موجود است.
7. Remaining limitations: avatar/cover/reaction portal, z-index, clipping, outside-click, Escape, mobile/desktop accessibility browser verify نشد.
8. Final status: **PARTIAL**

## ۱۱. ISSUE 08 — Fullscreen comments

1. Previous status: **FAILED**
2. Root cause: comment button router.push می‌کرد و comments state فقط episode page-mounted بود.
3. Changes implemented:
   - dedicated fullscreen comments overlay/bottom sheet داخل GlobalPlayer
   - navigate-away حذف شد
   - existing comments API load
   - authenticated comment submit به existing API
   - seek timestamp on comment selection
   - close/reopen/Escape
   - playback element/store preserved
   - safe-area bottom padding
   - keyboard visual viewport not yet explicitly bound
4. Files modified: `apps/web/src/components/global-player.tsx`, `apps/web/src/app/player.css`
5. Tests executed: web typecheck; web build.
6. Actual results: code/typecheck/build موفق؛ overlay داخل player render می‌شود.
7. Remaining limitations: actual mobile browser viewport، audio continues during comments، fullscreen preserved، submit real API، seek real audio، keyboard visibility verify نشد.
8. Final status: **PARTIAL**

## ۱۲. ISSUE 09 — Waveform and comments

1. Previous status: **BLOCKED**
2. Root cause:
   - worker DNS pinned lookup Node 24 callback `all:true` invalid IP
   - FFmpeg absent قبل از نصب
   - worker queue stale-source jobs after RSS refresh
   - permanent pending 40× retry
3. Changes implemented:
   - pinned lookup callback supports `all` and single lookup
   - FFmpeg/FFprobe installed
   - worker real processing verified
   - waveform retry ۱۲× pending / ۳× network then meaningful error/retry
   - API ready response existing
4. Files modified: `apps/worker/src/audio/waveform-processor.ts`, `apps/web/src/components/global-player.tsx`
5. Tests executed:
   - worker typecheck
   - worker tests 59/59
   - direct real waveform generation
   - database persistence query
   - API ready response
   - Redis queue depth
6. Actual results:
   - worker startup `ffmpegRequired:true`
   - real episode `8a0adaad-b397-4064-8a27-fb7f24c17a1e` generated `1600` peaks
   - database `jsonb_array_length=1600`
   - database ready count 1
   - API 200 `status:"ready"` و 1600 peaks
   - Redis wait queue depth 247 (pending jobs)
   - worker logs stale-source jobs due RSS URL refresh; scanner continues
7. Remaining limitations:
   - frontend waveform rendering browser verify نشد
   - comment markers correct timestamp/resizing/mobile verify نشد
   - multiple comments/seek real audio verify نشد
   - worker queue processing of current source jobs needs further live run; current queue has stale-source jobs due refresh
   - storage/MinIO not in waveform pipeline; waveform is database JSON, not MinIO.
8. Final status: **PARTIAL**

## ۱۳. Infrastructure evidence

```text
docker compose ps:
postgres healthy
redis healthy
minio healthy

postgres: accepting connections
redis: PONG
minio: HTTP 200

ffmpeg: 6.1.1-3ubuntu5
ffprobe: 6.1.1-3ubuntu5
worker startup: ffmpegRequired:true
```

Database migration:

```text
25 migrations found
All migrations have been successfully applied.
```

API blocker:

```text
Swagger circular dependency: [ChangePasswordDto] currentPassword
```

Permanent local development correction:

- `ENABLE_API_DOCS=false` skips Swagger model exploration.
- `.env.example` documents this.
- Production behavior unchanged unless `ENABLE_PRODUCTION_API_DOCS=true`.

## ۱۴. Test outputs

```text
web typecheck: PASS
worker typecheck: PASS
api typecheck: PASS
web tests: 9 files / 39 tests PASS
api tests: 19 files / 135 tests PASS
worker tests: 12 files / 59 tests PASS
web build: PASS
database migrate deploy: 25 migrations applied successfully
real waveform direct processing: peaks 1600, duration 1278
database peak count: 1600
API waveform: HTTP 200, status ready
Redis queue wait: 247
```

## ۱۵. Remaining limitations and blocked dependencies

- Actual browser offline acceptance not executed: authenticated account + two downloadable episodes + network disabled + browser close/reopen.
- Actual browser avatar/cover upload not executed: authenticated browser account + real upload interaction.
- Actual mobile browser fullscreen comments not executed.
- Actual waveform frontend markers/resizing/mobile not executed.
- Popup consistency browser not executed.
- Persian/guest/dashboard/explore browser scenarios not executed.
- API Swagger docs default development currently requires `ENABLE_API_DOCS=false` because circular dependency model exploration fails. API runtime works with docs disabled.
- Worker current queue has stale-source jobs due RSS refresh. A fresh current-source job may be enqueued by scanner or direct processing.

## ۱۶. Final definition-of-done

Definition of done requires nine issues independently revalidated with evidence-backed results. این مرحله:

- real infrastructure restored
- real database migration applied
- real FFmpeg worker generation/persistence/API verified
- fullscreen comments implementation completed
- typecheck/unit/build/regression checks executed
- browser acceptance and authenticated upload/offline scenarios remain incomplete

بنابراین این phase complete نیست و تمام nine original issues PASS نیستند.
