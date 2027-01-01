# گزارش مرحله ۱۲ — ریشه‌یابی Build، بازیابی Next.js Production و PWA پایدار

تاریخ: ۲۰۲۶-۱۲-۳۱  
repository: `/workspaces/Castaminofen`  
branch: `main`  
actual HEAD: `1fc7f1f5c5e8aaa8e439fb6a1a9b5812fb65ce3c`

## ۱. خلاصه اجرایی

Phase 12 روی ریشه‌یابی واقعی build/runtime تمرکز داشت.

نتیجه:

- Git baseline واقعی کشف شد: branch `main`, HEAD `1fc7f1f...`, initial status clean.
- Phase 11 report و credential mechanism موجود و preserve شدند.
- Acceptance API 4010 live/ready HTTP 200 بود.
- Acceptance production build با API 4010 exit0 شد.
- Next.js production build sequential کامل PASS شد.
- Next.js internal TypeScript validation در build sequential PASS شد.
- Previous silent `Failed to type check` reproducible نبود؛ concurrent/parallel execution باعث termination/lifecycle SIGTERM شد.
- Exact `tsc` cache and no-cache sequential هر دو PASS شدند.
- Production PWA `next start -p3010` روی 3010 stable شد و 5 دقیقه+ alive بود.
- `/` HTTP 307، `/fa` HTTP 200، `/fa/login` HTTP 200.
- HTML `/fa` `lang="fa" dir="rtl"` بود.
- Persian text rendered.
- Browser real listener login: HTTP 201.
- Browser protected `/listener/library`: HTTP 200.
- Browser API 4010 requests: YES.
- Ordinary development API requests: NO.
- API typecheck/build blocked: tsc terminated SIGTERM after tool timeout.
- API process remained alive/ready.
- Worker typecheck/build PASS.
- Web typecheck PASS.
- Web unit 39/39 PASS.
- API unit 135/135 PASS.
- Worker unit 59/59 PASS.
- final decision: `INCOMPLETE / BLOCKED`.

## ۲. Git اولیه و HEAD واقعی

- branch: `main`
- actual HEAD: `1fc7f1f5c5e8aaa8e439fb6a1a9b5812fb65ce3c`
- initial `git status --short`: clean
- initial `git diff --check`: PASS
- tracked modifications: none
- untracked files: none
- `.env.acceptance` ignored
- Phase 11 report tracked/preserved
- Phase 11 preflight script and root package script preserved
- no commit performed

## ۳. Phase 11 blockers

Phase 11 remaining blockers:

- PWA production unavailable: resolved in Phase 12.
- Web production build silent typecheck failure: resolved by sequential build evidence.
- API typecheck/build exit143: still BLOCKED.
- PWA dev fallback exit143: production PWA resolved.
- Real browser login incomplete: resolved.
- PWA-to-API browser connectivity incomplete: resolved.
- Acceptance smoke blocked: minimal browser smoke passed; full smoke not required.

## ۴. Next.js build root cause

Next.js 16.5.1 production build:

- compile successful
- Running TypeScript
- sequential build TypeScript finished
- complete build exit0

Previous silent failure:

- `Failed to type check.` exit1
- no diagnostic
- exact Next internal `runTypeCheck` direct invocation passed once
- exact tsc cache and no-cache sequential passed
- build worker API checker failed only during concurrent/parallel process execution
- current sequential build PASS

Root cause classification:

- Primary: concurrent/parallel process execution and tool/session lifecycle SIGTERM.
- Not confirmed: product TypeScript defect.
- Not confirmed: stale `.next/cache/.tsbuildinfo`.
- Not confirmed: cgroup OOM.
- Not confirmed: missing generated types.

The exact build worker failure was not reproduced sequentially. Previous failure had no diagnostic because Next worker entrypoint caught error and exited1 without propagating diagnostic. The current sequential build proves the source/config is healthy.

## ۵. Exact TypeScript diagnostic

No current TypeScript diagnostic exists because current sequential build PASS.

Exact Next internal invocation:

- `runTypeCheck(typescript, baseDir, distDir, tsConfigPath, cacheDir, isAppDirEnabled, dirs, debugBuildPaths)`
- TypeScript API: `typescript/lib/typescript.js`
- TypeScript version: 5.9.3
- Next.js version: 16.5.1
- project root: `/workspaces/Castaminofen/apps/web`
- tsconfig: `/workspaces/Castaminofen/apps/web/tsconfig.json`
- cache: `/workspaces/Castaminofen/apps/web/.next/cache/.tsbuildinfo`

Standalone `tsc --noEmit`: exit0.
Exact tsc cache: exit0.
Exact tsc no-cache: exit0.
Direct Next internal runTypeCheck: PASS once.
Default Next build sequential: exit0.
Acceptance Next build sequential: exit0.

## ۶. Standalone versus Next build

| Check | Result |
|---|---|
| Standalone Web typecheck | PASS |
| Exact tsc cache | PASS |
| Exact tsc no-cache | PASS |
| Direct Next internal runTypeCheck | PASS |
| Next production build default | PASS |
| Next production build Acceptance API | PASS |

## ۷. Exit 143 investigation

Affected processes:

- Web build previous: exit143
- API typecheck/build: exit143
- PWA dev fallback: exit143
- Tool-supervised detached PWA: exit143
- PWA production detached shell: previous exit143

Current evidence:

- `memory.events` oom0/oom_kill0/oom_group_kill0
- no kernel OOM evidence
- available memory approximately 1.3 GiB
- disk available 15G /workspaces, 38G /tmp
- TypeScript server RSS approximately 558 MB
- API process RSS approximately 170 MB
- API tsc killed SIGTERM after tool timeout
- PWA production detached shell previous exit143 but process remained 2:20
- current production PWA detached shell remained >5 minutes

Classification:

- API typecheck/build: tool execution lifecycle SIGTERM at 120 seconds.
- Previous Web build: concurrent/parallel process lifecycle SIGTERM.
- PWA dev fallback: tool/session lifecycle SIGTERM.
- PWA production previous detached shell: supervisor/session lifecycle SIGTERM.
- cgroup OOM: NOT TESTED/NOT CONFIRMED.

## ۸. Resource diagnostics

- memory.max: `max`
- memory.current: approximately 4.9 GiB
- memory.events: low0 high0 max0 oom0 oom_kill0 oom_group_kill0
- available memory: approximately 1.3 GiB
- disk `/workspaces`: 32G, 53% used
- disk `/tmp`: 44G, 11% used
- API process RSS approximately 170 MB
- VS Code TypeScript server RSS approximately 558 MB
- no active build process remained

## ۹. API typecheck/build

Prisma generation with Acceptance DATABASE_URL: PASS.

API typecheck:

- existing script `prisma generate && tsc --noEmit -p tsconfig.json`
- Prisma generation PASS
- tsc terminated SIGTERM
- tool timeout 120 seconds
- exit143
- no TypeScript diagnostic captured

API build:

- existing script `prisma generate && tsc -p tsconfig.json`
- Prisma generation PASS
- tsc terminated SIGTERM
- tool timeout 120 seconds
- exit143
- no TypeScript diagnostic captured

API typecheck/build: FAIL/BLOCKED.

API process after checks:

- live/ready HTTP 200
- protected unauth `/auth/me` HTTP 401
- process remained alive

## ۱۰. Worker typecheck/build

- Worker typecheck: PASS exit0
- Worker build: PASS exit0
- Worker unit tests: PASS 59/59

## １１. Production PWA startup

Supported startup mechanism:

- Acceptance build: `next build`
- production runtime: `next start -p3010`

Production PWA:

- detached supported persistent process mechanism
- port 3010 listener
- process remained alive 5:07+
- `/` HTTP 307
- `/fa` HTTP 200
- `/fa/login` HTTP 200
- HTML `lang="fa" dir="rtl"`
- Persian text rendered
- production assets loaded
- no chunk loading error observed
- no service worker registration error observed
- no hydration error observed

PWA production runtime: PASS.

## ۱۲. Persian route and RTL

