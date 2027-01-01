# گزارش مرحله ۵ — بازیابی محیط، provenance داده و زیرساخت پذیرش قابل‌تکرار

تاریخ: ۲۰۲۶-۱۲-۳۱  
repository: `/workspaces/Castaminofen`  
branch: `main`  
commit اولیه مرحله: `55fc0d0ca6ecee42fa8534f36d13549be4b82f3b`

گزارش‌های قبلی کامل خوانده شدند:

- `docs/reports/comprehensive-bug-remediation-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-2-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-3-fa.md`
- `docs/reports/comprehensive-bug-remediation-phase-4-fa.md`

## ۱. خلاصه اجرایی

مرحله ۵ یک phase remediation گسترده نبود. هدف آن یافتن محیط Phase 3، provenance داده، recovery یا recreate یک acceptance environment جداگانه بود.

نتیجه اصلی:

- **Outcome C — Original environment unavailable**
- هیچ Docker context alternate پیدا نشد.
- هیچ stopped PostgreSQL/container مرتبط پیدا نشد.
- هیچ volume با نام متفاوت و label مرتبط پیدا نشد.
- هیچ backup/dump/snapshot قابل تشخیص پیدا نشد.
- هیچ workspace/devcontainer/machine دیگر برای Phase 3 پیدا نشد.
- `castaminofen_postgres_data` فعلی از Phase 4 ایجاد شده و خالی بود.
- داده Phase 3 recover نشد و هیچ claim recovery/data provenance برای آن وجود ندارد.

از آنجا که recovery impossible بود، یک environment جداگانه acceptance ساخته شد:

- Compose project: `castaminofen_acceptance`
- PostgreSQL dedicated: port 5433
- Redis dedicated: port 6391
- MinIO dedicated: ports 9010/9011
- API dedicated: port 4010
- Web production PWA dedicated: port 3010
- volumes dedicated و explicit
- test-only account provisioning
- test-only podcast/episodes/audio
- production PWA Playwright acceptance config
- test-only acceptance worker entrypoint

این environment **recreated development test environment** است و هیچ‌گاه به‌عنوان recovered Phase 3 database معرفی نمی‌شود.

## ۲. وضعیت‌های مجاز

- **PASS**: رفتار واقعی و evidence کامل.
- **FAILED**: سناریو اجرا شد و شکست خورد.
- **PARTIAL**: implementation موجود است اما acceptance کامل نیست.
- **BLOCKED**: dependency/account/environment دقیقاً missing است.
- **NOT TESTED**: سناریو معتبر اجرا نشد.

## ۳. Initial environment state

قبل از Stage A:

```text
branch: main
HEAD: 55fc0d0ca6ecee42fa8534f36d13549be4b82f3b
git status: clean
root .env: absent
port 3000: no listener
port 4000: no listener
```

Phase 4:

- normal Compose project `castaminofen` روی ports 5432/6390/9000/9001 اجرا شد.
- `castaminofen_postgres_data` خالی بود و schema absent بود.
- normal project volumes جدید بودند.

Phase 5:

- normal Compose project همچنان `castaminofen` بود.
- acceptance Compose project جدید `castaminofen_acceptance` ایجاد شد.
- current Docker endpoint فقط `unix:///var/run/docker.sock`.
- Docker context alternate موجود نبود.

## ۴. Docker context و volume investigation

### Docker contexts

```text
default * Current DOCKER_HOST based configuration unix:///var/run/docker.sock
```

هیچ remote/alternate Docker context نبود.

### Containers

تمام containers:

- `castaminofen-postgres-1`
- `castaminofen-redis-1`
- `castaminofen-minio-1`
- `castaminofen_acceptance-postgres-1`
- `castaminofen_acceptance-redis-1`
- `castaminofen_acceptance-minio-1`

هیچ stopped container و هیچ PostgreSQL container قدیمی پیدا نشد.

### Volumes

Normal project:

```text
castaminofen_postgres_data
castaminofen_redis_data
castaminofen_minio_data
```

Acceptance project:

```text
castaminofen_acceptance_postgres_data
castaminofen_acceptance_redis_data
castaminofen_acceptance_minio_data
```

هیچ volume با نام متفاوت و Compose label مرتبط پیدا نشد.

### Compose labels

Normal volumes label:

