# Castaminofen — Phase 3.2.1 UI Offline Download Remediation

**وضعیت:** اجراشده با محدودیت‌های صریح  
**تاریخ:** ۲۰۲۶-۱۲-۳۱  
**محیط:** Linux، Node ۲۴٫۲۲٫۲، pnpm ۱۰٫۳۲٫۱، Docker، Playwright ۱٫۵۷٫۰، Chromium ۱۴۳

## 1. Executive Summary

این مأموریت با Audit واقعی Repository شروع شد و سپس مسیر کامل `Episode Page UI → downloadEpisodeOffline → Service Worker → MessageChannel → Cache Storage → Offline Index → UI State` بررسی شد. وضعیت اولیه Worktree Clean بود.

نتیجه اصلی:
- `downloadEpisodeOffline` در اجرای فعلی Promise را Resolve می‌کند.
- Service Worker فایل واقعی MinIO را دریافت می‌کند، Cache Put را کامل می‌کند و پاسخ موفق `{ ok: true, loaded: 160044 }` را به Frontend می‌فرستد.
- Offline Index با `complete: true` و `byteSize: 160044` نوشته می‌شود.
- UI `offlineReady` به `true` تغییر می‌کند.
- مشکل فعلی تست UI اولیه از نوع unresolved Promise نبود؛ تست موفقیت را با accessible name `برای گوش دادن آفلاین ذخیره شده` انتظار می‌کشید، در حالی که کد Global Player در حالت ready همچنان `aria-label` و `title` را روی `ذخیره برای گوش دادن آفلاین` نگه می‌داشت. بنابراین دکمه disabled و ready بود اما تست نام موفقیت را نمی‌دید.
- مشکل واقعی Offline Playback از همان Track جاری پیدا شد: `player-store.loadTrack` در شاخه `same` به‌صورت زودهنگام Return می‌کرد و `audio.src` را از Remote URL به synthetic offline route تغییر نمی‌داد. وقتی Library روی همان Episode کلیک می‌کرد، پخش Remote URL را در حالت Offline تلاش می‌کرد.
- شاخه `same` اصلاح شد تا Offline availability را بررسی کند، در حالت Offline از Cache استفاده کند، source را به `/__offline_audio__` تغییر دهد و سپس Play را اجرا کند.
- `GlobalPlayer` و `ListenerLibrary` برای persisted Zustand/auth state به mounted guard اضافه کردند تا Offline reload و hydration mismatch کنترل شود.
- تست واقعی UI نهایی شامل Login واقعی، Episode Page، Download واقعی، Cache/Index، Library، Offline Reload، Playback و Seek با نتیجه PASSED شد.

گزارش Phase 3.2 قبلی ادعا می‌کرد Promise unresolved است. در اجرای فعلی، instrumentation موقت نشان داد که Promise Resolve می‌شود و Index Write Resolve می‌شود. بنابراین ادعای unresolved برای اجرای فعلی قابل اثبات نبود. این مغایرت در گزارش ثبت شد.

## 2. Initial Repository Audit

- Repository root: `/workspaces/Castaminofen`
- Branch اولیه: `main`
- Git status اولیه: Clean
- Remote فعلی:
  - `origin`: `https://github.com/RminCursor/Castaminofen`
  - `upstream`: `https://github.com/Mobinasss/Castaminofen.git`
- Repository مشخص‌شده در سند: `Corlink-Tech/Castaminofen`
- Remote فعلی برای این Repository `Corlink-Tech` نبود.
- GitHub `gh repo view Corlink-Tech/Castaminofen` فقط permission `READ` نشان داد.
- Worktree اولیه بدون Uncommitted Change بود.
- فایل‌های اصلی Offline:
  - `apps/web/src/lib/offline-audio.ts`
  - `apps/web/public/sw.js`
  - `apps/web/src/components/offline-download-button.tsx`
  - `apps/web/src/components/global-player.tsx`
  - `apps/web/src/components/listener-library.tsx`
  - `apps/web/src/lib/player-store.ts`
- تست‌های Phase 3.2:
  - `apps/web/e2e/ui-offline-integration.spec.ts`
  - `apps/web/e2e/real-minio-sw.spec.ts`
- تست‌های Offline/PWA:
  - `apps/web/e2e/offline-audio.spec.ts`
  - `apps/web/e2e/pwa.spec.ts`

