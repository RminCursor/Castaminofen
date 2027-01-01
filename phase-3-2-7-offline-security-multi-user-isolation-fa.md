# Phase 3.2.7 — Offline Security & Multi-user Isolation

## 1. خلاصه مدیریتی

این اجرای فعلی معماری امنیتی Offline، Authentication lifecycle، scoped index، shared cache، Service Worker route و API guards را بررسی کرد و اجرای فعلی قابل‌اثبات را جدا از Historical Evidence ثبت کرد.

نتیجه: **PARTIAL SUCCESS / NOT ACCEPTED برای FULL SUCCESS**. حداقل 40 Test ID الزامی اجرا نشدند، زیرا دو حساب تست مستقل، Test Database مستقل، API واقعی/MinIO و Browser Context Factory برای A/B در محیط فعلی وجود ندارند. Test-only 40-ID spec ایجاد شد و با `test.skip` به‌صورت BLOCKED اجرا شد؛ این یعنی تست‌ها ثبت و Runner اجرا شد، اما رفتار واقعی Security اثبات نشد.

## 2. تصمیم نهایی

**FAILED برای Acceptance کامل، PARTIAL SUCCESS برای Audit و Execution.**

- FULL SUCCESS مجاز نیست.
- هیچ آسیب‌پذیری بحرانی یا High را به‌عنوان حل‌شده اعلام نمی‌کنیم.
- یک Risk واقعی از Source/Architecture شناسایی شد: Offline route `/__offline_audio__?url=...` با Cache مشترک و بدون Owner/Auth binding، اگر URL آفلاین متعلق به User A شناخته شود، همان URL توسط Page دیگری در همان Browser Profile قابل درخواست است.
- این Risk به‌صورت Browser actual cross-user اجرا نشد؛ بنابراین Severity نهایی و Exploitability از طریق Test Evidence اثبات نشده است.
- Production Fix انجام نشد، زیرا fix امن و Minimal نیازمند server-side authenticated offline route یا equivalent session binding است و این Architecture در Repository فعلی وجود ندارد.

## 3. وضعیت اولیه Repository

- Worktree اولیه clean بود.
- Branch/Remote/Account/Permission/Token/SSH بررسی یا تغییر نشد.
- Commit/Push/Branch/Remote/Deploy انجام نشد.
- Docker: PostgreSQL/Redis/MinIO containers healthy بودند.
- `DATABASE_URL` در process یا `.env` موجود نبود؛ API build/typecheck BLOCKED شد.
- Test Database مستقل تأیید نشد؛ هیچ Production Database استفاده نشد.
- Test accounts مستقل/real در دسترس نبودند.
- API port 4000 unavailable بود.
- Web production build از Playwright webServer اجرا شد و Auth/Offline E2E پاس شد.

## 4. Historical Evidence

- Phase 3.2.6.4 ثبت کرده است C/D/M 40/40 NOT RUN و F01 BLOCKED بوده‌اند.
- Phase 3.2.6.5 گزارش نهایی در Repository موجود نیست.
- Local commit `6e30664` فقط `apps/web/e2e/offline-reliability-harness.ts` را 90 خط اضافه کرده و 40 C/D/M runner کامل نکرده است.
- گزارش 3.2.7 قبلی Stub بود و 31 NOT RUN/17 BLOCKED را ثبت کرده بود.
- نتایج Historical به‌عنوان Current Run استفاده نشدند.

## 5. Security Architecture Map

1. **Identity**: API access token در Zustand memory؛ refresh cookie HttpOnly توسط API؛ current user در Zustand و `castaminofen.offlineUser.v1`.
2. **User Context**: `AuthUser` در `castaminofen.offlineUser.v1` localStorage. Access/refresh/CSRF tokens در localStorage ذخیره نمی‌شوند.
3. **Offline Index**: `castaminofen.offlineEpisodes.<ownerId>`؛ بدون ownerId global key `castaminofen.offlineEpisodes`.
4. **Download**: `downloadEpisodeOffline` worker `CACHE_AUDIO` message؛ cache URL key؛ index write ownerId.
5. **Cache**: shared `castaminofen-audio-v1`، key URL کامل.
6. **Logout**: `logout()` fetch CSRF + `/auth/logout`؛ finally `clear()`؛ `clear()` removes offline user localStorage and memory tokens/user.
7. **Expiration**: 401/403 restore -> `markSessionExpired`; 401 authenticatedRequest refresh -> refresh 401/403 -> expired.
8. **Offline Playback**: UI `isEpisodeAvailableOffline(url,user.id)`؛ index ownerId و cache URL؛ player uses synthetic route.
9. **Service Worker**: message validation only URL string/type; cache operations; offline route cache.match arbitrary URL.
10. **API**: `AccessTokenGuard` + `req.auth.userId`; listener endpoints derive userId from auth. Catalog episode access has public/private logic.
11. **Leak Points**: shared cache URL key، arbitrary offline URL query، no owner/auth binding in SW route، global legacy index fallback، same-origin direct URL.

## 6. Threat Model

