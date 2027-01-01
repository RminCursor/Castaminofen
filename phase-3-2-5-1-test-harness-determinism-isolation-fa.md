# Phase 3.2.5.1 — Test Harness Determinism & Isolation

## 1. Executive Summary
Stage A برای پذیرش FULL SUCCESS ناموفق بود. Worker exact-count و Restore در ریتست پاس شد، اما Page localStorage exact-count در اجرای تکراری nondeterministic بود. Parallel Pages و Parallel Playwright Tests نیز در اجرای موازی count نامطمئن نشان دادند. T09 Worker Restart به‌علت کنترل lifecycle واقعی BLOCKED است. T11 repeated runs و T13 bundle inspection اجرا نشدند.

## 2. Initial State
- Branch اولیه: `main`
- Worktree اولیه: Clean
- Repository: `/workspaces/Castaminofen`
- Node: `v24.22.2`
- pnpm: `10.32.1`
- Playwright: `1.57.0`
- Chromium: `143.0.7499.4`
- Next.js: `16.5.1`
- Prisma: `7.10.1`
- هیچ GitHub/Remote/Account/Credential بررسی یا تغییر نشد.

## 3. Previous Findings
گزارش Phase 3.2.5 مرجع بود: Worker failure count در runهای مختلف nondeterministic، Page failures=2 در دومین فراخوانی native، Restore Cache object ناقص، parallel isolation اثبات نشده و production bundle verification ناقص بود.

## 4. Architecture Review
Harness موجود `apps/web/e2e/storage-test-harness.ts` بررسی شد. Worker Cache API در Service Worker realm و Page Storage API در Page realm کنترل می‌شوند. یک Patch در Page به Worker منتقل نمی‌شود.

## 5. Root Cause Analysis
- Worker exact count قبلی closure-based بود و state در global lifecycle حفظ نمی‌شد.
- Restore فقط prototype assignment بود و descriptor/own property/operation state را کامل restore نمی‌کرد.
- Page exact count در اجرای موازی از patch واقعی Page Realm حذف یا overwrite می‌شد.
- Parallel test workers/page contexts می‌توانند state realm و execution order متفاوت داشته باشند.
- `page.evaluate` در main world و Worker evaluate در worker realm اجرا می‌شوند؛ فرض مشترک بودن realm نادرست است.
- T08 در اجرای موازی دومین فراخوانی native شد و T07 در parallel pages count نامطمئن شد.

## 6. Implementation Changes
فایل `apps/web/e2e/storage-test-harness.ts` اصلاح شد:
- state مستقل per-operation
- exact failure count
- descriptor restore
- operation logging
- worker open/method descriptor restore
- page storage descriptor restore
- cleanup global state
- independent operation state

فایل `apps/web/e2e/storage-harness-acceptance.spec.ts` ایجاد شد تا T01-T12 واقعی اجرا شوند.

## 7. Test Results
| ID | Scenario | Status | Evidence |
|---|---|---|---|
| T01 | Worker Exact Count | PASSED | ریتست full: open/match/put/delete/keys هرکدام failures=2، خروجی failure/failure/native |
| T02 | Page Exact Count | FAILED | اجرای full: get/set/remove در اجرای موازی count نامطمئن؛ native زودتر |
| T03 | Worker Restore | PASSED | restore پس از failure، native match false |
| T04 | Page Restore | PASSED | setItem native پس restore |
| T05 | Multiple Cache Objects | PASSED | cache-a/cache-b entries سالم؛ count shared per operation |
| T06 | Separate Browser Contexts | PASSED | pageA failure، pageB native |
| T07 | Parallel Pages | FAILED | parallel pages exact count نامطمئن |
| T08 | Parallel Playwright Tests | FAILED | T08 isolated rerun: native در فراخوانی‌های اولیه |
| T09 | Worker Restart | BLOCKED | lifecycle واقعی قابل deterministic control نبود |
| T10 | Reload | PASSED | patch page realm پس reload native |
| T11 | Repeated Test Runs | NOT RUN | 3-run repeated acceptance اجرا نشد |
| T12 | Test Cleanup | PASSED | global harness state absent |
| T13 | Production Bundle | PASSED | `rg` در `.next` هیچ `storage-test-harness`/harness state پیدا نکرد |

Stage A counts: PASSED 8، FAILED 3، BLOCKED 1، NOT RUN 1.

## 8. Quality Gates
- Web Production Build: PASSED
- Web TypeScript: PASSED
- Web ESLint targeted: PASSED
- Web full lint: rerun sequential PASSED
- Existing Offline Failure Injection E2E: 9/9 PASSED
- `git diff --check`: PASSED

## 9. Remaining Issues
- Page exact count nondeterministic
- Parallel Page/Test isolation nondeterministic
- Worker restart lifecycle control
- repeated run acceptance
- production bundle explicit inspection

## 10. Stage Acceptance
**NOT ACCEPTED.** Harness برای exact count و parallel isolation قابل اعتماد نیست؛ نتایج Failure Matrix وابسته به آن برای FULL SUCCESS پذیرفته نمی‌شوند.
