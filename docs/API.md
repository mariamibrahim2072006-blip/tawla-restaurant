# واجهة API — طاولة

> مولَّد آلياً من `netlify/functions/api.mjs` بالأمر `npm run docs`. لا تعدّله يدوياً.

كل الطلبات تحت `/api`. المسارات المحمية تحتاج ترويسة `Authorization: Bearer <token>`،
والرمز يُؤخذ من `POST /api/auth/login` بالرمز السري (PIN). الصلاحية تُفحص على الخادم حسب دور الموظف.

عدد المسارات: 290

| المسار | الطرق | الوصول |
| --- | --- | --- |
| `/auth/login` | POST | عام |
| `/bootstrap` | GET | يحتاج جلسة + صلاحية |
| `/branches` | GET | يحتاج جلسة + صلاحية |
| `/branches` | POST | يحتاج جلسة + صلاحية |
| `/branches/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/branches/compare` | GET | يحتاج جلسة + صلاحية |
| `/cash/shift` | GET | يحتاج جلسة + صلاحية |
| `/cash/shift/:id/close` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/cash/shift/open` | POST | يحتاج جلسة + صلاحية |
| `/combos` | GET | يحتاج جلسة + صلاحية |
| `/combos` | POST | يحتاج جلسة + صلاحية |
| `/combos/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/coupons` | GET | يحتاج جلسة + صلاحية |
| `/coupons` | POST | يحتاج جلسة + صلاحية |
| `/coupons/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/coupons/validate` | GET | يحتاج جلسة + صلاحية |
| `/coupons/validate` | POST | يحتاج جلسة + صلاحية |
| `/crm/audiences` | GET | يحتاج جلسة + صلاحية |
| `/crm/campaigns` | GET | يحتاج جلسة + صلاحية |
| `/crm/campaigns` | POST | يحتاج جلسة + صلاحية |
| `/crm/campaigns/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/crm/campaigns/:id/queue` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/crm/customers` | GET | يحتاج جلسة + صلاحية |
| `/crm/customers` | POST | يحتاج جلسة + صلاحية |
| `/crm/customers/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/crm/overview` | GET | يحتاج جلسة + صلاحية |
| `/crm/reviews` | GET | يحتاج جلسة + صلاحية |
| `/crm/reviews/:id/reply` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/crm/tickets` | GET | يحتاج جلسة + صلاحية |
| `/crm/tickets` | POST | يحتاج جلسة + صلاحية |
| `/crm/tickets/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/crm/tickets/:id/messages` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/cron/daily` | GET | عام |
| `/delivery/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/delivery/board` | GET | يحتاج جلسة + صلاحية |
| `/delivery/drivers` | GET | يحتاج جلسة + صلاحية |
| `/delivery/drivers` | POST | يحتاج جلسة + صلاحية |
| `/delivery/drivers/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/delivery/earnings` | GET | يحتاج جلسة + صلاحية |
| `/delivery/earnings/mine` | GET | يحتاج جلسة + صلاحية |
| `/delivery/mine` | GET | يحتاج جلسة + صلاحية |
| `/delivery/orders` | POST | يحتاج جلسة + صلاحية |
| `/delivery/performance` | GET | يحتاج جلسة + صلاحية |
| `/delivery/zones` | GET | يحتاج جلسة + صلاحية |
| `/delivery/zones` | POST | يحتاج جلسة + صلاحية |
| `/delivery/zones/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/finance/accounts` | GET | يحتاج جلسة + صلاحية |
| `/finance/balance-sheet` | GET | يحتاج جلسة + صلاحية |
| `/finance/cash-flow` | GET | يحتاج جلسة + صلاحية |
| `/finance/daily-closing` | GET | يحتاج جلسة + صلاحية |
| `/finance/daily-closing` | POST | يحتاج جلسة + صلاحية |
| `/finance/expense-categories` | GET | يحتاج جلسة + صلاحية |
| `/finance/expense-categories` | POST | يحتاج جلسة + صلاحية |
| `/finance/expenses` | GET | يحتاج جلسة + صلاحية |
| `/finance/expenses` | POST | يحتاج جلسة + صلاحية |
| `/finance/journal` | GET | يحتاج جلسة + صلاحية |
| `/finance/opening-balance` | POST | يحتاج جلسة + صلاحية |
| `/finance/payable` | GET | يحتاج جلسة + صلاحية |
| `/finance/payments` | GET | يحتاج جلسة + صلاحية |
| `/finance/pnl` | GET | يحتاج جلسة + صلاحية |
| `/finance/post-all` | POST | يحتاج جلسة + صلاحية |
| `/finance/receivable` | GET | يحتاج جلسة + صلاحية |
| `/finance/refunds` | GET | يحتاج جلسة + صلاحية |
| `/finance/refunds` | POST | يحتاج جلسة + صلاحية |
| `/finance/summary` | GET | يحتاج جلسة + صلاحية |
| `/finance/trial-balance` | GET | يحتاج جلسة + صلاحية |
| `/gift-cards` | GET | يحتاج جلسة + صلاحية |
| `/gift-cards` | POST | يحتاج جلسة + صلاحية |
| `/gift-cards/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/gift-cards/redeem` | POST | يحتاج جلسة + صلاحية |
| `/health` | GET | عام |
| `/hr/activity` | GET | يحتاج جلسة + صلاحية |
| `/hr/attendance` | GET | يحتاج جلسة + صلاحية |
| `/hr/attendance/:id/break` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/attendance/absent` | POST | يحتاج جلسة + صلاحية |
| `/hr/attendance/clock-in` | POST | يحتاج جلسة + صلاحية |
| `/hr/attendance/clock-out` | POST | يحتاج جلسة + صلاحية |
| `/hr/attendance/summary` | GET | يحتاج جلسة + صلاحية |
| `/hr/employees` | GET | يحتاج جلسة + صلاحية |
| `/hr/employees` | POST | يحتاج جلسة + صلاحية |
| `/hr/employees/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/evaluations` | GET | يحتاج جلسة + صلاحية |
| `/hr/evaluations` | POST | يحتاج جلسة + صلاحية |
| `/hr/evaluations/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/holidays` | GET | يحتاج جلسة + صلاحية |
| `/hr/holidays` | POST | يحتاج جلسة + صلاحية |
| `/hr/holidays/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/leaves` | GET | يحتاج جلسة + صلاحية |
| `/hr/leaves` | POST | يحتاج جلسة + صلاحية |
| `/hr/leaves/:id/decide` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/payroll` | GET | يحتاج جلسة + صلاحية |
| `/hr/payroll/:id))?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/payroll/:id/adjust` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/payroll/:id/adjust/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/payroll/report` | GET | يحتاج جلسة + صلاحية |
| `/hr/payroll/run` | POST | يحتاج جلسة + صلاحية |
| `/hr/productivity` | GET | يحتاج جلسة + صلاحية |
| `/hr/schedule` | GET | يحتاج جلسة + صلاحية |
| `/hr/schedule` | POST | يحتاج جلسة + صلاحية |
| `/hr/schedule/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/schedule/bulk` | POST | يحتاج جلسة + صلاحية |
| `/hr/shifts` | GET | يحتاج جلسة + صلاحية |
| `/hr/shifts` | POST | يحتاج جلسة + صلاحية |
| `/hr/shifts/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/swaps` | GET | يحتاج جلسة + صلاحية |
| `/hr/swaps` | POST | يحتاج جلسة + صلاحية |
| `/hr/swaps/:id/decide` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/hr/tasks` | GET | يحتاج جلسة + صلاحية |
| `/hr/tasks` | POST | يحتاج جلسة + صلاحية |
| `/hr/tasks/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/insights/ask` | POST | يحتاج جلسة + صلاحية |
| `/insights/customers` | GET | يحتاج جلسة + صلاحية |
| `/insights/forecast` | GET | يحتاج جلسة + صلاحية |
| `/insights/ingredients` | GET | يحتاج جلسة + صلاحية |
| `/insights/menu` | GET | يحتاج جلسة + صلاحية |
| `/insights/peak-hours` | GET | يحتاج جلسة + صلاحية |
| `/insights/promotion-ideas` | GET | يحتاج جلسة + صلاحية |
| `/insights/promotion-ideas` | POST | يحتاج جلسة + صلاحية |
| `/insights/recommend` | GET | يحتاج جلسة + صلاحية |
| `/insights/staffing` | GET | يحتاج جلسة + صلاحية |
| `/insights/summaries` | GET | يحتاج جلسة + صلاحية |
| `/insights/summary` | GET | يحتاج جلسة + صلاحية |
| `/insights/waste` | GET | يحتاج جلسة + صلاحية |
| `/kitchen/items/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/kitchen/metrics` | GET | يحتاج جلسة + صلاحية |
| `/kitchen/orders` | GET | يحتاج جلسة + صلاحية |
| `/kitchen/orders/:id/priority` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/kitchen/orders/:id/status` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/loyalty/accounts` | GET | يحتاج جلسة + صلاحية |
| `/loyalty/accounts/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/loyalty/birthday-run` | POST | يحتاج جلسة + صلاحية |
| `/loyalty/expire-run` | POST | يحتاج جلسة + صلاحية |
| `/loyalty/preview` | POST | يحتاج جلسة + صلاحية |
| `/loyalty/referrals` | GET | يحتاج جلسة + صلاحية |
| `/loyalty/referrals/claim` | POST | يحتاج جلسة + صلاحية |
| `/loyalty/summary` | GET | يحتاج جلسة + صلاحية |
| `/loyalty/tiers` | GET | يحتاج جلسة + صلاحية |
| `/menu` | GET | يحتاج جلسة + صلاحية |
| `/menu/allergens` | GET | يحتاج جلسة + صلاحية |
| `/menu/categories` | POST | يحتاج جلسة + صلاحية |
| `/menu/items` | POST | يحتاج جلسة + صلاحية |
| `/menu/items/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/menu/items/:id/allergens` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/menu/items/:id/options` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/menu/items/:id/recipe` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/menu/items/:id/recipe/versions` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/menu/recipes` | GET | يحتاج جلسة + صلاحية |
| `/notifications` | GET | يحتاج جلسة + صلاحية |
| `/notifications/read` | POST | يحتاج جلسة + صلاحية |
| `/orders` | GET | يحتاج جلسة + صلاحية |
| `/orders` | POST | يحتاج جلسة + صلاحية |
| `/orders/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/orders/:id/split` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/platform/accounts` | GET | يحتاج جلسة + صلاحية |
| `/platform/accounts/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/platform/api` | GET | يحتاج جلسة + صلاحية |
| `/platform/audit` | GET | يحتاج جلسة + صلاحية |
| `/platform/backups` | GET | يحتاج جلسة + صلاحية |
| `/platform/backups` | POST | يحتاج جلسة + صلاحية |
| `/platform/flags` | GET | يحتاج جلسة + صلاحية |
| `/platform/flags/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/platform/health` | GET | يحتاج جلسة + صلاحية |
| `/platform/integrations` | GET | يحتاج جلسة + صلاحية |
| `/platform/overview` | GET | يحتاج جلسة + صلاحية |
| `/platform/plans` | GET | يحتاج جلسة + صلاحية |
| `/platform/plans` | POST | يحتاج جلسة + صلاحية |
| `/platform/roles` | GET | يحتاج جلسة + صلاحية |
| `/platform/roles/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/platform/settings` | GET | يحتاج جلسة + صلاحية |
| `/platform/settings` | PUT | يحتاج جلسة + صلاحية |
| `/platform/subscription` | GET | يحتاج جلسة + صلاحية |
| `/platform/subscription` | POST | يحتاج جلسة + صلاحية |
| `/platform/users` | GET | يحتاج جلسة + صلاحية |
| `/platform/users` | POST | يحتاج جلسة + صلاحية |
| `/platform/users/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/promotions` | GET | يحتاج جلسة + صلاحية |
| `/promotions` | POST | يحتاج جلسة + صلاحية |
| `/promotions/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/promotions/preview` | POST | يحتاج جلسة + صلاحية |
| `/public/account` | GET | عام |
| `/public/account` | PATCH | عام |
| `/public/account/addresses` | GET | عام |
| `/public/account/addresses` | POST | عام |
| `/public/account/addresses/:id` | GET\|POST\|PATCH | عام |
| `/public/account/coupons` | GET | عام |
| `/public/account/delivery-reviews` | POST | عام |
| `/public/account/dish-reviews` | POST | عام |
| `/public/account/favorites` | DELETE | عام |
| `/public/account/favorites` | GET | عام |
| `/public/account/favorites` | POST | عام |
| `/public/account/login` | POST | عام |
| `/public/account/logout` | POST | عام |
| `/public/account/loyalty` | GET | عام |
| `/public/account/notifications` | GET | عام |
| `/public/account/notifications/read` | POST | عام |
| `/public/account/orders` | GET | عام |
| `/public/account/orders/:id/reorder` | GET\|POST\|PATCH | عام |
| `/public/account/reservations` | GET | عام |
| `/public/account/signup` | POST | عام |
| `/public/account/support` | GET | عام |
| `/public/account/support` | POST | عام |
| `/public/banners` | GET | عام |
| `/public/checkout-options` | GET | عام |
| `/public/contact` | POST | عام |
| `/public/coupon` | POST | عام |
| `/public/menu` | GET | عام |
| `/public/newsletter` | POST | عام |
| `/public/offers` | GET | عام |
| `/public/orders` | POST | عام |
| `/public/promotions` | GET | عام |
| `/public/reservations` | POST | عام |
| `/public/reservations/:id` | GET\|POST\|PATCH | عام |
| `/public/reservations/availability` | GET | عام |
| `/public/reviews` | GET | عام |
| `/public/reviews` | POST | عام |
| `/public/settings` | GET | عام |
| `/public/site` | GET | عام |
| `/purchases` | GET | يحتاج جلسة + صلاحية |
| `/purchases` | POST | يحتاج جلسة + صلاحية |
| `/purchases/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/purchases/:id/delivery` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/purchases/prices` | GET | يحتاج جلسة + صلاحية |
| `/purchases/requests` | GET | يحتاج جلسة + صلاحية |
| `/purchases/requests` | POST | يحتاج جلسة + صلاحية |
| `/purchases/requests/:id/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/realtime/poll` | GET | يحتاج جلسة + صلاحية |
| `/reports/analytics` | GET | يحتاج جلسة + صلاحية |
| `/reports/export` | GET | يحتاج جلسة + صلاحية |
| `/reports/summary` | GET | يحتاج جلسة + صلاحية |
| `/reservations` | GET | يحتاج جلسة + صلاحية |
| `/reservations` | POST | يحتاج جلسة + صلاحية |
| `/reservations/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/reservations/floor` | GET | يحتاج جلسة + صلاحية |
| `/reservations/waitlist` | GET | يحتاج جلسة + صلاحية |
| `/reservations/waitlist` | POST | يحتاج جلسة + صلاحية |
| `/robots.txt` | GET | عام |
| `/service-requests` | POST | يحتاج جلسة + صلاحية |
| `/service-requests/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/settings` | GET | يحتاج جلسة + صلاحية |
| `/settings` | PATCH | يحتاج جلسة + صلاحية |
| `/site/articles` | GET | يحتاج جلسة + صلاحية |
| `/site/articles` | POST | يحتاج جلسة + صلاحية |
| `/site/articles/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/site/banners` | GET | يحتاج جلسة + صلاحية |
| `/site/banners` | POST | يحتاج جلسة + صلاحية |
| `/site/banners/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/site/chefs` | GET | يحتاج جلسة + صلاحية |
| `/site/chefs` | POST | يحتاج جلسة + صلاحية |
| `/site/chefs/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/site/content` | GET | يحتاج جلسة + صلاحية |
| `/site/content` | PATCH | يحتاج جلسة + صلاحية |
| `/site/gallery` | GET | يحتاج جلسة + صلاحية |
| `/site/gallery` | POST | يحتاج جلسة + صلاحية |
| `/site/gallery/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/site/messages` | GET | يحتاج جلسة + صلاحية |
| `/site/messages/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/site/newsletter` | GET | يحتاج جلسة + صلاحية |
| `/sitemap.xml` | GET | عام |
| `/staff` | GET | يحتاج جلسة + صلاحية |
| `/staff` | POST | يحتاج جلسة + صلاحية |
| `/staff/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/stock` | GET | يحتاج جلسة + صلاحية |
| `/stock` | POST | يحتاج جلسة + صلاحية |
| `/stock/:id)?` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/stock/branches` | GET | يحتاج جلسة + صلاحية |
| `/stock/count` | POST | يحتاج جلسة + صلاحية |
| `/stock/expiry` | GET | يحتاج جلسة + صلاحية |
| `/stock/expiry/writeoff` | POST | يحتاج جلسة + صلاحية |
| `/stock/movements` | GET | يحتاج جلسة + صلاحية |
| `/stock/transfers` | GET | يحتاج جلسة + صلاحية |
| `/stock/transfers` | POST | يحتاج جلسة + صلاحية |
| `/stock/transfers/:id/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/stock/valuation` | GET | يحتاج جلسة + صلاحية |
| `/supplier-products` | POST | يحتاج جلسة + صلاحية |
| `/supplier-products/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/suppliers` | GET | يحتاج جلسة + صلاحية |
| `/suppliers` | POST | يحتاج جلسة + صلاحية |
| `/suppliers/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/suppliers/invoices` | GET | يحتاج جلسة + صلاحية |
| `/suppliers/invoices` | POST | يحتاج جلسة + صلاحية |
| `/suppliers/invoices/:id/payments` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/suppliers/performance` | GET | يحتاج جلسة + صلاحية |
| `/tables` | GET | يحتاج جلسة + صلاحية |
| `/tables` | POST | يحتاج جلسة + صلاحية |
| `/tables/:id` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/tables/:id/merge` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/tables/:id/transfer` | GET\|POST\|PATCH | يحتاج جلسة + صلاحية |
| `/waiter/floor` | GET | يحتاج جلسة + صلاحية |
| `/waste` | GET | يحتاج جلسة + صلاحية |
| `/waste` | POST | يحتاج جلسة + صلاحية |

## رموز الأخطاء

| الرمز | المعنى |
| --- | --- |
| 400 | بيانات غير صحيحة أو حالة لا تسمح بالعملية |
| 401 | لا جلسة أو رمز غير صالح |
| 403 | الدور لا يملك الصلاحية |
| 404 | السجل غير موجود |
| 429 | محاولات كثيرة (دخول أو طلبات من نفس الجهاز) |
| 503 | الميزة متوقفة بمفتاح تشغيل (مثل استقبال طلبات الموقع) |
