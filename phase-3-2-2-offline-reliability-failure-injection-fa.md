# Castaminofen — Phase 3.2.2 Offline Reliability & Failure Injection

**وضعیت:** اجراشده با محدودیت‌های صریح  
**تاریخ:** ۲۰۲۶-۱۲-۳۱  
**محیط:** Linux، Node ۲۴٫۲۲٫۲، pnpm ۱۰٫۳۲٫۱، Docker، Playwright ۱٫۵۷٫۰، Chromium ۱۴۳

## 1. Executive Summary

این Phase روی Reliability واقعی مسیر Offline Download تمرکز کرد. ابتدا Repository، Worktree، گزارش 3.2.1، Offline Audio، Service Worker، Player Store، Library و تست‌های موجود بررسی شد. Worktree اولیه Clean بود.

مشکلات اصلی پیدا و اصلاح شد:

1. Service Worker فقط HTTP 200 را بررسی می‌کرد و فایل Empty، Content-Type نامعتبر، Content-Length ناسازگار یا فایل ناقص را می‌توانست Cache کند.
2. Frontend پس از `{ ok: true }` فقط Index می‌نوشت و Decode واقعی Audio را بعد از Cache Put بررسی نمی‌کرد.
3. Deduplication `downloadPromises` بعد از `navigator.serviceWorker.ready` ثبت می‌شد؛ دو درخواست هم‌زمان قبل از ready می‌توانستند دو عملیات مستقل ایجاد کنند.
4. Reconciliation Cache/Index وجود داشت اما orphan Cache و invalid Index را پاک نمی‌کرد.
5. Index Write failure Cache cleanup error را silent می‌کرد.
6. Browser Restart test اولیه Library page را online cache نکرده بود؛ پس از restart offline navigate به offline.html می‌رفت.

اصلاحات:
- Validation سخت‌تر در SW برای Empty/Invalid Content-Type/Content-Length mismatch.
- Frontend decode verification بعد از Cache Put؛ در شکست decode Cache delete و Index write نادیده.
- Deduplication Promise قبل از ready ثبت شد.
- Reconciliation برای orphan Cache و invalid Index.
- Cleanup error صریح.
- Browser Restart test با cached Library page و persistent context.
- Controlled Failure Injection tests برای 403/404/500/502/503، Empty، Invalid Content-Type، Content-Length mismatch، Network interruption.
- Corrupt real UI audio test برای Decode failure cleanup.
- Browser Restart real persistent context test برای Offline Library/Playback/Seek.

## 2. وضعیت Repository در ابتدای مأموریت

- Branch: `main`
- Git status اولیه: Clean
- Remote بررسی نشد و تغییر نکرد.
- هیچ GitHub/Account/Permission بررسی شد.
- هیچ Commit/Push/Remote/Credential تغییر نکرد.
- گزارش‌های موجود:
  - `docs/release/phase-3-1-offline-pwa-verification-fa.md`
  - `docs/release/phase-3-2-offline-integration-completion-fa.md`
  - `phase-3-2-1-ui-offline-download-remediation-fa.md`
  - `docs/release/phase-3-delivery-report.md`
- فایل‌های اصلی Offline:
  - `apps/web/src/lib/offline-audio.ts`
  - `apps/web/public/sw.js`
  - `apps/web/src/components/global-player.tsx`
  - `apps/web/src/components/listener-library.tsx`
  - `apps/web/src/lib/player-store.ts`
  - `apps/web/e2e/ui-offline-integration.spec.ts`

## 3. وضعیت قبلی و تغییرات Phaseهای گذشته

- Phase 3.2.1 UI Download/Library/Playback/Seek را PASSED کرده بود.
- Phase 3.2.1 Root Cause UI success label mismatch را پیدا کرده بود.
- Phase 3.2.1 same-track player source switching را اصلاح کرده بود.
- Phase 3.2.1 گزارش کرده بود unresolved Promise قبلی reproduce نشد.
- Phase 3.1 Range 206، offline `/fa`, index validation و player persistence را اصلاح کرده بود.
- این Phase موفقیت‌های Phase 3.2.1 را بازنویسی نکرد و روی Reliability/Failure Injection ادامه داد.

