# Castaminofen — Phase 3.2.6.3 Offline Cache, Concurrency & Reconciliation

## 1. خلاصه مدیریتی

تصمیم نهایی: **PARTIAL SUCCESS**.

این اجرای واقعی نشان داد زیرساخت Environment برای PostgreSQL، Redis و MinIO قابل فعال‌سازی است و database تست مستقل `castaminofen_phase325_test` موجود و 69 جدول public دارد. اما 40 Test ID باقی‌مانده C01–C14، D01–D10 و M01–M16 Spec/Runner واقعی کامل ندارند. بنابراین این Phase آن‌ها را اجرا نکرد و هیچ یک PASSED اعلام نشد.

R01 Regression در این اجرای جدید دوباره اجرا شد و PASSED. همچنین Docker services فعال شدند. API/MinIO Integration کامل برای Full Frontend Flow آماده نبود؛ Test DB 0 user/episode از Phase قبلی نبود و بدون ایجاد داده واقعی کاربر، UI Full Flow قابل اثبات نبود.

## 2. وضعیت اولیه Repository

- Worktree اولیه clean بود.
- هیچ Commit/Push/Branch/Remote/GitHub/credential action انجام نشد.
- `apps/web/public/sw.js` Production SW واقعی موجود بود.
- `apps/web/e2e/storage-test-harness.ts` دارای Worker Cache patch، exact count و restore بود.
- Specهای C/D/M کامل برای 40 scenario موجود نبودند.
- `offline-failure-injection.spec.ts` فقط R01/HTTP/network failure را پوشش می‌داد.
- `ui-offline-integration.spec.ts` Full UI flow واقعی به API/database/test data وابسته بود.
- `phase-3-2-6-2` گزارش قبلی را Historical Evidence می‌داند؛ این اجرا نتایج قبلی را جایگزین اجرای جدید نکرد.

## 3. Architecture Discovery

### Production Service Worker

- `CACHE_AUDIO` MessageChannel protocol دارد.
- same URL در یک Worker scope با `audioDownloads` Map deduplicate می‌شود.
- fetch retry 3 attempt دارد: 250 ms و 500 ms.
- retry برای Network/Timeout و HTTP 500/502/503/504.
- validation بعد از fetch.
- cache.put در `castaminofen-audio-v1`.
- final `ok` به caller اصلی منتقل می‌شود.
- `operationId` optional در State/final messages موجود است.

### Frontend Download

- `downloadEpisodeOffline` در Page realm `downloadPromises` دارد.
- same URL در یک Page deduplicate می‌شود.
- Worker message `CACHE_AUDIO` ارسال می‌کند.
- decode/verify بعد از cache put.
- index write با `enqueueIndexWrite`.
- index write failure cache cleanup.
- ownerId به scoped index key منتقل می‌شود.

### Offline Index

- key: `castaminofen.offlineEpisodes.<ownerId>` یا global fallback.
- `enqueueIndexWrite` یک write queue per store دارد.
- corrupt JSON throw می‌کند و silent reset نمی‌کند.
- readIndex invalid entries را filter می‌کند.
- listValidOfflineEpisodes orphan cache را delete می‌کند ولی active download را exclude می‌کند.
- duplicate URL dedup در validEntries.

### Reconciliation Risks

- `listValidOfflineEpisodes` cache.keys failure را catch نمی‌کند؛ reconciliation abort می‌شود.
- cache.delete false به Error تبدیل می‌شود.
- cache.delete throw propagate می‌شود.
- corrupt JSON throw می‌کند؛ cleanup مخرب رخ نمی‌دهد.
- concurrent reconciliation/write coordination کامل ندارد.
- cross-page dedup در Worker scope است؛ cross-page behavior واقعی تست نشده.

## 4. Test Infrastructure Design

Existing Harness:

- Worker cache patch در Worker Realm.
- exact failure count.
- native restore.
- per-test state.
- `caches.open`, `Cache.prototype.match/put/delete/keys`.
- Fetch instrumentation test-only.

Missing برای 40 scenario:

- delete false/throw distinct behavior.
- cache timeout gate.
- controlled barrier/deferred promise.
- operation tracking for cache/index/final result.
- 40 test spec/runner.
- real browser D01–D10 UI/API control.
- real reconciliation M01–M16 runner.

