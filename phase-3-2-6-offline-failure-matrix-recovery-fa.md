# Castaminofen — Phase 3.2.6 Offline Failure Matrix & Recovery

## 1. خلاصه مدیریتی
تصمیم نهایی: **PARTIAL SUCCESS**.

تعداد دقیق Test IDها 81 است: Cache 14، Index/localStorage 15، Quota/Persistence 12، Retry/Recovery 14، Concurrent Downloads 10، Reconciliation 16.

- PASSED: 6
- FAILED: 0
- BLOCKED: 5
- NOT RUN: 70
- Total: 81

6 PASSED مربوط به I01–I05 و I07 است. 5 BLOCKED مربوط به Real Storage Pressure است. Cache Matrix، Retry، Concurrent Downloads و Reconciliation واقعی Browser اجرا نشدند.

## 2. وضعیت اولیه
- Branch: `main`
- Worktree اولیه: Clean
- HEAD: `0e7fc1b`
- Node v24.22.2، pnpm 10.32.1
- Playwright 1.57.0، Chromium 143.0.7499.4
- Next.js 16.5.1، Prisma 7.10.1
- Docker Compose services unavailable
- Web/API/MinIO unavailable
- Test Database .env.test missing
- هیچ GitHub/Remote/Account/Credential/SSH/Token بررسی نشد
- هیچ Commit/Push انجام نشد

## 3. Harness مورد استفاده
Phase 3.2.5.2:
- OfflineStorageAdapter
- createOfflineIndexStore(adapter)
- Test-only Worker Controller
- Exact Failure Count
- Per-test state
- Parallel Isolation
- Real Worker Restart

Page direct Native Storage patch استفاده نشد.

## 4. معماری بررسی‌شده
UI → downloadEpisodeOffline → SW ready → MessageChannel CACHE_AUDIO → fetch → validation → Cache.put → decode → scoped index → library reconciliation → offline playback.

Production SW:
- یک fetch برای CACHE_AUDIO
- Retry/backoff وجود ندارد
- 403/404/500/502/503 HTTP error
- Network exception CORS error عمومی
- Cache.put failure catch/error port

## 5. Root Causeهای شناسایی‌شده
1. Retry Architecture در Production SW وجود ندارد؛ R01–R14 قابل اجرای واقعی نیستند.
2. Cache Failure Matrix نیازمند Production SW + controlled Cache API است؛ direct patch exact count nondeterministic بود و Test-only Controller جایگزین Production SW نیست.
3. API/Database/Redis/MinIO unavailable بود؛ real UI download unavailable.
4. Real Storage Pressure unavailable بود؛ Q03/Q04/Q05/Q10/Q12 BLOCKED.
5. navigator.storage.estimate/persist در Production code استفاده نمی‌شود؛ controlled matrix NOT RUN.
6. Concurrent UI download/reconciliation real browser unavailable.

## 6. اصلاحات
تغییر Production Code انجام نشد. هیچ Root Cause در تست‌های اجرا‌شده اثبات نشد که نیازمند fix باشد.

## 7. C01–C14 Cache Failure
همه NOT RUN:

C01 caches.open failure؛ C02 cache.match failure؛ C03 cache.put failure؛ C04 delete throw؛ C05 delete false؛ C06 keys failure؛ C07 timeout؛ C08 unavailable/access denied؛ C09 concurrent failure؛ C10 cleanup failure؛ C11 write interruption؛ C12 read failure؛ C13 partial operation؛ C14 recovery.

Existing Failure Injection 9/9 HTTP/network route.abort PASSED، اما Controlled Cache API/Production SW Cache Matrix نبود.

## 8. I01–I15 Index/localStorage
| ID | Status | Evidence |
|---|---|---|
| I01 getItem failure | PASSED | Adapter exact failure/failure/native |
| I02 setItem failure | PASSED | Adapter exact failure/failure/native |
| I03 removeItem failure | PASSED | Adapter exact failure/failure/native |
| I04 QuotaExceeded | PASSED | setItem adapter QuotaExceeded exact |
| I05 corrupt JSON | PASSED | Unit throws |
| I06 invalid structure | NOT RUN | |
| I07 duplicate URL | PASSED | deduplicate length 1 |
| I08 partial write | NOT RUN | |
| I09 concurrent write | NOT RUN | |
| I10 cache success/index failure | NOT RUN | |
| I11 invalid+valid entries | NOT RUN | |
| I12 legacy global | NOT RUN | |
| I13 storage restored | NOT RUN | |
| I14 multiple scoped indexes | NOT RUN | |
| I15 reload after failure | NOT RUN | |

