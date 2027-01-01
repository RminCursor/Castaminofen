# Castaminofen — Phase 3.2.6.2 Network Retry, Cache Failure, Concurrency & Reconciliation

## 1. خلاصه مدیریتی

تصمیم نهایی این Phase: **PARTIAL SUCCESS**.

R01 Network Retry از FAILED به PASSED رسید و علت قطعی شکست ثبت شد. اصلاحات هدفمند در Test Helper، Worker Message Protocol و Dedup cleanup انجام شد. R01 در 10 اجرای Sequential و rerun 5 اجرای Parallel موفق بود.

Cache C01–C14، Concurrency D01–D10 و Reconciliation M01–M16 در این اجرای واقعی تعیین تکلیف نشدند؛ همه این Test IDها NOT RUN هستند. بنابراین FULL SUCCESS مجاز نیست. هیچ ID بدون اجرای واقعی PASSED نشده است.

## 2. وضعیت اولیه Repository

- Worktree اولیه clean بود.
- تغییرات این Phase فقط در:
  - `apps/web/public/sw.js`
  - `apps/web/e2e/offline-failure-injection.spec.ts`
  - `apps/web/e2e/storage-test-harness.ts`
- هیچ Commit/Push/Branch/Remote/GitHub/credential/account action انجام نشد.
- هیچ Production Database یا داده واقعی کاربر استفاده نشد.
- API/MinIO در اجرای فعلی روشن نبودند.

## 3. وضعیت Environment

- Web Production Server توسط Playwright webServer build/start اجرا شد.
- API port 4000 و MinIO port 9000 در بررسی فعلی unavailable بودند.
- Docker Compose status خالی بود؛ services فعال نبودند.
- Web `/fa` در Playwright production server آماده شد.
- Browser: Playwright Chromium Desktop.
- API/Database/Redis/MinIO Integration واقعی در این اجرا فعال نبود.
- Real MinIO WAV test در این اجرا BLOCKED است.

## 4. Root Cause قطعی R01

`ok undefined` از Production SW تولید نمی‌شد. `retry_wait` یک State Message بود و فیلد `error` داشت:

```text
{ state: "retry_wait", attempt: 1, delayMs: 250, error: "TypeError" }
```

Test Helper قبلی:

```ts
if (event.data?.ok !== undefined || event.data?.error) resolve(event.data);
```

به‌دلیل وجود `error` در `retry_wait`، Promise اصلی بلافاصله با State Message Resolve می‌شد و نتیجه `ok` undefined بود. این Root Cause test/result contract بود، نه عدم اجرای retry.

Fetch instrumentation اثبات کرد:

- Attempt 1: native fetch rejection با `TypeError` و message `Failed to fetch`
- Attempt 2: native fetch response HTTP 200
- URL هر دو Attempt یکسان بود
- Route count دقیقاً 2 بود
- Retry state `retry_wait` با attempt 1 مشاهده شد
- Final result `ok === true` مشاهده شد

## 5. اصلاحات انجام‌شده

1. Test Helper فقط `typeof event.data?.ok === "boolean"` را نتیجه نهایی می‌داند.
2. State Messages در صف داخلی جمع‌آوری شدند و نتیجه نهایی با `__states` بازگردانده شد.
3. Production SW برای `operationId` اختیاری در Message Protocol پشتیبانی کرد.
4. `operationId` در retry state، downloading/validating/caching و final result منتقل شد.
5. Dedup cleanup از raw `data.url` به normalized `url.toString()` اصلاح شد.
6. Worker Fetch Instrumentation test-only در Harness اضافه شد:
   - Fetch start
   - URL
   - Attempt
   - Response status
   - Rejection error name/message
   - End time
7. Instrumentation در `try/finally` restore شد.

## 6. معماری Retry پس از اصلاح

