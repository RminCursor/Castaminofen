# Castaminofen — Phase 3.2.3 Offline Recovery, Storage Failure & Security Completion

**وضعیت نهایی:** PARTIAL SUCCESS  
**تاریخ گزارش:** 2026-12-31  
**محیط بررسی:** Linux، Node v24.22.2، npm 11.19.1، pnpm 10.32.1، Playwright/Test 1.57.0، Chromium 143، Next.js 16.5.1

## 1. Executive Summary

این مأموریت با بررسی وضعیت واقعی Repository، مستندات Phase 3 تا 3.2.2، کد Offline و تست‌های موجود شروع شد. Worktree اولیه Clean بود و Branch محلی `main`.

در این اجرا:
- مشکل JSON خراب Offline Index که با catch ساکت به `[]` تبدیل می‌شد و می‌توانست Reconciliation Cacheهای معتبر را حذف کند اصلاح شد.
- JSON خراب اکنون خطا را Console ثبت می‌کند و به فراخوانیِ `listValidOfflineEpisodes` منتقل می‌کند؛ Reconciliation در این حالت ادامه نمی‌یابد.
- Invalid Index Structure و Invalid Entryها از طریق raw index تشخیص داده می‌شوند و در reconciliation rewrite می‌شوند.
- Duplicate Index Entry با helper `deduplicateOfflineEpisodes` deduplicate می‌شود.
- Cache delete با نتیجه `false` اکنون به‌عنوان cleanup failure ثبت می‌شود.
- Offline Index به‌صورت user-scoped (`castaminofen.offlineEpisodes.<userId>`) استفاده می‌شود؛ Library، Player، Global Player و Offline Download Button ownerId را منتقل می‌کنند.
- Legacy global index در user-scoped flow دیگر به کاربر جدید تعلق نمی‌گیرد؛ این برای جلوگیری از نشت داده خصوصی انجام شد.
- تست‌های Unit برای corrupt JSON و dedup اضافه شدند.
- Web Unit Tests نهایی: 39/39 PASSED.
- Web TypeScript نهایی: PASSED.
- `git diff --check`: PASSED.
- Existing Playwright Failure Injection: 9 تست، exit code 0 و نتیجه PASSED ثبت شد.

اما این مأموریت به FULL SUCCESS نرسید. Controlled Test-only Storage Adapter کامل، Cache/Index failure matrix کامل، Quota/Persistence matrix، Retry/Recovery chain کامل، Concurrent browser matrix، Full reconciliation matrix، URL/Range security matrix، Multi-user browser isolation، Logout/session expiration browser matrix، 15-minute timeout و PWA GUI verification اجرا/تکمیل نشدند.

## 2. Initial Repository State

- Branch اولیه: `main`
- Git status اولیه: Clean
- HEAD اولیه: `1757b79`
- Repository root: `/workspaces/Castaminofen`
- GitHub/Remote/Account/Permissions/Credentials/SSH/Tokens بررسی یا تغییر نشدند.
- هیچ Commit یا Push انجام نشد.
- Node: v24.22.2
- npm: 11.19.1
- pnpm: 10.32.1
- Playwright/Test: 1.57.0
- Chromium: 143
- Next.js: 16.5.1
- React: 19.2.0
- Vitest: 3.2.4

## 3. Architecture Review

معماری Offline قبل از تغییرات:

1. UI → `downloadEpisodeOffline`
2. `navigator.serviceWorker.ready`
3. MessageChannel → `{ type:'CACHE_AUDIO', url }`
4. Service Worker fetch remote audio
5. Response validation / streaming
6. `Cache.put`
7. Frontend decode verification
8. Offline Index write به localStorage
9. Library `listValidOfflineEpisodes`
10. Cache/Index reconciliation
11. Offline playback `/__offline_audio__?url=...`
12. Service Worker cache match + Range 206

Cache: `castaminofen-audio-v1`  
Index legacy: `castaminofen.offlineEpisodes`  
Index scoped جدید: `castaminofen.offlineEpisodes.<userId>`  
Offline route: `/__offline_audio__`

