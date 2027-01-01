# Castaminofen — Phase 3.2 Offline Integration Completion

**وضعیت:** اجراشده با محدودیت‌های صریح  
**تاریخ:** ۲۰۲۶-۱۲-۳۱  
**محیط:** Linux، Node ۲۴٫۲۲٫۲، pnpm ۱۰٫۳۲٫۱، Docker ۲۹٫۹٫۲، Playwright ۱٫۵۷٫۰، Chromium ۱۴۳، PostgreSQL 17، Redis 7، MinIO Bitnami Legacy

## A. Executive Summary

Phase 3.2 با بررسی گزارش Phase 3.1 و Repository فعلی شروع شد. وضعیت Git اولیه Clean بود. Playwright ۱٫۵۷٫۰ قبلاً وجود داشت و تست‌های E2E جدا از Vitest بودند.

در این مرحله:
- Docker Compose برای PostgreSQL، Redis و MinIO بالا آمد.
- Database تست جداگانه `castaminofen_phase32_test` ایجاد شد.
- ۲۵ Migration روی Database تست اعمال شد.
- Prisma Client generation انجام شد.
- API واقعی روی Database تست، Redis و MinIO اجرا شد.
- Health Live/Ready و سرویس‌های Database/Redis/Object Storage سبز شدند.
- ثبت‌نام و Login واقعی API با کاربر آزمایشی تست شد.
- اپیزود و پادکست آزمایشی واقعی در Database تست ایجاد شد.
- WAV واقعی ۱۰ ثانیه‌ای در MinIO آپلود و با CORS/public download در دسترس قرار گرفت.
- Catalog Episode/Podcast/Latest API واقعی پاسخ داد.
- Direct Service Worker cache از WAV واقعی MinIO موفق شد.
- UI Download واقعی از Episode Page تا Library/Offline Playback اجرا شد اما FAILED شد.
- UI Download پس از کلیک در حالت disabled باقی ماند و Downloaded label ظاهر نشد.
- Direct SW cache همان WAV MinIO موفق بود؛ بنابراین مشکل از MinIO/CORS عمومی نیست.
- UI test Login واقعی موفق بود و کاربر به‌صورت Logged-in در Episode Page دیده شد.
- UI test Download Promise unresolved بود؛ Root Cause دقیق‌تر در مسیر UI → `downloadEpisodeOffline` → MessageChannel هنوز مشخص نشد.

این مرحله هیچ قابلیت آزمایش‌نشده‌ای را PASSED اعلام نمی‌کند.

## B. Initial Repository Audit

وضعیت اولیه:
- Web: Next.js 16.5.1، React 19، Next-intl، Zustand.
- API: NestJS 12، Prisma 7.10.1، PostgreSQL adapter.
- Worker: موجود، اما این مرحله اجرا نشد.
- PostgreSQL: Compose service `postgres`.
- Redis: Compose service `redis` روی host port 6390.
- MinIO: Compose service `minio` روی 9000/9001.
- Database test: نبود؛ ایجاد شد.
- Migrationها: ۲۵ مورد.
- Playwright: config production build/start، Chromium Desktop.
- E2E: auth/audio/pwa موجود.
- Service Worker: `apps/web/public/sw.js`.
- Offline Audio: `apps/web/src/lib/offline-audio.ts`.
- Auth: `auth-store.ts`, `auth-api.ts`, `auth-session-bootstrap.tsx`.
- Player: `player-store.ts`.

نقشه وابستگی:
1. Web Production Build → Service Worker registration.
2. UI Episode → Catalog API → audioUrl.
3. Global Player → `downloadEpisodeOffline`.
4. `downloadEpisodeOffline` → active SW → `CACHE_AUDIO`.
5. SW fetch remote audio → Cache Storage.
6. index write → LocalStorage.
7. Library → `listValidOfflineEpisodes`.
8. Offline playback → synthetic same-origin route → SW cache.
9. Auth UI → API login → refresh cookie → accessToken runtime.
10. Progress → API listener/progress.

## C. Integration Environment

### PostgreSQL
- Database تست جداگانه: `castaminofen_phase32_test`.
- Connection: `postgresql://audio:audio_dev_only@localhost:5432/castaminofen_phase32_test`.
- ۲۵ Migration با `prisma migrate deploy` اعمال شد.
- جدول‌های `podcasts`, `episodes`, `_prisma_migrations` موجود بودند.
- API Health Ready Database `ok`.

### Redis
- Host: `redis://localhost:6390`.
- API Health Ready Redis `ok`.
- Redis cache/reset بین تست‌ها کنترل نشد؛ این مرحله Full Redis isolation NOT RUN است.

