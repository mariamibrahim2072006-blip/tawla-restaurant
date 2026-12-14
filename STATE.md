# STATE — where the build is right now

Last updated: 2026-12-14 18:40 EET

## Live

- App: https://tawla-restaurant.vercel.app (Vercel project `tawla-restaurant`, team mariam-b9a6)
- API: same origin under `/api/*` — one serverless function, `api/index.js`
- Database: Neon project `delicate-truth-47802984`, database `tawla`
- Repo: https://github.com/mariamibrahim2072006-blip/tawla-restaurant

## Verified working (checked against the live site, not assumed)

- `GET /api/health` → 200, returns the database time
- `POST /api/auth/login` with a PIN → 200, signed token
- `GET /api/bootstrap` → menu, tables, staff, settings, low stock
- `POST /api/orders`, `POST /api/orders/:id/pay`, `/cancel` → real rows (ORD-1091, ORD-1092 tested end to end in the browser)
- Reports summary: today's totals, payment mix, 14-day trend, best sellers, hourly sales
- Stock adjust writes a movement; low-stock list drives the header badge
- Design system: brand palette, Amiri + Cairo, light and dark themes with a toggle
- Kitchen display (`/` → شاشة المطبخ): `GET /api/kitchen/orders`, `PATCH /api/kitchen/items/:id`,
  `PATCH /api/kitchen/orders/:id/status`, `PATCH /api/kitchen/orders/:id/priority`,
  `GET /api/kitchen/metrics` — verified 2026-12-06 21:17 with ORD-1101: placed on `/site`,
  appeared on the board within the 6s poll, moved new → preparing → ready → served,
  customer tracking showed the new status, stock deducted by recipe, paid cash in the POS
  and counted in the day's reports (6,173.34 across 17 paid orders).
- Kitchen role added: staff screen accepts manager/cashier/waiter/kitchen/accountant/driver.
  A kitchen login sees only the kitchen board and the orders list.
- `db/schema-v3.sql` applied to the live database: stations per category, kitchen timestamps,
  priority, per-item station and start/ready times.

## Phase 7 — inventory, suppliers, procurement (slices A and B)

Slice A — done and verified on the live site 2026-12-06 21:32:
- Suppliers: profiles with contact, phone, email, address, payment terms; spent total per supplier.
- Purchase orders: create with lines (ingredient, qty, unit cost), code PO-xxxx, status sent.
- Goods receiving: per-line received qty, partial allowed; raises stock, averages cost_per_unit,
  writes a stock_movements row (reason purchase) and an inventory_batches row.
  Verified: beef 26 kg at 420, received PO-1008 (10 kg at 430) -> 36 kg at 422.78, batch PO-1008.
- Waste: log per ingredient with reason (expired/damaged/prep_loss/returned/other), cost from
  cost_per_unit, deducts stock with movement reason waste. Verified: 1.5 kg beef = 634.17.
- Screen: الموردين والمشتريات with three tabs (suppliers, purchase orders, waste), manager only
  (stock.write); a cook gets 403 on writes.
