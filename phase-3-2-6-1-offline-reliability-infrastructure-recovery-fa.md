# Castaminofen — Phase 3.2.6.1 Offline Reliability Infrastructure & Recovery

## 1. خلاصه مدیریتی

تصمیم نهایی Stage B: **PARTIAL SUCCESS**.

Phase 3.2.6.1 زیرساخت Integration واقعی را فعال کرد، database تست مستقل موجود را به API وصل کرد، PostgreSQL/Redis/MinIO را healthcheck کرد، Retry محدود در Production Service Worker پیاده‌سازی کرد، و تست‌های واقعی Production SW/Browser را اجرا کرد.

اما هر 81 Test ID تعیین تکلیف نشدند و تست حیاتی Network Retry FAILED شد. بنابراین FULL SUCCESS مجاز نیست.

## 2. وضعیت اولیه محیط

- Worktree اولیه clean بود.
- Docker CLI و Compose موجود بودند.
- Docker Compose Services در ابتدا روشن نبودند.
- `.env` و `.env.test` در root و apps/api/apps/web موجود نبودند.
- Docker Compose با `docker compose up -d postgres redis minio` فعال شد.
- PostgreSQL، Redis و MinIO healthy شدند.
- database تست مستقل موجود `castaminofen_phase325_test` پیدا شد.
- migration status برای database تست: 25 migration، up-to-date.
- database تست 69 جدول public داشت.
- API با DATABASE_URL واقعی local test database اجرا شد.
- API dist server روی port 4000 اجرا شد.
- Web production server روی port 3000 اجرا شد.
- هیچ GitHub Account/Remote/Credential/SSH/Token/Permission بررسی یا تغییر نشد.
- هیچ Commit/Push انجام نشد.

## 3. زیرساخت Integration

### PostgreSQL

- Container: `castaminofen-postgres-1`
- Health: `pg_isready` accepting connections.
- database تست مستقل: `castaminofen_phase325_test`
- database size: 11,794,099 bytes
- public tables: 69
- applied migrations: 25
- migration status: schema up to date
- users: 0
- account_sessions: 0

### Redis

- Container: `castaminofen-redis-1`
- Health: `PONG`
- Redis version: 7.4.12

### MinIO

- Container: `castaminofen-minio-1`
- Health live: HTTP 200
- bucket probe: `audio-local` object HEAD 403 به‌علت private object؛ bucket/service reachable است.
- real MinIO E2E `phase32.wav` PASS شد.
- MinIO object size 160044 bytes.

### API

- API dist server با test database اجرا شد.
- API docs `/api/docs`: HTTP 200.
- API `/api/v1/health`: 404؛ health route موجود در این API prefix نیست.
- API root: 404 طبیعی.
- API test database access: current_database `castaminofen_phase325_test`.
- API build: PASS.

### Web

- Web production server `next start --port 3000`: ready.
- `/fa`: HTTP 200.
- Web production build: PASS.

## 4. Database و Services

از database production یا داده واقعی استفاده نشد. فقط `castaminofen_phase325_test` استفاده شد. database موجود از Phase 3.2.5 تست معتبر بود و migration up-to-date بود. `.env.test` ساخته نشد؛ API با environment command واقعی و DATABASE_URL local test database اجرا شد. از DATABASE_URL جعلی استفاده نشد.

## 5. Retry Architecture

Production Service Worker اکنون:

- حداکثر 2 retry پس از attempt اولیه دارد؛ جمعاً 3 attempt.
- exponential backoff کنترل‌شده دارد: 250 ms و 500 ms.
- timeout fetch: 30 ثانیه برای هر attempt.
- retry برای Network interruption و timeout.
- retry برای HTTP 500/502/503/504.
- 400/401/403/404 no retry.
- invalid content-type/empty/length/corrupt no retry.
- cache.put failure no retry.
- quota failure no retry.
- decode failure UI cleanup و no redownload.
- URL ثابت در retry باقی می‌ماند.
- same URL concurrent در همان Worker deduplicate می‌شود.
- retry state `retry_wait` ارسال می‌شود.
- final state `failed` یا `cancelled` ارسال می‌شود.

## 6. Error Classification