- **Cross-user same profile**: User B can inspect A's scoped index and direct URL; route has no owner binding.
- **User switch**: user.id change may leave A index/cache. UI uses B id, but direct URL bypasses UI.
- **Logout**: local auth clear is safe for UI, but offline cache/index remain by product behavior.
- **Session expiration**: offline restore on network failure/500 can show persisted user, but authenticatedRequest has no accessToken and cannot call API.
- **Tampered index**: ownerId entry can be changed; UI uses key ownerId and entry ownerId not validated.
- **Legacy global index**: global key is read only when ownerId absent. UI uses user.id, so normal logged-in UI does not read global key.
- **SW message**: any same-origin page can post CACHE_AUDIO/CANCEL to active worker.
- **Range**: malformed range returns 416; valid range slices cache.

## 7. Multi-user Isolation Matrix — MU01–MU20

تمام 20 ID در Runner فعلی `test.skip` شدند و **BLOCKED** هستند. دلیل مشترک: حساب A/B مستقل، Test DB، API/MinIO واقعی، Browser Context factory و ownership assertions در دسترس نبودند.

| IDs | هدف | وضعیت |
|---|---|---|
| MU01–MU20 | Index/Cache/UI/Logout/Reload/Restart/Legacy/Tampering/Concurrent/Reconciliation isolation | BLOCKED |

هیچ MU ID PASSED نیست.

## 8. Logout Security Matrix — LO01–LO10

تمام 10 ID **BLOCKED**. Logout unit behavior source-level بررسی شد، اما واقعی Browser A→Logout→B و multi-tab offline logout اجرا نشد.

## 9. Session Expiration Matrix — SE01–SE10

تمام 10 ID **BLOCKED**. Unit auth-api specs برای 401/403/network/500 موجودند، اما real browser 401/403/500/expired session across tabs اجرا نشد.

## 10. Sensitive Data Storage Audit

- LocalStorage: `castaminofen.offlineUser.v1` AuthUser only; scoped offline index.
- Zustand memory: accessToken/csrfToken/user/sessionState.
- SessionStorage: no relevant project storage found.
- IndexedDB: no relevant auth/offline index usage found.
- Cache Storage: shared audio cache URL key.
- Player State: Zustand memory/local storage? player progress persisted through localStorage maybe not auth secret.
- URL Parameters: offline route URL query.
- Logs: no token logging found in reviewed auth-api.
- Browser actual storage scan: Auth E2E inspected localStorage and confirmed access token/password absent; current run 2/2.
- Full 7-phase storage matrix: **BLOCKED**.

## 11. Cache Ownership

- Cache name `castaminofen-audio-v1`.
- Key URL کامل.
- Shared cache between users.
- Index ownerId scoped.
- `isEpisodeAvailableOffline(url,ownerId)` checks cache URL + owner index.
- `listValidOfflineEpisodes(ownerId)` reconciles only selected owner index, but orphan cleanup uses all cache keys and deletes cache entries not in selected index. This is a cross-user reconciliation risk: when User B reconciliation runs, cache entries belonging to User A are not in B index and can be deleted.
- `removeOfflineEpisode` deletes cache URL globally; User B could delete A cache URL if URL known.
- Actual cross-user reconciliation test: **BLOCKED**.

## 12. Offline URL Security

- Route: `/__offline_audio__?url=<encoded>`.
- SW `offlineUrl` from query and cache.match(offlineUrl).
- No ownerId/auth binding.
- Cache miss offline route returns Response.error.
- Invalid URL in query: cache.match invalid string likely miss.
- Direct URL with known cached URL can access cache.
- URL credentials rejected for CACHE_AUDIO download.
- Range parser malformed 416.
- Browser URL/Range matrix: **NOT RUN**.
- Real cross-user direct URL: **BLOCKED**.

## 13. API Authorization

- `AccessTokenGuard` derives `req.auth.userId`.
- Listener dashboard/library/history use req.auth.userId.
- Catalog controller uses guards and public/private logic.
- Ownership source review found no obvious IDOR in listener endpoints.
- API integration cross-user A/B: **BLOCKED**.
- `DATABASE_URL` absent -> API build/typecheck blocked.
- API Unit 135/135 passed but not ownership integration.

## 14. Service Worker Security

- Message origin/scope: no explicit origin check.
- Message validation: data.url string and type.
- OperationId optional string.
- `CACHE_AUDIO_CANCEL` cancels URL set.
- any same-origin page can post CACHE_AUDIO/CANCEL.
- Worker cache access shared.
- invalid message returns.
- direct offline route no owner/auth.
- Worker security Browser matrix: **BLOCKED**.

## 15. Browser Security Regression

Current Run:
- Auth E2E 2/2 PASSED with routeApi mock: login/offline reload/persisted user/context restart.
- Offline Audio E2E 1/1 PASSED with remote audio route mock: cache/decode/synthetic route/seek.
- These tests prove browser mechanics, not real A/B auth/ownership.
- Real multi-user/reload/restart/logout/expiration: **BLOCKED**.

## 16. Production Code Changes

هیچ Production Code تغییر نکرد.