## 4. معماری بخش Offline قبل از تغییرات

`UI → downloadEpisodeOffline → navigator.serviceWorker.ready → MessageChannel → CACHE_AUDIO → fetch → Cache.put → success → Index Write`.

- `downloadPromises` Map برای Deduplication.
- `indexWriteQueue` برای Serialize Index.
- Cache `castaminofen-audio-v1`.
- Index `castaminofen.offlineEpisodes`.
- Offline playback synthetic route `/__offline_audio__`.
- SW Range 206 handling.
- `isEpisodeAvailableOffline` Cache/Header/Index/Decode validation.
- `listValidOfflineEpisodes` invalid entries را filter می‌کرد.

## 5. مشکلات و Root Causeهای شناسایی‌شده

### HTTP/Empty/Invalid

Root Cause: SW فقط status 200 را بررسی می‌کرد. `response.blob()` می‌توانست Empty/Invalid/Partial را Cache کند. `Content-Length` mismatch بررسی نمی‌شد. Invalid Content-Type بررسی نمی‌شد.

### Corrupt Audio

Root Cause: SW نمی‌تواند Decode واقعی انجام دهد. Frontend پس از Cache Put `verifyOfflineAudio` را اجرا نمی‌کرد. فایل valid content-type ولی corrupt می‌توانست Cache/Index Complete شود.

### Concurrent Dedup

Root Cause: `downloadPromises.set` بعد از ready/worker selection انجام می‌شد. دو concurrent call قبل از ready هر دو ادامه می‌دادند و Map هنوز موجود نبود.

### Reconciliation

Root Cause: `listValidOfflineEpisodes` فقط invalid entries را filter می‌کرد؛ orphan Cache و invalid complete entries را cleanup نمی‌کرد.

### Browser Restart

Root Cause: test restart ابتدا Library page را online cache نکرده بود. Offline navigate برای `/fa/library` cache exact match نداشت و offline.html fallback شد. این یک test setup failure بود، نه محصول.

## 6. اصلاحات انجام‌شده

1. SW:
   - invalid content-type reject
   - empty blob reject
   - content-length mismatch reject
   - 250 MB limit
   - HTTP status error

2. Frontend:
   - Cache Put success بعد از `verifyOfflineAudio`
   - decode failure Cache delete
   - INVALID_AUDIO_MESSAGE
   - Index write failure Cache cleanup explicit

3. Dedup:
   - task immediately create
   - Map set before ready await
   - concurrent same URL share one Promise

4. Reconciliation:
   - valid entries
   - orphan Cache delete
   - invalid Index filter
   - concurrent download URL skip cleanup

5. Test:
   - controlled HTTP matrix
   - network interruption
   - empty/invalid/mismatch
   - corrupt real UI
   - browser restart persistent context
   - concurrent dedup unit

## 7. فایل‌های تغییر یافته

### Production

- `apps/web/public/sw.js`
- `apps/web/src/lib/offline-audio.ts`

### Tests

- `apps/web/src/lib/offline-audio.spec.ts`
- `apps/web/e2e/offline-failure-injection.spec.ts` جدید
- `apps/web/e2e/ui-offline-integration.spec.ts`

### Report

- `phase-3-2-2-offline-reliability-failure-injection-fa.md` جدید

## 8. تست‌های جدید ایجادشده

- `offline-failure-injection.spec.ts`
- Concurrent dedup unit test در `offline-audio.spec.ts`
- Corrupt real UI audio test در `ui-offline-integration.spec.ts`
- Browser Restart persistent context test در `ui-offline-integration.spec.ts`

## 9. Failure Injection Test Matrix

