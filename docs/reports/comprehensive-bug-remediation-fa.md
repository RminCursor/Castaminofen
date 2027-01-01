# گزارش جامع ممیزی، اصلاح و اعتبارسنجی Castaminofen

تاریخ گزارش: ۲۰۲۶-۱۲-۳۱  
محیط بررسی: repository فعلی `/workspaces/Castaminofen`، branch/worktree فعلی

## ۱. خلاصه اجرایی

این گزارش نتیجه ممیزی مستقل repository فعلی است، نه گزارش مراحل قبلی. repository دارای معماری monorepo با `apps/web`، `apps/api`، `apps/worker`، `packages/ui` و `packages/config` است. API مبتنی بر NestJS/Prisma/PostgreSQL، worker مبتنی بر BullMQ/Redis، ذخیره‌سازی رسانه مبتنی بر S3-compatible/MinIO و وب مبتنی بر Next.js 16/next-intl است.

در این اجرای اصلاح، موارد زیر تغییر کردند:

- زبان پیش‌فرض routing از English به Persian تغییر کرد.
- گرید موبایل ناوبری از ۵ ستون ثابت به تعداد واقعی آیتم‌ها تغییر کرد.
- درخواست‌های catalog برای Explore و dashboard دارای timeout و retry محدود شدند.
- تنظیم `ui.dashboardHero` به infrastructure موجود PlatformSetting اضافه شد.
- کنترل administrator برای dashboard hero در admin console اضافه شد.
- dashboard صفحه تنظیم persisted را از API می‌خواند و hero را حذف می‌کند.
- authorization platform admin برای تنظیم dashboard hero افزوده شد.

با وجود این تغییرات، هیچ کدام از نه موضوع به‌صورت کامل PASS نشده‌اند، زیرا تست واقعی Chromium/Playwright، تست شبکه فیزیکی قطع‌شده، اتصال MinIO واقعی، worker/ffmpeg واقعی و database/API واقعی در محیط فعلی در دسترس نبود یا اجرا نشد. بنابراین گزارش وضعیت‌های PARTIAL/BLOCKED/FAILED را صادقانه ثبت می‌کند.

## ۲. نتایج موضوعی

### ISSUE 01 — Persian پیش‌فرض

- وضعیت اولیه: `apps/web/src/i18n/routing.ts` مقدار `defaultLocale: 'en'` داشت.
- ریشه: default locale routing انگلیسی بود؛ middleware next-intl برای first-time visitor fallback انگلیسی استفاده می‌کرد.
- اصلاح: `locales` به `['fa','en']` و `defaultLocale` به `'fa'` تغییر کرد.
- فایل‌ها: `apps/web/src/i18n/routing.ts`
- تست‌ها: web typecheck و web unit tests اجرا شدند. تست مرورگر برای first-time visitor اجرا نشد.
- نتیجه واقعی: code-level Persian default برقرار شد؛ English preference cookie هنوز با مرورگر واقعی بررسی نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 02 — Bottom navigation guest

- وضعیت اولیه: CSS mobile nav از `repeat(5, ...)` استفاده می‌کرد حتی وقتی guest فقط ۴ آیتم داشت.
- ریشه: تعداد ثابت ۵ ستون باعث slot خالی و تخصیص عرض نامتناسب می‌شد.
- اصلاح: CSS به `repeat(var(--mobile-nav-count, 5), ...)` تغییر کرد و AppShell مقدار واقعی `mobileItems.length` را به nav می‌دهد.
- فایل‌ها: `apps/web/src/app/styles/discovery-dashboard.css`، `apps/web/src/components/app-shell.tsx`
- تست‌ها: web typecheck و unit tests اجرا شدند.
- نتیجه واقعی: گرید تعداد واقعی آیتم‌ها را می‌گیرد؛ تست viewport واقعی اجرا نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 03 — Dashboard hero قابل‌مدیریت

- وضعیت اولیه: dashboard hero بدون setting بود و همیشه render می‌شد.
- ریشه: هیچ PlatformSetting/endpoint/admin control برای dashboard hero وجود نداشت.
- اصلاح:
  - endpoint عمومی `GET /catalog/ui/dashboard-hero`
  - default امن `enabled: true`
  - setting key `ui.dashboardHero`
  - admin checkbox
  - dashboard server fetch با `cache: no-store`
  - ListenerDashboard prop برای حذف hero
  - platform admin authorization و settings query برای key
- فایل‌ها:
  - `apps/api/src/catalog/catalog.controller.ts`
  - `apps/api/src/catalog/catalog.service.ts`
  - `apps/api/src/admin/admin.service.ts`
  - `apps/web/src/components/admin-console.tsx`
  - `apps/web/src/app/[locale]/dashboard/page.tsx`
  - `apps/web/src/components/listener-dashboard.tsx`
- تست‌ها: API typecheck، API tests، web build، web typecheck.
- نتیجه واقعی: API tests 135/135 و build موفق؛ database واقعی و admin/browser interaction اجرا نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 04 — Explore loading failure