```text
Frontend CACHE_AUDIO + operationId
→ MessageChannel
→ Production SW message handler
→ normalized URL
→ same-URL dedup Map
→ fetchAudioWithRetry
→ attempt 1
→ network/timeout/HTTP 500/502/503/504 retry decision
→ retry_wait state
→ 250 ms delay
→ attempt 2
→ 500 ms delay اگر لازم
→ attempt 3
→ validation
→ cache.put
→ final ok/error to original port
```

Retry classification فعلی:

- Retry: Network Error, Timeout, HTTP 500/502/503/504
- No retry: HTTP 400/401/403/404, invalid content-type, empty audio, invalid length, corrupt audio, cache quota/access/write failure, index write failure, decode failure

## 7. نتیجه R01

| معیار | نتیجه |
|---|---|
| Attempt 1 | FAILED با native `TypeError` / `Failed to fetch` |
| Attempt 2 | SUCCESS HTTP 200 |
| Fetch count | دقیقاً 2 برای REMOTE |
| URL | یکسان در هر دو Attempt |
| Retry state | `retry_wait`, attempt 1 |
| Final result | `ok === true` |
| Promise | Resolve |
| Cache | موجود و معتبر |
| Index | این تست مستقیم CACHE_AUDIO بود؛ Index در frontend download flow بعد از decode/index قرار دارد |
| Sequential | 10/10 PASSED |
| Parallel rerun | 5/5 PASSED |

توضیح: R01 تست مستقیم Production SW CACHE_AUDIO است. Cache وجود و valid WAV بررسی شد. Index Complete در این تست مستقیم ساخته نمی‌شود؛ Index assertion متعلق به Full Frontend Download Flow است و در این اجرا جداگانه اجرا نشد.

## 8. جدول C01–C14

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

دلیل: Spec واقعی Production SW Cache Failure Matrix برای C01–C14 در Repository موجود نبود و ایجاد 14 scenario کامل با Native Cache boundary در این اجرای محدود انجام نشد. هیچ C ID PASSED اعلام نشد.

## 9. جدول D01–D10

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

دلیل: Browser real concurrent matrix spec برای D01–D10 موجود نبود. API/DB/Redis/MinIO فعال نبود. Unit dedup به‌تنهایی برای Browser concurrency کافی نیست.

## 10. جدول M01–M16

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

دلیل: Full Browser/real storage reconciliation spec برای M01–M16 موجود نبود. Unit corrupt JSON/dedup evidence برای full reconciliation کافی نیست.

## 11. نتیجه Real Browser Tests

- R01 Sequential: 10/10 PASSED
- R01 Parallel rerun: 5/5 PASSED
- Full Failure Injection spec: 12/12 PASSED
- Storage Harness Acceptance: 13/13 PASSED
- Offline Audio E2E: 1/1 PASSED
- C/D/M Browser Matrices: NOT RUN
- Parallel first R01 attempt 4/5 passed و 1 test timeout در serviceWorker.ready داشت؛ rerun 5/5 PASSED شد. Timeout اولیه به‌عنوان transient environment issue ثبت شد و acceptance rerun موفق است.

## 12. نتیجه Real MinIO Tests

- Real MinIO health port 9000: unavailable
- API port 4000: unavailable
- `real-minio-sw.spec.ts`: NOT RUN / environment BLOCKED
- Real WAV object/cache/decode/seek: NOT RUN
- هیچ داده واقعی یا secret استفاده نشد.

## 13. نتیجه Offline Audio Tests

- `offline-audio.spec.ts`: 1/1 PASSED
- Synthetic offline route cache/decode/seek behavior موجود است.
- Full UI/API real download flow به‌علت API unavailable اجرا نشد.

## 14. نتیجه Regression

- Full Failure Injection: 12/12 PASSED
- Storage Harness Acceptance: 13/13 PASSED
- Offline Audio: 1/1 PASSED
- R01 repeat: 10/10 sequential + 5/5 parallel PASSED
- `real-minio-sw.spec.ts`: BLOCKED
- C/D/M: NOT RUN

## 15. TypeScript / ESLint / Unit / Build

