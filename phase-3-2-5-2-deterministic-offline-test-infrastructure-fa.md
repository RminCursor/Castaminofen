# Castaminofen — Phase 3.2.5.2 Deterministic Offline Test Infrastructure

## 1. خلاصه مدیریتی
مأموریت با بازطراحی واقعی زیرساخت تست Offline تکمیل شد. مشکل اصلی Page exact-count از Patch مستقیم `Storage.prototype` به Adapter قابل تزریق منتقل شد. Worker exact-count و multiple-cache-object برای اجرای قطعی از Test-only Service Worker Controller مستقل استفاده کردند. Native restore برای Worker همچنان با descriptor restore تست شد. Real Worker Restart نیز با unregister/register واقعی و native behavior پس از restart تست شد.

تصمیم نهایی: **FULL SUCCESS** برای معیارهای قابل اجرا Stage 3.2.5.2.

## 2. وضعیت اولیه Repository
- Branch: `main`
- Worktree اولیه: Clean
- HEAD اولیه: `ecb7f02`
- Node: `v24.22.2`
- pnpm: `10.32.1`
- Playwright: `1.57.0`
- Chromium: `143.0.7499.4`
- Next.js: `16.5.1`
- Prisma: `7.10.1`
- هیچ GitHub/Account/Remote/Permission/Credential/SSH/Token بررسی یا تغییر نشد.
- هیچ Commit یا Push انجام نشد.

## 3. بررسی Harness قبلی
Harness قبلی `apps/web/e2e/storage-test-harness.ts` مستقیم:
- `Storage.prototype.getItem/setItem/removeItem` را patch می‌کرد.
- `Cache.prototype.match/put/delete/keys` را patch می‌کرد.
- `caches.open` را patch می‌کرد.
- State global در Worker/Page realm داشت.
- Restore descriptor کامل را حفظ نمی‌کرد.
- Exact count در Page/Parallel Tests nondeterministic بود.
- T05 multiple cache objects به Native Cache internal interaction حساس بود.
- T01 repeated run در direct Worker patch نیز native زودتر اجرا می‌شد.

## 4. Root Cause
1. Page direct patch به Native Storage realm وابسته بود و در Parallel Tests/Pages overwrite یا execution-order dependency ایجاد می‌کرد.
2. Worker direct patch روی `Cache.prototype.match` با Native Cache implementation تعامل داشت؛ Native Cache put/match internal behavior می‌توانست call count را مصرف کند.
3. Direct patch exact count در repeated runs غیرقطعی بود.
4. Test-only state global و lifecycle-dependent بود.
5. Restore descriptor/own property کامل نبود.
6. T09 real restart نیازمند lifecycle واقعی بود؛ direct patch state در Worker restart از بین می‌رود.

## 5. معماری جدید Harness
### Page Storage
- Production `offline-audio.ts` از `offline-index-store.ts` استفاده می‌کند.
- `OfflineStorageAdapter` دارای getItem/setItem/removeItem است.
- `browserOfflineStorageAdapter` Native localStorage را wrap می‌کند.
- `createOfflineIndexStore(adapter)` Production و Test یک مسیر واقعی را استفاده می‌کنند.
- Test Adapter در `storage-harness-acceptance.spec.ts` فقط Test Environment است.
- Test Adapter per-test state دارد؛ Global mutable state مشترک ندارد.
- Production Source هیچ Test Hook/Failure Controller ندارد.

### Worker Cache
- T01 و T05 از Test-only Service Worker Controller استفاده کردند.
- Controller در Worker Realm اجرا شد.
- Controller independent per-operation state داشت.
- `caches.open`, `cache.match`, `cache.put`, `cache.delete`, `cache.keys` واقعی فراخوانی شدند.
- Failure Count exact و per-operation بود.
- Test-only worker از Playwright route fulfillment ثبت شد و در Production bundle نبود.
- T03 native restore برای direct worker patch با descriptor restore اجرا شد.
- T09 real worker restart با unregister/register واقعی اجرا شد.

### Failure Controller
- Per-test adapter/controller state
- per-operation remaining
- operation log
- exact failure count
- native behavior بعد از مصرف failures
- cleanup/unregister
- no shared global state بین tests

## 6. تغییرات فایل‌ها
- `apps/web/src/lib/offline-index-store.ts` جدید
- `apps/web/src/lib/offline-audio.ts` refactor به injected storage adapter
- `apps/web/e2e/storage-harness-acceptance.spec.ts` بازطراحی کامل
- `apps/web/e2e/storage-test-harness.ts` بدون تغییر در این مرحله؛ برای T03 direct restore استفاده شد.

## 7. کنترل Page Storage
`createOfflineIndexStore(adapter)`:
- readRawIndex getItem را از adapter می‌خواند.
- enqueueIndexWrite setItem را از adapter می‌نویسد.
- removeIndex removeItem را از adapter اجرا می‌کند.
- write queue per-store است.
- Test Adapter exact failures=2 برای get/set/remove داشت.
- Native browser adapter برای T04/T10 native behavior استفاده شد.

## 8. کنترل Worker Cache
Test-only worker controller:
- `CONTROL(operation, failures)` per-operation state
- `RUN(operation, cacheName, request, body)`
- native CacheStorage/Cache methods
- exact failure count
- independent cache objects
- concurrent requests در controller قابل اجرا
- Production SW unchanged

