# Castaminofen — Phase 3.2.4 Offline Failure Matrix, Recovery & Security Verification

**وضعیت نهایی:** PARTIAL SUCCESS  
**تاریخ:** 2026-12-31  
**محیط:** Linux، Node v24.22.2، npm 11.19.1، pnpm 10.32.1، Playwright/Test 1.57.0، Chromium 143، Next.js 16.5.1، React 19.2.0، Vitest 3.2.4

## 1. Executive Summary

این مرحله با بررسی واقعی Worktree، گزارش Phase 3.2.3، کد Offline، Service Worker، تست‌های موجود و scripts پروژه آغاز شد. Worktree اولیه Clean بود. هیچ GitHub/Remote/Account/Permission/Credential/SSH/Token بررسی یا تغییر نشد. هیچ Commit یا Push انجام نشد.

در این اجرا:
- Controlled Test-only Storage Harness برای Service Worker Cache APIs و page localStorage/Storage APIs ایجاد شد؛ Harness standalone typecheck شد.
- Service Worker URL credentials رد می‌شود.
- Range parser سخت‌تر شد؛ malformed/negative/multiple/out-of-bounds range پاسخ 416 می‌دهد.
- Web Unit Tests: 39/39 PASSED.
- Web TypeScript: PASSED.
- Web ESLint: PASSED.
- Web Production Build: PASSED.
- API Unit Tests: 135/135 PASSED.
- API ESLint: PASSED.
- Existing Offline Failure Injection E2E: 9/9 PASSED.
- `git diff --check`: PASSED.
- API TypeScript/Build به‌دلیل `DATABASE_URL` ناموجود BLOCKED شد.
- Full Browser Matrix، Multi-user واقعی، Logout/Expiration واقعی، Real OS Network Interruption، GUI PWA Installation و 15-minute timeout اجرا نشد.

به‌دلیل عدم اجرای معیارهای ضروری واقعی، FULL SUCCESS اعلام نمی‌شود.

## 2. Initial Repository State

- Branch: `main`
- Git status اولیه: Clean
- Repository root: `/workspaces/Castaminofen`
- GitHub/Remote/Account/Permissions/Credentials/SSH/Tokens بررسی نشدند.
- هیچ Commit یا Push انجام نشد.
- گزارش‌های قبلی پیدا شدند:
  - `docs/release/phase-3-1-offline-pwa-verification-fa.md`
  - `docs/release/phase-3-2-offline-integration-completion-fa.md`
  - `phase-3-2-1-ui-offline-download-remediation-fa.md`
  - `phase-3-2-2-offline-reliability-failure-injection-fa.md`
  - `phase-3-2-3-offline-recovery-storage-security-completion-fa.md`

## 3. Previous Phase Findings

Phase 3.2.3 مرجع اصلی بود. یافته‌های آن:
- Corrupt JSON اکنون throw می‌کند و به `[]` تبدیل نمی‌شود.
- Invalid structure و invalid entries reconcile می‌شوند.
- Duplicate URL deduplicate می‌شود.
- `Cache.delete() === false` cleanup failure است.
- Legacy global index در scoped flow نادیده گرفته می‌شود.
- OwnerId در Download/Player/Library منتقل شده است.
- User-scoped index `castaminofen.offlineEpisodes.<userId>` استفاده می‌شود.
- Browser A/B واقعی، Full quota matrix، Retry chain کامل، Concurrent browser matrix و Full reconciliation matrix در Phase 3.2.3 اجرا نشدند.

این اصلاحات دوباره از ابتدا پیاده‌سازی نشدند؛ صحت و پیامدهای آن‌ها بررسی شد.

## 4. Architecture Review

مسیر واقعی Offline:

1. UI → `downloadEpisodeOffline`
2. `navigator.serviceWorker.ready`
3. MessageChannel → `CACHE_AUDIO`
4. Service Worker fetch remote audio
5. Response validation / streaming
6. `Cache.put`
7. Frontend decode verification
8. User-scoped localStorage index write
9. Library `listValidOfflineEpisodes`
10. Cache/Index reconciliation
11. Offline playback `/__offline_audio__?url=...`
12. Service Worker cache match + Range 206