## 4. Root Cause Analysis

### R1 — Corrupt JSON silently became empty index

- Symptom: JSON خراب در localStorage به `[]` تبدیل می‌شد.
- Root Cause: `readIndex` یک `try/catch` داشت و همه خطاها را ساکت `[]` برمی‌گرداند.
- Evidence: `apps/web/src/lib/offline-audio.ts` قبلی `catch { return []; }`.
- Impact: `listValidOfflineEpisodes` indexUrls خالی می‌دید و Cacheهای معتبر را orphan تصور می‌کرد؛ سپس cache.delete می‌کرد.
- Fix: `readRawIndex` JSON/structure errors را console.error ثبت و throw می‌کند. `listValidOfflineEpisodes` از raw index استفاده می‌کند و در corrupt JSON ادامه نمی‌دهد.

### R2 — Invalid entries could remain in index

- Symptom: Invalid structure entry از filter حذف می‌شد اما rewrite انجام نمی‌شد.
- Root Cause: `readIndex` filter می‌کرد اما `listValid` فقط `entries.length` را می‌دید.
- Evidence: raw index length و valid entries length مقایسه نمی‌شد.
- Fix: `rawEntries.length !== entries.length` trigger rewrite می‌کند.

### R3 — Duplicate Index Entry

- Symptom: Duplicate URL در index باقی می‌ماند.
- Root Cause: validUrls Set و entries.length مقایسه می‌کرد؛ rewrite filter duplicate را حذف نمی‌کرد.
- Evidence: `index.filter(item => validUrls.has(item.audioUrl))` duplicate را حفظ می‌کرد.
- Fix: `deduplicateOfflineEpisodes` اضافه شد و validEntries/index rewrite از آن استفاده می‌کند.

### R4 — Cache.delete(false) treated as success

- Symptom: Cleanup failure ممکن بود بدون خطا گزارش شود.
- Root Cause: `Cache.delete()` false را ignore می‌کرد.
- Evidence: `await cache.delete(request)` بدون بررسی نتیجه.
- Fix: false به Error تبدیل می‌شود و cleanup failure قابل مشاهده است.

### R5 — Offline index was global across users

- Symptom: User B می‌توانست Offline Library User A را ببینید.
- Root Cause: Index key ثابت `castaminofen.offlineEpisodes` بود و Library owner را فیلتر نمی‌کرد.
- Evidence: `readIndex()` ثابت؛ Library `listValidOfflineEpisodes()` بدون owner.
- Fix: ownerId در download/index/read/list/remove/player flows منتقل شد؛ scoped key برای user.
- Limit: Browser A/B واقعی اجرا نشد؛ این اصلاح code-level است و E2E isolation NOT RUN است.

### R6 — Existing user-scoped migration risk

- Symptom: Legacy global index را نمی‌توان با اطمینان به user فعلی نسبت داد.
- Root Cause: Owner legacy موجود نیست؛ attribution به user فعلی می‌تواند نشت ایجاد کند.
- Fix: user-scoped flow legacy global را ignore می‌کند. Legacy downloads پس از upgrade برای scoped user قابل دسترس نیستند.
- Status: این یک backward-compatibility gap است؛ migration امن نیازمند تصمیم محصول/owner attribution است.

## 5. Implementation Details

### Production files changed

- `apps/web/src/lib/offline-audio.ts`
  - `readRawIndex`
  - corrupt JSON/invalid structure throw + console.error
  - scoped index key
  - ownerId in saved entry
  - deduplicate helper
  - cleanup false error
  - raw/valid length reconciliation
- `apps/web/src/components/listener-library.tsx`
  - current user id passed to list/remove
  - refresh error surfaced
- `apps/web/src/components/global-player.tsx`
  - ownerId passed to availability/download
- `apps/web/src/components/offline-download-button.tsx`
  - auth user ownerId passed
- `apps/web/src/lib/player-store.ts`
  - current auth user id passed to offline availability

### Test files changed

- `apps/web/src/lib/offline-audio.spec.ts`
  - corrupt JSON throws
  - deduplicate helper test