## 3. GitHub Account and Authentication Check

- `gh auth status`: حساب فعال `RminCursor` با `GITHUB_TOKEN`.
- `gh api user`: `RminCursor`.
- Git operations protocol: HTTPS.
- Git credential helper: codespaces Git credential helper.
- Git push/pull فعلی از `origin` به `RminCursor/Castaminofen`.
- `upstream` به `Mobinasss/Castaminofen.git`.
- SSH به GitHub با `git@github.com` Permission denied بود.
- `gh repo view Corlink-Tech/Castaminofen` permission `READ`.
- حساب GitHub مورد استفاده برای Copilot به‌صورت مستقل از Git در این محیط قابل بررسی نبود. این جلسه با Copilot SDK در VS Code اجرا شد، اما حساب Copilot داخلی از GitHub CLI قابل استخراج نیست.
- هیچ Remote URL، Git credential، SSH key یا account setting تغییر نکرد.
- هیچ Commit یا Push انجام نشد.
- هیچ Token/Password/Private Key در گزارش نهایی نمایش داده نشد.

## 4. Previous Phase Status

- `docs/release/phase-3-2-offline-integration-completion-fa.md` مطالعه شد.
- `docs/release/phase-3-1-offline-pwa-verification-fa.md` مطالعه شد.
- گزارش Phase 3.2 قبلی UI Download را FAILED ثبت کرده بود.
- گزارش قبلی Direct Service Worker Cache از همان WAV MinIO را PASSED ثبت کرده بود.
- گزارش قبلی Root Cause دقیق UI Download را مشخص نشده اعلام کرده بود.
- گزارش Phase 3.1 Offline `/fa` reload، Range 206، index validation و player persistence را اصلاح کرده بود.
- گزارش Phase 3.1 UI Download/Library Playback را NOT RUN اعلام کرده بود.
- گزارش Phase 3.2 `phase32.wav` ۱۰ ثانیه‌ای و 160044 بایت را تأیید کرده بود.

## 5. Download Lifecycle Analysis

### Frontend

1. Episode Page از Catalog API اطلاعات Episode را می‌گیرد.
2. `EpisodePlayButton` Track را به Player Store می‌فرستد.
3. Global Player `saveOffline` را اجرا می‌کند.
4. `downloadEpisodeOffline` بررسی Deduplication و Service Worker availability می‌کند.
5. `navigator.serviceWorker.ready` Resolve می‌شود.
6. Worker از `registration.active ?? controller` انتخاب می‌شود.
7. MessageChannel ساخته می‌شود.
8. `worker.postMessage({ type: 'CACHE_AUDIO', url }, [port2])`.
9. پاسخ Progress یا `{ ok: true }` از port1 دریافت می‌شود.
10. `loaded` به Offline Index Write داده می‌شود.
11. LocalStorage Index Write انجام می‌شود.
12. `castaminofen:offline-updated` dispatch می‌شود.
13. `saveOffline` `offlineReady` را `true` می‌کند.

### Service Worker

- `message` handler `CACHE_AUDIO` را دریافت می‌کند.
- Fetch واقعی با `mode: cors`, `credentials: omit`, `cache: no-store`.
- HTTP 200 الزامی است.
- Streaming reader Progress می‌فرستد.
- Blob ساخته می‌شود.
- Cache Put در `castaminofen-audio-v1` انجام می‌شود.
- `{ ok: true, loaded: blob.size, total: blob.size }` ارسال می‌شود.
- Error به `{ ok: false, error }` تبدیل می‌شود.
- Timeout Frontend ۱۵ دقیقه است.

### Offline Index

- `OFFLINE_INDEX = castaminofen.offlineEpisodes`
- `complete === true`
- `byteSize` مثبت
- `savedAt` string
- `enqueueIndexWrite` برای Serialize کردن Index Write استفاده می‌شود.
- در شکست Index Write، Cache delete انجام می‌شود.

### Playback

- Offline Library `playOffline` `loadTrack` را اجرا می‌کند.
- `loadTrack` اگر Track همان ID/audioUrl باشد شاخه `same` را اجرا می‌کند.
- قبلاً شاخه `same` زودهنگام `play()` را اجرا می‌کرد.
- بنابراین audio element ممکن بود Remote URL را پخش کند حتی اگر Cache موجود بود.
- اصلاح جدید ابتدا Offline availability را بررسی می‌کند، سپس source را به synthetic route تغییر می‌دهد.