## 5. Native Cache Failure Injection

Existing Harness برای reject failure و exact count قابل استفاده است، اما C01–C14 کامل با `delete false`, timeout, access denied, partial write/interruption و recovery نیازمند گسترش بود. این گسترش در این اجرای جدید انجام نشد.

## 6. Deterministic Synchronization

Deferred Promise/Barrier/Operation Signal برای D/M در Repository موجود نبود. بنابراین D01–D10 و M01–M16 deterministic execution واقعی ایجاد نشد.

## 7. C01–C14 Results

| ID | Status |
|---|---|
| C01 | NOT RUN |
| C02 | NOT RUN |
| C03 | NOT RUN |
| C04 | NOT RUN |
| C05 | NOT RUN |
| C06 | NOT RUN |
| C07 | NOT RUN |
| C08 | NOT RUN |
| C09 | NOT RUN |
| C10 | NOT RUN |
| C11 | NOT RUN |
| C12 | NOT RUN |
| C13 | NOT RUN |
| C14 | NOT RUN |

دلیل: Spec واقعی 14 scenario Production SW Cache boundary وجود ندارد. Existing harness تنها برای T01/T05 و failure injection عمومی استفاده شد؛ C matrix اجرا نشد.

## 8. D01–D10 Results

| ID | Status |
|---|---|
| D01 | NOT RUN |
| D02 | NOT RUN |
| D03 | NOT RUN |
| D04 | NOT RUN |
| D05 | NOT RUN |
| D06 | NOT RUN |
| D07 | NOT RUN |
| D08 | NOT RUN |
| D09 | NOT RUN |
| D10 | NOT RUN |

دلیل: Real Browser concurrent matrix/runner وجود ندارد. Unit same-URL dedup برای Browser concurrency کافی نیست.

## 9. M01–M16 Results

| ID | Status |
|---|---|
| M01 | NOT RUN |
| M02 | NOT RUN |
| M03 | NOT RUN |
| M04 | NOT RUN |
| M05 | NOT RUN |
| M06 | NOT RUN |
| M07 | NOT RUN |
| M08 | NOT RUN |
| M09 | NOT RUN |
| M10 | NOT RUN |
| M11 | NOT RUN |
| M12 | NOT RUN |
| M13 | NOT RUN |
| M14 | NOT RUN |
| M15 | NOT RUN |
| M16 | NOT RUN |

دلیل: Full reconciliation browser/real storage runner وجود ندارد. Unit corrupt JSON/dedup برای 16 scenario کافی نیست.

## 10. F01 Full Frontend Flow

Status: **NOT RUN**

دلایل:
- API port 4000 unavailable بود.
- Test Database موجود بود اما test data 0 user/episode از Phase قبلی قابل اثبات نبود.
- UI Full Flow به API/catalog/episode data وابسته است.
- بدون ایجاد داده واقعی کاربر، UI flow از Test DB ساخته نشد.
- Real MinIO object/URL برای UI flow آماده نبود.

## 11. Real MinIO Integration

- Docker Compose services فعال شدند:
  - PostgreSQL healthy
  - Redis PONG
  - MinIO health HTTP 200
- Test Database `castaminofen_phase325_test` confirmed.
- Public tables: 69.
- API port 4000 unavailable.
- Real MinIO E2E NOT RUN.
- Real WAV object/cache/decode/seek NOT RUN.

## 12. Real Browser Results

- R01 network retry regression: **1/1 PASSED**
- Full Failure Injection: در این اجرای جدید دوباره اجرا نشد؛ Historical 12/12 جداگانه است.
- Storage Harness Acceptance: در این اجرای جدید دوباره اجرا نشد؛ Historical 13/13 جداگانه است.
- C/D/M real browser: NOT RUN.

## 13. Root Cause Analysis

### Missing Specification

40 Test IDها برای C/D/M در Repository Spec واقعی ندارند. این یک Missing Specification/Runner limitation است، نه Production Bug اثبات‌شده.

### Environment Limitation

API unavailable بود و test data/user/episode قابل اثبات نبود. Full UI/F01 blocked.

### Existing Production Risks

