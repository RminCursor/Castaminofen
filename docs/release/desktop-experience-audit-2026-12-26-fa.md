# ممیزی تجربه دسکتاپ و آمادگی انتشار — 2026-12-26

## دامنه بررسی

این بررسی روی آرشیو `Castaminofen-main(13).zip` انجام شده است. سورس Web، ساختار routeها، کامپوننت‌ها، CSS سراسری و shell، تنظیمات workspace، CI، فایل نمونه محیط، مستندات امنیت و گزارش‌های release بررسی شدند.

- 24 فایل صفحه در مسیرهای locale؛ صفحات عمومی، حساب کاربری، اجتماعی، محتوای پادکست، مدیریت و استودیو.
- حدود 60 فایل در `apps/web/src/components` (59 فایل TSX و یک فایل تست TS).
- دو locale فارسی و انگلیسی با RTL/LTR.
- `globals.css` حدود 231 KB و `shell.css` حدود 30 KB؛ حجم و تاریخچه Overrideها ریسک نگهداری و تداخل استایل ایجاد می‌کند.
- معماری workspace شامل Web، API، Worker و shared UI است.

## تغییرات انجام‌شده در این مرحله

### لایه مشترک دسکتاپ

در انتهای `apps/web/src/app/globals.css` یک لایه مستقل Desktop Experience افزوده شد که فقط از عرض 1024px به بالا فعال است؛ قوانین breakpoint موبایل و تبلت بازنویسی نشده‌اند.

- تنظیم عرض Sidebar برای دسکتاپ و نمایشگرهای بزرگ، با حفظ حالت جمع‌شده و هماهنگی عرض ناحیه محتوا.
- اصلاح فضای افقی و عرض خوانای محتوای صفحات، نوار بالایی و Footer.
- بهبود سلسله‌مراتب بصری Navigation و وضعیت فعال، hover و focus.
- یکدست‌سازی فاصله‌ها و ظاهر کارت‌ها، دکمه‌ها، ورودی‌ها، منوهای بازشو و پنل‌ها.
- افزایش فضای کاربردی صفحات Dashboard، Community، Studio، Admin، Profile و Messages در دسکتاپ.
- انتقال محدوده Mini Player به ستون محتوای اصلی تا روی Sidebar ثابت قرار نگیرد؛ پشتیبانی از Sidebar جمع‌شده و باز.
- رعایت `prefers-reduced-motion` و نمایش واضح focus برای صفحه‌کلید.

### ایمنی فایل محیط نمونه

مقادیر شخصی حساب bootstrap در `.env.example` با مقادیر نمونه غیرواقعی جایگزین شدند. فایل همچنان از secret واقعی استفاده نمی‌کند و رمز bootstrap در Production باید از Secret Manager تأمین شود.

## یافته‌های مهم ممیزی

### P0 — مانع انتشار عمومی

1. **چرخه عمر حساب ناقص است:** تأیید ایمیل، بازیابی رمز و ارسال دعوت‌نامه تراکنشی هنوز به provider ایمیل متصل نشده‌اند. تا تکمیل آن، مسیرهای وابسته باید در Production محدود یا غیرفعال بمانند.
2. **پذیرش عملیاتی انجام نشده:** تست Staging واقعی، migration، تست backup/restore، load test، مانیتورینگ و rollback در این محیط اجرا نشده‌اند.
3. **تست امنیتی مستقل موجود نیست:** تست نفوذ، SAST/DAST، dependency audit، secret scan و بررسی ماتریس IDOR/RBAC/CSRF باید قبل از انتشار عمومی اجرا شوند.
4. **پذیرش صوت و رسانه نیازمند محیط واقعی است:** پخش واقعی، منبع enclosure، upload، storage، پردازش رسانه، محدودیت‌های فایل و خطاهای شبکه باید در مرورگر و Staging تأیید شوند.

### P1 — کیفیت و قابلیت اتکا

1. **CI در وضعیت فعلی قابل اتکا نیست:** اجرای محلی verifierهای مستقل نشان داد تعدادی از اسکریپت‌ها به دلیل assertionهای ناسازگار با سورس فعلی fail می‌شوند. تا بررسی هر failure و اصلاح assertion یا کد مربوط، نمی‌توان CI را سبز فرض کرد.
2. **تست‌های وابسته به سرویس اجرا نشده‌اند:** در این محیط `node_modules`، pnpm قابل اجرا و سرویس‌های PostgreSQL/Redis/MinIO فراهم نبودند؛ بنابراین lint، typecheck، Vitest، Prisma validate/generate، migration و build اجرا نشدند.
3. **CSS بزرگ و انباشته است:** تغییرات آینده بهتر است به تدریج به لایه‌های component-scoped یا CSS module منتقل شوند؛ بازنویسی یک‌باره فایل 231 KB پرریسک است.
4. **پذیرش بصری واقعی انجام نشده:** این تغییر، بازطراحی کدنویسی‌شده در لایه مشترک است؛ screenshot comparison و بررسی تعاملی در عرض‌های 1024، 1280، 1440، 1920 و هر دو جهت نوشتار هنوز لازم است.