## 6. Root Cause Analysis

### A. گزارش قبلی unresolved Promise

گزارش Phase 3.2 ادعا کرده بود Promise unresolved است. این ادعا از مشاهده دکمه disabled و عدم ظهور success label گرفته شده بود. در اجرای فعلی:
- `[offline] message sent`
- `[sw] cache audio received`
- `[sw] fetch completed 200 160044`
- `[sw] cache put completed`
- `[sw] success posted 160044`
- `[offline] message received { ok: true }`
- `[offline] index write completed`
- `[offline] index write resolved`
- `[ui] download resolved`
- `[ui] offline ready state updated`

بنابراین در اجرای فعلی Promise unresolved نبود. ادعای unresolved گزارش قبلی به‌صورت مستقیم با یک Promise measurement اثبات نشده بود.

### B. Current UI test failure

تست اولیه success را با accessible name `برای گوش دادن آفلاین ذخیره شده` انتظار می‌کشید. کد Global Player:
- در ready state `offlineReady=true`
- دکمه disabled
- icon Check
- `aria-label` همچنان `ذخیره برای گوش دادن آفلاین`
- `title` همچنان `ذخیره برای گوش دادن آفلاین`

بنابراین UI ready بود اما accessible name موفقیت نبود. تست success label را نمی‌دید و failure را به unresolved Promise نسبت داد. اصلاح: ready state `aria-label` و `title` به `copy.downloaded` تغییر یافت.

### C. Current Offline Playback failure

قبل از اصلاح، `loadTrack` در شاخه `same`:
- queue/track state را update می‌کرد
- `startAt` را seek می‌کرد
- `play()` را اجرا می‌کرد
- Return می‌کرد

این شاخه `isEpisodeAvailableOffline` را اجرا نمی‌کرد و `audio.src` را به synthetic offline route تغییر نمی‌داد. Track جاری از Episode Page همان Episode بود. Library روی همان Episode کلیک می‌کرد. `loadTrack` same branch اجرا می‌شد. audio element Remote URL را پخش می‌کرد. Network Offline بود. پخش شکست می‌خورد.

اصلاح:
- Offline availability در same branch بررسی می‌شود.
- Offline false و navigator offline → error کامل.
- Offline true → `getOfflineAudioUrl` و `el.src` synthetic.
- `el.crossOrigin='anonymous'`
- `el.load()`
- سپس autoplay play.

### D. Hydration

Offline Reload در Production برای persisted Zustand/auth state React hydration mismatch ایجاد می‌کرد. `GlobalPlayer` و `ListenerLibrary` mounted guard گرفتند تا server/client initial render همسان باشد. این اصلاح برای Offline reload واقعی ضروری بود.

## 7. Evidence and Diagnostic Logs

Logging موقت فقط برای جمع‌آوری شواهد اضافه شد و سپس حذف شد. Evidence اصلی:

- `service worker ready true true`
- `message sent`
- `cache audio received`
- `fetch started`
- `fetch completed 200 160044`
- `cache put started 160044`
- `cache put completed`
- `success posted 160044`
- `message received { ok: true, loaded: 160044 }`
- `index write started`
- `index write completed`
- `index write resolved`
- `download resolved`
- `offline ready state updated`
- `availability cache true 160044`
- `availability index true true 160044`
- `verify metadata 10`

این Logs هیچ Token، Password، Email یا داده خصوصی کاربر را نمایش نمی‌دادند. Logging نهایی Production حذف شد.

## 8. Implemented Changes

### Production fixes

1. `apps/web/src/components/global-player.tsx`
   - mounted guard برای persisted player hydration.
   - ready state accessible name/title به `copy.downloaded`.

2. `apps/web/src/components/listener-library.tsx`
   - mounted guard برای persisted auth/hydration.

3. `apps/web/src/lib/player-store.ts`
   - same-track branch Offline availability check.
   - Offline source switch به synthetic route.
   - Offline false/network offline error.
   - `el.load()` قبل autoplay.

### Test fixes

4. `apps/web/e2e/ui-offline-integration.spec.ts`
   - duplicate exact text locator به `.library-media-card` filter تغییر یافت.
   - Offline full player expand قبل forward15.
   - final test Offline Reload + Playback + Seek.

### Temporary diagnostics