## 17. Test-only Changes

- Added `apps/web/e2e/offline-security-multi-user.spec.ts`.
- 40 test IDs (`MU01–MU20`, `LO01–LO10`, `SE01–SE10`) are independent skipped tests.
- Runner execution 40 skipped/BLOCKED.
- No test-only instrumentation added to production bundle.

## 18. Root Cause Analysis

1. Test environment lacks independent A/B accounts and isolated DB.
2. API cannot build/typecheck without DATABASE_URL.
3. Existing auth E2E uses routeApi mock; real API/session not exercised.
4. Existing UI offline integration references real test account/episode but environment unavailable.
5. Offline route architecture has no server-side authenticated owner binding.
6. shared cache URL key is intentionally shared but ownership is only in localStorage index.
7. reconciliation cleanup is owner-index-based but cache global; cross-user deletion risk.

## 19. Web Quality Gates

- Web Unit: 39/39 PASSED.
- Web Lint: PASSED.
- Web Typecheck: PASSED.
- Web Production Build: via Playwright webServer PASSED.
- Auth E2E: 2/2 PASSED (mock API).
- Offline Audio E2E: 1/1 PASSED (mock remote audio).
- 40-ID security spec: 40 skipped/BLOCKED.

## 20. API Quality Gates

- API Unit: 135/135 PASSED.
- API Lint: PASSED.
- API Build: BLOCKED, DATABASE_URL absent.
- API Typecheck: BLOCKED, DATABASE_URL absent.
- API integration/ownership: BLOCKED.

## 21. Production Bundle Isolation

- Build successful via Playwright webServer.
- Test-only spec is under e2e and not imported by production.
- Full bundle/source-map grep isolation: **NOT RUN**.
- No test credentials added to production.

## 22. BLOCKED Items

- MU01–MU20
- LO01–LO10
- SE01–SE10
- Real API A/B integration
- Test Database isolation
- MinIO/episode test data
- Browser restart real A/B
- Cross-user direct offline URL actual
- Cross-user reconciliation actual
- Sensitive storage full 7-phase matrix
- API ownership integration
- Service Worker security matrix

## 23. NOT RUN Items

- Browser URL/Range matrix
- Full bundle/source-map isolation
- 5 sequential race runs
- parallel race runs
- full 40-ID actual browser execution

## 24. Remaining Risks

- High potential: direct offline URL cache access without owner/auth binding.
- High potential: reconciliation global cache cleanup can delete other user's cache.
- Medium: tampered ownerId entry not cryptographically validated.
- Medium: same-origin page can post unrestricted worker cache messages.
- Medium: 500 restore shows persisted user offline, but authenticatedRequest remains blocked.
- Low: legacy global index normal UI does not read it when user.id exists.

## 25. Test ID Accounting

| Domain | IDs | PASSED | FAILED | BLOCKED | NOT RUN | Total |
|---|---|---:|---:|---:|---:|---:|
| Multi-user Isolation | MU01–MU20 | 0 | 0 | 20 | 0 | 20 |
| Logout Security | LO01–LO10 | 0 | 0 | 10 | 0 | 10 |
| Session Expiration | SE01–SE10 | 0 | 0 | 10 | 0 | 10 |
| Current Browser Mechanics | Auth 2 / Offline 1 | 3 | 0 | 0 | 0 | 3 |
| Additional Security Domains | URL/Range/Storage/API/SW | 0 | 0 | 0 | 12+ | 12+ |

فرمول: TOTAL = PASSED + FAILED + BLOCKED + NOT RUN. برای 40 الزامی: 40 = 0+0+40+0.

## 26. Exact Reproduction Commands

```bash
npm --prefix apps/web run test -- --run
npm --prefix apps/api run test -- --run
npm --prefix apps/web run lint
npm --prefix apps/web run typecheck
npm --prefix apps/api run lint
npm --prefix apps/api run build
npm --prefix apps/api run typecheck
cd apps/web && npx playwright test --config playwright.config.ts e2e/auth.spec.ts
cd apps/web && npx playwright test --config playwright.config.ts e2e/offline-audio.spec.ts
cd apps/web && npx playwright test --config playwright.config.ts e2e/offline-security-multi-user.spec.ts
git diff --check
```

## 27. Changed Files

- `apps/web/e2e/offline-security-multi-user.spec.ts` — 40-ID blocked runner.
- `phase-3-2-7-offline-security-multi-user-isolation-fa.md` — current evidence report.

## 28. Cleanup Results

- No production data modified.
- No test database created.
- No test accounts created.
- No secrets/credentials recorded.
- Current worktree changes only spec/report.
- Temporary Playwright reports remain under existing output locations; no cleanup requested.

## 29. Final Acceptance Decision

**NOT ACCEPTED / PARTIAL SUCCESS.**

FULL SUCCESS نیازمند 40/40 actual PASSED، Sensitive Storage Audit، Cache Ownership، Offline URL، API Authorization، Service Worker، Browser Regression، Bundle Isolation و صفر Critical/High unresolved است. این اجرای فعلی این موارد را اثبات نکرد.