- db/schema-v4.sql: purchase_items, inventory_batches and waste_logs now reference ingredients
  (the table the app's stock actually lives in) instead of the empty inventory_items.

Slice B — done and verified on the live site 2026-12-06 21:41:
- Recipe costs on the menu screen: every row shows `تكلفة 108.25 ج.م · هامش 50.8%` from
  `GET /api/menu/recipes`, which joins recipes to ingredients and multiplies qty by
  cost_per_unit. A recipe editor modal per dish adds, edits and removes ingredient lines
  (`PUT /api/menu/items/:id/recipe`).
- Stock counts: `جرد المخزون` modal on the Stock screen lists every ingredient with its
  current quantity; posting a count sets the quantity and writes a stock_movements row with
  reason `count` (`POST /api/stock/count`). Verified: lamb 12 -> 11.5.
- Expiry: the receiving modal takes an optional expiry date, stored on the inventory_batches
  row; the Stock screen shows a `الصلاحية (٣٠ يوماً)` card with each batch, its days left and
  an expired count (`GET /api/stock/expiry?days=30`).
- Supplier price comparison: fourth tab `مقارنة الأسعار` compares the last paid unit cost per
  ingredient across suppliers and flags the cheapest with `الأرخص`
  (`GET /api/purchases/prices`).

Slice C — done and verified on the live site 2026-12-06 21:50:
- Supplier categories: `category` and `lead_time_days` on the supplier, set in the form, shown
  as a chip on the card.
- Purchase requests: `PR-xxxx` with ingredient lines, raised from a new tab on the suppliers
  screen (`POST /api/purchases/requests`). Status pending/approved/rejected/ordered/cancelled.
- Approval step: `purchasing.request` lets a cook or cashier raise a request,
  `purchasing.approve` (manager only) approves or rejects it, and an approved request converts
  into a purchase order (`POST /api/purchases/requests/:id/order`). Verified: cook raised
  PR-1003, cook got 403 on the decision, manager approved, PO-1009 created from it.
- Supplier invoices: number, issue and due date, amount, optional purchase order link,
  unpaid/partial/paid (`GET|POST /api/suppliers/invoices`).
- Supplier payments: method, reference and date per payment; a partial payment marks the
  invoice partial and the last one paid; an overpayment is refused
  (`POST /api/suppliers/invoices/:id/payments`). Verified: INV-9002 1,000 → 400 partial →
  600 paid; 5,000 against a 1,000 invoice refused.
- Delivery tracking: `delivery_status` per purchase order (not shipped, in transit, delivered,
  returned) with a select on the orders list; receiving stamps `received_at` and marks delivered.
- Finance totals on the invoices tab: invoiced, paid, remaining.
- `db/schema-v5.sql`: supplier_products, purchase_requests, purchase_request_items,
  supplier_invoices, supplier_payments, plus delivery columns and a backfill that gives every
  active staff member a users row (the token carries the staff id, the accounting tables
  reference users; without it a cook's request had no name).

Slice C, second pass — done and verified 2026-12-06 21:53:
- Supplier catalog screen: a button on each supplier card opens the prices that supplier gives
  per ingredient, with add/update/remove (`GET /api/suppliers/:id`, `POST /api/supplier-products`,
  `DELETE /api/supplier-products/:id`).
- Supplier performance on the card: deliveries, on-time ratio against the expected date, late
  count and average lead days (`GET /api/suppliers/performance`). Verified after receiving
  PO-1009: 1 delivery, 0.0 days average, spend 7,940.

Slice D — done and verified on the live site 2026-12-06 22:16:
- FIFO layers: `inventory_batches.remaining` holds what is left of each batch. A sale draws the
  layer expiring soonest first (no expiry goes last, oldest receipt breaks ties), cancelling an
  order returns the quantity to the newest layer, and `GET /api/stock/valuation` lists the layers
  with their value. The stock screen shows it as "مُقيَّم بالدفعات".
  Verified: 3 kg beef transferred out took a layer from 8 to 5 (value 7,940 -> 6,665), a sale of
  كباب لحم took 0.25 kg from that layer (4.75 left), cancelling the order put it back (8 again,
  value 7,940). Only goods received through purchasing carry a layer; stock that predates
  purchasing has none, which is why the batch-valued total is smaller than the stock value.
- Movement audit: `GET /api/stock/movements?reason=&days=` with in/out totals and a reason list,
  and the stock screen now filters the log by reason and by day/week/month/year.
- Branch transfers: `stock_transfers` + `stock_transfer_items`, TR-xxxx, sent -> received or
  cancelled, each step writing a stock movement (transfer_out, transfer_in, transfer_cancel) and
  adjusting the batch layers. A second branch, فرع المهندسين, was seeded so a transfer has a
  destination. Verified: TR-1001 sent 3 kg beef to فرع المهندسين (stock and layer both dropped,
  a 99,999 kg transfer refused), then received.
- That caveat is closed by slice E below: stock is now held per branch and a transfer moves it
  between branch balances.

Slice E — done and verified on the live site 2026-12-06 22:20:
- Per-branch stock: `branch_stock (branch_id, ingredient_id, qty)`. `ingredients.qty` stays the
  org total and is recomputed from branch_stock on every move, so every existing screen keeps
  working. Opening balances put all stock in the first branch.
- Every stock path writes the branch: sale (main branch), cancel, waste, count, adjust, receiving,
  new item, and both sides of a transfer. `GET /api/stock/branches` returns each branch's value
  and item count, shown on the stock screen as مخزون الفروع.
  Verified: 2 kg of beef sent to فرع المهندسين took the main branch from 42.5 to 40.5 kg
  (value 42,530 to 41,684) and left the org total at 42.5; receiving it put 846.40 in the second
  branch.
- Item kinds (s11-1..6): raw, ingredient, finished, packaging, beverage, supply, chosen on the
  item form and shown on its row.
- Maximum level (s11-13): `max_qty` on the item, with a فوق الحد الأقصى flag on the row.
- Opening batch layers: every ingredient whose quantity was larger than its batch layers got an
  OPENING layer at its average cost, backdated so FIFO draws it first. The batch-valued total now
  tracks the stock value (41,247.64 against 42,530.40); the residual is the difference between
  actual purchase prices on the batches and the weighted average cost, and the stock screen says
  so in one line.
- The expiry card now lists only batches that have an expiry date, and only what is left of them,
  so opening layers no longer show up there as "بدون تاريخ".

Slice F — 2026-12-06 22:22:
- Automatic consumption re-verified after the branch change: ORD-1103 (2x كباب لحم) took 0.5 kg
  of beef from the main branch (42.5 -> 42.0 kg), left the second branch untouched, wrote the
  sale movements, and paid at 561.79 into the day's reports (19 orders, 7,016.03).
- Recipe versioning: saving a dish recipe writes a snapshot to recipe_versions (lines with their
  cost, total cost, who saved it) and the menu row shows the current version. Verified: two saves
  of كباب لحم produced versions 1 and 2 at 108.35, and the menu row reads "تكلفة 108.35 ج.م ·
  هامش 50.8% · نسخة 2". GET /api/menu/items/:id/recipe/versions lists them.

Slice G — 2026-12-06 22:24:
- Expiry write-off: `POST /api/stock/expiry/writeoff` writes every expired batch off in one go — a
  waste log line per batch with reason expired and its cost, the branch stock reduced, the batch
  layer zeroed, a waste movement, and the waste total updated. The button appears on the stock
  screen's expiry card when something is expired. Verified: a batch of 11.93 kg sugar backdated
  two days showed as expired, one call wrote it off (cost 334.04, سكر to 0 kg, branch value
  41,467.30 -> 41,133.26), and a second call did nothing.

Phase 7 is complete: every item in sections 11 and 12 is done and working.

Not done in phase 7: stock
transfers between branches; FIFO valuation (sales still deduct the average cost, not a specific
batch); recipe versioning; expiry has no automatic alert or auto-waste job.

## Phase 8 — employees, HR, attendance, shifts, payroll (slice A)

Slice A is live and verified on the staff screen under الموارد البشرية:

- `db/schema-v8.sql` adds the HR fields to `employees` (full name, phone, address,
  department, status with a check constraint, emergency contact, notes), creates
  `employee_documents`, and gives every existing login an employee record so attendance
  has someone to point at.
- Employee CRUD: `GET/POST /api/hr/employees`, `PATCH/DELETE /api/hr/employees/:id`.
  The card shows position, branch, salary and pay cycle, hire date, phone, department,
  emergency contact, document count and a status chip (على رأس العمل / في إجازة /
  موقوف / منتهي الخدمة). The edit modal carries all 13 fields.
- Documents: `GET/POST /api/hr/employees/:id/documents` with title, kind, reference,
  issue and expiry date, note.
- Attendance: `GET /api/hr/attendance?date=`, `POST /api/hr/attendance/clock-in`,
  `POST /api/hr/attendance/clock-out`. Clock-in twice on the same day is refused (400).
  Clock-out writes the hours worked. The attendance card lists the day's rows for any
  date.
- New routes are mapped in `permissionFor()`: `/hr*` reads need `staff.read`, writes need
  `staff.write`.

Slice B adds attendance depth, live and verified:

- Breaks: start and end on the open shift, stored per break in `attendance_breaks`, totalled
  on the row and subtracted from hours worked; an open break closes at clock-out.
- Lateness: at clock-in the server compares the time with the employee's `employee_shifts`
  row for the day, subtracts the grace period from `hr_settings` (10 minutes) and stores
  `minutes_late`; the row shows a متأخر chip.
- Absence: the screen lists everyone scheduled today with no record and سجّل غياب writes an
  absence row with no clock-in.
- Overtime: measured at clock-out past the scheduled end, minus the overtime grace, stored
  in `overtime_minutes` and totalled per employee.
- Reports: the day log for any date plus a per-employee summary over 7 or 30 days (days
  present, late days and minutes, absent days, overtime, hours).
- `db/schema-v8b.sql` adds `work_date`, the break and overtime columns, `day_status` with a
  check constraint, `attendance_breaks`, `hr_settings`, two seeded shifts and a week of
  assignments for the active employees. Sample attendance rows for today were inserted to
  show the screens; the clock-in, break, clock-out and absence paths were first exercised
  through the API with the manager token.
- Clocking yourself in or out is allowed for any signed-in role, limited to the employee
  record behind that login (`hr.self`); managing other people's attendance still needs
  `staff.write`.

Slice C adds shifts, scheduling, swaps, leave and holidays, live and verified:

- `db/schema-v8c.sql`: `shift_swaps`, `leave_requests`, `holidays`, plus `employee_shifts`
  note/created_by, a status check and a unique index on employee + day (one shift a day).
- Shifts: list, create, edit and delete (a shift still used by a future assignment cannot
  be deleted), with the upcoming assignment count.
- Weekly schedule: a grid of active employees against the seven days of the week, Saturday
  first, with previous/next week navigation and a shift picker per cell. Bulk fill
  (`POST /api/hr/schedule/bulk`) writes a date range for a list of employees on chosen
  weekdays. An evening shift that ends after midnight rolls to the next day.
- Shift swapping: request against an assignment with a covering employee, one pending
  request per shift, manager approves or rejects; approval moves the assignment and drops
  a conflicting one that day.
- Leave: kinds, date range, day count, approve/reject. Approved leave writes leave days
  onto the attendance log so leave is not counted as absence.
- Holidays: name, date, kind, add and delete; holidays in the displayed week are flagged in
  the schedule header.

Slice D adds payroll, live and verified:

- `db/schema-v8d.sql`: payroll_runs totals and approval fields, payroll_items columns for
  base, overtime pay and minutes, absence deduction, bonus, other deduction, days and
  hours, plus `payroll_adjustments` and unique indexes on run period and run + employee.
- A run covers a period and pays every active employee: base from the salary and its pay
  cycle (monthly over 26 days of 8 hours, daily per attended day, hourly per worked hour),
  overtime at the hourly rate from the attendance log, absence deducted at the daily rate,
  bonuses and deductions from adjustments. Draft, then approved, then paid.
- Adjustments (bonuses and deductions) are labelled rows on a draft run, folded into gross
  and net.
- Payslip per employee per run, opened from the run screen: restaurant, period, employee,
  position and branch, days present/absent/leave, hours, base, overtime with minutes, each
  adjustment with its label, absence deduction, net.
- Payroll report over a date range: runs with status and totals, range totals and a
  per-employee total across runs.

Slice E closes phase 8 — every item in section 13 is done and working:

- `db/schema-v8e.sql`: `employee_evaluations` (rating 1–5 with period, strengths,
  improvements) and `staff_tasks` (title, description, due date, priority, status,
  completed_at).
- Evaluations: saved per employee and listed with stars on the staff screen.
- Staff tasks: assigned with a due date and priority, marked done or cancelled in one
  click; a task finished after its due date counts as late.
- Productivity: one table per employee over 30 days — days present, late minutes, hours,
  tasks done out of assigned, late tasks, orders handled and the sales those orders carried.
- Activity log: every HR action with who did it and when, read from `audit_logs` (employee
  records, shifts and schedule, swaps, leave decisions, clock in and out, absences, breaks,
  payroll runs, adjustments, approvals, logins).

Phase 8 is complete: 32 of 32 items done. Honest gaps that remain: employment status is
recorded but does not block a suspended or terminated person from logging in; approved leave
does not change the employee's status to on leave; payroll reads the current salary (no
salary history) and only سارة محمود has a salary entered, so the other staff show 0; staff
cannot submit their own leave or swap requests yet; and a payslip has no PDF export.

## Phase 10 — delivery (slice A, section 15)

Done and verified 2026-12-07 00:18:
- `db/schema-v10.sql`: deliveries gained `estimated_at`, `failed_reason`, `proof_note`,
  `updated_at` and indexes; zones gained `fee_per_km` and `free_over`; three Cairo zones
  seeded (الدقي والعجوزة 20، المهندسين 30، وسط البلد 45).
- Routes under `/delivery`: zones (list, create, patch), drivers (list, create, patch),
  board (active, recent, available drivers), create a delivery for an order, assign a
  driver, move status, and performance. Gated by orders.read / orders.write.
- A delivery fee is now real revenue: it is included in the order total at payment, taxed,
  and posted on the service line of the journal entry, so it shows in revenue and VAT.
- New التوصيل page in the nav: board with 15 second refresh, drivers, zones, performance,
  and the assign / picked up / delivered / failed actions with proof or failure note.

Verified end to end by API and on the board: a public delivery order for ORD-1107 with
zone الدقي (fee 20), assigned to driver محمود, picked up, appeared on the kitchen board,
paid at 393.07 = 290 subtotal + 34.80 service + 20 fee + 48.27 VAT, delivered with a proof
name. Trial balance stayed balanced at 94,098.79 both sides. That test order, its delivery
and its entries were then deleted, so the board is empty until she takes a real delivery.

Known gaps: the customer tracking page shows the order status but not the delivery step yet;
there is no driver-side screen; delivery performance and reservation conversion in the
section 19 report read from these tables and will fill as deliveries happen.

## Phase 10 — delivery (slice B, customer tracking and the driver app)

Done and verified 2026-12-07 00:40:
- `db/schema-v10b.sql`: `drivers.user_id` links a driver record to the staff login that
  drives it, with an index.
- Driver sign-in: a staff account with the driver role gets `GET /api/delivery/mine`, which
  returns only the deliveries assigned to that driver plus their recent history. The driver
  is resolved from the token, never from a query parameter.
- The delivery status route now refuses a move on a delivery that is not that driver's, so a
  driver cannot touch another driver's order (managers still can).
- `POST /api/delivery/:id/reopen` (manager only) puts a failed delivery back on the board and
  frees the driver again, so a failure is not a dead end.
- Storefront tracking card: a four-step progress bar (بانتظار سائق، مع السائق، في الطريق،
  تم التسليم), the estimated arrival, the driver name, the failure reason when it fails and
  the delivery time, all from `GET /api/public/orders/:code?phone=`.
- التوصيل page for a driver login: only their own deliveries, with استلمت الطلب، تم التسليم
  (proof name) and تعذر التوصيل (reason), plus "آخر ما سلّمته". A manager still sees the
  full board.
- The orders list hides بدء التحضير / جاهز / تم التقديم / تحصيل and the cancel and pay buttons
  from a role that does not hold `orders.write` or `orders.cancel`, so a driver cannot see
  actions the API would refuse.

Verified 2026-12-07 00:35-00:38 in the browser as a driver login (pin 4567): the nav shows
only الطلبات and التوصيل; the orders list is read-only; ORD-1109 sat in توصيلاتي with
استلمت الطلب; after picking it up the card read في الطريق and offered تم التسليم; the proof
modal took the receiver's name, the card moved to "آخر ما سلّمته" with تم التسليم and the
toast "تم تحديث حالة التوصيل"; the public tracking endpoint returned the delivered step with
the driver name. Trial balance stayed balanced at 93,591.37 both sides after the test rows
were removed. The test driver login, driver record, both test orders and their deliveries
were deleted, so the board is empty; the three zones stay because they are real Cairo zones.

Two older test orders were still sitting on the active board from earlier phases, ORD-1097
(a delivery left in preparing at 18:30) and ORD-1106 (a takeaway left open at 21:32). Both
were unpaid, so neither had a journal entry; they were removed the same way, with their stock
movements reversed on branch 1. The active board is now empty (طلبات نشطة 0) and the trial
balance is unchanged at 93,591.37 both sides. What is left in the database is 99 paid orders
spread over the last seven days (30,414.68 in total), which is the demo sales history the
reports are drawn from; that is a decision for her, not for me to delete.

Known gaps: driver earnings (s15-15) are still to build, and delivery proof is a typed name,
not a photo or a signature.

## Phase 10 — delivery (slice C, driver earnings; section 15 closed)

Done and verified 2026-12-07 01:01:
- `db/schema-v10c.sql`: `drivers.pay_per_delivery` — what the driver is paid for each
  delivered order, default 0 so an unset rate shows a zero amount rather than a guess.
- The drivers table takes the rate in an editable field; changing it patches the driver and
  the row keeps the new value across a reload (verified 25 -> 30 on the live site).
- `GET /api/delivery/earnings?from&to` — per driver: delivered, failed, the rate and the
  earnings (delivered x rate), with period totals. Failed deliveries are counted and shown
  but not paid.
- `GET /api/delivery/earnings/mine` — a signed-in driver sees their own month: deliveries,
  rate, earnings and the day-by-day breakdown.
- New أرباح السائقين tab in التوصيل with a date range, three totals and a table per driver;
  a driver's own screen gains "توصيلات الشهر" and "أرباحي هذا الشهر".

Verified end to end on the live site 2026-12-07 00:58-01:01: a driver with a 25 rate took a
delivery to تم التسليم; the earnings tab showed 1 delivered, 25 ج.م, and the row; the driver's
own screen showed توصيلات الشهر 1, أرباحي هذا الشهر 25 ج.م and 25 ج.م للتوصيلة; changing the
rate to 30 on the drivers tab moved the earnings to 30. That order, its delivery, the test
driver login and the driver record were then deleted and the stock movements reversed, so
the board and the drivers table are empty and the trial balance stayed at 93,591.37 both sides.

Known gap: the earnings are calculated and shown; paying a driver is recorded as an expense in
المالية rather than through a payout button here, and there is no per-order bonus or tip split.

## Phase 10 — CRM (slice D, the customer book; section 16 items 1-9)

Done and verified 2026-12-07 01:21:
- `db/schema-v11a.sql`: a unique phone index on customers, plus an index on
  `orders.customer_phone` so the book's aggregate stays fast.
- The customer book (`/api/crm/customers`) lists every customer with phone, orders, total
  spend, average ticket, last order and segment, searchable by name or phone; a customer can
  be added from the screen and every web order already adds or matches one by phone.
- Segments are computed from paid orders with the rule shown on screen: VIP (1000 ج.م spent
  or 3 orders), متكرر, جديد, على وشك الفقد (30 days idle), غير نشط (60 days idle), بلا طلبات.
- `GET /api/crm/overview`: customer count, average spend (the lifetime value), average orders,
  repeat rate (retention), revenue and spend per segment, and the top customers.
- `GET/PATCH /api/crm/customers/:id`: a profile with spend, orders, average ticket, last
  order, recent orders, reviews, tickets, loyalty points, and editable email, birthday, tags
  and notes.
- New العملاء page in the nav with two tabs (العملاء, الشرائح) and a profile modal.
- Permissions: a new `customers.read` / `customers.write` pair — manager and cashier write,
  waiter and accountant read, kitchen and driver none.

Verified on the live site 2026-12-07 01:19-01:20: the book listed 11 customers with real
numbers (سارة محمد VIP, 2 orders, 1,053.36); the segments tab showed 11 customers, 373.17
average spend, 1.09 average orders, 9.09% repeat rate and the per-segment counts; a profile
opened with its metrics and order list; saving an email and two tags to a profile persisted
and came back from the API; adding a customer from the screen created the row. Those two test
edits were then removed, so the book holds only real customers.

What the CRM can and cannot see: the book is built from orders that carry a customer phone, so
it covers web and delivery orders. A POS walk-in has no phone and is not a customer record,
which is why the book shows 12 orders while the POS has more paid orders than that.

Next: section 16 items 10-13 (feedback, complaints, tickets, communication history), then the
campaign items.

## Phase 10 — CRM (slice E, feedback, complaints, tickets, communication log; section 16 items 10-13)

Done and verified 2026-12-07 01:41:
- `db/schema-v11b.sql`: tickets gain `category` and `resolved_at`, reviews gain `reply` and
  `replied_at`, plus indexes; the ticket status check now allows `in_progress` (a ticket a
  staff member has picked up but not resolved) — the old check only had open/pending/resolved/closed.
- Storefront: a paid order shows "قيّم تجربتك" on the tracking card — 1-5 stars and a comment,
  one review per order, and the card shows the review and any reply afterwards
  (`POST /api/public/reviews`, verified against a real paid order).
- التقييمات tab: average rating, star distribution, unreplied count, every review with the
  customer and order code, and a reply box; a reply is stored and logged as a notification
  (`GET /api/crm/reviews`, `POST /api/crm/reviews/:id/reply`).
- الشكاوى والتذاكر tab: tickets with a category, a priority, a status filter and counts; a
  ticket opens a thread of messages between the restaurant and the customer, a staff reply
  moves an open ticket to قيد المعالجة, and resolving stamps the time
  (`GET/POST /api/crm/tickets`, `GET/PATCH /api/crm/tickets/:id`, `POST /api/crm/tickets/:id/messages`).
- The customer profile carries سجل التواصل: every notification, ticket message and review
  reply sent to that customer, newest first.

Verified on the live site 2026-12-07 01:38-01:40: a real paid order was rated 4 stars from the
storefront card and the card then showed the review; the manager replied from the التقييمات
tab and both reviews showed the reply; a complaint ticket with a high priority was raised,
two messages were added and it was resolved; the customer's profile listed the whole
communication log (5 entries). All of those test rows — two orders, their journal entries and
stock, the reviews, the tickets, messages, notifications and the test customers — were then
deleted, so the tables are empty again and the trial balance stayed at 93,591.37 both sides.

Known gap: a ticket can be assigned through the API (`assigned_to`) but there is no screen
control for it yet, and notifications are recorded in the app only — no email or SMS leaves
the building.

## Phase 9 — finance and accounting (slice A: the ledger)

Done and verified on the live site 2026-12-06 23:57:
- `db/schema-v9.sql`: chart of accounts (21 accounts, 5 kinds, cash and contra flags),
  `journal_entries` (unique on source + ref type + ref id, so re-posting is idempotent),
  `journal_lines`, `expense_categories` (7 seeded, existing free-text categories migrated),
  and `expenses` gained `account_code`, `method`, `supplier_id`, `journal_entry_id`.
- Posting functions: `postSale`, `postPurchaseOrder`, `postSupplierPayment`,
  `postPayrollRun`, `postExpenseRow` — every money event becomes one balanced entry.
  `postSale` runs automatically when an order is paid at the till, not only from the
  backfill route.
- Routes: `/api/finance/accounts`, `/journal`, `/trial-balance`, `/pnl`, `/balance-sheet`,
  `/cash-flow`, `/expense-categories` (GET/POST), `/expenses` (GET/POST), `/receivable`,
  `/payable`, `/summary`, `POST /post-all`. All gated by `finance.read` / `finance.write`
  in `permissionFor()`.
- Finance screen (`/` → المالية والحسابات): overview, P&L, balance sheet, trial balance,
  cash flow, journal, expenses with a create form, AR/AP, chart of accounts.
- Numbers checked live: 99 paid orders backfilled into 105 entries, trial balance
  51,853.26 debit = 51,853.26 credit, P&L revenue 26,679.52 − COGS 8,369.58 =
  18,309.94 gross, balance sheet 25,105.10 = 6,795.16 + 18,309.94, balanced. A test
  expense of 150 entered in the browser posted JV-00106 (6700 debit, 1000 credit) and
  moved the P&L and both statements without breaking the balance.

### Slice B — closing, refunds, payment tracking (verified 2026-12-07 00:06)

- `db/schema-v9b.sql`: `daily_closings` (one row per branch and business day, unique),
  a cash-differences account 6800, and refunds gained `method` and `journal_entry_id`.
  `db/schema-v9c.sql` widened the journal source check to allow `opening` and `closing`.
- Opening balance: `POST /api/finance/opening-balance` posted inventory 41,738.11 against
  capital (entry once, idempotent), which took account 1200 from −429.58 to +41,308.53.
- Daily closing and register reconciliation: expected drawer = opening float + cash account
  debits − credits for that business day, read from the journal; the manager types the
  counted amount and the difference posts to 6800. The screen opens on the last business
  day with sales when today has none yet.
- Refunds: `POST /api/finance/refunds` takes an order code or id, caps the amount at what
  is left, reverses revenue, service and VAT proportionally, returns stock value to 1200
  and reverses 5000. `GET /api/finance/refunds` lists them.
- Payment tracking: every paid order now writes a `payments` row (`status = 'captured'`);
  `postSale` also backfills one for orders paid earlier, so the 99 historical orders have
  payment rows. `GET /api/finance/payments` lists them with refunds deducted and totals by
  method: cash 18,803.44, card 6,418.49, wallet 5,192.75 = 30,414.68.
- Two new finance tabs: الإغلاق اليومي and المرتجعات والمدفوعات (with a refund form).

Verified end to end in the browser: a closing for 6/12 computed expected 2,933.64 from
5,413.64 cash in minus 2,480 cash out, saved as closed; a refund of 10 on ORD-1105 posted
a reversing entry and showed as 551.79 net in payments. Both test rows were deleted
afterwards so her data stays clean — the endpoints are what is being verified, not the rows.

### Slice C — reporting and analytics, section 19 (verified 2026-12-07 00:12)

- `GET /api/reports/analytics?from=&to=` returns the whole period in one call: totals with
  net sales, cost of goods from the journal, gross profit and food cost percentage; the
  cancellation rate; day/week/month/year buckets; sales by branch and by category; per item
  quantity, revenue, recipe cost, profit and margin; worst sellers; best margins; items that
  sold nothing; average completion and preparation minutes; table turnover; sales, attendance
  and shifts per employee; reservation and delivery counts.
- Product cost comes from the recipe at today's ingredient prices, because `menu_items.cost`
  is zero on every seeded item — the recipe is the truth here.
- Food cost is measured against net sales (subtotal minus discounts), not against a total
  that carries VAT, which is why it reads 35.14% rather than 27.5%.
- `GET /api/reports/export?type=daily|products|payments|staff|expenses` returns CSV with a
  BOM so Excel opens Arabic correctly.
- Reports screen gained a period analytics view with 7/30/90 day presets, the trend chart,
  the split tables, profitability, operations, staff and the export buttons.

Live numbers checked: revenue 30,414.68 over 99 paid orders, net sales 23,821.00, cost of
food 8,369.58 (35.14%), gross profit 22,045.10, average ticket 307.22, cancellation 3 of 102
(2.94%), average completion 30.1 minutes, table turnover 0.75 orders per table per day.

Known gaps: delivery performance and reservation conversion report real zeros because those
modules are not built yet; preparation time is measured on only 2 orders because the kitchen
board started stamping its times recently; Excel, PDF and print exports are not built.

Known gaps in this slice:
- Opening inventory was never posted, so account 1200 shows a credit balance of 429.58
  (COGS from recipes exceeds the purchases posted into the ledger). An opening-balance
  entry fixes it; it is not a wrong entry, just a missing starting point.
- Not built yet: daily closing, cash register reconciliation, refunds, payment tracking,
  cheque and card clearing accounts, exports, and per-branch P&L.

## Phase 6 — kitchen display

Done: incoming orders, stations (6), station filtering, per-item status, item and order
buttons, preparation timers, aging colours, late flag, priority, order and item notes,
sound alert with a toggle, metrics strip, `order_status_history` on every change.
Not done: push transport (the board polls every 6 seconds), allergen data (tables are
empty and there is no screen to enter them), printer tickets, per-station routing of
items to separate screens.

## Phase status

Phase 1 (architecture, database, design system) — in progress, nearly done.
See `docs/PHASES.md` for every spec item with its phase and status, and
`docs/ledger-status.json` for the machine-readable version.

Done in Phase 1:
- `db/schema-v2.sql`: 58 tables covering all 45 models of spec section 25, with
  foreign keys, check constraints, indexes, timestamps, soft deletes, triggers.
- `scripts/db-migrate.mjs`: idempotent SQL runner (handles `$$` blocks); applied
  92 statements to the live database.
- Seeded org `tawla`, main branch, 7 roles, 14 permissions; v1 staff copied into
  `users` and v1 orders attached to the main branch.
- Design system: palette variables for light and dark, Amiri display + Cairo body,
  shared component classes, theme toggle, editorial login screen.
- `docs/PHASES.md` ledger, `SECURITY.md`, this file.

## Phase 2 progress

- RBAC is live: `ROLE_PERMISSIONS` in `netlify/functions/api.mjs` maps every route to a
  permission key and the role in the signed token decides. A cashier token gets 403 on
  reports, staff, menu edits, stock changes and settings; it still reads orders, menu,
  tables and stock, and can create and pay orders.
- `GET /api/bootstrap` returns the caller's permission list; the UI hides navigation the
  role cannot use and refuses to render those pages.
- Verified with PIN 1234 (manager, 3 staff visible) and PIN 2345 (cashier, 1 staff visible).
- PINs are hashed with scrypt (per-PIN salt, constant-time compare). Every stored PIN was
  migrated in place; `select count(*) from staff where pin is not null` returns 0.
- Login throttle: 10 failures from one IP in 10 minutes returns 429 (`login_attempts`).
- Audit log writes: `auth.login`, `auth.login.failed`, `auth.login.throttled`,
  `authz.denied` (with actor, route, permission, IP).

## Next (rest of Phase 2, then Phase 3)

1. Password login for managers alongside the PIN (needs `staff.email` + `password_hash`),
   which also makes per-account lockout possible; PIN-only auth cannot attribute a failed
   attempt to an account, which is why throttling is per IP today.
2. `sessions` table wiring: logout everywhere, refresh rotation.
3. Move API handlers onto the v2 tables (`users`, `branches`, `system_settings`) so role and
   branch come from the data model rather than the v1 `staff` row.
4. Phase 3: public site as a second Vite entry (`site.html` + `src/site/`), rewritten to
   `/site` so the POS stays at `/`. Public menu → cart → checkout posting to the same
   `/api/orders`, then a customer order-tracking page. Then KDS in Phase 6.

## Notes for the next run

- Deploy command, DB URL pattern and ledger regeneration are in "How to work on it".
- The API refuses a request before any query runs when the role lacks the permission, so
  every new route must be added to `permissionFor()` in `netlify/functions/api.mjs` or it
  defaults to `settings.write` (manager only). That default is deliberate: fail closed.
- Demo PINs: 1234 manager (أحمد سيد), 2345 cashier (منة الله حسن).

## How to work on it

```
cd /downloads/tawla
npm install
npm run dev            # front end only, talks to the deployed API
npm run build          # must pass before any deploy
npx vercel deploy --prod --token "$(cat /tmp/vercel_token)" --yes
DATABASE_URL=<neon tawla url> node scripts/db-migrate.mjs db/schema-v2.sql
python3 scripts/gen-ledger.py    # regenerate docs/PHASES.md
```

## Known gaps

- Cashier checkout requires a table for dine-in orders (by design); takeaway skips it.
- Reports date picker uses a single day; range presets are fixed (today / 7 / 14).
- Per-staff lockout and logout-everywhere are still open (throttle is per IP today).

## Phase 10 — CRM (slice F, campaigns; section 16 items 14-21)

Campaigns live in the الحملات tab of the customers screen, backed by `campaigns` and
`campaign_sends` (`db/schema-v11c.sql`).

- `GET /api/crm/audiences` — nine audiences computed live from the customer table:
  كل العملاء، VIP، متكرر، جديد، على وشك الفقد، غير نشط، عيد ميلاد هذا الشهر، لهم بريد
  إلكتروني، سلة متروكة (unpaid open orders older than two hours). Each returns a count and
  an opted-in count.
- `GET/POST /api/crm/campaigns`, `GET/PATCH /api/crm/campaigns/:id` — a campaign carries a
  channel (بريد إلكتروني، رسائل SMS، إشعار، عرض على الموقع), an audience key, a message with
  `{name}`, an optional `scheduled_at` and a note.
- `POST /api/crm/campaigns/:id/queue` — resolves the audience, writes one `campaign_sends`
  row and one notification per recipient with `{name}` replaced, and records the recipient
  count. For `in_app` the campaign becomes `sent` and publishes immediately; for the other
  three channels it stays `queued` and returns `provider_connected: false`.
- `GET /api/public/offers` — the storefront reads live `in_app` campaigns and shows them as
  offer cards above the menu.
- The customer profile edit form has a marketing opt-in checkbox; email, SMS and push
  audiences only include opted-in customers.

What is real and what is not:

- The promotional channel is real: an `in_app` campaign publishes to her own site at once.
  Verified end to end (create → queue 11 recipients → `GET /api/public/offers` → the offer
  card rendered on `/site` in a clean browser).
- Email, SMS and push are prepared, personalised, queued and logged, and the per-recipient
  log is honest about it, but **no provider is connected** (no SMTP, no SMS gateway, no
  web-push keys), so those messages do not leave the system. The screen carries an amber
  notice saying exactly that.
- Birthday, abandoned-cart and reactivation campaigns have real audiences but no scheduler,
  so they are queued by hand rather than fired automatically on the day.
- Personalisation is the customer name in the message and segment targeting; there is no
  per-customer discount code or price rule yet.

Test data created while verifying (campaigns, `campaign_sends`, campaign notifications,
marketing opt-ins) was removed afterwards with `scripts/cleanup-campaigns.mjs`; the ledger is
untouched by campaigns, and the trial balance stayed 93,591.37 debit = 93,591.37 credit.

## Phase 10 — loyalty, coupons, gift cards (slice G, section 17)

New screen **الولاء والعروض** (`src/pages/Loyalty.tsx`) with four tabs, backed by
`loyalty_tiers`, `loyalty_accounts`, `loyalty_transactions`, `coupons`,
`coupon_redemptions`, `gift_cards`, `gift_card_transactions` (`db/schema-v11d.sql`,
`v11e.sql`, `v11f.sql`).

- Tiers are data: برونزي (١ نقطة/ج.م، ٠٫٠٥ ج.م/نقطة)، فضي (١٫٢٥، ٠٫٠٦)، ذهبي
  (١٫٥، ٠٫٠٧)، بلاتيني (٢، ٠٫٠٨). The tier is derived from lifetime points and moves
  up on its own.
- Earning happens in the pay route: one `earn` row per order at the tier rate on the
  net paid, with a 12-month expiry. Redeeming points is part of the same call, capped
  by the balance and the remaining bill.
- Coupons are enforced in one function (`validateCoupon`): active flag, start/end,
  total cap, per-customer cap, minimum spend. Applied at the cashier and on the
  storefront; counted once when the order is paid.
- Gift cards are a payment method (`gift_card` added to the `payments.method` check);
  the rest of the bill goes on the chosen method.
- Referrals: a code per account, `POST /api/loyalty/referrals/claim` with guards
  (no self-referral, only before the invited customer's first paid order, once), and
  both sides credited on that first paid order.
- A daily Vercel cron hits `/api/cron/daily` (protected by `CRON_SECRET`) to grant
  birthday points once a year and expire stale points. Both are idempotent and also
  available from the screen.

Verified end to end on the live host: a storefront order with a 10% code
(discount 44.00 on 440.00), paid at the cashier with 100 points and a 50.00 gift
card, produced the right discount split (44 + 6 points), a gift-card tender row, a
cash row for the rest, 487 earned points at silver rate, one coupon redemption and
balanced journal entries. A bad code is now rejected before the order row is
written. All test rows were removed afterwards and the trial balance is back to
93,591.37 debit = 93,591.37 credit.

## Phase 10 — promotions engine and combos (slice H, section 18, in progress)

`db/schema-v11g.sql` adds `promotions`, `promotion_uses`, `combo_items`, and the
`promotion_id` / `promotion_discount` / `is_combo` columns.

- Promotions: percent, fixed, BOGO and free delivery, scoped to the whole order, one
  item or a whole category, with a minimum spend, a date range, a weekday list and a
  time-of-day window (happy hour) read in the restaurant timezone, a priority and a
  stackable flag. `computePromotions` picks the single best non-stackable offer and
  adds any stackable ones on top.
- They apply by themselves: the cashier's pay call and the storefront order call both
  run the engine, store `promotion_discount` on the order and write one
  `promotion_uses` row per applied offer. The screen is العروض والكومبو.
- Combos: a menu item flagged `is_combo` with its parts in `combo_items`. It sells at
  its own price and `deductStock` expands it so the components leave stock.
- Still open in this section: campaign scheduling and analytics, banner management,
  homepage content management and SEO settings.

Verified: a category promotion (15% on مشويات) applied itself to a storefront order
(66.00 on 440.00) and the cashier's collection kept that single discount; a BOGO
(2+1 on كفتة) gave 185.00 on three units; a combo order deducted its components'
ingredients. Test rows removed, trial balance back to 93,591.37 = 93,591.37.

## Phase 10 — campaigns, content and SEO (slice H, part 2; section 18 closed)

- Campaign scheduling: the daily cron now queues every campaign whose `scheduled_at`
  has passed (`status = 'scheduled'`), through the same `queueCampaignById` the button
  uses. Verified: a scheduled in-app campaign fired from the cron, reached 11
  recipients and published its offer to the site.
- Campaign analytics: `GET /api/crm/campaigns` returns recipients, sends, pending
  sends, notifications written, the linked coupon with its redemptions and value, and
  the linked promotion with its uses. No dedicated analytics screen yet.
- Banners: `banners` table plus `GET/POST /api/site/banners` and a public
  `/api/public/banners`; the storefront renders top banners above the menu.
- Homepage content: restaurant name, hero title and subtitle, about text, phone,
  address and hours are edited in الموقع والمحتوى and served through
  `/api/public/settings`; the built-in copy stays as the fallback.
- SEO: title, description, keywords and share image are applied on page load (the site
  is a client-side app), and the API serves `/sitemap.xml` and `/robots.txt` through
  rewrites in `vercel.json`.

Section 18 is closed at 14 done and 1 partial (campaign analytics has no screen).
Phase 10 is now 56 done, 8 partial, 0 not started of 64. Test rows (banner, scheduled
campaign, sends, notifications, the copy I wrote while testing) were removed and the
trial balance stayed 93,591.37 = 93,591.37.

## Phase 11 — AI intelligence (slice A; section 20 closed)

Section 20 is closed at 20 done, 0 partial. Everything reads live data; nothing here is
a mock. New endpoints under `/api/insights` (all `reports.read`; applying a promotion
idea needs `menu.write`) and a new screen ذكاء الأعمال wired to all of them.

- Forecast (`/insights/forecast`): each weekday's average revenue and orders over the
  last 8 weeks, multiplied by the trend of the last two weeks, with a low/high band
  (standard deviation, or 25% when a weekday has fewer than three samples) and a
  confidence note. It is deliberately statistical: her 99 paid orders sit on 7 calendar
  days, so a learned model would only look precise.
- Ingredient demand (`/insights/ingredients`): item daily sales x recipe quantities x 7
  days, per ingredient, in its own unit; days of cover, عاجل under 3 days, فائض over
  21, and a suggested order of demand x 1.2 minus stock. The app recommends; the
  purchase order is still raised in الموردين والمشتريات.
- Menu (`/insights/menu`): units, revenue, share and trend (last 30 days against the
  30 before) and margin from the real recipe cost. An item with no recipe shows
  بدون وصفة and is excluded from the margin ranking instead of reading 100%.
- Customers (`/insights/customers`, `/insights/recommend`): counts, repeat rate,
  segments, top spenders, and per-customer favourites plus popular dishes not tried.
- Promotion ideas (`/insights/promotion-ideas`): slowest dish, quietest hour, overstock
  with a dish that uses it; POST creates the promotion. Verified by creating one and
  then deleting it.
- Peak hours and staffing (`/insights/peak-hours`, `/insights/staffing`): hourly and
  weekday curves, and a per-hour staffing plan from the forecast (one person per 8
  orders). Recommendations only; it does not write shifts.
- Waste (`/insights/waste`): ingredients with over 21 days of cover and the cash tied
  up, plus the slowest items.
- Nightly summary: the daily cron writes the closed day's summary (revenue, orders,
  average ticket, same-weekday comparison, best sellers, waste cost, low stock, open
  orders) into `business_summaries`; the screen lists the stored ones.
- Assistant (`POST /insights/ask`): free-text Arabic questions answered from live data
  with the numbers it used. It handles the five spec questions (best sellers this
  month, highest margin, what to restock, best revenue days, why sales moved) and says
  plainly when there is no previous week to compare instead of inventing a cause.

Verified in a clean browser session on the live host: overview, forecast, stock, menu,
customers, peak/staffing and ask all render real numbers, and the ask box answered a
restock question end to end. Section 20: 20 done. Phase 11 overall: 20 done of 50.

## Phase 11 — multi-branch (slice B; section 22 mostly closed)

Section 22 is 11 done, 2 partial. Branch stock already existed from phase 7; this slice
adds the management layer around it and routes tax, menu and pricing through the branch.

- Branches (`GET/POST /api/branches`, `PATCH /api/branches/:id`): profile, code, phone,
  address, city, timezone, tax and service rate, active flag, plus 30-day revenue,
  stock value, team size and low-stock count per branch. A new branch is seeded with the
  full menu at standard prices and the main branch's hours.
- Per-branch menu and pricing (`branch_menu_items`): availability and `price_override`,
  applied in `/api/bootstrap` for the signed-in person's branch (the base price is kept
  as `base_price`). A dish can now be sold in one branch and not another, at its own price.