### P2 — توسعه محصول

- قابلیت‌های پیام‌رسانی پیشرفته مانند realtime، فایل، رمزنگاری سرتاسری و رسید تحویل در دامنه فعلی پیاده‌سازی نشده‌اند.
- رسانه صوتی self-hosted، transcoding، upload pipeline و analytics معتبر باید با اولویت محصول تعریف و تکمیل شوند.
- تجربه اجتماعی باید از نظر timeline، moderation، گزارش تخلف و ابزارهای moderator در Staging پذیرفته شود.
- برای هر صفحه باید loading، empty، error، permission-denied و حالت داده طولانی به‌صورت مستقل مرور شوند.

## وضعیت اجرای بررسی‌های ایستا

تمام فایل‌های `scripts/verify-*.mjs` اجرا شدند. نتیجه در این محیط:

- **PASS:** 19 اسکریپت (شامل verifier جدید تجربه دسکتاپ با نتیجه 8/8).
- **FAIL:** 16 اسکریپت؛ بعضی failureها از assertionهای متنی قدیمی/نامنطبق با ساختار فعلی ناشی می‌شوند و بعضی نیازمند بررسی واقعی implementation هستند. شکست verifier به‌تنهایی اثبات وجود bug اجرایی نیست، اما برای CI باید تعیین تکلیف شود.
- `verify-production-hardening.mjs` و `verify-phase14.mjs`, `verify-phase15.mjs`, `verify-phase3.mjs`, `verify-phase4.mjs`, `verify-phase7.mjs`, `verify-phase8.mjs`, `verify-responsive-community-widgets.mjs`, `verify-section-heading-settings.mjs`, `verify-social-interactions.mjs`, `verify-v0.1.19.mjs`, `verify-audio-engine.mjs`, `verify-audio-experience.mjs`, `verify-configurable-page-rails.mjs`, `verify-episode-community-tabs.mjs`, `verify-explore-player-layout.mjs`, `verify-home-billboard-layout.mjs`, `verify-home-billboard.mjs` موفق بودند.

> توجه: فهرست بالا صرفاً نتیجه اسکریپت‌های ایستا است؛ این نتیجه جایگزین build، تست واحد، تست یکپارچه یا E2E نیست. اسکریپت‌های fail‌شده: `verify-audio-social.mjs`, `verify-foundation.mjs`, `verify-groups-notifications.mjs`, `verify-listener-identity.mjs`, `verify-messaging.mjs`, `verify-phase10.mjs`, `verify-phase16.mjs`, `verify-phase2.mjs`, `verify-phase5.mjs`, `verify-phase6.mjs`, `verify-phase9.mjs`, `verify-premium-audio-experience.mjs`, `verify-social-detail-ui.mjs`, `verify-social-feed.mjs`, `verify-ui-refresh.mjs`, `verify-v0.1.22.mjs`. موارد شکست شامل assertionهای نامنطبق درباره نام routeها/متن UI، فیلدهای schema و جای فایل‌های امنیتی است؛ هرکدام باید در مرحله بعد با کد اجرایی تطبیق داده شوند. تعداد کل PASS/FAIL ممکن است با تغییر سورس یا محیط اجرا تغییر کند.

## چک‌لیست الزامی قبل از Production

- [ ] pnpm install با lockfile ثابت و CI کامل سبز.
- [ ] Prisma generate و validate؛ migration rehearsal روی snapshot دیتابیس Staging.
- [ ] lint، typecheck، test و build برای تمام workspace.
- [ ] مرورگر E2E برای تمام routeهای عمومی و احراز هویت‌شده، فارسی و انگلیسی.
- [ ] screenshot regression در اندازه‌های دسکتاپ و تبلت و بررسی RTL/LTR.
- [ ] تست keyboard-only، focus، contrast، reduced-motion و screen reader پایه.
- [ ] RBAC/IDOR، CSRF/Origin، session rotation/replay، throttling چند replica و upload abuse.
- [ ] اتصال provider ایمیل و تست verification/reset/invitation.
- [ ] تست واقعی پخش صوت، صف، resume، progress، خطای منبع و رفتار tab/background.
- [ ] تست storage، CORS، lifecycle، محدودیت MIME واقعی و اسکن/بازکدگذاری فایل.
- [ ] k6 روی Staging، مشاهده p95/5xx/queue lag و تعیین ظرفیت.
- [ ] backup رمزگذاری‌شده و restore drill موفق روی دیتابیس disposable.
- [ ] ثبت Go/No-Go، مسئول rollback، alerting و incident response.

## نتیجه

در این تحویل، لایه مشترک تجربه دسکتاپ و hygiene فایل نمونه محیط اصلاح شده است. این کار یک بهبود واقعی در shell و استایل مشترک است، اما به‌معنای بازطراحی نهایی تک‌تک صفحات یا تأیید Production نیست. تا وقتی تست‌های runtime، پذیرش بصری و چک‌لیست عملیاتی بالا اجرا نشده‌اند، وضعیت پروژه باید **Release Candidate — Not Production Approved** باقی بماند.