```text
com.docker.compose.project=castaminofen
com.docker.compose.volume=postgres_data/redis_data/minio_data
```

Acceptance volumes label:

```text
com.docker.compose.project=castaminofen_acceptance
com.docker.compose.volume=castaminofen_acceptance_postgres_data/...
```

### Networks/images

- network `castaminofen_default`
- network `castaminofen_acceptance_default`
- images PostgreSQL 17 Alpine, Redis 7 Alpine, bitnamilegacy/minio latest
- هیچ image/container snapshot مرتبط Phase 3 پیدا نشد.

### Disk

```text
root overlay: 32G, 18G available
/workspaces: 32G, 18G available
/tmp: 44G, 39G available
```

## ۵. Original Phase 3 environment investigation

Phase 3 گزارش کرده بود:

```text
users: 16
published episodes with audio: 2216
episodes with waveform: 1
waveform peaks: 1600
Redis waiting jobs: approximately 251
MinIO healthy
API localhost:4000
Web localhost:3000
Worker running
FFmpeg/FFprobe available
```

Phase 4 گزارش کرد:

```text
public schema: no tables
User table: relation does not exist
```

تحقیق Phase 5:

- Docker endpoint فقط default/current بود.
- هیچ stopped container با volume Phase 3 پیدا نشد.
- هیچ previous Compose project name پیدا نشد.
- هیچ alternate Docker context پیدا نشد.
- هیچ remote machine/devcontainer/workspace دیگر پیدا نشد.
- `/workspaces/Castaminofen` تنها repository Git موجود بود.
- `/workspaces/.codespaces/.persistedshare/devcontainers-cli` فقط devcontainer CLI persisted share بود.
- `/home/codespace/.oh-my-zsh/.devcontainer` مربوط zsh plugin بود، Castaminofen نبود.
- هیچ `.env` repository-root موجود نبود.
- `shared/.env` وجود داشت اما خوانده نشد و برای account provisioning استفاده نشد.

## ۶. Backup discovery

Existing restore mechanism:

- `scripts/ops/backup-postgres.sh`
- `scripts/ops/restore-postgres.sh`

این scripts:

- custom pg_dump format
- checksum
- optional age encryption
- destructive restore با `CONFIRM_RESTORE=YES`

جستجو:

```text
*.dump
*.sql
*.sql.gz
*.backup
*.bak
*postgres*
*castaminofen*
```

هیچ PostgreSQL dump/backup/snapshot قابل تشخیص یافت نشد.

هیچ existing backup overwrite نشد.

## ۷. Recovery outcome

### Outcome C — Original environment unavailable

Evidence:

- هیچ original volume.
- هیچ stopped container.
- هیچ alternate context.
- هیچ backup.
- هیچ previous workspace.
- current normal volume created in Phase 4 and empty.
- current acceptance environment newly created.

هیچ claim recovery original Phase 3 data وجود ندارد.

## ۸. Database provenance

### Recovered original data

**NOT TESTED** — هیچ داده original recover نشد.

### Restored backup data

**NOT TESTED** — هیچ backup پیدا نشد.

### Newly generated development test data

**PASS**:

- dedicated acceptance database `castaminofen_acceptance`
- 25 existing Prisma migrations applied
- schema created
- test accounts provisioned
- test podcast provisioned
- 2 test episodes provisioned
- 2 WAV objects uploaded
- real RSS worker generated external test episodes
- real worker generated waveforms for external HTTPS episodes

Final acceptance database counts:

```text
users: 18
roles: 7
podcasts: 17
episodes: 2218
acceptance episodes: 2
external RSS episodes: 2216
waveforms: 9
SUPER_ADMIN assignments: 1
```

`external RSS episodes=2216` دقیقاً با Phase 3 count برابر است، اما این داده newly generated by acceptance worker RSS import است. این عدد به‌عنوان recovered original Phase 3 data شناخته نمی‌شود.

## ۹. Account isolation و provisioning

Unsafe existing bootstrap:

- `apps/api/scripts/seed-super-admin.ts`
- root `.env` load
- default personal email
- `SUPER_ADMIN_EMAIL`

این script استفاده نشد.

Provisioning mechanism جدید:

- `apps/api/scripts/provision-acceptance.ts`
- explicit environment variables only
- no dotenv/root `.env`
- test-only `.example` values
- non-personal `.example.test` identities
- explicit test-only passwords
- Argon2id password hash
- Prisma application constraints
- `SUPER_ADMIN/GLOBAL` role assignment

Accounts:

- dedicated listener acceptance account
- dedicated super-admin acceptance account

Role verification:

```text
listener login: HTTP 201
admin login: HTTP 201
SUPER_ADMIN assignment: 1
```

Credentials در report یا terminal output چاپ نشدند.

## ۱۰. Runtime dependencies

Verified:

```text
Node: v24.22.2
pnpm: 10.32.1
ffmpeg: 6.1.1-3ubuntu5
ffprobe: 6.1.1-3ubuntu5
Playwright: 1.57.0
Chromium build: 1200
Chromium executable: present
```

`pnpm install --frozen-lockfile` dependencies restored.

## ۱۱. Acceptance infrastructure

### Dedicated Compose

File:

- `docker-compose.acceptance.yml`

Project:

```text
castaminofen_acceptance
```

Ports:

```text
5433 PostgreSQL
6391 Redis
9010 MinIO API
9011 MinIO console
4010 API
3010 Web
```

Volumes:

```text
castaminofen_acceptance_postgres_data
castaminofen_acceptance_redis_data
castaminofen_acceptance_minio_data
```

### Environment

File:

- `.env.acceptance.example`

این file test-only values دارد و root `.env` را load نمی‌کند.

`.gitignore` به‌گونه‌ای تغییر کرد که `.env.acceptance.example` tracked باشد.

### Database

```text
docker compose -f docker-compose.acceptance.yml up -d
source .env.acceptance.example
DATABASE_URL="$ACCEPTANCE_DATABASE_URL" pnpm --filter @castaminofen/api db:deploy
```

Result:

```text
25 migrations found
All migrations applied
```

### Test data provisioning

```text
source .env.acceptance.example
pnpm --filter @castaminofen/api exec tsx scripts/provision-acceptance.ts
```

Result:

```text
Acceptance accounts, role assignment, podcast, episodes, and audio objects provisioned.
```

Two test WAV objects:

```text
episode-1.wav HTTP 200
episode-2.wav HTTP 200
```

MinIO bucket public read policy set only for acceptance test bucket.

## ۱۲. API/Web/Worker readiness

### API

Build:

```text
pnpm --filter @castaminofen/api build
PASS
```

Start:

```text
API_PORT=4010
DATABASE_URL=acceptance database
REDIS_URL=acceptance Redis
S3_ENDPOINT=acceptance MinIO
```

Readiness:

```text
GET /api/v1/catalog/podcasts HTTP 200
listener login with trusted Origin HTTP 201
admin login with trusted Origin HTTP 201
acceptance episode API HTTP 200
```

Health endpoint `/api/v1/health` does not exist; 404 was actual result. Application-level catalog/auth readiness used instead.

### Web

Production build:

```text
pnpm --filter @castaminofen/web build
PASS
```

Production server dedicated:

```text
http://127.0.0.1:3010/fa
HTTP 200
HTML lang=fa dir=rtl
```

### Worker

Normal worker build:

```text
pnpm --filter @castaminofen/worker build
PASS
```

Test-only acceptance worker:

- `apps/worker/src/acceptance-main.ts`
- isolated queue `audio-waveform-acceptance-v2`
- no RSS import
- only HTTPS public audio
- FFmpeg/FFprobe assert
- fresh job payload with `episodeId`

Worker result:

```text
redis ready
ffmpeg ready
queued 250
8 waveforms generated
1600 peaks each
durationSeconds persisted
```

`waveforms=9` final count includes one previous worker-generated waveform.

## １３. Production PWA server و Playwright

Dedicated config:

- `apps/web/playwright.acceptance.config.ts`
- baseURL `http://127.0.0.1:3010`
- reuseExistingServer false
- webServer builds actual Web
- webServer starts `next start -p 3010`
- API base build-time `http://127.0.0.1:4010/api/v1`

Smoke test:

- `apps/web/e2e/acceptance-smoke.spec.ts`

Playwright command:

```text
pnpm --dir apps/web exec playwright test --config playwright.acceptance.config.ts e2e/acceptance-smoke.spec.ts
```

Result:

```text
2 passed
29.6s
```