- Branch tax and service (`branchRates`): payment, storefront orders and delivery fee
  recalculation all read the branch's rates. Verified with the main branch at 10% tax:
  45.00 + 5.40 service charged 5.04 tax on a real paid order, then the branch went back
  to 14% and the test order and its journal entry were deleted.
- Hours (`branch_hours`), managers (`users.branch_id`), staff and stock per branch, and
  delivery zones per branch (shown, not yet enforced on dispatch).
- Transfers now check the sending branch's balance instead of the org total.
- Comparison report (`/api/branches/compare`): orders, revenue, average ticket,
  discounts, stock value and share per branch, with bars on the الفروع screen.
- Orders now carry a branch: cashier orders take the staff member's branch, storefront
  orders take the first active branch. Before this, paid orders had `branch_id` null and
  branch rates could not apply.

Still open in this section: delivery zones are not restricted to their branch when an
order is dispatched, and the reports/insights screens do not filter by branch.

Verified in a clean browser session: الفروع shows both branches with real numbers, the
menu/pricing editor lists every item with its branch price and availability, and the
comparison table renders (main 28,467.56 from 94 orders, المهندسين 0). Test rows removed;
trial balance 93,591.37 = 93,591.37; 99 paid orders untouched.

## Phase 11 — super admin (slice C; section 23 closed)

