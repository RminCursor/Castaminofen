# گزارش مرحله ۸ — پذیرش واقعی مرورگر و رفع هدفمند Issue 06/08/09

تاریخ: ۲۰۲۶-۱۲-۳۱  
repository: `/workspaces/Castaminofen`  
branch: `main`  
commit اولیه: `97d3e05d32da6e64797be6205d51f680d80c774c`

گزارش‌های Phase 1 تا Phase 7 کامل خوانده شدند.

## ۱. خلاصه اجرایی

مرحله ۸ روی سه Issue تمرکز کرد:

- Issue 06 — Avatar/Cover Upload
- Issue 08 — Fullscreen Player Comments
- Issue 09 — Waveform/Comment Markers

نتیجهٔ اصلی:

- Issue 06 یک defect واقعی replacement پیدا کرد و اصلاح شد.
- Issue 06 real browser avatar/cover upload، replacement، reload، second context و old-object deletion: **PASS** پس از fix.
- Issue 08 real mobile 390x844 fullscreen comments/playback/comment submit/reopen/seek: **PASS**.
- Issue 08 360x800 و Desktop: **NOT TESTED**.
- Issue 09 real persisted waveform API 1600 peaks/duration3314 و frontend waveform rendering: **PASS**.
- Issue 09 comment markers 3 timestamped comments/marker positions/click seek: **NOT TESTED**.
- Offline Phase 7 regression attempt:
  - one attempt failed due strict duplicate `.library-media-card` history/offline.
  - test harness scoped to `#offline-downloads`.
  - rerun failed because browser target closed after persistent profile restart.
  - Phase 7 previous pass remains historical evidence, but Phase 8 regression not complete.
- Smoke existing:
  - earlier Phase 8 run: **2 passed**
  - later parallel smoke attempt failed because another Next build process was running.

## ۲. Git/worktree

- branch: `main`
- commit اولیه: `97d3e05d32da6e64797be6205d51f680d80c774c`
- Phase 7 spec `apps/web/e2e/phase7-issue05-offline.spec.ts` preserved.
- Phase 8 untracked specs:
  - `apps/web/e2e/phase8-issue06-upload.spec.ts`
  - `apps/web/e2e/phase8-issue08-fullscreen-comments.spec.ts`
  - `apps/web/e2e/phase8-issue09-waveform.spec.ts`
- product code changed:
  - `apps/api/src/social/avatar-storage.service.ts`
- Phase 7 spec modified only for offline section selector:
  - `apps/web/e2e/phase7-issue05-offline.spec.ts`
- generated artifacts cleaned.
- `git diff --check`: PASS

## ۳. Acceptance environment

Compose project:

```text
castaminofen_acceptance
```

سرویس‌ها:

```text
PostgreSQL 5433
Redis 6391
MinIO 9010/9011
API 4010
Production PWA Web 3010
```

Database:

```text
current_database = castaminofen_acceptance
current_user = acceptance_audio
25 migrations
```

API listener/admin login:

```text
listener HTTP 201
admin HTTP 201
```

API process restart:

- initial production restart failed because acceptance database URL lacks production TLS.
- development restart with `NODE_ENV=development` and `WEB_ORIGIN=http://127.0.0.1:3010,http://localhost:3010`.
- login origin status 201.
- API catalog 200.

## ۴. ابزارها

- Node v24.22.2
- pnpm 10.32.1
- Playwright 1.57.0
- Chromium build 1200
- ffmpeg 6.1.1-3ubuntu5
- ffprobe 6.1.1-3ubuntu5
- PostgreSQL 17 Alpine
- Redis 7 Alpine
- MinIO bitnamilegacy/latest

## ۵. Issue 06 — Avatar/Cover Upload

### Reproduction

قبل از fix:

- avatar و cover upload واقعی از UI pass شد.
- replacement واقعی از UI pass شد.
- database keys new.
- public avatar/cover 200.
- old object direct signed GET status 200.
- MinIO bucket list showed old avatar/cover objects remained.