### No production behavior injection

در این اجرا Controlled Test-only Storage Adapter جدید ایجاد نشد. دلیل: Adapter کامل برای Cache Storage/Service Worker realm نیازمند harness اختصاصی و تغییر Service Worker registration بود؛ بدون اجرای واقعی Browser matrix، ایجاد adapter ناقص خطرناک‌تر از عدم ایجاد آن بود.

## 6. Failure Injection Results

| Scenario | Result |
|---|---|
| Cache.put failure | NOT RUN |
| Cache.match failure | NOT RUN |
| Cache.delete failure | NOT RUN |
| Cache Storage access failure | NOT RUN |
| Cache delayed operation | NOT RUN |
| Cut during write | NOT RUN |
| Failure after HTTP complete before cache write | NOT RUN |
| localStorage.setItem failure | NOT RUN |
| localStorage.getItem failure | NOT RUN |
| localStorage.removeItem failure | NOT RUN |
| QuotaExceededError | NOT RUN |
| Storage estimate failure | NOT RUN |
| Persistence request failure | NOT RUN |
| Partial storage operation | NOT RUN |
| Delayed storage operation | NOT RUN |
| Corrupt JSON | PASSED Unit — throw and diagnostic |
| Invalid index structure | NOT RUN Browser; code path implemented |
| Partial index update | NOT RUN |
| Concurrent index writes | NOT RUN |
| Index write failure after cache success | NOT RUN |

Existing Failure Injection E2E:
- 403/404/500/502/503: PASSED (existing 9-test spec exit 0)
- Empty response: PASSED
- Invalid content-type: PASSED
- Content-length mismatch: PASSED
- Network interruption Browser Abort: PASSED

این Network interruption قطع واقعی OS نیست؛ Browser route.abort است.

## 7. Retry & Recovery Results

تمام سناریوهای Retry/Recovery زیر NOT RUN هستند:

- HTTP 403/404/500/502/503 retry
- Network interruption reconnect/retry
- Cache.put failure retry
- Index write failure recovery
- QuotaExceeded retry
- Corrupt audio remove/re-download
- Retry after reload
- Retry with prior successful download
- Limited retry/backoff
- 403/404 non-retry
- Quota retry without storage change

Existing code دارای retry در HTTP worker? این مرحله بررسی کامل Retry chain انجام نشد.

## 8. Concurrency Results

- Existing unit dedup same URL: PASSED (web unit suite existing test)
- Browser concurrent clicks: NOT RUN
- Two episodes concurrent: NOT RUN
- Same URL different UI components: NOT RUN
- Concurrent download + reconciliation: NOT RUN
- Promise consistency browser: NOT RUN

## 9. Reconciliation Matrix

| Cache | Index | Status |
|---|---|---|
| Valid | Valid | Existing code; NOT RUN in this phase |
| Missing | Complete | Existing code; NOT RUN |
| Exists | Missing | Existing code; NOT RUN |
| Corrupt | Complete | Existing code; NOT RUN |
| Partial | Complete | NOT RUN |
| Valid | Invalid JSON | Corrupt JSON Unit PASSED; cache preservation code path implemented |
| Multiple Entries | One Invalid | NOT RUN |
| Download In Progress | Missing Index | Existing skip logic; NOT RUN |
| Download In Progress | Partial Cache | NOT RUN |
| Valid | Duplicate Index | dedup helper Unit PASSED |

Cleanup false now throws. Idempotency Browser matrix NOT RUN.

## 10. Security Results

`/__offline_audio__` URL validation/Range matrix: NOT RUN.

کد موجود SW:
- `new URL(data.url)` برای CACHE_AUDIO
- protocol http/https
- offline route `url.searchParams.get('url')`
- Range parsing محدود `bytes=(\d*)-(\d*)`

اما matrix کامل Missing/Empty/Malformed/Protocol/credentials/encoded/double-encoded/fragment/query/traversal/long URL/Range invalid/out-of-range اجرا نشد.

این بخش BLOCKED/NOT RUN است و هیچ ادعای امنیتی موفقیت داده نمی‌شود.