| دسته | تصمیم | دلیل |
|---|---|---|
| Network interruption | Retry | موقت و recovery ممکن |
| Timeout | Retry | موقت؛ attempt جدید ممکن |
| HTTP 500 | Retry | server transient |
| HTTP 502 | Retry | gateway transient |
| HTTP 503 | Retry | service temporary |
| HTTP 504 | Retry | gateway timeout |
| HTTP 400 | No retry | bad request؛ retry نتیجه را تغییر نمی‌دهد |
| HTTP 401 | No retry | auth/credential problem |
| HTTP 403 | No retry | authorization/host policy؛ 404 با network یکسان نیست |
| HTTP 404 | No retry | resource missing؛ retry بی‌فایده |
| Invalid Content-Type | No retry | response invalid |
| Empty Audio | No retry | response invalid |
| Invalid Content-Length | No retry | response incomplete |
| Corrupt Audio | No retry | decode failure؛ redownload نمی‌کند |
| Cache unavailable/access denied | No retry | independent cache policy |
| Cache quota | No retry | storage pressure؛ retry بی‌پایان ممنوع |
| Index write failure | No retry | cache cleanup؛ incomplete index complete نشود |
| Decode failure | No retry | corrupt file cleanup |

## 7. Recovery State Machine

حالت‌های مورد نیاز در architecture:

`idle → downloading → validating → caching → decoding → indexing → completed`

همچنین:

- `retry_wait`
- `failed`
- `cancelled`

Production SW state messages برای `downloading`, `validating`, `caching`, `retry_wait`, `failed`, `cancelled` دارد. UI existing download flow برای decode/indexing/complete استفاده می‌کند.

انتقال غیرمجاز:

- `completed` به `downloading` بدون operation جدید مجاز نیست.
- `failed/cancelled` به retry خودکار بدون explicit new operation مجاز نیست.
- `retry_wait` فقط از transient error می‌تواند ایجاد شود.
- `completed` فقط بعد از cache put + decode + index write ممکن است.
- index write failure cache cleanup و final failed.
- corrupt decode cache cleanup و no index.

## 8. Cache Failure C01–C14

تمام C01–C14 NOT RUN. Controlled Cache API native Worker Realm در harness قبلی برای T01/T05 وجود داشت، اما Production SW Cache Failure Matrix اجرا نشد. Test-only Controller جایگزین Production SW نبود و cache failure matrix واقعی Production SW اجرا نشد.

| ID | Status |
|---|---|
| C01 caches.open | NOT RUN |
| C02 cache.match | NOT RUN |
| C03 cache.put | NOT RUN |
| C04 cache.delete throw | NOT RUN |
| C05 cache.delete false | NOT RUN |
| C06 cache.keys | NOT RUN |
| C07 timeout | NOT RUN |
| C08 unavailable/access denied | NOT RUN |
| C09 concurrent cache failure | NOT RUN |
| C10 cleanup failure | NOT RUN |
| C11 write interruption | NOT RUN |
| C12 read failure | NOT RUN |
| C13 partial operation | NOT RUN |
| C14 recovery | NOT RUN |

## 9. Index I01–I15

I01–I05 و I07 از Phase 3.2.6 existing evidence PASS شدند. I06/I08–I15 NOT RUN.

| ID | Status |
|---|---|
| I01 getItem failure | PASSED |
| I02 setItem failure | PASSED |
| I03 removeItem failure | PASSED |
| I04 QuotaExceeded | PASSED |
| I05 corrupt JSON | PASSED |
| I06 invalid structure | NOT RUN |
| I07 duplicate URL | PASSED |
| I08 partial write | NOT RUN |
| I09 concurrent write | NOT RUN |
| I10 cache success/index failure | NOT RUN |
| I11 mixed valid/invalid entries | NOT RUN |
| I12 legacy global index | NOT RUN |
| I13 storage restore | NOT RUN |
| I14 multiple scoped indexes | NOT RUN |
| I15 reload after failure | NOT RUN |

## 10. Quota Q01–Q12

| ID | Status |
|---|---|
| Q01 estimate success | NOT RUN |
| Q02 estimate reject | NOT RUN |
| Q03 low storage real pressure | BLOCKED |
| Q04 insufficient quota real pressure | BLOCKED |
| Q05 cache quota real pressure | BLOCKED |
| Q06 persist true | NOT RUN |
| Q07 persist false | NOT RUN |
| Q08 persist reject | NOT RUN |
| Q09 API missing | NOT RUN |
| Q10 storage restored real pressure | BLOCKED |
| Q11 inconsistent estimate | NOT RUN |
| Q12 quota + existing downloads real pressure | BLOCKED |

Production code `navigator.storage.estimate/persist` استفاده نمی‌کند. برای سبز شدن تست‌ها API غیرضروری اضافه نشد.

## 11. Retry R01–R14

