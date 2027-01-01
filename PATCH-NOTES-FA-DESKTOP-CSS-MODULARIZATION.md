# یادداشت اصلاحات — ماژول‌بندی استایل تجربه دسکتاپ

**تاریخ:** 2026-12-26  
**مبنای تغییر:** `Castaminofen-desktop-experience-review-2026-12-26.zip`

## تغییر انجام‌شده

- قواعد بخش `Desktop experience refinement` بدون تغییر محتوا از انتهای `apps/web/src/app/globals.css` به فایل مستقل `apps/web/src/app/desktop-experience.css` منتقل شد.
- فایل جدید بلافاصله پس از `globals.css` در `apps/web/src/app/[locale]/layout.tsx` وارد می‌شود تا ترتیب Cascade و اولویت قواعد دسکتاپ حفظ شود.
- اسکریپت `scripts/verify-desktop-experience.mjs` به‌روزرسانی شد تا فایل مستقل و ترتیب import را بررسی کند.

## تضمین‌های این تغییر

- محتوای CSS قبل و بعد از جداسازی، با الحاق دو فایل به ترتیب import، از نظر بایت‌به‌بایت یکسان است.
- هیچ selector، breakpoint، مقدار token، رفتار RTL/LTR یا قانون reduced-motion در این استخراج بازنویسی نشده است.
- هیچ کامپوننت، مسیر، API یا قابلیت محصولی حذف نشده است.

## اعتبارسنجی

- `node scripts/verify-desktop-experience.mjs`: **9/9 موفق**
- اجرای 35 اسکریپت static verifier موجود: **19 موفق، 16 ناموفق**. شکست‌های دیگر در فایل‌ها و قابلیت‌های خارج از محدوده این تغییر رخ می‌دهند؛ این موارد به‌عنوان بدهی‌های موجود/نیازمند بررسی جداگانه ثبت می‌شوند.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` اجرا نشدند؛ در محیط بررسی `pnpm` و `node_modules` موجود نبودند.

## خارج از محدوده این مرحله

حذف overrideهای تکراری، تفکیک کامل global styles، استخراج Design Tokens جدید، ادغام کامپوننت‌ها و تست بصری مرورگر انجام نشده‌اند. این تغییر صرفاً یک گام کم‌ریسک و قابل ردیابی در ماژول‌بندی CSS است.