### MinIO
- Endpoint: `http://localhost:9000`.
- Bucket: `audio-local`.
- Test WAV: `phase32.wav`.
- Public download policy برای object تنظیم شد.
- CORS برای `http://localhost:3000` و `http://127.0.0.1:3000` پاسخ داد.
- Public GET 200، size 160044، content-type audio/x-wav.

### API
- API واقعی روی test database/Redis/MinIO اجرا شد.
- `NODE_ENV=development`.
- JWT/IP secrets آزمایشی.
- WEB_ORIGIN شامل localhost و 127.0.0.1.
- Health Live 200.
- Health Ready 200:
  `database: ok`, `redis: ok`, `objectStorage: ok`.
- Auth register/login واقعی 201.
- Catalog episode/podcast/latest واقعی 200.

### Playwright
- Production webServer build/start.
- Chromium Headless.
- UI integration test با real API.
- API route mock در auth.spec؛ UI integration test mock ندارد.

## D. Root Cause Analysis

### UI Download unresolved
- مشکل: UI Download button پس از کلیک disabled باقی ماند؛ Downloaded label ظاهر نشد.
- مشاهده: Full Player download button enabled بود، سپس disabled شد.
- خطای قابل مشاهده: هیچ error message ظاهر نشد.
- Direct SW cache از همان WAV MinIO موفق بود.
- نتیجه: مشکل از MinIO/CORS یا Cache Storage عمومی نیست.
- محل احتمالی: `GlobalPlayer.saveOffline` → `downloadEpisodeOffline` → `navigator.serviceWorker.ready`/MessageChannel/Index write.
- وضعیت Root Cause: دقیقاً تعیین نشد.
- اقدام لازم: instrumentation برای ready/active/port/onmessage/index write و timeout مشخص.

### UI Login host mismatch
- مشکل اولیه: Login واقعی موفق بود اما Episode Page guest دیده می‌شد.
- علت: Playwright baseURL `127.0.0.1` بود؛ API cookies host localhost و SameSite=Lax.
- اصلاح تست: صفحه و navigation به `http://localhost:3000` تغییر یافت.
- نتیجه: Login واقعی و Logged-in Episode Page موفق شد.

### MinIO object cache
- مشکل اولیه: public curl 403 و 32044 old object.
- علت: object policy/private و object overwrite/cache/version.
- اصلاح: exact object public policy set؛ remove/reupload؛ public GET 160044.
- نتیجه: CORS/public WAV واقعی موفق.

### Migration visibility
- مشکل اولیه: اولین select پس migrate tables 0 دید.
- علت: مهاجرت مستقیم و select در اتصال‌های جداگانه/زمان‌بندی متفاوت؛ direct migrate بعدا tables ایجاد کرد.
- نتیجه: direct `npx prisma migrate deploy` tables و migration history ایجاد کرد.
- API ready database ok.

## E. Implemented Changes

در Phase 3.2 کد production تغییر جدیدی انجام نشد؛ تغییرات محدود به تست E2E بودند.

| فایل | تغییر | دلیل |
|---|---|---|
| `apps/web/e2e/ui-offline-integration.spec.ts` | UI integration test واقعی | Login → Episode → Download → Library → Offline playback |
| `apps/web/e2e/real-minio-sw.spec.ts` | Direct real MinIO SW test | اثبات Cache/MinIO/CORS مستقل از UI |
| `docs/release/phase-3-2-offline-integration-completion-fa.md` | گزارش نهایی | ثبت واقعیت‌های اجرا |

کد موجود Phase 3/3.1 بازنویسی نشد.

## F. Test Results

| Test | Status | Environment | Evidence |
|---|---|---|---|
| Docker Compose up PostgreSQL/Redis/MinIO | PASSED | Docker Compose | سه service healthy |
| Isolated test database create | PASSED | PostgreSQL test DB | `castaminofen_phase32_test` |
| Prisma migrate deploy 25 migrations | PASSED | test DB | 25 migrations applied |
| Prisma client generate | PASSED | API | generated client |
| API health live | PASSED | real API | HTTP 200 |
| API health ready | PASSED | real API | database/redis/objectStorage ok |
| API register/login | PASSED | real API + test DB | HTTP 201 |
| Catalog episode/podcast/latest | PASSED | real API + test DB | HTTP 200 |
| MinIO public WAV GET | PASSED | real MinIO | 200, 160044, audio/x-wav |
| MinIO CORS | PASSED | real MinIO | Allow-Origin localhost |
| Direct real MinIO SW cache | PASSED | Chromium + real SW | loaded 160044; cache 160044 |
| UI Login real API | PASSED | Chromium + real API | Logged-in account menu |
| UI Download to Library | FAILED | Chromium + real API/MinIO | button disabled, no Downloaded label |
| UI Library Offline Playback | NOT RUN | UI test stopped at Download | |
| UI Offline Seek | NOT RUN | UI test stopped at Download | |
| Storage Eviction | NOT RUN | — | |
| Download Failure Matrix | NOT RUN | — | |
| Quota/Storage Pressure | NOT RUN | — | |
| Reconnection Refresh/me | NOT RUN | — | |
| Progress Sync real browser | NOT RUN | — | |
| Service Worker Update lifecycle | NOT RUN | — | |
| PWA Installation GUI | BLOCKED | Headless Chromium | OS GUI unavailable |
| Player Restart browser | NOT RUN | — | |
| Data Isolation A/B | NOT RUN | — | |
| Full Redis isolation | NOT RUN | — | |
| Full Worker integration | NOT RUN | — | |
| Web Unit Tests | NOT RUN در این مرحله | قبلاً Phase 3.1 PASSED | |
| API Unit Tests | NOT RUN در این مرحله | قبلاً Phase 3.1 PASSED | |
| Web/API Lint | NOT RUN در این مرحله | قبلاً Phase 3.1 PASSED | |
| `git diff --check` | PASSED | git | final diff check |

