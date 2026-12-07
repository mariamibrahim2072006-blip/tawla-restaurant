# التثبيت والتشغيل محلياً — طاولة

## المتطلبات

- Node.js 22 أو أحدث
- قاعدة PostgreSQL (Neon أو محلية)

## الخطوات

```bash
git clone https://github.com/mariamibrahim2072006-blip/tawla-restaurant.git
cd tawla-restaurant
npm ci
cp .env.example .env      # ضع DATABASE_URL و AUTH_SECRET
node scripts/db-init.mjs  # ينشئ المخطط الأساسي والبيانات التجريبية
npm run dev               # الواجهة على http://localhost:5173
```

الواجهة وحدها لا تكفي: الطلبات تذهب إلى `/api/*`، لذلك للتطوير الكامل استخدم واحداً من:

```bash
npx netlify dev           # الواجهة + الدالة على http://localhost:8888
# أو
npm run build && npm start  # نسخة إنتاج محلية على http://localhost:8080
```

## الدخول

| الموظف | الرمز | الدور |
| --- | --- | --- |
| أحمد سيد | 1234 | مدير |
| منة الله حسن | 2345 | كاشير |
| كريم فتحي | 3456 | كاشير |
| شيف المطبخ | 4567 | مطبخ |

## الأوامر

| الأمر | الوظيفة |
| --- | --- |
| `npm run dev` | تشغيل Vite للتطوير |
| `npm run build` | فحص TypeScript ثم بناء الواجهة |
| `npm start` | تشغيل الخادم المحلي من `dist` |
| `npm run db:init` | إنشاء الجداول والبيانات التجريبية |
| `npm run db:migrate -- db/schema-vX.sql` | تطبيق ملف مخطط |
| `npm run qa` | مجموعة اختبارات القسم ٢٩ على النسخة الحيّة |
| `npm run docs` | توليد `docs/API.md` و`docs/DATABASE.md` |
| `npm run backup` | نسخة احتياطية JSON لكل الجداول في `backups/` |