Cache: `castaminofen-audio-v1`  
Scoped index: `castaminofen.offlineEpisodes.<userId>`  
Legacy index: `castaminofen.offlineEpisodes`  
Offline route: `/__offline_audio__`

## 5. Root Cause Analysis

### R1 — URL credentials accepted

Service Worker `new URL(data.url)` را قبول می‌کرد اما username/password را رد نمی‌کرد. URL `https://user:pass@host/...` می‌توانست به Cache/Offline route برسد. اصلاح: username/password رد می‌شوند.

### R2 — Range malformed returned 200

Range parser قبلی malformed/negative/multiple/out-of-bounds را به cached 200 تبدیل می‌کرد. این برای HTTP semantics و Range security صحیح نبود. اصلاح: robust parser و 416 برای invalid/out-of-bounds.

### R3 — Controlled harness incomplete browser execution

Harness جدید برای worker Cache API و page localStorage ایجاد شد، اما Full matrix با آن اجرا نشد. دلیل: زمان/زیرساخت واقعی و نیاز به browser worker controlهای دقیق. Harness standalone typecheck شد اما E2E execution NOT RUN است.

## 6. Controlled Test Harness

فایل ایجادشده:

- `apps/web/e2e/storage-test-harness.ts`

قابلیت‌ها:
- Worker `caches.open()` failure
- Worker cache `match/put/delete/keys` failure
- configurable failure count
- configurable delay
- restore original CacheStorage open
- Page localStorage `getItem/setItem/removeItem` failure
- quota failure
- configurable failure count/delay
- restore original Storage prototype

وضعیت: Harness ایجاد و standalone typecheck شد. اجرای Full Cache/localStorage matrix با Harness NOT RUN است.

## 7. Cache Failure Matrix

| ID | Scenario | Execution | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| C01 | Cache Open Failure | NOT RUN | Download Failed | NOT RUN | NOT RUN | Harness created, execution absent |
| C02 | Cache Match Failure | NOT RUN | Error Propagated | NOT RUN | NOT RUN | |
| C03 | Cache Put Failure | Existing E2E HTTP matrix only | No Complete Index | Existing HTTP failure no cache | NOT RUN | Full cache.put failure absent |
| C04 | Cache Delete Failure | NOT RUN | Cleanup Failure Reported | NOT RUN | NOT RUN | |
| C05 | Cache Keys Failure | NOT RUN | Reconciliation Aborted | NOT RUN | NOT RUN | |
| C06 | Delayed Cache Write | NOT RUN | No Premature Success | NOT RUN | NOT RUN | |
| C07 | Failure Before Cache Write | NOT RUN | No Invalid Entry | NOT RUN | NOT RUN | |
| C08 | Failure After HTTP Response | NOT RUN | No False Success | NOT RUN | NOT RUN | |
| C09 | Failure During Cleanup | NOT RUN | Recoverable State | NOT RUN | NOT RUN | |
| C10 | Cache Write Retry | NOT RUN | Correct Recovery | NOT RUN | NOT RUN | |

## 8. Index Failure Matrix

| ID | Scenario | Execution | Expected | Actual | Status |
|---|---|---|---|---|---|
| I01 | getItem Failure | NOT RUN | Explicit Error | NOT RUN | NOT RUN |
| I02 | setItem Failure | NOT RUN | No False Success | NOT RUN | NOT RUN |
| I03 | removeItem Failure | NOT RUN | Cleanup Failure | NOT RUN | NOT RUN |
| I04 | QuotaExceededError | NOT RUN | Controlled Failure | NOT RUN | NOT RUN |
| I05 | Corrupt JSON | Unit | Safe Abort | Throws; console.error | PASSED |
| I06 | Invalid Structure | Code-level | Safe Reconciliation | Code implemented; browser NOT RUN | NOT RUN |
| I07 | Duplicate Entries | Unit | Deduplicate | deduplicate helper length 1 | PASSED |
| I08 | Partial Write | NOT RUN | Valid Recovery | NOT RUN | NOT RUN |
| I09 | Concurrent Index Write | NOT RUN | Consistent Index | NOT RUN | NOT RUN |
| I10 | Cache Success + Index Failure | NOT RUN | No False Complete | NOT RUN | NOT RUN |
| I11 | Invalid Entry + Valid Entries | NOT RUN | Preserve Valid | NOT RUN | NOT RUN |
| I12 | Legacy Global Index | Code-level | No Cross-user Leakage | Scoped flow ignores legacy; browser NOT RUN | NOT RUN |

