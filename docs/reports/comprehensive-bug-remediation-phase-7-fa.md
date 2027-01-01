# گزارش مرحله ۷ — اجرای پذیرش واقعی مرورگر و رفع هدفمند محصول

تاریخ: ۲۰۲۶-۱۲-۳۱  
repository: `/workspaces/Castaminofen`  
branch: `main`  
commit بررسی‌شده: `b87f68bb283758956f4b63e20ee822f749f923f6`

گزارش‌های قبلی کامل خوانده شدند:

- `docs/reports/comprehensive-bug-remediation-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-2-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-3-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-4-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-5-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-6-fa.md`

## ۱. خلاصه اجرایی

مرحله ۷ از محیط اختصاصی `castaminofen_acceptance` استفاده کرد و محیط عادی `castaminofen` را تغییر نداد.

نتیجهٔ اصلی:

- Smoke واقعی Production PWA: **2 passed**
- Issue 05 کامل مرورگر واقعی: **1 passed**
- دو اپیزود واقعی Acceptance از UI دانلود شدند.
- Cache Storage واقعی و offline index owner-specific بررسی شد.
- شبکه browser واقعاً قطع شد.
- offline reload و library بررسی شد.
- episode1 pause/resume/seek و episode2 play بررسی شد.
- browser profile بسته و با همان profile، همچنان offline باز شد.
- auth restore و هر دو episode بعد از restart بررسی شد.
- network دوباره فعال شد و recovery reload بررسی شد.
- هیچ product defect جدید در Issue 05 پیدا نشد.
- هیچ code fix محصولی لازم نبود.
- test harness چند بار اصلاح شد:
  - owner-specific localStorage key
  - duplicate `.episode-header-play`
  - player audio در memory، نه DOM
  - strict pause/play selectors
  - 12-second episode clamp
  - async track load race
  - Escape collapse
- این اصلاحات harness/test بودند و code محصول تغییر نکرد.

> مهم: در این مرحله فقط Issue 05 به‌صورت کامل real browser acceptance اجرا شد. Issueهای 01 تا 04 و 06 تا 09 اجرا نشدند و در گزارش **NOT TESTED** ثبت شده‌اند. Phase 7 COMPLETE نیست و final acceptance nine-issue ادعا نمی‌شود.

## ۲. commit و worktree

- branch: `main`
- commit: `b87f68bb283758956f4b63e20ee822f749f923f6`
- worktree اولیه: clean
- worktree پایانی:
  - `?? apps/web/e2e/phase7-issue05-offline.spec.ts`
- `git diff --check`: PASS
- generated `playwright-acceptance-report` پاک شد.
- generated `tsconfig.tsbuildinfo` restore شد.

## ۳. وضعیت محیط Acceptance

Compose project:

```text
castaminofen_acceptance
```

سرویس‌ها:

```text
PostgreSQL 5433
Redis 6391
MinIO API 9010
MinIO Console 9011
API 4010
Production PWA Web 3010
```

Database:

```text
current_database = castaminofen_acceptance
current_user = acceptance_audio
_prisma_migrations completed = 25
```

Episodes:

```text
cmyc1c7ba00032y4p2vghu4yy | Acceptance Episode 1 | PUBLISHED
cmyc1c7dd00042y4p9u9b4en1 | Acceptance Episode 2 | PUBLISHED
```

Audio URLs:

```text
http://127.0.0.1:9010/acceptance-local/acceptance/episode-1.wav
http://127.0.0.1:9010/acceptance-local/acceptance/episode-2.wav
```

API catalog endpoint:

```text
HTTP 200
```

API listener/admin login:

```text
listener HTTP 201
admin HTTP 201
```

MinIO health:

```text
HTTP 200
```

## ۴. ابزارها و نسخه‌ها

- Node: v24.22.2
- pnpm: 10.32.1
- Playwright: 1.57.0
- Chromium build: 1200
- ffmpeg: 6.1.1-3ubuntu5
- ffprobe: 6.1.1-3ubuntu5
- PostgreSQL 17 Alpine
- Redis 7 Alpine
- MinIO bitnamilegacy/latest