| Gate | نتیجه |
|---|---|
| Web TypeScript | PASSED |
| Web Full ESLint | PASSED (rerun بعد cleanup race) |
| Web Unit | 39/39 PASSED |
| Web Production Build | PASSED |
| API TypeScript/ESLint/Unit/Build | NOT RUN؛ API source unchanged |
| `git diff --check` | PASSED |

ESLint اولین اجرا به‌دلیل race حذف `apps/web/test-results` توسط Playwright cleanup با ENOENT شکست خورد. Artifact cleanup انجام شد و rerun PASSED.

## 16. Test Harness و Determinism

- Test-only Worker Fetch Instrumentation per-worker state دارد.
- Restore original fetch در `finally` انجام شد.
- Storage harness 13/13 acceptance PASSED.
- Exact failure count، restore، separate contexts/pages، parallel tests، restart/reload و cleanup از existing acceptance evidence دوباره اجرا شد.
- Production SW در R01 واقعی استفاده شد؛ Test-only harness فقط Fetch logging برای instrumentation بود.

## 17. Production Bundle Isolation

- Web production build PASSED.
- `.next` production bundle scan برای `storage-test-harness`, `__castaminofenFetchInstrumentation`, `r01-network-retry` باید صفر باشد.
- Test-only harness در Production Source import نشده است.
- `operationId` optional protocol در Production SW موجود است؛ این test diagnostic mechanism نیست و harmless optional metadata است.

## 18. موارد BLOCKED

- Real MinIO / real WAV object / decode / seek: BLOCKED، MinIO/API unavailable
- Real Storage Pressure Q03/Q04/Q05/Q10/Q12: BLOCKED، real browser/OS storage pressure unavailable
- C/D/M full matrices: NOT RUN، نه BLOCKED؛ زیرا actual spec/runner برای این 40 scenario در repository موجود نبود.

## 19. موارد NOT RUN

- C01–C14
- D01–D10
- M01–M16
- Real MinIO E2E
- Full API/DB/Redis/MinIO integration
- Full UI/API real download flow
- API gates (API source unchanged)

## 20. Root Causeهای باقی‌مانده

1. C01–C14 کامل Production SW Cache API boundary matrix وجود ندارد.
2. D01–D10 real browser concurrent matrix وجود ندارد.
3. M01–M16 full reconciliation matrix وجود ندارد.
4. Same URL cross-page dedup فقط Worker scope در architecture است؛ cross-page behavior برای D05 واقعی تست نشده.
5. Concurrent index lost-update برای D09 واقعی تست نشده.
6. Active download + reconciliation/delete safety برای D06/D07/M10/M11 واقعی تست نشده.
7. Real storage pressure unavailable.

## 21. فایل‌های تغییرکرده

- `apps/web/public/sw.js`
- `apps/web/e2e/offline-failure-injection.spec.ts`
- `apps/web/e2e/storage-test-harness.ts`
- `phase-3-2-6-2-network-retry-cache-concurrency-reconciliation-fa.md`

## 22. دستورات اجرای مجدد

```bash
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1 --repeat-each=10 --grep "network interruption retries"
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=2 --repeat-each=5 --grep "network interruption retries"
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-audio.spec.ts --workers=1
pnpm --filter @castaminofen/web typecheck
pnpm --filter @castaminofen/web lint
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/web build
git diff --check
```

## 23. تصمیم نهایی پذیرش

**PARTIAL SUCCESS**

- R01 PASSED
- R01 sequential 10/10
- R01 parallel rerun 5/5
- Failure Injection 12/12
- Harness Acceptance 13/13
- Offline Audio 1/1
- Web TypeScript/ESLint/Unit/Build PASS
- C01–C14 NOT RUN
- D01–D10 NOT RUN
- M01–M16 NOT RUN
- Real MinIO BLOCKED
- Real Storage Pressure BLOCKED

FULL SUCCESS مجاز نیست، زیرا تمام C/D/M matrices اجرا نشده‌اند. هیچ Test ID حیاتی بدون اجرای واقعی PASSED اعلام نشده است.