## 9. Storage Quota & Persistence

تمام سناریوهای Quota/Persistence NOT RUN هستند:

- Quota کافی/نزدیک/ناکافی
- `estimate()` failure
- `persist()` failure/false
- Storage API unavailable
- Cache Write QuotaExceeded
- Storage full after download
- Recovery after storage freed

Evidence: Harness Storage estimate/persist ندارد و Browser matrix اجرا نشد. هیچ ادعای PASSED داده نمی‌شود.

## 10. Retry & Recovery Results

| ID | Scenario | Status |
|---|---|---|
| R01 | Network → Retry | NOT RUN |
| R02 | 5xx → Retry | NOT RUN |
| R03 | 403 → No Retry | Existing HTTP 403 E2E PASSED; automatic retry chain NOT RUN |
| R04 | 404 → No Retry | Existing HTTP 404 E2E PASSED; automatic retry chain NOT RUN |
| R05 | Cache.put → Retry | NOT RUN |
| R06 | Index Write → Recovery | NOT RUN |
| R07 | Corrupt Audio → Redownload | NOT RUN |
| R08 | Quota → Recovery | NOT RUN |
| R09 | Retry After Reload | NOT RUN |
| R10 | Existing Valid Download → Retry | NOT RUN |

## 11. Concurrent Browser Results

تمام سناریوهای Concurrent Browser NOT RUN هستند:

- Concurrent clicks same Episode
- Two Episodes concurrent
- Different components
- Reconciliation during download
- Reload during download

Existing Unit same URL dedup PASSED در Phase 3.2.2/3.2.3. این مرحله آن تست را rerun نکرد و به‌عنوان PASSED این مرحله ثبت نمی‌شود.

## 12. Reconciliation Matrix

| ID | Cache | Index | Status |
|---|---|---|---|
| M01 | Valid | Valid | NOT RUN |
| M02 | Missing | Complete | NOT RUN |
| M03 | Exists | Missing | NOT RUN |
| M04 | Corrupt | Complete | NOT RUN |
| M05 | Partial | Complete | NOT RUN |
| M06 | Valid | Invalid JSON | Corrupt Unit PASSED; browser reconciliation NOT RUN |
| M07 | Multiple | One Invalid | NOT RUN |
| M08 | Active | Missing Index | NOT RUN |
| M09 | Active | Partial Cache | NOT RUN |
| M10 | Valid | Duplicate | Unit dedup PASSED; browser NOT RUN |
| M11 | Valid | Wrong Owner | Code-level scoped; browser NOT RUN |
| M12 | Cleanup Failure | Invalid Entry | NOT RUN |
| M13 | Repeated | Consistent | NOT RUN |
| M14 | Keys Failure | Any Index | NOT RUN |

## 13. URL & Range Security Results

### URL

- Missing/Empty/Malformed/Unsupported Protocol/Untrusted Host/Encoded/Double Encoded/Fragment/Query/Long/Traversal: NOT RUN در Browser matrix.
- `javascript:`/`data:`/`file:` code-level protocol reject: existing SW `http/https` check; Browser NOT RUN.
- URL credentials: code-level reject added; Browser NOT RUN.
- Valid current URL regression: existing failure spec uses localhost HTTP and PASSED 9/9.

### Range

- `parseRange` robust parser اضافه شد.
- Missing range: current cached 200.
- Valid/start-end/open-ended/suffix: parser support.
- Negative/malformed/multiple/empty/out-of-bounds: parser invalid → 416.
- Browser Range matrix NOT RUN.

## 14. Multi-user Isolation

- Code-level user-scoped key implemented in Phase 3.2.3.
- OwnerId passed through Download/Player/Library.
- Legacy global index ignored in scoped flow.
- Browser User A → User B: NOT RUN.
- Reload/Restart: NOT RUN.
- Legacy index attribution: NOT RUN.
- Migration safe: NOT PROVEN.

## 15. Logout & Session Expiration

تمام Browser scenarios NOT RUN:

- Logout online/offline
- Session expiration online/offline
- Reload/restart after logout
- Different account login
- Offline Library after expiration
- Offline playback after expiration
- Credential/password/token localStorage audit