## ۵. Smoke واقعی

دستور:

```text
source .env.acceptance.example
ACCEPTANCE_LISTENER_EMAIL="$ACCEPTANCE_LISTENER_EMAIL" \
ACCEPTANCE_LISTENER_PASSWORD="$ACCEPTANCE_LISTENER_PASSWORD" \
pnpm --dir apps/web exec playwright test \
  --config playwright.acceptance.config.ts \
  e2e/acceptance-smoke.spec.ts
```

نتیجه:

```text
2 passed
51.1s
```

Smoke:

- listener UI auth واقعی
- real acceptance episode
- production PWA server
- service worker active/ready
- persistent profile restart
- auth restored

## ۶. Issue 05 — Complete Offline Reliability

فایل test:

```text
apps/web/e2e/phase7-issue05-offline.spec.ts
```

دستور:

```text
source .env.acceptance.example
ACCEPTANCE_LISTENER_EMAIL="$ACCEPTANCE_LISTENER_EMAIL" \
ACCEPTANCE_LISTENER_PASSWORD="$ACCEPTANCE_LISTENER_PASSWORD" \
pnpm --dir apps/web exec playwright test \
  --config playwright.acceptance.config.ts \
  e2e/phase7-issue05-offline.spec.ts
```

نتیجه:

```text
1 passed
57.5s
```

سناریوی واقعی:

1. listener UI login.
2. episode1 واقعی باز شد.
3. actual UI download انجام شد.
4. episode2 واقعی باز شد.
5. actual UI download انجام شد.
6. Cache Storage برای هر دو URL بررسی شد.
7. هر دو bytes >100000 بود.
8. owner-specific offline index complete=true و byteSize برابر cache bytes بود.
9. library offline cards هر دو visible بود.
10. browser network واقعاً offline شد.
11. reload و `/fa/library` offline.
12. offline banner visible.
13. episode1 play.
14. currentTime >0.
15. pause.
16. resume و currentTime advance.
17. ۱۵ ثانیه جلو.
18. episode duration ۱۲ ثانیه بود؛ seek endpoint ۱۰ تا ۱۲ ثانیه verified.
19. episode2 play.
20. currentTime >0.
21. browser context close.
22. same persistent profile reopen while offline.
23. auth restore، body no login.
24. both offline cards visible.
25. episode1 play/currentTime >0.
26. episode2 play/currentTime >0.
27. network re-enable.
28. reload auth restored.

Evidence:

- real cache response bytes
- real cache match
- real localStorage owner-specific index
- real player currentTime text
- real pause/play buttons
- real seek endpoint
- real browser context restart
- real offline setOffline(true)
- real auth restore

محدودیت:

- request-level network log برای offline navigation تحلیل نشد.
- service worker controller after first reload در این test assert نشد؛ Smoke active/ready را verify کرد.
- direct audio element state قابل بررسی نبود، چون player `new Audio()` در memory استفاده می‌کند و `<audio>` در DOM ندارد.
- playback independent signal از currentTime و pause/resume/seek بود.

Status:

- Code implementation: **PASS** — existing implementation behavior verified.
- API/Integration: **PASS** — real API, real acceptance episodes, real MinIO WAV, real cache/index.
- Real Browser Acceptance: **PARTIAL** — full behavior passed, request-level network analysis missing.
- Regression: **PASS** — acceptance spec added and passed.

Overall Issue 05: **PARTIAL**.

## ۷. Issueهای 01 تا 04 و 06 تا 09

### Issue 01 — Persian/RTL

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 02 — Guest mobile navigation

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 03 — Dashboard Hero authorization

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 04 — Explore reliability

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 06 — Avatar/Cover upload

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 07 — Popup consistency

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 08 — Fullscreen comments

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

### Issue 09 — Waveform/markers