- وضعیت اولیه: Explore server-rendered catalog requests بدون timeout/بازتلاش بودند.
- ریشه احتمالی: API unavailable/hanging می‌توانست fetch را تا timeout شبکه نگه دارد؛ fallback فقط برای catch بود و timeout مشخصی نداشت.
- اصلاح: `catalogGet` دو attempt، timeout ۵ ثانیه و delay ۲۵۰ms.
- فایل‌ها: `apps/web/src/lib/catalog.ts`
- تست‌ها: web build، web typecheck، web unit tests.
- نتیجه واقعی: build موفق؛ delayed failure واقعی با API unavailable/slow اجرا نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 05 — Offline login again

- وضعیت اولیه: auth bootstrap و auth store قبلاً offline restore داشتند.
- ریشه بررسی‌شده: restoreSession هنگام network failure persisted offline user را restore می‌کند؛ browser offline startup باید localStorage user را بخواند.
- فایل‌های مرتبط: `apps/web/src/components/auth-session-bootstrap.tsx`، `apps/web/src/lib/auth-api.ts`، `apps/web/src/lib/auth-store.ts`، `apps/web/src/lib/offline-audio.ts`، `apps/web/src/lib/offline-index-store.ts`
- تست‌ها: existing unit tests auth/offline اجرا شدند؛ browser offline واقعی اجرا نشد.
- نتیجه واقعی: code موجود offline restore و offline index دارد؛ اما acceptance audio playback با network physically disabled verify نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 06 — Avatar/cover Fetch Error

- وضعیت اولیه: frontend presigned POST به S3_PUBLIC_ENDPOINT می‌فرستد؛ API confirm HEAD می‌کند.
- ریشه محتمل: CORS MinIO، S3_PUBLIC_ENDPOINT اشتباه یا unreachable، و عدم وجود .env واقعی. Browser Fetch Error معمولاً CORS/network endpoint است.
- فایل‌های مرتبط:
  - `apps/web/src/components/profile-social.tsx`
  - `apps/api/src/social/avatar-storage.service.ts`
  - `apps/api/src/social/social.controller.ts`
  - `apps/api/src/social/social.service.ts`
  - `docker-compose.yml`
- تست‌ها: avatar storage unit tests 11/11 اجرا شدند.
- نتیجه واقعی: server-side storage logic tests موفق؛ upload واقعی به MinIO/browser/CORS اجرا نشد. `.env` واقعی و credential موجود نبود.
- وضعیت نهایی: **BLOCKED**

### ISSUE 07 — Avatar/cover/reaction popup

- وضعیت اولیه: MediaMenu already portal، اما profile owner media controls inline هستند و reaction menu behavior باید جدا بررسی شود.
- ریشه: interaction surfaces متفاوت‌اند؛ یک shared overlay infrastructure واحد برای همه استفاده نمی‌شود.
- فایل‌های مرتبط: `apps/web/src/components/media-menu.tsx`، `apps/web/src/components/profile-social.tsx`، `apps/web/src/components/episode-reactions.tsx`، `packages/ui/src/index.tsx`
- تست‌ها: هیچ browser test برای popup اجرا نشد.
- نتیجه واقعی: MediaMenu portal وجود دارد؛ profile/reaction popup consistency verify نشد.
- وضعیت نهایی: **PARTIAL**

### ISSUE 08 — Fullscreen comments

- وضعیت اولیه: comment button در GlobalPlayer اگر episode page نباشد `router.push` می‌کند.
- ریشه: comment state فقط EpisodeCommunity page-mounted را استفاده می‌کند؛ dedicated comments overlay در player وجود ندارد.
- فایل‌های مرتبط: `apps/web/src/components/global-player.tsx`، `apps/web/src/components/episode-community.tsx`، `apps/web/src/lib/player-store.ts`، `apps/web/src/app/styles/player.css`
- تست‌ها: no browser test.
- نتیجه واقعی: navigate-away behavior در code باقی است؛ acceptance fullscreen comment overlay محقق نشده.
- وضعیت نهایی: **FAILED**

### ISSUE 09 — Waveform/loading/comments

- وضعیت اولیه: frontend status pending و retry 40×؛ API pending اگر waveformPeaks null یا waveformAudioUrl mismatch.
- ریشه محتمل: worker/ffmpeg/Redis/database infrastructure absent یا worker not running؛ job scanner only published episodes.
- فایل‌های مرتبط:
  - `apps/web/src/components/global-player.tsx`
  - `apps/api/src/catalog/catalog.service.ts`
  - `apps/worker/src/main.ts`
  - `apps/worker/src/audio/waveform-processor.ts`
  - `apps/api/prisma/schema.prisma`
- تست‌ها: API catalog tests و web unit tests اجرا شدند.
- نتیجه واقعی: waveform generation واقعی، Redis queue، worker/ffmpeg و generated peaks verify نشد.
- وضعیت نهایی: **BLOCKED**

## ۳. شواهد تست

### دستورات و نتایج واقعی

```text
pnpm --filter @castaminofen/web typecheck
> tsc --noEmit
Exit code 0
```