Section 23 is 17 done, 0 partial. Phase 11 overall: 48 done, 2 partial (the two section 22
gaps: delivery zones not enforced on dispatch, reports and insights not branch-filtered),
0 not started. A new إدارة المنصة screen holds the console.

- Accounts: list every restaurant account with its branches, users, orders, plan and
  subscription, rename it, or suspend it (stops its branches, marks the subscription
  suspended). One org today, but the machinery is real.
- Plans and subscriptions (`plans`, `subscriptions`): three seeded plans with price,
  branch and user limits and a feature map; a subscription with its status and renewal.
- Users: the console manages the real login accounts (the `staff` table the PIN login
  reads). Verified end to end - a created cashier could sign in and did not get the
  platform permission, and after suspension the same PIN returned 401.
- Roles and permissions: the built-in matrix is now adjustable per permission in
  `role_permission_overrides`, merged on every request before authorization runs.
  Verified: cashier cut from 13 permissions to 5 lost `menu.write`, then restored.
- Feature flags (`feature_flags`) are enforced in the API, not the UI: with
  `storefront.ordering` off a real storefront order returned 503 with the message to
  call, then it was switched back on.
- Audit viewer, system health (real DB round trip, size, counts, region, commit),
  API monitoring (`api_events`: every write and error, 10% of reads), logical snapshots
  (`system_snapshots`, with Neon's continuous point-in-time restore stated as the real
  backup), and integration status read from the environment keys that actually exist.