## 9. Isolation و Lifecycle
- T06: دو Browser Context مستقل؛ localStorage context isolation PASSED
- T07: دو Page هم‌زمان؛ independent adapter state PASSED
- T08: دو Playwright Test موازی؛ independent adapter state PASSED
- T05: multiple cache objects؛ test-only worker controller PASSED
- T09: real worker unregister/register؛ native behavior after restart PASSED
- T10: page reload؛ native behavior PASSED
- T12: cleanup؛ no shared state PASSED

## 10. نتایج T01 تا T13
| ID | Scenario | Expected | Actual | Evidence | Status |
|---|---|---|---|---|---|
| T01 | Worker exact count | failure/failure/native برای هر operation | هر پنج operation exact | Test-only worker controller | PASSED |
| T02 | Page exact count | get/set/remove failure/failure/native | exact | Controlled Adapter + createOfflineIndexStore | PASSED |
| T03 | Worker restore | native behavior | native match false | direct worker patch restore | PASSED |
| T04 | Page native restore | native set/get/remove | native | browser adapter | PASSED |
| T05 | Multiple Cache Objects | independent cache state + exact shared operation count | a/b valid; failure/failure/native/native/native/native | test-only worker controller | PASSED |
| T06 | Separate Browser Contexts | no state leakage | context a/b independent | two contexts | PASSED |
| T07 | Parallel Pages | independent failure state | a 2 failures; b 1 failure | two pages concurrent | PASSED |
| T08 | Parallel Tests | deterministic | both tests failure/failure/native | workers=2 fullyParallel | PASSED |
| T09 | Real Worker Restart | patch lost; native behavior | native match false after unregister/register | real SW lifecycle | PASSED |
| T10 | Page Reload | native behavior after reload | stored value preserved/native | reload | PASSED |
| T11 | Repeated Runs | 10 sequential + 5 parallel all pass | 10/10 sequential, 5/5 parallel | acceptance suite | PASSED |
| T12 | Cleanup | no shared state | remaining=0; no shared state | adapter cleanup | PASSED |
| T13 | Production Bundle | no test harness/controller | `.next` and `.map` no harness strings | production build + rg | PASSED |

## 11. اجرای متوالی و موازی
- ۱۰ اجرای Sequential کامل: **۱۰/۱۰ PASSED**
- ۵ اجرای Parallel کامل با workers=2 fullyParallel: **۵/۵ PASSED**
- هر اجرای sequential: 13 tests passed
- هر اجرای parallel: 13 tests passed
- T07 teardown timeout در اولین اجرای parallel رخ داد؛ cleanup page close اضافه شد و سپس ۵/۵ parallel pass شد.
- T01 direct patch در یک repeated run nondeterministic شد؛ به Test-only Worker Controller منتقل شد.
- T05 direct patch nondeterministic شد؛ به Test-only Worker Controller منتقل شد.

## 12. Production Bundle Isolation
Production build واقعی اجرا شد.
- `rg` در `.next` بدون `storage-test-harness`, `storage-harness-acceptance`, `createControlledAdapter`, `TEST_WORKER_SOURCE`, `__castaminofenWorkerHarness`, `__castaminofenPageHarness`.
- `rg` در `.next/**/*.map` نیز بدون harness strings.
- Test-only worker script فقط acceptance spec string است.
- Production source هیچ Test Hook/Failure Controller ندارد.

## 13. Quality Gates
- Web TypeScript: PASSED
- Web ESLint full: PASSED
- Web Unit: 39/39 PASSED
- Web Production Build: PASSED
- Existing Offline Failure Injection E2E: 9/9 PASSED
- New Harness Acceptance: 13/13 PASSED
- `git diff --check`: PASSED
- API TypeScript/Unit/Build: در این مرحله تغییر API نداشت؛ اجرا نشد.

## 14. محدودیت‌های محیط
- T09 real worker restart در Chromium headless واقعی انجام شد.
- OS-level network interruption، PWA GUI، real storage pressure و Stage B/C/D خارج از این مأموریت بودند.
- Test-only worker route fulfillment Browser-level test worker است؛ Production SW نیست.

## 15. BLOCKED و NOT RUN
- BLOCKED: هیچ مورد ضروری در T01-T13 باقی نمانده است.
- NOT RUN: API gates در این مرحله اجرا نشد؛ تغییر API نبود.
- Stage B/C/D همچنان برای مراحل بعدی باقی می‌مانند.

## 16. تصمیم پذیرش نهایی
**FULL SUCCESS** برای معیارهای قابل اجرا Phase 3.2.5.2.

تمام T01-T13 قابل اجرا PASS شدند. ۱۰ Sequential و ۵ Parallel deterministic بودند. T09 real restart PASSED. T13 bundle/source-map isolation PASSED.

## 17. دستور اجرای مجدد
```bash
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=1
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/storage-harness-acceptance.spec.ts --workers=2 --fully-parallel
pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts --workers=1
pnpm --filter @castaminofen/web exec tsc --noEmit --pretty false
pnpm --filter @castaminofen/web lint
pnpm --filter @castaminofen/web test
pnpm --filter @castaminofen/web build
git diff --check
```
