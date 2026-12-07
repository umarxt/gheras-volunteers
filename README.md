# نظام تسجيل المتطوعين — جمعية غراس

Cloudflare Worker + قاعدة D1. المصدر استُعيد من النسخة التجريبية `gheras-test`.

- `worker/` منطق الخادم (`worker.js` + `index.js`)، ويولَّد `assets.js` تلقائيا
- `public/` الواجهة (بوابة الإدارة `admin.html`، التسجيل، الميثاق `certificate.html`، التوقيع `sign.js`)
- `tools/build-assets.mjs` يضمّن الواجهة داخل الـ Worker: `node tools/build-assets.mjs`
- `db/schema.sql` المخطط، و`db/seed-test-data.sql` البيانات التجريبية (بدون SALT ولا ADMIN_HASH)

## ملاحظات
- لا تُرفع أسرار إلى المستودع. `SALT` و`ADMIN_HASH` تنشأ في القاعدة عند التشغيل الأول.
- `ENV = "prod"` يعطّل أدوات المحاكاة (SIM).
- الدومين يُربط في آخر مرحلة.