| Test | Expected | Actual | Status | Evidence |
|---|---|---|---|---|
| HTTP 403 | error, no cache | error HTTP 403, no cache | PASSED | 9-test failure spec |
| HTTP 404 | error, no cache | error HTTP 404, no cache | PASSED | 9-test failure spec |
| HTTP 500 | error, no cache | error HTTP 500, no cache | PASSED | 9-test failure spec |
| HTTP 502 | error, no cache | error HTTP 502, no cache | PASSED | 9-test failure spec |
| HTTP 503 | error, no cache | error HTTP 503, no cache | PASSED | 9-test failure spec |
| Empty response | reject, no cache | empty error, no cache | PASSED | failure spec |
| Invalid content type | reject, no cache | content type error, no cache | PASSED | failure spec |
| Content-length mismatch | reject, no cache | incomplete response error | PASSED | failure spec |
| Network interruption | reject, no cache | network error, no cache | PASSED | failure spec |
| Corrupt real UI audio | UI error, cache/index cleanup | UI error, cache/index absent | PASSED | real UI + real API/DB/MinIO |
| Concurrent same URL | one SW message | one postMessage call | PASSED | unit test |
| Browser restart | Library/Playback/Seek offline | Library visible, pause, 0:10 | PASSED | persistent Chromium |

## 10. نتایج HTTP Failure Tests

403/404/500/502/503 با Playwright route interception کنترل‌شده اجرا شدند. هر Status مستقل بود. همه نتیجه `{ ok:false }` و Cache match false داشتند. هیچ فایل ناقص Cache نشد.

## 11. نتایج Network Failure Tests

Network interruption با route.abort('internetdisconnected') بعد از 100ms اجرا شد. SW error response داد و Cache match false بود. این تست قطع واقعی OS network نیست؛ Controlled Browser Network Abort است.

## 12. نتایج Storage Failure Tests

- Storage Quota: NOT RUN
- Cache Put failure injection: NOT RUN
- Index Write failure injection: NOT RUN
- navigator.storage.estimate/persist: NOT RUN
- Cache cleanup code موجود است اما Browser controlled failure test اجرا نشد.

## 13. نتایج Concurrent Download Tests

Unit test concurrent same URL:
- `downloadEpisodeOffline` دو بار هم‌زمان
- `navigator.serviceWorker.ready` delayed
- `worker.postMessage` count
- نتیجه: postMessage count 1
- هر دو Promise resolve
- Status: PASSED

Browser concurrent clicks/2 Episode concurrent: NOT RUN.

## 14. نتایج Browser Restart Tests

Persistent Chromium Context:
1. Login واقعی
2. Download real WAV
3. Library online visit/cache
4. context.close
5. launchPersistentContext same userDataDir
6. online /fa controller ready
7. setOffline true
8. goto /fa/library
9. Episode visible
10. play pause
11. expand
12. forward15
13. currentTime 0:10

نتیجه: PASSED. Browser Restart واقعی بود؛ Reload فقط نبود.

## 15. نتایج Recovery Tests

- Retry after HTTP failure: NOT RUN
- Retry after network failure: NOT RUN
- Retry after Cache Put failure: NOT RUN
- Retry after Index Write failure: NOT RUN
- Recovery invalid index/cache: NOT RUN

## 16. نتایج Offline Index Integrity

Reconciliation code اضافه شد:
- valid cache/index -> valid
- index invalid -> filter
- cache orphan -> delete
- concurrent download URL -> skip cleanup
- cache missing/index present -> invalid and index remove

Browser matrix برای هر وضعیت: NOT RUN.

## 17. نتایج Security Tests

- Access/Refresh/Password/CSRF در Offline Index ذخیره نمی‌شوند: code inspection PASSED
- Private API responses در Audio Cache نمی‌روند: code inspection PASSED
- `/__offline_audio__` URL decode/validation: existing code, NOT RUN
- Logout/session expiration offline isolation: NOT RUN
- Multi-user isolation: NOT RUN

## 18. Regression Test Results

| Test | Result |
|---|---|
| Web Unit Tests | PASSED 9 files / 37 tests |
| Web TypeScript | PASSED |
| Web ESLint | PASSED |
| Web Production Build | PASSED |
| API Unit Tests | PASSED 19 files / 135 tests |
| API TypeScript | PASSED |
| API ESLint | PASSED |
| API Build | PASSED |
| Failure Injection E2E | PASSED 9 tests |
| Real UI Download/Library/Playback/Seek | PASSED |
| Corrupt Real UI Audio | PASSED |
| Browser Restart | PASSED |
| Offline Audio Decode/Seek | PASSED |
| PWA Manifest/SW | PASSED |
| Real MinIO SW Cache | PASSED |
| `git diff --check` | PASSED |