- `super_admin` is now a role, and the owner's manager role carries `platform.admin`
  because this is a single-restaurant install and she is the platform owner.

Verified in a clean browser session: overview with real totals and the current plan, the
users table with the real accounts, and the health panel (DB connected, 6 ms, 15 MB,
region iad1, last snapshot 3:53). Test user, role overrides and flag changes cleaned up;
trial balance 93,591.37 = 93,591.37; 99 paid orders untouched.

## Phase 12 — testing, deployment, docs, security audit (7 December 2026, ~4:20 AM EET)

Section 29 (testing and QA) is 24 done, 3 blocked. Section 30 (deployment and DevOps) is
15 done, 4 partial. Section 31 (final execution rules) is applied. Section 33: 44 security
items re-verified and marked, the rest left honest.

- The suite is `scripts/qa-suite.mjs` (`npm run qa`). It runs against the live host and her
  real database, writes its own data, asserts both the HTTP response and the database row,
  then removes everything it created and restores stock. Two consecutive runs leave the
  database byte-for-byte where it started: trial balance 93,591.37 = 93,591.37, 102 orders
  (99 paid), no leftover staff, drivers, deliveries or refunds, no negative stock, no drift.
- Result of the last run: 24 passed, 0 failed, 3 blocked, 129 checks. Report in
  `docs/qa-last-run.json`, plan and coverage in `docs/QA.md`.