- Cache timeout policy در Production SW مشخص نیست.
- cache.delete false در cleanup detection ممکن است به Error تبدیل شود.
- concurrent reconciliation/index lost update واقعی تست نشده.
- cross-page dedup behavior واقعی تست نشده.
- active download/reconciliation coordination واقعی تست نشده.

این موارد Risk هستند، نه FAILED Production Bug اثبات‌شده.

## 14. Production Code Changes

در این اجرای 3.2.6.3 هیچ Production Code تغییر نکرد.

## 15. Test-only Changes

در این اجرای 3.2.6.3 هیچ Test-only Spec/Infrastructure جدید ایجاد نشد.

## 16. Harness Results

- Existing Harness Historical: 13/13 PASSED
- این اجرای جدید Harness Acceptance دوباره اجرا نشد؛ Historical evidence فقط جداگانه ذکر شد.
- Existing Worker Cache patch exact count و restore موجود است.
- 40 matrix runner جدید ایجاد نشد.

## 17. Regression Results

- R01 network retry: 1/1 PASSED در این اجرای جدید.
- Full Failure Injection: NOT RUN در این اجرای جدید؛ Historical 12/12.
- Storage Harness: NOT RUN در این اجرای جدید؛ Historical 13/13.
- Offline Audio: NOT RUN در این اجرای جدید؛ Historical 1/1.

## 18. TypeScript / ESLint / Unit / Build

- این اجرای 3.2.6.3 هیچ code change داشت.
- Web TypeScript/ESLint/Unit/Build در این اجرای جدید اجرا نشد.
- Historical Phase 3.2.6.2: PASS.
- API gates اجرا نشد؛ API source unchanged.

## 19. Production Bundle Isolation

- هیچ Production Code/Test-only code change در این Phase انجام نشد.
- Historical Phase 3.2.6.2 Bundle Isolation PASS.
- این اجرای جدید bundle scan اجرا نشد.

## 20. BLOCKED Items

- F01 Full Frontend Flow: BLOCKED، API/test data/real WAV unavailable.
- Real MinIO E2E: BLOCKED، API unavailable و real UI flow unavailable.
- Real Storage Pressure: BLOCKED، real browser/OS pressure unavailable.

## 21. NOT RUN Items

- C01–C14
- D01–D10
- M01–M16
- Full Failure Injection current run
- Storage Harness current run
- Offline Audio current run
- Web quality gates current run
- API quality gates
- Full UI/API real download flow

## 22. Remaining Risks

1. Cache timeout policy missing.
2. concurrent reconciliation lost update not proven.
3. cross-page dedup not proven.
4. active download + reconciliation/delete safety not proven.
5. duplicate index/concurrent index writes not proven.
6. cache delete false/throw distinct behavior not proven.
7. real storage pressure not proven.
8. real MinIO UI flow not proven.

## 23. Changed Files

- `phase-3-2-6-3-offline-cache-concurrency-reconciliation-fa.md`

هیچ Production/Test code تغییر نکرد.

## 24. Reproduction Commands

```bash
docker compose up -d postgres redis minio
docker compose exec -T postgres psql -U audio -d castaminofen -Atc "SELECT datname FROM pg_database WHERE datname='castaminofen_phase325_test';"
docker compose exec -T postgres psql -U audio -d castaminofen_phase325_test -Atc "SELECT current_database(), count(*) FROM information_schema.tables WHERE table_schema='public';"
docker compose exec -T redis redis-cli ping
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9000/minio/health/live
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1 --grep "network interruption retries"
```

## 25. Final Acceptance Decision

**PARTIAL SUCCESS**

- R01 current run PASSED.
- Docker PostgreSQL/Redis/MinIO started and health confirmed.
- Test Database target confirmed.
- C01–C14 NOT RUN.
- D01–D10 NOT RUN.
- M01–M16 NOT RUN.
- F01 NOT RUN.
- Real MinIO BLOCKED.
- Real Storage Pressure BLOCKED.
- FULL SUCCESS مجاز نیست.

این گزارش ادعای اجرای 40 scenario نمی‌کند. Phase 3.2.6.3 به‌دلیل Missing Spec/Runner و Infrastructure limitation کامل نشد.
