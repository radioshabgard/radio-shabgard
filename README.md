# رادیو شبگرد | Radio Shabgard

وب‌سایت استاتیک فارسی با حال‌وهوای Cyberpunk Night City و Pixel Art، متصل به **فید RSS اسپاتیفای** و آماده انتشار کاملاً خودکار روی **GitHub Pages**.

## همگام‌سازی خودکار با Spotify RSS (بدون آپلود فایل!)
- فید RSS در فایل [`data/config.json`](data/config.json) تنظیم شده است:
  `https://anchor.fm/s/11ac2665c/podcast/rss`
- اکشن [`.github/workflows/pages.yml`](.github/workflows/pages.yml) به‌طور خودکار:
  1. هر **۳ ساعت یک‌بار** (و با هر `push` روی `main` یا دکمه دستی `Run workflow`) اجرا می‌شود.
  2. اسکریپت [`scripts/build-episodes.py`](scripts/build-episodes.py) را برای دریافت جدیدترین اپیزودها اجرا می‌کند.
  3. عنوان، توضیحات، شماره اپیزود، تاریخ انتشار، مدت‌زمان، کاور اپیزود و لینک مستقیم فایل صوتی (`<enclosure>`) را در `data/episodes.json` ذخیره می‌کند تا **پلیر داخلی HTML5** خودکار فعال شود.
  4. سایت را روی **GitHub Pages** منتشر می‌کند — بدون ایجاد commit اضافه در مخزن.

## راه‌اندازی یک‌باره‌ی GitHub Pages
1. کل پروژه را در مخزن GitHub (شاخه `main`) قرار دهید.
2. وارد `Settings > Pages` شوید.
3. در بخش **Build and deployment**، گزینه `Source` را روی **`GitHub Actions`** بگذارید.
4. *(اختیاری)* برای اجرای فوری خارج از زمان‌بندی ۳ساعته، در تب `Actions` روی **Sync RSS & Deploy Radio Shabgard** و سپس **Run workflow** بزنید.

## افزودن یا ویرایش دستی (اختیاری)
- برای لینک‌دادن پلتفرم‌های دیگر (کست‌باکس، اپل پادکست، لینک `open.spotify.com` اختصاصی) یا کاور دلخواه یک اپیزود، می‌توانید فایل هم‌شماره (مثل `data/episodes/01.json`) بسازید؛ فقط فیلدهای پرشده روی اطلاعات دریافت‌شده از RSS اعمال می‌شوند و بقیه فیلدها همچنان از RSS می‌آیند.
- اگر لینک RSS را خواستید عوض کنید، فقط مقدار `rssUrl` را در `data/config.json` تغییر دهید.
- اگر دسترسی اینترنت موقع اجرای محلی قطع باشد، اسکریپت از `data/episodes.json` کش‌شده قبلی استفاده می‌کند تا سایت خالی نشود.

## اجرای محلی و تست
```bash
python scripts/build-episodes.py
python -m http.server 8000
```
سپس `http://localhost:8000` را در مرورگر باز کنید.

## ساختار پوشه‌ها
- `index.html` — صفحه اصلی و نمایش آخرین اپیزود
- `episodes.html` — آرشیو کامل با جستجوی لحظه‌ای و پلیر درون‌صفحه‌ای
- `about.html` — معرفی رادیو شبگرد
- `assets/css/style.css` — استایل‌های `RTL` و تم Cyberpunk / Pixel Art
- `assets/js/` — `main.js` (منو و هدر)، `player.js` (پلیر HTML5 و Spotify Embed)، `episodes.js` (بارگذاری پویای اپیزودها، fallback کاور و جستجو)
- `assets/favicon.svg` — آیکون سایت
- `data/config.json` — آدرس فید RSS و تنظیمات پایه
- `data/episodes/` — فایل‌های اختیاری برای override لینک‌ها/اطلاعات هر اپیزود
- `data/episodes.json` — خروجی نهایی ساخته‌شده از RSS برای سایت
- `scripts/build-episodes.py` — اسکریپت همگام‌سازی RSS (بدون وابستگی خارجی، فقط Python stdlib)
- `.github/workflows/pages.yml` — اکشن زمان‌بندی‌شده ساخت و انتشار روی GitHub Pages