- Blocked, and recorded as blocked rather than done: reservations (s29-17, s29-26 - the
  reservations module from section 7 is not built at all, so there is nothing to test) and
  offline POS (s29-28 - no service worker, no queued writes).

Four real bugs the suite found and that are now fixed:

1. `order_status_history` was never written. `recordStatus()` passed a staff id into
   `changed_by`, which references `users(id)`, so every insert failed its foreign key and
   the error was swallowed by an empty catch. The actor is now resolved to a user (or null)
   and the write is asserted by the suite.
2. Two simultaneous payments on one order both succeeded, taking money twice. Payment is
   now claimed with one conditional `update ... where status <> 'paid' returning id`; the
   loser gets 400. Proven by firing two payments in parallel.
3. A driver could not move their own delivery: `/delivery/:id/status` needed `orders.write`
   and the driver role has only `orders.read`, so every pickup and delivery was a 403. The
   route now allows a driver through to the handler, which still refuses any run that is
   not theirs (403, tested).
4. A delivery zone from another branch could be attached to an order. Zone and order
   branch are now compared on dispatch, and zones can be created per branch.

Also corrected: the storefront charged tax on net + service while the POS charged tax on
net + service + delivery fee; the site now includes the delivery fee, so both paths agree.

Deployment and docs (section 30):