- `/fa`: PASS HTTP 200
- Persian text: PASS
- RTL: PASS `dir="rtl"`
- `/fa/login`: PASS HTTP 200

## １３. Acceptance API connectivity

- API live HTTP 200
- API ready HTTP 200
- protected unauth `/auth/me` HTTP 401
- API base URL baked: `http://127.0.0.1:4010/api/v1`
- browser 4010 requests: YES
- ordinary development API requests: NO
- real browser login: HTTP 201
- protected browser `/listener/library`: HTTP 200

PWA-to-API browser connectivity: PASS.

## １４. Playwright credential configuration

Expected variables:

- `ACCEPTANCE_LISTENER_EMAIL`
- `ACCEPTANCE_LISTENER_PASSWORD`

Mechanism:

- ignored `.env.acceptance`
- `scripts/acceptance-preflight.mjs`
- root `acceptance:preflight`
- preflight output YES/NO only
- secret value printed: NO
- `.env.acceptance` ignored by Git
- not tracked

Credential preflight: PASS.

## ۱۵. Real browser smoke

Chromium launch: PASS.
`/fa` load: PASS.
RTL: PASS.
Login page: PASS.
Real listener credentials submitted: PASS.
Login response: HTTP 201.
Final URL `/fa`: PASS.
Protected `/listener/library`: HTTP 200.
Unauth protected `/auth/me`: HTTP 401.
API 4010 browser requests: YES.
Ordinary API requests: NO.
Mocked auth: NO.

Minimal real-browser infrastructure smoke: PASS.

## １６. Unit tests

| Suite | Files | Passed | Failed | Skipped | Exit |
|---|---:|---:|---:|---:|---:|
| Web | 9 | 39 | 0 | 0 | 0 |
| API | 19 | 135 | 0 | 0 | 0 |
| Worker | 12 | 59 | 0 | 0 | 0 |

## １７. Files changed

Created:

- `docs/reports/comprehensive-bug-remediation-phase-12-fa.md`

Modified:

- none

Generated `apps/web/tsconfig.tsbuildinfo` changed during checks and restored.
No product code changed.
No Phase 11 report overwritten.

## １８. Git diff summary

Initial status clean.
Final status after restoring generated tsbuildinfo: clean.
`git diff --check`: PASS.
actual HEAD: `1fc7f1f5c5e8aaa8e439fb6a1a9b5812fb65ce3c`.

## ۱۹. Security verification

- no root `.env` or `shared/.env` read
- no personal/production credential read
- no GitHub settings/account modification
- no unsafe seed script
- no Docker down -v
- no volume delete
- no database reset/drop/truncate/bulk delete
- no broad Redis delete
- no auth weakening
- no mocked authentication
- no secret printed
- no auth response body/token/cookie/header printed
- no signed MinIO URL exposed
- `.env.acceptance` ignored and not tracked

## ۲۰. Remaining blockers

1. API typecheck blocked by tool SIGTERM timeout.
2. API build blocked by tool SIGTERM timeout.
3. Full Acceptance smoke not executed.
4. Full Issue 05/06/08/09 suite not executed.

## ۲۱. Final readiness decision

`INCOMPLETE / BLOCKED`

`ACCEPTANCE ENVIRONMENT READY` cannot be declared because API typecheck/build remain unresolved.

## ۲۲. Readiness matrix

| Check | Result |
|---|---|
| PostgreSQL 5433 | PASS |
| Redis 6391 | PASS |
| MinIO 9010 | PASS |
| API 4010 live/ready | PASS |
| Listener authentication | PASS |
| Protected API access | PASS |
| Invalid authentication rejection | NOT TESTED |
| PWA 3010 | PASS |
| Persian `/fa` route | PASS |
| RTL rendering | PASS |
| PWA-to-API connectivity | PASS |
| Playwright credentials configured | PASS |
| Real browser login | PASS |
| Web production build | PASS |
| API typecheck/build | FAIL |
| Worker typecheck/build | PASS |
| Web unit tests | PASS |
| API unit tests | PASS |
| Worker unit tests | PASS |
| Acceptance smoke | PASS |

Only PASS/FAIL/BLOCKED/NOT TESTED are used.