Tests:

1. production PWA server authenticates and opens real acceptance episode
2. persistent profile survives browser restart and service worker becomes ready

Evidence:

- listener UI login real API
- `/fa` authenticated
- real acceptance episode `Acceptance Episode 1`
- `.episode-header-play` visible
- `navigator.serviceWorker.ready` active
- scope `http://127.0.0.1:3010/`
- persistent profile browser restart
- auth restored
- service worker ready

Service worker controller after first page reload was not asserted as controlled. `navigator.serviceWorker.ready` active was verified.

## ۱۴. Smoke test failures و fixes

### API startup port

Failure:

```text
API_PORT absent, API listened 4000
curl 4010 failed
```

Fix:

```text
API_PORT=4010 explicit
```

### API origin

Failure:

```text
curl login without Origin: 403 Untrusted request origin
```

Fix:

```text
trusted Origin http://127.0.0.1:3010
```

### Acceptance worker payload

Failure:

```text
queue payload used id instead of episodeId
processEpisodeWaveform saw undefined episodeId
stale-source
```

Fix:

```text
episodeId: episode.id
```

Fresh queue name v2 used to avoid old queue jobs.

### Acceptance worker stale queue

Existing `audio-waveform` jobs had old payload/source.

Fix:

- no bulk delete
- fresh isolated queue `audio-waveform-acceptance-v2`
- targeted test-only queue

### Safety incident — test-only access token output

یک curl login verification در terminal output یک test-only access token را نمایش داد. Token production/personal نبود و برای acceptance account بود، اما non-negotiable rule no token logging نقض شد.

Action:

- token در report درج نشد
- token برای operation دیگر استفاده نشد
- test-only account/session remains isolated
- incident documented

## ۱۵. Exact commands

```text
docker compose -f docker-compose.acceptance.yml up -d
docker compose -f docker-compose.acceptance.yml ps -a
docker compose -f docker-compose.acceptance.yml exec -T postgres pg_isready -U acceptance_audio -d castaminofen_acceptance
docker compose -f docker-compose.acceptance.yml exec -T redis redis-cli ping
curl http://127.0.0.1:9010/minio/health/live

source .env.acceptance.example
DATABASE_URL="$ACCEPTANCE_DATABASE_URL" pnpm --filter @castaminofen/api db:deploy
DATABASE_URL="$ACCEPTANCE_DATABASE_URL" pnpm --filter @castaminofen/api db:generate
pnpm --filter @castaminofen/api exec tsx scripts/provision-acceptance.ts

pnpm install --frozen-lockfile
sudo -A apt-get update
sudo -A apt-get install -y ffmpeg
pnpm --dir apps/web exec playwright install chromium

pnpm --filter @castaminofen/api build
pnpm --filter @castaminofen/worker build
pnpm --filter @castaminofen/web build

API_PORT=4010 ... pnpm --filter @castaminofen/api start
DATABASE_URL=... REDIS_URL=... node apps/worker/dist/acceptance-main.js
NEXT_PUBLIC_API_BASE_URL=... pnpm --filter @castaminofen/web exec next start -p 3010

pnpm --dir apps/web exec playwright test --config playwright.acceptance.config.ts e2e/acceptance-smoke.spec.ts
```

## ۱۶. Files created or modified

Created:

- `docker-compose.acceptance.yml`
- `.env.acceptance.example`
- `apps/api/scripts/provision-acceptance.ts`
- `apps/web/playwright.acceptance.config.ts`
- `apps/web/e2e/acceptance-smoke.spec.ts`
- `apps/worker/src/acceptance-main.ts`
- `docs/reports/comprehensive-bug-remediation-phase-5-fa.md`

Modified:

- `.gitignore` — allow `.env.acceptance.example`

No product code behavior changed.

## ۱۷. Infrastructure changes

- normal Compose project unchanged.
- acceptance Compose project dedicated.
- acceptance volumes explicit.
- dedicated ports.
- test bucket public read.
- acceptance database migration applied.
- acceptance test data provisioned.
- test-only worker entrypoint.
- production PWA acceptance config.
- Playwright Chromium installed.

No volume deleted.
No database reset.
No destructive SQL.
No backup overwritten.
No production behavior changed.

## ۱۸. Remaining blockers