- Code implementation: **NOT TESTED**
- API/Integration: **NOT TESTED**
- Real Browser Acceptance: **NOT TESTED**
- Regression: **NOT TESTED**

## ۸. Root cause / defect policy

در Issue 05 هیچ genuine product defect پیدا نشد.

مشکلاتی که رخ دادند harness/test بودند:

1. index global key خوانده شد، اما code owner-specific key استفاده می‌کند.
2. duplicate `.episode-header-play` وجود داشت؛ first episode و global player.
3. player audio DOM ندارد؛ `new Audio()` memory.
4. pause/play selectors duplicate بودند.
5. episode duration ۱۲ ثانیه؛ ۱۵ ثانیه forward endpoint ۱۲.
6. async `loadTrack` race.
7. collapse click timeout؛ Escape keyboard behavior استفاده شد.

هیچ product fix implement نشد.

## ۹. فایل‌های تغییرکرده

ایجاد‌شده:

- `apps/web/e2e/phase7-issue05-offline.spec.ts`
- `docs/reports/comprehensive-bug-remediation-phase-7-fa.md`

هیچ product code تغییر نکرد.

## ۱۰. Regression test

Test جدید:

```text
apps/web/e2e/phase7-issue05-offline.spec.ts
```

این test:

- real listener UI auth
- real API
- real MinIO WAV
- real UI download
- real cache/index
- real browser offline
- real persistent profile restart
- real player currentTime/pause/resume/seek

## ۱۱. Unit / typecheck

Web typecheck:

```text
pnpm --filter @castaminofen/web typecheck
PASS
```

Web unit:

```text
pnpm --filter @castaminofen/web test
9 files passed
39 tests passed
```

API/Worker unit/typecheck/build در Phase 7 rerun نشدند؛ code product تغییر نکرد و Phase 7 focus real browser Issue 05 بود.

## ۱۲. Playwright

Smoke:

```text
2 passed
51.1s
```

Issue 05:

```text
1 passed
57.5s
```

Issue 01 تا 04 و 06 تا 09:

```text
NOT TESTED
```

## ۱۳. Security

- dedicated acceptance accounts فقط.
- no personal/production account.
- no root `.env` credential read.
- no unsafe seed script.
- no password/token/cookie/API key printed.
- no auth bypass.
- no backend mock.
- no authorization weakening.
- no bucket public write.
- no test-only production behavior.

## ۱۴. Remaining blockers

1. Issue 01 real browser RTL shared components not executed.
2. Issue 02 current production guest/authenticated mobile nav not executed.
3. Issue 03 admin/unauthorized hero not executed.
4. Issue 04 Explore failure/pagination matrix not executed.
5. Issue 06 avatar/cover real upload not executed.
6. Issue 07 popup desktop/mobile not executed.
7. Issue 08 fullscreen comments real mobile audio not executed.
8. Issue 09 waveform frontend/markers not executed.
9. Issue 05 request-level network log not analyzed.

## ۱۵. Final acceptance matrix

| Issue | Code | API/Integration | Real Browser | Regression |
|---|---|---|---|---|
| 01 Persian/RTL | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 02 Guest mobile nav | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 03 Dashboard Hero | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 04 Explore | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 05 Offline | PASS | PASS | PARTIAL | PASS |
| 06 Avatar/Cover | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 07 Popups | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 08 Fullscreen comments | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 09 Waveform | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |

## ۱۶. Definition of Done

Phase 7 **COMPLETE نیست**.

دلیل‌ها:

- Issue 05 real browser full sequence passed.
- Issue 05 request-level network analysis missing.
- Issue 01 تا 04 و 06 تا 09 NOT TESTED.
- All nine issues not independently verified.
- No product defect fixed in Phase 7.
- Full quality gates API/Worker not rerun.
- Final acceptance cannot be claimed.

نتیجهٔ صادقانه:

```text
PARTIAL SUCCESS — Issue 05 real browser acceptance substantially verified,
but full nine-issue acceptance remains incomplete.
```