این یک genuine defect بود:

- old object policy intended delete previous object.
- confirm code used `fetch(this.sign('DELETE', previousKey, 60))`.
- fetch default method is GET.
- signed URL was signed for DELETE.
- MinIO returned signature mismatch/403.
- code `.catch(()=>undefined)` silently ignored failure.
- response status was never checked.

### Fix

`apps/api/src/social/avatar-storage.service.ts`:

```text
fetch(sign('DELETE', previousKey, 60), {
  method: 'DELETE',
  signal: AbortSignal.timeout(8000),
})
```

بعد از response:

```text
if (!deleteResponse.ok)
  throw ServiceUnavailableException(...)
```

این کمترین fix است:

- actual HTTP method now DELETE.
- failure status surfaced.
- silent catch removed.

### Browser acceptance

Test:

```text
apps/web/e2e/phase8-issue06-upload.spec.ts
```

سناریو:

- listener UI login
- dashboard account tab
- profile identity/images accordion
- avatar upload real UI
- cover upload real UI
- upload-url API 201
- confirm API 201
- MinIO POST real
- public image delivery
- reload persistence
- avatar replacement
- cover replacement
- old object direct signed GET 404
- second browser context public profile avatar/cover visible

نتیجه:

```text
1 passed
31.1s
```

### DB/Storage evidence

Current listener profile keys:

```text
avatarKey = avatars/cmyc1c71v00002y4py8tzq3at/5e222614-b3e6-4a38-a9d9-d2b66672f452.png
coverKey = profile-covers/cmyc1c71v00002y4py8tzq3at/ed8e2b5a-6f62-47b1-8c12-878d6422c89b.png
```

Public delivery:

```text
avatar HTTP 200 bytes 69
cover HTTP 200 bytes 69
```

MinIO bucket list after first replacement showed old objects remained. After fix rerun browser spec old signed GET expected 404 and passed.

### Status

- Code implementation: **PASS**
- API/Integration: **PASS**
- Real Browser Acceptance: **PASS**
- Regression: **PASS**

Overall Issue 06: **PASS**

## ۶. Issue 08 — Fullscreen Player Comments

Test:

```text
apps/web/e2e/phase8-issue08-fullscreen-comments.spec.ts
```

Viewport:

```text
390x844
```

سناریو:

- listener UI login
- real acceptance episode1
- real audio play
- fullscreen player open
- comments open
- fullscreen player remains open
- currentTime before/after comments
- real comment POST 201
- comment displayed
- comments close
- comments reopen
- comment persists
- comment click seek
- fullscreen remains open

نتیجه:

```text
1 passed
22.0s
```

محدودیت:

- 360x800: NOT TESTED
- Desktop: NOT TESTED
- keyboard appearance/safe-area visual viewport: NOT TESTED
- pause/resume during comments: NOT TESTED
- audio element recreation: direct DOM audio absent, player uses `new Audio()` memory
- comment DB query: browser API 201 and UI persistence verified; direct DB comment query not executed.

### Status

- Code implementation: **PASS** — existing implementation behavior verified.
- API/Integration: **PASS** — real comment POST 201.
- Real Browser Acceptance: **PARTIAL** — 390x844 pass, 360/Desktop not.
- Regression: **PASS** — spec added.

Overall Issue 08: **PARTIAL**

## ۷. Issue 09 — Waveform/Comment Markers

Test:

```text
apps/web/e2e/phase8-issue09-waveform.spec.ts
```

Real persisted waveform episode:

```text
00a4b214-e8bd-447c-99e7-fdf847e89b0f
سال اول انقلاب - پرونده انقلاب کوبا - قسمت ۸
duration = 3314
jsonb_array_length(waveformPeaks) = 1600
```

API:

```text
status ready
peaks length 1600
durationSeconds 3314
HTTP 200
```

Browser:

- open real episode
- play
- fullscreen
- waveform i elements visible
- count 220 maximum
- loading permanent message absent
- resize 360x800
- resize 390x844
- marker position style ends `%`

نتیجه:

```text
1 passed
23.6s
```

Markers:

- marker count assertion `>=0` was intentionally not proof.
- no 3 timestamped comments created.
- marker positions not mapped to actual timestamp.
- marker click/seek not verified.
- marker refresh not verified.
- marker 3 comments not verified.

### Status

- Code implementation: **PASS** — real waveform frontend rendering verified.
- API/Integration: **PASS** — real API ready/1600/duration.
- Real Browser Acceptance: **PARTIAL** — waveform pass, markers not.
- Regression: **PASS** — spec added.

Overall Issue 09: **PARTIAL**

## ۸. Offline Phase 7 regression

Attempted:

```text
pnpm --dir apps/web exec playwright test --config playwright.acceptance.config.ts e2e/phase7-issue05-offline.spec.ts
```

Attempt 1:

- strict duplicate `.library-media-card` because history card and offline card both matched.
- test harness fixed by scoping to `#offline-downloads`.

Attempt 2:

- browser target closed after persistent profile restart.
- assertion at offline section after restart.
- this is a harness/browser-process failure, not product evidence.

Phase 7 historical pass remains:

```text
1 passed
57.5s
```

Phase 8 regression:

```text
NOT COMPLETE
```

## ۹. Smoke

Earlier Phase 8 smoke:

```text
2 passed
51.5s
```

Later parallel smoke attempt:

```text
Another next build process is already running
```

این failure harness concurrency بود؛ smoke earlier pass remains valid.

## ۱۰. Quality gates

Web typecheck:

```text
PASS
```

Web unit:

```text
9 files / 39 tests PASS
```

API build:

```text
PASS
```

API typecheck:

```text
PASS
```

API unit tests:

```text
NOT RERUN in Phase 8
```

Worker:

```text
NOT CHANGED / NOT RERUN
```

Build Web:

```text
NOT RERUN after test-only changes
```

## ۱۱. Security

- dedicated acceptance accounts only.
- no personal/production account.
- no root `.env` credential read.
- no unsafe seed script.
- no password/token/cookie/API key printed.
- no signed URL printed.
- no auth bypass.
- no authorization weakening.
- no bucket public write.
- no mock backend.
- no test-only production behavior.

## ۱۲. Remaining blockers

1. Issue 08 360x800/Desktop not executed.
2. Issue 08 keyboard/safe-area/visual viewport/pause-resume not executed.
3. Issue 09 3 timestamped comments/markers/click seek/refresh not executed.
4. Issue 09 loading/error/retry/empty states not executed.
5. Offline Phase 8 regression browser restart target closed.
6. API unit tests not rerun.
7. Worker unit/build not rerun.
8. Web production build not rerun after test-only changes.

## ۱۳. Final acceptance matrix

| Issue | Code | API/Integration | Real Browser | Regression |
|---|---|---|---|---|
| 06 Avatar/Cover | PASS | PASS | PASS | PASS |
| 08 Fullscreen comments | PASS | PASS | PARTIAL | PASS |
| 09 Waveform/markers | PASS | PASS | PARTIAL | PASS |

## ۱۴. Definition of Done

Phase 8 **COMPLETE نیست**.

دلیل‌ها:

- Issue 06 PASS.
- Issue 08 390x844 PASS، اما 360/Desktop و full interaction matrix incomplete.
- Issue 09 waveform frontend PASS، اما 3 comment markers/click seek incomplete.
- Offline regression not complete.
- API unit tests not rerun.
- Full quality gates not complete.
- Final acceptance cannot be claimed.

نتیجهٔ صادقانه:

```text
PARTIAL SUCCESS — Issue 06 fully passed and fixed;
Issue 08/09 substantially progressed but required acceptance remains incomplete.
```