| ID | Status | Evidence |
|---|---|---|
| R01 network retry | FAILED | network route.abort first request test result `ok undefined`؛ deterministic recovery اثبات نشد |
| R02 HTTP 500 retry | PASSED | 500/500/200، 3 fetch، cache true |
| R03 HTTP 403 no retry | PASSED | 403 count 1 |
| R04 HTTP 404 no retry | NOT RUN | existing 404 reject evidence count نبود |
| R05 cache.put retry | NOT RUN | cache put no retry policy |
| R06 index retry | NOT RUN | index no retry policy |
| R07 decode redownload | NOT RUN | decode failure no redownload |
| R08 quota | NOT RUN | quota no retry |
| R09 reload | NOT RUN | |
| R10 existing download | NOT RUN | |
| R11 max retry | NOT RUN | 500 retry limit 3 attempt |
| R12 cleanup | NOT RUN | |
| R13 network abort recovery | NOT RUN | R01 failed |
| R14 concurrent retry | NOT RUN | |

R01 FAILED critical است. دلیل احتمالی test harness/result undefined است و هنوز root cause واقعی تأیید نشده. برای FULL SUCCESS باید R01 rerun و root cause رفع شود.

## 12. Concurrent D01–D10

تمام D01–D10 NOT RUN. Browser real concurrent download matrix اجرا نشد.

| ID | Status |
|---|---|
| D01 same URL concurrent | NOT RUN |
| D02 different URLs | NOT RUN |
| D03 double click | NOT RUN |
| D04 two episodes | NOT RUN |
| D05 same URL two pages | NOT RUN |
| D06 concurrent reconciliation | NOT RUN |
| D07 concurrent delete | NOT RUN |
| D08 concurrent cache write | NOT RUN |
| D09 concurrent index write | NOT RUN |
| D10 one concurrent operation fails | NOT RUN |

## 13. Reconciliation M01–M16

تمام M01–M16 NOT RUN.

| ID | Status |
|---|---|
| M01 cache+index valid | NOT RUN |
| M02 cache without index | NOT RUN |
| M03 index without cache | NOT RUN |
| M04 orphan cache | NOT RUN |
| M05 invalid entry | NOT RUN |
| M06 duplicate entry | NOT RUN |
| M07 corrupt index | NOT RUN |
| M08 empty cache | NOT RUN |
| M09 empty index | NOT RUN |
| M10 concurrent download | NOT RUN |
| M11 concurrent reconciliation | NOT RUN |
| M12 cache delete failure | NOT RUN |
| M13 index remove failure | NOT RUN |
| M14 partial reconciliation | NOT RUN |
| M15 cleanup recovery | NOT RUN |
| M16 repeated reconciliation | NOT RUN |

## 14. Real UI/API/MinIO Integration

### انجام‌شده

- API docs HTTP 200.
- Web `/fa` HTTP 200.
- real MinIO WAV `phase32.wav` cache by Production SW PASS.
- object size 160044.
- real decode/seek Browser E2E PASS.
- offline synthetic route playback/seek PASS.
- auth online login/offline reload PASS.
- auth context restart artifact failure؛ یک test PASS.
- API test database current_database verified.
- API build/typecheck/lint/unit pass.

### NOT RUN/BLOCKED

- ثبت‌نام/ورود کاربر تستی واقعی API با test database: NOT RUN.
- podcast/episode تستی واقعی: NOT RUN.
- تولید/upload WAV واقعی به MinIO: real existing object فقط استفاده شد.
- UI download واقعی episode: NOT RUN.
- offline library UI real: NOT RUN.
- real UI playback/seek: offline-audio synthetic PASS؛ UI integration existing spec نیازمند test data بود.
- reconnection recovery: NOT RUN.
- real storage pressure: BLOCKED.

## 15. Regression Results

- Harness Acceptance: 13/13 PASS rerun.
- Harness sequential/parallel existing evidence: Phase 3.2.5.2 10/10 sequential و 5/5 parallel PASS.
- Existing Offline Failure Injection full run: web connection refused؛ NOT RUN.
- Focused retry: 500 PASS، 403 PASS، network FAILED.
- offline-audio decode/seek: PASS.
- real-minio-sw: PASS.
- auth: 1 PASS، context restart artifact failure.
- Web unit: 39/39 PASS.
- API unit: 135/135 PASS.
- Web production build: PASS.
- API build: PASS.
- Web TypeScript: PASS.
- API TypeScript: PASS.
- Web full ESLint: PASS.
- API ESLint: PASS.
- git diff --check: PASS.

## 16. Quality Gates

| Gate | Status |
|---|---|
| Web TypeScript | PASSED |
| Web Full ESLint | PASSED |
| Web Unit Tests 39/39 | PASSED |
| Web Production Build | PASSED |
| API TypeScript | PASSED |
| API Unit Tests 135/135 | PASSED |
| API Build | PASSED |
| API ESLint | PASSED |
| Harness Acceptance 13/13 | PASSED |
| Offline Failure Injection E2E | PARTIAL; focused 500/403 pass, network failed |
| Stage B Failure Matrix | PARTIAL; C/D/M not run |
| Real Integration E2E | PARTIAL; real MinIO/decode pass, UI/API test data blocked |
| git diff --check | PASSED |