Existing auth unit tests in Web Unit suite PASSED 39/39، اما Browser isolation NOT RUN است.

## 16. Network & Timeout

- Browser route abort network interruption: existing Failure Injection E2E PASSED 9/9.
- این route.abort قطع واقعی OS نیست.
- Real OS Network Interruption: BLOCKED؛ OS network control unavailable.
- Delayed response/request timeout/network abort/connection recovery/interrupted blob/cache write/reload during download: NOT RUN.
- 15-minute timeout: NOT RUN.

## 17. PWA Verification

- Manifest/SW Registration/Installability/Install/Standalone/Launch/Offline Launch/Offline Library/Offline Playback/Update Lifecycle: NOT RUN در GUI واقعی.
- Headless environment: GUI PWA installation BLOCKED.
- Manifest/SW code-level existing; Browser GUI NOT RUN.

## 18. Regression Results

| Test | Status | Evidence |
|---|---|---|
| Web Unit Tests | PASSED | 39/39 |
| Web TypeScript | PASSED | `pnpm --filter @castaminofen/web typecheck` |
| Web ESLint | PASSED | `pnpm --filter @castaminofen/web lint` |
| Web Production Build | PASSED | `pnpm --filter @castaminofen/web build` |
| API Unit Tests | PASSED | 135/135 |
| API ESLint | PASSED | `pnpm --filter @castaminofen/api lint` |
| API TypeScript | BLOCKED | DATABASE_URL missing |
| API Build | BLOCKED | DATABASE_URL missing |
| Existing Offline Failure Injection E2E | PASSED | 9/9 |
| `git diff --check` | PASSED | exit 0 |
| Real UI download/library/playback/seek | NOT RUN | |
| Browser restart | NOT RUN | |
| Full E2E | NOT RUN | |
| PWA GUI | BLOCKED | GUI unavailable |

## 19. Quality Gates

دستورات اجراشده:

- `pnpm --filter @castaminofen/web test`
- `pnpm --filter @castaminofen/web typecheck`
- `pnpm --filter @castaminofen/web lint`
- `pnpm --filter @castaminofen/web build`
- `pnpm --filter @castaminofen/api test`
- `pnpm --filter @castaminofen/api lint`
- `pnpm --filter @castaminofen/api typecheck`
- `pnpm --filter @castaminofen/api build`
- `pnpm --filter @castaminofen/web exec playwright test --config playwright.config.ts e2e/offline-failure-injection.spec.ts`
- `pnpm --filter @castaminofen/web exec tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --types node,@playwright/test e2e/storage-test-harness.ts`
- `git diff --check`

API typecheck/build initial failure: `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`. API unit/lint passed.

## 20. Files Changed

### Production

- `apps/web/public/sw.js`
  - URL credentials reject
  - robust Range parser
  - invalid/out-of-bounds range 416

### Test

- `apps/web/e2e/storage-test-harness.ts`
  - controlled worker Cache failures
  - page localStorage failures
  - quota/delay/failure count/restore

### Report

- `phase-3-2-4-offline-failure-matrix-recovery-security-verification-fa.md`

## 21. Remaining Gaps

- Full Cache failure matrix execution
- Full localStorage failure/quota matrix
- Storage estimate/persist matrix
- Retry/backoff/recovery chain
- Concurrent Browser downloads
- Full reconciliation matrix
- Browser URL/Range security matrix
- Multi-user browser isolation
- Logout/session expiration browser isolation
- Real OS network interruption
- 15-minute timeout
- GUI PWA installation/standalone
- Full Playwright E2E
- API TypeScript/Build with DATABASE_URL

## 22. Final Acceptance

**PARTIAL SUCCESS**

این مرحله اصلاحات امنیتی واقعی Service Worker و Controlled Harness ایجاد کرد و Quality Gates قابل اجرا را سبز کرد. اما معیارهای ضروری واقعی برای FULL SUCCESS، به‌ویژه Full Cache/localStorage Failure Matrix، Quota/Persistence، Retry/Recovery، Concurrent Browser Downloads، Full Reconciliation، URL/Range Browser Security، Multi-user Isolation و Logout/Expiration Browser Isolation اجرا نشدند. بنابراین وضعیت نهایی PARTIAL SUCCESS است.
