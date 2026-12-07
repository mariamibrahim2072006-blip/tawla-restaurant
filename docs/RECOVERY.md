# النسخ الاحتياطي والاستعادة — طاولة

## ما هو محمي وكيف

| الطبقة | الوسيلة | التكرار |
| --- | --- | --- |
| قاعدة البيانات | Neon point-in-time restore (لوحة Neon → Project → Backups) | تلقائي، حسب خطة Neon |
| نسخة منطقية قابلة للقراءة | `npm run backup` → `backups/tawla-<timestamp>.json.gz` | يدوي/قبل كل تغيير كبير |
| الكود | GitHub `mariamibrahim2072006-blip/tawla-restaurant` | كل دفعة |
| الواجهة | نشرات Vercel السابقة | كل نشر |

النسخة المنطقية ليست بديلاً عن استعادة Neon: هي للفحص والاستعادة الجزئية لجدول أو صف.

## استعادة كاملة

1. أنشئ قاعدة Neon جديدة أو استخدم فرعاً (branch) من قاعدة سليمة.
2. `DATABASE_URL=<new-url> node scripts/db-migrate.mjs db/schema.sql` ثم ملفات `schema-v*.sql` بالترتيب.
3. حدّث `DATABASE_URL` في Vercel (Settings → Environment Variables) وأعد النشر.
4. تحقق: `curl /api/health` ثم دخول بالرمز 1234 ثم `npm run qa`.

## استعادة جزئية من النسخة المنطقية

```bash
npm run backup                                   # أنشئ نسخة قبل أي تعديل
gunzip -c backups/tawla-<ts>.json.gz | jq '.tables.orders | length'
```
الملف يحتوي كل جدول كمصفوفة صفوف، ويمكن إعادة إدخال صفوف محددة يدوياً بعد مراجعة الأثر المالي.

## في حالة حادث

1. أوقف الكتابة إن كان الخلل يفسد البيانات: عطّل مفاتيح `feature_flags` (مثل `storefront.ordering`) من شاشة المنصة.
2. سجّل الوقت والمسار المتأثر من `api_events` و`audit_logs`.
3. استعد النسخة، ثم أعد تشغيل `npm run qa` للتأكد من سلامة القيود والمخزون.
4. وثّق الحادث في `SECURITY.md` إن كان أمنياً.
