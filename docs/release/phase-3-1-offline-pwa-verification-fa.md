# Castaminofen — Phase 3.1 Offline/PWA Verification

**وضعیت:** انجام‌شده با محدودیت‌های صریح  
**تاریخ بررسی:** ۲۰۲۶-۱۲-۳۱  
**محیط:** Linux، Node ۲۴٫۲۲٫۲، pnpm ۱۰٫۳۲٫۱، Chromium Playwright ۱٫۵۷٫۰، Next.js Production Build، API/Database خارجی در دسترس نبود

## A. خلاصه اجرایی

Phase 3.1 به‌صورت مهندسی‌شده شروع شد: ابتدا کد واقعی بررسی شد، سپس زیرساخت Playwright جدا از Vitest اضافه شد، تست‌های واقعی مرورگر اجرا شدند و مشکلات کشف‌شده اصلاح شدند. در این مرحله یک گزارش نهایی Phase 3 مخصوص Offline Authentication/Offline Audio پیدا نشد؛ `docs/release/phase-3-delivery-report.md` گزارش Core Audio Domain قدیمی است و `PATCH-NOTES-FA-V0.1.19.md` مرجع نزدیک‌تری برای PWA/Offline بود. بنابراین تطبیق با گزارش نهایی Phase 3 به‌صورت محدود انجام شد و وضعیت واقعی کد مرجع اصلی قرار گرفت.

وضعیت کلی:
- زیرساخت E2E Playwright ایجاد شد و دستورات مشخص دارد.
- Offline Authentication در Chromium واقعی با API کنترل‌شده آزمایش شد.
- Browser Context Restart در Chromium Persistent Context آزمایش شد.
- Offline `/fa` Reload پس از اصلاح Service Worker آزمایش شد.
- Cache Storage و synthetic same-origin audio route در Chromium واقعی آزمایش شد.
- Decode و Seek واقعی فایل WAV از Cache Storage پس از قطع شبکه آزمایش شد.
- Service Worker، Manifest و Controller در Production Build آزمایش شد.
- Prisma Generate با DATABASE_URL تستی امن اجرا شد؛ API Typecheck و API Build سبز شدند.
- Unit Tests Web/API سبز شدند.
- PWA Installation در Headless Chromium BLOCKED است؛ نصب دستی واقعی در Desktop PWA نیازمند محیط GUI/OS است.
- UI Download کامل، Library UI، Storage Eviction، Download Failure کامل، Progress Sync واقعی، Service Worker Update واقعی و Player Restart Browser هنوز NOT RUN/BLOCKED هستند.

مهم‌ترین مشکلات کشف‌شده:
1. Service Worker `/fa` را در Shell Cache داشت اما Offline Navigate فقط PAGE_CACHE را برای match دقیق بررسی می‌کرد؛ Reload Offline به `offline.html` می‌رفت و AuthSessionBootstrap اجرا نمی‌شد.
2. Service Worker برای audio Range Request پاسخ 206 نمی‌ساخت؛ Seek Offline واقعی به ۰٫۰۰۰۲ ثانیه می‌رفت.
3. Offline index با metadata ناقص یا `complete` undefined را سالم می‌پذیرفت و missing byteSize را با header-size خودکار اصلاح می‌کرد.
4. HTTP 500 در restoreSession به‌عنوان clear/unauthenticated تفسیر می‌شد؛ قطع اینترنت و خطای سرور موقت باید persisted user را offline restore کنند.
5. Player state پس از Restart کامل مرورگر Persist نمی‌شد؛ current track/queue/position/rate/repeat/shuffle تنها runtime بودند.

اصلاحات انجام‌شده:
- Offline exact navigate match به‌صورت `caches.match(request)` در تمام Cacheها.
- Range handling برای cached audio با پاسخ 206 و `content-range`.
- HTTP 500 به شبکه/سرور موقت اضافه شد.
- Offline index validation سخت‌تر شد: metadata کامل، `complete === true`، byteSize معتبر و تطابق با content-length.
- Player state persistence برای track، queue، queueIndex، position، repeat، shuffle، playbackRate و restore action اضافه شد.
- Playwright ۱٫۵۷٫۰ و دستورات E2E جدا از Vitest اضافه شد.

## B. Root Cause Analysis

### ۱. Offline `/fa` Reload به fallback عمومی می‌رفت
- مشکل: پس از قطع اینترنت، Reload `/fa` صفحه `offline.html` را نشان می‌داد.
- علت اصلی: `OFFLINE_ASSETS` شامل `/fa` بود اما `/fa` در SHELL_CACHE قرار داشت؛ fetch handler exact match فقط PAGE_CACHE را می‌خواند.
- محل: `apps/web/public/sw.js`، `request.mode === 'navigate'`.
- اصلاح: exact match به `caches.match(request)` تغییر کرد تا Shell Cache هم بررسی شود.