- `Dockerfile` + `docker-compose.yml` + `server.mjs`: one image that serves the built SPA
  and passes `/api/*` to the same API function, non-root, health-checked. Written and
  committed; **not built here** because this host has no Docker, so it stays partial.
- `.github/workflows/ci.yml`: type-check and build on every push and PR, plus the QA suite
  when the repo variable `QA_ENABLED` is true and `QA_DATABASE_URL` is set. **Written but
  not pushed:** the GitHub token has no `workflow` scope, so GitHub rejects any commit that
  touches `.github/workflows`. It sits in the working tree until a push with that scope.
- Security headers live in `vercel.json` (CSP, HSTS, X-Frame-Options DENY, nosniff,
  Referrer-Policy, Permissions-Policy). Verified on the live response, and both the POS and
  the storefront were loaded in a clean browser afterwards to prove the CSP broke nothing.
- `docs/API.md` (227 routes) and `docs/DATABASE.md` (100 tables) are generated from the code
  and the live schema by `npm run docs`, so they cannot drift silently.
- `docs/ARCHITECTURE.md`, `docs/DEPLOY.md`, `docs/INSTALL.md`, `docs/RECOVERY.md`,
  `docs/QA.md`; README updated with the test and documentation commands.
- `npm run backup` writes a logical snapshot of all 100 tables (2,779 rows, 46 KB gzipped)
  to `backups/`; Neon's point-in-time restore remains the primary recovery path.
- A 500 no longer returns the internal error message to the caller; the detail goes to the
  log only.
- `npm audit` on production dependencies: 0 vulnerabilities.

Security audit (section 33): 44 items now carry evidence from executed tests rather than a
checklist - RBAC per role, token forgery and expiry, rate limits, validation, parameter
tampering, refund permissions, audit fields, IDOR on deliveries, payment concurrency.
What is still missing is stated in `SECURITY.md` without softening: MFA/OTP/password reset,
session revocation, login notifications, tenant isolation, SAST/DAST, and any third-party
security review.

## Section 7 — reservations, built after Phase 12 (7 December 2026, 4:30 AM EET)

The flag `storefront.reservations` was switched off first, because it was advertising a
module that did not exist. The storefront had no reservation UI at all, so nothing was
being offered - but the console claimed otherwise.

Then section 7 was built properly: 17 done, 6 partial, 0 not started.

- Database (`db/schema-v13.sql`): the reservations table gained a public code, an end
  time, VIP, deposit, zone preference, reminder time, seated time and cancel reason; a
  `reservation_events` trail; and `reservations_no_double_booking`, a GiST exclusion
  constraint on (table, time range) for pending/confirmed/seated bookings. Double
  booking is now impossible from any code path, not just from the booking screen.
- API: `GET /api/public/reservations/availability` (real half-hour slots from branch
  hours and live bookings), `POST /api/public/reservations` (guest booking, rate
  limited, flag-gated, 409 with a waiting-list offer when the floor is full),
  `GET /api/public/reservations/:code?phone=` (guest lookup), and the desk side:
  list with a day summary, floor plan, waiting list, create, and one PATCH that moves a
  booking through confirmed/seated/completed/cancelled/no-show with a transition guard.
- UI: a new الحجوزات screen in the POS (stats, date, booking list with actions, floor
  plan by zone, waiting list, new-booking dialog that shows free tables per slot), and a
  "احجز طاولتك" section on the site that disappears entirely when the flag is off.
- Verified in a clean browser: the site shows 23 real time slots for the chosen day and
  a slot can be selected; the POS الحجوزات screen renders the floor with its zones.
- Tests: s29-17 and s29-26 now pass. The suite books from the site, refuses a time
  outside hours and a zero party, looks the booking up by code and phone, refuses a
  wrong phone, confirms, seats (table goes occupied), completes (table goes free),
  refuses a backwards transition, seats a walk-in from the waiting list, and fires two
  simultaneous bookings at one table to prove exactly one wins. Section 29 is now
  26 passed, 0 failed, 1 blocked (offline POS).
- Partial and labelled as such: table preferences are not in the site form, parties
  larger than one table are refused rather than joined, private events have no package,
  deposits are recorded but not charged (no gateway), and reminders have a timestamp but
  no sender.
- The flag is back on, now that the feature behind it exists.

## Phase 3 slice A — the public restaurant website (13 December 2026)

Section 3 is built: 51 items, 47 done and 4 partial, all recorded in
`docs/ledger-status.json` and `docs/PHASES.md`.

- Database (`db/schema-v14.sql`, applied to the live database): menu_items gained
  dietary tags, ingredients, calories/protein/carbs/fat, featured/seasonal/chef-pick
  and sold-out; order_items gained the chosen size and add-ons; new tables
  `site_chefs`, `site_gallery`, `site_articles`, `site_messages`,
  `newsletter_subscribers`. Sizes reuse `product_variants`, add-ons reuse
  `modifier_groups`/`modifiers`, allergens reuse `allergens`/`product_allergens`.
- API: `GET /public/site` (story, chefs, gallery, journal, hours),
  `GET /public/articles/:slug`, `GET /public/reviews` (published, with average),
  `POST /public/contact`, `POST /public/newsletter`; `GET /public/menu` now returns
  tags, allergens, nutrition, sizes, add-on groups and real sales counts;
  `POST /public/orders` prices every line from the database (base + size + add-ons)
  and stores the choice on `order_items`. Admin: CRUD for chefs, gallery, articles,
  messages and the newsletter list, plus `PUT /menu/items/:id/options`.
- Site: cinematic video hero with an animated headline, featured dishes, best
  sellers, offers, the full menu with search/dietary filters/sort, an item sheet for
  sizes and add-ons, a cart that survives a reload, story and timeline, mission,
  vision, philosophy, sourcing, chefs, gallery with a lightbox, guest reviews, the
  journal with article pages, hours, map, contact form, newsletter, reservations,
  order tracking and the new footer.
- SEO: per-page title/description/OG tags, Restaurant JSON-LD, and a sitemap that
  lists every article. The CSP gained `frame-src` for the map embed.
- Media: eight generated photos and a 10-second looping hero video in `public/media`.
- Seeded by `scripts/seed-site.mjs` (idempotent): site copy, branch hours, menu
  details, allergens, sizes, add-on groups, three chefs, eight gallery images, four
  articles and four demo reviews.
- Verified on the live site in a browser: hero, featured row, menu filters, the item
  sheet (required doneness group blocks adding until chosen), sections and footer.
- Partial and labelled: the newsletter stores addresses but nothing sends mail; the
  contact form stores messages in the console; social links are placeholder handles;
  the video gallery is the hero clip only.

Next: section 4 (the customer portal) — accounts, addresses, favourites, order and
reservation history, loyalty, coupons, notifications, complaints.

## Phase 4 — ordering, checkout and tracking (13 December 2026)

- `GET /api/public/checkout-options`: delivery zones with fee and minimum, plus the
  next two days of half-hour pickup/delivery slots computed from branch hours.