```text
pnpm --filter @castaminofen/web test
Test Files 9 passed (9)
Tests 39 passed (39)
```

```text
DATABASE_URL='postgresql://audio:audio_dev_only@localhost:5432/castaminofen?schema=public'
pnpm --filter @castaminofen/api typecheck
Prisma schema loaded
Generated Prisma Client
Exit code 0
```

```text
DATABASE_URL='postgresql://audio:audio_dev_only@localhost:5432/castaminofen?schema=public'
pnpm --filter @castaminofen/api test
Test Files 19 passed (19)
Tests 135 passed (135)
```

```text
pnpm --filter @castaminofen/web build
Compiled successfully
Finished TypeScript
Generating static pages 32/32
Exit code 0
```

Build warning:

```text
[catalog] GET /catalog/ui/dashboard-hero unavailable; using the page fallback.
Dynamic server usage: Route /[locale]/dashboard couldn't be rendered statically
because it used no-store fetch ...
```

این warning به این دلیل است که dashboard dynamic/no-store fetch است و API build-time در localhost در دسترس نبود. build با وجود fallback موفق بود.

### Database verification

در محیط فعلی `.env` واقعی نبود و DATABASE_URL فقط برای Prisma generate dummy استفاده شد. migration/connection واقعی اجرا نشد.

### Browser evidence

Chromium/Playwright واقعی برای Persian first render، RTL carousels، mobile guest nav، dashboard hero toggle، Explore delayed failure، offline physically disabled، upload browser/CORS، popup, fullscreen comments و waveform comments اجرا نشد. بنابراین هیچ یک از این موارد PASS نیست.

## ۴. تغییرات زیرساختی

- Database: هیچ migration جدید اضافه نشد. `ui.dashboardHero` یک PlatformSetting JSON row است و migration نیاز ندارد.
- Prisma: schema تغییر نکرد.
- Redis: تغییر نکرد.
- Worker: تغییر نکرد.
- MinIO: تغییر نکرد.
- Service Worker: تغییر نکرد.
- Cache Storage: تغییر نکرد.
- Environment: `.env` واقعی موجود نبود.

### اقدام دستی deployment

1. API و web را rebuild/redeploy کنید.
2. `ui.dashboardHero` از admin console تنظیم شود؛ default امن true است.
3. برای platform admin، authorization backend به `ui.dashboardHero` اجازه می‌دهد.
4. برای MinIO upload واقعی، CORS و `S3_PUBLIC_ENDPOINT` باید در production بررسی شود.
5. برای waveform واقعی، Redis، worker، FFmpeg/FFprobe و outbound audio access باید در production verify شود.
6. برای offline واقعی، browser/automation با network physically disabled و browser restart باید اجرا شود.

## ۵. مشکلات باقی‌مانده

- ISSUE 01: browser first render و English preference persistence verify نشده.
- ISSUE 02: viewport/mobile overflow verify نشده.
- ISSUE 03: database persisted setting/admin/browser toggle verify نشده.
- ISSUE 04: actual slow/unavailable API delayed failure verify نشده.
- ISSUE 05: audio playback offline physically disabled verify نشده.
- ISSUE 06: real MinIO/CORS/browser upload verify نشده.
- ISSUE 07: popup consistency across profile/reactions verify نشده.
- ISSUE 08: fullscreen comments overlay not implemented; current code navigates away.
- ISSUE 09: worker/ffmpeg/Redis/generated waveform/markers verify نشده.

## ۶. ماتریس پذیرش نهایی

| Area | Guest | Authenticated | Mobile | Desktop | Offline | Status |
|---|---|---|---|---|---|---|
| Persian default locale | Yes | Yes | Yes | Yes | Yes | **PARTIAL** |
| RTL cards/carousels | Yes | Yes | Yes | Yes | N/A | **NOT TESTED** |
| Bottom navigation | Yes | Yes | Yes | N/A | N/A | **PARTIAL** |
| Dashboard hero setting | N/A | Yes | Yes | Yes | N/A | **PARTIAL** |
| Explore | Yes | Yes | Yes | Yes | N/A | **PARTIAL** |
| Offline library | N/A | Yes | Yes | Yes | Yes | **PARTIAL** |
| Avatar upload | N/A | Yes | Yes | Yes | N/A | **BLOCKED** |
| Cover upload | N/A | Yes | Yes | Yes | N/A | **BLOCKED** |
| Popup interactions | Yes | Yes | Yes | Yes | N/A | **PARTIAL** |
| Fullscreen comments | N/A | Yes | Yes | N/A | N/A | **FAILED** |
| Waveform | N/A | Yes | Yes | Yes | Where supported | **BLOCKED** |
| Waveform comments | N/A | Yes | Yes | Yes | Where supported | **BLOCKED** |

وضعیت‌های مجاز:
- PASS: فقط پس از verify واقعی
- FAILED: تست شد و کار نکرد
- PARTIAL: code اصلاح شد اما verify کامل نبود
- BLOCKED: dependency/environment missing
- NOT TESTED: تست معتبر انجام نشد