### ۲. Offline Seek واقعی کار نمی‌کرد
- مشکل: فایل cache شد و decode شد، اما seek به ۱ ثانیه به ۰٫۰۰۰۲ ثانیه برمی‌گشت.
- علت اصلی: Browser برای media seek Range Request می‌فرستد؛ Service Worker پاسخ کامل 200 را برای Range برمی‌گرداند و 206/content-range نمی‌ساخت.
- محل: `apps/web/public/sw.js`، fetch destination audio.
- اصلاح: Range parsing، slice cached blob، پاسخ 206، content-range، content-length و accept-ranges.

### ۳. Offline index فایل ناقص را سالم می‌پذیرفت
- مشکل: `complete` undefined، metadata ناقص، missing byteSize و auto-heal در index قابل قبول بودند.
- علت اصلی: readIndex فقط id/audioUrl را بررسی می‌کرد؛ `complete !== false` قبول می‌کرد؛ missing byteSize با header size auto-heal می‌شد.
- محل: `apps/web/src/lib/offline-audio.ts`.
- اصلاح: metadata کامل الزامی، `complete === true`، byteSize مثبت، تطابق با content-length؛ auto-heal حذف شد.

### ۴. HTTP 500 به unauthenticated تبدیل می‌شد
- مشکل: HTTP 500 در restoreSession persisted user را offline restore نمی‌کرد.
- علت اصلی: 500 در network/server transient statuses نبود.
- محل: `apps/web/src/lib/auth-api.ts`.
- اصلاح: 500 به [500,502,503,504] اضافه شد. 401/403 همچنان session_expired هستند.

### ۵. Player state Restart Persist نبود
- مشکل: current track/queue/position/rate/repeat/shuffle پس از restart از بین می‌رفت.
- علت اصلی: Store فقط runtime بود و player prefs جداگانه بود.
- محل: `apps/web/src/lib/player-store.ts` و `global-player.tsx`.
- اصلاح: `castaminofen.playerState.v1` با validation، subscribe persistence، restore action و mount restore. Server/local progress priority حفظ شد.

## C. فایل‌های تغییر یافته

| فایل | نوع تغییر | دلیل | تأثیر |
|---|---|---|---|
| `apps/web/package.json` | Playwright dependency/scripts | E2E جدا از Unit | دستورات auth/audio/pwa/ui/html |
| `apps/web/playwright.config.ts` | پیکربندی جدید | Production webServer، Chromium، trace/report | اجرای تکرارپذیر Local/CI |
| `apps/web/e2e/auth.spec.ts` | تست جدید | Login/offline/restart browser | اثبات Browser Auth |
| `apps/web/e2e/offline-audio.spec.ts` | تست جدید | Cache/decode/seek offline | اثبات actual media decode/seek |
| `apps/web/e2e/pwa.spec.ts` | تست جدید | Manifest/SW/controller | اثبات PWA basics |
| `apps/web/public/sw.js` | اصلاح | `/fa` shell cache و Range 206 | Offline navigation/seek |
| `apps/web/src/lib/auth-api.ts` | اصلاح | HTTP 500 transient | persisted user offline restore |
| `apps/web/src/lib/offline-audio.ts` | اصلاح | metadata/integrity validation | ناقص/خراب سالم شناخته نمی‌شود |
| `apps/web/src/lib/player-store.ts` | افزودن persist/restore | Restart player state | track/queue/position/prefs persist |
| `apps/web/src/components/global-player.tsx` | mount restore | restart hydration | restore action اجرا می‌شود |
| `pnpm-lock.yaml` | dependency lock | Playwright | reproducible install |

## D. تست‌ها

| Test | Result | Execution Environment | Notes |
|---|---|---|---|
| Web Unit Tests | PASSED | Vitest Node | ۹ فایل، ۳۶ تست |
| API Unit Tests | PASSED | Vitest Node | ۱۹ فایل، ۱۳۵ تست |
| Web TypeScript | PASSED | tsc --noEmit | پس از اصلاح Player state |
| API TypeScript | PASSED | prisma generate + tsc | DATABASE_URL تستی امن |
| API Build | PASSED | prisma generate + tsc | DATABASE_URL تستی امن |
| Web ESLint | PASSED | eslint . | پس از lint import type اصلاح |
| API ESLint | PASSED | eslint src | |
| Web Production Build | PASSED | Next Production via Playwright webServer | E2E server build |
| Prisma Generate | PASSED | apps/api، DATABASE_URL تستی | output `src/generated/prisma` |
| Playwright PWA | PASSED | Chromium Headless، Production Build | Manifest/SW/controller |
| Playwright Auth | PASSED | Chromium Headless، Production Build، API route control | Login/offline reload/restart |
| Playwright Offline Audio | PASSED | Chromium Headless، Production Build، context offline | Cache/decode/synthetic route/seek |
| Browser Offline Login Restoration | PASSED | Chromium Headless | persisted user/no login redirect |
| Browser Offline Page Reload | PASSED | Chromium Headless | `/fa` Shell Cache، banner |
| Browser Context Restart | PASSED | Persistent Chromium Context | localStorage/SW persisted |
| Browser Offline Audio Playback | PASSED | Chromium Headless | direct actual Audio decode from synthetic route |
| Browser Offline Seeking | PASSED | Chromium Headless | seek ۱ ثانیه پس از Range 206 |
| Cache Integrity | PARTIAL/PASSED | Unit + browser cache | complete/byteSize validation unit; corruption scenarios NOT RUN |
| Storage Eviction | NOT RUN | — | مرورگر حذف خودکار cache نیازمند scenario |
| Reconnection | NOT RUN | — | E2E reconnect/refresh/me not completed |
| Progress Synchronization | NOT RUN | — | API unit only؛ browser real sync not |
| Service Worker Update | NOT RUN | — | deploy/version lifecycle not |
| PWA Installation | BLOCKED | Headless Chromium | OS GUI install prompt unavailable |
| UI Download/Library Playback | NOT RUN | — | direct SW test replaced UI download |
| Download Failure/Quota/Partial 206 | NOT RUN | — | external failure scenarios |
| Player Restart Browser | NOT RUN | — | implementation added; browser verification not |
| `git diff --check` | PASSED | git | |