## 19. دستورات اجراشده و خروجی واقعی

- `pnpm --filter @castaminofen/web test`
- `pnpm --filter @castaminofen/web typecheck`
- `pnpm --filter @castaminofen/web lint`
- `pnpm --filter @castaminofen/web build`
- `pnpm --filter @castaminofen/api test`
- `pnpm --filter @castaminofen/api typecheck`
- `pnpm --filter @castaminofen/api lint`
- `pnpm --filter @castaminofen/api build`
- `playwright test e2e/offline-failure-injection.spec.ts`
- `playwright test e2e/ui-offline-integration.spec.ts`
- `playwright test e2e/offline-audio.spec.ts e2e/pwa.spec.ts e2e/real-minio-sw.spec.ts`
- `git diff --check`

API typecheck/build در اجرای concurrent با Prisma generate race failed؛ سپس sequential rerun PASSED شد. این failure مربوط به تغییرات Offline نبود.

## 20. موارد PASSED

- HTTP 403/404/500/502/503 controlled
- Empty response
- Invalid content type
- Content-length mismatch
- Network interruption controlled
- Corrupt real UI audio cleanup
- Concurrent same URL dedup unit
- Browser Restart persistent context
- Real UI Download/Library/Playback/Seek
- Regression Web/API

## 21. موارد FAILED

- هیچ Failure Test واقعی باقی نماند.
- API concurrent Prisma generate race یک FAILED transient بود و sequential rerun PASSED شد.
- Browser Restart اولیه FAILED شد چون Library page cache نشده بود؛ test setup اصلاح شد و rerun PASSED شد.
- Corrupt UI اولیه strict alert locator FAILED شد؛ locator اصلاح شد و rerun PASSED شد.

## 22. موارد BLOCKED

- PWA GUI installation: BLOCKED در Headless.
- Real OS network cut: BLOCKED به دلیل controlled browser abort.
- Storage quota real pressure: BLOCKED بدون OS/storage pressure.
- Cache.put real failure: BLOCKED بدون controlled browser storage adapter.
- Index Write real failure: BLOCKED بدون controlled localStorage adapter.

## 23. موارد NOT RUN

- Retry after failure chain
- Cache Put failure injection
- Index Write failure injection
- Storage quota real
- Browser concurrent clicks
- Two Episode concurrent
- Multi-user isolation
- Logout/session expiration isolation
- `/__offline_audio__` malicious URL matrix
- Full Offline Index integrity matrix

## 24. مشکلات باقی‌مانده

1. Storage quota/Cache put/Index write controlled adapter tests هنوز لازم است.
2. Retry chain برای HTTP/network/cache/index failure لازم است.
3. Browser concurrent download test لازم است.
4. Full index/cache reconciliation matrix لازم است.
5. Security multi-user/logout matrix لازم است.
6. Timeout actual 15-minute test NOT RUN.

## 25. محدودیت‌های محیط تست

- API/DB/Redis/MinIO واقعی برای UI tests موجود بود.
- Controlled HTTP/Network tests Mock/route interception بودند.
- Real OS network cut unavailable.
- Real quota pressure unavailable.
- Cache.put/localStorage failure injection unavailable بدون controlled adapter.
- PWA GUI unavailable در Headless.

## 26. ارزیابی میزان تکمیل Phase 3

این Phase Reliability Core را بهبود داد اما معیارهای پذیرش کامل نشده‌اند. HTTP/Network/Invalid/Corrupt/Concurrent dedup/Browser Restart واقعی PASSED شد. Storage quota/Cache put/Index write/Retry chain/Full reconciliation/security matrix NOT RUN/BLOCKED است.

بنابراین Phase 3 آماده اعلام تکمیل کامل نیست.

## 27. پیشنهاد مرحله بعد

مرحله بعد باید Controlled Storage Adapter و Controlled localStorage/Cache.put failure injection اضافه کند. سپس Retry chain، Full index/cache reconciliation matrix، Browser concurrent clicks و Multi-user/logout isolation را اجرا کند. پس از این مرحله، Phase 3 می‌تواند کامل اعلام شود.