## G. Browser Verification

| Scenario | Status | Evidence |
|---|---|---|
| Real UI Login | PASSED | Logged-in account menu |
| Real Episode Page | PASSED | Test Episode heading |
| Full Player expand | PASSED | Full Player dialog |
| UI Download click | FAILED | button disabled/no Downloaded |
| Direct SW cache real MinIO | PASSED | loaded/cache 160044 |
| Library Offline Playback | NOT RUN | stopped at download |
| Offline Seek | NOT RUN | stopped at download |
| Browser Restart | NOT RUN | |
| PWA Install | BLOCKED | Headless Chromium |
| SW Update | NOT RUN | |

## H. Security Verification

- Test user واقعی/سensitive نبود؛ ایمیل `.test` و password آزمایشی.
- هیچ Production secret استفاده نشد.
- API JWT/IP secrets آزمایشی.
- Database test جداگانه.
- Token در LocalStorage بررسی نشد؛ این مرحله Security Data Isolation NOT RUN است.
- A/B user isolation NOT RUN.
- Logout/cache ownership NOT RUN.
- Private API cache prevention NOT RUN.

## I. Performance and Storage

- WAV واقعی 160044 bytes.
- Direct SW cache loaded 160044.
- Cache match 160044.
- UI download unresolved.
- Storage eviction/quota/pressure NOT RUN.
- Download failure matrix NOT RUN.
- Concurrent downloads/race condition NOT RUN.

## J. Remaining Issues

### Critical
- UI Download واقعی unresolved؛ Full offline UI acceptance ناموفق.

### High
- UI Library Offline Playback/Seek NOT RUN.
- Storage eviction/quota/failure matrix NOT RUN.
- Reconnection refresh/me NOT RUN.
- Progress Sync real browser NOT RUN.
- SW update lifecycle NOT RUN.
- Data isolation A/B NOT RUN.

### Medium
- Player Restart browser NOT RUN.
- Full Redis isolation NOT RUN.
- Worker integration NOT RUN.
- PWA GUI install BLOCKED.

### Low
- Test report artifacts cleanup.
- Diagnostics UI.

## K. Deployment Requirements

- HTTPS یا localhost برای SW.
- `/sw.js`, manifest و scope `/`.
- API refresh cookie SameSite/Secure/domain production سازگار.
- CORS برای audio host و Range/Accept-Ranges.
- PostgreSQL/Redis/MinIO production secrets secret manager.
- test database جداگانه.
- SW update cache version management.
- PWA install HTTPS/GUI.

## L. Final Acceptance

| معیار | وضعیت |
|---|---|
| Integration environment reproducible | PASSED |
| UI Download to Library | FAILED |
| Offline Playback actual | NOT RUN |
| Storage Eviction | NOT RUN |
| Download Failure Matrix | NOT RUN |
| Reconnection real backend | NOT RUN |
| Progress Sync | NOT RUN |
| SW Update | NOT RUN |
| PWA Install | BLOCKED |
| Player Persistence Browser | NOT RUN |
| Data Isolation | NOT RUN |
| Regression | NOT RUN در این مرحله |
| Remaining issues documented | PASSED |

## M. Next Phase Recommendation

Phase 4 قبل از شروع باید UI Download unresolved را حل کند. اولویت:
1. Instrument `downloadEpisodeOffline` ready/active/MessageChannel/port/onmessage/index write.
2. UI test timeout و error surface.
3. UI Download real pass.
4. Library offline playback/seek.
5. Storage eviction/quota/failure.
6. Reconnection/progress sync.
7. SW update.
8. Player restart.
9. Data isolation.
10. PWA GUI install.

این مرحله آمادگی Phase 4 را فقط برای Infrastructure و Direct SW cache تأیید می‌کند؛ UI Offline Integration هنوز Production Ready نیست.