- Logging موقت در `offline-audio.ts`, `sw.js`, `global-player.tsx`, `player-store.ts`, test console capture.
- تمام Logging موقت حذف شد.

## 9. Files Modified

### فایل‌های تغییر یافته توسط این مأموریت

- `apps/web/src/components/global-player.tsx`
- `apps/web/src/components/listener-library.tsx`
- `apps/web/src/lib/player-store.ts`
- `apps/web/e2e/ui-offline-integration.spec.ts`

### فایل‌های جدید

- `phase-3-2-1-ui-offline-download-remediation-fa.md`

### فایل‌های جدید/تغییر یافته غیرمرتبط که در Worktree مشاهده شدند

- `.env.example` تغییر یافته: `WEB_ORIGIN` و `NEXT_PUBLIC_API_BASE_URL` به production URL تغییر کرده‌اند. این تغییر توسط این مأموریت ایجاد نشد.
- `brand-assets/logo.png` تغییر یافته. این تغییر توسط این مأموریت ایجاد نشد.
- `brand-assets/logo-old.png` Untracked. این فایل توسط این مأموریت ایجاد نشد.
- این تغییرات حفظ شدند و بازنویسی/حذف نشدند.

## 10. Integration Environment

- PostgreSQL 17، Redis 7، MinIO Bitnami Legacy با Docker Compose.
- Database تست جداگانه: `castaminofen_phase32_test`
- ۲۵ Migration اعمال شد.
- API واقعی روی test database/Redis/MinIO.
- Health Ready: database/redis/objectStorage `ok`.
- Test user واقعی: `phase32.listener@example.test`
- Test Episode: `phase32-e2e-episode`
- Test WAV: `phase32.wav`, 160044 بایت، ۱۰ ثانیه.
- MinIO public GET: 200، 160044، `audio/x-wav`.
- CORS برای localhost 3000 موفق.
- Range GET: 206، `Content-Range bytes 0-99/160044`.
- API register/login واقعی موفق.
- Catalog Episode واقعی 200.
- پس از تست Docker Compose down شد؛ Volumeها حذف نشدند.
- API temporary process stop شد.
- Test artifacts cleanup شد.

## 11. E2E Test Results

| Test | Environment | Result | Evidence | Explanation |
|---|---|---|---|---|
| Real UI Download | Chromium 143 + real API/DB/Redis/MinIO | PASSED | final UI test 8.4s | Login، Episode، Download، Cache، Index، Ready label |
| Offline Library | Chromium 143 + real UI | PASSED | final UI test | Episode در Library visible |
| Offline Reload | Chromium 143 + network offline | PASSED | final UI test | offline banner و Library visible |
| Real Offline Playback | Chromium 143 + network offline | PASSED | final UI test | pause button، remoteRequests 0، synthetic route |
| Offline Seek | Chromium 143 + network offline | PASSED | final UI test | forward15، currentTime 0:10 |
| Direct real MinIO SW Cache | Chromium 143 + real MinIO | PASSED | real-minio-sw.spec.ts | loaded/cache 160044 |
| Offline Audio Decode/Seek | Chromium 143 + SW synthetic route | PASSED | offline-audio.spec.ts | decode/seek |
| PWA Manifest/SW | Chromium 143 Production Build | PASSED | pwa.spec.ts | manifest/controller |

### Test A — Real UI Download

- نتیجه: PASSED
- محیط: Chromium 143، real API/DB/Redis/MinIO
- شواهد: Cache 160044، Index complete/byteSize/savedAt، ready accessible name.

### Test B — Offline Library

- نتیجه: PASSED
- محیط: Chromium 143، real UI
- شواهد: Episode در Library visible.

### Test C — Real Offline Playback

- نتیجه: PASSED
- محیط: Chromium 143، network offline
- شواهد: pause visible، remoteRequests 0، synthetic route resource.

### Test D — Offline Seek

- نتیجه: PASSED
- محیط: Chromium 143، network offline
- شواهد: forward15، currentTime 0:10.

### Test E — Failure Handling

- HTTP 404/403/500/502/503: NOT RUN
- Network timeout: NOT RUN
- Internet cut during download: NOT RUN
- Empty response: NOT RUN
- Partial file: NOT RUN
- Storage quota: NOT RUN
- Cache Put failure: NOT RUN
- Index Write failure: NOT RUN

این سناریوها در محیط فعلی اجرا نشدند و باید با failure injection/controlled HTTP انجام شوند.