## 11. Isolation Results

### Code-level

- User-scoped index key implemented.
- OwnerId passed through download/player/library.
- Legacy global index ignored in scoped flow.

### Browser

- User A download / User B login: NOT RUN
- Logout online/offline: NOT RUN
- Session expiration online/offline: NOT RUN
- Reload/restart after logout: NOT RUN
- Login another account: NOT RUN
- Offline Library after session expiration: NOT RUN
- Access token/password/credential localStorage: NOT RUN in this phase

Existing auth unit tests session_state/clear: PASSED in web unit suite.

## 12. Regression Results

| Test | Status |
|---|---|
| Web Unit Tests | PASSED 39/39 |
| Web TypeScript | PASSED |
| Existing Offline Failure Injection E2E | PASSED 9 tests |
| Existing concurrent dedup unit | PASSED |
| Existing real UI download/library/playback/seek | NOT RUN in this phase |
| Existing browser restart | NOT RUN in this phase |
| Existing real offline playback/seek | NOT RUN in this phase |
| Existing PWA manifest/SW | NOT RUN in this phase |
| Existing real MinIO SW cache | NOT RUN in this phase |
| Existing auth states | Unit PASSED; Browser NOT RUN |
| API Unit/Type/Lint/Build | NOT RUN in this phase |
| Web ESLint | NOT RUN in this phase |
| Web Production Build | NOT RUN in this phase |
| Playwright UI integration | NOT RUN in this phase |

Regression prior phases cannot be claimed PASSED in this phase because they were not rerun. Existing Phase 3.2.2 report claimed them PASSED in that phase.

## 13. Quality Gates

| Gate | Status | Evidence |
|---|---|---|
| Web Unit Tests | PASSED | Vitest 9 files / 39 tests |
| Web TypeScript | PASSED | `pnpm --filter @castaminofen/web typecheck` |
| `git diff --check` | PASSED | exit 0 |
| Existing Offline Failure Injection E2E | PASSED | Playwright 9 tests exit 0 |
| Web ESLint | NOT RUN | |
| Web Production Build | NOT RUN | |
| API TypeScript | NOT RUN | |
| API ESLint | NOT RUN | |
| API Unit Tests | NOT RUN | |
| API Build | NOT RUN | |
| Offline Integration Tests | NOT RUN | |
| Full Playwright E2E | NOT RUN | |
| PWA GUI | BLOCKED | Headless environment/GUI unavailable |
| 15-minute timeout test | NOT RUN | environment/time not executed |
| Real OS network interruption | BLOCKED | OS network control unavailable |

## 14. Remaining Gaps

### FAILED

- Duplicate reconciliation browser fixture test initially failed because test fixture did not provide `window`/audio verification. Test changed to direct helper test and final unit suite PASSED.
- Initial Web Unit suite after test fixture change failed; final rerun PASSED.

### BLOCKED

- PWA GUI install/standalone/launch/offline launch: GUI واقعی unavailable.
- Real OS network interruption: OS network control unavailable.
- Real API/Database/Redis/MinIO integration: infrastructure not started in this execution.

### NOT RUN

- Controlled Test-only Storage Adapter complete
- Cache.put/match/delete/access failure matrix
- localStorage failure/quota matrix
- Storage estimate/persist matrix
- Retry/backoff/recovery chain
- Concurrent browser downloads
- Full reconciliation matrix
- URL/Range security matrix
- Multi-user browser isolation
- Logout/session expiration browser isolation
- 15-minute timeout
- Full regression and production build

## 15. Final Acceptance

**PARTIAL SUCCESS**

Phase 3.2.3 FULL SUCCESS نیست. تغییرات این اجرا Root Causeهای واقعی JSON Corruption، Duplicate Index، Cache delete false و user-scoped index را اصلاح کردند و Unit/TypeScript/Existing Failure Injection را سبز کردند. اما Controlled Adapter کامل، Quota/Retry/Concurrency/Reconciliation Security/Multi-user browser matrices اجرا نشدند. بنابراین معیار نهایی FULL SUCCESS برآورده نشده است.
