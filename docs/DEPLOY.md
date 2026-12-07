# النشر — طاولة

## الإنتاج الحالي

| العنصر | القيمة |
| --- | --- |
| الواجهة و API | Vercel — مشروع `tawla-restaurant` (فريق `mariam-b9a6`) |
| الرابط | https://tawla-restaurant.vercel.app (الإدارة) و `/site` (الموقع) |
| قاعدة البيانات | Neon — مشروع `tawla` (PostgreSQL) |
| المهمة اليومية | `crons` في `vercel.json` على `/api/cron/daily` |

## متغيرات البيئة المطلوبة

| المتغير | إلزامي | الوظيفة |
| --- | --- | --- |
| `DATABASE_URL` | نعم | رابط اتصال Neon |
| `AUTH_SECRET` | نعم في الإنتاج | توقيع رمز الجلسة؛ تغييره يُبطل كل الجلسات القائمة |
| `CRON_SECRET` | مستحسن | حماية `/api/cron/daily` عند استدعائه من خارج Vercel |

انسخ `.env.example` واملأ القيم. لا تُرفع القيم إلى المستودع أبداً.

## خطوات النشر

```bash
npm ci
npm run build                      # فحص TypeScript + بناء الواجهة
node scripts/db-migrate.mjs db/schema-v12c.sql   # فقط عند وجود تغيير في المخطط
vercel deploy --prod --scope mariam-b9a6
```

بعد كل نشر:

```bash
curl -s https://tawla-restaurant.vercel.app/api/health
npm run qa                         # مجموعة الاختبارات على النسخة الحيّة
```

## التراجع (Rollback)

Vercel يحتفظ بكل نشر: من لوحة المشروع → Deployments → اختر النشر السابق → Promote to Production.
قاعدة البيانات لا تُرجع تلقائياً مع الكود؛ إن كان التغيير في المخطط، استخدم نسخة Neon الاحتياطية (انظر `RECOVERY.md`).

## Docker (بديل مستقل عن Vercel)

```bash
cp .env.example .env    # املأ DATABASE_URL و AUTH_SECRET
docker compose up -d --build
curl -s http://localhost:8080/api/health
```

الصورة تبني الواجهة وتشغّل `server.mjs` الذي يخدم `dist/` ويمرّر `/api/*` إلى نفس دالة الخادم،
فيبقى السلوك متطابقاً بين Vercel و Docker.

## فحص الصحة

`GET /api/health` عام ويعيد حالة الخادم وقاعدة البيانات، و`GET /api/platform/health` (بدور إداري)
يعيد تفاصيل أعمق: زمن الاستجابة، أخطاء ٢٤ ساعة، وحالة الجداول.