## 17. Root Causeها

1. Phase 3.2.6 Docker Services unavailable بود؛ در این مرحله Docker واقعی بالا آمد و services healthy شدند.
2. `.env.test` missing بود؛ از environment command واقعی و existing test database استفاده شد.
3. Production SW Retry Architecture نبود؛ در این مرحله Retry/Backoff محدود اضافه شد.
4. Network retry test `ok undefined` ایجاد کرد؛ root cause test harness/result invalid هنوز تأیید نشده و R01 FAILED باقی مانده.
5. Cache Failure Matrix Production SW controlled native cache injection اجرا نشد.
6. Concurrent/Reconciliation real browser matrix اجرا نشد.
7. Real UI/API test data موجود نبود؛ test DB users/sessions zero بود.
8. Real storage pressure در محیط قابل ایجاد نبود؛ BLOCKED.
9. API health route `/api/v1/health` 404 بود؛ health route این API prefix ندارد.

## 18. فایل‌های تغییرکرده

- `apps/web/public/sw.js`
  - Retry/backoff محدود
  - 500/502/503/504 retry
  - network retry
  - 403/404 no retry
  - state messages
  - same URL worker dedup
- `apps/web/e2e/offline-failure-injection.spec.ts`
  - HTTP 500 retry count test
  - HTTP 403 no retry count test
  - network recovery test
- `phase-3-2-6-1-offline-reliability-infrastructure-recovery-fa.md`
  - گزارش نهایی

## 19. موارد BLOCKED و NOT RUN

### BLOCKED

- Q03/Q04/Q05/Q10/Q12 real storage pressure
- Real UI/API test user/podcast/episode creation
- Real browser storage pressure

### NOT RUN

- C01–C14
- I06/I08–I15
- Q01/Q02/Q06–Q09/Q11
- R04/R05–R14
- D01–D10
- M01–M16
- Real UI download/library offline integration
- reconnection recovery

### FAILED

- R01 network retry

## 20. دستورات اجرای مجدد

```bash
docker compose up -d postgres redis minio
docker compose ps
DATABASE_URL='postgresql://audio:audio_dev_only@localhost:5432/castaminofen_phase325_test?schema=public' pnpm --filter @castaminofen/api db:status

DATABASE_URL='postgresql://audio:audio_dev_only@localhost:5432/castaminofen_phase325_test?schema=public' \
REDIS_URL='redis://localhost:6390' \
JWT_ACCESS_SECRET='phase3261-test-access-secret-at-least-32-bytes' \
IP_HASH_SECRET='phase3261-test-ip-secret-at-least-32-bytes' \
S3_ENDPOINT='http://localhost:9000' S3_PUBLIC_ENDPOINT='http://localhost:9000' \
S3_BUCKET='audio-local' S3_ACCESS_KEY='minio_dev' S3_SECRET_KEY='minio_dev_secret' \
S3_FORCE_PATH_STYLE='true' NODE_ENV='development' API_PORT='4000' \
node apps/api/dist/main.js

pnpm --filter @castaminofen/web start

pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1 --grep 'HTTP 500 retries|HTTP 403 does not retry|network interruption retries'
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-audio.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/real-minio-sw.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/auth.spec.ts --workers=1

pnpm --filter @castaminofen/web exec tsc --noEmit --pretty false
pnpm --filter @castaminofen/web lint
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/web build
DATABASE_URL='postgresql://audio:audio_dev_only@localhost:5432/castaminofen_phase325_test?schema=public' pnpm --filter @castaminofen/api typecheck
pnpm --filter @castaminofen/api test
pnpm --filter @castaminofen/api build
pnpm --filter @castaminofen/api lint
git diff --check
```

## 21. تصمیم نهایی Stage B

**PARTIAL SUCCESS**.

Retry محدود/Backoff در Production SW پیاده‌سازی شد و HTTP 500/403 evidence واقعی داشت. Web/API/MinIO/Redis/Postgres Integration فعال شد. Real MinIO cache/decode/seek PASS شد.

FULL SUCCESS نیست، زیرا:

- R01 network retry FAILED شد.
- Cache C01–C14 NOT RUN.
- Concurrent D01–D10 NOT RUN.
- Reconciliation M01–M16 NOT RUN.
- Real storage pressure BLOCKED.
- Real UI/API test data integration NOT RUN.
- هر 81 Test ID تعیین تکلیف شد، اما کامل PASS نبود.

Stage C/D اجرا نشدند.