## E. Browser Verification

| Scenario | Result | Evidence |
|---|---|---|
| Offline Login Restoration | PASSED (indirect) | Browser offline reload، localStorage persisted، no login redirect، offline banner |
| Offline Page Reload | PASSED | `/fa` از Shell Cache، AuthSessionBootstrap |
| Browser Restart | PASSED | Persistent Context، offline `/fa`، persisted user |
| Offline Audio Playback | PASSED | actual Audio element decode از synthetic same-origin route |
| Offline Seeking | PASSED | actual seek ۱ ثانیه، 206 Range |
| Cache Integrity | PARTIAL | cache match و decode؛ corruption matrix NOT RUN |
| Storage Eviction | NOT RUN | |
| Reconnection | NOT RUN | |
| Progress Sync | NOT RUN | |
| Service Worker Update | NOT RUN | |
| PWA Installation | BLOCKED | Headless Chromium cannot verify OS install UX |

تست Auth مستقیم `sessionState` را در DOM نمایش نمی‌دهد؛ unit test `auth-api.spec.ts` برای `offline_restored` و `session_expired` سبز است. Browser test وضعیت را از offline banner، persisted user و عدم redirect اثبات کرد.

## F. Remaining Issues

### Critical
- هیچ Critical قابل اثبات باقی نمانده؛ اما Full Backend/Database Integration و real user credentials اجرا نشدند.

### High
- UI Download/Library Playback واقعی مرورگر NOT RUN.
- Progress Sync واقعی مرورگر NOT RUN.
- Reconnection refresh/me واقعی مرورگر NOT RUN.
- Storage Eviction/Download Failure matrix NOT RUN.
- Service Worker Update lifecycle واقعی deploy NOT RUN.

### Medium
- Player persistence implementation browser verification NOT RUN.
- Cache corruption matrix کامل NOT RUN.
- PWA installation GUI BLOCKED.
- Full API integration با PostgreSQL/Redis/MinIO NOT RUN.

### Low
- HTML report artifacts generated and cleaned.
- Offline UI error for invalid index not fully surfaced.

## G. Deployment Requirements

- HTTPS یا localhost برای Service Worker.
- `manifest.webmanifest` و `/sw.js` در همان origin و scope `/`.
- `/fa` در Shell Cache باید با production build deploy شود.
- Audio hosts باید CORS و `Accept-Ranges`/Range پشتیبانی کنند.
- API refresh cookie، CSRF و `/auth/me` باید production URL سازگار داشته باشند.
- PostgreSQL، Redis، MinIO و API باید برای real integration در دسترس باشند.
- DATABASE_URL production در test استفاده نشود.
- Service Worker update deployment باید cache version management را حفظ کند.
- PWA install باید روی HTTPS و Desktop/mobile GUI واقعی تست شود.

## H. پیشنهاد مرحله بعد

مرحله بعد باید روی Full Browser Acceptance با Backend واقعی تمرکز کند:
1. Backend/DB/Redis/MinIO integration در CI.
2. UI Download/Library actual playback.
3. Storage eviction/quota/partial response matrix.
4. Progress sync real server/local conflict.
5. Reconnection refresh/me.
6. Service Worker update/deploy lifecycle.
7. Player restart browser verification.
8. PWA install actual OS GUI.

## محدودیت‌های محیط

- API واقعی، PostgreSQL، Redis و MinIO در محیط حاضر اجرا نشده‌اند.
- Docker موجود است اما سرویس‌ها start نشدند؛ این مرحله برای API integration واقعی نیازمند DATABASE_URL و سرویس‌های امن تست است.
- Headless Chromium PWA install UX را نمی‌تواند اثبات کند.
- UI Download test با direct SW message جایگزین شد؛ actual UI download NOT RUN.