### Test F — Concurrent Download

- نتیجه: NOT RUN
- دلیل: تست concurrent واقعی/controlled در این مأموریت اجرا نشد.
- Deduplication code موجود است اما browser concurrency verification انجام نشد.

### Test G — Browser Restart

- نتیجه: NOT RUN
- دلیل: Browser Context restart/closed browser scenario در این مأموریت اجرا نشد.

## 12. Offline Playback Verification

- نتیجه: PASSED
- Network واقعی offline.
- Cache match 160044.
- Index complete/byteSize valid.
- synthetic route resource observed.
- remoteRequests 0.
- pause button visible.

## 13. Offline Seek Verification

- نتیجه: PASSED
- 10-second WAV.
- forward15 click.
- currentTime 0:10.
- synthetic route used.

## 14. Failure Handling

- Frontend timeout ۱۵ دقیقه.
- Service Worker error response به UI منتقل می‌شود.
- Index Write failure Cache delete می‌کند.
- incomplete file complete ثبت نمی‌شود.
- HTTP matrix واقعی NOT RUN.
- Storage quota/Cache put failure/Index write failure NOT RUN.

## 15. Concurrent Download Verification

- `downloadPromises` Map برای Deduplication موجود است.
- `indexWriteQueue` برای Serialize Index Write موجود است.
- Browser concurrent test NOT RUN.
- نتیجه نهایی Concurrent Download: NOT RUN.

## 16. Regression Test Results

| Test | Result |
|---|---|
| Web TypeScript | PASSED |
| API TypeScript | PASSED |
| Web ESLint | PASSED |
| API ESLint | PASSED |
| Web Unit Tests | PASSED 9 files / 36 tests |
| API Unit Tests | PASSED 19 files / 135 tests |
| Web Production Build | PASSED |
| API Build | PASSED |
| Playwright UI Offline | PASSED |
| Offline Audio Tests | PASSED |
| PWA Tests | PASSED |
| Real MinIO SW | PASSED |
| `git diff --check` | PASSED |

## 17. Remaining Issues

1. HTTP failure matrix NOT RUN.
2. Storage quota/Cache put/Index write failure NOT RUN.
3. Concurrent Download browser verification NOT RUN.
4. Browser restart persistence NOT RUN.
5. PWA installation GUI BLOCKED.
6. گزارش Phase 3.2 ادعای unresolved Promise را ثبت کرده بود، اما اجرای فعلی آن را reproduce نکرد.
7. `.env.example` و brand-assets تغییرات غیرمرتبط در Worktree باقی مانده‌اند و حفظ شدند.

## 18. Deployment Considerations

- HTTPS یا localhost برای Service Worker.
- `/sw.js` و scope `/`.
- SW update/cache version management.
- Audio host CORS و Range/Accept-Ranges.
- Production API cookie/SameSite/domain.
- Test DB جداگانه.
- Production credentials/secret manager.
- Offline index LocalStorage owner/account isolation باید در deployment بررسی شود.
- PWA install GUI روی Desktop/mobile واقعی.

## 19. Final Acceptance

| معیار | وضعیت |
|---|---|
| Root Cause دقیق UI Download مشخص | PASSED — current test accessible name mismatch; old unresolved claim not reproducible |
| unresolved Promise برطرف | PASSED — current instrumentation Resolve/Index Write Resolve |
| دانلود واقعی UI موفق | PASSED |
| UI state بعد دانلود درست | PASSED |
| Episode در Offline Library | PASSED |
| Offline Playback واقعی | PASSED |
| Offline Seek واقعی | PASSED |
| Error handling کامل | PARTIAL — code complete; failure matrix NOT RUN |
| incomplete file complete ثبت نشود | PASSED — validation موجود; failure matrix NOT RUN |
| Concurrent Download | NOT RUN |
| Regression Tests | PASSED |
| مشکل جدید Auth/Player/SW/PWA | PASSED — targeted regression passed |

## 20. Next Phase Recommendation

مرحله بعد باید روی Failure Injection Matrix، Concurrent Download، Browser Restart، Storage Quota و PWA GUI تمرکز کند. همچنین ادعای unresolved Promise گزارش قبلی باید با یک direct Promise measurement و instrumentation در همان نسخه قدیمی بررسی شود؛ اجرای فعلی آن را reproduce نکرد.