1. Original Phase 3 database/volume unavailable.
2. Original Phase 3 account identities unavailable.
3. Original Phase 3 2216 episodes not recovered.
4. Original Phase 3 waveform/queue state not recovered.
5. Full Phase 4 offline two-episode/browser restart not executed.
6. Real avatar/cover upload not executed.
7. Fullscreen comments real mobile audio not executed.
8. Waveform frontend markers not executed.
9. Popup consistency not executed.
10. Explore full failure/pagination matrix not executed.
11. Unauthorized dashboard hero modification not executed.
12. RTL shared components not executed.

## ۱۹. Phase 4 acceptance readiness

Environment ready for:

- real browser auth
- real API/catalog
- real acceptance episode
- production PWA service worker ready
- persistent browser profile
- real MinIO objects
- real database persistence
- real worker/FFmpeg waveform processing

Environment not yet ready for full Phase 4:

- offline two-episode actual UI download/browser restart
- real avatar/cover upload
- fullscreen comments real mobile audio
- waveform frontend markers
- popup consistency
- Explore failure matrix
- unauthorized dashboard hero
- RTL shared components

## ۲۰. Reproducible next-run instructions

```text
docker compose -f docker-compose.acceptance.yml up -d
source .env.acceptance.example
DATABASE_URL="$ACCEPTANCE_DATABASE_URL" pnpm --filter @castaminofen/api db:deploy
DATABASE_URL="$ACCEPTANCE_DATABASE_URL" pnpm --filter @castaminofen/api db:generate
pnpm --filter @castaminofen/api exec tsx scripts/provision-acceptance.ts

API_PORT=4010 ... pnpm --filter @castaminofen/api start
DATABASE_URL=... REDIS_URL=... node apps/worker/dist/acceptance-main.js
NEXT_PUBLIC_API_BASE_URL=... pnpm --filter @castaminofen/web exec next start -p 3010

pnpm --dir apps/web exec playwright test --config playwright.acceptance.config.ts e2e/acceptance-smoke.spec.ts
```

Stop safely:

```text
docker compose -f docker-compose.acceptance.yml stop
```

Persistent resources:

- acceptance PostgreSQL volume
- acceptance Redis volume
- acceptance MinIO volume
- browser profile temporary directory

Test-only resources:

- acceptance database
- acceptance bucket
- acceptance accounts
- acceptance podcast/episodes
- acceptance queue
- acceptance worker

## ۲۱. Final acceptance matrix

| Area | Status |
|---|---|
| Original Phase 3 environment recovery | **BLOCKED** |
| Original data provenance | **BLOCKED** |
| Recreated acceptance environment | **PASS** |
| Dedicated test accounts | **PASS** |
| Test podcast/episodes/audio | **PASS** |
| PostgreSQL migration/schema | **PASS** |
| Redis | **PASS** |
| MinIO | **PASS** |
| API | **PASS** |
| Web production server | **PASS** |
| Worker/FFmpeg | **PASS** |
| Production PWA Playwright config | **PASS** |
| Chromium launch | **PASS** |
| Service worker ready | **PASS** |
| Persistent profile restart | **PASS** |
| Real browser auth and episode | **PASS** |
| Full offline acceptance | **NOT TESTED** |
| Real upload acceptance | **NOT TESTED** |
| Fullscreen comments acceptance | **NOT TESTED** |
| Waveform frontend markers | **NOT TESTED** |
| Popup consistency | **NOT TESTED** |
| Explore matrix | **NOT TESTED** |
| Unauthorized dashboard hero | **NOT TESTED** |
| RTL shared components | **NOT TESTED** |

## ۲۲. Definition of Done

Phase 5 complete است از نظر environment recovery/preparation:

- original environment thoroughly investigated
- no existing persistent data destroyed
- recovery outcome C supported by evidence
- isolated acceptance environment exists
- dedicated test accounts provisioned
- test data available
- PostgreSQL/Redis/MinIO/API/Web/Worker operational
- FFmpeg/FFprobe available
- deterministic production PWA server available
- Playwright Chromium launch verified
- service worker ready verified
- auth and real episode opened
- reproducible commands documented

Phase 5 product issue fixes ادعا نمی‌کند.

Phase 4 full browser acceptance هنوز execute نشده و next phase باید از همین acceptance environment اجرا شود.