- `POST /api/public/orders` now accepts `scheduled_for` (validated: at least 15
  minutes ahead, inside branch hours, at most a week ahead) and `zone_id` (fee and
  minimum order come from the zone), and links the order to the signed-in customer.
- Storefront checkout: delivery zone picker with its fee and minimum, saved
  addresses from the customer account, and a schedule picker (في أقرب وقت or a
  real slot).
- Verified against the live database: options return 3 zones and 34 slots; a past
  time and a date a month out are both refused with Arabic messages; a real slot
  creates ORD-1193 with its scheduled time (test order deleted afterwards).

## Phase 4 follow-up — gift cards and points at checkout (13 December 2026)

- The storefront takes a gift card code and, for a signed-in customer, spends loyalty
  points. Both are priced on the server: the tier's redeem rate caps the points, the
  card balance caps the card, and neither can exceed the bill.
- A gift card is a payment, not a discount: the order keeps its full total, records
  `gift_card_amount` and a captured `gift_card` payment row, and the counter collects
  only the difference. The pay route carries that amount forward instead of charging
  it twice, and it no longer loses the card when it recomputes the total.
- Verified end to end against the live database: a 220 EGP order with a 150 card and
  200 points stored total 268.13 with discount 10, points 200, gift 150; paying it at
  the counter recorded gift 150 + cash 118.13 and the card and points were spent once
  (test customer, card and order deleted afterwards).

## Phase 5 — the waiter app (section 10, 14 December 2026)

- `db/schema-v16.sql`: a table now records the waiter responsible for it
  (`dining_tables.waiter_id`, `status_changed_at`) and the floor has its own call
  queue (`service_requests`: assistance, cleaning, bill, with who raised it, who
  acknowledged it and when it was answered).
- `GET /api/waiter/floor` is one read for the whole floor: every table with its
  live order, line count, running bill (subtotal plus the branch's service and tax,
  since an open order is only priced when it is paid), its waiter, and the calls
  still waiting for an answer.
- `PATCH /api/tables/:id` now accepts only the six floor states and records the
  change; it also carries the waiter assignment.
- `POST /api/tables/:id/transfer` moves an open order, its items and its bill to a
  free table and frees the one it left.
- `POST /api/service-requests` raises a call from the floor; a cleaning call puts
  the table in cleaning, a bill call puts it in waiting for payment, and answering
  the cleaning call frees the table. `PATCH /api/service-requests/:id` acknowledges
  or closes it.
- Order status changes now carry the table with them: preparing or ready means
  waiting for food, served means waiting for payment.
- New screen `الويتر` (`src/pages/Waiter.tsx`, permission `tables.write`): floor by
  zone, six statuses, my tables filter, a call banner the desk answers, and a table
  sheet that opens an order, adds dishes, sends it to the kitchen, asks for the
  bill or cleaning, takes the table for the signed-in waiter, and transfers it.
- Verified against the live database through the real handler: floor returns 12
  tables and 3 staff; an unknown status is refused (400); a bill call puts the table
  in waiting_payment with one open request; ack and done both work; a two-dish
  order opens on a table, transfers to another table, goes to preparing and the
  table follows to waiting_food; cancelling frees the table. Every test row was
  deleted afterwards and all twelve tables are back to free.

## Phase 5 follow-up — one bill, two tables; one bill, two parties (14 December 2026)

- `POST /api/tables/:id/merge` moves another table's lines onto this bill, recomputes
  the subtotal and frees the table they came from. The emptied order is closed
  without touching stock, because the dishes never left the restaurant.
- `POST /api/orders/:id/split` moves chosen lines to a new order on the same table so
  each party settles its own bill. Refuses to move every line, so the original order
  is never left empty.
- The waiter sheet carries both: قسّم الحساب lists the order's lines with the running
  total of what is ticked, and دمج طاولة picks another table that has an open order.
- Verified against the live database: merging two tables left the target with both
  lines and a 220.00 subtotal, closed the source order and freed its table; splitting
  a two-line order moved one line into a new order (left 1, new 1) and refused to
  move all of them. Every test order cancelled and both tables reset to متاحة.

## Phase 5 follow-up — the cash drawer (14 December 2026)

- `db/schema-v17.sql`: one row per shift (`cash_shifts`) with the float it opened
  with, who opened it, the counted cash, the expected cash and the difference.
- `GET /api/cash/shift` returns the open shift with its live takings (captured cash
  payments since it opened, less cash refunds), the expected drawer and the last 20
  shifts. `POST /api/cash/shift/open` refuses a second open shift; `POST
  /api/cash/shift/:id/close` works out the expected cash, records the counted cash
  and the difference, and refuses to close twice. Both are audited.
- Verified against the live database: a shift opened with a 500.00 float, a second
  open was refused, the summary showed the expected 500.00, closing with 520.00
  counted recorded a +20.00 difference, and closing again was refused. The test
  shift row was deleted afterwards.
- Still to come: the drawer panel on the cashier screen, so the cashier opens and
  closes the shift without the API. Until that ships, rows s8-24 to s8-26 stay
  partial in the ledger.

- The cashier screen now carries the drawer: a strip at the top says whether a shift
  is open, shows the float, the cash taken and the expected drawer, and opens the
  close dialog with the counted cash prefilled from the expected figure. With no
  shift open the strip offers فتح وردية with the float field. A difference on close
  is reported to the cashier straight away.

## Phase 5 follow-up — paying a bill in more than one go (14 December 2026)

- `db/schema-v18.sql`: `orders.amount_paid` records how much of the bill has actually
  been taken, so an order can stay open after part of it is paid.
- `POST /api/orders/:id/pay` accepts `amount`: below what is left, it records a payment
  row for that amount, keeps the order open and returns what is still owed. The final
  payment records only the remainder, so the money is never counted twice. Gift cards
  and points are refused on a part payment and belong to the last one.
- Cashier pay screen: المدفوع الآن takes part of the bill and reports what is left
  instead of printing a receipt. The orders screen collects only the outstanding
  amount and says so.
- Verified against the live database: a 561.79 order took 100.00 then 50.00 in two
  payments (remaining 461.79 then 411.79), a gift card on a part payment was refused,
  the final payment closed the order with amount_paid 561.79 and a second pay was
  refused. The test order, its payments and its accounting entries were deleted.

## Phase 6 — the realtime channel, the notification centre and allergens (14 December 2026)

- `db/schema-v19.sql`: `realtime_events` (topic + payload per change), and the staff
  side of `notifications` (`staff_id`, `link`, `dedupe_key`, `branch_id`). Applied to
  the live database.
- Push instead of polling: `GET /api/realtime/poll?since=&topics=` holds the request
  for up to 20 s and answers the moment a matching event lands, so a change reaches a
  screen in about a second. The kitchen board keeps a 30 s poll only as a fallback for
  a dropped connection. Every mutation that another screen cares about writes an event:
  orders (created, status, paid, payment refused, items added), kitchen (item status,
  priority), tables (status, transfer, merge), reservations (created, status), delivery
  (assigned, picked up, delivered, failed), stock (adjust, received) and feedback.
- Notification centre in the header: unread badge, last 40 notes, mark all read, and
  browser notifications behind a switch. One row per staff member, so each keeps their
  own count. Notes fire on: new order (kitchen, cashier, manager), order ready (cashier,
  waiter, customer), payment success (manager, customer), refused payment (cashier,
  manager), low stock once a day per ingredient (manager), goods received (manager),
  new booking and its confirmation (front desk, customer), review or complaint
  (manager), delivery failure (manager, customer).
- The daily cron now also sends tomorrow's shift reminders (each employee with a login,
  plus a manager digest), the day-before booking reminder (stamped on `reminder_at`, so
  a retried run cannot repeat it) and prunes realtime events older than two days.
- Allergens are editable on the dish (menu screen), stored in `product_allergens`, and
  already surfaced on the kitchen card and the site.
- Deferred and recorded as such in the ledger: email, SMS and mobile push, because none
  of them has a provider she can use without a domain, a paid plan or an app.
- Verified against the live database through the real handlers (`scripts/check-realtime.mjs`,
  18 checks): a held poll answered 3.5 s after it was opened with the new order in it,
  the new-order note reached four staff rows, the board showed the order, ready wrote two
  notes, mark-all-read cleared the badge, an allergen was saved on a dish and put back.
  The test order, its items, payments, movements, notes and events were deleted and the
  ingredient quantities restored to the hundredth.