I01–I04 از createOfflineIndexStore(adapter) Production Store path اجرا شدند.

## 9. Q01–Q12 Quota/Persistence
| ID | Status |
|---|---|
| Q01 estimate success | NOT RUN |
| Q02 estimate reject | NOT RUN |
| Q03 low storage | BLOCKED |
| Q04 insufficient quota | BLOCKED |
| Q05 cache quota failure | BLOCKED |
| Q06 persist true | NOT RUN |
| Q07 persist false | NOT RUN |
| Q08 persist reject | NOT RUN |
| Q09 API missing | NOT RUN |
| Q10 storage restored | BLOCKED |
| Q11 inconsistent estimate | NOT RUN |
| Q12 quota + existing downloads | BLOCKED |

Q03/Q04/Q05/Q10/Q12 Real Storage Pressure unavailable. Q01/Q02/Q06–Q09/Q11 Production code no estimate/persist usage.

## 10. R01–R14 Retry
همه NOT RUN.

R01 network retry؛ R02 5xx retry؛ R03 403؛ R04 404؛ R05 cache.put retry؛ R06 index retry؛ R07 decode redownload؛ R08 quota؛ R09 reload؛ R10 existing download؛ R11 max retry؛ R12 cleanup； R13 network abort recovery； R14 concurrent retry.

Evidence: SW has no retry/backoff/max count. Existing failure injection single request only.

## 11. D01–D10 Concurrent Downloads
همه NOT RUN.

Real UI/API/DB/Redis/MinIO unavailable. Existing unit same-URL dedup is not Browser concurrent evidence.

## 12. M01–M16 Reconciliation
همه NOT RUN.

Unit corrupt JSON/dedup not full reconciliation evidence.

## 13. تست‌های واقعی Production
- Existing Offline Failure Injection E2E: 9/9 PASSED
- HTTP 403/404/500/502/503 reject
- empty response reject
- invalid content type reject
- content-length mismatch reject
- route.abort network interruption reject
- این‌ها HTTP/route.abort هستند؛ Cache.put/Index/real UI download نیستند.
- Real UI download: NOT RUN
- Real API/DB/Redis/MinIO: unavailable
- Real audio decode/offline playback: NOT RUN

## 14. Determinism
- Harness Acceptance current: 13/13 PASSED
- Sequential 10/10 و Parallel 5/5 از Phase 3.2.5.2
- I01–I04 exact Adapter count PASSED
- Existing Failure Injection 9/9 PASSED
- هیچ nondeterministic Stage B نتیجه PASSED ثبت نشد.

## 15. Quality Gates
- Web TypeScript: PASSED
- Web Full ESLint: PASSED
- Web Unit: 39/39 PASSED
- Web Production Build: PASSED
- Harness Acceptance: 13/13 PASSED
- Existing Failure Injection E2E: 9/9 PASSED
- git diff --check: PASSED
- API gates: NOT RUN؛ تغییر API نبود

## 16. فایل‌های تغییرکرده
هیچ فایل Production/Test در این مأموریت تغییر نکرد.
- گزارش: phase-3-2-6-offline-failure-matrix-recovery-fa.md

## 17. محدودیت‌های محیط
- Docker services unavailable
- Web/API/MinIO unavailable
- Test Database unavailable
- Real Storage Pressure unavailable
- Real UI/API audio unavailable
- Real Browser concurrent download unavailable

## 18. BLOCKED و NOT RUN
- BLOCKED: Q03/Q04/Q05/Q10/Q12
- NOT RUN: C01–C14؛ I06/I08–I15؛ Q01/Q02/Q06–Q09/Q11؛ R01–R14؛ D01–D10؛ M01–M16
- PASSED: I01–I05/I07
- FAILED: 0

## 19. دستور اجرای مجدد
```bash
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=2 --fully-parallel
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/web exec tsc --noEmit --pretty false
pnpm --filter @castaminofen/web lint
pnpm --filter @castaminofen/web build
git diff --check
```

## 20. تصمیم نهایی
**PARTIAL SUCCESS**.

FULL SUCCESS achieved نیست. Cache Failure Matrix، Retry/Recovery، Concurrent Downloads و Reconciliation real Browser evidence ندارند. Real Storage Pressure BLOCKED. هیچ FAILED در تست‌های اجرا‌شده وجود ندارد.
