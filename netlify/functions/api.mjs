import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

export const config = { path: '/api/*' };

const DB_URL = () => process.env.TAWLA_DATABASE_URL || process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || null;
let _sql = null;
const db = () => {
  if (!_sql) {
    const url = DB_URL();
    if (!url) throw new Error('DATABASE_URL not configured');
    _sql = neon(url);
  }
  return _sql;
};
const SECRET = process.env.AUTH_SECRET || 'tawla-demo-secret';
const TZ = 'Africa/Cairo';


// ---------------------------------------------------------------- access control
// Role -> permission keys. The database mirrors this in roles/permissions; this
// table is the enforcement point for every API route (spec section 24, RBAC).
const ROLE_PERMISSIONS = {
  manager: [
    'orders.read', 'orders.write', 'orders.cancel', 'menu.read', 'menu.write',
    'tables.read', 'tables.write', 'stock.read', 'stock.write', 'stock.movements',
    'reports.read', 'staff.read', 'staff.write', 'settings.read', 'settings.write',
    'finance.read', 'finance.write', 'kitchen.read', 'kitchen.write',
    'purchasing.request', 'purchasing.approve', 'customers.read', 'customers.write',
    'hr.self', 'platform.admin',
  ],
  cashier: [
    'orders.read', 'orders.write', 'orders.cancel', 'menu.read',
    'tables.read', 'tables.write', 'stock.read', 'settings.read',
    'kitchen.read', 'kitchen.write', 'purchasing.request', 'customers.read', 'customers.write',
  ],
  waiter: [
    'orders.read', 'orders.write', 'menu.read', 'tables.read', 'tables.write',
    'stock.read', 'settings.read', 'kitchen.read', 'customers.read',
  ],
  kitchen: [
    'orders.read', 'menu.read', 'stock.read', 'settings.read',
    'kitchen.read', 'kitchen.write', 'purchasing.request',
  ],
  accountant: [
    'orders.read', 'reports.read', 'finance.read', 'settings.read', 'customers.read',
  ],
  driver: [
    'orders.read', 'settings.read',
  ],
  // The platform owner: every restaurant permission plus the platform console.
  super_admin: [
    'orders.read', 'orders.write', 'orders.cancel', 'menu.read', 'menu.write',
    'tables.read', 'tables.write', 'stock.read', 'stock.write', 'stock.movements',
    'reports.read', 'staff.read', 'staff.write', 'settings.read', 'settings.write',
    'finance.read', 'finance.write', 'kitchen.read', 'kitchen.write',
    'purchasing.request', 'purchasing.approve', 'customers.read', 'customers.write',
    'hr.self', 'platform.admin',
  ],
};

// Role permissions are the constant above, adjusted by role_permission_overrides,
// which the platform console writes. Loaded once per request.
let PERM_OVERRIDES = new Map();
async function loadPermOverrides() {
  try {
    const rows = await db()`select role, permission, allowed from role_permission_overrides`;
    const next = new Map();
    for (const r of rows) {
      if (!next.has(r.role)) next.set(r.role, new Map());
      next.get(r.role).set(r.permission, r.allowed);
    }
    PERM_OVERRIDES = next;
  } catch { PERM_OVERRIDES = new Map(); }
}

function permissionsOf(role) {
  const base = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.cashier;
  const over = PERM_OVERRIDES.get(role);
  if (!over || over.size === 0) return base;
  const out = new Set(base);
  for (const [perm, allowed] of over) {
    if (allowed) out.add(perm); else out.delete(perm);
  }
  return [...out];
}

/** Which permission a route needs. Unknown routes fall back to a safe default. */
function permissionFor(path, method) {
  if (path === '/bootstrap') return 'orders.read';
  if (path.startsWith('/reports')) return 'reports.read';
  // AI analytics reads the same numbers as reports; nothing here writes.
  if (path === '/insights/promotion-ideas' && method !== 'GET') return 'menu.write';
  if (path.startsWith('/insights')) return 'reports.read';
  // Branch comparison is a report; managing branches is settings.
  if (path === '/branches/compare') return 'reports.read';
  if (path.startsWith('/branches')) return method === 'GET' ? 'settings.read' : 'settings.write';
  // The super admin console is its own permission, held by the platform owner.
  if (path.startsWith('/platform')) return 'platform.admin';
  if (path.startsWith('/crm')) return method === 'GET' ? 'customers.read' : 'customers.write';
  if (path === '/staff' || path.startsWith('/staff/')) {
    return method === 'GET' ? 'staff.read' : 'staff.write';
  }
  // Clocking yourself in or out and taking a break is open to any signed-in person;
  // the handler limits it to their own employee record. Managing other people's
  // attendance still needs staff.write.
  if (/^\/hr\/attendance\/(clock-in|clock-out|absent)$/.test(path) || /^\/hr\/attendance\/\d+\/break$/.test(path)) {
    return 'hr.self';
  }
  // HR records, documents and attendance sit with the staff permission pair.
  if (path.startsWith('/hr')) return method === 'GET' ? 'staff.read' : 'staff.write';
  if (path.startsWith('/finance')) return method === 'GET' ? 'finance.read' : 'finance.write';
  if (path === '/settings') return method === 'GET' ? 'settings.read' : 'settings.write';
  if (path.startsWith('/menu')) return method === 'GET' ? 'menu.read' : 'menu.write';
  if (path === '/stock/movements') return 'stock.movements';
  if (path.startsWith('/stock')) return method === 'GET' ? 'stock.read' : 'stock.write';
  if (path.startsWith('/reservations')) return method === 'GET' ? 'tables.read' : 'tables.write';
  // The waiter app is the floor: it rides on the same permission pair as the tables.
  if (path.startsWith('/waiter')) return method === 'GET' ? 'tables.read' : 'tables.write';
  if (path.startsWith('/service-requests')) return method === 'GET' ? 'tables.read' : 'tables.write';
  // The cash drawer belongs to whoever is taking money: the till pair, not finance.
  if (path.startsWith('/cash')) return method === 'GET' ? 'orders.read' : 'orders.write';
  if (path.startsWith('/tables')) return method === 'GET' ? 'tables.read' : 'tables.write';
  if (path === '/delivery/mine') return 'orders.read';
  if (/^\/delivery\/\d+\/status$/.test(path)) return 'orders.read';
  if (path.startsWith('/delivery')) return method === 'GET' ? 'orders.read' : 'orders.write';
  // Loyalty, coupons and gift cards are the customer-facing money side of the CRM.
  // Storefront banners, copy and SEO are content, not money: settings.write covers them.
  if (path.startsWith('/site')) return method === 'GET' ? 'settings.read' : 'settings.write';
  // Promotions and combos change prices, so they sit with the menu permission pair.
  if (path.startsWith('/promotions') || path.startsWith('/combos')) {
    return method === 'GET' ? 'menu.read' : 'menu.write';
  }
  if (path.startsWith('/loyalty') || path.startsWith('/coupons') || path.startsWith('/gift-cards')) {
    if (path === '/coupons/validate') return 'orders.write';
    return method === 'GET' ? 'customers.read' : 'customers.write';
  }
  if (path.startsWith('/orders')) {
    if (/\/cancel$/.test(path)) return 'orders.cancel';
    return method === 'GET' ? 'orders.read' : 'orders.write';
  }
  // The kitchen board is its own permission pair, so a cook can move orders
  // through preparation without being able to create, discount or cancel them.
  if (path.startsWith('/kitchen')) return method === 'GET' ? 'kitchen.read' : 'kitchen.write';
  // A purchase request is raised by staff and decided by a manager, so it carries
  // its own permission pair instead of riding on stock.write.
  if (path.startsWith('/purchases/requests')) {
    if (method === 'GET') return 'stock.read';
    if (/\/(decide|order)$/.test(path)) return 'purchasing.approve';
    return 'purchasing.request';
  }
  // Supplier invoices and the payments against them are finance documents.
  if (path.startsWith('/suppliers/invoices')) {
    return method === 'GET' ? 'finance.read' : 'finance.write';
  }
  if (path.startsWith('/supplier-products')) {
    return method === 'GET' ? 'stock.read' : 'stock.write';
  }
  // Suppliers, purchasing and waste are stock-side money flows: reading is open to
  // anyone who can see stock, writing is the manager's stock.write.
  if (path.startsWith('/suppliers') || path.startsWith('/purchases') || path === '/waste') {
    return method === 'GET' ? 'stock.read' : 'stock.write';
  }
  // The realtime channel and a person's own notifications are part of reading orders:
  // every role that can see the floor can see what happened on it.
  if (path.startsWith('/realtime') || path.startsWith('/notifications')) return 'orders.read';
  return 'settings.write';
}

function can(role, permission) {
  return permissionsOf(role).includes(permission);
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const num = (v, d = 0) => {
  // A missing or empty value must fall back to the stated default, not to zero:
  // Number(null) is 0, which silently turned an absent ?limit= into "limit 0".
  if (v === null || v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac !== expect) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (payload.exp && payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}


// ---------------------------------------------------------------- credentials
// PINs are stored as scrypt hashes: scrypt$<salt>$<hash>. Plain-text PINs from
// the v1 table are accepted once and upgraded in place, never written back.
const hashPin = (pin, salt = crypto.randomBytes(16).toString('hex')) =>
  `scrypt$${salt}$${crypto.scryptSync(String(pin), salt, 64).toString('hex')}`;

function pinMatches(pin, stored) {
  if (!stored || !String(stored).startsWith('scrypt$')) return false;
  const [, salt, hash] = String(stored).split('$');
  if (!salt || !hash) return false;
  const got = crypto.scryptSync(String(pin), salt, 64);
  const want = Buffer.from(hash, 'hex');
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
  req.headers.get('x-real-ip') ||
  'unknown';

/** Audit trail (spec section 33.12). Never throws: logging must not break a request. */
async function audit(req, action, fields = {}) {
  try {
    const ip = clientIp(req);
    const ua = (req.headers.get('user-agent') || '').slice(0, 300);
    await db()`insert into audit_logs (actor_user_id, actor_kind, action, entity, entity_id, ip, user_agent, meta)
      values (${fields.actor ?? null}, ${fields.actorKind || 'user'}, ${action}, ${fields.entity || null},
              ${fields.entityId ? String(fields.entityId) : null}, ${ip}, ${ua}, ${JSON.stringify(fields.meta || {})}::jsonb)`;
  } catch {}
}

function orderCode(id) {
  return 'ORD-' + String(1000 + Number(id));
}

async function getSettings() {
  const rows = await db()`select key, value from settings`;
  const out = { restaurant_name: 'مطعم الطاولة', service_rate: '12', tax_rate: '14', currency: 'ج.م' };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

// Prices a storefront cart from the database: base price + chosen size + add-ons.
// Only ids are read from the request; every price comes from a row.
async function pricePublicCart(lines) {
  const ids = [...new Set(lines.map((l) => num(l.item_id)).filter(Boolean))];
  if (!ids.length) return { error: 'أضف صنفاً واحداً على الأقل' };
  const menu = await db()`select id, name, price, category_id, active, sold_out from menu_items
    where id = any(${ids}::int[]) and deleted_at is null`;
  if (menu.length !== ids.length) return { error: 'أحد الأصناف غير متاح' };
  const byId = new Map(menu.map((m) => [Number(m.id), m]));
  if (menu.some((m) => m.active === false)) return { error: 'أحد الأصناف غير متاح' };
  if (menu.some((m) => m.sold_out === true)) return { error: 'أحد الأصناف خلص النهارده' };
  const variantIds = [...new Set(lines.map((l) => num(l.variant_id)).filter(Boolean))];
  const modIds = [...new Set(lines.flatMap((l) => (Array.isArray(l.modifiers) ? l.modifiers.map(num) : [])).filter(Boolean))];
  const variants = variantIds.length
    ? await db()`select id, product_id, name, price_delta from product_variants where id = any(${variantIds}::int[]) and active = true`
    : [];
  const mods = modIds.length
    ? await db()`select m.id, m.group_id, m.name, m.price_delta, g.name as group_name, pg.product_id
        from modifiers m join modifier_groups g on g.id = m.group_id
        join product_modifier_groups pg on pg.group_id = g.id
        where m.id = any(${modIds}::int[]) and m.active = true`
    : [];
  const vById = new Map(variants.map((v) => [Number(v.id), v]));
  const mById = new Map(mods.map((m) => [Number(m.id), m]));
  const out = [];
  for (const l of lines) {
    const m = byId.get(num(l.item_id));
    if (!m) return { error: 'أحد الأصناف غير متاح' };
    const qty = Math.max(1, Math.min(20, num(l.qty, 1)));
    let unit = Number(m.price);
    let variantName = null;
    const addons = [];
    if (l.variant_id) {
      const v = vById.get(num(l.variant_id));
      if (!v || Number(v.product_id) !== Number(m.id)) return { error: 'الحجم المختار غير متاح' };
      unit += Number(v.price_delta);
      variantName = v.name;
    }
    for (const id of (Array.isArray(l.modifiers) ? l.modifiers : [])) {
      const md = mById.get(num(id));
      if (!md || Number(md.product_id) !== Number(m.id)) return { error: 'الإضافة المختارة غير متاحة' };
      if (addons.some((a) => a.group === md.group_name)) return { error: 'اختر إضافة واحدة من كل نوع' };
      unit += Number(md.price_delta);
      addons.push({ group: md.group_name, name: md.name, price: Number(md.price_delta) });
    }
    out.push({ item: m, qty, unit: Math.round(unit * 100) / 100, variant_name: variantName, addons });
  }
  return { lines: out };
}

// The token carries a staff id, but the accounting tables reference users. The
// two rows are linked by name at login, so resolve the users row once per call.
async function userIdOf(auth) {
  if (!auth) return null;
  const [u] = await db()`select id from users where name = ${auth.name} and deleted_at is null order by id limit 1`;
  return u ? Number(u.id) : null;
}

// The employee record behind the signed-in login, so a cashier or cook can clock
// themselves in without staff.write.
async function myEmployeeId(auth) {
  if (!auth) return null;
  const [e] = await db()`select e.id from employees e
    join users u on u.id = e.user_id
    where u.name = ${auth.name} and e.deleted_at is null order by e.id limit 1`;
  return e ? Number(e.id) : null;
}

// ---------------------------------------------------------------- payroll
// One employee's pay for a run: base, overtime, bonuses, absence and other
// deductions, net. Monthly salary is divided over 26 working days and 8 hours a
// day; a daily-paid employee earns the daily rate per attended day; an hourly
// one earns the hourly rate per worked hour.
async function payrollLine(run, employee, att, adjustments) {
  const salary = Number(employee.salary || 0);
  const period = employee.salary_period || 'month';
  const daysPresent = Number(att?.days_present || 0);
  const daysAbsent = Number(att?.days_absent || 0);
  const daysLeave = Number(att?.days_leave || 0);
  const unpaidLeave = Number(att?.unpaid_leave_days || 0);
  const hours = Number(att?.hours || 0);
  const otMinutes = Number(att?.ot_minutes || 0);
  const daily = period === 'month' ? salary / 26 : period === 'day' ? salary : salary * 8;
  const hourly = period === 'month' ? salary / (26 * 8) : period === 'day' ? salary / 8 : salary;
  const base = period === 'month' ? salary : period === 'day' ? salary * daysPresent : salary * hours;
  const overtimePay = Math.round((otMinutes / 60) * hourly * 100) / 100;
  const absenceDeduction = Math.round((daysAbsent + unpaidLeave) * daily * 100) / 100;
  const bonus = Math.round(adjustments.filter((a) => a.kind === 'bonus').reduce((s, a) => s + Number(a.amount), 0) * 100) / 100;
  const otherDeduction = Math.round(adjustments.filter((a) => a.kind === 'deduction').reduce((s, a) => s + Number(a.amount), 0) * 100) / 100;
  const gross = Math.round((base + overtimePay + bonus) * 100) / 100;
  const deductions = Math.round((absenceDeduction + otherDeduction) * 100) / 100;
  const net = Math.round((gross - deductions) * 100) / 100;
  return {
    employee_id: employee.id, base: Math.round(base * 100) / 100, overtime_pay: overtimePay, overtime_minutes: otMinutes,
    absence_deduction: absenceDeduction, bonus, other_deduction: otherDeduction,
    days_present: daysPresent, days_absent: daysAbsent, days_leave: daysLeave, hours: Math.round(hours * 100) / 100,
    gross, deductions, net,
    note: [daysLeave ? `إجازة ${daysLeave} يوم` : '', unpaidLeave ? `بدون راتب ${unpaidLeave} يوم` : ''].filter(Boolean).join(' · ') || null,
  };
}

async function payrollRecalculate(runId) {
  const [run] = await db()`select * from payroll_runs where id = ${runId}`;
  if (!run) return null;
  const employees = await db()`select e.*, coalesce(e.full_name, u.name) as name from employees e
    left join users u on u.id = e.user_id
    where e.deleted_at is null and e.status <> 'terminated' order by e.id`;
  const att = await db()`select a.employee_id,
      count(*) filter (where a.day_status in ('present', 'late'))::int as days_present,
      count(*) filter (where a.day_status = 'absent')::int as days_absent,
      count(*) filter (where a.day_status = 'leave')::int as days_leave,
      coalesce(sum(a.overtime_minutes), 0)::int as ot_minutes,
      coalesce(sum(case when a.check_out is null then 0
        else extract(epoch from (a.check_out - a.check_in)) / 3600.0 - coalesce(a.break_minutes, 0) / 60.0 end), 0) as hours
    from attendance a
    where a.work_date between ${run.period_start}::date and ${run.period_end}::date
    group by a.employee_id`;
  const unpaid = await db()`select lr.employee_id, coalesce(sum(lr.days), 0)::int as unpaid_leave_days
    from leave_requests lr
    where lr.status = 'approved' and lr.kind = 'unpaid'
      and lr.from_date <= ${run.period_end}::date and lr.to_date >= ${run.period_start}::date
    group by lr.employee_id`;
  const adjustments = await db()`select * from payroll_adjustments where run_id = ${runId}`;
  const attBy = new Map(att.map((r) => [Number(r.employee_id), r]));
  const unpaidBy = new Map(unpaid.map((r) => [Number(r.employee_id), r]));
  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;
  for (const emp of employees) {
    const a = attBy.get(Number(emp.id)) || {};
    a.unpaid_leave_days = unpaidBy.get(Number(emp.id))?.unpaid_leave_days || 0;
    const line = await payrollLine(run, emp, a, adjustments.filter((x) => Number(x.employee_id) === Number(emp.id)));
    await db()`insert into payroll_items (run_id, employee_id, base, overtime_pay, overtime_minutes, absence_deduction,
        bonus, other_deduction, days_present, days_absent, days_leave, hours, gross, deductions, net, note)
      values (${runId}, ${emp.id}, ${line.base}, ${line.overtime_pay}, ${line.overtime_minutes}, ${line.absence_deduction},
        ${line.bonus}, ${line.other_deduction}, ${line.days_present}, ${line.days_absent}, ${line.days_leave},
        ${line.hours}, ${line.gross}, ${line.deductions}, ${line.net}, ${line.note})
      on conflict (run_id, employee_id) do update set
        base = excluded.base, overtime_pay = excluded.overtime_pay, overtime_minutes = excluded.overtime_minutes,
        absence_deduction = excluded.absence_deduction, bonus = excluded.bonus, other_deduction = excluded.other_deduction,
        days_present = excluded.days_present, days_absent = excluded.days_absent, days_leave = excluded.days_leave,
        hours = excluded.hours, gross = excluded.gross, deductions = excluded.deductions, net = excluded.net, note = excluded.note`;
    totalGross += line.gross;
    totalDeductions += line.deductions;
    totalNet += line.net;
  }
  const [updated] = await db()`update payroll_runs set total_gross = ${Math.round(totalGross * 100) / 100},
      total_deductions = ${Math.round(totalDeductions * 100) / 100}, total_net = ${Math.round(totalNet * 100) / 100}
    where id = ${runId} returning *`;
  return updated;
}

// ---------------------------------------------------------------- accounting
// Every money event becomes a balanced journal entry. Posting is idempotent on
// (source, ref_type, ref_id), so re-posting a period never double-counts.
function dayOf(v) {
  if (!v) return new Date().toISOString().slice(0, 10);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

async function postEntry({ date, memo, source, refType, refId, lines, createdBy = null }) {
  const clean = lines.filter((l) => num(l.debit) || num(l.credit));
  if (!clean.length) return null;
  if (refType && refId != null) {
    const [existing] = await db()`select id from journal_entries
      where source = ${source} and ref_type = ${refType} and ref_id = ${num(refId)}`;
    if (existing) return Number(existing.id);
  }
  const [entry] = await db()`insert into journal_entries (entry_date, memo, source, ref_type, ref_id, created_by)
    values (${date}::date, ${memo || null}, ${source}, ${refType || null}, ${refId != null ? num(refId) : null}, ${createdBy})
    returning id`;
  for (const l of clean) {
    await db()`insert into journal_lines (entry_id, account_code, debit, credit, description)
      values (${entry.id}, ${l.account}, ${Math.round(num(l.debit) * 100) / 100}, ${Math.round(num(l.credit) * 100) / 100}, ${l.description || null})`;
  }
  await db()`update journal_entries set code = ${'JV-' + String(entry.id).padStart(5, '0')} where id = ${entry.id}`;
  return Number(entry.id);
}

// Recipe cost of an order at today's ingredient cost, used for the COGS line.
async function orderCost(orderId) {
  const rows = await db()`select oi.qty, coalesce(sum(r.qty * i.cost_per_unit), 0) as unit_cost
    from order_items oi
    left join recipes r on r.item_id = oi.item_id
    left join ingredients i on i.id = r.ingredient_id
    where oi.order_id = ${orderId}
    group by oi.id, oi.qty`;
  return Math.round(rows.reduce((s, r) => s + Number(r.qty) * Number(r.unit_cost || 0), 0) * 100) / 100;
}

async function postSale(orderId) {
  const [o] = await db()`select * from orders where id = ${orderId}`;
  if (!o || o.status !== 'paid') return null;
  const cash = o.payment_method === 'cash' ? '1000' : '1010';
  const total = Number(o.total);
  const discount = Number(o.discount || 0);
  const subtotal = Number(o.subtotal || 0);
  const service = Number(o.service || 0) + Number(o.delivery_fee || 0);
  const tax = Number(o.tax || 0);
  const cogs = await orderCost(orderId);
  const lines = [
    { account: cash, debit: total, description: `تحصيل ${o.code || ''}` },
    { account: '4900', debit: discount, description: 'خصم' },
    { account: '4000', credit: subtotal, description: 'مبيعات' },
    { account: '4100', credit: service, description: 'خدمة' },
    { account: '2100', credit: tax, description: 'ضريبة' },
  ];
  if (cogs > 0) {
    lines.push({ account: '5000', debit: cogs, description: 'تكلفة مبيعات' });
    lines.push({ account: '1200', credit: cogs, description: 'صرف مخزون' });
  }
  // One payment row per paid order, so payment tracking and refunds have something to
  // point at even for orders paid before this table was written.
  const [hasPay] = await db()`select id from payments where order_id = ${orderId} limit 1`;
  if (!hasPay) {
    await db()`insert into payments (order_id, method, amount, status, created_at)
      values (${orderId}, ${o.payment_method || 'cash'}, ${total}, 'captured', coalesce(${o.paid_at}::timestamptz, now()))`;
  }
  return postEntry({ date: dayOf(o.paid_at),
    memo: `طلب ${o.code || o.id}`, source: 'sale', refType: 'order', refId: orderId, lines });
}

async function postPurchaseOrder(poId) {
  const [po] = await db()`select * from purchase_orders where id = ${poId}`;
  if (!po || po.status !== 'received') return null;
  const total = Number(po.total || 0);
  if (!total) return null;
  return postEntry({ date: dayOf(po.received_at || po.ordered_at),
    memo: `شراء ${po.code || po.id}`, source: 'purchase', refType: 'purchase_order', refId: poId,
    lines: [{ account: '1200', debit: total, description: 'مخزون' }, { account: '2000', credit: total, description: 'موردون' }] });
}

async function postSupplierPayment(payId) {
  const [p] = await db()`select * from supplier_payments where id = ${payId}`;
  if (!p) return null;
  const amount = Number(p.amount || 0);
  if (!amount) return null;
  const cash = p.method === 'cash' ? '1000' : '1010';
  return postEntry({ date: dayOf(p.paid_on), memo: 'سداد مورد', source: 'payment',
    refType: 'supplier_payment', refId: payId,
    lines: [{ account: '2000', debit: amount, description: 'سداد' }, { account: cash, credit: amount, description: 'نقدية' }] });
}

async function postPayrollRun(runId) {
  const [run] = await db()`select * from payroll_runs where id = ${runId}`;
  if (!run || run.status !== 'paid') return null;
  const gross = Number(run.total_gross || 0);
  const net = Number(run.total_net || 0);
  if (!gross) return null;
  return postEntry({ date: dayOf(run.period_end), memo: 'رواتب', source: 'payroll',
    refType: 'payroll_run', refId: runId,
    lines: [
      { account: '6100', debit: gross, description: 'رواتب وأجور' },
      { account: '1000', credit: net, description: 'صرف رواتب' },
      { account: '2200', credit: Math.round((gross - net) * 100) / 100, description: 'استقطاعات مستحقة' },
    ] });
}

async function postExpenseRow(expenseId) {
  const [e] = await db()`select * from expenses where id = ${expenseId}`;
  if (!e) return null;
  const amount = Number(e.amount || 0);
  if (!amount) return null;
  const account = e.account_code
    || (await db()`select account_code from expense_categories where name = ${e.category || ''} limit 1`)[0]?.account_code
    || '6700';
  const cash = e.method === 'bank' ? '1010' : '1000';
  const entryId = await postEntry({ date: dayOf(e.spent_at), memo: e.note || e.category || 'مصروف',
    source: 'expense', refType: 'expense', refId: expenseId,
    lines: [{ account, debit: amount, description: e.category || 'مصروف' }, { account: cash, credit: amount, description: 'نقدية' }] });
  if (entryId) await db()`update expenses set account_code = ${account}, journal_entry_id = ${entryId} where id = ${expenseId}`;
  return entryId;
}

// ---------------------------------------------------------------- closing & refunds
// Opening stock has to be in the ledger or the inventory account drifts negative the
// moment cost of goods sold starts posting. One entry, posted once.
async function postOpeningBalance() {
  const [existing] = await db()`select id from journal_entries where source = 'opening' and ref_type = 'opening' limit 1`;
  if (existing) return Number(existing.id);
  const [v] = await db()`select coalesce(sum(bs.qty * i.cost_per_unit), 0) as value
    from branch_stock bs join ingredients i on i.id = bs.ingredient_id`;
  const value = Math.round(Number(v.value) * 100) / 100;
  if (value <= 0) return null;
  return postEntry({
    date: '2025-01-01', memo: 'رصيد افتتاحي للمخزون', source: 'opening', refType: 'opening', refId: 0,
    lines: [
      { account: '1200', debit: value, description: 'مخزون افتتاحي' },
      { account: '3000', credit: value, description: 'رأس المال' },
    ],
  });
}

// What the till should hold at the end of a business day, before anyone counts it.
async function closingNumbers(dateStr) {
  const day = dateStr;
  const [sales] = await db()`select
      coalesce(sum(case when payment_method = 'cash' then total else 0 end), 0) as cash_sales,
      coalesce(sum(case when payment_method = 'card' then total else 0 end), 0) as card_sales,
      coalesce(sum(case when payment_method = 'wallet' then total else 0 end), 0) as wallet_sales,
      count(*)::int as orders_count
    from orders where status = 'paid' and deleted_at is null
      and (paid_at at time zone ${TZ})::date = ${day}::date`;
  const [cash] = await db()`select coalesce(sum(jl.debit), 0) as inn, coalesce(sum(jl.credit), 0) as out
    from journal_lines jl join journal_entries je on je.id = jl.entry_id
    where jl.account_code = '1000' and je.entry_date = ${day}::date`;
  const [refunds] = await db()`select coalesce(sum(r.amount), 0) as cash_refunds
    from refunds r where r.status = 'done' and r.method = 'cash'
      and (r.created_at at time zone ${TZ})::date = ${day}::date`;
  return {
    business_date: day,
    cash_sales: Math.round(Number(sales.cash_sales) * 100) / 100,
    card_sales: Math.round(Number(sales.card_sales) * 100) / 100,
    wallet_sales: Math.round(Number(sales.wallet_sales) * 100) / 100,
    orders_count: Number(sales.orders_count),
    cash_in: Math.round(Number(cash.inn) * 100) / 100,
    cash_out: Math.round(Number(cash.out) * 100) / 100,
    cash_refunds: Math.round(Number(refunds.cash_refunds) * 100) / 100,
  };
}

// A refund reverses part of a sale proportionally: revenue, service, VAT and the stock
// it consumed all come back, so the P&L and the balance sheet stay honest.
async function postRefund(orderId, amount, reason, method, actorId) {
  const [o] = await db()`select * from orders where id = ${orderId}`;
  if (!o) return { error: 'الطلب غير موجود', status: 404 };
  if (o.status !== 'paid') return { error: 'لا يمكن استرجاع طلب غير مدفوع', status: 400 };
  const total = Number(o.total);
  const [{ refunded }] = await db()`select coalesce(sum(amount), 0) as refunded from refunds
    where order_id = ${orderId} and status = 'done'`;
  const remaining = Math.round((total - Number(refunded)) * 100) / 100;
  const value = Math.round(Math.min(Number(amount) || 0, remaining) * 100) / 100;
  if (value <= 0) return { error: 'المبلغ أكبر من المتاح للاسترجاع أو غير صالح', status: 400 };
  const pay = method === 'cash' || method === 'card' || method === 'wallet'
    ? method
    : (o.payment_method || 'cash');

  let [payment] = await db()`select * from payments where order_id = ${orderId} order by id limit 1`;
  if (!payment) {
    [payment] = await db()`insert into payments (order_id, method, amount, status, created_by, created_at)
      values (${orderId}, ${o.payment_method || 'cash'}, ${total}, 'captured', ${actorId}, coalesce(${o.paid_at}::timestamptz, now()))
      returning *`;
  }
  const [row] = await db()`insert into refunds (payment_id, order_id, amount, reason, status, created_by, method)
    values (${payment.id}, ${orderId}, ${value}, ${reason || null}, 'done', ${actorId}, ${pay}) returning *`;

  const share = total > 0 ? value / total : 0;
  const revenue = Math.round(Number(o.subtotal || 0) * share * 100) / 100;
  const service = Math.round(Number(o.service || 0) * share * 100) / 100;
  const tax = Math.round((value - revenue - service) * 100) / 100;
  const cashAccount = pay === 'cash' ? '1000' : '1010';
  const lines = [
    { account: '4000', debit: revenue, description: 'مرتجع مبيعات' },
    { account: cashAccount, credit: value, description: 'رد مبلغ' },
  ];
  if (service > 0) lines.push({ account: '4100', debit: service, description: 'مرتجع خدمة' });
  if (tax > 0) lines.push({ account: '2100', debit: tax, description: 'مرتجع ضريبة' });
  const cogs = Math.round((await orderCost(orderId)) * share * 100) / 100;
  if (cogs > 0) {
    lines.push({ account: '1200', debit: cogs, description: 'إرجاع مخزون' });
    lines.push({ account: '5000', credit: cogs, description: 'عكس تكلفة مبيعات' });
  }
  const entryId = await postEntry({
    date: dayOf(new Date()), memo: `مرتجع ${o.code || o.id}`, source: 'refund', refType: 'refund', refId: row.id, lines,
  });
  await db()`update refunds set journal_entry_id = ${entryId} where id = ${row.id}`;
  await db()`insert into financial_transactions (branch_id, kind, ref_type, ref_id, amount, direction, description)
    values (${o.branch_id || null}, 'refund', 'refund', ${row.id}, ${value}, 'out', ${`مرتجع ${o.code || o.id}`})`;
  return { refund: { ...row, journal_entry_id: entryId }, remaining: Math.round((remaining - value) * 100) / 100 };
}

// Grace periods for lateness and overtime, in one row.
async function hrSettings() {
  const [s] = await db()`select grace_minutes, overtime_grace_minutes from hr_settings where id = 1`;
  return s || { grace_minutes: 10, overtime_grace_minutes: 10 };
}

// Stock lives per branch. ingredients.qty stays the org total and is recomputed
// from branch_stock on every move, so the existing screens keep working.
/** Tax and service rates for a branch, falling back to the restaurant settings. */
async function branchRates(branchId, st) {
  if (branchId) {
    const [b] = await db()`select tax_rate, service_rate from branches where id = ${Number(branchId)}`;
    if (b) return { tax_rate: Number(b.tax_rate), service_rate: Number(b.service_rate) };
  }
  return { tax_rate: num(st && st.tax_rate, 14), service_rate: num(st && st.service_rate, 12) };
}

/** The branch a signed-in person belongs to; managers with no branch fall back to the first. */
async function myBranchId(auth) {
  const uid = await userIdOf(auth);
  const [u] = uid ? await db()`select branch_id from users where id = ${uid}` : [null];
  if (u && u.branch_id) return Number(u.branch_id);
  const [first] = await db()`select id from branches where active = true order by id limit 1`;
  return first ? Number(first.id) : null;
}

async function branchMove(ingredientId, delta, branchId = null) {
  let bId = branchId ? Number(branchId) : null;
  if (!bId) {
    const [main] = await db()`select id from branches order by id limit 1`;
    bId = Number(main.id);
  }
  await db()`insert into branch_stock (branch_id, ingredient_id, qty) values (${bId}, ${ingredientId}, ${delta})
    on conflict (branch_id, ingredient_id) do update set qty = branch_stock.qty + ${delta}, updated_at = now()`;
  await db()`update branch_stock set qty = 0 where branch_id = ${bId} and ingredient_id = ${ingredientId} and qty < 0`;
  await db()`update ingredients set qty = (select coalesce(sum(qty), 0) from branch_stock where ingredient_id = ${ingredientId}),
      updated_at = now() where id = ${ingredientId}`;
}

// FIFO: a sale draws from the batch layers, the one expiring soonest first.
// Layers with no expiry date go last, and the oldest receipt breaks ties.
async function drawFromBatches(ingredientId, qty) {
  let left = Number(qty);
  if (!(left > 0)) return;
  const layers = await db()`select id, remaining from inventory_batches
    where ingredient_id = ${ingredientId} and coalesce(remaining, 0) > 0
    order by expires_on nulls last, received_at asc, id asc`;
  for (const l of layers) {
    if (left <= 0) break;
    const take = Math.min(Number(l.remaining), left);
    await db()`update inventory_batches set remaining = coalesce(remaining, 0) - ${take} where id = ${l.id}`;
    left = Math.round((left - take) * 1000) / 1000;
  }
}

// Undoing a sale puts the quantity back on the newest layer, which is where a
// reversal of a FIFO draw belongs when the original layers are unknown.
async function returnToBatches(ingredientId, qty) {
  const back = Number(qty);
  if (!(back > 0)) return;
  const [l] = await db()`select id from inventory_batches where ingredient_id = ${ingredientId}
    order by received_at desc, id desc limit 1`;
  if (l) await db()`update inventory_batches set remaining = coalesce(remaining, 0) + ${back} where id = ${l.id}`;
}

async function deductStock(orderId, items) {
  items = await expandCombos(items);
  const touched = [];
  for (const it of items) {
    const rec = await db()`select ingredient_id, qty from recipes where item_id = ${it.item_id}`;
    for (const r of rec) {
      const used = Number(r.qty) * Number(it.qty);
      if (used <= 0) continue;
      touched.push(Number(r.ingredient_id));
      await branchMove(r.ingredient_id, -used);
      await db()`insert into stock_movements (ingredient_id, delta, reason, order_id) values (${r.ingredient_id}, ${-used}, 'sale', ${orderId})`;
      await drawFromBatches(r.ingredient_id, used);
    }
  }
  // A dish that sold out an ingredient is worth telling the manager about right away.
  await checkLowStock(touched);
}

async function restoreStock(orderId) {
  const moves = await db()`select ingredient_id, delta from stock_movements where order_id = ${orderId} and reason = 'sale'`;
  for (const m of moves) {
    await branchMove(m.ingredient_id, -Number(m.delta));
    await db()`insert into stock_movements (ingredient_id, delta, reason, order_id) values (${m.ingredient_id}, ${-Number(m.delta)}, 'cancel', ${orderId})`;
    await returnToBatches(m.ingredient_id, -Number(m.delta));
  }
}

async function loadOrder(id) {
  const [o] = await db()`select * from orders where id = ${id}`;
  if (!o) return null;
  const items = await db()`select * from order_items where order_id = ${id} order by id`;
  const [t] = o.table_id ? await db()`select label, zone from dining_tables where id = ${o.table_id}` : [null];
  return { ...o, items, table_label: t ? `${t.zone} · ${t.label}` : null };
}

// ---------------------------------------------------------------- reservations (section 7)
// One booking engine for the site, the phone and the floor. Overlap is refused by the
// database (reservations_no_double_booking), so two people pressing book at the same
// second cannot both get the same table.
const RES_DEFAULT_MIN = 90;
const RES_TRANSITIONS = {
  pending: ['confirmed', 'cancelled', 'seated'],
  confirmed: ['seated', 'cancelled', 'no_show'],
  seated: ['completed', 'cancelled'],
  waiting: ['seated', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};

function resSlots(opens = '12:00', closes = '23:30') {
  const toMin = (v) => { const [h, m] = String(v).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const open = toMin(opens);
  let close = toMin(closes);
  // A kitchen that closes at 01:00 is still serving the night it opened: the closing
  // time is the next day, not an empty evening.
  if (close <= open) close += 1440;
  const out = [];
  for (let m = open; m <= close - 30; m += 30) {
    const dayMin = m % 1440;
    out.push(`${String(Math.floor(dayMin / 60)).padStart(2, '0')}:${String(dayMin % 60).padStart(2, '0')}`);
  }
  return out;
}

/** A slot before opening time falls on the next calendar day: 00:30 on the night that
 *  started at 12:00 belongs to the day after the booking date. */
function resNightDate(dateStr, timeStr, opens = '12:00') {
  const toMin = (v) => { const [h, m] = String(v).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  if (toMin(timeStr) >= toMin(opens)) return dateStr;
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Opening hours for a weekday from branch_hours, with a sensible default. */
async function hoursFor(branchId, dateStr) {
  try {
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    const [row] = await db()`select opens, closes, closed from branch_hours
      where branch_id = ${branchId} and dow = ${dow} limit 1`;
    if (row) return { opens: row.opens, closes: row.closes, closed: !!row.closed };
  } catch {}
  return { opens: '12:00', closes: '23:30', closed: false };
}

const resStart = (dateStr, timeStr) => db()`select (${`${dateStr} ${timeStr}`}::timestamp at time zone ${TZ}) as t`;

/** Tables that can host this party in this window, smallest first. */
async function freeTables(branchId, partySize, startIso, endIso, zonePref) {
  const rows = await db()`select t.id, t.label, t.zone, t.seats
    from dining_tables t
    where t.seats >= ${partySize}
      and (t.branch_id = ${branchId} or t.branch_id is null)
      and (${zonePref || null}::text is null or t.zone = ${zonePref || null})
      and not exists (
        select 1 from reservations r
        where r.table_id = t.id
          and r.status in ('pending', 'confirmed', 'seated')
          and tstzrange(r.reserved_at, r.ends_at) && tstzrange(${startIso}::timestamptz, ${endIso}::timestamptz)
      )
    order by t.seats asc, t.id asc`;
  return rows;
}

async function logReservationEvent(id, from, to, actorId, note = null) {
  try {
    let uid = null;
    if (actorId) {
      const [u] = await db()`select id from users where id = ${actorId} limit 1`;
      uid = u ? Number(u.id) : null;
    }
    await db()`insert into reservation_events (reservation_id, from_status, to_status, actor_user_id, note)
      values (${id}, ${from ?? null}, ${to}, ${uid}, ${note})`;
  } catch (e) { console.error('reservation event', e.message); }
}

/**
 * Creates a booking. Returns { reservation } or { error, status, waitlist }.
 * Tries every table that fits, because the database may refuse one under a race.
 */
async function createReservation(o) {
  // A slot after midnight belongs to the night that started the evening before.
  const hours = await hoursFor(o.branchId, o.date);
  const startRow = await resStart(resNightDate(o.date, o.time, hours.opens), o.time);
  const start = startRow[0].t;
  const duration = Math.max(30, Math.min(240, Number(o.duration) || RES_DEFAULT_MIN));
  const startIso = new Date(start).toISOString();
  const endIso = new Date(new Date(start).getTime() + duration * 60000).toISOString();

  let candidates;
  if (o.tableId) {
    const [t] = await db()`select id from dining_tables where id = ${Number(o.tableId)}`;
    candidates = t ? [t] : [];
  } else {
    candidates = await freeTables(o.branchId, o.partySize, startIso, endIso, o.zonePref);
    // A guest who asked for the terrace should not lose the booking because the terrace
    // is full: the desk sees the zone they wanted and can move them.
    if (!candidates.length && o.zonePref) {
      candidates = await freeTables(o.branchId, o.partySize, startIso, endIso, null);
    }
  }
  if (!candidates.length) {
    return { error: 'لا توجد طاولة متاحة في هذا الوقت', status: 409, waitlist: true };
  }
  for (const t of candidates) {
    try {
      const [row] = await db()`insert into reservations
          (branch_id, name, phone, party_size, reserved_at, ends_at, duration_min, table_id, status, notes, source, vip, deposit, zone_pref, customer_id)
        values (${o.branchId}, ${o.name}, ${o.phone}, ${o.partySize}, ${startIso}::timestamptz, ${endIso}::timestamptz,
                ${duration}, ${t.id}, ${o.status || 'pending'}, ${o.notes || null}, ${o.source || 'phone'},
                ${!!o.vip}, ${Number(o.deposit) || 0}, ${o.zonePref || null},
                ${o.customerId || null}::int)
        returning *`;
      const [withCode] = await db()`update reservations set code = ${`RES-${row.id}`} where id = ${row.id} returning *`;
      await logReservationEvent(row.id, null, row.status, o.actorId, o.source === 'web' ? 'حجز من الموقع' : null);
      return { reservation: withCode };
    } catch (e) {
      // 23P01: the exclusion constraint refused this table for this window.
      if (e.code === '23P01' || /conflicting key/.test(String(e.message))) continue;
      throw e;
    }
  }
  return { error: 'لا توجد طاولة متاحة في هذا الوقت', status: 409, waitlist: true };
}

async function reservationView(id) {
  const [r] = await db()`select r.*, t.label as table_label, t.zone as table_zone, t.seats as table_seats
    from reservations r left join dining_tables t on t.id = r.table_id where r.id = ${id}`;
  return r || null;
}

// ---------------------------------------------------------------- kitchen (KDS)
// The stations from the spec (9.17-9.22). A menu category is mapped to one of
// them; an item with no mapping falls back to the hot kitchen.
const STATIONS = [
  { key: 'grill', label: 'المشويات' },
  { key: 'hot', label: 'المطبخ الساخن' },
  { key: 'cold', label: 'البارد' },
  { key: 'bakery', label: 'المخبوزات' },
  { key: 'drinks', label: 'المشروبات' },
  { key: 'desserts', label: 'الحلويات' },
];
const STATION_KEYS = STATIONS.map((s) => s.key);
const KITCHEN_FLOW = ['open', 'preparing', 'ready', 'served'];

// The six states a table can be in on the floor (section 10).
const TABLE_STATUS = ['free', 'reserved', 'occupied', 'waiting_food', 'waiting_payment', 'cleaning'];

function stationFor(item, categoryStation) {
  if (item.station && STATION_KEYS.includes(item.station)) return item.station;
  if (categoryStation && STATION_KEYS.includes(categoryStation)) return categoryStation;
  return 'hot';
}

/** Audit trail of every status change (spec section 9 / order_status_history). */
async function recordStatus(orderId, from, to, actorId, note = null) {
  try {
    // changed_by references users(id): a staff login with no user row must not make
    // the whole history row disappear, so resolve the user and fall back to null.
    let uid = null;
    if (actorId) {
      const [u] = await db()`select id from users where id = ${actorId} limit 1`;
      uid = u ? Number(u.id) : null;
      if (!uid) {
        const [s] = await db()`select user_id from staff where id = ${actorId} limit 1`;
        uid = s && s.user_id ? Number(s.user_id) : null;
      }
    }
    await db()`insert into order_status_history (order_id, from_status, to_status, changed_by, note)
      values (${orderId}, ${from ?? null}, ${to}, ${uid}, ${note})`;
  } catch (e) { console.error('status history', e.message); }
  await emitEvent('order', { action: 'status', id: Number(orderId), status: to, from: from ?? null });
}

// ---------------------------------------------------------------- realtime & notifications (sections 21, 28)
// The API is one serverless function, so it cannot hold a socket open. The push
// channel is a long poll instead: the request waits on the server and answers the
// moment an event lands (about a second), rather than the screen asking on a timer.
const REALTIME_WAIT_MS = 20000;
const REALTIME_TICK_MS = 700;

async function emitEvent(topic, payload = {}, branchId = null) {
  try {
    await db()`insert into realtime_events (topic, payload, branch_id)
      values (${String(topic).slice(0, 40)}, ${JSON.stringify(payload ?? {})}::jsonb, ${branchId ?? null}::int)`;
  } catch (e) {
    console.error('realtime emit', e.message);
  }
}

/** One notification row per person, so every staff member keeps their own unread count. */
async function notifyStaff({ roles = [], staffIds = [], kind, title, body = null, link = null, dedupe = null, branchId = null }) {
  try {
    const targets = [...staffIds.map(Number).filter(Boolean)];
    if (roles.length) {
      const rows = await db()`select id from staff where active = true and role = any(${roles}::text[])`;
      targets.push(...rows.map((r) => Number(r.id)));
    }
    const unique = [...new Set(targets)];
    if (!unique.length) return;
    for (const sid of unique) {
      await db()`insert into notifications (staff_id, kind, title, body, channel, link, dedupe_key, branch_id)
        values (${sid}, ${String(kind).slice(0, 40)}, ${String(title).slice(0, 160)},
                ${body ? String(body).slice(0, 300) : null}, 'in_app', ${link}, ${dedupe}, ${branchId ?? null}::int)
        on conflict (staff_id, dedupe_key) do nothing`;
    }
    await emitEvent('notify', { kind, title, people: unique.length });
  } catch (e) {
    console.error('notify staff', e.message);
  }
}

async function notifyCustomer(customerId, kind, title, body = null) {
  if (!customerId) return;
  try {
    await db()`insert into notifications (customer_id, kind, title, body, channel)
      values (${Number(customerId)}, ${String(kind).slice(0, 40)}, ${String(title).slice(0, 160)},
              ${body ? String(body).slice(0, 300) : null}, 'in_app')`;
    await emitEvent('notify', { kind, title, customer: Number(customerId) });
  } catch (e) {
    console.error('notify customer', e.message);
  }
}

/** Warns the manager once a day per ingredient when stock crosses its threshold. */
async function checkLowStock(ingredientIds = []) {
  const ids = [...new Set(ingredientIds.map(Number).filter(Boolean))];
  if (!ids.length) return;
  try {
    const low = await db()`select id, name, unit, qty, low_threshold from ingredients
      where id = any(${ids}::int[]) and qty <= low_threshold`;
    for (const i of low) {
      await notifyStaff({
        roles: ['manager'],
        kind: 'stock.low',
        title: `${i.name} وصل للحد الأدنى (${Number(i.qty)} ${i.unit})`,
        body: `الحد الأدنى ${Number(i.low_threshold)} ${i.unit} — محتاج توريد`,
        link: '/stock',
        dedupe: `stock.low:${i.id}:${new Date().toISOString().slice(0, 10)}`,
      });
    }
  } catch (e) {
    console.error('low stock', e.message);
  }
}

/** A refused payment is worth a notification: the cashier is standing in front of the guest. */
async function paymentFailed(orderId, reason) {
  try {
    await notifyStaff({ roles: ['cashier', 'manager'], kind: 'payment.failed',
      title: `محاولة دفع مرفوضة للطلب ${orderCode(orderId)}`, body: reason, link: '/orders' });
    await emitEvent('order', { action: 'payment_failed', id: Number(orderId), reason: String(reason).slice(0, 120) });
  } catch {}
}

/** Moves an order along the preparation flow and records who did it. */
async function moveOrderStatus(orderId, status, actorId, note = null) {
  const [o] = await db()`select id, status from orders where id = ${orderId}`;
  if (!o) return { error: 'الطلب غير موجود', status: 404 };
  if (['paid', 'cancelled'].includes(o.status)) return { error: 'الطلب مغلق ولا يمكن تغيير حالته', status: 400 };
  if (o.status === status) return { order: await loadOrder(orderId) };
  await db()`update orders set status = ${status},
      kitchen_started_at = case when ${status} = 'preparing' then coalesce(kitchen_started_at, now()) else kitchen_started_at end,
      kitchen_ready_at = case when ${status} = 'ready' then coalesce(kitchen_ready_at, now()) else kitchen_ready_at end
    where id = ${orderId}`;
  if (status === 'preparing') {
    await db()`update order_items set status = 'preparing', started_at = coalesce(started_at, now())
      where order_id = ${orderId} and status = 'new'`;
  }
  if (status === 'ready' || status === 'served') {
    await db()`update order_items set status = 'ready', ready_at = coalesce(ready_at, now())
      where order_id = ${orderId} and status <> 'ready'`;
  }
  await recordStatus(orderId, o.status, status, actorId, note);
  if (status === 'ready') {
    const [done] = await db()`select id, code, customer_id from orders where id = ${orderId}`;
    const label = (done && (done.code || orderCode(done.id))) || orderCode(orderId);
    await notifyStaff({ roles: ['cashier', 'waiter'], kind: 'order.ready',
      title: `الطلب ${label} جاهز للتسليم`, link: '/orders' });
    await notifyCustomer(done && done.customer_id, 'order', `طلبك ${label} جاهز`,
      'طلبك جاهز للتسليم أو في الطريق إليك.');
  }
  return { order: await loadOrder(orderId) };
}

export default async function handler(req) {
  const started = Date.now();
  const res = await handleRequest(req);
  try {
    const path = new URL(req.url).pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
    const method = req.method.toUpperCase();
    // Every write and every failure is kept; reads are sampled so a busy screen
    // cannot flood the table.
    const keep = method !== 'GET' || res.status >= 400 || Math.random() < 0.1;
    if (keep && path !== '/health') {
      await db()`insert into api_events (path, method, status, ms) values (${path.slice(0, 120)}, ${method}, ${res.status}, ${Date.now() - started})`;
    }
  } catch { /* monitoring must never break the response */ }
  return res;
}

async function handleRequest(req) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  if (path === '/health') {
    try {
      const [r] = await db()`select now() as now`;
      return json({ ok: true, db: r.now, service: 'tawla' });
    } catch (e) {
      return json({ ok: false, error: String(e.message || e), envkeys: Object.keys(process.env).filter((k) => /DATA|NEON|POSTGRES|PG|DB/i.test(k)) }, 500);
    }
  }

  let body = {};
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    try {
      body = await req.json();
    } catch {
      body = {};
    }
  }

  // ------------------------------------------------------------ public storefront
  // No token: the customer site. Every price is read from the database, never
  // taken from the request, and writes are throttled per address.
  if (path === '/public/settings' && method === 'GET') {
    const st = await getSettings();
    return json({
      restaurant_name: st.restaurant_name || 'مطعم الطاولة',
      currency: st.currency || 'EGP',
      tax_rate: num(st.tax_rate, 14),
      service_rate: num(st.service_rate, 12),
      delivery_fee: num(st.delivery_fee, 25),
      phone: st.phone || null,
      address: st.address || null,
      hours: st.hours || null,
      hero_title: st.hero_title || null,
      hero_subtitle: st.hero_subtitle || null,
      about_text: st.about_text || null,
      seo_title: st.seo_title || null,
      seo_description: st.seo_description || null,
      seo_keywords: st.seo_keywords || null,
      og_image: st.og_image || null,
    });
  }

  // The public menu carries everything the site shows: dietary tags, allergens,
  // ingredients, nutrition, sizes, add-ons and how often a dish has been ordered.
  if (path === '/public/menu' && method === 'GET') {
    const [categories, items, variants, groups, mods, allergens, sales] = await Promise.all([
      db()`select id, name from categories order by sort, id`,
      db()`select id, category_id, name, description, price, image_url, prep_minutes,
               dietary_tags, ingredients, calories, protein, carbs, fat,
               is_featured, is_seasonal, chef_pick, sold_out
             from menu_items where active = true and deleted_at is null order by sort, id`,
      db()`select id, product_id, name, price_delta from product_variants where active = true order by price_delta, id`,
      db()`select g.id, g.name, g.min_select, g.max_select, g.required, pg.product_id
             from product_modifier_groups pg join modifier_groups g on g.id = pg.group_id order by g.id`,
      db()`select id, group_id, name, price_delta from modifiers where active = true order by id`,
      db()`select pa.product_id, a.name from product_allergens pa join allergens a on a.id = pa.allergen_id order by a.name`,
      db()`select oi.item_id, sum(oi.qty)::int as sold from order_items oi
             join orders o on o.id = oi.order_id where o.status = 'paid' group by oi.item_id`,
    ]);
    const soldOf = new Map(sales.map((r) => [Number(r.item_id), Number(r.sold)]));
    const vByItem = new Map();
    for (const v of variants) {
      const k = Number(v.product_id);
      if (!vByItem.has(k)) vByItem.set(k, []);
      vByItem.get(k).push({ id: v.id, name: v.name, price_delta: Number(v.price_delta) });
    }
    const modsByGroup = new Map();
    for (const m of mods) {
      const k = Number(m.group_id);
      if (!modsByGroup.has(k)) modsByGroup.set(k, []);
      modsByGroup.get(k).push({ id: m.id, name: m.name, price_delta: Number(m.price_delta) });
    }
    const groupsByItem = new Map();
    for (const g of groups) {
      const k = Number(g.product_id);
      if (!groupsByItem.has(k)) groupsByItem.set(k, []);
      groupsByItem.get(k).push({
        id: g.id, name: g.name, required: g.required, min: g.min_select, max: g.max_select,
        options: modsByGroup.get(Number(g.id)) || [],
      });
    }
    const allergensByItem = new Map();
    for (const a of allergens) {
      const k = Number(a.product_id);
      if (!allergensByItem.has(k)) allergensByItem.set(k, []);
      allergensByItem.get(k).push(a.name);
    }
    const out = items.map((it) => ({
      ...it,
      price: Number(it.price),
      dietary_tags: it.dietary_tags || [],
      allergens: allergensByItem.get(Number(it.id)) || [],
      variants: vByItem.get(Number(it.id)) || [],
      modifier_groups: groupsByItem.get(Number(it.id)) || [],
      sold: soldOf.get(Number(it.id)) || 0,
    }));
    return json({ categories, items: out });
  }

  // Offers a campaign puts on the storefront. This is the one channel that really delivers
  // without a provider: the customer sees it the next time they open the site.
  // Daily housekeeping, run by the platform's cron job: expire stale points and hand
  // out birthday rewards. Both are idempotent, so a retry is harmless.
  if (path === '/cron/daily' && method === 'GET') {
    const secret = process.env.CRON_SECRET;
    const given = String(req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!secret || given !== secret) return json({ error: 'unauthorized' }, 401);
    const out = { ran_at: new Date().toISOString() };
    try {
      const stale = await db()`select t.id, t.account_id, t.delta from loyalty_transactions t
        where t.kind = 'earn' and t.expired_at is null and t.expires_at is not null
          and t.expires_at < now() and t.delta > 0`;
      let expiredPoints = 0;
      for (const t of stale) {
        const [acc] = await db()`select points from loyalty_accounts where id = ${t.account_id}`;
        const take = Math.min(Number(t.delta), Number(acc ? acc.points : 0));
        if (take > 0) {
          await addLoyaltyPoints(t.account_id, -take, 'expire', { reason: 'انتهاء صلاحية نقاط', note: `قيد رقم ${t.id}` });
          expiredPoints += take;
        }
        await db()`update loyalty_transactions set expired_at = now() where id = ${t.id}`;
      }
      out.expired_points = expiredPoints;
    } catch (e) { out.expire_error = String(e.message || e); }
    try {
      const rows = await db()`select a.id as account_id, a.tier, c.id as customer_id
        from loyalty_accounts a join customers c on c.id = a.customer_id
        where c.birthday is not null and c.deleted_at is null
          and extract(month from c.birthday) = extract(month from (now() at time zone ${TZ}))
          and (a.birthday_year is null or a.birthday_year <> extract(year from (now() at time zone ${TZ}))::int)`;
      for (const r of rows) {
        const gift = { bronze: 100, silver: 150, gold: 200, platinum: 250 }[r.tier] || 100;
        await addLoyaltyPoints(r.account_id, gift, 'birthday', { reason: `هدية عيد ميلاد ${new Date().getFullYear()}` });
        await db()`update loyalty_accounts set birthday_year = extract(year from (now() at time zone ${TZ}))::int where id = ${r.account_id}`;
      }
      out.birthday_granted = rows.length;
    } catch (e) { out.birthday_error = String(e.message || e); }
    // Campaigns that were scheduled for now or earlier go out with this run.
    try {
      const due = await db()`select id from campaigns
        where status = 'scheduled' and scheduled_at is not null and scheduled_at <= now()`;
      const fired = [];
      for (const c of due) {
        const r = await queueCampaignById(c.id, null);
        fired.push({ id: c.id, queued: r.queued || 0, error: r.error || null });
      }
      out.campaigns_fired = fired.length;
      if (fired.length) out.campaigns = fired;
    } catch (e) { out.campaign_error = String(e.message || e); }
    // Automated business summary for the day that just closed.
    try {
      const y = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', { timeZone: TZ });
      const s = await buildBusinessSummary(y);
      await db()`insert into business_summaries (day, text, data) values (${s.day}::date, ${s.text}, ${JSON.stringify(s.data)}::jsonb)
        on conflict (day) do update set text = excluded.text, data = excluded.data`;
      out.summary_day = s.day;
    } catch (e) { out.summary_error = String(e.message || e); }
    // Shift reminders for tomorrow (s21-17): each employee with a login gets their own
    // note, and the manager gets one digest of the day.
    try {
      const shifts = await db()`select es.work_date, es.starts_at, es.ends_at, sh.name as shift_name,
          coalesce(e.full_name, u.name) as employee, st.id as staff_id
        from employee_shifts es
        join shifts sh on sh.id = es.shift_id
        join employees e on e.id = es.employee_id
        left join users u on u.id = e.user_id
        left join staff st on st.user_id = e.user_id
        where es.work_date = (now() at time zone ${TZ})::date + 1 and e.deleted_at is null`;
      for (const s of shifts) {
        if (!s.staff_id) continue;
        const when = `${String(s.starts_at || '').slice(0, 5)}–${String(s.ends_at || '').slice(0, 5)}`;
        await notifyStaff({ staffIds: [s.staff_id], kind: 'shift.reminder',
          title: `شيفت بكرة: ${s.shift_name || 'شيفت'} ${when}`, link: '/staff',
          dedupe: `shift.reminder:${s.staff_id}:${String(s.work_date).slice(0, 10)}` });
      }
      if (shifts.length) {
        await notifyStaff({ roles: ['manager'], kind: 'shift.digest',
          title: `بكرة ${shifts.length} شيفت`, body: shifts.slice(0, 6).map((s) => `${s.employee}: ${s.shift_name}`).join(' · '),
          link: '/staff', dedupe: `shift.digest:${new Date().toISOString().slice(0, 10)}` });
      }
      out.shift_reminders = shifts.length;
    } catch (e) { out.shift_error = String(e.message || e); }
    // A reminder the day before a booking (s21-12). It is stamped once, so a retried
    // run never sends the same reminder twice.
    try {
      const upcoming = await db()`select id, code, name, phone, party_size, reserved_at, customer_id
        from reservations
        where status in ('pending', 'confirmed') and reminder_at is null
          and reserved_at between now() + interval '20 hours' and now() + interval '30 hours'`;
      for (const r of upcoming) {
        await notifyCustomer(r.customer_id, 'reservation', `تذكير بحجزك ${r.code || '#' + r.id}`,
          `${String(r.reserved_at).slice(0, 10)} — ${r.party_size} أفراد`);
        await notifyStaff({ roles: ['manager', 'cashier'], kind: 'reservation.reminder',
          title: `حجز بكرة: ${r.name} — ${r.party_size} أفراد`, body: r.phone, link: '/reservations',
          dedupe: `reservation.reminder:${r.id}` });
        await db()`update reservations set reminder_at = now() where id = ${r.id}`;
      }
      out.reservation_reminders = upcoming.length;
    } catch (e) { out.reminder_error = String(e.message || e); }
    // The realtime channel only needs the last couple of days.
    try {
      const gone = await db()`delete from realtime_events where created_at < now() - interval '2 days' returning id`;
      out.realtime_pruned = gone.length;
    } catch (e) { out.realtime_error = String(e.message || e); }
    return json(out);
  }

  if (path === '/public/promotions' && method === 'GET') {
      const promos = await listActivePromotions();
      const live = promos.filter((p) => promoInWindow(p));
      return json({ promotions: live.map((p) => ({ name: p.name, kind: p.kind, scope: p.scope, value: p.value, item: p.item_name || null, category: p.category_name || null })) });
    }

  // Active banners for the storefront, inside their own date window.
  if (path === '/public/banners' && method === 'GET') {
    const rows = await db()`select id, title, subtitle, image_url, link_url, position, sort
      from banners where active = true and deleted_at is null
        and (starts_at is null or starts_at <= now())
        and (ends_at is null or ends_at >= now())
      order by position, sort, id desc limit 12`;
    return json({ banners: rows });
  }

  // Everything the public site needs in one call: the story, the people, the
  // gallery and the journal. Settings hold the copy, the tables hold the lists.
  if (path === '/public/site' && method === 'GET') {
    const st = await getSettings();
    const [chefs, gallery, articles, hours] = await Promise.all([
      db()`select id, name, role, bio, image_url from site_chefs where active = true order by sort, id`,
      db()`select id, title, kind, image_url, caption from site_gallery where active = true order by sort, id`,
      db()`select slug, title, kind, excerpt, image_url, published_at from site_articles
           where active = true order by published_at desc limit 12`,
      db()`select dow, opens, closes, closed from branch_hours order by dow`,
    ]);
    return json({
      content: {
        restaurant_name: st.restaurant_name || 'طاولة',
        tagline: st.tagline || '',
        hero_title: st.hero_title || '',
        hero_subtitle: st.hero_subtitle || '',
        about_text: st.about_text || '',
        brand_story: st.brand_story || '',
        history_text: st.history_text || '',
        mission_text: st.mission_text || '',
        vision_text: st.vision_text || '',
        philosophy_text: st.philosophy_text || '',
        sourcing_text: st.sourcing_text || '',
        phone: st.phone || '',
        email: st.email || '',
        address: st.address || '',
        hours: st.hours || '',
        map_query: st.map_query || st.address || '',
        currency: st.currency || 'ج.م',
        social: {
          instagram: st.instagram || '',
          facebook: st.facebook || '',
          tiktok: st.tiktok || '',
          whatsapp: st.whatsapp || '',
        },
      },
      chefs, gallery, articles, hours,
    });
  }

  if (path.startsWith('/public/articles/') && method === 'GET') {
    const slug = decodeURIComponent(path.replace('/public/articles/', '')).slice(0, 120);
    const [article] = await db()`select slug, title, kind, excerpt, body, image_url, published_at
      from site_articles where slug = ${slug} and active = true limit 1`;
    return article ? json({ article }) : json({ error: 'المقال غير موجود' }, 404);
  }

  // Published guest reviews, newest first, with the average the site shows.
  if (path === '/public/reviews' && method === 'GET') {
    const [rows, agg] = await Promise.all([
      db()`select r.id, r.rating, r.comment, r.created_at, r.reply, c.name as customer_name
        from reviews r left join customers c on c.id = r.customer_id
        where r.published = true order by r.created_at desc limit 9`,
      db()`select count(*)::int as count, coalesce(round(avg(rating)::numeric, 1), 0) as average
        from reviews where published = true`,
    ]);
    return json({
      reviews: rows.map((r) => ({
        id: r.id,
        rating: Number(r.rating),
        comment: r.comment,
        reply: r.reply,
        created_at: r.created_at,
        name: (r.customer_name || 'ضيف').trim().split(/\s+/)[0],
      })),
      count: agg[0].count,
      average: Number(agg[0].average),
    });
  }

  // Contact form: the message lands in the console for the manager to answer.
  if (path === '/public/contact' && method === 'POST') {
    const ip = clientIp(req);
    const [{ recent }] = await db()`select count(*)::int as recent from audit_logs
      where action = 'public.contact' and ip = ${ip} and created_at > now() - interval '10 minutes'`;
    if (recent >= 5) return json({ error: 'تم إرسال عدة رسائل من نفس الجهاز، حاول بعد قليل' }, 429);
    const name = String(body.name || '').trim();
    const message = String(body.body || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
    if (message.length < 10) return json({ error: 'اكتب رسالتك بالتفصيل' }, 400);
    if (!phone && !email) return json({ error: 'سيب لنا رقم أو بريد للرد' }, 400);
    if (phone && !/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'البريد غير صحيح' }, 400);
    const [row] = await db()`insert into site_messages (name, phone, email, subject, body)
      values (${name.slice(0, 80)}, ${phone || null}, ${email.slice(0, 120) || null},
              ${String(body.subject || '').slice(0, 120) || null}, ${message.slice(0, 2000)})
      returning id`;
    await audit(req, 'public.contact', { actorKind: 'customer', entity: 'site_message', entityId: row.id });
    return json({ ok: true, id: row.id }, 201);
  }

  if (path === '/public/newsletter' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'البريد غير صحيح' }, 400);
    await db()`insert into newsletter_subscribers (email) values (${email.slice(0, 160)})
      on conflict (email) do update set active = true`;
    return json({ ok: true }, 201);
  }

  // Checkout options for the storefront: delivery zones with their fee and
  // minimum, and the next two days of pickup/delivery slots inside branch hours.
  if (path === '/public/checkout-options' && method === 'GET') {
    const [branch] = await db()`select id, name from branches where active = true and deleted_at is null order by id limit 1`;
    const branchId = branch ? branch.id : null;
    const zones = (branchId
      ? await db()`select id, name, fee, min_order, eta_min, free_over from delivery_zones
          where active = true and branch_id = ${branchId} order by id`.catch(() => [])
      : await db()`select id, name, fee, min_order, eta_min, free_over from delivery_zones
          where active = true order by id`.catch(() => []));
    const slots = [];
    const now = Date.now();
    for (let day = 0; day < 2; day += 1) {
      const d = new Date(now + day * 86400000);
      const dateStr = d.toLocaleDateString('en-CA', { timeZone: TZ });
      const h = await hoursFor(branchId, dateStr);
      if (h.closed) continue;
      const [openH, openM] = String(h.opens).split(':').map(Number);
      const [closeH, closeM] = String(h.closes).split(':').map(Number);
      let cursor = new Date(`${dateStr}T00:00:00`);
      cursor.setHours(openH, openM, 0, 0);
      const end = new Date(`${dateStr}T00:00:00`);
      end.setHours(closeH, closeM, 0, 0);
      if (end <= cursor) end.setDate(end.getDate() + 1);   // closes after midnight
      // Slots are every half hour, at least 30 minutes from now.
      while (cursor < end) {
        if (cursor.getTime() > now + 30 * 60000) {
          slots.push({
            at: cursor.toISOString(),
            label: cursor.toLocaleString('ar-EG', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit' }),
            day: dateStr,
          });
        }
        cursor = new Date(cursor.getTime() + 30 * 60000);
        if (slots.length >= 96) break;
      }
      if (slots.length >= 96) break;
    }
    const st = await getSettings();
    return json({
      zones: zones.map((z) => ({ id: z.id, name: z.name, fee: Number(z.fee), min_order: Number(z.min_order || 0), eta_min: z.eta_min, free_over: z.free_over ? Number(z.free_over) : null })),
      slots,
      default_fee: num(st.delivery_fee, 25),
      branch: branch ? branch.name : null,
    });
  }

  // A sitemap and a robots file for the storefront, so the site can be indexed.
  if (path === '/sitemap.xml' && method === 'GET') {
    const base = 'https://' + (req.headers.get('host') || 'tawla-restaurant.vercel.app');
    const [items] = await db()`select count(*)::int as n from menu_items where active = true and deleted_at is null`;
    const posts = await db()`select slug from site_articles where active = true order by published_at desc limit 200`;
    const urls = [`${base}/site`, `${base}/site?view=menu`, `${base}/site?view=track`,
      ...posts.map((p) => `${base}/site?article=${encodeURIComponent(p.slug)}`)];
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`).join('\n')}
</urlset>
<!-- ${items.n} dishes on the menu -->
`;
    return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  }

  if (path === '/robots.txt' && method === 'GET') {
    const base = 'https://' + (req.headers.get('host') || 'tawla-restaurant.vercel.app');
    const body = `User-agent: *
Allow: /site
Disallow: /api/
Disallow: /

Sitemap: ${base}/sitemap.xml
`;
    return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  }

  if (path === '/public/offers' && method === 'GET') {
    const rows = await db()`select name, message from campaigns
      where channel = 'in_app' and status in ('queued', 'sent')
        and (scheduled_at is null or scheduled_at <= now())
      order by created_at desc limit 3`;
    return json({ offers: rows });
  }

  // The storefront checks a code before sending the order, so the customer sees the discount.
  if (path === '/public/coupon' && method === 'POST') {
    const v = await validateCoupon(body.code, num(body.subtotal, 0), { phone: String(body.phone || '').trim() || null });
    return json(v.valid
      ? { valid: true, code: v.coupon.code, kind: v.coupon.kind, value: v.coupon.value, discount: v.discount }
      : { valid: false, error: v.error });
  }

  if (path === '/public/orders' && method === 'POST') {
    const ip = clientIp(req);
    const [{ recent }] = await db()`select count(*)::int as recent from audit_logs
      where action = 'public.order' and ip = ${ip} and created_at > now() - interval '10 minutes'`;
    if (recent >= 5) return json({ error: 'تم إرسال عدة طلبات من نفس الجهاز، حاول بعد قليل' }, 429);

    const items = Array.isArray(body.items) ? body.items.filter((i) => num(i.item_id) > 0 && num(i.qty) > 0) : [];
    if (!items.length) return json({ error: 'أضف صنفاً واحداً على الأقل' }, 400);
    if (items.length > 40) return json({ error: 'عدد الأصناف كبير جداً' }, 400);
    for (const i of items) {
      if (num(i.qty) > 20) return json({ error: 'الكمية أكبر من المسموح' }, 400);
    }
    const name = String(body.customer_name || '').trim();
    const phone = String(body.customer_phone || '').trim();
    if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
    if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
    const type = body.type === 'delivery' ? 'delivery' : 'takeaway';
    const address = type === 'delivery' ? String(body.address || '').trim() : '';
    if (type === 'delivery' && address.length < 8) return json({ error: 'العنوان مطلوب للتوصيل' }, 400);

    // A scheduled order must be in the future and inside the branch's opening hours.
    let scheduledFor = null;
    if (body.scheduled_for) {
      const when = new Date(String(body.scheduled_for));
      if (Number.isNaN(when.getTime())) return json({ error: 'ميعاد الطلب غير صحيح' }, 400);
      if (when.getTime() < Date.now() + 15 * 60000) return json({ error: 'اختار ميعاد بعد ربع ساعة على الأقل' }, 400);
      if (when.getTime() > Date.now() + 7 * 86400000) return json({ error: 'التسليم المجدول لحد أسبوع قدام' }, 400);
      const [webBranchRow] = await db()`select id from branches where active = true and deleted_at is null order by id limit 1`;
      const hours = await hoursFor(webBranchRow ? webBranchRow.id : null, when.toLocaleDateString('en-CA', { timeZone: TZ }));
      if (hours.closed) return json({ error: 'المطعم مقفول في اليوم ده' }, 400);
      const minutes = Number(when.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).replace(':', ''));
      const open = Number(String(hours.opens).replace(':', '').slice(0, 4));
      const close = Number(String(hours.closes).replace(':', '').slice(0, 4));
      const inside = close > open ? minutes >= open && minutes <= close : minutes >= open || minutes <= close;
      if (!inside) return json({ error: `المواعيد من ${String(hours.opens).slice(0, 5)} لـ ${String(hours.closes).slice(0, 5)}` }, 400);
      scheduledFor = when.toISOString();
    }

    // Delivery zones carry their own fee and minimum order; the storefront cannot
    // pick a zone that does not cover the basket.
    let zone = null;
    if (type === 'delivery' && body.zone_id) {
      [zone] = await db()`select id, name, fee, min_order from delivery_zones where id = ${num(body.zone_id)} and active = true`;
      if (!zone) return json({ error: 'منطقة التوصيل غير متاحة' }, 400);
    }

    // The cart may choose a size and add-ons; every price is read from the database.
    const priced = await pricePublicCart(items);
    if (priced.error) return json({ error: priced.error }, 400);
    const lines = priced.lines;

    // The coupon is checked before anything is written, so a bad code never leaves
    // an empty order behind.
    const deliveryFeePreview = type === 'delivery' ? (zone ? Number(zone.fee) : num((await getSettings()).delivery_fee, 0)) : 0;
    const preSub = lines.reduce((sum, l) => sum + l.unit * l.qty, 0);
    let coupon = null;
    let couponDiscount = 0;
    if (body.coupon) {
      const v = await validateCoupon(body.coupon, preSub, { phone });
      if (!v.valid) return json({ error: v.error }, 400);
      coupon = v.coupon;
      couponDiscount = v.discount;
    }

    const [orderingFlag] = await db()`select enabled from feature_flags where key = 'storefront.ordering'`;
    if (orderingFlag && orderingFlag.enabled === false) {
      return json({ error: 'الطلب من الموقع متوقف حالياً، كلّمنا على الهاتف' }, 503);
    }
    const [webBranch] = await db()`select id from branches where active = true and deleted_at is null order by id limit 1`;
    if (type === 'delivery' && zone && Number(zone.min_order) > 0 && preSub < Number(zone.min_order)) {
      return json({ error: `أقل قيمة للتوصيل في ${zone.name} هي ${Number(zone.min_order)} ج.م` }, 400);
    }
    // A signed-in customer's order is linked to the account, so the portal shows it.
    const webCustomer = await currentCustomer(req).catch(() => null);
    const [order] = await db()`insert into orders (type, status, notes, customer_name, customer_phone, delivery_address, source, source_ip, branch_id, scheduled_for, customer_id)
      values (${type}, 'open', ${body.notes ? String(body.notes).slice(0, 300) : null}, ${name.slice(0, 80)}, ${phone}, ${address || null}, 'web', ${ip},
        ${webBranch ? webBranch.id : null}::int, ${scheduledFor}::timestamptz, ${webCustomer ? webCustomer.id : null}::int)
      returning id`;
    for (const l of lines) {
      await db()`insert into order_items (order_id, item_id, name, price, qty, variant_name, options)
        values (${order.id}, ${l.item.id}, ${l.item.name}, ${l.unit}, ${l.qty}, ${l.variant_name},
                ${l.addons.length ? JSON.stringify({ addons: l.addons }) : null}::jsonb)`;
    }
    const st = await getSettings();
    const [{ sub }] = await db()`select coalesce(sum(price * qty), 0) as sub from order_items where order_id = ${order.id}`;
    const subNum = Number(sub);
    const promoLines = lines.map((l) => ({
      item_id: Number(l.item.id), category_id: l.item.category_id, price: l.unit, qty: l.qty,
    }));
    const sitePromo = computePromotions(await listActivePromotions(), promoLines, subNum, deliveryFeePreview);
    const promoDiscount = Math.min(subNum, sitePromo.discount);
    // Gift card and points chosen at checkout reduce the bill before service and tax,
    // exactly like the counter does, so the site total and the till agree to the piaster.
    let giftRow = null;
    let giftApplied = 0;
    if (body.gift_card) {
      giftRow = await giftCardByCode(body.gift_card);
      if (!giftRow) return json({ error: 'بطاقة الهدايا غير موجودة' }, 400);
      if (giftRow.status !== 'active') return json({ error: 'بطاقة الهدايا غير مفعّلة' }, 400);
      if (giftRow.expires_at && new Date(giftRow.expires_at).getTime() < Date.now()) return json({ error: 'انتهت صلاحية بطاقة الهدايا' }, 400);
    }
    let pointsUsed = 0;
    let pointsDiscount = 0;
    let pointsAcc = null;
    if (webCustomer && num(body.points, 0) > 0) {
      pointsAcc = await ensureLoyaltyAccount(webCustomer.id);
      const { tier } = await loyaltyTierOf(pointsAcc.lifetime_points);
      const rate = Number(tier.redeem_rate) || 0.05;
      const room = Math.max(0, subNum - couponDiscount - promoDiscount);
      pointsUsed = Math.max(0, Math.min(Math.floor(num(body.points, 0)), Number(pointsAcc.points), Math.floor(room / rate)));
      pointsDiscount = Math.round(pointsUsed * rate * 100) / 100;
    }
    const netSub = Math.max(0, subNum - couponDiscount - promoDiscount - pointsDiscount);
    const webRates = await branchRates(webBranch ? webBranch.id : null, st);
    const service = Math.round(netSub * (webRates.service_rate / 100) * 100) / 100;
    const deliveryFee = sitePromo.free_delivery ? 0 : (type === 'delivery' ? (zone ? Number(zone.fee) : num(st.delivery_fee, 0)) : 0);
    const tax = Math.round((netSub + service + deliveryFee) * (webRates.tax_rate / 100) * 100) / 100;
    const total = Math.round((netSub + service + tax + deliveryFee) * 100) / 100;
    // A gift card is a payment, not a discount: it pays part of the bill and leaves
    // the rest to be collected, so the tax and the recorded total stay the same.
    if (giftRow) giftApplied = Math.min(Number(giftRow.balance), total);
    await db()`update orders set code = ${orderCode(order.id)}, subtotal = ${subNum},
        discount = ${couponDiscount + promoDiscount + pointsDiscount},
        promotion_id = ${sitePromo.applied.length ? sitePromo.applied[0].id : null}::int,
        promotion_discount = ${promoDiscount},
        coupon_id = ${coupon ? coupon.id : null}::int,
        points_redeemed = ${pointsUsed}, points_discount = ${pointsDiscount},
        gift_card_id = ${giftRow ? giftRow.id : null}::int, gift_card_amount = ${giftApplied},
        service = ${service}, tax = ${tax}, delivery_fee = ${deliveryFee}, total = ${total}
      where id = ${order.id}`;
    await deductStock(order.id, lines.map((l) => ({ item_id: Number(l.item.id), qty: l.qty })));

    // The card balance and the points are spent only after the order row exists.
    if (giftRow && giftApplied > 0) {
      const left = Math.round((Number(giftRow.balance) - giftApplied) * 100) / 100;
      await db()`update gift_cards set balance = ${left}, status = ${left <= 0 ? 'used' : 'active'} where id = ${giftRow.id}`;
      await db()`insert into gift_card_transactions (gift_card_id, order_id, amount) values (${giftRow.id}, ${order.id}, ${-giftApplied})`;
      await db()`insert into payments (order_id, method, amount, status) values (${order.id}, 'gift_card', ${giftApplied}, 'captured')`;
    }
    if (pointsUsed > 0 && pointsAcc) {
      await addLoyaltyPoints(pointsAcc.id, -pointsUsed, 'redeem', { reason: 'استخدام نقاط في طلب أونلاين', orderId: order.id });
    }

    // A web customer becomes a customer record, so the POS can recognise them next time.
    try {
      const [existing] = await db()`select id from customers where phone = ${phone} limit 1`;
      if (!existing) await db()`insert into customers (org_id, name, phone) values ((select id from orgs order by id limit 1), ${name.slice(0, 80)}, ${phone})`;
    } catch {}

    const fresh = await loadOrder(order.id);
    await emitEvent('order', { action: 'created', id: Number(order.id), code: fresh.code || orderCode(order.id),
      type, source: 'web', total: Number(fresh.total || 0) }, webBranch ? webBranch.id : null);
    await notifyStaff({ roles: ['kitchen', 'cashier', 'manager'], kind: 'order.new',
      title: `طلب أونلاين ${fresh.code || orderCode(order.id)}`,
      body: `${type === 'delivery' ? 'توصيل' : type === 'pickup' ? 'استلام' : 'طلب'} · ${lines.length} صنف · ${Number(fresh.total || 0)} ج.م`,
      link: '/kitchen', branchId: webBranch ? webBranch.id : null });
    await audit(req, 'public.order', { actorKind: 'customer', entity: 'order', entityId: order.id, meta: { total: fresh.total, type } });
    return json({ order: { id: fresh.id, code: fresh.code, total: fresh.total, status: fresh.status,
      gift_card_amount: Number(fresh.gift_card_amount || 0), points_discount: Number(fresh.points_discount || 0) } }, 201);
  }

  // A customer rates a paid order from the tracking card. One review per order.
  if (path === '/public/reviews' && method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const phone = String(body.phone || '').trim();
    const rating = Number(body.rating);
    if (!(rating >= 1 && rating <= 5)) return json({ error: 'التقييم من 1 إلى 5' }, 400);
    const [order] = await db()`select o.id, o.status,
        (select id from branches order by id limit 1) as branch_id,
        (select id from customers where phone = o.customer_phone and deleted_at is null limit 1) as customer_id
      from orders o where o.code = ${code} and o.customer_phone = ${phone} limit 1`;
    if (!order) return json({ error: 'لم نجد طلباً بهذا الرقم والهاتف' }, 404);
    if (order.status !== 'paid') return json({ error: 'يمكن تقييم الطلب بعد إتمامه' }, 400);
    const [existing] = await db()`select id from reviews where order_id = ${order.id} limit 1`;
    if (existing) return json({ error: 'تم تقييم هذا الطلب بالفعل' }, 409);
    const [row] = await db()`insert into reviews (branch_id, order_id, customer_id, rating, comment, published)
      values (${order.branch_id}, ${order.id}, ${order.customer_id}, ${rating},
              ${body.comment ? String(body.comment).slice(0, 500) : null}, true)
      returning id, rating, comment, created_at`;
    await audit(req, 'public.review', { entity: 'review', entityId: row.id, meta: { code } });
    await emitEvent('feedback', { action: 'review', id: Number(row.id), rating });
    await notifyStaff({ roles: ['manager'], kind: 'feedback.new',
      title: `تقييم جديد ${rating}/5 على ${code}`,
      body: body.comment ? String(body.comment).slice(0, 160) : null, link: '/reports' });
    return json({ review: row }, 201);
  }

  if (path.startsWith('/public/orders/') && method === 'GET') {
    const code = path.split('/').pop();
    const phone = new URL(req.url).searchParams.get('phone') || '';
    const [order] = await db()`select id, code, status, total, created_at, customer_phone from orders where code = ${code} limit 1`;
    if (!order || String(order.customer_phone || '') !== phone) return json({ error: 'لا يوجد طلب بهذا الرقم' }, 404);
    const items = await db()`select name, qty from order_items where order_id = ${order.id} order by id`;
    const [delivery] = await db()`select d.status, d.estimated_at, d.delivered_at, dr.name as driver_name
      from deliveries d left join drivers dr on dr.id = d.driver_id
      where d.order_id = ${order.id} order by d.id desc limit 1`;
    const [review] = await db()`select rating, comment, reply from reviews where order_id = ${order.id} order by id desc limit 1`;
    return json({ order: { code: order.code, status: order.status, total: order.total, created_at: order.created_at, items,
      delivery: delivery || null, review: review || null } });
  }

  // ---------- reservations from the site (section 7) ----------
  if (path === '/public/reservations/availability' && method === 'GET') {
    const [flag] = await db()`select enabled from feature_flags where key = 'storefront.reservations'`;
    if (flag && flag.enabled === false) {
      return json({ error: 'الحجز من الموقع متوقف حالياً، كلّمنا على الهاتف', code: 'disabled' }, 503);
    }
    const date = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
      ? url.searchParams.get('date') : (await db()`select (now() at time zone ${TZ})::date as d`)[0].d;
    const dateStr = String(date).slice(0, 10);
    const party = Math.max(1, Math.min(30, num(url.searchParams.get('party_size'), 2)));
    const [branch] = await db()`select id from branches where active = true and deleted_at is null order by id limit 1`;
    const branchId = branch ? Number(branch.id) : 1;
    const hours = await hoursFor(branchId, dateStr);
    // A guest can ask for a zone (the terrace, the garden); without one every zone is offered.
    const zonePref = String(url.searchParams.get('zone') || '').trim().slice(0, 40);
    const zones = await db()`select zone, count(*)::int as tables, coalesce(sum(seats), 0)::int as seats
      from dining_tables where (branch_id = ${branchId} or branch_id is null) group by zone order by zone`;
    if (hours.closed) return json({ date: dateStr, closed: true, slots: [], party_size: party, zones });
    const tables = await db()`select id, seats, zone from dining_tables
      where seats >= ${party} and (branch_id = ${branchId} or branch_id is null)
        and (${zonePref}::text = '' or zone = ${zonePref}::text) order by seats, id`;
    const booked = await db()`select table_id, reserved_at, ends_at from reservations
      where branch_id = ${branchId} and status in ('pending', 'confirmed', 'seated')
        and (reserved_at at time zone ${TZ})::date = ${dateStr}::date`;
    const [{ now }] = await db()`select now() as now`;
    const slots = resSlots(hours.opens, hours.closes).map((time) => {
      const day = resNightDate(dateStr, time, hours.opens);
      const start = new Date(`${day}T${time}:00+02:00`).getTime();
      const end = start + RES_DEFAULT_MIN * 60000;
      const free = tables.filter((t) => !booked.some((b) => Number(b.table_id) === Number(t.id)
        && new Date(b.reserved_at).getTime() < end && new Date(b.ends_at).getTime() > start)).length;
      const past = start < new Date(now).getTime();
      return { time, free, available: free > 0 && !past };
    });
    return json({ date: dateStr, party_size: party, opens: hours.opens, closes: hours.closes, slots, zones, zone: zonePref || null });
  }

  if (path === '/public/reservations' && method === 'POST') {
    const [flag] = await db()`select enabled from feature_flags where key = 'storefront.reservations'`;
    if (flag && flag.enabled === false) {
      return json({ error: 'الحجز من الموقع متوقف حالياً، كلّمنا على الهاتف', code: 'disabled' }, 503);
    }
    const ip = clientIp(req);
    const [{ recent }] = await db()`select count(*)::int as recent from audit_logs
      where action = 'public.reservation' and ip = ${ip} and created_at > now() - interval '10 minutes'`;
    if (recent >= 5) return json({ error: 'محاولات حجز كثيرة من نفس الجهاز، حاول بعد قليل' }, 429);

    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const date = String(body.date || '');
    const time = String(body.time || '');
    const party = num(body.party_size, 0);
    if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
    if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'التاريخ غير صحيح' }, 400);
    if (!/^\d{2}:\d{2}$/.test(time)) return json({ error: 'الوقت غير صحيح' }, 400);
    if (party < 1 || party > 30) return json({ error: 'عدد الضيوف غير صحيح' }, 400);
    // A zone the guest picked on the site, checked against the floor before it is stored.
    const zonePref = String(body.zone_pref || '').trim().slice(0, 40);
    if (zonePref) {
      const [z] = await db()`select 1 as x from dining_tables where zone = ${zonePref} limit 1`;
      if (!z) return json({ error: 'المنطقة غير موجودة' }, 400);
    }
    const [branch] = await db()`select id from branches where active = true and deleted_at is null order by id limit 1`;
    const branchId = branch ? Number(branch.id) : 1;
    const hours = await hoursFor(branchId, date);
    // A time after midnight is the night that started the evening before, so the
    // booking lands on the right calendar day instead of in the past.
    const bookedDay = resNightDate(date, time, hours.opens);
    const [{ now }] = await db()`select now() as now`;
    if (new Date(`${bookedDay}T${time}:00+02:00`).getTime() < new Date(now).getTime() - 60000) {
      return json({ error: 'لا يمكن الحجز في وقت مضى' }, 400);
    }
    if (hours.closed) return json({ error: 'المطعم مغلق في هذا اليوم' }, 400);
    if (!resSlots(hours.opens, hours.closes).includes(time)) {
      return json({ error: `الحجز متاح من ${hours.opens} إلى ${hours.closes}` }, 400);
    }
    const [cust] = await db()`select id from customers where phone = ${phone} limit 1`;
    const made = await createReservation({
      branchId, name: name.slice(0, 80), phone, partySize: party, date, time,
      notes: body.notes ? String(body.notes).slice(0, 300) : null,
      source: 'web', status: 'pending', customerId: cust ? cust.id : null,
      zonePref: zonePref || null,
    });
    if (made.error) {
      await audit(req, 'public.reservation.refused', { actorKind: 'customer', entity: 'reservation', meta: { date, time, party } });
      return json({ error: made.error, code: made.waitlist ? 'waitlist' : undefined, waitlist: !!made.waitlist }, made.status || 409);
    }
    await audit(req, 'public.reservation', { actorKind: 'customer', entity: 'reservation', entityId: made.reservation.id, meta: { date, time, party } });
    await emitEvent('reservation', { action: 'created', id: Number(made.reservation.id), date, time, party, source: 'web' }, branchId);
    await notifyStaff({ roles: ['manager', 'cashier'], kind: 'reservation.new',
      title: `حجز أونلاين ${name} — ${date} ${time}`, body: `${party} أفراد · ${phone}`,
      link: '/reservations', branchId });
    await notifyCustomer(cust ? cust.id : null, 'reservation', 'استلمنا حجزك',
      `${date} الساعة ${time} لعدد ${party} — هنأكد الحجز معاك.`);
    return json({ reservation: {
      id: made.reservation.id, code: made.reservation.code, status: made.reservation.status,
      date: String(made.reservation.reserved_at).slice(0, 10), time, party_size: party,
      table_label: (await reservationView(made.reservation.id))?.table_label || null,
    } }, 201);
  }

  const publicResMatch = path.match(/^\/public\/reservations\/([A-Za-z0-9-]+)$/);
  if (publicResMatch && method === 'GET') {
    const code = publicResMatch[1].toUpperCase();
    const phone = String(url.searchParams.get('phone') || '').trim();
    const [r] = await db()`select r.*, t.label as table_label from reservations r
      left join dining_tables t on t.id = r.table_id where upper(r.code) = ${code}`;
    if (!r || !phone || String(r.phone).replace(/\s/g, '') !== phone.replace(/\s/g, '')) {
      return json({ error: 'لا يوجد حجز بهذا الكود وهذا الرقم' }, 404);
    }
    return json({ reservation: {
      code: r.code, status: r.status, name: r.name, party_size: r.party_size,
      reserved_at: r.reserved_at, duration_min: r.duration_min, table_label: r.table_label, notes: r.notes,
    } });
  }

  if (path === '/auth/login' && method === 'POST') {
    const pin = String(body.pin || '').trim();
    if (!pin) return json({ error: 'أدخل رمز الدخول' }, 400);
    if (!/^[0-9]{4,8}$/.test(pin)) return json({ error: 'رمز الدخول غير صحيح' }, 401);

    // Throttle: ten failed attempts from one address in ten minutes locks it out.
    const ip = clientIp(req);
    const [{ fails }] = await db()`select count(*)::int as fails from login_attempts
      where ip = ${ip} and ok = false and created_at > now() - interval '10 minutes'`;
    if (fails >= 10) {
      await audit(req, 'auth.login.throttled', { actorKind: 'system', meta: { ip } });
      return json({ error: 'محاولات كثيرة، حاول بعد عشر دقائق' }, 429);
    }

    const candidates = await db()`select id, name, role, pin, pin_hash from staff where active = true`;
    const staff = candidates.find((s) => pinMatches(pin, s.pin_hash) || (s.pin && String(s.pin) === pin));

    await db()`insert into login_attempts (ip, ok) values (${ip}, ${!!staff})`;
    if (!staff) {
      await audit(req, 'auth.login.failed', { actorKind: 'system', meta: { ip } });
      return json({ error: 'رمز الدخول غير صحيح' }, 401);
    }

    // Upgrade a legacy plain-text PIN the first time it is used.
    if (staff.pin) {
      const hashed = hashPin(pin);
      await db()`update staff set pin_hash = ${hashed}, pin = null where id = ${staff.id}`;
      await db()`update users set pin_hash = ${hashed} where name = ${staff.name} and (pin_hash is null or pin_hash !~ '^scrypt\\$')`;
    }
    await db()`update staff set last_login_at = now() where id = ${staff.id}`;

    const token = sign({ id: staff.id, name: staff.name, role: staff.role, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 });
    await audit(req, 'auth.login', { actor: staff.id, entity: 'staff', entityId: staff.id, meta: { role: staff.role } });
    return json({ token, staff: { id: staff.id, name: staff.name, role: staff.role, permissions: permissionsOf(staff.role) } });
  }

// ---------------------------------------------------------------- customer accounts
// A customer password is scrypt-hashed with its own salt, the same shape as a staff PIN.
function hashCustomerPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function checkCustomerPassword(password, stored) {
  if (!stored || !String(stored).startsWith('scrypt$')) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 3) return false;
  const test = crypto.scryptSync(password, parts[1], 64);
  const known = Buffer.from(parts[2], 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

function publicCustomer(c) {
  return {
    id: c.id, name: c.name, phone: c.phone, email: c.email || '', birthday: c.birthday || null,
    accepts_marketing: !!c.accepts_marketing, preferences: c.preferences || {},
    created_at: c.created_at, last_login_at: c.last_login_at || null,
  };
}

async function issueCustomerToken(req, customer) {
  const token = sign({ kind: 'customer', id: customer.id, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 });
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await db()`insert into customer_sessions (customer_id, token_hash, user_agent, ip, expires_at)
    values (${customer.id}, ${hash}, ${(req.headers.get('user-agent') || '').slice(0, 300)}, ${clientIp(req)},
            now() + interval '30 days')`;
  return token;
}

async function currentCustomer(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const payload = verify(token);
  if (!payload || payload.kind !== 'customer') return null;
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const [session] = await db()`select id from customer_sessions
    where token_hash = ${hash} and revoked_at is null and expires_at > now() limit 1`;
  if (!session) return null;
  const [customer] = await db()`select * from customers where id = ${payload.id} and deleted_at is null limit 1`;
  return customer || null;
}

  // ------------------------------------------------------------ customer portal (section 4)
  // An account is a `customers` row with a password. The token has the same signed
  // shape as a staff token but carries kind: 'customer', and a row in
  // customer_sessions makes logout a real revocation rather than a client-side wish.
  if (path === '/public/account/signup' && method === 'POST') {
    const ip = clientIp(req);
    const [{ recent }] = await db()`select count(*)::int as recent from audit_logs
      where action = 'customer.signup' and ip = ${ip} and created_at > now() - interval '10 minutes'`;
    if (recent >= 5) return json({ error: 'محاولات كثيرة من نفس الجهاز، حاول بعد قليل' }, 429);
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const email = String(body.email || '').trim();
    if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
    if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
    if (password.length < 6) return json({ error: 'كلمة السر ٦ حروف على الأقل' }, 400);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'البريد غير صحيح' }, 400);

    const [existing] = await db()`select * from customers where phone = ${phone} and deleted_at is null limit 1`;
    let customer = existing;
    if (existing) {
      if (existing.password_hash) return json({ error: 'الرقم ده عليه حساب بالفعل، سجّل الدخول' }, 409);
      // Claiming a phone that already ordered needs proof: one of its order codes.
      const [{ orders }] = await db()`select count(*)::int as orders from orders where customer_phone = ${phone}`;
      if (orders > 0) {
        const code = String(body.last_order_code || '').trim().toUpperCase();
        if (!code) return json({ error: 'الرقم ده عليه طلبات قبل كده — اكتب رقم آخر طلب لإثبات إنه رقمك', needs_order_code: true }, 400);
        const [own] = await db()`select id from orders where customer_phone = ${phone} and upper(code) = ${code} limit 1`;
        if (!own) return json({ error: 'رقم الطلب مش مطابق للرقم ده' }, 400);
      }
      await db()`update customers set name = ${name.slice(0, 80)}, email = ${email || existing.email},
          password_hash = ${hashCustomerPassword(password)}, updated_at = now() where id = ${existing.id}`;
      customer = { ...existing, name: name.slice(0, 80), password_hash: 'set' };
    } else {
      [customer] = await db()`insert into customers (org_id, name, phone, email, password_hash)
        values ((select id from orgs order by id limit 1), ${name.slice(0, 80)}, ${phone}, ${email || null},
                ${hashCustomerPassword(password)}) returning *`;
    }
    const token = await issueCustomerToken(req, customer);
    await audit(req, 'customer.signup', { actorKind: 'customer', entity: 'customer', entityId: customer.id });
    return json({ token, customer: publicCustomer(customer) }, 201);
  }

  if (path === '/public/account/login' && method === 'POST') {
    const ip = clientIp(req);
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const [{ fails }] = await db()`select count(*)::int as fails from audit_logs
      where action = 'customer.login.failed' and ip = ${ip} and created_at > now() - interval '10 minutes'`;
    if (fails >= 10) return json({ error: 'محاولات دخول كثيرة، استنى ١٠ دقايق' }, 429);
    const [customer] = await db()`select * from customers where phone = ${phone} and deleted_at is null limit 1`;
    if (!customer || !customer.password_hash || !checkCustomerPassword(password, customer.password_hash)) {
      await audit(req, 'customer.login.failed', { actorKind: 'customer', meta: { phone: phone.slice(0, 6) } });
      return json({ error: 'الرقم أو كلمة السر غير صحيحة' }, 401);
    }
    await db()`update customers set last_login_at = now() where id = ${customer.id}`;
    const token = await issueCustomerToken(req, customer);
    await audit(req, 'customer.login', { actorKind: 'customer', entity: 'customer', entityId: customer.id });
    return json({ token, customer: publicCustomer(customer) });
  }

  if (path === '/public/account/logout' && method === 'POST') {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await db()`update customer_sessions set revoked_at = now() where token_hash = ${hash}`;
    return json({ ok: true });
  }

  if (path.startsWith('/public/account')) {
    const customer = await currentCustomer(req);
    if (!customer) return json({ error: 'الجلسة منتهية، سجّل الدخول من جديد' }, 401);

    if (path === '/public/account' && method === 'GET') {
      const [stats] = await db()`select * from customer_stats where customer_id = ${customer.id}`;
      const [loyalty] = await db()`select points, tier, lifetime_points, referral_code from loyalty_accounts where customer_id = ${customer.id}`;
      const [favs] = await db()`select count(*)::int as n from customer_favorites where customer_id = ${customer.id}`;
      return json({
        customer: publicCustomer(customer),
        stats: stats || { orders_count: 0, spent_total: 0, reservations_count: 0 },
        loyalty: loyalty || null,
        favorites: favs.n,
      });
    }

    if (path === '/public/account' && method === 'PATCH') {
      const tags = Array.isArray(body.dietary) ? body.dietary.slice(0, 8).map((t) => String(t).slice(0, 30)) : null;
      const prefs = tags ? JSON.stringify({ dietary: tags }) : null;
      const [row] = await db()`update customers set
          name = coalesce(${body.name ?? null}, name),
          email = coalesce(${body.email ?? null}, email),
          birthday = coalesce(${body.birthday || null}::date, birthday),
          accepts_marketing = coalesce(${body.accepts_marketing != null ? !!body.accepts_marketing : null}::boolean, accepts_marketing),
          preferences = coalesce(${prefs}::jsonb, preferences),
          updated_at = now()
        where id = ${customer.id} returning *`;
      return json({ customer: publicCustomer(row) });
    }

    if (path === '/public/account/addresses' && method === 'GET') {
      const rows = await db()`select * from addresses where customer_id = ${customer.id} order by is_default desc, id desc`;
      return json({ addresses: rows });
    }
    if (path === '/public/account/addresses' && method === 'POST') {
      const line1 = String(body.line1 || '').trim();
      if (line1.length < 5) return json({ error: 'العنوان قصير جداً' }, 400);
      const [row] = await db()`insert into addresses (customer_id, label, line1, line2, area, city, notes, is_default)
        values (${customer.id}, ${body.label || null}, ${line1.slice(0, 160)}, ${body.line2 || null}, ${body.area || null},
                ${body.city || null}, ${body.notes || null}, ${!!body.is_default}) returning *`;
      if (body.is_default) await db()`update addresses set is_default = false where customer_id = ${customer.id} and id <> ${row.id}`;
      return json({ address: row }, 201);
    }
    const addrMatch = path.match(/^\/public\/account\/addresses\/(\d+)$/);
    if (addrMatch) {
      const id = Number(addrMatch[1]);
      const [own] = await db()`select id from addresses where id = ${id} and customer_id = ${customer.id}`;
      if (!own) return json({ error: 'العنوان غير موجود' }, 404);
      if (method === 'PATCH') {
        const [row] = await db()`update addresses set
            label = coalesce(${body.label ?? null}, label),
            line1 = coalesce(${body.line1 ?? null}, line1),
            line2 = coalesce(${body.line2 ?? null}, line2),
            area = coalesce(${body.area ?? null}, area),
            city = coalesce(${body.city ?? null}, city),
            notes = coalesce(${body.notes ?? null}, notes),
            is_default = coalesce(${body.is_default != null ? !!body.is_default : null}::boolean, is_default)
          where id = ${id} returning *`;
        if (body.is_default) await db()`update addresses set is_default = false where customer_id = ${customer.id} and id <> ${id}`;
        return json({ address: row });
      }
      if (method === 'DELETE') {
        await db()`delete from addresses where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/public/account/orders' && method === 'GET') {
      const rows = await db()`select id, code, status, total, type, created_at, delivery_address,
          (select count(*)::int from order_items oi where oi.order_id = orders.id) as items
        from orders where customer_phone = ${customer.phone} and deleted_at is null
        order by created_at desc limit 30`;
      return json({ orders: rows });
    }
    const reorderMatch = path.match(/^\/public\/account\/orders\/(\d+)\/reorder$/);
    if (reorderMatch && method === 'POST') {
      const id = Number(reorderMatch[1]);
      const [order] = await db()`select id from orders where id = ${id} and customer_phone = ${customer.phone}`;
      if (!order) return json({ error: 'الطلب غير موجود' }, 404);
      const lines = await db()`select oi.item_id, oi.qty, mi.name, mi.price, mi.active, mi.sold_out
        from order_items oi left join menu_items mi on mi.id = oi.item_id where oi.order_id = ${id}`;
      return json({
        items: lines.filter((l) => l.item_id && l.active && !l.sold_out)
          .map((l) => ({ item_id: l.item_id, qty: l.qty, name: l.name, price: Number(l.price) })),
        skipped: lines.filter((l) => !l.item_id || !l.active || l.sold_out).length,
      });
    }

    if (path === '/public/account/reservations' && method === 'GET') {
      const rows = await db()`select id, code, reserved_at, party_size, status, table_id, notes
        from reservations where phone = ${customer.phone} order by reserved_at desc limit 30`;
      return json({ reservations: rows });
    }

    if (path === '/public/account/favorites' && method === 'GET') {
      const rows = await db()`select mi.id, mi.name, mi.price, mi.description, mi.image_url, f.created_at
        from customer_favorites f join menu_items mi on mi.id = f.item_id
        where f.customer_id = ${customer.id} and mi.deleted_at is null order by f.created_at desc`;
      return json({ favorites: rows });
    }
    if (path === '/public/account/favorites' && method === 'POST') {
      const itemId = num(body.item_id);
      const [item] = await db()`select id from menu_items where id = ${itemId} and deleted_at is null`;
      if (!item) return json({ error: 'الصنف غير موجود' }, 404);
      await db()`insert into customer_favorites (customer_id, item_id) values (${customer.id}, ${itemId}) on conflict do nothing`;
      return json({ ok: true }, 201);
    }
    if (path === '/public/account/favorites' && method === 'DELETE') {
      await db()`delete from customer_favorites where customer_id = ${customer.id} and item_id = ${num(body.item_id)}`;
      return json({ ok: true });
    }

    if (path === '/public/account/loyalty' && method === 'GET') {
      const [account] = await db()`select * from loyalty_accounts where customer_id = ${customer.id}`;
      const tx = account
        ? await db()`select delta, reason, kind, created_at, expires_at from loyalty_transactions
            where account_id = ${account.id} order by created_at desc limit 30`
        : [];
      return json({ account: account || null, transactions: tx });
    }

    if (path === '/public/account/coupons' && method === 'GET') {
      const rows = await db()`select c.code, c.kind, c.value, c.min_order, c.ends_at, c.description
        from coupons c
        where c.active and c.deleted_at is null
          and (c.starts_at is null or c.starts_at <= now())
          and (c.ends_at is null or c.ends_at >= now())
          and not exists (select 1 from coupon_redemptions r where r.coupon_id = c.id and r.customer_id = ${customer.id})
        order by c.created_at desc limit 20`;
      return json({ coupons: rows });
    }

    if (path === '/public/account/notifications' && method === 'GET') {
      const rows = await db()`select id, kind, title, body, channel, read_at, created_at from notifications
        where customer_id = ${customer.id} order by created_at desc limit 50`;
      const [{ unread }] = await db()`select count(*)::int as unread from notifications where customer_id = ${customer.id} and read_at is null`;
      return json({ notifications: rows, unread });
    }
    if (path === '/public/account/notifications/read' && method === 'POST') {
      await db()`update notifications set read_at = now() where customer_id = ${customer.id} and read_at is null`;
      return json({ ok: true });
    }

    if (path === '/public/account/dish-reviews' && method === 'POST') {
      const itemId = num(body.item_id);
      const rating = Number(body.rating);
      if (!(rating >= 1 && rating <= 5)) return json({ error: 'التقييم من ١ لـ ٥' }, 400);
      const [bought] = await db()`select o.id from orders o join order_items oi on oi.order_id = o.id
        where o.customer_phone = ${customer.phone} and oi.item_id = ${itemId} and o.status = 'paid'
        order by o.created_at desc limit 1`;
      if (!bought) return json({ error: 'تقدر تقيّم الأصناف اللي طلبتها ودفعت تمنها' }, 400);
      await db()`insert into dish_reviews (customer_id, item_id, order_id, rating, comment)
        values (${customer.id}, ${itemId}, ${bought.id}, ${rating}, ${String(body.comment || '').slice(0, 500) || null})
        on conflict (customer_id, item_id, order_id) do update set rating = excluded.rating, comment = excluded.comment`;
      return json({ ok: true }, 201);
    }
    if (path === '/public/account/delivery-reviews' && method === 'POST') {
      const orderId = num(body.order_id);
      const rating = Number(body.rating);
      if (!(rating >= 1 && rating <= 5)) return json({ error: 'التقييم من ١ لـ ٥' }, 400);
      const [own] = await db()`select id from orders where id = ${orderId} and customer_phone = ${customer.phone}`;
      if (!own) return json({ error: 'الطلب غير موجود' }, 404);
      await db()`insert into delivery_reviews (customer_id, order_id, rating, comment)
        values (${customer.id}, ${orderId}, ${rating}, ${String(body.comment || '').slice(0, 500) || null})
        on conflict (customer_id, order_id) do update set rating = excluded.rating, comment = excluded.comment`;
      return json({ ok: true }, 201);
    }

    if (path === '/public/account/support' && method === 'GET') {
      const rows = await db()`select t.id, t.subject, t.status, t.created_at, t.category,
          (select json_agg(json_build_object('author', m.author_kind, 'body', m.body, 'at', m.created_at) order by m.created_at)
             from ticket_messages m where m.ticket_id = t.id) as messages
        from support_tickets t where t.customer_id = ${customer.id} order by t.created_at desc limit 20`;
      return json({ tickets: rows });
    }
    if (path === '/public/account/support' && method === 'POST') {
      const subject = String(body.subject || '').trim();
      const message = String(body.body || '').trim();
      if (subject.length < 3) return json({ error: 'اكتب موضوع الشكوى' }, 400);
      if (message.length < 10) return json({ error: 'اكتب تفاصيل الشكوى' }, 400);
      const kind = ['complaint', 'support', 'feedback'].includes(body.category) ? body.category : 'complaint';
      const [ticket] = await db()`insert into support_tickets (customer_id, subject, status, priority, category)
        values (${customer.id}, ${subject.slice(0, 140)}, 'open', 'normal', ${kind}) returning id`;
      await db()`insert into ticket_messages (ticket_id, author_kind, author_id, body)
        values (${ticket.id}, 'customer', ${customer.id}, ${message.slice(0, 2000)})`;
      await emitEvent('feedback', { action: 'ticket', id: Number(ticket.id) });
      await notifyStaff({ roles: ['manager'], kind: 'feedback.new',
        title: `شكوى جديدة: ${subject.slice(0, 80)}`, body: message.slice(0, 160), link: '/customers' });
      return json({ ticket: { id: ticket.id } }, 201);
    }

    return json({ error: 'المسار غير موجود' }, 404);
  }

  // everything below needs a token
  const auth = verify((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!auth) return json({ error: 'الجلسة منتهية، سجّل الدخول من جديد' }, 401);

  // Server-side authorization: the role in the signed token decides, never the UI.
  await loadPermOverrides();
  const needed = permissionFor(path, method);
  // A driver moves their own runs only; the delivery handler checks ownership.
  const driverOwnDelivery = auth.role === 'driver' && method === 'POST' && /^\/delivery\/\d+\/status$/.test(path);
  if (!can(auth.role, needed) && needed !== 'hr.self' && !driverOwnDelivery) {
    await audit(req, 'authz.denied', { actor: auth.id, entity: path, entityId: auth.id, meta: { permission: needed, role: auth.role, method } });
    return json({ error: 'غير مصرح لك بهذا الإجراء', code: 'forbidden', permission: needed }, 403);
  }

  try {
    if (path === '/bootstrap' && method === 'GET') {
      const canSeeStaff = can(auth.role, 'staff.read');
      const [settings, staff, categories, items, tables, ingredients, openOrders, unreadNotes] = await Promise.all([
        getSettings(),
        canSeeStaff
          ? db()`select id, name, role, active from staff order by id`
          : db()`select id, name, role, active from staff where id = ${auth.id}`,
        db()`select * from categories order by sort, id`,
        db()`select * from menu_items order by sort, id`,
        db()`select * from dining_tables order by id`,
        db()`select * from ingredients order by name`,
        db()`select count(*)::int as n from orders where status in ('open','preparing','ready','served')`,
        db()`select count(*)::int as n from notifications where customer_id is null and read_at is null and staff_id = ${auth.id}`,
      ]);
      const low = ingredients.filter((i) => Number(i.qty) <= Number(i.low_threshold));
      // Branch menu: a branch can hide a dish or sell it at its own price.
      const branchId = await myBranchId(auth);
      const [branch] = branchId ? await db()`select id, name, code, tax_rate, service_rate from branches where id = ${branchId}` : [null];
      const overrides = branchId
        ? await db()`select item_id, available, price_override from branch_menu_items where branch_id = ${branchId}`
        : [];
      const ov = new Map(overrides.map((o) => [Number(o.item_id), o]));
      const branchItems = items
        .filter((i) => (ov.get(Number(i.id)) ? ov.get(Number(i.id)).available !== false : true))
        .map((i) => {
          const o = ov.get(Number(i.id));
          return o && o.price_override != null ? { ...i, price: o.price_override, base_price: i.price } : i;
        });
      return json({
        settings,
        staff,
        categories,
        items: branchItems,
        branch: branch || null,
        tables,
        ingredients,
        low_stock: low,
        open_orders: openOrders[0].n,
        notifications_unread: unreadNotes[0].n,
        me: {
          id: auth.id,
          name: auth.name,
          role: auth.role,
          permissions: permissionsOf(auth.role),
        },
      });
    }

    // ---------- realtime channel (section 28) ----------
    // One request, held open on the server: it answers the moment something the
    // screen cares about happens, so a new order lands on the kitchen board in about
    // a second instead of waiting for the next poll.
    if (path === '/realtime/poll' && method === 'GET') {
      const topics = String(url.searchParams.get('topics') || '')
        .split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
      let cursor = Math.max(0, num(url.searchParams.get('since'), 0));
      const [head] = await db()`select coalesce(max(id), 0)::bigint as id from realtime_events`;
      // A screen that has no cursor starts from now, not from the whole history.
      if (!cursor) cursor = Number(head.id);
      let seen = Math.max(cursor, Number(head.id));
      const deadline = Date.now() + REALTIME_WAIT_MS;
      let events = [];
      while (Date.now() < deadline) {
        const rows = topics.length
          ? await db()`select id, topic, payload, created_at from realtime_events
              where id > ${cursor} and topic = any(${topics}::text[]) order by id limit 50`
          : await db()`select id, topic, payload, created_at from realtime_events
              where id > ${cursor} order by id limit 50`;
        if (rows.length) {
          events = rows;
          seen = Number(rows[rows.length - 1].id);
          break;
        }
        // Nothing for this screen: move past everything that is not ours, so the
        // next turn of the loop does not read the same unrelated rows again.
        const [latest] = await db()`select coalesce(max(id), 0)::bigint as id from realtime_events`;
        if (Number(latest.id) > cursor) {
          cursor = Number(latest.id);
          seen = Math.max(seen, cursor);
        }
        await new Promise((resolve) => setTimeout(resolve, REALTIME_TICK_MS));
      }
      return json({ events, cursor: Math.max(seen, cursor), server_now: new Date().toISOString() });
    }

    // ---------- staff notification centre (section 21) ----------
    if (path === '/notifications' && method === 'GET') {
      const uid = await userIdOf(auth);
      const mine = db()`select id, kind, title, body, link, read_at, created_at from notifications
        where customer_id is null and (staff_id = ${auth.id} or (${uid}::int is not null and user_id = ${uid}::int))
        order by created_at desc limit 40`;
      const counted = db()`select count(*)::int as unread from notifications
        where customer_id is null and read_at is null
          and (staff_id = ${auth.id} or (${uid}::int is not null and user_id = ${uid}::int))`;
      const [rows, counter] = await Promise.all([mine, counted]);
      return json({ notifications: rows, unread: counter[0].unread });
    }
    if (path === '/notifications/read' && method === 'POST') {
      const uid = await userIdOf(auth);
      const ids = Array.isArray(body.ids) ? body.ids.map((v) => num(v)).filter(Boolean).slice(0, 100) : [];
      const rows = ids.length
        ? await db()`update notifications set read_at = now()
            where read_at is null and id = any(${ids}::int[]) and customer_id is null
              and (staff_id = ${auth.id} or (${uid}::int is not null and user_id = ${uid}::int)) returning id`
        : await db()`update notifications set read_at = now()
            where read_at is null and customer_id is null
              and (staff_id = ${auth.id} or (${uid}::int is not null and user_id = ${uid}::int)) returning id`;
      return json({ read: rows.length });
    }

    // ---------- storefront content: banners, homepage text, SEO (section 18) ----------
    if (path === '/site/banners' && method === 'GET') {
      const rows = await db()`select * from banners where deleted_at is null order by position, sort, id desc`;
      return json({ banners: rows, count: rows.length });
    }

    if (path === '/site/banners' && method === 'POST') {
      const title = String(body.title || '').trim();
      if (title.length < 2) return json({ error: 'عنوان البانر مطلوب' }, 400);
      const position = ['top', 'menu', 'footer'].includes(body.position) ? body.position : 'top';
      const [row] = await db()`insert into banners (title, subtitle, image_url, link_url, position, active, starts_at, ends_at, sort)
        values (${title.slice(0, 120)}, ${body.subtitle || null}, ${body.image_url || null}, ${body.link_url || null},
                ${position}, ${body.active !== false}, ${body.starts_at || null}::timestamptz, ${body.ends_at || null}::timestamptz,
                ${num(body.sort, 0)})
        returning *`;
      await audit(req, 'site.banner.create', { actor: auth.id, entity: 'banner', entityId: row.id });
      return json({ banner: row }, 201);
    }

    const bannerMatch = path.match(/^\/site\/banners\/(\d+)$/);
    if (bannerMatch) {
      const id = Number(bannerMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update banners set
            title = coalesce(${body.title ?? null}, title),
            subtitle = coalesce(${body.subtitle ?? null}, subtitle),
            image_url = coalesce(${body.image_url ?? null}, image_url),
            link_url = coalesce(${body.link_url ?? null}, link_url),
            position = coalesce(${body.position || null}, position),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active),
            sort = coalesce(${body.sort != null ? num(body.sort) : null}::int, sort),
            starts_at = coalesce(${body.starts_at || null}::timestamptz, starts_at),
            ends_at = coalesce(${body.ends_at || null}::timestamptz, ends_at)
          where id = ${id} and deleted_at is null returning *`;
        return row ? json({ banner: row }) : json({ error: 'البانر غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update banners set active = false, deleted_at = now() where id = ${id}`;
        await audit(req, 'site.banner.delete', { actor: auth.id, entity: 'banner', entityId: id });
        return json({ ok: true });
      }
    }

    if (path === '/site/content' && method === 'GET') {
      const st = await getSettings();
      return json({ content: {
        restaurant_name: st.restaurant_name || '',
        hero_title: st.hero_title || '',
        hero_subtitle: st.hero_subtitle || '',
        about_text: st.about_text || '',
        tagline: st.tagline || '',
        brand_story: st.brand_story || '',
        history_text: st.history_text || '',
        mission_text: st.mission_text || '',
        vision_text: st.vision_text || '',
        philosophy_text: st.philosophy_text || '',
        sourcing_text: st.sourcing_text || '',
        email: st.email || '',
        instagram: st.instagram || '',
        facebook: st.facebook || '',
        tiktok: st.tiktok || '',
        whatsapp: st.whatsapp || '',
        map_query: st.map_query || '',
        phone: st.phone || '',
        address: st.address || '',
        hours: st.hours || '',
        seo_title: st.seo_title || '',
        seo_description: st.seo_description || '',
        seo_keywords: st.seo_keywords || '',
        og_image: st.og_image || '',
      } });
    }

    if (path === '/site/content' && method === 'PATCH') {
      const allowed = ['restaurant_name', 'hero_title', 'hero_subtitle', 'about_text', 'phone', 'address', 'hours',
        'seo_title', 'seo_description', 'seo_keywords', 'og_image',
        // section 3: the story, the people and the ways to reach the restaurant
        'tagline', 'brand_story', 'history_text', 'mission_text', 'vision_text', 'philosophy_text',
        'sourcing_text', 'email', 'instagram', 'facebook', 'tiktok', 'whatsapp', 'map_query'];
      const longKeys = new Set(['seo_description', 'about_text', 'brand_story', 'history_text', 'mission_text',
        'vision_text', 'philosophy_text', 'sourcing_text']);
      for (const k of allowed) {
        if (body[k] === undefined) continue;
        const v = String(body[k] ?? '').slice(0, longKeys.has(k) ? 2000 : 200);
        await db()`insert into settings (key, value) values (${k}, ${v})
          on conflict (key) do update set value = excluded.value`;
      }
      await audit(req, 'site.content.update', { actor: auth.id, meta: { keys: Object.keys(body || {}) } });
      return json({ ok: true });
    }

    // ---------- site content: chefs, gallery, journal, messages (section 3) ----------
    if (path === '/site/chefs' && method === 'GET') {
      const rows = await db()`select * from site_chefs order by sort, id`;
      return json({ chefs: rows, count: rows.length });
    }
    if (path === '/site/chefs' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (name.length < 2) return json({ error: 'اسم الشيف مطلوب' }, 400);
      const [row] = await db()`insert into site_chefs (name, role, bio, image_url, sort, active)
        values (${name.slice(0, 80)}, ${body.role || null}, ${body.bio || null}, ${body.image_url || null},
                ${num(body.sort, 0)}, ${body.active !== false})
        returning *`;
      await audit(req, 'site.chef.create', { actor: auth.id, entity: 'site_chef', entityId: row.id });
      return json({ chef: row }, 201);
    }
    const chefMatch = path.match(/^\/site\/chefs\/(\d+)$/);
    if (chefMatch) {
      const id = Number(chefMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update site_chefs set
            name = coalesce(${body.name ?? null}, name),
            role = coalesce(${body.role ?? null}, role),
            bio = coalesce(${body.bio ?? null}, bio),
            image_url = coalesce(${body.image_url ?? null}, image_url),
            sort = coalesce(${body.sort != null ? num(body.sort) : null}::int, sort),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} returning *`;
        return row ? json({ chef: row }) : json({ error: 'الشيف غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`delete from site_chefs where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/site/gallery' && method === 'GET') {
      const rows = await db()`select * from site_gallery order by sort, id`;
      return json({ gallery: rows, count: rows.length });
    }
    if (path === '/site/gallery' && method === 'POST') {
      const image = String(body.image_url || '').trim();
      if (!image) return json({ error: 'رابط الصورة مطلوب' }, 400);
      const kind = ['food', 'interior', 'chef', 'video'].includes(body.kind) ? body.kind : 'food';
      const [row] = await db()`insert into site_gallery (title, kind, image_url, caption, sort, active)
        values (${String(body.title || '').slice(0, 120) || null}, ${kind}, ${image.slice(0, 400)},
                ${body.caption || null}, ${num(body.sort, 0)}, ${body.active !== false})
        returning *`;
      return json({ image: row }, 201);
    }
    const galleryMatch = path.match(/^\/site\/gallery\/(\d+)$/);
    if (galleryMatch) {
      const id = Number(galleryMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update site_gallery set
            title = coalesce(${body.title ?? null}, title),
            kind = coalesce(${body.kind || null}, kind),
            image_url = coalesce(${body.image_url ?? null}, image_url),
            caption = coalesce(${body.caption ?? null}, caption),
            sort = coalesce(${body.sort != null ? num(body.sort) : null}::int, sort),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} returning *`;
        return row ? json({ image: row }) : json({ error: 'الصورة غير موجودة' }, 404);
      }
      if (method === 'DELETE') {
        await db()`delete from site_gallery where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/site/articles' && method === 'GET') {
      const rows = await db()`select * from site_articles order by published_at desc, id desc`;
      return json({ articles: rows, count: rows.length });
    }
    if (path === '/site/articles' && method === 'POST') {
      const title = String(body.title || '').trim();
      if (title.length < 3) return json({ error: 'عنوان المقال مطلوب' }, 400);
      const kind = ['story', 'recipe', 'news'].includes(body.kind) ? body.kind : 'story';
      const slug = (String(body.slug || '').trim() || title)
        .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || `post-${Date.now()}`;
      const [row] = await db()`insert into site_articles (slug, title, kind, excerpt, body, image_url, active)
        values (${slug}, ${title.slice(0, 160)}, ${kind}, ${body.excerpt || null}, ${body.body || null},
                ${body.image_url || null}, ${body.active !== false})
        on conflict (slug) do nothing returning *`;
      return row ? json({ article: row }, 201) : json({ error: 'الرابط مستخدم بالفعل' }, 409);
    }
    const articleMatch = path.match(/^\/site\/articles\/(\d+)$/);
    if (articleMatch) {
      const id = Number(articleMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update site_articles set
            title = coalesce(${body.title ?? null}, title),
            kind = coalesce(${body.kind || null}, kind),
            excerpt = coalesce(${body.excerpt ?? null}, excerpt),
            body = coalesce(${body.body ?? null}, body),
            image_url = coalesce(${body.image_url ?? null}, image_url),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} returning *`;
        return row ? json({ article: row }) : json({ error: 'المقال غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`delete from site_articles where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/site/messages' && method === 'GET') {
      const only = url.searchParams.get('handled');
      const rows = only === '0'
        ? await db()`select * from site_messages where handled = false order by created_at desc limit 100`
        : only === '1'
          ? await db()`select * from site_messages where handled = true order by created_at desc limit 100`
          : await db()`select * from site_messages order by created_at desc limit 100`;
      const [open] = await db()`select count(*)::int as n from site_messages where handled = false`;
      return json({ messages: rows, open: open.n });
    }
    const messageMatch = path.match(/^\/site\/messages\/(\d+)$/);
    if (messageMatch && method === 'PATCH') {
      const id = Number(messageMatch[1]);
      const [row] = await db()`update site_messages set handled = coalesce(${body.handled != null ? !!body.handled : null}::boolean, handled)
        where id = ${id} returning *`;
      return row ? json({ message: row }) : json({ error: 'الرسالة غير موجودة' }, 404);
    }
    if (path === '/site/newsletter' && method === 'GET') {
      const rows = await db()`select id, email, active, created_at from newsletter_subscribers order by created_at desc limit 200`;
      const [agg] = await db()`select count(*)::int as total, count(*) filter (where active)::int as active from newsletter_subscribers`;
      return json({ subscribers: rows, total: agg.total, active: agg.active });
    }

    // ---------- promotions, combos and bundles (section 18) ----------
    if (path === '/promotions' && method === 'GET') {
      const rows = await db()`select p.*, mi.name as item_name, c.name as category_name,
          (select count(*)::int from promotion_uses u where u.promotion_id = p.id) as uses,
          (select coalesce(sum(u.amount), 0) from promotion_uses u where u.promotion_id = p.id) as given
        from promotions p
        left join menu_items mi on mi.id = p.target_item_id
        left join categories c on c.id = p.target_category_id
        where p.deleted_at is null order by p.priority desc, p.id desc`;
      return json({ promotions: rows.map((p) => ({ ...p, live: promoInWindow(p) && p.active })), count: rows.length });
    }

    if (path === '/promotions' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (name.length < 2) return json({ error: 'اسم العرض مطلوب' }, 400);
      const kind = ['percent', 'fixed', 'bogo', 'free_delivery'].includes(body.kind) ? body.kind : 'percent';
      const scope = ['order', 'item', 'category'].includes(body.scope) ? body.scope : 'order';
      const value = num(body.value, 0);
      if (kind === 'percent' && (value <= 0 || value > 100)) return json({ error: 'نسبة الخصم بين ١ و١٠٠' }, 400);
      if (kind === 'fixed' && value <= 0) return json({ error: 'قيمة الخصم مطلوبة' }, 400);
      if (scope === 'item' && !num(body.target_item_id)) return json({ error: 'اختر الصنف' }, 400);
      if (scope === 'category' && !num(body.target_category_id)) return json({ error: 'اختر القسم' }, 400);
      if (kind === 'bogo' && (!num(body.buy_qty) || !num(body.get_qty))) return json({ error: 'حدد الكمية المشتراة والمجانية' }, 400);
      const days = Array.isArray(body.days) && body.days.length ? body.days.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6) : null;
      const [row] = await db()`insert into promotions (name, kind, scope, target_item_id, target_category_id, value, buy_qty, get_qty,
          min_order, days, start_time, end_time, starts_at, ends_at, active, priority, stackable, note, created_by)
        values (${name.slice(0, 120)}, ${kind}, ${scope},
          ${scope === 'item' ? num(body.target_item_id) : null}::int,
          ${scope === 'category' ? num(body.target_category_id) : null}::int,
          ${value}, ${num(body.buy_qty, 0)}, ${num(body.get_qty, 0)}, ${num(body.min_order, 0)},
          ${days}::int[], ${body.start_time || null}::time, ${body.end_time || null}::time,
          ${body.starts_at || null}::timestamptz, ${body.ends_at || null}::timestamptz,
          true, ${num(body.priority, 0)}, ${!!body.stackable}, ${body.note || null}, ${await userIdOf(auth)})
        returning *`;
      await audit(req, 'promotion.create', { actor: auth.id, entity: 'promotion', entityId: row.id, meta: { kind, scope, value } });
      return json({ promotion: row }, 201);
    }

    if (path === '/promotions/preview' && method === 'POST') {
      const ids = (Array.isArray(body.items) ? body.items : []).map((i) => num(i.item_id)).filter(Boolean);
      if (!ids.length) return json({ error: 'أضف صنفاً أولاً' }, 400);
      const menu = await db()`select id, price, category_id from menu_items where id = any(${ids}::int[])`;
      const byId = new Map(menu.map((m) => [Number(m.id), m]));
      const lines = (body.items || []).map((i) => {
        const m = byId.get(num(i.item_id));
        return m ? { item_id: m.id, category_id: m.category_id, price: Number(m.price), qty: num(i.qty, 1) } : null;
      }).filter(Boolean);
      const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
      const promos = await listActivePromotions();
      const res = computePromotions(promos, lines, subtotal, num(body.delivery_fee, 0));
      return json({ subtotal: Math.round(subtotal * 100) / 100, ...res });
    }

    const promoMatch = path.match(/^\/promotions\/(\d+)$/);
    if (promoMatch) {
      const id = Number(promoMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update promotions set
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active),
            priority = coalesce(${body.priority != null ? num(body.priority) : null}::int, priority),
            stackable = coalesce(${body.stackable != null ? !!body.stackable : null}::boolean, stackable),
            starts_at = coalesce(${body.starts_at || null}::timestamptz, starts_at),
            ends_at = coalesce(${body.ends_at || null}::timestamptz, ends_at),
            note = coalesce(${body.note ?? null}, note)
          where id = ${id} and deleted_at is null returning *`;
        return row ? json({ promotion: row }) : json({ error: 'العرض غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update promotions set active = false, deleted_at = now() where id = ${id}`;
        await audit(req, 'promotion.delete', { actor: auth.id, entity: 'promotion', entityId: id });
        return json({ ok: true });
      }
    }

    if (path === '/combos' && method === 'GET') {
      const rows = await db()`select mi.id, mi.name, mi.price, mi.category_id, mi.active, c.name as category_name,
          (select count(*)::int from combo_items ci where ci.menu_item_id = mi.id) as parts
        from menu_items mi left join categories c on c.id = mi.category_id
        where mi.is_combo = true and mi.deleted_at is null order by mi.name`;
      const parts = await db()`select ci.menu_item_id, ci.component_item_id, ci.qty, mi.name, mi.price
        from combo_items ci join menu_items mi on mi.id = ci.component_item_id
        where ci.menu_item_id = any(${rows.map((r) => r.id).length ? rows.map((r) => r.id) : [0]}::int[])`;
      const byCombo = new Map();
      for (const p of parts) {
        if (!byCombo.has(p.menu_item_id)) byCombo.set(p.menu_item_id, []);
        byCombo.get(p.menu_item_id).push(p);
      }
      return json({ combos: rows.map((r) => ({ ...r, components: byCombo.get(r.id) || [] })), count: rows.length });
    }

    if (path === '/combos' && method === 'POST') {
      const name = String(body.name || '').trim();
      const price = num(body.price, 0);
      const components = (Array.isArray(body.components) ? body.components : []).filter((c) => num(c.item_id) > 0 && num(c.qty) > 0);
      if (name.length < 2) return json({ error: 'اسم الكومبو مطلوب' }, 400);
      if (price <= 0) return json({ error: 'سعر الكومبو مطلوب' }, 400);
      if (components.length < 2) return json({ error: 'الكومبو يحتاج صنفين على الأقل' }, 400);
      const catId = num(body.category_id) || null;
      const [row] = await db()`insert into menu_items (category_id, name, description, price, active, is_combo)
        values (${catId}::int, ${name.slice(0, 120)}, ${body.description || null}, ${price}, true, true)
        returning id`;
      for (const c of components) {
        await db()`insert into combo_items (menu_item_id, component_item_id, qty)
          values (${row.id}, ${num(c.item_id)}, ${num(c.qty, 1)})`;
      }
      await audit(req, 'combo.create', { actor: auth.id, entity: 'menu_item', entityId: row.id, meta: { price } });
      const [fresh] = await db()`select * from menu_items where id = ${row.id}`;
      return json({ combo: fresh }, 201);
    }

    const comboMatch = path.match(/^\/combos\/(\d+)$/);
    if (comboMatch) {
      const id = Number(comboMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update menu_items set
            name = coalesce(${body.name ?? null}, name),
            price = coalesce(${body.price != null ? num(body.price) : null}, price),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} and is_combo = true returning *`;
        if (Array.isArray(body.components)) {
          await db()`delete from combo_items where menu_item_id = ${id}`;
          for (const c of body.components.filter((x) => num(x.item_id) > 0 && num(x.qty) > 0)) {
            await db()`insert into combo_items (menu_item_id, component_item_id, qty) values (${id}, ${num(c.item_id)}, ${num(c.qty, 1)})`;
          }
        }
        return row ? json({ combo: row }) : json({ error: 'الكومبو غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update menu_items set active = false, deleted_at = now() where id = ${id} and is_combo = true`;
        return json({ ok: true });
      }
    }

    // ---------- loyalty, rewards, coupons and gift cards (section 17) ----------
    if (path === '/loyalty/tiers' && method === 'GET') {
      const { tiers } = await loyaltyTierOf(0);
      return json({ tiers });
    }

    if (path === '/loyalty/accounts' && method === 'GET') {
      const search = String(url.searchParams.get('q') || '').trim();
      const like = '%' + search + '%';
      const rows = await db()`select c.id as customer_id, c.name, c.phone, c.birthday,
          coalesce(a.id, 0) as account_id, coalesce(a.points, 0)::int as points,
          coalesce(a.lifetime_points, 0)::int as lifetime_points, coalesce(a.tier, 'bronze') as tier,
          a.referral_code, a.joined_at,
          (select max(created_at) from loyalty_transactions t where t.account_id = a.id) as last_activity,
          (select count(*)::int from orders o where o.status = 'paid'
             and (o.customer_id = c.id or (c.phone is not null and o.customer_phone = c.phone))) as orders
        from customers c left join loyalty_accounts a on a.customer_id = c.id
        where c.deleted_at is null and (${search} = '' or c.name ilike ${like} or c.phone ilike ${like})
        order by coalesce(a.lifetime_points, 0) desc, c.name limit 200`;
      return json({ accounts: rows, count: rows.length });
    }

    if (path === '/loyalty/summary' && method === 'GET') {
      const [tot] = await db()`select
          (select count(*)::int from loyalty_accounts) as members,
          (select coalesce(sum(points), 0)::int from loyalty_accounts) as points_outstanding,
          (select count(*)::int from loyalty_accounts where tier <> 'bronze') as upgraded,
          (select count(*)::int from loyalty_accounts where referred_by is not null) as referred,
          (select count(*)::int from loyalty_transactions where kind = 'redeem') as redemptions,
          (select coalesce(sum(-delta), 0)::int from loyalty_transactions where kind = 'expire') as expired`;
      const byTier = await db()`select tier, count(*)::int as n, coalesce(sum(points), 0)::int as points
        from loyalty_accounts group by 1`;
      const [cp] = await db()`select (select count(*)::int from coupons where deleted_at is null) as coupons,
          (select count(*)::int from coupons where deleted_at is null and active) as active_coupons,
          (select coalesce(sum(amount), 0) from coupon_redemptions) as coupon_discount,
          (select coalesce(sum(balance), 0) from gift_cards where status = 'active') as gift_balance,
          (select count(*)::int from gift_cards where status = 'active') as gift_cards`;
      return json({ summary: { ...tot, ...cp }, byTier });
    }

    const loyaltyAccountMatch = path.match(/^\/loyalty\/accounts\/(\d+)(?:\/(adjust))?$/);
    if (loyaltyAccountMatch) {
      const customerId = Number(loyaltyAccountMatch[1]);
      const action = loyaltyAccountMatch[2];
      const [customer] = await db()`select id, name, phone, birthday from customers where id = ${customerId}`;
      if (!customer) return json({ error: 'العميل غير موجود' }, 404);
      if (action === 'adjust' && method === 'POST') {
        const delta = Math.trunc(num(body.points, 0));
        const note = String(body.note || '').trim();
        if (!delta) return json({ error: 'أدخل عدد النقاط' }, 400);
        if (Math.abs(delta) > 10000) return json({ error: 'أقصى تعديل يدوي ١٠٠٠٠ نقطة' }, 400);
        if (note.length < 3) return json({ error: 'سبب التعديل مطلوب' }, 400);
        const acc = await ensureLoyaltyAccount(customerId);
        if (delta < 0 && Number(acc.points) + delta < 0) return json({ error: 'النقاط أقل من الرصيد' }, 400);
        const res = await addLoyaltyPoints(acc.id, delta, 'adjust', { reason: 'تعديل يدوي', note, createdBy: await userIdOf(auth) });
        await audit(req, 'loyalty.adjust', { actor: auth.id, entity: 'customer', entityId: customerId, meta: { delta, note } });
        return json({ account: res });
      }
      if (method === 'GET') {
        const acc = await ensureLoyaltyAccount(customerId);
        const { tiers, tier } = await loyaltyTierOf(acc.lifetime_points);
        const history = await db()`select t.*, o.code as order_code from loyalty_transactions t
          left join orders o on o.id = t.order_id
          where t.account_id = ${acc.id} order by t.created_at desc limit 200`;
        const couponsUsed = await db()`select r.*, c.code from coupon_redemptions r
          join coupons c on c.id = r.coupon_id
          where r.customer_id = ${customerId} or (${customer.phone}::text is not null and r.customer_phone = ${customer.phone})
          order by r.created_at desc limit 50`;
        const cards = await db()`select id, code, initial_amount, balance, status, created_at, expires_at
          from gift_cards where customer_id = ${customerId} order by created_at desc limit 20`;
        const [referral] = await db()`select a.referred_by, r.customer_id as referrer_id, rc.name as referrer_name, rc.phone as referrer_phone
          from loyalty_accounts a
          left join loyalty_accounts r on r.id = a.referred_by
          left join customers rc on rc.id = r.customer_id
          where a.customer_id = ${customerId}`;
        const nextTier = tiers.find((t) => Number(t.min_points) > Number(acc.lifetime_points)) || null;
        return json({ customer, account: acc, tier, tiers, next_tier: nextTier, history, coupons: couponsUsed, gift_cards: cards, referral: referral || null });
      }
    }

    if (path === '/loyalty/preview' && method === 'POST') {
      const subtotal = Math.max(0, num(body.subtotal, 0));
      let coupon = null;
      let couponDiscount = 0;
      if (body.coupon) {
        const v = await validateCoupon(body.coupon, subtotal, { customerId: num(body.customer_id) || null, phone: body.phone || null });
        if (!v.valid) return json({ error: v.error }, 400);
        coupon = v.coupon;
        couponDiscount = v.discount;
      }
      let pointsUsed = 0;
      let pointsDiscount = 0;
      let balance = 0;
      let rate = 0.05;
      const customerId = num(body.customer_id) || (body.phone
        ? (await db()`select id from customers where phone = ${String(body.phone)} limit 1`)[0]?.id
        : null);
      if (customerId) {
        const acc = await ensureLoyaltyAccount(customerId);
        const { tier } = await loyaltyTierOf(acc.lifetime_points);
        rate = Number(tier.redeem_rate) || 0.05;
        balance = Number(acc.points);
        const room = Math.max(0, subtotal - couponDiscount);
        const want = Math.floor(num(body.points, 0));
        pointsUsed = Math.max(0, Math.min(want, balance, Math.floor(room / rate)));
        pointsDiscount = Math.round(pointsUsed * rate * 100) / 100;
      }
      return json({ coupon: coupon ? { id: coupon.id, code: coupon.code, kind: coupon.kind, value: coupon.value } : null,
        coupon_discount: couponDiscount, points_balance: balance, redeem_rate: rate,
        points_used: pointsUsed, points_discount: pointsDiscount,
        discount: Math.min(subtotal, couponDiscount + pointsDiscount) });
    }

    if (path === '/loyalty/birthday-run' && method === 'POST') {
      const rows = await db()`select a.id as account_id, a.tier, c.id as customer_id, c.name
        from loyalty_accounts a join customers c on c.id = a.customer_id
        where c.birthday is not null and c.deleted_at is null
          and extract(month from c.birthday) = extract(month from (now() at time zone ${TZ}))
          and (a.birthday_year is null or a.birthday_year <> extract(year from (now() at time zone ${TZ}))::int)`;
      const granted = [];
      for (const r of rows) {
        const gift = { bronze: 100, silver: 150, gold: 200, platinum: 250 }[r.tier] || 100;
        await addLoyaltyPoints(r.account_id, gift, 'birthday', { reason: `هدية عيد ميلاد ${new Date().getFullYear()}` });
        await db()`update loyalty_accounts set birthday_year = extract(year from (now() at time zone ${TZ}))::int where id = ${r.account_id}`;
        granted.push({ customer_id: r.customer_id, name: r.name, points: gift });
      }
      if (granted.length) await audit(req, 'loyalty.birthday', { actor: auth.id, meta: { granted: granted.length } });
      return json({ granted, count: granted.length });
    }

    if (path === '/loyalty/expire-run' && method === 'POST') {
      const stale = await db()`select t.id, t.account_id, t.delta from loyalty_transactions t
        where t.kind = 'earn' and t.expired_at is null and t.expires_at is not null
          and t.expires_at < now() and t.delta > 0`;
      let expiredPoints = 0;
      const touched = new Set();
      for (const t of stale) {
        const [acc] = await db()`select points from loyalty_accounts where id = ${t.account_id}`;
        const take = Math.min(Number(t.delta), Number(acc?.points || 0));
        if (take > 0) {
          await addLoyaltyPoints(t.account_id, -take, 'expire', { reason: 'انتهاء صلاحية نقاط', note: `قيد رقم ${t.id}` });
          expiredPoints += take;
        }
        await db()`update loyalty_transactions set expired_at = now() where id = ${t.id}`;
        touched.add(t.account_id);
      }
      if (expiredPoints) await audit(req, 'loyalty.expire', { actor: auth.id, meta: { expiredPoints } });
      return json({ expired_points: expiredPoints, accounts: touched.size, rows: stale.length });
    }

    if (path === '/loyalty/referrals' && method === 'GET') {
      const rows = await db()`select a.id, a.referral_code, a.points, a.tier, c.id as customer_id, c.name, c.phone,
          (select count(*)::int from loyalty_accounts r where r.referred_by = a.id) as invited,
          (select count(*)::int from loyalty_transactions t where t.account_id = a.id and t.kind = 'referral') as rewarded
        from loyalty_accounts a join customers c on c.id = a.customer_id
        where a.referral_code is not null
        order by invited desc, a.points desc limit 200`;
      const joined = await db()`select a.id, a.referral_code, rc.name as referrer, c.name as invited, c.phone as invited_phone,
          a.joined_at, (select count(*)::int from orders o where o.status = 'paid'
            and (o.customer_id = c.id or (c.phone is not null and o.customer_phone = c.phone))) as invited_orders
        from loyalty_accounts a
        join loyalty_accounts r on r.id = a.referred_by
        left join customers rc on rc.id = r.customer_id
        join customers c on c.id = a.customer_id
        order by a.joined_at desc limit 100`;
      return json({ referrals: rows, invited: joined });
    }

    if (path === '/loyalty/referrals/claim' && method === 'POST') {
      const code = String(body.code || '').trim().toUpperCase();
      const customerId = num(body.customer_id) || null;
      if (!customerId) return json({ error: 'اختر العميل' }, 400);
      if (!code) return json({ error: 'أدخل كود الإحالة' }, 400);
      const [referrer] = await db()`select a.*, c.name from loyalty_accounts a join customers c on c.id = a.customer_id
        where upper(a.referral_code) = ${code}`;
      if (!referrer) return json({ error: 'كود الإحالة غير موجود' }, 404);
      const acc = await ensureLoyaltyAccount(customerId);
      if (referrer.customer_id === customerId) return json({ error: 'لا يمكن إحالة نفسك' }, 400);
      if (acc.referred_by) return json({ error: 'هذا العميل مسجّل بإحالة من قبل' }, 400);
      const [paid] = await db()`select count(*)::int as n from orders o join customers c on c.id = ${customerId}
        where o.status = 'paid' and (o.customer_id = ${customerId} or (c.phone is not null and o.customer_phone = c.phone))`;
      if (Number(paid.n) > 0) return json({ error: 'الإحالة تُسجّل قبل أول طلب مدفوع فقط' }, 400);
      await db()`update loyalty_accounts set referred_by = ${referrer.id}, updated_at = now() where id = ${acc.id}`;
      await audit(req, 'loyalty.referral', { actor: auth.id, entity: 'customer', entityId: customerId, meta: { referrer: referrer.customer_id } });
      return json({ ok: true, referrer: referrer.name });
    }

    if (path === '/coupons' && method === 'GET') {
      const rows = await db()`select c.*,
          (select count(*)::int from coupon_redemptions r where r.coupon_id = c.id) as redemptions,
          (select coalesce(sum(r.amount), 0) from coupon_redemptions r where r.coupon_id = c.id) as discount_given
        from coupons c where c.deleted_at is null order by c.created_at desc limit 200`;
      return json({ coupons: rows, count: rows.length });
    }

    if (path === '/coupons' && method === 'POST') {
      const kind = ['percent', 'fixed', 'free_delivery'].includes(body.kind) ? body.kind : 'percent';
      const value = num(body.value, 0);
      if (kind === 'percent' && (value <= 0 || value > 100)) return json({ error: 'نسبة الخصم بين ١ و١٠٠' }, 400);
      if (kind === 'fixed' && value <= 0) return json({ error: 'قيمة الخصم مطلوبة' }, 400);
      let code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!code) code = await nextPromoCode();
      if (!/^[A-Z0-9-]{3,24}$/.test(code)) return json({ error: 'الكود بحروف وأرقام فقط (٣ إلى ٢٤)' }, 400);
      const [dup] = await db()`select 1 as x from coupons where upper(code) = ${code} and deleted_at is null`;
      if (dup) return json({ error: 'هذا الكود مستخدم' }, 400);
      const [row] = await db()`insert into coupons (org_id, code, kind, value, min_order, max_uses, per_customer, starts_at, ends_at, active, description, source, created_by)
        values ((select id from orgs order by id limit 1), ${code}, ${kind}, ${value}, ${num(body.min_order, 0)},
                ${body.max_uses != null && num(body.max_uses) > 0 ? num(body.max_uses) : null}::int,
                ${body.per_customer != null ? Math.max(1, num(body.per_customer, 1)) : 1}::int,
                ${body.starts_at || null}::timestamptz, ${body.ends_at || null}::timestamptz, true,
                ${body.description || null}, ${body.source || 'manual'}, ${await userIdOf(auth)})
        returning *`;
      await audit(req, 'coupon.create', { actor: auth.id, entity: 'coupon', entityId: row.id, meta: { code, kind, value } });
      return json({ coupon: row }, 201);
    }

    if (path === '/coupons/validate' && method === 'POST') {
      const v = await validateCoupon(body.code, num(body.subtotal, 0), { customerId: num(body.customer_id) || null, phone: body.phone || null });
      return json(v.valid ? { valid: true, code: v.coupon.code, kind: v.coupon.kind, value: v.coupon.value, discount: v.discount }
        : { valid: false, error: v.error });
    }

    const couponMatch = path.match(/^\/coupons\/(\d+)$/);
    if (couponMatch) {
      const id = Number(couponMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update coupons set
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active),
            max_uses = coalesce(${body.max_uses != null && num(body.max_uses) > 0 ? num(body.max_uses) : null}::int, max_uses),
            per_customer = coalesce(${body.per_customer != null ? Math.max(1, num(body.per_customer, 1)) : null}::int, per_customer),
            ends_at = coalesce(${body.ends_at || null}::timestamptz, ends_at),
            description = coalesce(${body.description ?? null}, description)
          where id = ${id} and deleted_at is null returning *`;
        return row ? json({ coupon: row }) : json({ error: 'الكود غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update coupons set active = false, deleted_at = now() where id = ${id}`;
        await audit(req, 'coupon.delete', { actor: auth.id, entity: 'coupon', entityId: id });
        return json({ ok: true });
      }
    }

    if (path === '/gift-cards' && method === 'GET') {
      const rows = await db()`select g.*, c.name as customer_name,
          (select count(*)::int from gift_card_transactions t where t.gift_card_id = g.id) as uses
        from gift_cards g left join customers c on c.id = g.customer_id
        order by g.created_at desc limit 200`;
      return json({ gift_cards: rows, count: rows.length });
    }

    if (path === '/gift-cards' && method === 'POST') {
      const amount = Math.round(num(body.amount, 0) * 100) / 100;
      if (amount <= 0) return json({ error: 'قيمة البطاقة مطلوبة' }, 400);
      if (amount > 50000) return json({ error: 'أقصى قيمة للبطاقة ٥٠٠٠٠' }, 400);
      const code = await nextGiftCode();
      const [row] = await db()`insert into gift_cards (code, initial_amount, balance, customer_id, note, expires_at, created_by)
        values (${code}, ${amount}, ${amount}, ${num(body.customer_id) || null}::int, ${body.note || null},
                ${body.expires_at || null}::timestamptz, ${await userIdOf(auth)}) returning *`;
      await audit(req, 'giftcard.issue', { actor: auth.id, entity: 'gift_card', entityId: row.id, meta: { amount } });
      return json({ gift_card: row }, 201);
    }

    if (path === '/gift-cards/redeem' && method === 'POST') {
      const g = await giftCardByCode(body.code);
      if (!g) return json({ error: 'بطاقة الهدايا غير موجودة' }, 404);
      if (g.status !== 'active') return json({ error: 'البطاقة غير مفعّلة' }, 400);
      if (g.expires_at && new Date(g.expires_at).getTime() < Date.now()) return json({ error: 'انتهت صلاحية البطاقة' }, 400);
      return json({ gift_card: { id: g.id, code: g.code, balance: g.balance, status: g.status } });
    }

    const giftCardMatch = path.match(/^\/gift-cards\/(\d+)$/);
    if (giftCardMatch && method === 'PATCH') {
      const id = Number(giftCardMatch[1]);
      const [row] = await db()`update gift_cards set status = coalesce(${body.status || null}, status) where id = ${id} returning *`;
      return row ? json({ gift_card: row }) : json({ error: 'البطاقة غير موجودة' }, 404);
    }

    if (path === '/orders' && method === 'GET') {
      const scope = url.searchParams.get('scope') || 'active';
      const limit = Math.min(200, num(url.searchParams.get('limit'), 60));
      let rows;
      if (scope === 'active') {
        rows = await db()`select o.*, t.label as table_label, t.zone as table_zone,
            (select count(*)::int from order_items oi where oi.order_id = o.id) as items_count
          from orders o left join dining_tables t on t.id = o.table_id
          where o.status in ('open','preparing','ready','served')
          order by o.created_at desc limit ${limit}`;
      } else if (scope === 'today') {
        rows = await db()`select o.*, t.label as table_label, t.zone as table_zone,
            (select count(*)::int from order_items oi where oi.order_id = o.id) as items_count
          from orders o left join dining_tables t on t.id = o.table_id
          where (o.paid_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date
             or (o.created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date
          order by o.created_at desc limit ${limit}`;
      } else {
        rows = await db()`select o.*, t.label as table_label, t.zone as table_zone,
            (select count(*)::int from order_items oi where oi.order_id = o.id) as items_count
          from orders o left join dining_tables t on t.id = o.table_id
          order by o.created_at desc limit ${limit}`;
      }
      return json({ orders: rows.map((o) => ({ ...o, code: o.code || orderCode(o.id) })) });
    }

    const orderMatch = path.match(/^\/orders\/(\d+)(?:\/(status|pay|cancel|items))?$/);
    if (orderMatch) {
      const id = Number(orderMatch[1]);
      const action = orderMatch[2];
      if (!action && method === 'GET') {
        const o = await loadOrder(id);
        return o ? json({ order: { ...o, code: o.code || orderCode(o.id) } }) : json({ error: 'الطلب غير موجود' }, 404);
      }
      if (action === 'status' && method === 'PATCH') {
        const status = String(body.status || '');
        if (!KITCHEN_FLOW.includes(status)) return json({ error: 'حالة غير معروفة' }, 400);
        const res = await moveOrderStatus(id, status, auth.id);
        if (res.error) return json({ error: res.error }, res.status);
        // The table follows its order: sent to the kitchen means waiting for food,
        // served means waiting for the bill.
        const [ord] = await db()`select table_id from orders where id = ${id}`;
        if (ord && ord.table_id) {
          const next = status === 'preparing' || status === 'ready' ? 'waiting_food'
            : status === 'served' ? 'waiting_payment' : null;
          if (next) await db()`update dining_tables set status = ${next}, status_changed_at = now() where id = ${ord.table_id}`;
        }
        const o = res.order;
        return json({ order: o && { ...o, code: o.code || orderCode(o.id) } });
      }
      if (action === 'cancel' && method === 'POST') {
        const [o] = await db()`select * from orders where id = ${id}`;
        if (!o) return json({ error: 'الطلب غير موجود' }, 404);
        if (o.status === 'cancelled') return json({ error: 'الطلب ملغي بالفعل' }, 400);
        if (o.status !== 'paid') await restoreStock(id);
        await db()`update orders set status = 'cancelled' where id = ${id}`;
        if (o.table_id) await db()`update dining_tables set status = 'free' where id = ${o.table_id}`;
        const fresh = await loadOrder(id);
        return json({ order: fresh && { ...fresh, code: fresh.code || orderCode(fresh.id) } });
      }
      if (action === 'pay' && method === 'POST') {
        const [o] = await db()`select * from orders where id = ${id}`;
        if (!o) return json({ error: 'الطلب غير موجود' }, 404);
        if (o.status === 'paid') {
          await paymentFailed(id, 'الطلب مدفوع بالفعل');
          return json({ error: 'تم دفع الطلب بالفعل' }, 400);
        }
        if (o.status === 'cancelled') {
          await paymentFailed(id, 'الطلب ملغي');
          return json({ error: 'الطلب ملغي' }, 400);
        }
        const s = await getSettings();
        const items = await db()`select coalesce(sum(price * qty), 0) as subtotal from order_items where order_id = ${id}`;
        const subtotal = Number(items[0].subtotal);
        // A discount the customer already earned online stays on the order when the
        // cashier collects, so the site price is what they are charged. It is only
        // used when no coupon is being resolved, so the coupon is never counted twice.
        let manual = Math.max(0, num(body.discount, 0));
        let coupon = null;
        let couponDiscount = 0;
        if (!body.coupon && o.coupon_id) {
          const [c0] = await db()`select * from coupons where id = ${o.coupon_id}`;
          if (c0 && c0.active) {
            coupon = c0;
            couponDiscount = c0.kind === 'percent'
              ? Math.round(subtotal * (Number(c0.value) / 100) * 100) / 100
              : c0.kind === 'fixed' ? Math.min(subtotal, Number(c0.value)) : 0;
          }
        }
        if (body.coupon) {
          const v = await validateCoupon(body.coupon, subtotal, { customerId: o.customer_id, phone: o.customer_phone });
          if (!v.valid) return json({ error: v.error }, 400);
          coupon = v.coupon;
          couponDiscount = v.discount;
        }
        // Automatic promotions (happy hour, BOGO, seasonal, category offers).
        const promoLines = await orderPromoLines(id);
        const promoList = await listActivePromotions();
        const promo = computePromotions(promoList, promoLines, subtotal, Number(o.delivery_fee || 0));
        const promoDiscount = Math.min(subtotal, promo.discount);
        // A discount stored on the order only counts when nothing else reproduced it,
        // so a promotion or coupon is never charged twice.
        // A gift card and points already spent online are money that left the
        // customer's pocket before the counter saw the order: always carry them.
        const prepaidOnOrder = Math.max(0, Number(o.points_discount || 0));
        if (!coupon && !manual && !promo.applied.length) {
          manual = Math.max(0, Number(o.discount || 0) - prepaidOnOrder) + prepaidOnOrder;
        } else if (prepaidOnOrder > 0) {
          manual = Math.max(0, manual) + prepaidOnOrder;
        }
        let pointsUsed = 0;
        let pointsDiscount = 0;
        let loyaltyAccount = null;
        if (num(body.points, 0) > 0) {
          const customerId = o.customer_id
            || (o.customer_phone ? (await db()`select id from customers where phone = ${o.customer_phone} limit 1`)[0]?.id : null);
          if (!customerId) return json({ error: 'لا يوجد حساب ولاء لهذا العميل' }, 400);
          loyaltyAccount = await ensureLoyaltyAccount(customerId);
          const { tier } = await loyaltyTierOf(loyaltyAccount.lifetime_points);
          const rate = Number(tier.redeem_rate) || 0.05;
          const room = Math.max(0, subtotal - manual - couponDiscount);
          const want = Math.floor(num(body.points, 0));
          pointsUsed = Math.max(0, Math.min(want, Number(loyaltyAccount.points), Math.floor(room / rate)));
          pointsDiscount = Math.round(pointsUsed * rate * 100) / 100;
        }
        const discount = Math.min(subtotal, manual + couponDiscount + pointsDiscount + promoDiscount);
        const net = subtotal - discount;
        // A delivery fee is revenue too: it is charged, taxed and posted with the service line.
        const fee = promo.free_delivery ? 0 : Number(o.delivery_fee || 0);
        const payRates = await branchRates(o.branch_id, s);
        const service = Math.round(net * (payRates.service_rate / 100) * 100) / 100;
        const tax = Math.round((net + service + fee) * (payRates.tax_rate / 100) * 100) / 100;
        const total = Math.round((net + service + fee + tax) * 100) / 100;
        const payment = ['cash', 'card', 'wallet'].includes(body.method) ? body.method : 'cash';
        // A party can settle part of the bill and come back for the rest (section 8).
        // The order stays open, the money taken is recorded as its own payment row,
        // and the next visit only has to collect what is left.
        const paidBefore = Math.round(Number(o.amount_paid || 0) * 100) / 100;
        const remaining = Math.round((total - paidBefore) * 100) / 100;
        const partAmount = body.amount != null ? Math.round(Math.max(0, num(body.amount, 0)) * 100) / 100 : 0;
        if (partAmount > 0 && partAmount < remaining) {
          if (body.gift_card || num(body.points, 0) > 0) {
            return json({ error: 'بطاقة الهدايا والنقاط تتحسب مع آخر دفعة' }, 400);
          }
          await db()`insert into payments (order_id, method, amount, status, created_by)
            values (${id}, ${payment}, ${partAmount}, 'captured', ${await userIdOf(auth)})`;
          await db()`update orders set amount_paid = ${Math.round((paidBefore + partAmount) * 100) / 100},
              subtotal = ${subtotal}, discount = ${discount}, service = ${service}, tax = ${tax}, total = ${total},
              code = coalesce(code, ${orderCode(id)})
            where id = ${id} and status <> 'paid'`;
          await audit(req, 'orders.partial_payment', { actor: auth.id, entity: 'order', entityId: id, meta: { amount: partAmount, remaining: Math.round((remaining - partAmount) * 100) / 100 } });
          const partFresh = await loadOrder(id);
          return json({ order: { ...partFresh, code: partFresh.code || orderCode(partFresh.id) },
            partial: { paid: Math.round((paidBefore + partAmount) * 100) / 100, remaining: Math.round((remaining - partAmount) * 100) / 100 } });
        }
        let giftCard = null;
        let giftAmount = 0;
        let giftAlreadyPaid = false;
        if (!body.gift_card && Number(o.gift_card_amount || 0) > 0) {
          giftAmount = Number(o.gift_card_amount);
          giftAlreadyPaid = true;
        }
        if (body.gift_card) {
          giftCard = await giftCardByCode(body.gift_card);
          if (!giftCard) return json({ error: 'بطاقة الهدايا غير موجودة' }, 404);
          if (giftCard.status !== 'active') return json({ error: 'بطاقة الهدايا غير مفعّلة' }, 400);
          if (giftCard.expires_at && new Date(giftCard.expires_at).getTime() < Date.now()) return json({ error: 'انتهت صلاحية بطاقة الهدايا' }, 400);
          giftAmount = Math.min(Number(giftCard.balance), total);
          if (giftAmount <= 0) return json({ error: 'رصيد البطاقة صفر' }, 400);
        }
        // The payment is claimed with one conditional update: two cashiers pressing
        // pay at the same moment must not both take money for the same order.
        const claimed = await db()`update orders set status = 'paid', paid_at = now(),
            payment_method = ${giftAmount >= total && giftAmount > 0 ? 'gift_card' : payment},
            subtotal = ${subtotal}, discount = ${discount}, service = ${service}, tax = ${tax}, total = ${total},
            coupon_id = ${coupon ? coupon.id : (o.coupon_id || null)}::int,
            promotion_id = ${promo.applied.length ? promo.applied[0].id : null}::int,
            promotion_discount = ${promoDiscount},
            points_redeemed = ${pointsUsed}, points_discount = ${pointsDiscount},
            gift_card_id = ${giftCard ? giftCard.id : (o.gift_card_id || null)}::int,
            gift_card_amount = ${giftAmount > 0 ? giftAmount : Number(o.gift_card_amount || 0)},
            amount_paid = ${total},
            code = coalesce(code, ${orderCode(id)})
          where id = ${id} and status <> 'paid' returning id`;
        if (!claimed.length) {
          await paymentFailed(id, 'تم دفع الطلب بالفعل');
          return json({ error: 'تم دفع الطلب بالفعل' }, 400);
        }
        if (o.table_id) await db()`update dining_tables set status = 'free' where id = ${o.table_id}`;
        try {
          if (giftAmount > 0 && !giftAlreadyPaid) {
            await db()`insert into payments (order_id, method, amount, status, created_by)
              values (${id}, 'gift_card', ${giftAmount}, 'captured', ${await userIdOf(auth)})`;
            const left = Math.round((Number(giftCard.balance) - giftAmount) * 100) / 100;
            await db()`update gift_cards set balance = ${left}, status = ${left <= 0 ? 'used' : 'active'} where id = ${giftCard.id}`;
            await db()`insert into gift_card_transactions (gift_card_id, order_id, amount, created_by)
              values (${giftCard.id}, ${id}, ${-giftAmount}, ${await userIdOf(auth)})`;
          }
          const rest = Math.round((total - giftAmount - Number(o.amount_paid || 0)) * 100) / 100;
          if (rest > 0) {
            await db()`insert into payments (order_id, method, amount, status, created_by)
              values (${id}, ${payment}, ${rest}, 'captured', ${await userIdOf(auth)})`;
          }
          await db()`insert into financial_transactions (branch_id, kind, ref_type, ref_id, amount, direction, description)
            values (${o.branch_id || null}, 'sale', 'order', ${id}, ${total}, 'in', ${`تحصيل ${orderCode(id)}`})`;
        } catch (e) { console.error('payment row', e.message); }
        // A coupon is counted once, when the order it discounted is actually paid.
        try {
          const cid = coupon ? coupon.id : o.coupon_id;
          if (cid && discount > 0) {
            const [dup] = await db()`select 1 as x from coupon_redemptions where order_id = ${id}`;
            if (!dup) {
              await db()`insert into coupon_redemptions (coupon_id, order_id, customer_id, customer_phone, amount)
                values (${cid}, ${id}, ${o.customer_id || null}::int, ${o.customer_phone || null}, ${couponDiscount || discount})`;
              await db()`update coupons set used_count = used_count + 1 where id = ${cid}`;
            }
          }
        } catch (e) { console.error('coupon redemption', e.message); }
        // Promotion usage is logged with the order so the report can show what it cost.
        try {
          if (promo.applied.length) {
            const [dup2] = await db()`select 1 as x from promotion_uses where order_id = ${id}`;
            if (!dup2) {
              for (const a of promo.applied) {
                await db()`insert into promotion_uses (promotion_id, order_id, amount) values (${a.id}, ${id}, ${a.amount})`;
              }
            }
          }
        } catch (e) { console.error('promotion uses', e.message); }
        // Points leave the balance only once the sale is recorded.
        try {
          if (pointsUsed > 0 && loyaltyAccount) {
            await addLoyaltyPoints(loyaltyAccount.id, -pointsUsed, 'redeem',
              { reason: `استبدال في ${orderCode(id)}`, orderId: id, createdBy: await userIdOf(auth) });
          }
        } catch (e) { console.error('points redeem', e.message); }
        let earned = 0;
        try { earned = await awardOrderPoints(id); } catch (e) { console.error('points earn', e.message); }
        try { await postSale(id); } catch (e) { console.error('postSale', e.message); }
        const fresh = await loadOrder(id);
        await emitEvent('order', { action: 'paid', id: Number(id), code: fresh.code || orderCode(id),
          total: Number(fresh.total || 0), method: fresh.payment_method });
        await notifyStaff({ roles: ['manager'], kind: 'payment.success',
          title: `تم تحصيل ${fresh.code || orderCode(id)} — ${Number(fresh.total || 0)} ج.م`, link: '/orders' });
        await notifyCustomer(o.customer_id, 'payment', `تم دفع ${fresh.code || orderCode(id)}`,
          `المبلغ ${Number(fresh.total || 0)} ج.م — شكراً لزيارتك.`);
        return json({ order: { ...fresh, code: fresh.code || orderCode(fresh.id) },
          loyalty: { points_redeemed: pointsUsed, points_earned: earned || 0, discount } });
      }
      if (action === 'items' && method === 'POST') {
        // add item to an existing open order
        const [it] = await db()`select * from menu_items where id = ${num(body.item_id)} and active = true`;
        if (!it) return json({ error: 'الصنف غير متاح' }, 404);
        const qty = Math.max(1, num(body.qty, 1));
        await db()`insert into order_items (order_id, item_id, name, price, qty, notes)
          values (${id}, ${it.id}, ${it.name}, ${it.price}, ${qty}, ${body.notes || null})`;
        await deductStock(id, [{ item_id: it.id, qty }]);
        const o = await loadOrder(id);
        await emitEvent('order', { action: 'items', id: Number(id), code: o.code || orderCode(id), added: it.name, qty });
        await notifyStaff({ roles: ['kitchen'], kind: 'order.items',
          title: `إضافة ${qty}× ${it.name} على ${o.code || orderCode(id)}`, link: '/kitchen' });
        return json({ order: o && { ...o, code: o.code || orderCode(o.id) } });
      }
    }

    // Splitting a bill: the chosen lines move to a new order on the same table, so
    // each party pays its own share (section 8).
    const splitMatch = path.match(/^\/orders\/(\d+)\/split$/);
    if (splitMatch && method === 'POST') {
      const id = Number(splitMatch[1]);
      const itemIds = Array.isArray(body.item_ids) ? body.item_ids.map((v) => num(v)).filter(Boolean) : [];
      if (!itemIds.length) return json({ error: 'اختار الأصناف اللي هتتقسم' }, 400);
      const [o] = await db()`select * from orders where id = ${id}`;
      if (!o) return json({ error: 'الطلب غير موجود' }, 404);
      if (['paid', 'cancelled'].includes(o.status)) return json({ error: 'الطلب مغلق' }, 400);
      const moved = await db()`select id from order_items where order_id = ${id} and id = any(${itemIds}::int[])`;
      if (!moved.length) return json({ error: 'مفيش أصناف بالشكل ده في الطلب' }, 400);
      const [rest] = await db()`select count(*)::int as n from order_items where order_id = ${id} and not (id = any(${itemIds}::int[]))`;
      if (!rest.n) return json({ error: 'مايصحّش تنقل كل الأصناف، سيب صنف على الأقل' }, 400);
      const [nu] = await db()`insert into orders (type, table_id, status, notes, customer_name, customer_phone, staff_id, branch_id)
        values (${o.type}, ${o.table_id}, 'open', ${'جزء من ' + (o.code || orderCode(o.id))},
                ${o.customer_name || null}, ${o.customer_phone || null}, ${auth.id}, ${o.branch_id ?? null}::int)
        returning id`;
      await db()`update order_items set order_id = ${nu.id} where id = any(${itemIds}::int[])`;
      await db()`update orders set code = ${orderCode(nu.id)},
          subtotal = (select coalesce(sum(price * qty), 0) from order_items where order_id = ${nu.id})
        where id = ${nu.id}`;
      await db()`update orders set subtotal = (select coalesce(sum(price * qty), 0) from order_items where order_id = ${id})
        where id = ${id}`;
      await audit(req, 'orders.split', { actor: auth.id, entity: 'order', entityId: id, meta: { into: nu.id, items: itemIds.length } });
      const a = await loadOrder(id);
      const b = await loadOrder(nu.id);
      return json({ order: { ...a, code: a.code || orderCode(a.id) }, split: { ...b, code: b.code || orderCode(b.id) } }, 201);
    }

    if (path === '/orders' && method === 'POST') {
      const items = Array.isArray(body.items) ? body.items.filter((i) => num(i.item_id) > 0 && num(i.qty) > 0) : [];
      if (!items.length) return json({ error: 'أضف صنفاً واحداً على الأقل' }, 400);
      const type = ['dine_in', 'takeaway', 'delivery'].includes(body.type) ? body.type : 'dine_in';
      const tableId = type === 'dine_in' ? num(body.table_id) || null : null;
      if (type === 'dine_in' && !tableId) return json({ error: 'اختر الطاولة' }, 400);
      const ids = items.map((i) => num(i.item_id));
      const menu = await db()`select id, name, price from menu_items where id = any(${ids}::int[])`;
      const byId = new Map(menu.map((m) => [Number(m.id), m]));
      // The order belongs to the branch the person works at, so its tax and service follow that branch.
      const orderBranch = await myBranchId(auth);
      const [order] = await db()`insert into orders (type, table_id, status, notes, customer_name, customer_phone, staff_id, branch_id)
        values (${type}, ${tableId}, 'open', ${body.notes || null}, ${body.customer_name || null}, ${body.customer_phone || null}, ${auth.id}, ${orderBranch}::int)
        returning id`;
      for (const i of items) {
        const m = byId.get(num(i.item_id));
        if (!m) continue;
        await db()`insert into order_items (order_id, item_id, name, price, qty, notes)
          values (${order.id}, ${m.id}, ${m.name}, ${m.price}, ${num(i.qty, 1)}, ${i.notes || null})`;
      }
      await db()`update orders set code = ${orderCode(order.id)},
          subtotal = (select coalesce(sum(price * qty), 0) from order_items where order_id = ${order.id})
        where id = ${order.id}`;
      if (tableId) await db()`update dining_tables set status = 'occupied' where id = ${tableId}`;
      await deductStock(order.id, items.map((i) => ({ item_id: num(i.item_id), qty: num(i.qty, 1) })));
      const fresh = await loadOrder(order.id);
      await emitEvent('order', { action: 'created', id: Number(order.id), code: fresh.code || orderCode(order.id),
        type, source: 'pos', items: items.length }, orderBranch);
      await notifyStaff({ roles: ['kitchen', 'cashier', 'manager'], kind: 'order.new',
        title: `طلب جديد ${fresh.code || orderCode(order.id)}`,
        body: `${type === 'dine_in' ? 'صالة' : type === 'delivery' ? 'توصيل' : 'تيك أواي'} · ${items.length} صنف`,
        link: '/kitchen', branchId: orderBranch });
      return json({ order: fresh }, 201);
    }

    // ---------- suppliers, purchasing and waste ----------
    if (path === '/suppliers' && method === 'GET') {
      const rows = await db()`select s.*, 
          (select count(*)::int from purchase_orders p where p.supplier_id = s.id) as orders_count,
          (select coalesce(sum(p.total),0) from purchase_orders p where p.supplier_id = s.id and p.status = 'received') as spent,
          (select count(*)::int from supplier_products sp where sp.supplier_id = s.id) as products_count,
          (select coalesce(sum(v.total),0) from supplier_invoices v where v.supplier_id = s.id and v.status in ('unpaid','partial')) as due
        from suppliers s where s.deleted_at is null order by s.name`;
      return json({ suppliers: rows });
    }

    if (path === '/suppliers' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (name.length < 2) return json({ error: 'اسم المورد مطلوب' }, 400);
      const [row] = await db()`insert into suppliers (org_id, name, contact_name, phone, email, address, payment_terms, category, lead_time_days)
        values ((select id from orgs order by id limit 1), ${name.slice(0, 120)}, ${body.contact_name || null},
                ${body.phone || null}, ${body.email || null}, ${body.address || null}, ${body.payment_terms || null},
                ${body.category || null}, ${body.lead_time_days != null ? num(body.lead_time_days) : null}::int)
        returning *`;
      await audit(req, 'supplier.create', { actor: auth.id, entity: 'supplier', entityId: row.id });
      return json({ supplier: row }, 201);
    }

    const supplierMatch = path.match(/^\/suppliers\/(\d+)$/);
    if (supplierMatch) {
      const id = Number(supplierMatch[1]);
      if (method === 'GET') {
        const [s] = await db()`select * from suppliers where id = ${id} and deleted_at is null`;
        if (!s) return json({ error: 'المورد غير موجود' }, 404);
        const products = await db()`select sp.*, i.name as ingredient, i.unit as ingredient_unit
          from supplier_products sp join ingredients i on i.id = sp.ingredient_id
          where sp.supplier_id = ${id} order by i.name`;
        return json({ supplier: s, products });
      }
      if (method === 'PATCH') {
        const [row] = await db()`update suppliers set
            name = coalesce(${body.name ?? null}, name),
            contact_name = coalesce(${body.contact_name ?? null}, contact_name),
            phone = coalesce(${body.phone ?? null}, phone),
            email = coalesce(${body.email ?? null}, email),
            address = coalesce(${body.address ?? null}, address),
            payment_terms = coalesce(${body.payment_terms ?? null}, payment_terms),
            category = coalesce(${body.category ?? null}, category),
            lead_time_days = coalesce(${body.lead_time_days != null ? num(body.lead_time_days) : null}::int, lead_time_days),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} and deleted_at is null returning *`;
        return row ? json({ supplier: row }) : json({ error: 'المورد غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update suppliers set deleted_at = now() where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/purchases' && method === 'GET') {
      const rows = await db()`select p.*, s.name as supplier_name,
          (select count(*)::int from purchase_items pi where pi.purchase_order_id = p.id) as items_count
        from purchase_orders p left join suppliers s on s.id = p.supplier_id
        order by p.id desc limit 60`;
      return json({ purchases: rows });
    }

    if (path === '/purchases' && method === 'POST') {
      const items = Array.isArray(body.items)
        ? body.items.filter((i) => num(i.ingredient_id) > 0 && num(i.qty) > 0)
        : [];
      if (!items.length) return json({ error: 'أضف مادة واحدة على الأقل' }, 400);
      const supplierId = num(body.supplier_id) || null;
      if (!supplierId) return json({ error: 'اختر المورد' }, 400);
      // code is NOT NULL with no default, so the id is drawn first and the code
      // is built from it in the same statement.
      const [po] = await db()`with n as (select nextval(pg_get_serial_sequence('purchase_orders','id')) as nid)
        insert into purchase_orders (id, code, branch_id, supplier_id, status, ordered_at, expected_at, note, created_by)
        select n.nid, 'PO-' || (1000 + n.nid), (select id from branches order by id limit 1), ${supplierId}, 'sent', now(),
               ${body.expected_at || null}::timestamptz, ${body.note || null},
               ${await userIdOf(auth)}
        from n returning id`;
      let total = 0;
      for (const i of items) {
        const cost = num(i.unit_cost, 0);
        const qty = num(i.qty, 0);
        total += cost * qty;
        await db()`insert into purchase_items (purchase_order_id, ingredient_id, qty, received_qty, unit_cost)
          values (${po.id}, ${num(i.ingredient_id)}, ${qty}, 0, ${cost})`;
      }
      await db()`update purchase_orders set total = ${Math.round(total * 100) / 100} where id = ${po.id}`;
      await audit(req, 'purchase.create', { actor: auth.id, entity: 'purchase_order', entityId: po.id, meta: { total } });
      const [fresh] = await db()`select * from purchase_orders where id = ${po.id}`;
      return json({ purchase: fresh }, 201);
    }

    const purchaseMatch = path.match(/^\/purchases\/(\d+)(?:\/(receive|cancel))?$/);
    if (purchaseMatch) {
      const id = Number(purchaseMatch[1]);
      const action = purchaseMatch[2];
      if (!action && method === 'GET') {
        const [po] = await db()`select p.*, s.name as supplier_name from purchase_orders p
          left join suppliers s on s.id = p.supplier_id where p.id = ${id}`;
        if (!po) return json({ error: 'أمر الشراء غير موجود' }, 404);
        const items = await db()`select pi.*, i.name as ingredient, i.unit from purchase_items pi
          left join ingredients i on i.id = pi.ingredient_id
          where pi.purchase_order_id = ${id} order by pi.id`;
        return json({ purchase: { ...po, items } });
      }
      if (action === 'receive' && method === 'POST') {
        const [po] = await db()`select * from purchase_orders where id = ${id}`;
        if (!po) return json({ error: 'أمر الشراء غير موجود' }, 404);
        if (po.status === 'received') return json({ error: 'تم استلام هذا الأمر بالفعل' }, 400);
        if (po.status === 'cancelled') return json({ error: 'الأمر ملغي' }, 400);
        const lines = await db()`select * from purchase_items where purchase_order_id = ${id} order by id`;
        const wanted = new Map((Array.isArray(body.items) ? body.items : []).map((i) => [Number(i.id), num(i.received_qty, 0)]));
        let receivedAny = 0;
        for (const line of lines) {
          const remaining = Number(line.qty) - Number(line.received_qty || 0);
          if (remaining <= 0) continue;
          const take = Math.min(remaining, wanted.has(Number(line.id)) ? wanted.get(Number(line.id)) : remaining);
          if (take <= 0) continue;
          receivedAny += take;
          await db()`update purchase_items set received_qty = ${Number(line.received_qty || 0) + take} where id = ${line.id}`;
          const [ing] = await db()`select id, qty, cost_per_unit from ingredients where id = ${Number(line.ingredient_id)}`;
          if (ing) {
            const oldQty = Number(ing.qty) || 0;
            const unitCost = Number(line.unit_cost) || 0;
            const newCost = unitCost > 0
              ? (oldQty + take > 0 ? (oldQty * Number(ing.cost_per_unit || 0) + take * unitCost) / (oldQty + take) : unitCost)
              : Number(ing.cost_per_unit || 0);
            await db()`update ingredients set cost_per_unit = ${Math.round(newCost * 100) / 100}, updated_at = now()
              where id = ${ing.id}`;
            await branchMove(ing.id, take);
            await db()`insert into stock_movements (ingredient_id, delta, reason) values (${ing.id}, ${take}, 'purchase')`;
            await db()`insert into inventory_batches (ingredient_id, batch_no, qty, unit_cost, received_at, expires_on)
              values (${ing.id}, ${po.code || 'PO-' + String(1000 + id)}, ${take}, ${unitCost}, now(), ${body.expires_on || null}::date)`;
          }
        }
        if (!receivedAny) return json({ error: 'لم يتم إدخال أي كمية مستلمة' }, 400);
        const [{ left }] = await db()`select coalesce(sum(qty - received_qty), 0) as left from purchase_items where purchase_order_id = ${id}`;
        const status = Number(left) <= 0 ? 'received' : 'partial';
        await db()`update purchase_orders set status = ${status}, updated_at = now(),
            received_at = coalesce(received_at, now()),
            delivery_status = ${status === 'received' ? 'delivered' : 'in_transit'}
          where id = ${id}`;
        await audit(req, 'purchase.receive', { actor: auth.id, entity: 'purchase_order', entityId: id, meta: { status, receivedAny } });
        await emitEvent('stock', { action: 'received', id: Number(id), status, qty: receivedAny });
        await notifyStaff({ roles: ['manager'], kind: 'purchase.received',
          title: `استلام توريد ${po.code || 'PO-' + id} (${status === 'received' ? 'مكتمل' : 'جزئي'})`,
          body: `${receivedAny} وحدة دخلت المخزون`, link: '/suppliers' });
        const [fresh] = await db()`select * from purchase_orders where id = ${id}`;
        return json({ purchase: fresh });
      }
      if (action === 'cancel' && method === 'POST') {
        const [po] = await db()`select * from purchase_orders where id = ${id}`;
        if (!po) return json({ error: 'أمر الشراء غير موجود' }, 404);
        if (po.status === 'received') return json({ error: 'لا يمكن إلغاء أمر تم استلامه' }, 400);
        await db()`update purchase_orders set status = 'cancelled', updated_at = now() where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/waste' && method === 'GET') {
      const rows = await db()`select w.*, i.name as ingredient, i.unit from waste_logs w
        left join ingredients i on i.id = w.ingredient_id order by w.id desc limit 60`;
      const [sum] = await db()`select coalesce(sum(cost),0) as cost, count(*)::int as n from waste_logs
        where (created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date`;
      return json({ waste: rows, today: sum });
    }

    if (path === '/waste' && method === 'POST') {
      const ingredientId = num(body.ingredient_id);
      const qty = num(body.qty, 0);
      if (!ingredientId || qty <= 0) return json({ error: 'اختر المادة والكمية' }, 400);
      const [ing] = await db()`select id, qty, cost_per_unit from ingredients where id = ${ingredientId}`;
      if (!ing) return json({ error: 'المادة غير موجودة' }, 404);
      if (Number(ing.qty) < qty) return json({ error: 'الكمية أكبر من المتاح في المخزون' }, 400);
      const cost = Math.round(qty * Number(ing.cost_per_unit || 0) * 100) / 100;
      const [row] = await db()`insert into waste_logs (branch_id, ingredient_id, qty, reason, cost, note, logged_by)
        values ((select id from branches order by id limit 1), ${ingredientId}, ${qty}, ${['expired', 'damaged', 'prep_loss', 'returned', 'other'].includes(body.reason) ? body.reason : 'other'},
                ${cost}, ${body.note || null}, ${await userIdOf(auth)})
        returning *`;
      await branchMove(ingredientId, -qty);
      await db()`insert into stock_movements (ingredient_id, delta, reason) values (${ingredientId}, ${-qty}, 'waste')`;
      await audit(req, 'waste.log', { actor: auth.id, entity: 'waste_log', entityId: row.id, meta: { qty, cost } });
      return json({ waste: row }, 201);
    }

    // ---------- suppliers, purchasing and waste ----------

    // ---------- procurement depth: requests, approvals, invoices, payments ----------

    // What each supplier sells and at what price (s12-4).
    if (path === '/supplier-products' && method === 'POST') {
      const supplierId = num(body.supplier_id);
      const ingredientId = num(body.ingredient_id);
      if (!supplierId || !ingredientId) return json({ error: 'اختر المورد والمادة' }, 400);
      const [row] = await db()`insert into supplier_products (supplier_id, ingredient_id, unit, unit_cost, min_order, is_preferred)
        values (${supplierId}, ${ingredientId}, ${body.unit || null}, ${num(body.unit_cost, 0)}, ${num(body.min_order, 0)}, ${!!body.is_preferred})
        on conflict (supplier_id, ingredient_id) do update set
          unit = excluded.unit, unit_cost = excluded.unit_cost, min_order = excluded.min_order,
          is_preferred = excluded.is_preferred, updated_at = now()
        returning *`;
      await audit(req, 'supplier.product', { actor: auth.id, entity: 'supplier_product', entityId: row.id });
      return json({ product: row }, 201);
    }
    const supplierProductMatch = path.match(/^\/supplier-products\/(\d+)$/);
    if (supplierProductMatch && method === 'DELETE') {
      await db()`delete from supplier_products where id = ${Number(supplierProductMatch[1])}`;
      return json({ ok: true });
    }

    // Supplier performance (s12-12): on-time deliveries and lead time, read off the orders.
    if (path === '/suppliers/performance' && method === 'GET') {
      const rows = await db()`select s.id, s.name, s.category, s.lead_time_days,
          count(p.id)::int as orders,
          count(p.received_at)::int as received,
          count(case when p.received_at is not null and p.expected_at is not null
            and (p.received_at at time zone ${TZ})::date <= p.expected_at then 1 end)::int as on_time,
          count(case when p.received_at is not null and p.expected_at is not null
            and (p.received_at at time zone ${TZ})::date > p.expected_at then 1 end)::int as late,
          round((avg(extract(epoch from (p.received_at - p.ordered_at)) / 86400.0)
            filter (where p.received_at is not null and p.ordered_at is not null))::numeric, 1) as avg_lead_days,
          coalesce(sum(p.total) filter (where p.status = 'received'), 0) as spent
        from suppliers s left join purchase_orders p on p.supplier_id = s.id
        where s.deleted_at is null group by s.id, s.name, s.category, s.lead_time_days order by s.name`;
      return json({ performance: rows });
    }

    // Purchase requests (s12-5) and the approval step (s12-7).
    if (path === '/purchases/requests' && method === 'GET') {
      const rows = await db()`select r.*, s.name as supplier_name, u.name as requested_by_name,
          d.name as decided_by_name,
          (select count(*)::int from purchase_request_items ri where ri.request_id = r.id) as items_count
        from purchase_requests r
        left join suppliers s on s.id = r.supplier_id
        left join users u on u.id = r.requested_by
        left join users d on d.id = r.decided_by
        order by r.id desc limit 60`;
      const ids = rows.map((r) => Number(r.id));
      const items = ids.length
        ? await db()`select ri.*, i.name as ingredient, i.unit from purchase_request_items ri
            left join ingredients i on i.id = ri.ingredient_id
            where ri.request_id = any(${ids}::int[]) order by ri.id`
        : [];
      return json({ requests: rows, items });
    }

    if (path === '/purchases/requests' && method === 'POST') {
      const items = Array.isArray(body.items)
        ? body.items.filter((i) => num(i.ingredient_id) > 0 && num(i.qty) > 0)
        : [];
      if (!items.length) return json({ error: 'أضف مادة واحدة على الأقل' }, 400);
      const userId = await userIdOf(auth);
      const [r] = await db()`with n as (select nextval(pg_get_serial_sequence('purchase_requests','id')) as nid)
        insert into purchase_requests (id, code, branch_id, supplier_id, status, note, requested_by)
        select n.nid, 'PR-' || (1000 + n.nid), (select id from branches order by id limit 1),
               ${num(body.supplier_id) || null}, 'pending', ${body.note || null}, ${userId}
        from n returning id`;
      let total = 0;
      for (const i of items) {
        const qty = num(i.qty, 0);
        const cost = num(i.unit_cost, 0);
        total += qty * cost;
        await db()`insert into purchase_request_items (request_id, ingredient_id, qty, unit_cost)
          values (${r.id}, ${num(i.ingredient_id)}, ${qty}, ${cost})`;
      }
      await db()`update purchase_requests set total = ${Math.round(total * 100) / 100} where id = ${r.id}`;
      await audit(req, 'purchase.request', { actor: auth.id, entity: 'purchase_request', entityId: r.id, meta: { total } });
      const [fresh] = await db()`select * from purchase_requests where id = ${r.id}`;
      return json({ request: fresh }, 201);
    }

    const requestMatch = path.match(/^\/purchases\/requests\/(\d+)\/(decide|order|cancel)$/);
    if (requestMatch) {
      const id = Number(requestMatch[1]);
      const action = requestMatch[2];
      const [r] = await db()`select * from purchase_requests where id = ${id}`;
      if (!r) return json({ error: 'الطلب غير موجود' }, 404);

      if (action === 'decide' && method === 'POST') {
        if (r.status !== 'pending') return json({ error: 'تم البت في هذا الطلب بالفعل' }, 400);
        const approve = !!body.approve;
        const userId = await userIdOf(auth);
        const [row] = await db()`update purchase_requests set status = ${approve ? 'approved' : 'rejected'},
            decided_by = ${userId}, decided_at = now(), decision_note = ${body.note || null}
          where id = ${id} returning *`;
        await audit(req, approve ? 'purchase.approve' : 'purchase.reject', {
          actor: auth.id, entity: 'purchase_request', entityId: id, meta: { note: body.note || null },
        });
        return json({ request: row });
      }

      if (action === 'order' && method === 'POST') {
        if (r.status !== 'approved') return json({ error: 'لا يمكن تحويل طلب غير معتمد' }, 400);
        if (!r.supplier_id) return json({ error: 'اختر المورد على الطلب أولاً' }, 400);
        const lines = await db()`select * from purchase_request_items where request_id = ${id} order by id`;
        if (!lines.length) return json({ error: 'الطلب بلا مواد' }, 400);
        const userId = await userIdOf(auth);
        const [po] = await db()`with n as (select nextval(pg_get_serial_sequence('purchase_orders','id')) as nid)
          insert into purchase_orders (id, code, branch_id, supplier_id, status, ordered_at, note, created_by)
          select n.nid, 'PO-' || (1000 + n.nid),
                 coalesce(${r.branch_id}::int, (select id from branches order by id limit 1)),
                 ${r.supplier_id}, 'sent', now(), ${'من طلب الشراء ' + r.code}, ${userId}
          from n returning id`;
        let total = 0;
        for (const l of lines) {
          total += Number(l.qty) * Number(l.unit_cost);
          await db()`insert into purchase_items (purchase_order_id, ingredient_id, qty, received_qty, unit_cost)
            values (${po.id}, ${l.ingredient_id}, ${l.qty}, 0, ${l.unit_cost})`;
        }
        await db()`update purchase_orders set total = ${Math.round(total * 100) / 100} where id = ${po.id}`;
        await db()`update purchase_requests set status = 'ordered', purchase_order_id = ${po.id} where id = ${id}`;
        await audit(req, 'purchase.order', { actor: auth.id, entity: 'purchase_request', entityId: id, meta: { po: po.id, total } });
        const [fresh] = await db()`select * from purchase_orders where id = ${po.id}`;
        return json({ purchase: fresh }, 201);
      }

      if (action === 'cancel' && method === 'POST') {
        if (r.status === 'ordered') return json({ error: 'تم تحويل الطلب إلى أمر شراء' }, 400);
        await db()`update purchase_requests set status = 'cancelled' where id = ${id}`;
        return json({ ok: true });
      }
    }

    // Delivery tracking on a purchase order (s12-13).
    const deliveryMatch = path.match(/^\/purchases\/(\d+)\/delivery$/);
    if (deliveryMatch && method === 'POST') {
      const id = Number(deliveryMatch[1]);
      const status = ['pending', 'in_transit', 'delivered', 'returned'].includes(body.delivery_status)
        ? body.delivery_status : null;
      if (!status) return json({ error: 'حالة تسليم غير معروفة' }, 400);
      const [row] = await db()`update purchase_orders set delivery_status = ${status},
          delivery_note = ${body.note || null}, updated_at = now()
        where id = ${id} returning *`;
      return row ? json({ purchase: row }) : json({ error: 'أمر الشراء غير موجود' }, 404);
    }

    // Supplier invoices (s12-9) and payments against them (s12-11).
    if (path === '/suppliers/invoices' && method === 'GET') {
      const rows = await db()`select v.*, s.name as supplier_name, p.code as po_code,
          coalesce((select sum(sp.amount) from supplier_payments sp where sp.invoice_id = v.id), 0) as paid
        from supplier_invoices v left join suppliers s on s.id = v.supplier_id
        left join purchase_orders p on p.id = v.purchase_order_id
        order by v.issued_on desc, v.id desc limit 80`;
      const [totals] = await db()`select
          coalesce(sum(v.total) filter (where v.status <> 'void'), 0) as invoiced,
          coalesce(sum((select coalesce(sum(sp.amount), 0) from supplier_payments sp where sp.invoice_id = v.id)
            ) filter (where v.status <> 'void'), 0) as paid_total
        from supplier_invoices v`;
      const balance = Math.round((Number(totals.invoiced) - Number(totals.paid_total)) * 100) / 100;
      return json({ invoices: rows, totals: { ...totals, balance } });
    }

    if (path === '/suppliers/invoices' && method === 'POST') {
      const supplierId = num(body.supplier_id);
      const number = String(body.number || '').trim();
      const total = num(body.total, 0);
      if (!supplierId) return json({ error: 'اختر المورد' }, 400);
      if (!number) return json({ error: 'رقم الفاتورة مطلوب' }, 400);
      if (total <= 0) return json({ error: 'أدخل مبلغ الفاتورة' }, 400);
      const userId = await userIdOf(auth);
      const [row] = await db()`insert into supplier_invoices
          (supplier_id, purchase_order_id, number, issued_on, due_on, total, note, created_by)
        values (${supplierId}, ${num(body.purchase_order_id) || null}, ${number.slice(0, 60)},
                coalesce(${body.issued_on || null}::date, current_date), ${body.due_on || null}::date, ${total},
                ${body.note || null}, ${userId})
        on conflict (supplier_id, number) do update set
          total = excluded.total, due_on = excluded.due_on,
          note = coalesce(excluded.note, supplier_invoices.note),
          purchase_order_id = coalesce(excluded.purchase_order_id, supplier_invoices.purchase_order_id)
        returning *`;
      await audit(req, 'supplier.invoice', { actor: auth.id, entity: 'supplier_invoice', entityId: row.id, meta: { total } });
      return json({ invoice: row }, 201);
    }

    const invoicePayMatch = path.match(/^\/suppliers\/invoices\/(\d+)\/payments$/);
    if (invoicePayMatch && method === 'POST') {
      const id = Number(invoicePayMatch[1]);
      const amount = num(body.amount, 0);
      if (amount <= 0) return json({ error: 'أدخل مبلغ الدفعة' }, 400);
      const [inv] = await db()`select * from supplier_invoices where id = ${id}`;
      if (!inv) return json({ error: 'الفاتورة غير موجودة' }, 404);
      const [{ paid }] = await db()`select coalesce(sum(amount), 0) as paid from supplier_payments where invoice_id = ${id}`;
      if (Number(paid) + amount > Number(inv.total) + 0.009) {
        return json({ error: 'المبلغ أكبر من المتبقي على الفاتورة' }, 400);
      }
      const payMethod = ['cash', 'bank', 'card', 'cheque', 'wallet'].includes(body.method) ? body.method : 'cash';
      const userId = await userIdOf(auth);
      const [pay] = await db()`insert into supplier_payments (invoice_id, amount, method, paid_on, reference, paid_by)
        values (${id}, ${amount}, ${payMethod}, coalesce(${body.paid_on || null}::date, current_date),
                ${body.reference || null}, ${userId}) returning *`;
      const newPaid = Math.round((Number(paid) + amount) * 100) / 100;
      const status = newPaid >= Number(inv.total) - 0.009 ? 'paid' : 'partial';
      await db()`update supplier_invoices set status = ${status} where id = ${id}`;
      await audit(req, 'supplier.payment', { actor: auth.id, entity: 'supplier_invoice', entityId: id, meta: { amount, status } });
      return json({ payment: pay, status, paid: newPaid });
    }

    // ---------- reservations (section 7) ----------
    if (path === '/reservations' && method === 'GET') {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
        ? url.searchParams.get('date') : (await db()`select (now() at time zone ${TZ})::date as d`)[0].d;
      const dayStr = String(day).slice(0, 10);
      const status = String(url.searchParams.get('status') || '');
      const rows = await db()`select r.*, t.label as table_label, t.zone as table_zone
        from reservations r left join dining_tables t on t.id = r.table_id
        where (r.reserved_at at time zone ${TZ})::date = ${dayStr}::date
          and (${status || null}::text is null or r.status = ${status || null})
        order by r.reserved_at asc, r.id asc`;
      const [summary] = await db()`select
          count(*)::int as total,
          count(*) filter (where status in ('pending','confirmed'))::int as upcoming,
          count(*) filter (where status = 'seated')::int as seated,
          count(*) filter (where status = 'completed')::int as completed,
          count(*) filter (where status = 'no_show')::int as no_show,
          count(*) filter (where status = 'cancelled')::int as cancelled,
          count(*) filter (where status = 'waiting')::int as waiting,
          coalesce(sum(party_size) filter (where status in ('pending','confirmed','seated')), 0)::int as guests
        from reservations
        where (reserved_at at time zone ${TZ})::date = ${dayStr}::date`;
      return json({ date: dayStr, reservations: rows, summary });
    }

    if (path === '/reservations/floor' && method === 'GET') {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
        ? url.searchParams.get('date') : (await db()`select (now() at time zone ${TZ})::date as d`)[0].d;
      const dayStr = String(day).slice(0, 10);
      const tables = await db()`select id, label, zone, seats, status from dining_tables order by zone, id`;
      const booked = await db()`select r.id, r.code, r.table_id, r.name, r.phone, r.party_size, r.reserved_at,
          r.ends_at, r.status, r.vip, r.notes
        from reservations r
        where (r.reserved_at at time zone ${TZ})::date = ${dayStr}::date
          and r.status in ('pending','confirmed','seated')
        order by r.reserved_at`;
      return json({
        date: dayStr,
        zones: [...new Set(tables.map((t) => t.zone || 'الصالة'))],
        tables: tables.map((t) => ({ ...t, reservations: booked.filter((b) => Number(b.table_id) === Number(t.id)) })),
      });
    }

    if (path === '/reservations/waitlist' && method === 'GET') {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
        ? url.searchParams.get('date') : (await db()`select (now() at time zone ${TZ})::date as d`)[0].d;
      const rows = await db()`select r.*, t.label as table_label from reservations r
        left join dining_tables t on t.id = r.table_id
        where r.status = 'waiting' and (r.reserved_at at time zone ${TZ})::date = ${String(day).slice(0, 10)}::date
        order by r.created_at`;
      return json({ date: String(day).slice(0, 10), waiting: rows });
    }

    if (path === '/reservations/waitlist' && method === 'POST') {
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const party = num(body.party_size, 0);
      if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
      if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
      if (party < 1 || party > 30) return json({ error: 'عدد الضيوف غير صحيح' }, 400);
      const branch = await myBranchId(auth);
      const [row] = await db()`insert into reservations
          (branch_id, name, phone, party_size, reserved_at, ends_at, duration_min, status, notes, source)
        values (${branch}, ${name.slice(0, 80)}, ${phone}, ${party}, now(), now() + interval '90 minutes',
                ${RES_DEFAULT_MIN}, 'waiting', ${body.notes ? String(body.notes).slice(0, 300) : null}, 'walk_in')
        returning *`;
      const [withCode] = await db()`update reservations set code = ${`RES-${row.id}`} where id = ${row.id} returning *`;
      await logReservationEvent(row.id, null, 'waiting', auth.id, 'قائمة انتظار');
      return json({ reservation: withCode }, 201);
    }

    if (path === '/reservations' && method === 'POST') {
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      const party = num(body.party_size, 0);
      const date = String(body.date || '');
      const time = String(body.time || '');
      if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
      if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
      if (party < 1 || party > 40) return json({ error: 'عدد الضيوف غير صحيح' }, 400);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
        return json({ error: 'التاريخ أو الوقت غير صحيح' }, 400);
      }
      const branch = await myBranchId(auth);
      const hours = await hoursFor(branch, date);
      if (hours.closed) return json({ error: 'المطعم مغلق في هذا اليوم' }, 400);
      const made = await createReservation({
        branchId: branch, name: name.slice(0, 80), phone, partySize: party, date, time,
        duration: num(body.duration_min, RES_DEFAULT_MIN),
        notes: body.notes ? String(body.notes).slice(0, 300) : null,
        tableId: num(body.table_id) || null, vip: !!body.vip, zonePref: body.zone_pref || null,
        deposit: num(body.deposit, 0), source: ['web', 'phone', 'walk_in', 'app'].includes(body.source) ? body.source : 'phone',
        status: body.status === 'confirmed' ? 'confirmed' : 'pending', actorId: auth.id,
      });
      if (made.error) return json({ error: made.error, waitlist: !!made.waitlist }, made.status || 409);
      await audit(req, 'reservation.create', { actor: auth.id, entity: 'reservation', entityId: made.reservation.id,
        meta: { date, time, party, table: made.reservation.table_id } });
      await emitEvent('reservation', { action: 'created', id: Number(made.reservation.id), date, time, party });
      await notifyStaff({ roles: ['manager', 'cashier'], kind: 'reservation.new',
        title: `حجز جديد ${name} — ${date} ${time}`, body: `${party} أفراد · ${phone}`,
        link: '/reservations', branchId: branch });
      return json({ reservation: await reservationView(made.reservation.id) }, 201);
    }

    const resMatch = path.match(/^\/reservations\/(\d+)$/);
    if (resMatch && method === 'PATCH') {
      const id = Number(resMatch[1]);
      const [r] = await db()`select * from reservations where id = ${id}`;
      if (!r) return json({ error: 'الحجز غير موجود' }, 404);
      const next = body.status ? String(body.status) : null;
      if (next && !(RES_TRANSITIONS[r.status] || []).includes(next)) {
        return json({ error: `لا يمكن الانتقال من ${r.status} إلى ${next}` }, 400);
      }
      // Seating a guest from the waiting list has no table yet: give them the smallest
      // free one that fits, and only refuse when the floor is full.
      let seatTable = num(body.table_id) || r.table_id || null;
      if (next === 'seated' && !seatTable) {
        const [t] = await db()`select id from dining_tables
          where status = 'free' and seats >= ${r.party_size} order by seats, id limit 1`;
        seatTable = t ? Number(t.id) : null;
        if (!seatTable) return json({ error: 'لا توجد طاولة متاحة للجلوس الآن' }, 409);
      }
      try {
        if (next === 'seated') {
          const tableId = seatTable;
          // Seating takes the table for the rest of the booking window, so the floor
          // plan and the overlap rule both see it.
          await db()`update reservations set status = 'seated', seated_at = now(),
              table_id = ${tableId}, ends_at = greatest(ends_at, now() + interval '30 minutes'), updated_at = now()
            where id = ${id}`;
          await db()`update dining_tables set status = 'occupied' where id = ${tableId}`;
        } else if (next === 'completed' || next === 'cancelled' || next === 'no_show') {
          await db()`update reservations set status = ${next}, updated_at = now(),
              cancelled_reason = ${next === 'cancelled' ? (body.reason ? String(body.reason).slice(0, 200) : null) : r.cancelled_reason}
            where id = ${id}`;
          if (r.table_id) {
            await db()`update dining_tables set status = 'free' where id = ${r.table_id}
              and not exists (select 1 from reservations x where x.table_id = ${r.table_id}
                and x.status = 'seated' and x.id <> ${id})`;
          }
        } else {
          await db()`update reservations set status = coalesce(${next}, status),
              table_id = coalesce(${num(body.table_id) || null}::int, table_id),
              notes = coalesce(${body.notes ? String(body.notes).slice(0, 300) : null}, notes),
              vip = coalesce(${body.vip != null ? !!body.vip : null}::boolean, vip),
              deposit = coalesce(${body.deposit != null ? num(body.deposit, 0) : null}::numeric, deposit),
              deposit_paid = coalesce(${body.deposit_paid != null ? !!body.deposit_paid : null}::boolean, deposit_paid),
              updated_at = now()
            where id = ${id}`;
        }
      } catch (e) {
        if (e.code === '23P01' || /conflicting key/.test(String(e.message))) {
          return json({ error: 'الطاولة محجوزة في هذا الوقت', code: 'conflict' }, 409);
        }
        throw e;
      }
      if (next && next !== r.status) await logReservationEvent(id, r.status, next, auth.id, body.note || null);
      if (next && next !== r.status) {
        await emitEvent('reservation', { action: 'status', id: Number(id), status: next, from: r.status });
        const label = r.code || `#${id}`;
        if (next === 'confirmed') {
          await notifyCustomer(r.customer_id, 'reservation', `تم تأكيد حجزك ${label}`,
            `${String(r.reserved_at).slice(0, 10)} — ${r.party_size} أفراد`);
        }
        if (next === 'cancelled' || next === 'no_show') {
          await notifyCustomer(r.customer_id, 'reservation', `حجزك ${label} اتلغى`, body.reason ? String(body.reason).slice(0, 200) : null);
        }
      }
      await audit(req, 'reservation.update', { actor: auth.id, entity: 'reservation', entityId: id,
        meta: { from: r.status, to: next } });
      return json({ reservation: await reservationView(id) });
    }

    // ---------- kitchen display (KDS) ----------
    if (path === '/kitchen/orders' && method === 'GET') {
      const station = String(url.searchParams.get('station') || '');
      const [clock] = await db()`select now() as now`;
      const orders = await db()`select o.id, o.code, o.type, o.status, o.notes, o.created_at,
          o.kitchen_priority, o.kitchen_started_at, o.kitchen_ready_at,
          o.customer_name, o.source, t.label as table_label, t.zone as table_zone
        from orders o left join dining_tables t on t.id = o.table_id
        where o.status in ('open','preparing','ready') and o.deleted_at is null
        order by o.kitchen_priority desc, o.created_at asc limit 80`;
      const ids = orders.map((o) => Number(o.id));
      let items = [];
      let allergenRows = [];
      if (ids.length) {
        items = await db()`select oi.id, oi.order_id, oi.item_id, oi.name, oi.qty, oi.notes, oi.status,
            oi.station, oi.started_at, oi.ready_at, c.station as category_station,
            coalesce(m.prep_minutes, 0)::int as prep_minutes
          from order_items oi
          left join menu_items m on m.id = oi.item_id
          left join categories c on c.id = m.category_id
          where oi.order_id = any(${ids}::int[]) order by oi.id`;
        const productIds = [...new Set(items.map((i) => Number(i.item_id)).filter(Boolean))];
        if (productIds.length) {
          try {
            allergenRows = await db()`select pa.product_id, a.name from product_allergens pa
              join allergens a on a.id = pa.allergen_id
              where pa.product_id = any(${productIds}::int[])`;
          } catch {}
        }
      }
      const byProduct = new Map();
      for (const a of allergenRows) {
        const k = Number(a.product_id);
        if (!byProduct.has(k)) byProduct.set(k, []);
        byProduct.get(k).push(a.name);
      }
      const shaped = orders.map((o) => ({
        ...o,
        items: items
          .filter((i) => Number(i.order_id) === Number(o.id))
          .map((i) => ({
            ...i,
            station: stationFor(i, i.category_station),
            allergens: byProduct.get(Number(i.item_id)) || [],
          })),
      }));
      const visible = station && STATION_KEYS.includes(station)
        ? shaped.filter((o) => o.items.some((i) => i.station === station))
        : shaped;
      return json({ orders: visible, stations: STATIONS, server_now: clock.now });
    }

    const kitItemMatch = path.match(/^\/kitchen\/items\/(\d+)$/);
    if (kitItemMatch && method === 'PATCH') {
      const id = Number(kitItemMatch[1]);
      const status = String(body.status || '');
      if (!['new', 'preparing', 'ready'].includes(status)) return json({ error: 'حالة غير معروفة' }, 400);
      const [it] = await db()`select oi.id, oi.order_id, oi.status, o.status as order_status
        from order_items oi join orders o on o.id = oi.order_id where oi.id = ${id}`;
      if (!it) return json({ error: 'الصنف غير موجود' }, 404);
      if (['paid', 'cancelled'].includes(it.order_status)) return json({ error: 'الطلب مغلق' }, 400);
      await db()`update order_items set status = ${status},
          started_at = case when ${status} <> 'new' then coalesce(started_at, now()) else started_at end,
          ready_at = case when ${status} = 'ready' then coalesce(ready_at, now()) else ready_at end
        where id = ${id}`;
      if (status !== 'new' && it.order_status === 'open') {
        await db()`update orders set status = 'preparing', kitchen_started_at = coalesce(kitchen_started_at, now()) where id = ${it.order_id}`;
        await recordStatus(it.order_id, 'open', 'preparing', auth.id, 'بدء التحضير من شاشة المطبخ');
      }
      await audit(req, 'kitchen.item.status', { actor: auth.id, entity: 'order_item', entityId: id, meta: { status } });
      await emitEvent('kitchen', { action: 'item', id: Number(id), order_id: Number(it.order_id), status });
      const [fresh] = await db()`select id, order_id, name, qty, status, station, started_at, ready_at from order_items where id = ${id}`;
      return json({ item: fresh });
    }

    const kitOrderMatch = path.match(/^\/kitchen\/orders\/(\d+)\/status$/);
    if (kitOrderMatch && method === 'PATCH') {
      const id = Number(kitOrderMatch[1]);
      const status = String(body.status || '');
      if (!KITCHEN_FLOW.includes(status)) return json({ error: 'حالة غير معروفة' }, 400);
      const res = await moveOrderStatus(id, status, auth.id, body.note ? String(body.note).slice(0, 200) : null);
      if (res.error) return json({ error: res.error }, res.status);
      await audit(req, 'kitchen.order.status', { actor: auth.id, entity: 'order', entityId: id, meta: { status } });
      const o = res.order;
      return json({ order: { ...o, code: o.code || orderCode(o.id) } });
    }

    const kitPriorityMatch = path.match(/^\/kitchen\/orders\/(\d+)\/priority$/);
    if (kitPriorityMatch && method === 'PATCH') {
      const id = Number(kitPriorityMatch[1]);
      const p = Math.max(0, Math.min(2, num(body.priority, 0)));
      const [row] = await db()`update orders set kitchen_priority = ${p} where id = ${id} returning id, kitchen_priority`;
      if (row) await emitEvent('kitchen', { action: 'priority', id: Number(id), priority: Number(p) });
      return row ? json({ order: row }) : json({ error: 'الطلب غير موجود' }, 404);
    }

    if (path === '/kitchen/metrics' && method === 'GET') {
      const [today] = await db()`select
          count(*) filter (where status in ('served','paid'))::int as completed,
          coalesce(round(avg(extract(epoch from (kitchen_ready_at - coalesce(kitchen_started_at, created_at))) / 60)::numeric, 1), 0) as avg_minutes,
          coalesce(round(max(extract(epoch from (kitchen_ready_at - coalesce(kitchen_started_at, created_at))) / 60)::numeric, 1), 0) as slowest_minutes,
          count(*) filter (where status in ('open','preparing'))::int as active
        from orders
        where (created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date`;
      const stations = await db()`select coalesce(oi.station, 'hot') as station, count(*)::int as items
        from order_items oi join orders o on o.id = oi.order_id
        where oi.status = 'ready' and (o.created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date
        group by 1`;
      const [delayed] = await db()`select count(*)::int as n from orders
        where status in ('open','preparing') and created_at < now() - interval '20 minutes'`;
      return json({ today, stations, delayed: delayed.n });
    }

    // ---------- menu ----------
    if (path === '/menu' && method === 'GET') {
      const [categories, items] = await Promise.all([
        db()`select * from categories order by sort, id`,
        db()`select * from menu_items order by sort, id`,
      ]);
      return json({ categories, items });
    }
    if (path === '/menu/items' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم الصنف مطلوب' }, 400);
      const [row] = await db()`insert into menu_items (category_id, name, description, price, active)
        values (${num(body.category_id) || null}, ${name}, ${body.description || null}, ${num(body.price, 0)}, ${body.active !== false})
        returning *`;
      return json({ item: row }, 201);
    }
    const itemMatch = path.match(/^\/menu\/items\/(\d+)$/);
    if (itemMatch) {
      const id = Number(itemMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update menu_items set
            name = coalesce(${body.name ?? null}, name),
            description = coalesce(${body.description ?? null}, description),
            price = coalesce(${body.price != null ? num(body.price) : null}::numeric, price),
            category_id = coalesce(${body.category_id != null ? num(body.category_id) : null}::int, category_id),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active),
            image_url = coalesce(${body.image_url ?? null}, image_url),
            dietary_tags = coalesce(${Array.isArray(body.dietary_tags) ? body.dietary_tags : null}::text[], dietary_tags),
            ingredients = coalesce(${body.ingredients ?? null}, ingredients),
            calories = coalesce(${body.calories != null ? num(body.calories) : null}::int, calories),
            protein = coalesce(${body.protein != null ? num(body.protein) : null}::numeric, protein),
            carbs = coalesce(${body.carbs != null ? num(body.carbs) : null}::numeric, carbs),
            fat = coalesce(${body.fat != null ? num(body.fat) : null}::numeric, fat),
            is_featured = coalesce(${body.is_featured != null ? !!body.is_featured : null}::boolean, is_featured),
            is_seasonal = coalesce(${body.is_seasonal != null ? !!body.is_seasonal : null}::boolean, is_seasonal),
            chef_pick = coalesce(${body.chef_pick != null ? !!body.chef_pick : null}::boolean, chef_pick),
            sold_out = coalesce(${body.sold_out != null ? !!body.sold_out : null}::boolean, sold_out)
          where id = ${id} returning *`;
        return row ? json({ item: row }) : json({ error: 'الصنف غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update menu_items set active = false where id = ${id}`;
        return json({ ok: true });
      }
    }

    // Allergens on a dish (s9-10): the badge on the kitchen card and the warning on
    // the site both read product_allergens, so the list is editable from the menu.
    if (path === '/menu/allergens' && method === 'GET') {
      const [allergens, links] = await Promise.all([
        db()`select id, name, icon from allergens order by id`,
        db()`select product_id, allergen_id from product_allergens`,
      ]);
      return json({ allergens, links });
    }
    const itemAllergenMatch = path.match(/^\/menu\/items\/(\d+)\/allergens$/);
    if (itemAllergenMatch) {
      const id = Number(itemAllergenMatch[1]);
      if (method === 'GET') {
        const rows = await db()`select allergen_id from product_allergens where product_id = ${id}`;
        return json({ allergen_ids: rows.map((r) => Number(r.allergen_id)) });
      }
      if (method === 'PUT') {
        const [item] = await db()`select id from menu_items where id = ${id}`;
        if (!item) return json({ error: 'الصنف غير موجود' }, 404);
        const ids = [...new Set((Array.isArray(body.allergen_ids) ? body.allergen_ids : []).map((v) => num(v)).filter(Boolean))];
        await db()`delete from product_allergens where product_id = ${id}`;
        for (const aid of ids) {
          await db()`insert into product_allergens (product_id, allergen_id) values (${id}, ${aid}) on conflict do nothing`;
        }
        await emitEvent('menu', { action: 'allergens', id: Number(id), count: ids.length });
        await audit(req, 'menu.allergens', { actor: auth.id, entity: 'menu_item', entityId: id, meta: { allergens: ids.length } });
        return json({ allergen_ids: ids });
      }
    }

    // Sizes and add-ons for one dish: the sizes live in product_variants, the
    // add-on groups are shared and attached through product_modifier_groups.
    const optionsMatch = path.match(/^\/menu\/items\/(\d+)\/options$/);
    if (optionsMatch) {
      const id = Number(optionsMatch[1]);
      if (method === 'GET') {
        const [variants, groups, allGroups] = await Promise.all([
          db()`select id, name, price_delta, active from product_variants where product_id = ${id} order by price_delta, id`,
          db()`select g.id, g.name, g.required, g.min_select, g.max_select from product_modifier_groups pg
                 join modifier_groups g on g.id = pg.group_id where pg.product_id = ${id} order by g.id`,
          db()`select g.id, g.name, g.required, g.min_select, g.max_select,
                 (select json_agg(json_build_object('id', m.id, 'name', m.name, 'price_delta', m.price_delta) order by m.id)
                    from modifiers m where m.group_id = g.id and m.active) as options
               from modifier_groups g order by g.id`,
        ]);
        return json({ variants, groups, all_groups: allGroups });
      }
      if (method === 'PUT') {
        const variants = Array.isArray(body.variants) ? body.variants.slice(0, 12) : [];
        const groupIds = Array.isArray(body.group_ids) ? body.group_ids.map(num).filter(Boolean).slice(0, 12) : [];
        await db()`delete from product_variants where product_id = ${id}`;
        for (const v of variants) {
          const name = String(v.name || '').trim();
          if (!name) continue;
          await db()`insert into product_variants (product_id, name, price_delta, active)
            values (${id}, ${name.slice(0, 60)}, ${num(v.price_delta, 0)}, true)`;
        }
        await db()`delete from product_modifier_groups where product_id = ${id}`;
        for (const gid of groupIds) {
          await db()`insert into product_modifier_groups (product_id, group_id) values (${id}, ${gid}) on conflict do nothing`;
        }
        await audit(req, 'menu.options.update', { actor: auth.id, entity: 'menu_item', entityId: id,
          meta: { variants: variants.length, groups: groupIds.length } });
        return json({ ok: true });
      }
    }
    // Recipe lines drive the plate cost. Cost is qty x the ingredient's current
    // cost_per_unit; the margin is the menu price minus that cost.
    if (path === '/menu/recipes' && method === 'GET') {
      const items = await db()`select id, name, price, category_id, active from menu_items where deleted_at is null order by sort, id`;
      const lines = await db()`select r.item_id, r.ingredient_id, r.qty, i.name as ingredient, i.unit, i.cost_per_unit
        from recipes r join ingredients i on i.id = r.ingredient_id order by r.item_id, r.ingredient_id`;
      const byItem = new Map();
      for (const l of lines) {
        const k = Number(l.item_id);
        if (!byItem.has(k)) byItem.set(k, []);
        byItem.get(k).push({ ...l, line_cost: Math.round(Number(l.qty) * Number(l.cost_per_unit) * 100) / 100 });
      }
      const versions = await db()`select item_id, max(version)::int as version from recipe_versions group by item_id`;
      const versionOf = new Map(versions.map((v) => [Number(v.item_id), Number(v.version)]));
      const out = items.map((it) => {
        const mine = byItem.get(Number(it.id)) || [];
        const cost = Math.round(mine.reduce((sum, l) => sum + Number(l.line_cost), 0) * 100) / 100;
        const price = Number(it.price) || 0;
        return {
          ...it,
          lines: mine,
          cost,
          margin: Math.round((price - cost) * 100) / 100,
          margin_pct: price > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : null,
          version: versionOf.get(Number(it.id)) || 0,
        };
      });
      return json({ items: out });
    }

    const recipeHistory = path.match(/^\/menu\/items\/(\d+)\/recipe\/versions$/);
    if (recipeHistory && method === 'GET') {
      const id = Number(recipeHistory[1]);
      const rows = await db()`select id, version, cost, lines, created_at from recipe_versions
        where item_id = ${id} order by version desc limit 20`;
      return json({ versions: rows });
    }

    const recipeMatch = path.match(/^\/menu\/items\/(\d+)\/recipe$/);
    if (recipeMatch && method === 'PUT') {
      const id = Number(recipeMatch[1]);
      const [item] = await db()`select id from menu_items where id = ${id}`;
      if (!item) return json({ error: 'الصنف غير موجود' }, 404);
      const lines = Array.isArray(body.lines)
        ? body.lines.filter((l) => num(l.ingredient_id) > 0 && num(l.qty) > 0)
        : [];
      await db()`delete from recipes where item_id = ${id}`;
      for (const l of lines) {
        await db()`insert into recipes (item_id, ingredient_id, qty) values (${id}, ${num(l.ingredient_id)}, ${num(l.qty)})`;
      }
      // Versioning (s11-28): every save keeps a snapshot of the lines and their cost.
      const snapshot = [];
      let cost = 0;
      for (const l of lines) {
        const [ing] = await db()`select name, unit, cost_per_unit from ingredients where id = ${num(l.ingredient_id)}`;
        const qty = num(l.qty);
        const lineCost = Math.round(qty * Number(ing?.cost_per_unit || 0) * 100) / 100;
        cost += lineCost;
        snapshot.push({ ingredient_id: num(l.ingredient_id), name: ing?.name || null, unit: ing?.unit || null, qty, unit_cost: Number(ing?.cost_per_unit || 0), line_cost: lineCost });
      }
      const [{ next }] = await db()`select coalesce(max(version), 0) + 1 as next from recipe_versions where item_id = ${id}`;
      const userId = await userIdOf(auth);
      await db()`insert into recipe_versions (item_id, version, lines, cost, created_by)
        values (${id}, ${Number(next)}, ${JSON.stringify(snapshot)}::jsonb, ${Math.round(cost * 100) / 100}, ${userId})
        on conflict (item_id, version) do nothing`;
      await audit(req, 'menu.recipe.update', { actor: auth.id, entity: 'menu_item', entityId: id, meta: { lines: lines.length, version: Number(next) } });
      return json({ ok: true, lines: lines.length, version: Number(next), cost: Math.round(cost * 100) / 100 });
    }

    // Batches from goods receiving, with expiry.
    if (path === '/stock/expiry' && method === 'GET') {
      const days = Math.max(0, Math.min(365, num(url.searchParams.get('days'), 30)));
      const batches = await db()`select b.id, b.ingredient_id, i.name as ingredient, i.unit, b.batch_no,
          coalesce(b.remaining, b.qty) as qty,
          b.unit_cost, b.received_at, b.expires_on,
          (b.expires_on - (now() at time zone ${TZ})::date) as days_left
        from inventory_batches b left join ingredients i on i.id = b.ingredient_id
        where coalesce(b.remaining, b.qty) > 0 and b.expires_on is not null
          and b.expires_on <= (now() at time zone ${TZ})::date + ${days}::int
        order by b.expires_on asc, b.id desc limit 100`;
      const expired = batches.filter((b) => b.days_left != null && Number(b.days_left) < 0).length;
      return json({ batches, expired, days });
    }

    // A stock count: the manager types what they counted and the difference is
    // written as a movement with reason 'count'.
    if (path === '/stock/count' && method === 'POST') {
      const rows = Array.isArray(body.items) ? body.items.filter((i) => num(i.ingredient_id) > 0 && i.counted_qty !== undefined && i.counted_qty !== '') : [];
      if (!rows.length) return json({ error: 'أدخل كمية واحدة على الأقل' }, 400);
      const results = [];
      for (const r of rows) {
        const [ing] = await db()`select id, name, qty from ingredients where id = ${num(r.ingredient_id)}`;
        if (!ing) continue;
        const counted = num(r.counted_qty, 0);
        const delta = Math.round((counted - Number(ing.qty)) * 1000) / 1000;
        if (delta === 0) { results.push({ id: ing.id, delta: 0 }); continue; }
        await branchMove(ing.id, delta);
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${ing.id}, ${delta}, 'count')`;
        results.push({ id: ing.id, name: ing.name, delta });
      }
      await audit(req, 'stock.count', { actor: auth.id, entity: 'ingredients', meta: { rows: results.length } });
      return json({ ok: true, results });
    }

    // Last unit cost per supplier for each ingredient, so the cheapest can be seen.
    if (path === '/purchases/prices' && method === 'GET') {
      const rows = await db()`select distinct on (pi.ingredient_id, p.supplier_id)
          pi.ingredient_id, i.name as ingredient, i.unit, p.supplier_id, s.name as supplier,
          pi.unit_cost, p.ordered_at, p.code
        from purchase_items pi
        join purchase_orders p on p.id = pi.purchase_order_id
        left join suppliers s on s.id = p.supplier_id
        left join ingredients i on i.id = pi.ingredient_id
        where p.status in ('sent','partial','received') and pi.unit_cost > 0
        order by pi.ingredient_id, p.supplier_id, p.ordered_at desc`;
      return json({ prices: rows });
    }

    if (path === '/menu/categories' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم القسم مطلوب' }, 400);
      const [row] = await db()`insert into categories (name, sort) values (${name}, ${num(body.sort, 0)}) returning *`;
      return json({ category: row }, 201);
    }

    // ---------- tables ----------
    if (path === '/tables' && method === 'GET') {
      const rows = await db()`select t.*, s.name as waiter, o.id as order_id, o.code as order_code,
          o.status as order_status, o.total as order_total
        from dining_tables t
        left join staff s on s.id = t.waiter_id
        left join lateral (
          select id, code, status, total from orders where table_id = t.id and status in ('open','preparing','ready','served')
          order by id desc limit 1
        ) o on true
        order by t.id`;
      return json({ tables: rows });
    }
    if (path === '/tables' && method === 'POST') {
      const label = String(body.label || '').trim();
      if (!label) return json({ error: 'اسم الطاولة مطلوب' }, 400);
      const [row] = await db()`insert into dining_tables (label, zone, seats) values (${label}, ${body.zone || 'الصالة'}, ${num(body.seats, 4)}) returning *`;
      return json({ table: row }, 201);
    }
    const tableMatch = path.match(/^\/tables\/(\d+)$/);
    if (tableMatch && method === 'PATCH') {
      const id = Number(tableMatch[1]);
      // The floor has six states, and only those: anything else would leave the
      // waiter screen with a colour it cannot draw.
      if (body.status != null && !TABLE_STATUS.includes(String(body.status))) {
        return json({ error: 'حالة الطاولة غير معروفة' }, 400);
      }
      const [row] = await db()`update dining_tables set
          label = coalesce(${body.label ?? null}, label),
          zone = coalesce(${body.zone ?? null}, zone),
          seats = coalesce(${body.seats != null ? num(body.seats) : null}::int, seats),
          status = coalesce(${body.status ?? null}, status),
          status_changed_at = case when ${body.status != null} then now() else status_changed_at end,
          waiter_id = case when ${body.waiter_id !== undefined} then ${body.waiter_id == null ? null : num(body.waiter_id)}::int else waiter_id end
        where id = ${id} returning *`;
      if (!row) return json({ error: 'الطاولة غير موجودة' }, 404);
      if (body.status != null) {
        await audit(req, 'tables.status', { actor: auth.id, entity: 'dining_table', entityId: id, meta: { status: body.status } });
        await emitEvent('table', { action: 'status', id: Number(id), status: String(body.status) });
      }
      return json({ table: row });
    }

    // ---------- waiter app (section 10) ----------
    if (path === '/waiter/floor' && method === 'GET') {
      // Everything a waiter needs in one read: the floor with its live orders, the
      // calls waiting to be answered, and who is on each table.
      const tables = await db()`select t.id, t.label, t.zone, t.seats, t.status, t.waiter_id,
          s.name as waiter, o.id as order_id, o.code as order_code, o.status as order_status,
          o.subtotal as order_subtotal, o.total as order_total, o.notes as order_notes,
          (select count(*)::int from order_items oi where oi.order_id = o.id) as lines,
          (select coalesce(sum(oi.qty), 0)::int from order_items oi where oi.order_id = o.id) as items,
          (select count(*)::int from service_requests r where r.table_id = t.id and r.status <> 'done') as open_requests
        from dining_tables t
        left join staff s on s.id = t.waiter_id
        left join lateral (
          select id, code, status, subtotal, total, notes from orders
          where table_id = t.id and status in ('open','preparing','ready','served')
          order by id desc limit 1
        ) o on true
        order by t.zone, t.label`;
      // An open order is only priced when it is paid, so the floor shows a running
      // bill from the subtotal at the branch's own service and tax rates.
      const st = await getSettings();
      const rates = await branchRates(null, st);
      const priced = tables.map((t) => {
        const sub = Number(t.order_subtotal || 0);
        const service = Math.round(sub * (Number(rates.service_rate || 0) / 100) * 100) / 100;
        const tax = Math.round((sub + service) * (Number(rates.tax_rate || 0) / 100) * 100) / 100;
        return { ...t, order_running: t.order_id ? Math.round((sub + service + tax) * 100) / 100 : 0 };
      });
      const requests = await db()`select r.*, t.label as table_label, rs.name as raised_name
        from service_requests r
        left join dining_tables t on t.id = r.table_id
        left join staff rs on rs.id = r.raised_by
        where r.status <> 'done'
        order by r.created_at desc limit 50`;
      const staff = await db()`select id, name, role from staff where active = true and role in ('waiter','manager','cashier') order by name`;
      return json({ tables: priced, requests, staff, me: { id: auth.id, name: auth.name, role: auth.role } });
    }

    // Moving a party to another table keeps the order, its items and its money.
    const tableMoveMatch = path.match(/^\/tables\/(\d+)\/transfer$/);
    if (tableMoveMatch && method === 'POST') {
      const fromId = Number(tableMoveMatch[1]);
      const toId = num(body.to_table_id);
      if (!toId || toId === fromId) return json({ error: 'اختار طاولة تانية' }, 400);
      const [to] = await db()`select id, label from dining_tables where id = ${toId}`;
      if (!to) return json({ error: 'الطاولة غير موجودة' }, 404);
      const [busy] = await db()`select 1 as x from orders where table_id = ${toId} and status in ('open','preparing','ready','served') limit 1`;
      if (busy) return json({ error: 'الطاولة الجديدة فيها طلب مفتوح' }, 400);
      const [o] = await db()`select id from orders where table_id = ${fromId} and status in ('open','preparing','ready','served') order by id desc limit 1`;
      if (!o) return json({ error: 'مفيش طلب مفتوح على الطاولة دي' }, 400);
      await db()`update orders set table_id = ${toId} where id = ${o.id}`;
      await db()`update dining_tables set status = 'free', waiter_id = null, status_changed_at = now() where id = ${fromId}`;
      await db()`update dining_tables set status = 'occupied', status_changed_at = now() where id = ${toId}`;
      await audit(req, 'tables.transfer', { actor: auth.id, entity: 'order', entityId: o.id, meta: { from: fromId, to: toId } });
      await emitEvent('table', { action: 'transfer', from: Number(fromId), to: Number(toId) });
      return json({ moved: true, order_id: o.id, to: to.label });
    }

    // Two tables on one bill: the party moves together and pays once (section 8).
    const mergeMatch = path.match(/^\/tables\/(\d+)\/merge$/);
    if (mergeMatch && method === 'POST') {
      const toId = Number(mergeMatch[1]);
      const fromId = num(body.from_table_id);
      if (!fromId || fromId === toId) return json({ error: 'اختار الطاولة اللي هتتدمج' }, 400);
      const [toOrder] = await db()`select id, notes from orders where table_id = ${toId} and status in ('open','preparing','ready','served') order by id desc limit 1`;
      const [fromOrder] = await db()`select id, code from orders where table_id = ${fromId} and status in ('open','preparing','ready','served') order by id desc limit 1`;
      if (!toOrder) return json({ error: 'الطاولة دي مفيش عليها طلب مفتوح' }, 400);
      if (!fromOrder) return json({ error: 'مفيش طلب مفتوح على الطاولة اللي هتتدمج' }, 400);
      // The lines move, so the kitchen keeps working on them and the bill follows the
      // items. The empty order left behind is closed without touching stock, because
      // the dishes did not leave the restaurant.
      await db()`update order_items set order_id = ${toOrder.id} where order_id = ${fromOrder.id}`;
      await db()`update orders set status = 'cancelled', subtotal = 0, total = 0 where id = ${fromOrder.id}`;
      await db()`update orders set subtotal = (select coalesce(sum(price * qty), 0) from order_items where order_id = ${toOrder.id}),
          notes = concat_ws(' · ', notes, ${'مدموج مع ' + (fromOrder.code || orderCode(fromOrder.id))}::text)
        where id = ${toOrder.id}`;
      await db()`update dining_tables set status = 'free', waiter_id = null, status_changed_at = now() where id = ${fromId}`;
      await audit(req, 'tables.merge', { actor: auth.id, entity: 'order', entityId: toOrder.id, meta: { from: fromId, to: toId } });
      await emitEvent('table', { action: 'merge', from: Number(fromId), to: Number(toId) });
      return json({ merged: true, order_id: toOrder.id });
    }

    // A call from the floor: help, cleaning, or the bill.
    if (path === '/service-requests' && method === 'POST') {
      const kind = ['assistance', 'cleaning', 'bill'].includes(body.kind) ? body.kind : 'assistance';
      const tableId = num(body.table_id) || null;
      if (tableId) {
        const [t] = await db()`select id from dining_tables where id = ${tableId}`;
        if (!t) return json({ error: 'الطاولة غير موجودة' }, 404);
      }
      const [row] = await db()`insert into service_requests (table_id, kind, note, raised_by)
        values (${tableId}, ${kind}, ${body.note ? String(body.note).slice(0, 300) : null}, ${auth.id}) returning *`;
      if (tableId && kind === 'cleaning') {
        await db()`update dining_tables set status = 'cleaning', status_changed_at = now() where id = ${tableId}`;
      }
      if (tableId && kind === 'bill') {
        await db()`update dining_tables set status = 'waiting_payment', status_changed_at = now() where id = ${tableId}`;
      }
      await audit(req, 'service.request', { actor: auth.id, entity: 'dining_table', entityId: tableId, meta: { kind } });
      return json({ request: row }, 201);
    }
    const serviceMatch = path.match(/^\/service-requests\/(\d+)$/);
    if (serviceMatch && method === 'PATCH') {
      const id = Number(serviceMatch[1]);
      const status = ['ack', 'done'].includes(body.status) ? body.status : 'ack';
      const [row] = await db()`update service_requests set status = ${status},
          acked_by = case when ${status} = 'ack' then ${auth.id} else acked_by end,
          acked_at = case when ${status} = 'ack' then coalesce(acked_at, now()) else acked_at end,
          done_at = case when ${status} = 'done' then now() else done_at end
        where id = ${id} returning *`;
      if (!row) return json({ error: 'الطلب غير موجود' }, 404);
      // Answering a call frees the table again: cleaning done means the table is
      // ready, and a served bill means the cashier is closing it.
      if (status === 'done' && row.table_id && row.kind === 'cleaning') {
        await db()`update dining_tables set status = 'free', status_changed_at = now() where id = ${row.table_id}`;
      }
      return json({ request: row });
    }

    // ---------- stock ----------
    if (path === '/stock' && method === 'GET') {
      const rows = await db()`select * from ingredients order by name`;
      return json({ ingredients: rows, low: rows.filter((r) => Number(r.qty) <= Number(r.low_threshold)) });
    }
    if (path === '/stock' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم المادة مطلوب' }, 400);
      const [row] = await db()`insert into ingredients (name, unit, qty, low_threshold, max_qty, cost_per_unit, kind)
        values (${name}, ${body.unit || 'كجم'}, ${num(body.qty, 0)}, ${num(body.low_threshold, 0)},
                ${body.max_qty != null ? num(body.max_qty) : null}::numeric, ${num(body.cost_per_unit, 0)},
                ${['raw', 'ingredient', 'finished', 'packaging', 'beverage', 'supply'].includes(body.kind) ? body.kind : 'raw'})
        returning *`;
      if (Number(row.qty) > 0) await branchMove(row.id, Number(row.qty));
      const [fresh] = await db()`select * from ingredients where id = ${row.id}`;
      return json({ ingredient: fresh }, 201);
    }
    const stockMatch = path.match(/^\/stock\/(\d+)(?:\/(adjust))?$/);
    if (stockMatch) {
      const id = Number(stockMatch[1]);
      const action = stockMatch[2];
      if (action === 'adjust' && method === 'POST') {
        const delta = num(body.delta, 0);
        if (!delta) return json({ error: 'أدخل كمية' }, 400);
        const [exists] = await db()`select id from ingredients where id = ${id}`;
        if (!exists) return json({ error: 'المادة غير موجودة' }, 404);
        await branchMove(id, delta);
        const [row] = await db()`select * from ingredients where id = ${id}`;
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${id}, ${delta}, ${body.reason || 'adjust'})`;
        await emitEvent('stock', { action: 'adjust', id: Number(id), qty: Number(row.qty) });
        await checkLowStock([id]);
        return json({ ingredient: row });
      }
      if (!action && method === 'PATCH') {
        const [row] = await db()`update ingredients set
            name = coalesce(${body.name ?? null}, name),
            unit = coalesce(${body.unit ?? null}, unit),
            low_threshold = coalesce(${body.low_threshold != null ? num(body.low_threshold) : null}::numeric, low_threshold),
            max_qty = coalesce(${body.max_qty != null ? num(body.max_qty) : null}::numeric, max_qty),
            kind = coalesce(${['raw', 'ingredient', 'finished', 'packaging', 'beverage', 'supply'].includes(body.kind) ? body.kind : null}, kind),
            cost_per_unit = coalesce(${body.cost_per_unit != null ? num(body.cost_per_unit) : null}::numeric, cost_per_unit),
            updated_at = now()
          where id = ${id} returning *`;
        return row ? json({ ingredient: row }) : json({ error: 'المادة غير موجودة' }, 404);
      }
    }
    if (path === '/stock/movements' && method === 'GET') {
      const ingredientId = num(url.searchParams.get('ingredient_id')) || null;
      const reason = String(url.searchParams.get('reason') || '');
      const days = Math.min(365, Math.max(1, num(url.searchParams.get('days'), 30)));
      const rows = await db()`select m.*, i.name as ingredient, i.unit from stock_movements m
        join ingredients i on i.id = m.ingredient_id
        where m.created_at > now() - (${days} || ' days')::interval
          and (${ingredientId}::int is null or m.ingredient_id = ${ingredientId}::int)
          and (${reason} = '' or m.reason = ${reason})
        order by m.created_at desc limit 200`;
      const [totals] = await db()`select count(*)::int as n,
          coalesce(sum(case when m.delta > 0 then m.delta else 0 end), 0) as in_qty,
          coalesce(sum(case when m.delta < 0 then -m.delta else 0 end), 0) as out_qty
        from stock_movements m where m.created_at > now() - (${days} || ' days')::interval`;
      const reasons = await db()`select reason, count(*)::int as n from stock_movements
        where created_at > now() - (${days} || ' days')::interval group by reason order by n desc`;
      return json({ movements: rows, totals, reasons, days });
    }

    // FIFO valuation: what is on hand per batch layer (s11-17).
    if (path === '/stock/valuation' && method === 'GET') {
      const layers = await db()`select b.id, b.ingredient_id, i.name as ingredient, i.unit, b.batch_no,
          coalesce(b.remaining, 0) as remaining, b.qty, b.unit_cost, b.expires_on, b.received_at
        from inventory_batches b join ingredients i on i.id = b.ingredient_id
        where coalesce(b.remaining, 0) > 0
        order by i.name, b.expires_on nulls last, b.received_at asc`;
      const [totals] = await db()`select coalesce(sum(coalesce(b.remaining, 0) * b.unit_cost), 0) as value,
          count(*)::int as layers from inventory_batches b where coalesce(b.remaining, 0) > 0`;
      return json({ layers, totals });
    }

    // Write off everything past its expiry date (s11-15).
    if (path === '/stock/expiry/writeoff' && method === 'POST') {
      const rows = await db()`select b.id, b.ingredient_id, coalesce(b.remaining, 0) as remaining, b.unit_cost
        from inventory_batches b
        where b.expires_on is not null and b.expires_on < (now() at time zone ${TZ})::date
          and coalesce(b.remaining, 0) > 0`;
      if (!rows.length) return json({ batches: 0, cost: 0 });
      const userId = await userIdOf(auth);
      const [main] = await db()`select id from branches order by id limit 1`;
      let cost = 0;
      for (const b of rows) {
        const qty = Number(b.remaining);
        const lineCost = Math.round(qty * Number(b.unit_cost) * 100) / 100;
        cost += lineCost;
        await db()`insert into waste_logs (branch_id, ingredient_id, qty, reason, cost, note, logged_by)
          values (${Number(main.id)}, ${b.ingredient_id}, ${qty}, 'expired', ${lineCost}, ${'دفعة ' + b.id + ' منتهية الصلاحية'}, ${userId})`;
        await branchMove(b.ingredient_id, -qty);
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${b.ingredient_id}, ${-qty}, 'waste')`;
        await db()`update inventory_batches set remaining = 0 where id = ${b.id}`;
      }
      await audit(req, 'stock.expiry.writeoff', { actor: auth.id, entity: 'inventory_batches', meta: { batches: rows.length, cost } });
      return json({ batches: rows.length, cost: Math.round(cost * 100) / 100 });
    }

    // What each branch holds (s11-10, branch isolation).
    if (path === '/stock/branches' && method === 'GET') {
      const branches = await db()`select b.id, b.name, b.code,
          coalesce(sum(bs.qty * i.cost_per_unit), 0) as value,
          count(bs.ingredient_id) filter (where bs.qty <> 0)::int as items
        from branches b
        left join branch_stock bs on bs.branch_id = b.id
        left join ingredients i on i.id = bs.ingredient_id
        group by b.id, b.name, b.code order by b.id`;
      const stock = await db()`select bs.ingredient_id, i.name as ingredient, i.unit, bs.branch_id, bs.qty
        from branch_stock bs join ingredients i on i.id = bs.ingredient_id
        where bs.qty <> 0 order by i.name, bs.branch_id`;
      return json({ branches, stock });
    }

    // Stock transfers between branches (s11-10).
    if (path === '/stock/transfers' && method === 'GET') {
      const rows = await db()`select t.*, f.name as from_branch, d.name as to_branch, u.name as created_by_name,
          (select count(*)::int from stock_transfer_items ti where ti.transfer_id = t.id) as items_count,
          (select coalesce(sum(ti.qty), 0) from stock_transfer_items ti where ti.transfer_id = t.id) as total_qty
        from stock_transfers t
        left join branches f on f.id = t.from_branch_id
        left join branches d on d.id = t.to_branch_id
        left join users u on u.id = t.created_by
        order by t.id desc limit 40`;
      const ids = rows.map((r) => Number(r.id));
      const items = ids.length
        ? await db()`select ti.*, i.name as ingredient, i.unit from stock_transfer_items ti
            left join ingredients i on i.id = ti.ingredient_id
            where ti.transfer_id = any(${ids}::int[]) order by ti.id`
        : [];
      const branches = await db()`select id, name, code from branches order by id`;
      return json({ transfers: rows, items, branches });
    }

    if (path === '/stock/transfers' && method === 'POST') {
      const items = Array.isArray(body.items)
        ? body.items.filter((i) => num(i.ingredient_id) > 0 && num(i.qty) > 0)
        : [];
      if (!items.length) return json({ error: 'أضف مادة واحدة على الأقل' }, 400);
      const [main] = await db()`select id from branches order by id limit 1`;
      const fromId = num(body.from_branch_id) || Number(main.id);
      const toId = num(body.to_branch_id);
      if (!toId) return json({ error: 'اختر الفرع المستلم' }, 400);
      if (toId === fromId) return json({ error: 'لا يمكن التحويل إلى نفس الفرع' }, 400);
      const [dest] = await db()`select id from branches where id = ${toId}`;
      if (!dest) return json({ error: 'الفرع غير موجود' }, 404);
      for (const i of items) {
        const [ing] = await db()`select qty from ingredients where id = ${num(i.ingredient_id)}`;
        if (!ing) return json({ error: 'المادة غير موجودة' }, 404);
        const [atSource] = await db()`select coalesce(qty, 0) as qty from branch_stock
          where branch_id = ${fromId} and ingredient_id = ${num(i.ingredient_id)}`;
        if (Number(atSource ? atSource.qty : 0) < num(i.qty)) {
          return json({ error: 'الكمية أكبر من المتاح في الفرع المُرسل' }, 400);
        }
      }
      const userId = await userIdOf(auth);
      const [tr] = await db()`with n as (select nextval(pg_get_serial_sequence('stock_transfers','id')) as nid)
        insert into stock_transfers (id, code, from_branch_id, to_branch_id, status, note, created_by)
        select n.nid, 'TR-' || (1000 + n.nid), ${fromId}, ${toId}, 'in_transit', ${body.note || null}, ${userId}
        from n returning id`;
      for (const i of items) {
        const qty = num(i.qty);
        await db()`insert into stock_transfer_items (transfer_id, ingredient_id, qty) values (${tr.id}, ${num(i.ingredient_id)}, ${qty})`;
        await branchMove(num(i.ingredient_id), -qty, fromId);
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${num(i.ingredient_id)}, ${-qty}, 'transfer_out')`;
        await drawFromBatches(num(i.ingredient_id), qty);
      }
      await audit(req, 'stock.transfer', { actor: auth.id, entity: 'stock_transfer', entityId: tr.id, meta: { toId } });
      const [fresh] = await db()`select * from stock_transfers where id = ${tr.id}`;
      return json({ transfer: fresh }, 201);
    }

    const transferMatch = path.match(/^\/stock\/transfers\/(\d+)\/(receive|cancel)$/);
    if (transferMatch && method === 'POST') {
      const id = Number(transferMatch[1]);
      const action = transferMatch[2];
      const [tr] = await db()`select * from stock_transfers where id = ${id}`;
      if (!tr) return json({ error: 'التحويل غير موجود' }, 404);
      if (tr.status !== 'in_transit') return json({ error: 'تم البت في هذا التحويل بالفعل' }, 400);
      const lines = await db()`select ingredient_id, qty from stock_transfer_items where transfer_id = ${id}`;
      if (action === 'cancel') {
        for (const l of lines) {
          await branchMove(l.ingredient_id, Number(l.qty), tr.from_branch_id);
          await db()`insert into stock_movements (ingredient_id, delta, reason) values (${l.ingredient_id}, ${Number(l.qty)}, 'transfer_cancel')`;
          await returnToBatches(l.ingredient_id, Number(l.qty));
        }
        await db()`update stock_transfers set status = 'cancelled' where id = ${id}`;
        return json({ ok: true });
      }
      for (const l of lines) {
        await branchMove(l.ingredient_id, Number(l.qty), tr.to_branch_id);
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${l.ingredient_id}, ${Number(l.qty)}, 'transfer_in')`;
        await returnToBatches(l.ingredient_id, Number(l.qty));
      }
      const userId = await userIdOf(auth);
      await db()`update stock_transfers set status = 'received', received_at = now(), received_by = ${userId} where id = ${id}`;
      await audit(req, 'stock.transfer.receive', { actor: auth.id, entity: 'stock_transfer', entityId: id });
      const [fresh] = await db()`select * from stock_transfers where id = ${id}`;
      return json({ transfer: fresh });
    }

    // ---------- reports ----------
    if (path === '/reports/summary' && method === 'GET') {
      const date = url.searchParams.get('date');
      const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
      const [totals] = await db()`select
          count(*)::int as orders,
          coalesce(sum(o.total), 0) as revenue,
          coalesce(sum(o.discount), 0) as discounts,
          coalesce(sum(o.service), 0) as service,
          coalesce(sum(o.tax), 0) as tax,
          coalesce(avg(o.total), 0) as avg_ticket,
          coalesce(sum(case when o.payment_method = 'cash' then o.total else 0 end), 0) as cash,
          coalesce(sum(case when o.payment_method = 'card' then o.total else 0 end), 0) as card,
          coalesce(sum(case when o.payment_method = 'wallet' then o.total else 0 end), 0) as wallet
        from orders o
        where o.status = 'paid'
          and (o.paid_at at time zone ${TZ})::date = coalesce(${day}::date, (now() at time zone ${TZ})::date)`;
      const top = await db()`select oi.name, sum(oi.qty)::int as qty, sum(oi.qty * oi.price) as revenue
        from order_items oi join orders o on o.id = oi.order_id
        where o.status = 'paid'
          and (o.paid_at at time zone ${TZ})::date = coalesce(${day}::date, (now() at time zone ${TZ})::date)
        group by oi.name order by qty desc limit 6`;
      const hourly = await db()`select extract(hour from (o.paid_at at time zone ${TZ}))::int as hour,
          count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
        from orders o where o.status = 'paid'
          and (o.paid_at at time zone ${TZ})::date = coalesce(${day}::date, (now() at time zone ${TZ})::date)
        group by 1 order by 1`;
      const byType = await db()`select o.type, count(*)::int as orders, coalesce(sum(o.total),0) as revenue
        from orders o where o.status = 'paid'
          and (o.paid_at at time zone ${TZ})::date = coalesce(${day}::date, (now() at time zone ${TZ})::date) group by 1`;
      const days = await db()`select (o.paid_at at time zone ${TZ})::date as day,
          count(*)::int as orders, coalesce(sum(o.total),0) as revenue
        from orders o where o.status = 'paid' and o.paid_at > now() - interval '14 days'
        group by 1 order by 1`;
      const [openCount] = await db()`select count(*)::int as n from orders where status in ('open','preparing','ready','served')`;
      const [stockValue] = await db()`select coalesce(sum(qty * cost_per_unit), 0) as value, count(*) filter (where qty <= low_threshold)::int as low from ingredients`;
      return json({ totals, top, hourly, byType, days, open_orders: openCount.n, stock: stockValue, date: day });
    }

// The driver row behind the signed-in login: linked by user id, else by name, so a
// driver can see their own deliveries without staff.write.
async function myDriverId(auth) {
  if (!auth) return null;
  const uid = await userIdOf(auth);
  if (uid) {
    const [d] = await db()`select id from drivers where user_id = ${uid} and active order by id limit 1`;
    if (d) return Number(d.id);
  }
  const [byName] = await db()`select id from drivers where name = ${auth.name} and active order by id limit 1`;
  return byName ? Number(byName.id) : null;
}

    // ---------- Delivery management (section 15) ----------
    if (path === '/delivery/zones' && method === 'GET') {
      const rows = await db()`select z.*, (select count(*)::int from deliveries d where d.zone_id = z.id) as orders
        from delivery_zones z order by z.id`;
      return json({ zones: rows });
    }
    if (path === '/delivery/zones' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (name.length < 2) return json({ error: 'اسم المنطقة مطلوب' }, 400);
      const zoneBranch = num(body.branch_id) || await myBranchId(auth);
      const [row] = await db()`insert into delivery_zones (branch_id, name, fee, min_order, eta_min, active, fee_per_km, free_over)
        values (${zoneBranch}::int, ${name.slice(0, 60)}, ${num(body.fee)}, ${num(body.min_order)},
                ${num(body.eta_min, 40)}, true, ${num(body.fee_per_km)}, ${body.free_over != null && body.free_over !== '' ? num(body.free_over) : null})
        returning *`;
      return json({ zone: row }, 201);
    }
    const zoneMatch = path.match(/^\/delivery\/zones\/(\d+)$/);
    if (zoneMatch && method === 'PATCH') {
      const id = Number(zoneMatch[1]);
      const [row] = await db()`update delivery_zones set
          name = coalesce(${body.name ?? null}, name),
          fee = coalesce(${body.fee != null ? num(body.fee) : null}, fee),
          min_order = coalesce(${body.min_order != null ? num(body.min_order) : null}, min_order),
          eta_min = coalesce(${body.eta_min != null ? num(body.eta_min) : null}, eta_min),
          fee_per_km = coalesce(${body.fee_per_km != null ? num(body.fee_per_km) : null}, fee_per_km),
          free_over = ${body.free_over === null ? null : body.free_over != null && body.free_over !== '' ? num(body.free_over) : null}::numeric,
          active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
        where id = ${id} returning *`;
      return row ? json({ zone: row }) : json({ error: 'المنطقة غير موجودة' }, 404);
    }

    if (path === '/delivery/drivers' && method === 'GET') {
      const rows = await db()`select d.*,
          (select count(*)::int from deliveries dl where dl.driver_id = d.id and dl.status in ('assigned', 'picked_up')) as active_orders,
          (select count(*)::int from deliveries dl where dl.driver_id = d.id and dl.status = 'delivered'
            and dl.delivered_at > now() - interval '7 days') as delivered_week
        from drivers d order by d.active desc, d.id`;
      return json({ drivers: rows });
    }
    if (path === '/delivery/drivers' && method === 'POST') {
      const name = String(body.name || '').trim();
      const phone = String(body.phone || '').trim();
      if (name.length < 2) return json({ error: 'اسم السائق مطلوب' }, 400);
      if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم هاتف السائق غير صحيح' }, 400);
      const rate = body.pay_per_delivery != null && Number(body.pay_per_delivery) >= 0 ? Number(body.pay_per_delivery) : 0;
      const [row] = await db()`insert into drivers (branch_id, name, phone, vehicle, status, active, pay_per_delivery)
        values ((select id from branches order by id limit 1), ${name.slice(0, 80)}, ${phone},
                ${body.vehicle || null}, 'available', true, ${rate}) returning *`;
      return json({ driver: row }, 201);
    }
    const driverMatch = path.match(/^\/delivery\/drivers\/(\d+)$/);
    if (driverMatch && method === 'PATCH') {
      const id = Number(driverMatch[1]);
      const status = ['offline', 'available', 'on_delivery'].includes(body.status) ? body.status : null;
      const [row] = await db()`update drivers set
          name = coalesce(${body.name ?? null}, name),
          phone = coalesce(${body.phone ?? null}, phone),
          vehicle = coalesce(${body.vehicle ?? null}, vehicle),
          status = coalesce(${status}, status),
          active = coalesce(${body.active != null ? !!body.active : null}::boolean, active),
          pay_per_delivery = coalesce(${body.pay_per_delivery != null && Number(body.pay_per_delivery) >= 0 ? Number(body.pay_per_delivery) : null}::numeric, pay_per_delivery)
        where id = ${id} returning *`;
      return row ? json({ driver: row }) : json({ error: 'السائق غير موجود' }, 404);
    }

    if (path === '/delivery/board' && method === 'GET') {
      const rows = await db()`select d.*, o.code, o.customer_name, o.customer_phone, o.delivery_address, o.total,
          o.status as order_status, o.created_at as order_created_at,
          z.name as zone_name, dr.name as driver_name, dr.phone as driver_phone
        from deliveries d
        join orders o on o.id = d.order_id
        left join delivery_zones z on z.id = d.zone_id
        left join drivers dr on dr.id = d.driver_id
        where d.status in ('pending', 'assigned', 'picked_up')
        order by d.created_at`;
      const done = await db()`select d.id, d.status, d.fee, d.created_at, d.assigned_at, d.picked_up_at, d.delivered_at, d.failed_reason,
          o.code, o.customer_name, dr.name as driver_name
        from deliveries d join orders o on o.id = d.order_id left join drivers dr on dr.id = d.driver_id
        where d.status in ('delivered', 'failed') order by d.updated_at desc limit 40`;
      const available = await db()`select id, name, phone, status from drivers
        where active and status <> 'offline' order by name`;
      return json({ active: rows, recent: done, drivers: available });
    }

    if (path === '/delivery/mine' && method === 'GET') {
      const driverId = await myDriverId(auth);
      if (!driverId) return json({ error: 'لا يوجد ملف سائق لهذا الحساب', deliveries: [], recent: [] }, 200);
      const rows = await db()`select d.*, o.code, o.customer_name, o.customer_phone, o.delivery_address, o.total,
          o.status as order_status, z.name as zone_name
        from deliveries d join orders o on o.id = d.order_id left join delivery_zones z on z.id = d.zone_id
        where d.driver_id = ${driverId} and d.status in ('assigned', 'picked_up') order by d.created_at`;
      const recent = await db()`select d.id, d.status, d.delivered_at, d.proof_note, d.failed_reason, o.code
        from deliveries d join orders o on o.id = d.order_id
        where d.driver_id = ${driverId} and d.status in ('delivered', 'failed')
        order by d.updated_at desc limit 15`;
      const [me] = await db()`select id, name, status from drivers where id = ${driverId}`;
      return json({ driver: me, deliveries: rows, recent });
    }

    if (path === '/delivery/orders' && method === 'POST') {
      const orderId = num(body.order_id);
      const [o] = orderId ? await db()`select * from orders where id = ${orderId}` : [null];
      if (!o) return json({ error: 'الطلب غير موجود' }, 404);
      let fee = num(body.fee);
      let zoneId = num(body.zone_id) || null;
      let eta = num(body.eta_min, 0);
      if (zoneId) {
        const [z] = await db()`select * from delivery_zones where id = ${zoneId}`;
        if (z && z.branch_id && o.branch_id && Number(z.branch_id) !== Number(o.branch_id)) {
          return json({ error: 'منطقة التوصيل لا تتبع فرع الطلب' }, 400);
        }
        if (z) {
          fee = fee || Number(z.fee) + (Number(z.fee_per_km) && num(body.km) ? Number(z.fee_per_km) * num(body.km) : 0);
          eta = eta || Number(z.eta_min || 0);
        }
      }
      const [existing] = await db()`select id from deliveries where order_id = ${orderId} order by id desc limit 1`;
      let row;
      if (existing) {
        [row] = await db()`update deliveries set zone_id = coalesce(${zoneId}, zone_id), fee = ${fee},
            estimated_at = ${eta ? new Date(Date.now() + eta * 60000) : null}::timestamptz, updated_at = now()
          where id = ${existing.id} returning *`;
      } else {
        [row] = await db()`insert into deliveries (order_id, zone_id, fee, status, estimated_at)
          values (${orderId}, ${zoneId}, ${fee}, 'pending', ${eta ? new Date(Date.now() + eta * 60000) : null}::timestamptz)
          returning *`;
      }
      // The fee changes the total, so the customer-facing figure has to change with it.
      const [o2] = await db()`select * from orders where id = ${orderId}`;
      if (o2 && o2.status !== 'paid') {
        const st = await getSettings();
        const sub = Number(o2.subtotal || 0) || (await db()`select coalesce(sum(price * qty), 0) as s from order_items where order_id = ${orderId}`)[0].s;
        const disc = Number(o2.discount || 0);
        const net = Number(sub) - disc;
        const feeRates = await branchRates(o2.branch_id, st);
        const service = Math.round(net * (feeRates.service_rate / 100) * 100) / 100;
        const tax = Math.round((net + service + fee) * (feeRates.tax_rate / 100) * 100) / 100;
        await db()`update orders set subtotal = ${net}, service = ${service}, tax = ${tax},
            total = ${Math.round((net + service + fee + tax) * 100) / 100} where id = ${orderId}`;
      }
      await db()`update orders set type = 'delivery', delivery_fee = ${fee},
          delivery_address = coalesce(${body.address || null}, delivery_address) where id = ${orderId}`;
      return json({ delivery: row }, 201);
    }

    const deliveryRoute = path.match(/^\/delivery\/(\d+)(?:\/(assign|status|reopen))?$/);
    if (deliveryRoute) {
      const id = Number(deliveryRoute[1]);
      const sub = deliveryRoute[2];
      const [d] = await db()`select * from deliveries where id = ${id}`;
      if (!d) return json({ error: 'التوصيل غير موجود' }, 404);
      // A driver works only their own runs; everyone else is already held by orders.write.
      if (auth.role === 'driver') {
        const mine = await myDriverId(auth);
        if (!mine || Number(d.driver_id) !== Number(mine)) return json({ error: 'هذا التوصيل ليس لك' }, 403);
      }

      if (sub === 'assign' && method === 'POST') {
        const driverId = num(body.driver_id);
        const [dr] = driverId ? await db()`select * from drivers where id = ${driverId} and active` : [null];
        if (!dr) return json({ error: 'السائق غير موجود أو غير مفعّل' }, 400);
        if (dr.status === 'offline') return json({ error: 'السائق غير متاح الآن' }, 400);
        const [row] = await db()`update deliveries set driver_id = ${driverId}, status = 'assigned',
            assigned_at = coalesce(assigned_at, now()), updated_at = now() where id = ${id} returning *`;
        await db()`update drivers set status = 'on_delivery' where id = ${driverId}`;
        await audit(req, 'delivery.assign', { actor: auth.id, entity: 'delivery', entityId: id, meta: { driverId } });
        await emitEvent('delivery', { action: 'assigned', id: Number(id), driver_id: Number(driverId) });
        await notifyStaff({ staffIds: [], roles: ['cashier'], kind: 'delivery.assigned',
          title: `توصيل رقم ${id} اتسلم للسائق ${dr.name || ''}`.trim(), link: '/delivery' });
        return json({ delivery: row });
      }

      if (sub === 'status' && method === 'POST') {
        const next = String(body.status || '');
        if (!['picked_up', 'delivered', 'failed'].includes(next)) return json({ error: 'حالة غير معروفة' }, 400);
        if (next === 'delivered' && !String(body.proof_note || '').trim() && !d.driver_id) {
          return json({ error: 'سجّل اسم من استلم الطلب' }, 400);
        }
        const stamp = next === 'picked_up' ? 'picked_up_at' : next === 'delivered' ? 'delivered_at' : null;
        const [row] = await db()`update deliveries set status = ${next}, updated_at = now(),
            picked_up_at = ${next === 'picked_up' ? new Date() : d.picked_up_at},
            delivered_at = ${next === 'delivered' ? new Date() : d.delivered_at},
            proof_note = coalesce(${body.proof_note || null}, proof_note),
            failed_reason = coalesce(${body.failed_reason || null}, failed_reason)
          where id = ${id} returning *`;
        if (d.driver_id && (next === 'delivered' || next === 'failed')) {
          await db()`update drivers set status = 'available' where id = ${d.driver_id}
            and not exists (select 1 from deliveries x where x.driver_id = ${d.driver_id}
              and x.status in ('assigned', 'picked_up') and x.id <> ${id})`;
        }
        if (next === 'failed') {
          await db()`update orders set status = 'cancelled' where id = ${d.order_id} and status in ('open', 'preparing', 'ready')`;
        }
        await audit(req, `delivery.${next}`, { actor: auth.id, entity: 'delivery', entityId: id });
        await emitEvent('delivery', { action: next, id: Number(id), order_id: Number(d.order_id) });
        if (next === 'delivered' || next === 'failed') {
          const [ord] = await db()`select id, code, customer_id from orders where id = ${d.order_id}`;
          if (ord) {
            await notifyCustomer(ord.customer_id, 'delivery',
              next === 'delivered' ? `طلبك ${ord.code || orderCode(ord.id)} وصل` : `تعذر توصيل ${ord.code || orderCode(ord.id)}`,
              next === 'delivered' ? 'بالهنا والشفا.' : (body.failed_reason ? String(body.failed_reason).slice(0, 200) : null));
          }
          if (next === 'failed') {
            await notifyStaff({ roles: ['manager', 'cashier'], kind: 'delivery.failed',
              title: `توصيل فاشل — الطلب ${ord ? ord.code || orderCode(ord.id) : d.order_id}`,
              body: body.failed_reason ? String(body.failed_reason).slice(0, 200) : null, link: '/delivery' });
          }
        }
        return json({ delivery: row });
      }

      if (sub === 'reopen' && method === 'POST') {
        if (auth.role === 'driver') return json({ error: 'إعادة الفتح للمدير' }, 403);
        const [row] = await db()`update deliveries set status = 'pending', driver_id = null, failed_reason = null,
            assigned_at = null, picked_up_at = null, updated_at = now() where id = ${id} returning *`;
        await db()`update orders set status = 'open' where id = ${d.order_id} and status = 'cancelled'`;
        await audit(req, 'delivery.reopen', { actor: auth.id, entity: 'delivery', entityId: id });
        return json({ delivery: row });
      }
    }

    // What each driver earned: the count of delivered orders times the rate on the driver.
    if (path === '/delivery/earnings' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [range] = await db()`select coalesce(${from}::date, date_trunc('month', (now() at time zone ${TZ})::date)::date) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const perDriver = await db()`select dr.id, dr.name, dr.pay_per_delivery,
          count(d.id) filter (where d.status = 'delivered')::int as delivered,
          count(d.id) filter (where d.status = 'failed')::int as failed,
          coalesce(sum(dr.pay_per_delivery) filter (where d.status = 'delivered'), 0) as earnings
        from drivers dr
        left join deliveries d on d.driver_id = dr.id
          and (d.created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
        where dr.active
        group by dr.id, dr.name, dr.pay_per_delivery
        order by earnings desc, delivered desc`;
      const totals = perDriver.reduce((a, r) => ({
        delivered: a.delivered + Number(r.delivered),
        failed: a.failed + Number(r.failed),
        earnings: a.earnings + Number(r.earnings),
      }), { delivered: 0, failed: 0, earnings: 0 });
      return json({ from: range.d1, to: range.d2, per_driver: perDriver, totals });
    }

    // A driver sees their own month: deliveries, rate and what it comes to, day by day.
    if (path === '/delivery/earnings/mine' && method === 'GET') {
      const driverId = await myDriverId(auth);
      if (!driverId) return json({ error: 'لا يوجد ملف سائق لهذا الحساب' }, 200);
      const [dr] = await db()`select id, name, pay_per_delivery from drivers where id = ${driverId}`;
      if (!dr) return json({ error: 'لا يوجد ملف سائق لهذا الحساب' }, 200);
      const [range] = await db()`select date_trunc('month', (now() at time zone ${TZ})::date)::date as d1,
          (now() at time zone ${TZ})::date as d2`;
      const days = await db()`select (d.created_at at time zone ${TZ})::date as day, count(*)::int as n,
          (count(*) * ${Number(dr.pay_per_delivery)}) as earnings
        from deliveries d
        where d.driver_id = ${driverId} and d.status = 'delivered'
          and (d.created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
        group by 1 order by 1 desc`;
      const delivered = days.reduce((a, x) => a + Number(x.n), 0);
      return json({ driver: dr, month: { from: range.d1, to: range.d2, delivered, earnings: delivered * Number(dr.pay_per_delivery) }, days });
    }

    if (path === '/delivery/performance' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [range] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 29) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const [totals] = await db()`select count(*)::int as total,
          count(*) filter (where status = 'delivered')::int as delivered,
          count(*) filter (where status = 'failed')::int as failed,
          coalesce(avg(extract(epoch from (delivered_at - created_at)) / 60) filter (where delivered_at is not null), 0) as avg_minutes,
          coalesce(avg(extract(epoch from (delivered_at - picked_up_at)) / 60) filter (where delivered_at is not null and picked_up_at is not null), 0) as avg_ride_minutes,
          count(*) filter (where delivered_at is not null and estimated_at is not null and delivered_at <= estimated_at)::int as on_time,
          count(*) filter (where delivered_at is not null and estimated_at is not null)::int as measured,
          coalesce(sum(fee), 0) as fees
        from deliveries where (created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date`;
      const perDriver = await db()`select coalesce(dr.name, 'بدون سائق') as name, count(*)::int as deliveries,
          count(*) filter (where d.status = 'delivered')::int as delivered,
          count(*) filter (where d.status = 'failed')::int as failed,
          coalesce(avg(extract(epoch from (d.delivered_at - d.assigned_at)) / 60) filter (where d.delivered_at is not null and d.assigned_at is not null), 0) as avg_minutes
        from deliveries d left join drivers dr on dr.id = d.driver_id
        where (d.created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
        group by 1 order by deliveries desc`;
      const perZone = await db()`select coalesce(z.name, 'بدون منطقة') as name, count(*)::int as deliveries,
          coalesce(sum(d.fee), 0) as fees
        from deliveries d left join delivery_zones z on z.id = d.zone_id
        where (d.created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
        group by 1 order by deliveries desc`;
      return json({ from: range.d1, to: range.d2, totals: { ...totals,
        avg_minutes: Math.round(Number(totals.avg_minutes) * 10) / 10,
        avg_ride_minutes: Math.round(Number(totals.avg_ride_minutes) * 10) / 10,
        on_time_pct: Number(totals.measured) ? Math.round((Number(totals.on_time) / Number(totals.measured)) * 10000) / 100 : 0,
        fail_pct: Number(totals.total) ? Math.round((Number(totals.failed) / Number(totals.total)) * 10000) / 100 : 0 },
        per_driver: perDriver, per_zone: perZone });
    }

    // ---------- CRM (section 16) ----------
    // The customer book is the master record; every number on these screens is derived
    // from paid orders matched by phone, so a profile can never show invented history.
    if (path.startsWith('/crm')) {
      const VIP_SPEND = 1000;
      const VIP_ORDERS = 3;
      const INACTIVE_DAYS = 60;
      const AT_RISK_DAYS = 30;
      const daysSince = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : null);
      const segmentOf = (row) => {
        const orders = Number(row.orders || 0);
        const spent = Number(row.spent || 0);
        const days = daysSince(row.last_order);
        if (!orders) return 'no_orders';
        if (days !== null && days >= INACTIVE_DAYS) return 'inactive';
        if (days !== null && days >= AT_RISK_DAYS) return 'at_risk';
        if (spent >= VIP_SPEND || orders >= VIP_ORDERS) return 'vip';
        if (orders >= 2) return 'loyal';
        return 'new';
      };
      const RULES = {
        vip: `صرف ${VIP_SPEND} ج.م أو أكثر، أو ${VIP_ORDERS} طلبات أو أكثر`,
        inactive: `آخر طلب قبل ${INACTIVE_DAYS} يوماً أو أكثر`,
        at_risk: `آخر طلب قبل ${AT_RISK_DAYS} إلى ${INACTIVE_DAYS} يوماً`,
        loyal: 'طلبان أو أكثر خلال آخر 30 يوماً',
        new: 'طلب واحد خلال آخر 30 يوماً',
        no_orders: 'مسجل بلا طلبات مدفوعة',
      };
      const loadBook = async () => {
        const rows = await db()`select c.id, c.name, c.phone, c.email, c.birthday, c.notes, c.tags,
            c.accepts_marketing, c.created_at,
            coalesce(a.orders, 0)::int as orders, coalesce(a.spent, 0) as spent,
            a.first_order, a.last_order, coalesce(a.avg_ticket, 0) as avg_ticket
          from customers c
          left join (
            select customer_phone as phone, count(*)::int as orders, sum(total) as spent,
              min(created_at) as first_order, max(created_at) as last_order, avg(total) as avg_ticket
            from orders where status = 'paid' and customer_phone is not null group by 1
          ) a on a.phone = c.phone
          where c.deleted_at is null
          order by coalesce(a.spent, 0) desc, c.id`;
        return rows.map((r) => ({ ...r, segment: segmentOf(r), days_since: daysSince(r.last_order) }));
      };

      if (path === '/crm/reviews' && method === 'GET') {
        const rows = await db()`select r.id, r.rating, r.comment, r.reply, r.replied_at, r.created_at, r.published,
            o.code, c.id as customer_id, c.name as customer_name, c.phone
          from reviews r
          left join orders o on o.id = r.order_id
          left join customers c on c.id = r.customer_id
          order by r.created_at desc limit 200`;
        const average = rows.length ? Math.round((rows.reduce((a, r) => a + Number(r.rating), 0) / rows.length) * 100) / 100 : 0;
        const distribution = [5, 4, 3, 2, 1].map((n) => ({ rating: n, count: rows.filter((r) => Number(r.rating) === n).length }));
        const replied = rows.filter((r) => r.reply).length;
        return json({ reviews: rows, count: rows.length, average, distribution, replied,
          unreplied: rows.length - replied });
      }

      const reviewReply = path.match(/^\/crm\/reviews\/(\d+)\/reply$/);
      if (reviewReply && method === 'POST') {
        const id = Number(reviewReply[1]);
        const reply = String(body.reply || '').trim();
        if (reply.length < 2) return json({ error: 'الرد مطلوب' }, 400);
        const [row] = await db()`update reviews set reply = ${reply.slice(0, 500)}, replied_at = now()
          where id = ${id} returning id, reply, replied_at, customer_id`;
        if (!row) return json({ error: 'التقييم غير موجود' }, 404);
        if (row.customer_id) {
          await db()`insert into notifications (customer_id, kind, title, body, channel)
            values (${row.customer_id}, 'review_reply', 'رد على تقييمك', ${reply.slice(0, 300)}, 'in_app')`;
        }
        await audit(req, 'crm.review.reply', { actor: auth.id, entity: 'review', entityId: id });
        return json({ review: row });
      }

      if (path === '/crm/tickets' && method === 'GET') {
        const status = String(url.searchParams.get('status') || '').trim();
        const rows = await db()`select t.id, t.subject, t.status, t.priority, t.category, t.created_at, t.updated_at, t.resolved_at,
            c.id as customer_id, c.name as customer_name, c.phone,
            (select count(*)::int from ticket_messages m where m.ticket_id = t.id) as messages,
            (select max(m.created_at) from ticket_messages m where m.ticket_id = t.id) as last_message_at
          from support_tickets t left join customers c on c.id = t.customer_id
          order by (t.status in ('open', 'in_progress')) desc, t.created_at desc limit 200`;
        const list = status && status !== 'all' ? rows.filter((r) => r.status === status) : rows;
        const counts = {
          open: rows.filter((r) => r.status === 'open').length,
          in_progress: rows.filter((r) => r.status === 'in_progress').length,
          resolved: rows.filter((r) => r.status === 'resolved').length,
          closed: rows.filter((r) => r.status === 'closed').length,
        };
        return json({ tickets: list, count: list.length, counts });
      }

      if (path === '/crm/tickets' && method === 'POST') {
        const subject = String(body.subject || '').trim();
        if (subject.length < 3) return json({ error: 'موضوع التذكرة مطلوب' }, 400);
        const category = ['complaint', 'inquiry', 'feedback', 'other'].includes(body.category) ? body.category : 'complaint';
        const priority = ['low', 'normal', 'high', 'urgent'].includes(body.priority) ? body.priority : 'normal';
        const [row] = await db()`insert into support_tickets (customer_id, order_id, subject, status, priority, category, assigned_to)
          values (${body.customer_id ? Number(body.customer_id) : null}, ${body.order_id ? Number(body.order_id) : null},
                  ${subject.slice(0, 160)}, 'open', ${priority}, ${category}, ${body.assigned_to ? Number(body.assigned_to) : null})
          returning *`;
        if (body.body) {
          await db()`insert into ticket_messages (ticket_id, author_kind, author_id, body)
            values (${row.id}, 'staff', ${auth.id}, ${String(body.body).slice(0, 1000)})`;
        }
        await audit(req, 'crm.ticket.create', { actor: auth.id, entity: 'support_ticket', entityId: row.id });
        return json({ ticket: row }, 201);
      }

      const ticketMatch = path.match(/^\/crm\/tickets\/(\d+)$/);
      if (ticketMatch && method === 'GET') {
        const id = Number(ticketMatch[1]);
        const [ticket] = await db()`select t.*, c.name as customer_name, c.phone, c.id as customer_id
          from support_tickets t left join customers c on c.id = t.customer_id where t.id = ${id}`;
        if (!ticket) return json({ error: 'التذكرة غير موجودة' }, 404);
        const messages = await db()`select id, author_kind, author_id, body, created_at from ticket_messages
          where ticket_id = ${id} order by created_at`;
        return json({ ticket, messages });
      }

      if (ticketMatch && method === 'PATCH') {
        const id = Number(ticketMatch[1]);
        const status = ['open', 'in_progress', 'resolved', 'closed'].includes(body.status) ? body.status : null;
        const priority = ['low', 'normal', 'high', 'urgent'].includes(body.priority) ? body.priority : null;
        const [row] = await db()`update support_tickets set
            status = coalesce(${status}, status),
            priority = coalesce(${priority}, priority),
            category = coalesce(${body.category || null}, category),
            assigned_to = coalesce(${body.assigned_to ? Number(body.assigned_to) : null}, assigned_to),
            resolved_at = case when ${status} in ('resolved', 'closed') then now() else resolved_at end,
            updated_at = now()
          where id = ${id} returning *`;
        if (!row) return json({ error: 'التذكرة غير موجودة' }, 404);
        await audit(req, 'crm.ticket.update', { actor: auth.id, entity: 'support_ticket', entityId: id, meta: { status } });
        return json({ ticket: row });
      }

      const ticketMessage = path.match(/^\/crm\/tickets\/(\d+)\/messages$/);
      if (ticketMessage && method === 'POST') {
        const id = Number(ticketMessage[1]);
        const text = String(body.body || '').trim();
        if (text.length < 1) return json({ error: 'الرسالة فارغة' }, 400);
        const [ticket] = await db()`select id, customer_id, status from support_tickets where id = ${id}`;
        if (!ticket) return json({ error: 'التذكرة غير موجودة' }, 404);
        const [row] = await db()`insert into ticket_messages (ticket_id, author_kind, author_id, body)
          values (${id}, 'staff', ${auth.id}, ${text.slice(0, 1000)}) returning id, body, created_at`;
        await db()`update support_tickets set updated_at = now(), status = case when status = 'open' then 'in_progress' else status end where id = ${id}`;
        if (ticket.customer_id) {
          await db()`insert into notifications (customer_id, kind, title, body, channel)
            values (${ticket.customer_id}, 'ticket_reply', 'رد على تذكرتك', ${text.slice(0, 300)}, 'in_app')`;
        }
        return json({ message: row }, 201);
      }

      // ---- Campaigns (section 16 items 14-21) ----
      // The app builds the audience, writes the message and keeps a per-recipient send log.
      // Nothing leaves the building: no email or SMS provider is connected, so a queued
      // campaign is prepared and recorded, never claimed as delivered.
      const AUDIENCES = {
        all: { label: 'كل العملاء', test: () => true },
        vip: { label: 'VIP', test: (r) => r.segment === 'vip' },
        loyal: { label: 'متكرر', test: (r) => r.segment === 'loyal' },
        new: { label: 'جديد', test: (r) => r.segment === 'new' },
        at_risk: { label: 'على وشك الفقد', test: (r) => r.segment === 'at_risk' },
        inactive: { label: 'غير نشط', test: (r) => r.segment === 'inactive' },
        birthday: {
          label: 'عيد ميلاد هذا الشهر',
          test: (r) => !!r.birthday && new Date(r.birthday).getMonth() === new Date().getMonth(),
        },
        has_email: { label: 'لهم بريد إلكتروني', test: (r) => !!r.email },
        abandoned: {
          label: 'سلة متروكة',
          test: (r) => Number(r.abandoned_orders || 0) > 0,
        },
      };
      const audienceList = (rows) => Object.entries(AUDIENCES).map(([key, a]) => {
        const list = rows.filter(a.test);
        const optedIn = list.filter((r) => r.accepts_marketing);
        return { key, label: a.label, count: list.length, opted_in: optedIn.length,
          sample: optedIn.slice(0, 3).map((r) => ({ name: r.name, phone: r.phone })) };
      });

      if (path === '/crm/audiences' && method === 'GET') {
        const rows = await db()`select c.id, c.name, c.phone, c.email, c.birthday, c.accepts_marketing,
            coalesce(a.orders, 0)::int as orders, coalesce(a.spent, 0) as spent, a.last_order,
            (select count(*)::int from orders o2 where o2.customer_phone = c.phone
              and o2.status = 'open' and o2.created_at < now() - interval '2 hours') as abandoned_orders
          from customers c
          left join (
            select customer_phone as phone, count(*)::int as orders, sum(total) as spent, max(created_at) as last_order
            from orders where status = 'paid' and customer_phone is not null group by 1
          ) a on a.phone = c.phone
          where c.deleted_at is null`;
        const withSegment = rows.map((r) => ({ ...r, segment: segmentOf(r) }));
        return json({ audiences: audienceList(withSegment), total: withSegment.length });
      }

      if (path === '/crm/campaigns' && method === 'GET') {
        const rows = await db()`select c.id, c.name, c.channel, c.audience, c.audience_key, c.message, c.recipients,
            c.scheduled_at, c.sent_at, c.status, c.created_at, c.coupon_id, c.promotion_id,
            (select count(*)::int from campaign_sends s where s.campaign_id = c.id) as sends,
            (select count(*)::int from campaign_sends s where s.campaign_id = c.id and s.status = 'queued') as pending,
            (select count(*)::int from notifications n where n.kind = 'campaign' and n.title = c.name) as notices,
            cp.code as coupon_code,
            (select count(*)::int from coupon_redemptions r where r.coupon_id = c.coupon_id) as coupon_uses,
            (select coalesce(sum(r.amount), 0) from coupon_redemptions r where r.coupon_id = c.coupon_id) as coupon_value,
            pr.name as promotion_name,
            (select count(*)::int from promotion_uses u where u.promotion_id = c.promotion_id) as promotion_uses
          from campaigns c
          left join coupons cp on cp.id = c.coupon_id
          left join promotions pr on pr.id = c.promotion_id
          order by c.created_at desc limit 100`;
        return json({ campaigns: rows, count: rows.length,
          counts: {
            draft: rows.filter((r) => r.status === 'draft').length,
            queued: rows.filter((r) => r.status === 'queued').length,
            sent: rows.filter((r) => r.status === 'sent').length,
            cancelled: rows.filter((r) => r.status === 'cancelled').length,
          } });
      }

      if (path === '/crm/campaigns' && method === 'POST') {
        const name = String(body.name || '').trim();
        const message = String(body.message || '').trim();
        const channel = ['email', 'sms', 'push', 'whatsapp', 'in_app'].includes(body.channel) ? body.channel : 'sms';
        const audienceKey = AUDIENCES[body.audience] ? body.audience : 'all';
        if (name.length < 2) return json({ error: 'اسم الحملة مطلوب' }, 400);
        if (message.length < 5) return json({ error: 'نص الرسالة مطلوب' }, 400);
        const [row] = await db()`insert into campaigns (org_id, name, channel, audience, audience_key, message, scheduled_at, status, created_by)
          values ((select id from orgs order by id limit 1), ${name.slice(0, 120)}, ${channel},
                  ${AUDIENCES[audienceKey].label}, ${audienceKey}, ${message.slice(0, 1000)},
                  ${body.scheduled_at || null}::timestamptz, 'draft', ${auth.id})
          returning id, name, channel, audience, audience_key, message, scheduled_at, status, created_at`;
        await audit(req, 'crm.campaign.create', { actor: auth.id, entity: 'campaign', entityId: row.id });
        return json({ campaign: row }, 201);
      }

      const campaignMatch = path.match(/^\/crm\/campaigns\/(\d+)$/);
      if (campaignMatch && method === 'GET') {
        const id = Number(campaignMatch[1]);
        const [campaign] = await db()`select * from campaigns where id = ${id}`;
        if (!campaign) return json({ error: 'الحملة غير موجودة' }, 404);
        const sends = await db()`select s.id, s.channel, s.destination, s.status, s.created_at, c.name as customer_name
          from campaign_sends s left join customers c on c.id = s.customer_id
          where s.campaign_id = ${id} order by s.id desc limit 200`;
        return json({ campaign, sends });
      }

      if (campaignMatch && method === 'PATCH') {
        const id = Number(campaignMatch[1]);
        const status = ['draft', 'scheduled', 'cancelled'].includes(body.status) ? body.status : null;
        const [row] = await db()`update campaigns set
            name = coalesce(${body.name ? String(body.name).slice(0, 120) : null}, name),
            message = coalesce(${body.message ? String(body.message).slice(0, 1000) : null}, message),
            scheduled_at = coalesce(${body.scheduled_at || null}::timestamptz, scheduled_at),
            status = coalesce(${status}, status)
          where id = ${id} returning id, name, message, scheduled_at, status`;
        if (!row) return json({ error: 'الحملة غير موجودة' }, 404);
        return json({ campaign: row });
      }

      // Queueing writes one row per recipient with the personal message, and an in-app
      // notification. It does not send: there is no provider connected.
      const campaignQueue = path.match(/^\/crm\/campaigns\/(\d+)\/queue$/);
      if (campaignQueue && method === 'POST') {
        const id = Number(campaignQueue[1]);
        const res = await queueCampaignById(id, auth.id);
        if (res.error) return json({ error: res.error }, res.status || 400);
        await audit(req, 'crm.campaign.queue', { actor: auth.id, entity: 'campaign', entityId: id, meta: { queued: res.queued, onSite: res.on_site } });
        return json(res);
      }

      if (path === '/crm/customers' && method === 'GET') {
        const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
        const segment = String(url.searchParams.get('segment') || '').trim();
        let rows = await loadBook();
        if (q) rows = rows.filter((r) => String(r.name || '').toLowerCase().includes(q) || String(r.phone || '').includes(q));
        if (segment && segment !== 'all') rows = rows.filter((r) => r.segment === segment);
        return json({ customers: rows, count: rows.length, rules: RULES });
      }

      if (path === '/crm/overview' && method === 'GET') {
        const rows = await loadBook();
        const withOrders = rows.filter((r) => Number(r.orders) > 0);
        const repeat = withOrders.filter((r) => Number(r.orders) > 1);
        const totalSpent = withOrders.reduce((a, r) => a + Number(r.spent), 0);
        const totalOrders = withOrders.reduce((a, r) => a + Number(r.orders), 0);
        const segments = {};
        for (const key of ['vip', 'loyal', 'new', 'at_risk', 'inactive', 'no_orders']) {
          const list = rows.filter((r) => r.segment === key);
          segments[key] = {
            count: list.length,
            rule: RULES[key],
            spent: list.reduce((a, r) => a + Number(r.spent), 0),
          };
        }
        return json({
          totals: {
            customers: rows.length,
            with_orders: withOrders.length,
            orders: totalOrders,
            revenue: totalSpent,
            avg_orders: withOrders.length ? Math.round((totalOrders / withOrders.length) * 100) / 100 : 0,
            avg_spend: withOrders.length ? Math.round((totalSpent / withOrders.length) * 100) / 100 : 0,
            repeat_rate: withOrders.length ? Math.round((repeat.length / withOrders.length) * 10000) / 100 : 0,
            ltv: withOrders.length ? Math.round((totalSpent / withOrders.length) * 100) / 100 : 0,
          },
          segments,
          rules: RULES,
          top: withOrders.slice(0, 5),
        });
      }

      if (path === '/crm/customers' && method === 'POST') {
        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').trim();
        if (name.length < 2) return json({ error: 'اسم العميل مطلوب' }, 400);
        if (!/^[0-9+\s-]{8,20}$/.test(phone)) return json({ error: 'رقم الهاتف غير صحيح' }, 400);
        const [existing] = await db()`select id from customers where phone = ${phone} and deleted_at is null limit 1`;
        if (existing) return json({ error: 'الرقم مسجل لعميل آخر', customer_id: existing.id }, 409);
        const [row] = await db()`insert into customers (org_id, name, phone, email, birthday, notes, tags, accepts_marketing)
          values ((select id from orgs order by id limit 1), ${name.slice(0, 80)}, ${phone},
                  ${body.email || null}, ${body.birthday || null}::date, ${body.notes || null},
                  ${Array.isArray(body.tags) ? body.tags.slice(0, 10) : []}::text[],
                  ${body.accepts_marketing != null ? !!body.accepts_marketing : true})
          returning *`;
        await audit(req, 'crm.customer.create', { actor: auth.id, entity: 'customer', entityId: row.id });
        return json({ customer: row }, 201);
      }

      const customerMatch = path.match(/^\/crm\/customers\/(\d+)$/);
      if (customerMatch && method === 'GET') {
        const id = Number(customerMatch[1]);
        const [c] = await db()`select id, name, phone, email, birthday, notes, tags, accepts_marketing, created_at
          from customers where id = ${id} and deleted_at is null`;
        if (!c) return json({ error: 'العميل غير موجود' }, 404);
        const [agg] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as spent,
            min(created_at) as first_order, max(created_at) as last_order, coalesce(avg(total), 0) as avg_ticket
          from orders where status = 'paid' and customer_phone = ${c.phone}`;
        const orders = await db()`select id, code, created_at, total, type, status from orders
          where customer_phone = ${c.phone} order by created_at desc limit 20`;
        const reviews = await db()`select id, rating, comment, created_at from reviews
          where customer_id = ${id} order by created_at desc limit 20`;
        const tickets = await db()`select id, subject, status, priority, created_at from support_tickets
          where customer_id = ${id} order by created_at desc limit 20`;
        const [loyalty] = await db()`select points, tier, joined_at from loyalty_accounts where customer_id = ${id}`;
        const communications = await db()`select 'notification' as kind, n.created_at, n.title as title, n.body as body
          from notifications n where n.customer_id = ${id}
          union all
          select 'ticket' as kind, m.created_at, 'رسالة تذكرة' as title, m.body as body
          from ticket_messages m join support_tickets t on t.id = m.ticket_id where t.customer_id = ${id}
          union all
          select 'review_reply' as kind, r.replied_at as created_at, 'رد على تقييم' as title, r.reply as body
          from reviews r where r.customer_id = ${id} and r.replied_at is not null
          order by created_at desc limit 50`;
        const merged = { ...c, ...agg };
        return json({ customer: { ...merged, segment: segmentOf(merged), days_since: daysSince(agg.last_order) },
          orders, reviews, tickets, loyalty: loyalty || null, communications, rules: RULES });
      }

      if (customerMatch && method === 'PATCH') {
        const id = Number(customerMatch[1]);
        const [row] = await db()`update customers set
            name = coalesce(${body.name ? String(body.name).slice(0, 80) : null}, name),
            email = coalesce(${body.email ?? null}, email),
            birthday = coalesce(${body.birthday || null}::date, birthday),
            notes = coalesce(${body.notes ?? null}, notes),
            tags = coalesce(${Array.isArray(body.tags) ? body.tags.slice(0, 10) : null}::text[], tags),
            accepts_marketing = coalesce(${body.accepts_marketing != null ? !!body.accepts_marketing : null}::boolean, accepts_marketing),
            updated_at = now()
          where id = ${id} and deleted_at is null returning id, name, phone, email, birthday, notes, tags, accepts_marketing`;
        if (!row) return json({ error: 'العميل غير موجود' }, 404);
        await audit(req, 'crm.customer.update', { actor: auth.id, entity: 'customer', entityId: id });
        return json({ customer: row });
      }
    }

    // ---------- Analytics and exports (section 19) ----------
    if (path === '/reports/analytics' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [range] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 29) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const d1 = range.d1;
      const d2 = range.d2;

      const [totals] = await db()`select count(*)::int as orders,
          coalesce(sum(o.total), 0) as revenue,
          coalesce(avg(o.total), 0) as avg_ticket,
          coalesce(sum(o.discount), 0) as discounts,
          coalesce(sum(o.service), 0) as service,
          coalesce(sum(o.tax), 0) as tax,
          coalesce(sum(case when o.payment_method = 'cash' then o.total else 0 end), 0) as cash,
          coalesce(sum(case when o.payment_method = 'card' then o.total else 0 end), 0) as card,
          coalesce(sum(case when o.payment_method = 'wallet' then o.total else 0 end), 0) as wallet,
          count(*) filter (where o.type = 'dine_in')::int as dine_in,
          count(*) filter (where o.type = 'takeaway')::int as takeaway,
          count(*) filter (where o.type = 'delivery')::int as delivery,
          coalesce(sum(o.subtotal - o.discount), 0) as net_sales
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;

      const [cogsRow] = await db()`select coalesce(sum(jl.debit) - coalesce(sum(jl.credit), 0), 0) as cogs
        from journal_lines jl join journal_entries je on je.id = jl.entry_id
        where jl.account_code = '5000' and je.entry_date between ${d1}::date and ${d2}::date`;

      const [cancelRow] = await db()`select
          count(*) filter (where o.status = 'cancelled')::int as cancelled,
          count(*) filter (where o.status in ('paid', 'cancelled'))::int as attempted
        from orders o where o.deleted_at is null
          and (o.created_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;

      const days = await db()`select (o.paid_at at time zone ${TZ})::date as day, count(*)::int as orders,
          coalesce(sum(o.total), 0) as revenue
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by 1`;
      const weeks = await db()`select to_char(date_trunc('week', (o.paid_at at time zone ${TZ})::date), 'YYYY-MM-DD') as bucket,
          count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by 1`;
      const months = await db()`select to_char(date_trunc('month', (o.paid_at at time zone ${TZ})::date), 'YYYY-MM') as bucket,
          count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by 1`;
      const years = await db()`select to_char(date_trunc('year', (o.paid_at at time zone ${TZ})::date), 'YYYY') as bucket,
          count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by 1`;

      const byBranch = await db()`select coalesce(b.name, 'الفرع الرئيسي') as name, count(*)::int as orders,
          coalesce(sum(o.total), 0) as revenue
        from orders o left join branches b on b.id = o.branch_id
        where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by revenue desc`;
      const byCategory = await db()`select coalesce(c.name, 'غير مصنّف') as name, sum(oi.qty)::int as qty,
          coalesce(sum(oi.qty * oi.price), 0) as revenue
        from order_items oi join orders o on o.id = oi.order_id
        left join menu_items mi on mi.id = oi.item_id left join categories c on c.id = mi.category_id
        where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by revenue desc`;

      // Cost per menu item: the stored cost, else the recipe at today's ingredient prices.
      // The recipe is the truth for cost; the stored menu cost is only a fallback, and it
      // is zero on every seeded item.
      const products = await db()`with cost as (
          select mi.id, coalesce(nullif((select sum(r.qty * i.cost_per_unit) from recipes r
            join ingredients i on i.id = r.ingredient_id where r.item_id = mi.id), 0), mi.cost, 0) as unit_cost
          from menu_items mi)
        select oi.name, oi.item_id, sum(oi.qty)::int as qty, coalesce(sum(oi.qty * oi.price), 0) as revenue,
          coalesce(sum(oi.qty * coalesce(cost.unit_cost, 0)), 0) as cost,
          bool_or(mi.active) as active
        from order_items oi join orders o on o.id = oi.order_id
        left join cost on cost.id = oi.item_id left join menu_items mi on mi.id = oi.item_id
        where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by oi.name, oi.item_id order by revenue desc`;
      const productRows = products.map((p) => {
        const revenue = Number(p.revenue);
        const cost = Number(p.cost);
        const profit = Math.round((revenue - cost) * 100) / 100;
        return { ...p, revenue, cost: Math.round(cost * 100) / 100, profit,
          margin: revenue ? Math.round((profit / revenue) * 10000) / 100 : 0 };
      });
      const unsold = await db()`select mi.id, mi.name from menu_items mi
        where mi.deleted_at is null and mi.active
          and not exists (select 1 from order_items oi join orders o on o.id = oi.order_id
            where oi.item_id = mi.id and o.status = 'paid'
              and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date)
        order by mi.name limit 20`;

      // Preparation and completion time. Kitchen timestamps are sparse, so fall back to
      // the status history the kitchen board writes on every move.
      const [ops] = await db()`select
          coalesce(avg(extract(epoch from (o.paid_at - o.created_at)) / 60), 0) as avg_completion_minutes,
          count(*) filter (where o.paid_at is not null)::int as paid_count
        from orders o where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;
      const [prep] = await db()`with s as (
          select o.id, min(h.created_at) filter (where h.to_status = 'preparing') as started,
                 min(h.created_at) filter (where h.to_status = 'ready') as ready
          from orders o join order_status_history h on h.order_id = o.id
          where o.deleted_at is null and (o.created_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
          group by o.id)
        select coalesce(avg(extract(epoch from (ready - started)) / 60) filter (where ready is not null and started is not null), 0) as avg_prep_minutes,
          count(*) filter (where ready is not null and started is not null)::int as measured
        from s`;

      const tables = await db()`select t.label, count(o.id)::int as orders, coalesce(sum(o.total), 0) as revenue,
          coalesce(avg(extract(epoch from (o.paid_at - o.created_at)) / 60), 0) as avg_minutes
        from orders o join dining_tables t on t.id = o.table_id
        where o.status = 'paid' and o.deleted_at is null and o.type = 'dine_in'
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by t.label order by orders desc`;
      const [tableDays] = await db()`select count(distinct (o.paid_at at time zone ${TZ})::date)::int as days
        from orders o where o.status = 'paid' and o.deleted_at is null and o.type = 'dine_in'
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;

      const staff = await db()`select coalesce(s.name, 'بدون موظف') as name, count(*)::int as orders,
          coalesce(sum(o.total), 0) as revenue, coalesce(avg(o.total), 0) as avg_ticket
        from orders o left join staff s on s.id = o.staff_id
        where o.status = 'paid' and o.deleted_at is null
          and (o.paid_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date
        group by 1 order by revenue desc`;
      const attendance = await db()`select coalesce(e.full_name, u.name, 'موظف') as name,
          count(*) filter (where a.day_status in ('present', 'late'))::int as days_present,
          count(*) filter (where a.day_status = 'absent')::int as days_absent,
          coalesce(sum(a.minutes_late), 0)::int as late_minutes,
          coalesce(sum(case when a.check_out is null then 0
            else extract(epoch from (a.check_out - a.check_in)) / 3600.0 - coalesce(a.break_minutes, 0) / 60.0 end), 0) as hours
        from attendance a join employees e on e.id = a.employee_id
        left join users u on u.id = e.user_id
        where a.work_date between ${d1}::date and ${d2}::date
        group by 1 order by hours desc`;
      const shifts = await db()`select coalesce(s.name, 'وردية') as shift_name, count(*)::int as assignments,
          count(*) filter (where es.status = 'done')::int as completed
        from employee_shifts es left join shifts s on s.id = es.shift_id
        where es.work_date between ${d1}::date and ${d2}::date
        group by 1 order by assignments desc`;
      const [reservations] = await db()`select count(*)::int as total,
          count(*) filter (where status in ('seated', 'completed'))::int as seated,
          count(*) filter (where status = 'cancelled')::int as cancelled
        from reservations where (reserved_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;
      const [deliveries] = await db()`select count(*)::int as total,
          count(*) filter (where delivered_at is not null)::int as delivered,
          coalesce(avg(extract(epoch from (delivered_at - coalesce(picked_up_at, assigned_at, created_at))) / 60)
            filter (where delivered_at is not null), 0) as avg_minutes
        from deliveries where (created_at at time zone ${TZ})::date between ${d1}::date and ${d2}::date`;

      const revenue = Math.round(Number(totals.revenue) * 100) / 100;
      const cogs = Math.round(Number(cogsRow.cogs) * 100) / 100;
      const cancelRate = Number(cancelRow.attempted)
        ? Math.round((Number(cancelRow.cancelled) / Number(cancelRow.attempted)) * 10000) / 100 : 0;
      return json({
        from: d1, to: d2,
        totals: { ...totals, revenue, cogs,
          gross_profit: Math.round((revenue - cogs) * 100) / 100,
          // Food cost is measured against net sales, not against a total that carries VAT.
          food_cost_pct: Number(totals.net_sales) ? Math.round((cogs / Number(totals.net_sales)) * 10000) / 100 : 0,
          avg_ticket: Math.round(Number(totals.avg_ticket) * 100) / 100 },
        cancellation: { ...cancelRow, rate: cancelRate },
        trend: { days, weeks, months, years },
        by_branch: byBranch, by_category: byCategory,
        products: productRows.slice(0, 15),
        worst: [...productRows].filter((p) => p.qty > 0).sort((a, b) => a.qty - b.qty).slice(0, 10),
        best_margin: [...productRows].sort((a, b) => b.profit - a.profit).slice(0, 10),
        unsold,
        operations: { avg_completion_minutes: Math.round(Number(ops.avg_completion_minutes) * 10) / 10,
          avg_prep_minutes: Math.round(Number(prep.avg_prep_minutes) * 10) / 10, prep_measured: Number(prep.measured) },
        tables: { rows: tables, days: Number(tableDays.days),
          turnover: tableDays.days && tables.length
            ? Math.round((tables.reduce((s, t) => s + Number(t.orders), 0) / (tableDays.days * tables.length)) * 100) / 100 : 0 },
        staff, attendance, shifts,
        reservations: { ...reservations,
          conversion: Number(reservations.total)
            ? Math.round((Number(reservations.seated) / Number(reservations.total)) * 10000) / 100 : 0 },
        deliveries: { ...deliveries, avg_minutes: Math.round(Number(deliveries.avg_minutes) * 10) / 10 },
      });
    }

    if (path === '/reports/export' && method === 'GET') {
      const kind = url.searchParams.get('type') || 'daily';
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [range] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 29) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      let head = [];
      let rows = [];
      if (kind === 'daily') {
        head = ['day', 'orders', 'revenue'];
        rows = await db()`select (paid_at at time zone ${TZ})::date::text as day, count(*)::text as orders,
            round(sum(total), 2)::text as revenue
          from orders where status = 'paid' and deleted_at is null
            and (paid_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
          group by 1 order by 1`;
      } else if (kind === 'products') {
        head = ['item', 'qty', 'revenue'];
        rows = await db()`select oi.name as item, sum(oi.qty)::text as qty, round(sum(oi.qty * oi.price), 2)::text as revenue
          from order_items oi join orders o on o.id = oi.order_id
          where o.status = 'paid' and o.deleted_at is null
            and (o.paid_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
          group by 1 order by 3 desc`;
      } else if (kind === 'payments') {
        head = ['created_at', 'order_code', 'method', 'amount', 'status'];
        rows = await db()`select to_char(p.created_at at time zone ${TZ}, 'YYYY-MM-DD HH24:MI') as created_at,
            coalesce(o.code, p.order_id::text) as order_code, p.method, p.amount::text as amount, p.status
          from payments p left join orders o on o.id = p.order_id
          where (p.created_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
          order by p.created_at`;
      } else if (kind === 'staff') {
        head = ['name', 'orders', 'revenue'];
        rows = await db()`select coalesce(s.name, 'بدون موظف') as name, count(*)::text as orders,
            round(sum(o.total), 2)::text as revenue
          from orders o left join staff s on s.id = o.staff_id
          where o.status = 'paid' and o.deleted_at is null
            and (o.paid_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
          group by 1 order by 3 desc`;
      } else if (kind === 'expenses') {
        head = ['date', 'category', 'amount', 'note'];
        rows = await db()`select (spent_at at time zone ${TZ})::date::text as day, category, amount::text as amount,
            coalesce(note, '') as note
          from expenses where (spent_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date
          order by spent_at`;
      } else {
        return json({ error: 'نوع التصدير غير معروف' }, 400);
      }
      const esc = (v) => {
        const s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csv = [head.join(','), ...rows.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n');
      return new Response('\uFEFF' + csv, {
        status: 200,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="tawla-${kind}-${String(range.d1).slice(0, 10)}.csv"`,
          'cache-control': 'no-store',
        },
      });
    }

    // ---------- staff ----------
    // ---------- HR: employees, documents, attendance (section 13) ----------
    if (path === '/hr/employees' && method === 'GET') {
      const rows = await db()`select e.*, u.name as user_name, u.role as user_role, b.name as branch_name,
          (select a.id from attendance a where a.employee_id = e.id and a.check_out is null order by a.id desc limit 1) as open_attendance_id,
          (select a.check_in from attendance a where a.employee_id = e.id order by a.id desc limit 1) as last_check_in,
          (select a.check_out from attendance a where a.employee_id = e.id order by a.id desc limit 1) as last_check_out,
          (select count(*)::int from employee_documents d where d.employee_id = e.id) as documents_count
        from employees e
        left join users u on u.id = e.user_id
        left join branches b on b.id = e.branch_id
        where e.deleted_at is null order by e.id`;
      const branches = await db()`select id, name from branches order by id`;
      return json({ employees: rows, branches });
    }

    if (path === '/hr/employees' && method === 'POST') {
      const name = String(body.full_name || '').trim();
      if (name.length < 2) return json({ error: 'اسم الموظف مطلوب' }, 400);
      const status = ['active', 'on_leave', 'suspended', 'terminated'].includes(body.status) ? body.status : 'active';
      const [row] = await db()`insert into employees (user_id, branch_id, position, department, hire_date, salary, salary_period,
          national_id, emergency_name, emergency_phone, full_name, phone, address, status, notes)
        values (${num(body.user_id) || null},
                coalesce(${num(body.branch_id) || null}::int, (select id from branches order by id limit 1)),
                ${body.position || null}, ${body.department || null}, ${body.hire_date || null}::date,
                ${body.salary != null && body.salary !== '' ? num(body.salary) : null}::numeric,
                ${['hour', 'day', 'month'].includes(body.salary_period) ? body.salary_period : 'month'},
                ${body.national_id || null}, ${body.emergency_name || null}, ${body.emergency_phone || null},
                ${name.slice(0, 120)}, ${body.phone || null}, ${body.address || null}, ${status}, ${body.notes || null})
        returning *`;
      await audit(req, 'hr.employee.create', { actor: auth.id, entity: 'employee', entityId: row.id });
      return json({ employee: row }, 201);
    }

    const hrEmployee = path.match(/^\/hr\/employees\/(\d+)(?:\/(documents))?$/);
    if (hrEmployee) {
      const id = Number(hrEmployee[1]);
      const sub = hrEmployee[2];
      if (sub === 'documents' && method === 'GET') {
        const rows = await db()`select * from employee_documents where employee_id = ${id} order by id desc`;
        return json({ documents: rows });
      }
      if (sub === 'documents' && method === 'POST') {
        const title = String(body.title || '').trim();
        if (!title) return json({ error: 'اسم المستند مطلوب' }, 400);
        const [row] = await db()`insert into employee_documents (employee_id, title, kind, reference, issued_on, expires_on, note)
          values (${id}, ${title.slice(0, 120)}, ${body.kind || null}, ${body.reference || null},
                  ${body.issued_on || null}::date, ${body.expires_on || null}::date, ${body.note || null})
          returning *`;
        return json({ document: row }, 201);
      }
      if (!sub && method === 'PATCH') {
        const status = ['active', 'on_leave', 'suspended', 'terminated'].includes(body.status) ? body.status : null;
        const [row] = await db()`update employees set
            full_name = coalesce(${body.full_name || null}, full_name),
            phone = coalesce(${body.phone || null}, phone),
            address = coalesce(${body.address || null}, address),
            position = coalesce(${body.position || null}, position),
            department = coalesce(${body.department || null}, department),
            branch_id = coalesce(${num(body.branch_id) || null}::int, branch_id),
            hire_date = coalesce(${body.hire_date || null}::date, hire_date),
            salary = coalesce(${body.salary != null && body.salary !== '' ? num(body.salary) : null}::numeric, salary),
            salary_period = coalesce(${['hour', 'day', 'month'].includes(body.salary_period) ? body.salary_period : null}, salary_period),
            national_id = coalesce(${body.national_id || null}, national_id),
            emergency_name = coalesce(${body.emergency_name || null}, emergency_name),
            emergency_phone = coalesce(${body.emergency_phone || null}, emergency_phone),
            notes = coalesce(${body.notes || null}, notes),
            status = coalesce(${status}, status),
            active = coalesce(${status ? status === 'active' : null}::boolean, active),
            updated_at = now()
          where id = ${id} and deleted_at is null returning *`;
        return row ? json({ employee: row }) : json({ error: 'الموظف غير موجود' }, 404);
      }
      if (!sub && method === 'DELETE') {
        await db()`update employees set deleted_at = now(), active = false where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/hr/attendance' && method === 'GET') {
      const date = url.searchParams.get('date');
      const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
      const rows = await db()`select a.*, coalesce(e.full_name, u.name) as employee, e.position,
          case when a.check_out is null then null
               else greatest(0, round(extract(epoch from (a.check_out - a.check_in)) / 3600.0 - coalesce(a.break_minutes, 0) / 60.0, 2)) end as hours,
          (select count(*)::int from attendance_breaks b where b.attendance_id = a.id) as breaks_count,
          (select b.id from attendance_breaks b where b.attendance_id = a.id and b.ended_at is null order by b.id desc limit 1) as open_break_id,
          (select b.started_at from attendance_breaks b where b.attendance_id = a.id and b.ended_at is null order by b.id desc limit 1) as open_break_at
        from attendance a
        left join employees e on e.id = a.employee_id
        left join users u on u.id = e.user_id
        where a.work_date = coalesce(${day}::date, (now() at time zone ${TZ})::date)
        order by a.check_in desc nulls last, a.id desc`;
      const [summary] = await db()`select
          count(*) filter (where day_status in ('present', 'late'))::int as present,
          count(*) filter (where day_status = 'late')::int as late,
          count(*) filter (where day_status = 'absent')::int as absent,
          coalesce(sum(minutes_late), 0)::int as late_minutes,
          coalesce(sum(overtime_minutes), 0)::int as overtime_minutes,
          coalesce(sum(break_minutes), 0)::int as break_minutes
        from attendance where work_date = coalesce(${day}::date, (now() at time zone ${TZ})::date)`;
      const absent = await db()`select e.id as employee_id, coalesce(e.full_name, u.name) as employee, e.position,
          es.starts_at, es.ends_at, s.name as shift_name
        from employee_shifts es
        join employees e on e.id = es.employee_id
        left join users u on u.id = e.user_id
        left join shifts s on s.id = es.shift_id
        where es.work_date = coalesce(${day}::date, (now() at time zone ${TZ})::date)
          and e.deleted_at is null
          and not exists (select 1 from attendance a where a.employee_id = e.id
            and a.work_date = coalesce(${day}::date, (now() at time zone ${TZ})::date))
        order by coalesce(e.full_name, u.name)`;
      return json({ attendance: rows, summary, absent, settings: await hrSettings() });
    }

    if (path === '/hr/attendance/summary' && method === 'GET') {
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const days = Math.min(365, Math.max(1, num(url.searchParams.get('days'), 7)));
      const [w] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - ${days - 1}::int) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const rows = await db()`select e.id as employee_id, coalesce(e.full_name, u.name) as employee, e.position,
          count(*) filter (where a.day_status in ('present', 'late'))::int as days_present,
          count(*) filter (where a.day_status = 'late')::int as late_days,
          coalesce(sum(a.minutes_late), 0)::int as late_minutes,
          count(*) filter (where a.day_status = 'absent')::int as absent_days,
          coalesce(sum(a.overtime_minutes), 0)::int as overtime_minutes,
          coalesce(sum(a.break_minutes), 0)::int as break_minutes,
          round(greatest(0, coalesce(sum(case when a.check_out is null then 0
            else extract(epoch from (a.check_out - a.check_in)) / 3600.0 - coalesce(a.break_minutes, 0) / 60.0 end), 0)), 2) as hours
        from attendance a
        left join employees e on e.id = a.employee_id
        left join users u on u.id = e.user_id
        where a.work_date between ${w.d1}::date and ${w.d2}::date
        group by e.id, u.name, e.position
        order by hours desc, employee`;
      return json({ rows, from: w.d1, to: w.d2 });
    }

    if (path === '/hr/attendance/absent' && method === 'POST') {
      const employeeId = num(body.employee_id);
      if (!employeeId) return json({ error: 'اختر الموظف' }, 400);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : null;
      const [day] = await db()`select coalesce(${date}::date, (now() at time zone ${TZ})::date) as d`;
      const [exists] = await db()`select id from attendance where employee_id = ${employeeId} and work_date = ${day.d}::date`;
      if (exists) return json({ error: 'يوجد سجل لهذا الموظف في هذا اليوم' }, 400);
      const [row] = await db()`insert into attendance (employee_id, work_date, method, day_status, note)
        values (${employeeId}, ${day.d}::date, 'manual', 'absent', ${body.note || null}) returning *`;
      await audit(req, 'hr.attendance.absent', { actor: auth.id, entity: 'employee', entityId: employeeId });
      return json({ attendance: row }, 201);
    }

    const hrBreak = path.match(/^\/hr\/attendance\/(\d+)\/break$/);
    if (hrBreak && method === 'POST') {
      const attendanceId = Number(hrBreak[1]);
      const [row] = await db()`select * from attendance where id = ${attendanceId}`;
      if (!row) return json({ error: 'سجل الحضور غير موجود' }, 404);
      if (!can(auth.role, 'staff.write')) {
        const mine = await myEmployeeId(auth);
        if (!mine || mine !== Number(row.employee_id)) return json({ error: 'لا يمكنك تسجيل استراحة لموظف آخر' }, 403);
      }
      if (row.check_out) return json({ error: 'السجل مغلق بانصراف' }, 400);
      if (body.action === 'end') {
        const [open] = await db()`select id from attendance_breaks
          where attendance_id = ${attendanceId} and ended_at is null order by id desc limit 1`;
        if (!open) return json({ error: 'لا توجد استراحة مفتوحة' }, 400);
        await db()`update attendance_breaks set ended_at = now(),
            minutes = greatest(1, floor(extract(epoch from (now() - started_at)) / 60)::int)
          where id = ${open.id}`;
        const [tot] = await db()`select coalesce(sum(minutes), 0)::int as m from attendance_breaks where attendance_id = ${attendanceId}`;
        const [a] = await db()`update attendance set break_minutes = ${tot.m} where id = ${attendanceId} returning *`;
        return json({ attendance: a });
      }
      const [open] = await db()`select id from attendance_breaks
        where attendance_id = ${attendanceId} and ended_at is null limit 1`;
      if (open) return json({ error: 'هناك استراحة مفتوحة بالفعل' }, 400);
      const [b] = await db()`insert into attendance_breaks (attendance_id, employee_id, reason)
        values (${attendanceId}, ${row.employee_id}, ${body.reason || null}) returning *`;
      await audit(req, 'hr.attendance.break', { actor: auth.id, entity: 'employee', entityId: row.employee_id });
      return json({ break: b }, 201);
    }

    if (path === '/hr/attendance/clock-in' && method === 'POST') {
      let employeeId = num(body.employee_id);
      if (!can(auth.role, 'staff.write')) {
        const mine = await myEmployeeId(auth);
        if (!mine) return json({ error: 'لا يوجد سجل موظف مرتبط بحسابك' }, 400);
        employeeId = mine;
      }
      if (!employeeId) return json({ error: 'اختر الموظف' }, 400);
      const [emp] = await db()`select id, status from employees where id = ${employeeId} and deleted_at is null`;
      if (!emp) return json({ error: 'الموظف غير موجود' }, 404);
      if (emp.status === 'terminated') return json({ error: 'الموظف منتهي الخدمة' }, 400);
      const [open] = await db()`select id from attendance where employee_id = ${employeeId} and check_out is null order by id desc limit 1`;
      if (open) return json({ error: 'مسجل حضور بالفعل، سجّل الانصراف أولاً' }, 400);
      const [today] = await db()`select id from attendance
        where employee_id = ${employeeId} and work_date = (now() at time zone ${TZ})::date
          and day_status in ('present', 'late') limit 1`;
      if (today) return json({ error: 'لهذا الموظف سجل حضور اليوم بالفعل' }, 400);
      const settings = await hrSettings();
      const [shift] = await db()`select starts_at, ends_at,
          greatest(0, floor(extract(epoch from (now() - starts_at)) / 60)::int - ${settings.grace_minutes}) as late_minutes
        from employee_shifts
        where employee_id = ${employeeId} and work_date = (now() at time zone ${TZ})::date
        order by id desc limit 1`;
      const late = shift ? num(shift.late_minutes) : 0;
      const [row] = await db()`insert into attendance (employee_id, work_date, check_in, method, minutes_late, day_status, scheduled_start, scheduled_end)
        values (${employeeId}, (now() at time zone ${TZ})::date, now(), 'manual', ${late},
                ${late > 0 ? 'late' : 'present'}, ${shift ? shift.starts_at : null}, ${shift ? shift.ends_at : null})
        returning *`;
      await audit(req, 'hr.attendance.in', { actor: auth.id, entity: 'employee', entityId: employeeId, meta: { late } });
      return json({ attendance: row, late_minutes: late }, 201);
    }

    if (path === '/hr/attendance/clock-out' && method === 'POST') {
      let employeeId = num(body.employee_id);
      if (!can(auth.role, 'staff.write')) {
        const mine = await myEmployeeId(auth);
        if (!mine) return json({ error: 'لا يوجد سجل موظف مرتبط بحسابك' }, 400);
        employeeId = mine;
      }
      if (!employeeId) return json({ error: 'اختر الموظف' }, 400);
      const [open] = await db()`select id from attendance where employee_id = ${employeeId} and check_out is null order by id desc limit 1`;
      if (!open) return json({ error: 'لا يوجد حضور مفتوح لهذا الموظف' }, 400);
      // An open break ends with the shift.
      await db()`update attendance_breaks set ended_at = now(),
          minutes = greatest(1, floor(extract(epoch from (now() - started_at)) / 60)::int)
        where attendance_id = ${open.id} and ended_at is null`;
      const [tot] = await db()`select coalesce(sum(minutes), 0)::int as m from attendance_breaks where attendance_id = ${open.id}`;
      const settings = await hrSettings();
      const [row] = await db()`update attendance set check_out = now(),
          break_minutes = ${tot.m},
          overtime_minutes = case when scheduled_end is null then 0
            else greatest(0, floor(extract(epoch from (now() - scheduled_end)) / 60)::int - ${settings.overtime_grace_minutes}) end
        where id = ${open.id} returning *`;
      await audit(req, 'hr.attendance.out', { actor: auth.id, entity: 'employee', entityId: employeeId });
      return json({ attendance: row });
    }

    // ---------- HR: shifts, schedule, swaps, leave, holidays (sections 13.17-13.22) ----------
    if (path === '/hr/shifts' && method === 'GET') {
      const rows = await db()`select s.*, b.name as branch_name,
          (select count(*)::int from employee_shifts es where es.shift_id = s.id and es.work_date >= (now() at time zone ${TZ})::date) as upcoming
        from shifts s left join branches b on b.id = s.branch_id order by s.starts_at, s.id`;
      return json({ shifts: rows });
    }

    if (path === '/hr/shifts' && method === 'POST') {
      const name = String(body.name || '').trim();
      const start = String(body.starts_at || '').trim();
      const end = String(body.ends_at || '').trim();
      if (!name) return json({ error: 'اسم الشيفت مطلوب' }, 400);
      if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return json({ error: 'وقت البداية والنهاية مطلوبان' }, 400);
      const [row] = await db()`insert into shifts (branch_id, name, starts_at, ends_at)
        values (coalesce(${num(body.branch_id) || null}::int, (select id from branches order by id limit 1)),
                ${name.slice(0, 60)}, ${start}::time, ${end}::time) returning *`;
      await audit(req, 'hr.shift.create', { actor: auth.id, entity: 'shift', entityId: row.id });
      return json({ shift: row }, 201);
    }

    const hrShift = path.match(/^\/hr\/shifts\/(\d+)$/);
    if (hrShift) {
      const id = Number(hrShift[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update shifts set
            name = coalesce(${body.name || null}, name),
            starts_at = coalesce(${/^\d{2}:\d{2}$/.test(String(body.starts_at || '')) ? body.starts_at : null}::time, starts_at),
            ends_at = coalesce(${/^\d{2}:\d{2}$/.test(String(body.ends_at || '')) ? body.ends_at : null}::time, ends_at)
          where id = ${id} returning *`;
        return row ? json({ shift: row }) : json({ error: 'الشيفت غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        const [used] = await db()`select count(*)::int as n from employee_shifts where shift_id = ${id} and work_date >= (now() at time zone ${TZ})::date`;
        if (used.n > 0) return json({ error: 'الشيفت مستخدم في جدول قادم' }, 400);
        await db()`delete from shifts where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/hr/schedule' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [w] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date + 6) as d2`;
      const assignments = await db()`select es.id, es.employee_id, es.shift_id, es.work_date, es.status, es.note,
          coalesce(e.full_name, u.name) as employee, e.position, s.name as shift_name, s.starts_at, s.ends_at
        from employee_shifts es
        join employees e on e.id = es.employee_id
        left join users u on u.id = e.user_id
        left join shifts s on s.id = es.shift_id
        where es.work_date between ${w.d1}::date and ${w.d2}::date and e.deleted_at is null
        order by es.work_date, coalesce(e.full_name, u.name)`;
      const holidays = await db()`select * from holidays where holiday_date between ${w.d1}::date and ${w.d2}::date order by holiday_date`;
      const employees = await db()`select e.id, coalesce(e.full_name, u.name) as employee, e.position, e.status
        from employees e left join users u on u.id = e.user_id
        where e.deleted_at is null and e.status <> 'terminated' order by coalesce(e.full_name, u.name)`;
      const shifts = await db()`select * from shifts order by starts_at, id`;
      return json({ assignments, holidays, employees, shifts, from: w.d1, to: w.d2 });
    }

    if (path === '/hr/schedule' && method === 'POST') {
      const employeeId = num(body.employee_id);
      const shiftId = num(body.shift_id);
      const workDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.work_date || '')) ? String(body.work_date) : null;
      if (!employeeId || !shiftId || !workDate) return json({ error: 'الموظف والشيفت والتاريخ مطلوبون' }, 400);
      const [shift] = await db()`select * from shifts where id = ${shiftId}`;
      if (!shift) return json({ error: 'الشيفت غير موجود' }, 404);
      const [row] = await db()`insert into employee_shifts (employee_id, shift_id, work_date, starts_at, ends_at, status, note, created_by)
        values (${employeeId}, ${shiftId}, ${workDate}::date,
                (${workDate}::date + ${shift.starts_at}::time) at time zone ${TZ},
                ((${workDate}::date + (case when ${shift.ends_at}::time <= ${shift.starts_at}::time then 1 else 0 end) * interval '1 day') + ${shift.ends_at}::time) at time zone ${TZ},
                'scheduled', ${body.note || null}, ${await userIdOf(auth)})
        on conflict (employee_id, work_date) do update set
          shift_id = excluded.shift_id, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
          status = 'scheduled', note = excluded.note
        returning *`;
      await audit(req, 'hr.schedule.assign', { actor: auth.id, entity: 'employee', entityId: employeeId, meta: { workDate, shiftId } });
      return json({ assignment: row }, 201);
    }

    const hrSchedule = path.match(/^\/hr\/schedule\/(\d+)$/);
    if (hrSchedule && method === 'DELETE') {
      await db()`delete from employee_shifts where id = ${Number(hrSchedule[1])}`;
      return json({ ok: true });
    }

    if (path === '/hr/schedule/bulk' && method === 'POST') {
      const shiftId = num(body.shift_id);
      const ids = Array.isArray(body.employee_ids) ? body.employee_ids.map((x) => num(x)).filter(Boolean) : [];
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from || '')) ? String(body.from) : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.to || '')) ? String(body.to) : null;
      const weekdays = Array.isArray(body.weekdays) && body.weekdays.length ? body.weekdays.map((x) => num(x)) : [0, 1, 2, 3, 4, 5, 6];
      if (!shiftId || !ids.length || !from || !to) return json({ error: 'الشيفت والموظفون والفترة مطلوبة' }, 400);
      const [shift] = await db()`select * from shifts where id = ${shiftId}`;
      if (!shift) return json({ error: 'الشيفت غير موجود' }, 404);
      let written = 0;
      for (const employeeId of ids) {
        const rows = await db()`insert into employee_shifts (employee_id, shift_id, work_date, starts_at, ends_at, status, created_by)
          select ${employeeId}, ${shiftId}, d::date,
                 (d::date + ${shift.starts_at}::time) at time zone ${TZ},
                 ((d::date + (case when ${shift.ends_at}::time <= ${shift.starts_at}::time then 1 else 0 end) * interval '1 day') + ${shift.ends_at}::time) at time zone ${TZ},
                 'scheduled', ${await userIdOf(auth)}
          from generate_series(${from}::date, ${to}::date, interval '1 day') d
          where extract(dow from d)::int = any(${weekdays}::int[])
          on conflict (employee_id, work_date) do update set shift_id = excluded.shift_id,
            starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'scheduled'
          returning id`;
        written += rows.length;
      }
      await audit(req, 'hr.schedule.bulk', { actor: auth.id, entity: 'shift', entityId: shiftId, meta: { from, to, employees: ids.length, written } });
      return json({ written }, 201);
    }

    if (path === '/hr/swaps' && method === 'GET') {
      const rows = await db()`select sw.*, coalesce(e1.full_name, u1.name) as from_employee,
          coalesce(e2.full_name, u2.name) as to_employee, s.name as shift_name
        from shift_swaps sw
        left join employees e1 on e1.id = sw.from_employee_id left join users u1 on u1.id = e1.user_id
        left join employees e2 on e2.id = sw.to_employee_id left join users u2 on u2.id = e2.user_id
        left join employee_shifts es on es.id = sw.employee_shift_id
        left join shifts s on s.id = es.shift_id
        order by sw.created_at desc limit 100`;
      return json({ swaps: rows });
    }

    if (path === '/hr/swaps' && method === 'POST') {
      const shiftRowId = num(body.employee_shift_id);
      const toEmployee = num(body.to_employee_id);
      if (!shiftRowId || !toEmployee) return json({ error: 'اختر الشيفت والموظف البديل' }, 400);
      const [es] = await db()`select * from employee_shifts where id = ${shiftRowId}`;
      if (!es) return json({ error: 'الشيفت غير موجود' }, 404);
      if (Number(es.employee_id) === toEmployee) return json({ error: 'اختر موظفاً آخر للتبديل' }, 400);
      const [pending] = await db()`select id from shift_swaps where employee_shift_id = ${shiftRowId} and status = 'pending'`;
      if (pending) return json({ error: 'يوجد طلب تبديل معلق على هذا الشيفت' }, 400);
      const [row] = await db()`insert into shift_swaps (employee_shift_id, from_employee_id, to_employee_id, work_date, note)
        values (${shiftRowId}, ${es.employee_id}, ${toEmployee}, ${es.work_date}, ${body.note || null}) returning *`;
      await audit(req, 'hr.swap.request', { actor: auth.id, entity: 'employee', entityId: es.employee_id });
      return json({ swap: row }, 201);
    }

    const hrSwap = path.match(/^\/hr\/swaps\/(\d+)\/decide$/);
    if (hrSwap && method === 'POST') {
      const id = Number(hrSwap[1]);
      const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
      if (!decision) return json({ error: 'القرار غير صحيح' }, 400);
      const [sw] = await db()`select * from shift_swaps where id = ${id}`;
      if (!sw) return json({ error: 'الطلب غير موجود' }, 404);
      if (sw.status !== 'pending') return json({ error: 'الطلب محسوم بالفعل' }, 400);
      const [row] = await db()`update shift_swaps set status = ${decision}, decided_by = ${await userIdOf(auth)},
          decided_at = now() where id = ${id} returning *`;
      if (decision === 'approved') {
        const [taken] = await db()`select id from employee_shifts
          where employee_id = ${sw.to_employee_id} and work_date = ${sw.work_date}`;
        if (taken) {
          await db()`delete from employee_shifts where id = ${taken.id}`;
        }
        await db()`update employee_shifts set employee_id = ${sw.to_employee_id}, status = 'swapped',
            note = coalesce(note, '') || ' تبديل شيفت' where id = ${sw.employee_shift_id}`;
      }
      await audit(req, 'hr.swap.decide', { actor: auth.id, entity: 'employee', entityId: sw.from_employee_id, meta: { decision } });
      return json({ swap: row });
    }

    if (path === '/hr/leaves' && method === 'GET') {
      const rows = await db()`select lr.*, coalesce(e.full_name, u.name) as employee, e.position
        from leave_requests lr
        left join employees e on e.id = lr.employee_id left join users u on u.id = e.user_id
        order by lr.created_at desc limit 100`;
      return json({ leaves: rows });
    }

    if (path === '/hr/leaves' && method === 'POST') {
      const employeeId = num(body.employee_id);
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from_date || '')) ? String(body.from_date) : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.to_date || '')) ? String(body.to_date) : null;
      if (!employeeId || !from || !to) return json({ error: 'الموظف وتاريخ البداية والنهاية مطلوبة' }, 400);
      if (to < from) return json({ error: 'تاريخ النهاية قبل البداية' }, 400);
      const kind = ['annual', 'sick', 'unpaid', 'emergency', 'maternity', 'other'].includes(body.kind) ? body.kind : 'annual';
      const [row] = await db()`insert into leave_requests (employee_id, kind, from_date, to_date, days, reason)
        values (${employeeId}, ${kind}, ${from}::date, ${to}::date, (${to}::date - ${from}::date) + 1, ${body.reason || null})
        returning *`;
      await audit(req, 'hr.leave.request', { actor: auth.id, entity: 'employee', entityId: employeeId });
      return json({ leave: row }, 201);
    }

    const hrLeave = path.match(/^\/hr\/leaves\/(\d+)\/decide$/);
    if (hrLeave && method === 'POST') {
      const id = Number(hrLeave[1]);
      const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
      if (!decision) return json({ error: 'القرار غير صحيح' }, 400);
      const [lr] = await db()`select * from leave_requests where id = ${id}`;
      if (!lr) return json({ error: 'الطلب غير موجود' }, 404);
      if (lr.status !== 'pending') return json({ error: 'الطلب محسوم بالفعل' }, 400);
      const [row] = await db()`update leave_requests set status = ${decision}, decided_by = ${await userIdOf(auth)},
          decided_at = now(), decision_note = ${body.note || null} where id = ${id} returning *`;
      if (decision === 'approved') {
        // Approved leave shows up as leave days on the attendance log.
        await db()`insert into attendance (employee_id, work_date, method, day_status, note)
          select ${lr.employee_id}, d::date, 'manual', 'leave', ${'إجازة معتمدة'}
          from generate_series(${lr.from_date}::date, ${lr.to_date}::date, interval '1 day') d
          where not exists (select 1 from attendance a where a.employee_id = ${lr.employee_id} and a.work_date = d::date)`;
      }
      await audit(req, 'hr.leave.decide', { actor: auth.id, entity: 'employee', entityId: lr.employee_id, meta: { decision } });
      return json({ leave: row });
    }

    if (path === '/hr/holidays' && method === 'GET') {
      const rows = await db()`select * from holidays order by holiday_date desc limit 100`;
      return json({ holidays: rows });
    }

    if (path === '/hr/holidays' && method === 'POST') {
      const name = String(body.name || '').trim();
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.holiday_date || '')) ? String(body.holiday_date) : null;
      if (!name || !date) return json({ error: 'اسم العطلة وتاريخها مطلوبان' }, 400);
      const kind = ['public', 'religious', 'company'].includes(body.kind) ? body.kind : 'public';
      const [row] = await db()`insert into holidays (name, holiday_date, kind, paid)
        values (${name.slice(0, 80)}, ${date}::date, ${kind}, ${body.paid === false ? false : true})
        on conflict (name, holiday_date) do update set kind = excluded.kind returning *`;
      return json({ holiday: row }, 201);
    }

    const hrHoliday = path.match(/^\/hr\/holidays\/(\d+)$/);
    if (hrHoliday && method === 'DELETE') {
      await db()`delete from holidays where id = ${Number(hrHoliday[1])}`;
      return json({ ok: true });
    }

    // ---------- HR: payroll (sections 13.23-13.28) ----------
    if (path === '/hr/payroll' && method === 'GET') {
      const runs = await db()`select pr.*, b.name as branch_name,
          (select count(*)::int from payroll_items pi where pi.run_id = pr.id) as employees
        from payroll_runs pr left join branches b on b.id = pr.branch_id
        order by pr.period_end desc, pr.id desc limit 50`;
      return json({ runs });
    }

    if (path === '/hr/payroll/run' && method === 'POST') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.period_start || '')) ? String(body.period_start) : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.period_end || '')) ? String(body.period_end) : null;
      if (!from || !to) return json({ error: 'فترة الرواتب مطلوبة' }, 400);
      if (to < from) return json({ error: 'نهاية الفترة قبل بدايتها' }, 400);
      const [exists] = await db()`select id from payroll_runs where period_start = ${from}::date and period_end = ${to}::date`;
      if (exists) return json({ error: 'توجد مسيّر رواتب لهذه الفترة', run_id: exists.id }, 400);
      const [run] = await db()`insert into payroll_runs (branch_id, period_start, period_end, status, created_by, note)
        values (coalesce(${num(body.branch_id) || null}::int, (select id from branches order by id limit 1)), ${from}::date, ${to}::date, 'draft', ${await userIdOf(auth)}, ${body.note || null})
        returning *`;
      const computed = await payrollRecalculate(run.id);
      await audit(req, 'hr.payroll.run', { actor: auth.id, entity: 'payroll_run', entityId: run.id, meta: { from, to } });
      return json({ run: computed }, 201);
    }

    const hrPayroll = path.match(/^\/hr\/payroll\/(\d+)(?:\/(recalc|approve|pay|payslip\/(\d+)))?$/);
    if (hrPayroll) {
      const runId = Number(hrPayroll[1]);
      const action = hrPayroll[2];
      const slipEmployee = hrPayroll[3] ? Number(hrPayroll[3]) : null;
      const [run] = await db()`select * from payroll_runs where id = ${runId}`;
      if (!run) return json({ error: 'مسيّر الرواتب غير موجود' }, 404);
      if (action === 'recalc' && method === 'POST') {
        if (run.status !== 'draft') return json({ error: 'لا يمكن إعادة الحساب بعد الاعتماد' }, 400);
        return json({ run: await payrollRecalculate(runId) });
      }
      if (action === 'approve' && method === 'POST') {
        if (run.status !== 'draft') return json({ error: 'المسيّر معتمد بالفعل' }, 400);
        await payrollRecalculate(runId);
        const [row] = await db()`update payroll_runs set status = 'approved', approved_by = ${await userIdOf(auth)},
            approved_at = now() where id = ${runId} returning *`;
        await audit(req, 'hr.payroll.approve', { actor: auth.id, entity: 'payroll_run', entityId: runId });
        return json({ run: row });
      }
      if (action === 'pay' && method === 'POST') {
        if (run.status !== 'approved') return json({ error: 'اعتمد المسيّر أولاً' }, 400);
        const [row] = await db()`update payroll_runs set status = 'paid' where id = ${runId} returning *`;
        await audit(req, 'hr.payroll.pay', { actor: auth.id, entity: 'payroll_run', entityId: runId });
        return json({ run: row });
      }
      if (action && action.startsWith('payslip') && method === 'GET' && slipEmployee) {
        const [item] = await db()`select pi.*, coalesce(e.full_name, u.name) as employee, e.position, e.department,
            e.salary_period, e.branch_id, b.name as branch_name
          from payroll_items pi
          left join employees e on e.id = pi.employee_id left join users u on u.id = e.user_id
          left join branches b on b.id = e.branch_id
          where pi.run_id = ${runId} and pi.employee_id = ${slipEmployee}`;
        if (!item) return json({ error: 'لا يوجد قسيمة لهذا الموظف في هذا المسيّر' }, 404);
        const adjustments = await db()`select kind, label, amount from payroll_adjustments
          where run_id = ${runId} and employee_id = ${slipEmployee} order by id`;
        const settings = await getSettings();
        return json({ payslip: { ...item, period_start: run.period_start, period_end: run.period_end,
          run_status: run.status, adjustments, restaurant: settings.restaurant_name || 'طاولة' } });
      }
      if (!action && method === 'GET') {
        const items = await db()`select pi.*, coalesce(e.full_name, u.name) as employee, e.position
          from payroll_items pi
          left join employees e on e.id = pi.employee_id
          left join users u on u.id = e.user_id
          where pi.run_id = ${runId} order by pi.net desc, pi.id`;
        const adjustments = await db()`select pa.*, coalesce(e.full_name, u.name) as employee from payroll_adjustments pa
          left join employees e on e.id = pa.employee_id
          left join users u on u.id = e.user_id
          where pa.run_id = ${runId} order by pa.id`;
        return json({ run, items, adjustments });
      }
    }

    if (path === '/hr/payroll/report' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [w] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 90) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const runs = await db()`select pr.id, pr.period_start, pr.period_end, pr.status, pr.total_gross,
          pr.total_deductions, pr.total_net, (select count(*)::int from payroll_items pi where pi.run_id = pr.id) as employees
        from payroll_runs pr where pr.period_end between ${w.d1}::date and ${w.d2}::date
        order by pr.period_end desc`;
      const [totals] = await db()`select coalesce(sum(total_gross), 0) as gross, coalesce(sum(total_deductions), 0) as deductions,
          coalesce(sum(total_net), 0) as net, count(*)::int as runs
        from payroll_runs where period_end between ${w.d1}::date and ${w.d2}::date and status <> 'cancelled'`;
      const byEmployee = await db()`select coalesce(e.full_name, u.name) as employee, e.position,
          coalesce(sum(pi.gross), 0) as gross, coalesce(sum(pi.deductions), 0) as deductions, coalesce(sum(pi.net), 0) as net,
          count(*)::int as runs
        from payroll_items pi
        join payroll_runs pr on pr.id = pi.run_id
        left join employees e on e.id = pi.employee_id left join users u on u.id = e.user_id
        where pr.period_end between ${w.d1}::date and ${w.d2}::date and pr.status <> 'cancelled'
        group by 1, 2 order by net desc`;
      return json({ runs, totals, byEmployee, from: w.d1, to: w.d2 });
    }

    const hrAdjust = path.match(/^\/hr\/payroll\/(\d+)\/adjust$/);
    if (hrAdjust && method === 'POST') {
      const runId = Number(hrAdjust[1]);
      const [run] = await db()`select * from payroll_runs where id = ${runId}`;
      if (!run) return json({ error: 'مسيّر الرواتب غير موجود' }, 404);
      if (run.status !== 'draft') return json({ error: 'لا يمكن التعديل بعد الاعتماد' }, 400);
      const employeeId = num(body.employee_id);
      const kind = body.kind === 'deduction' ? 'deduction' : 'bonus';
      const label = String(body.label || '').trim();
      const amount = num(body.amount);
      if (!employeeId || !label || amount <= 0) return json({ error: 'الموظف والبيان والمبلغ مطلوبون' }, 400);
      const [row] = await db()`insert into payroll_adjustments (run_id, employee_id, kind, label, amount, created_by)
        values (${runId}, ${employeeId}, ${kind}, ${label.slice(0, 120)}, ${amount}, ${await userIdOf(auth)}) returning *`;
      const updated = await payrollRecalculate(runId);
      await audit(req, 'hr.payroll.adjust', { actor: auth.id, entity: 'employee', entityId: employeeId, meta: { kind, amount } });
      return json({ adjustment: row, run: updated }, 201);
    }

    const hrAdjustDel = path.match(/^\/hr\/payroll\/(\d+)\/adjust\/(\d+)$/);
    if (hrAdjustDel && method === 'DELETE') {
      const runId = Number(hrAdjustDel[1]);
      await db()`delete from payroll_adjustments where id = ${Number(hrAdjustDel[2])} and run_id = ${runId}`;
      return json({ run: await payrollRecalculate(runId) });
    }

    // ---------- HR: evaluations, tasks, productivity, activity (sections 13.29-13.32) ----------
    if (path === '/hr/evaluations' && method === 'GET') {
      const employeeId = num(url.searchParams.get('employee_id'), 0);
      const rows = await db()`select ev.*, coalesce(e.full_name, u.name) as employee, e.position
        from employee_evaluations ev
        left join employees e on e.id = ev.employee_id left join users u on u.id = e.user_id
        where (${employeeId}::int = 0 or ev.employee_id = ${employeeId}::int)
        order by ev.created_at desc limit 100`;
      return json({ evaluations: rows });
    }

    if (path === '/hr/evaluations' && method === 'POST') {
      const employeeId = num(body.employee_id);
      const rating = Math.min(5, Math.max(1, num(body.rating, 3)));
      if (!employeeId) return json({ error: 'اختر الموظف' }, 400);
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.period_start || '')) ? String(body.period_start) : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.period_end || '')) ? String(body.period_end) : null;
      const [row] = await db()`insert into employee_evaluations (employee_id, period_start, period_end, rating, strengths, improvements, reviewer_id)
        values (${employeeId}, ${from}::date, ${to}::date, ${rating}, ${body.strengths || null}, ${body.improvements || null}, ${await userIdOf(auth)})
        returning *`;
      await audit(req, 'hr.evaluation.create', { actor: auth.id, entity: 'employee', entityId: employeeId, meta: { rating } });
      return json({ evaluation: row }, 201);
    }

    const hrEval = path.match(/^\/hr\/evaluations\/(\d+)$/);
    if (hrEval && method === 'DELETE') {
      await db()`delete from employee_evaluations where id = ${Number(hrEval[1])}`;
      return json({ ok: true });
    }

    if (path === '/hr/tasks' && method === 'GET') {
      const employeeId = num(url.searchParams.get('employee_id'), 0);
      const status = ['pending', 'in_progress', 'done', 'cancelled'].includes(url.searchParams.get('status')) ? url.searchParams.get('status') : null;
      const rows = await db()`select t.*, coalesce(e.full_name, u.name) as employee, e.position,
          case when t.status = 'done' and t.due_date is not null and (t.completed_at at time zone ${TZ})::date > t.due_date then true else false end as late
        from staff_tasks t
        left join employees e on e.id = t.employee_id left join users u on u.id = e.user_id
        where (${employeeId}::int = 0 or t.employee_id = ${employeeId}::int)
          and (${status}::text is null or t.status = ${status}::text)
        order by case t.status when 'pending' then 0 when 'in_progress' then 1 else 2 end, t.due_date nulls last, t.id desc
        limit 200`;
      return json({ tasks: rows });
    }

    if (path === '/hr/tasks' && method === 'POST') {
      const employeeId = num(body.employee_id);
      const title = String(body.title || '').trim();
      if (!employeeId || !title) return json({ error: 'الموظف وعنوان المهمة مطلوبان' }, 400);
      const due = /^\d{4}-\d{2}-\d{2}$/.test(String(body.due_date || '')) ? String(body.due_date) : null;
      const priority = ['low', 'normal', 'high'].includes(body.priority) ? body.priority : 'normal';
      const [row] = await db()`insert into staff_tasks (employee_id, title, description, due_date, priority, assigned_by)
        values (${employeeId}, ${title.slice(0, 160)}, ${body.description || null}, ${due}::date, ${priority}, ${await userIdOf(auth)})
        returning *`;
      await audit(req, 'hr.task.create', { actor: auth.id, entity: 'employee', entityId: employeeId });
      return json({ task: row }, 201);
    }

    const hrTask = path.match(/^\/hr\/tasks\/(\d+)(?:\/status)?$/);
    if (hrTask) {
      const id = Number(hrTask[1]);
      if (method === 'POST' && /\/status$/.test(path)) {
        const status = ['pending', 'in_progress', 'done', 'cancelled'].includes(body.status) ? body.status : null;
        if (!status) return json({ error: 'الحالة غير صحيحة' }, 400);
        const [row] = await db()`update staff_tasks set status = ${status},
            completed_at = case when ${status} = 'done' then now() else null end
          where id = ${id} returning *`;
        return row ? json({ task: row }) : json({ error: 'المهمة غير موجودة' }, 404);
      }
      if (method === 'DELETE') {
        await db()`delete from staff_tasks where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/hr/productivity' && method === 'GET') {
      const days = Math.min(365, Math.max(1, num(url.searchParams.get('days'), 30)));
      const rows = await db()`select e.id as employee_id, coalesce(e.full_name, u.name) as employee, e.position,
          coalesce(a.days_present, 0)::int as days_present,
          coalesce(a.late_minutes, 0)::int as late_minutes,
          coalesce(a.overtime_minutes, 0)::int as overtime_minutes,
          coalesce(a.hours, 0) as hours,
          coalesce(t.tasks_total, 0)::int as tasks_total,
          coalesce(t.tasks_done, 0)::int as tasks_done,
          coalesce(t.tasks_late, 0)::int as tasks_late,
          coalesce(o.orders, 0)::int as orders,
          coalesce(o.sales, 0) as sales
        from employees e
        left join users u on u.id = e.user_id
        left join (select employee_id, count(*) filter (where day_status in ('present','late')) as days_present,
              coalesce(sum(minutes_late), 0) as late_minutes, coalesce(sum(overtime_minutes), 0) as overtime_minutes,
              coalesce(sum(case when check_out is null then 0 else extract(epoch from (check_out - check_in)) / 3600.0 - coalesce(break_minutes, 0) / 60.0 end), 0) as hours
            from attendance where work_date >= (now() at time zone ${TZ})::date - ${days - 1}::int group by employee_id) a on a.employee_id = e.id
        left join (select employee_id, count(*) as tasks_total,
              count(*) filter (where status = 'done') as tasks_done,
              count(*) filter (where status = 'done' and due_date is not null and (completed_at at time zone ${TZ})::date > due_date) as tasks_late
            from staff_tasks group by employee_id) t on t.employee_id = e.id
        left join (select staff_id, count(*) as orders, coalesce(sum(total), 0) as sales from orders
            where status = 'paid' and paid_at > now() - (${days}::int || ' days')::interval group by staff_id) o on o.staff_id = u.id
        where e.deleted_at is null and e.status <> 'terminated'
        order by coalesce(o.sales, 0) desc, coalesce(a.days_present, 0) desc`;
      return json({ rows, days });
    }

    if (path === '/hr/activity' && method === 'GET') {
      const limit = Math.min(300, Math.max(1, num(url.searchParams.get('limit'), 60)));
      const rows = await db()`select al.id, al.action, al.entity, al.entity_id, al.actor_user_id, al.meta, al.created_at,
          coalesce(u.name, '—') as actor
        from audit_logs al left join users u on u.id = al.actor_user_id
        where al.action like 'hr.%' or al.action like 'auth.%' or al.entity in ('employee', 'shift', 'payroll_run')
        order by al.created_at desc limit ${limit}`;
      return json({ activity: rows });
    }

    // ---------- Closing, refunds and payment tracking (sections 14, 19) ----------
    if (path === '/finance/opening-balance' && method === 'POST') {
      const id = await postOpeningBalance();
      await audit(req, 'finance.opening', { actor: auth.id, entity: 'journal', entityId: id });
      return json({ journal_entry_id: id, posted: !!id });
    }

    if (path === '/finance/daily-closing' && method === 'GET') {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '')
        ? url.searchParams.get('date')
        : (await db()`select (now() at time zone ${TZ})::date as d`)[0].d;
      const day = dayOf(d);
      const numbers = await closingNumbers(day);
      const [existing] = await db()`select dc.*, u.name as closed_by_name from daily_closings dc
        left join users u on u.id = dc.closed_by
        where dc.business_date = ${day}::date order by dc.id desc limit 1`;
      const float = existing ? Number(existing.opening_float) : 0;
      const expected = Math.round((float + numbers.cash_in - numbers.cash_out) * 100) / 100;
      return json({ date: day, numbers, opening_float: float, expected_cash: expected,
        closing: existing ? { ...existing, difference: Number(existing.difference) } : null });
    }

    if (path === '/finance/daily-closing' && method === 'POST') {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : null;
      const day = dayOf(d);
      const numbers = await closingNumbers(day);
      const openingFloat = Math.round(num(body.opening_float) * 100) / 100;
      const counted = Math.round(num(body.counted_cash) * 100) / 100;
      const expected = Math.round((openingFloat + numbers.cash_in - numbers.cash_out) * 100) / 100;
      const difference = Math.round((counted - expected) * 100) / 100;
      const [row] = await db()`insert into daily_closings (branch_id, business_date, opening_float, cash_sales,
          card_sales, wallet_sales, cash_refunds, cash_out, expected_cash, counted_cash, difference, orders_count,
          notes, closed_by)
        values ((select id from branches order by id limit 1), ${day}::date, ${openingFloat}, ${numbers.cash_sales},
          ${numbers.card_sales}, ${numbers.wallet_sales}, ${numbers.cash_refunds}, ${numbers.cash_out}, ${expected},
          ${counted}, ${difference}, ${numbers.orders_count}, ${body.notes || null}, ${await userIdOf(auth)})
        on conflict (branch_id, business_date) do update set
          opening_float = excluded.opening_float, cash_sales = excluded.cash_sales, card_sales = excluded.card_sales,
          wallet_sales = excluded.wallet_sales, cash_refunds = excluded.cash_refunds, cash_out = excluded.cash_out,
          expected_cash = excluded.expected_cash, counted_cash = excluded.counted_cash,
          difference = excluded.difference, orders_count = excluded.orders_count, notes = excluded.notes,
          closed_by = excluded.closed_by, closed_at = now()
        returning *`;
      let entryId = null;
      if (Math.abs(difference) >= 0.01) {
        const lines = difference < 0
          ? [{ account: '6800', debit: Math.abs(difference), description: 'عجز صندوق' },
             { account: '1000', credit: Math.abs(difference), description: 'تسوية صندوق' }]
          : [{ account: '1000', debit: difference, description: 'تسوية صندوق' },
             { account: '6800', credit: difference, description: 'زيادة صندوق' }];
        entryId = await postEntry({ date: day, memo: `إغلاق يوم ${day}`, source: 'closing',
          refType: 'daily_closing', refId: row.id, lines });
        await db()`update daily_closings set journal_entry_id = ${entryId} where id = ${row.id}`;
      }
      await audit(req, 'finance.closing', { actor: auth.id, entity: 'daily_closing', entityId: row.id,
        meta: { day, counted, expected, difference } });
      return json({ closing: { ...row, journal_entry_id: entryId }, expected_cash: expected, difference }, 201);
    }

    if (path === '/finance/refunds' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select r.*, o.code, o.customer_name, o.total as order_total, u.name as created_by_name
        from refunds r left join orders o on o.id = r.order_id left join users u on u.id = r.created_by
        where (${from}::date is null or (r.created_at at time zone ${TZ})::date >= ${from}::date)
          and (${to}::date is null or (r.created_at at time zone ${TZ})::date <= ${to}::date)
        order by r.created_at desc limit 200`;
      const [tot] = await db()`select coalesce(sum(amount), 0) as total, count(*)::int as n from refunds
        where status = 'done'
          and (${from}::date is null or (created_at at time zone ${TZ})::date >= ${from}::date)
          and (${to}::date is null or (created_at at time zone ${TZ})::date <= ${to}::date)`;
      return json({ refunds: rows, total: tot.total, count: tot.n });
    }

    if (path === '/finance/refunds' && method === 'POST') {
      let orderId = num(body.order_id);
      if (!orderId && body.order_code) {
        const [found] = await db()`select id from orders where code = ${String(body.order_code).trim()} limit 1`;
        orderId = found ? Number(found.id) : 0;
      }
      if (!orderId) return json({ error: 'رقم الطلب أو كوده مطلوب' }, 400);
      const res = await postRefund(orderId, num(body.amount), body.reason, body.method, await userIdOf(auth));
      if (res.error) return json({ error: res.error }, res.status || 400);
      await audit(req, 'finance.refund', { actor: auth.id, entity: 'refund', entityId: res.refund.id,
        meta: { orderId, amount: num(body.amount) } });
      return json(res, 201);
    }

    if (path === '/finance/payments' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select p.*, o.code, o.customer_name,
          coalesce((select sum(r.amount) from refunds r where r.payment_id = p.id and r.status = 'done'), 0) as refunded
        from payments p left join orders o on o.id = p.order_id
        where (${from}::date is null or (p.created_at at time zone ${TZ})::date >= ${from}::date)
          and (${to}::date is null or (p.created_at at time zone ${TZ})::date <= ${to}::date)
        order by p.created_at desc limit 300`;
      const byMethod = {};
      for (const r of rows) {
        const k = r.method || 'cash';
        byMethod[k] = Math.round(((byMethod[k] || 0) + Number(r.amount) - Number(r.refunded)) * 100) / 100;
      }
      return json({ payments: rows, by_method: byMethod,
        total: Math.round(rows.reduce((s, r) => s + Number(r.amount) - Number(r.refunded), 0) * 100) / 100 });
    }

    // ---------- Finance & accounting (section 14) ----------
    if (path === '/finance/accounts' && method === 'GET') {
      const rows = await db()`select a.*,
          coalesce((select sum(jl.debit) from journal_lines jl where jl.account_code = a.code), 0) as debit,
          coalesce((select sum(jl.credit) from journal_lines jl where jl.account_code = a.code), 0) as credit
        from accounts a where a.active order by a.code`;
      return json({ accounts: rows.map((r) => ({ ...r,
        balance: Math.round((Number(r.debit) - Number(r.credit)) * 100) / 100 })) });
    }

    if (path === '/finance/journal' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const limit = Math.min(500, Math.max(1, num(url.searchParams.get('limit'), 100)));
      const entries = await db()`select je.*, coalesce(sum(jl.debit), 0) as total
        from journal_entries je left join journal_lines jl on jl.entry_id = je.id
        where (${from}::date is null or je.entry_date >= ${from}::date)
          and (${to}::date is null or je.entry_date <= ${to}::date)
        group by je.id order by je.entry_date desc, je.id desc limit ${limit}`;
      const ids = entries.map((e) => Number(e.id));
      const lines = ids.length
        ? await db()`select jl.*, a.name as account_name from journal_lines jl
            join accounts a on a.code = jl.account_code
            where jl.entry_id = any(${ids}::int[]) order by jl.id`
        : [];
      return json({ entries: entries.map((e) => ({ ...e, lines: lines.filter((l) => Number(l.entry_id) === Number(e.id)) })) });
    }

    if (path === '/finance/trial-balance' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select a.code, a.name, a.kind,
          coalesce(sum(jl.debit), 0) as debit, coalesce(sum(jl.credit), 0) as credit
        from accounts a
        join journal_lines jl on jl.account_code = a.code
        join journal_entries je on je.id = jl.entry_id
        where (${from}::date is null or je.entry_date >= ${from}::date)
          and (${to}::date is null or je.entry_date <= ${to}::date)
        group by a.code, a.name, a.kind order by a.code`;
      const totals = rows.reduce((s, r) => ({ debit: s.debit + Number(r.debit), credit: s.credit + Number(r.credit) }), { debit: 0, credit: 0 });
      return json({ rows: rows.map((r) => ({ ...r,
        balance: Math.round((Number(r.debit) - Number(r.credit)) * 100) / 100 })), totals });
    }

    if (path === '/finance/pnl' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select a.code, a.name, a.kind, a.is_contra,
          coalesce(sum(jl.debit), 0) as debit, coalesce(sum(jl.credit), 0) as credit
        from accounts a
        join journal_lines jl on jl.account_code = a.code
        join journal_entries je on je.id = jl.entry_id
        where a.kind in ('revenue', 'expense')
          and (${from}::date is null or je.entry_date >= ${from}::date)
          and (${to}::date is null or je.entry_date <= ${to}::date)
        group by a.code, a.name, a.kind, a.is_contra order by a.code`;
      const revenue = [];
      const expenses = [];
      let revenueTotal = 0;
      let cogs = 0;
      let expenseTotal = 0;
      for (const r of rows) {
        const net = r.is_contra
          ? -Math.round((Number(r.debit) - Number(r.credit)) * 100) / 100
          : Math.round((Number(r.credit) - Number(r.debit)) * 100) / 100;
        const amount = Math.round(net * 100) / 100;
        if (r.kind === 'revenue') {
          revenue.push({ code: r.code, name: r.name, amount });
          revenueTotal += amount;
        } else {
          const value = Math.round((Number(r.debit) - Number(r.credit)) * 100) / 100;
          expenses.push({ code: r.code, name: r.name, amount: value });
          if (r.code === '5000') cogs += value;
          else expenseTotal += value;
        }
      }
      const grossProfit = Math.round((revenueTotal - cogs) * 100) / 100;
      const netProfit = Math.round((grossProfit - expenseTotal) * 100) / 100;
      return json({ revenue, expenses, revenue_total: Math.round(revenueTotal * 100) / 100, cogs: Math.round(cogs * 100) / 100,
        expenses_total: Math.round(expenseTotal * 100) / 100, gross_profit: grossProfit, net_profit: netProfit,
        margin: revenueTotal ? Math.round((netProfit / revenueTotal) * 10000) / 100 : 0 });
    }

    if (path === '/finance/balance-sheet' && method === 'GET') {
      const asOf = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('as_of') || '') ? url.searchParams.get('as_of') : null;
      const rows = await db()`select a.code, a.name, a.kind,
          coalesce(sum(jl.debit), 0) - coalesce(sum(jl.credit), 0) as balance
        from accounts a
        join journal_lines jl on jl.account_code = a.code
        join journal_entries je on je.id = jl.entry_id
        where (${asOf}::date is null or je.entry_date <= ${asOf}::date)
        group by a.code, a.name, a.kind order by a.code`;
      const assets = rows.filter((r) => r.kind === 'asset').map((r) => ({ code: r.code, name: r.name, amount: Math.round(Number(r.balance) * 100) / 100 }));
      const liabilities = rows.filter((r) => r.kind === 'liability').map((r) => ({ code: r.code, name: r.name, amount: Math.round(-Number(r.balance) * 100) / 100 }));
      const equity = rows.filter((r) => r.kind === 'equity').map((r) => ({ code: r.code, name: r.name, amount: Math.round(-Number(r.balance) * 100) / 100 }));
      const profit = rows.filter((r) => r.kind === 'revenue').reduce((s, r) => s - Number(r.balance), 0)
        + rows.filter((r) => r.kind === 'expense').reduce((s, r) => s - Number(r.balance), 0);
      const assetTotal = Math.round(assets.reduce((s, r) => s + r.amount, 0) * 100) / 100;
      const liabilityTotal = Math.round(liabilities.reduce((s, r) => s + r.amount, 0) * 100) / 100;
      const equityTotal = Math.round((equity.reduce((s, r) => s + r.amount, 0) + profit) * 100) / 100;
      return json({ assets, liabilities, equity, profit: Math.round(profit * 100) / 100,
        asset_total: assetTotal, liability_total: liabilityTotal, equity_total: equityTotal,
        balanced: Math.abs(assetTotal - (liabilityTotal + equityTotal)) < 0.05 });
    }

    // ---------- cash drawer and shift (section 8) ----------
    if (path === '/cash/shift' && method === 'GET') {
      const branchId = await myBranchId(auth);
      const [open] = await db()`select cs.*, o.name as opened_name
        from cash_shifts cs left join staff o on o.id = cs.opened_by
        where cs.closed_at is null and (cs.branch_id = ${branchId}::int or cs.branch_id is null)
        order by cs.opened_at desc limit 1`;
      let summary = null;
      if (open) {
        const [cash] = await db()`select coalesce(sum(p.amount), 0) as taken, count(*)::int as payments
          from payments p where p.method = 'cash' and p.status = 'captured' and p.created_at >= ${open.opened_at}`;
        const refundRows = await db()`select coalesce(sum(r.amount), 0) as out
          from refunds r where r.method = 'cash' and r.created_at >= ${open.opened_at}`.catch(() => [{ out: 0 }]);
        const out = Number((refundRows[0] || { out: 0 }).out);
        const expected = Math.round((Number(open.opening_float) + Number(cash.taken) - out) * 100) / 100;
        summary = { cash_taken: Number(cash.taken), payments: cash.payments, cash_refunded: out, expected_cash: expected };
      }
      const history = await db()`select cs.*, o.name as opened_name, c.name as closed_name
        from cash_shifts cs
        left join staff o on o.id = cs.opened_by
        left join staff c on c.id = cs.closed_by
        order by cs.opened_at desc limit 20`;
      return json({ shift: open || null, summary, history });
    }
    if (path === '/cash/shift/open' && method === 'POST') {
      const branchId = await myBranchId(auth);
      const [already] = await db()`select id from cash_shifts where closed_at is null
        and (branch_id = ${branchId}::int or branch_id is null) order by opened_at desc limit 1`;
      if (already) return json({ error: 'في وردية مفتوحة بالفعل، اقفلها الأول' }, 400);
      const float = Math.max(0, num(body.opening_float, 0));
      const [row] = await db()`insert into cash_shifts (branch_id, opened_by, opening_float)
        values (${branchId}::int, ${auth.id}, ${float}) returning *`;
      await audit(req, 'cash.shift.open', { actor: auth.id, entity: 'cash_shift', entityId: row.id, meta: { float } });
      return json({ shift: row }, 201);
    }
    const shiftCloseMatch = path.match(/^\/cash\/shift\/(\d+)\/close$/);
    if (shiftCloseMatch && method === 'POST') {
      const id = Number(shiftCloseMatch[1]);
      const [shift] = await db()`select * from cash_shifts where id = ${id}`;
      if (!shift) return json({ error: 'الوردية غير موجودة' }, 404);
      if (shift.closed_at) return json({ error: 'الوردية مقفولة بالفعل' }, 400);
      const [cash] = await db()`select coalesce(sum(p.amount), 0) as taken
        from payments p where p.method = 'cash' and p.status = 'captured' and p.created_at >= ${shift.opened_at}`;
      const refundRows = await db()`select coalesce(sum(r.amount), 0) as out
        from refunds r where r.method = 'cash' and r.created_at >= ${shift.opened_at}`.catch(() => [{ out: 0 }]);
      const out = Number((refundRows[0] || { out: 0 }).out);
      const expected = Math.round((Number(shift.opening_float) + Number(cash.taken) - out) * 100) / 100;
      const counted = Math.max(0, num(body.counted_cash, 0));
      const difference = Math.round((counted - expected) * 100) / 100;
      const [row] = await db()`update cash_shifts set closed_at = now(), closed_by = ${auth.id},
          counted_cash = ${counted}, expected_cash = ${expected}, difference = ${difference},
          notes = ${body.notes ? String(body.notes).slice(0, 300) : null}
        where id = ${id} returning *`;
      await audit(req, 'cash.shift.close', { actor: auth.id, entity: 'cash_shift', entityId: id, meta: { expected, counted, difference } });
      return json({ shift: row, expected, counted, difference });
    }

    if (path === '/finance/cash-flow' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select je.entry_date as day, je.source,
          coalesce(sum(jl.debit), 0) as inn, coalesce(sum(jl.credit), 0) as out
        from journal_lines jl
        join journal_entries je on je.id = jl.entry_id
        join accounts a on a.code = jl.account_code
        where a.is_cash
          and (${from}::date is null or je.entry_date >= ${from}::date)
          and (${to}::date is null or je.entry_date <= ${to}::date)
        group by je.entry_date, je.source order by je.entry_date desc`;
      const totals = rows.reduce((s, r) => ({ inn: s.inn + Number(r.inn), out: s.out + Number(r.out) }), { inn: 0, out: 0 });
      return json({ rows, totals: { ...totals, net: Math.round((totals.inn - totals.out) * 100) / 100 } });
    }

    if (path === '/finance/expense-categories' && method === 'GET') {
      const rows = await db()`select ec.*, (select count(*)::int from expenses e where e.category = ec.name) as used
        from expense_categories ec order by ec.id`;
      return json({ categories: rows });
    }

    if (path === '/finance/expense-categories' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم التصنيف مطلوب' }, 400);
      const account = String(body.account_code || '6700');
      const [row] = await db()`insert into expense_categories (name, account_code) values (${name.slice(0, 60)}, ${account})
        on conflict (name) do update set account_code = excluded.account_code returning *`;
      return json({ category: row }, 201);
    }

    if (path === '/finance/expenses' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const rows = await db()`select e.*, b.name as branch_name, a.name as account_name
        from expenses e
        left join branches b on b.id = e.branch_id left join accounts a on a.code = e.account_code
        where (${from}::date is null or (e.spent_at at time zone ${TZ})::date >= ${from}::date)
          and (${to}::date is null or (e.spent_at at time zone ${TZ})::date <= ${to}::date)
        order by e.spent_at desc limit 300`;
      const [tot] = await db()`select coalesce(sum(amount), 0) as total, count(*)::int as n from expenses e
        where (${from}::date is null or (e.spent_at at time zone ${TZ})::date >= ${from}::date)
          and (${to}::date is null or (e.spent_at at time zone ${TZ})::date <= ${to}::date)`;
      return json({ expenses: rows, total: tot.total, count: tot.n });
    }

    if (path === '/finance/expenses' && method === 'POST') {
      const amount = num(body.amount);
      if (amount <= 0) return json({ error: 'المبلغ مطلوب' }, 400);
      const category = String(body.category || 'أخرى').trim();
      const [cat] = await db()`select account_code from expense_categories where name = ${category} limit 1`;
      const account = cat?.account_code || '6700';
      const method = body.method === 'bank' ? 'bank' : 'cash';
      const spentAt = /^\d{4}-\d{2}-\d{2}$/.test(String(body.spent_at || '')) ? String(body.spent_at) : null;
      const [row] = await db()`insert into expenses (branch_id, category, amount, note, spent_at, created_by, account_code, method)
        values (coalesce(${num(body.branch_id) || null}::int, (select id from branches order by id limit 1)),
                ${category.slice(0, 60)}, ${amount}, ${body.note || null},
                coalesce(${spentAt}::date, (now() at time zone ${TZ})::date), ${await userIdOf(auth)}, ${account}, ${method})
        returning *`;
      const entryId = await postExpenseRow(row.id);
      await audit(req, 'finance.expense.create', { actor: auth.id, entity: 'expense', entityId: row.id, meta: { amount, category } });
      return json({ expense: { ...row, journal_entry_id: entryId } }, 201);
    }

    if (path === '/finance/receivable' && method === 'GET') {
      const rows = await db()`select o.id, o.code, o.customer_name, o.customer_phone, o.total, o.status, o.created_at,
          (select count(*)::int from order_items oi where oi.order_id = o.id) as items
        from orders o where o.status in ('open', 'preparing', 'ready', 'served') and o.deleted_at is null
        order by o.created_at limit 200`;
      const [tot] = await db()`select coalesce(sum(total), 0) as total from orders
        where status in ('open', 'preparing', 'ready', 'served') and deleted_at is null`;
      return json({ orders: rows, total: tot.total });
    }

    if (path === '/finance/payable' && method === 'GET') {
      const rows = await db()`select si.*, s.name as supplier,
          coalesce((select sum(sp.amount) from supplier_payments sp where sp.invoice_id = si.id), 0) as paid
        from supplier_invoices si left join suppliers s on s.id = si.supplier_id
        where si.status <> 'paid' order by si.due_on nulls last, si.id desc limit 200`;
      const open = rows.map((r) => ({ ...r, remaining: Math.round((Number(r.total) - Number(r.paid)) * 100) / 100 }));
      return json({ invoices: open, total: Math.round(open.reduce((s, r) => s + r.remaining, 0) * 100) / 100 });
    }

    if (path === '/finance/summary' && method === 'GET') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null;
      const [range] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 29) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const [cash] = await db()`select coalesce(sum(jl.debit), 0) - coalesce(sum(jl.credit), 0) as balance
        from journal_lines jl join accounts a on a.code = jl.account_code
        join journal_entries je on je.id = jl.entry_id
        where a.is_cash and je.entry_date <= ${range.d2}::date`;
      const [rev] = await db()`select coalesce(sum(o.total), 0) as revenue, count(*)::int as orders
        from orders o where o.status = 'paid'
          and (o.paid_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date`;
      const [exp] = await db()`select coalesce(sum(amount), 0) as total from expenses
        where (spent_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date`;
      const [entries] = await db()`select count(*)::int as n from journal_entries
        where entry_date between ${range.d1}::date and ${range.d2}::date`;
      return json({ from: range.d1, to: range.d2, cash: Math.round(Number(cash.balance) * 100) / 100,
        revenue: Math.round(Number(rev.revenue) * 100) / 100, orders: rev.orders,
        expenses: Math.round(Number(exp.total) * 100) / 100, entries: entries.n });
    }

    if (path === '/finance/post-all' && method === 'POST') {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from || '')) ? String(body.from) : null;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.to || '')) ? String(body.to) : null;
      const [range] = await db()`select coalesce(${from}::date, (now() at time zone ${TZ})::date - 365) as d1,
          coalesce(${to}::date, (now() at time zone ${TZ})::date) as d2`;
      const orders = await db()`select id from orders where status = 'paid'
        and (paid_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date`;
      let sales = 0;
      for (const o of orders) if (await postSale(o.id)) sales += 1;
      const purchases = await db()`select id from purchase_orders where status = 'received'
        and coalesce((received_at at time zone ${TZ})::date, (ordered_at at time zone ${TZ})::date) between ${range.d1}::date and ${range.d2}::date`;
      let buys = 0;
      for (const p of purchases) if (await postPurchaseOrder(p.id)) buys += 1;
      const payments = await db()`select id from supplier_payments
        where paid_on between ${range.d1}::date and ${range.d2}::date`;
      let pays = 0;
      for (const p of payments) if (await postSupplierPayment(p.id)) pays += 1;
      const runs = await db()`select id from payroll_runs where status = 'paid'
        and period_end between ${range.d1}::date and ${range.d2}::date`;
      let payroll = 0;
      for (const r of runs) if (await postPayrollRun(r.id)) payroll += 1;
      const exp = await db()`select id from expenses
        where (spent_at at time zone ${TZ})::date between ${range.d1}::date and ${range.d2}::date`;
      let expenses = 0;
      for (const e of exp) if (await postExpenseRow(e.id)) expenses += 1;
      await audit(req, 'finance.post', { actor: auth.id, entity: 'journal', meta: { sales, buys, pays, payroll, expenses } });
      return json({ posted: { sales, purchases: buys, supplier_payments: pays, payroll, expenses }, from: range.d1, to: range.d2 });
    }

    if (path === '/staff' && method === 'GET') {
      const rows = await db()`select id, name, role, active, created_at from staff order by id`;
      return json({ staff: rows });
    }
    if (path === '/staff' && method === 'POST') {
      const name = String(body.name || '').trim();
      const pin = String(body.pin || '').trim();
      if (!name || pin.length < 4) return json({ error: 'الاسم ورمز من ٤ أرقام مطلوبان' }, 400);
      if (!/^[0-9]{4,8}$/.test(pin)) return json({ error: 'رمز من ٤ إلى ٨ أرقام' }, 400);
      const [row] = await db()`insert into staff (name, role, pin_hash) values (${name}, ${['manager', 'cashier', 'waiter', 'kitchen', 'accountant', 'driver'].includes(body.role) ? body.role : 'cashier'}, ${hashPin(pin)}) returning id, name, role, active`;
      return json({ staff: row }, 201);
    }
    const staffMatch = path.match(/^\/staff\/(\d+)$/);
    if (staffMatch) {
      const id = Number(staffMatch[1]);
      if (method === 'PATCH') {
        const [row] = await db()`update staff set
            name = coalesce(${body.name ?? null}, name),
            pin_hash = coalesce(${body.pin ? hashPin(String(body.pin)) : null}, pin_hash),
            role = coalesce(${body.role ?? null}, role),
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} returning id, name, role, active`;
        return row ? json({ staff: row }) : json({ error: 'الموظف غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update staff set active = false where id = ${id}`;
        return json({ ok: true });
      }
    }

    if (path === '/settings' && method === 'GET') return json({ settings: await getSettings() });
    if (path === '/settings' && method === 'PATCH') {
      for (const [k, v] of Object.entries(body || {})) {
        await db()`insert into settings (key, value) values (${k}, ${String(v)})
          on conflict (key) do update set value = excluded.value`;
      }
      return json({ settings: await getSettings() });
    }

    // ---------- super admin / platform management (section 23) ----------
    if (path === '/platform/overview' && method === 'GET') {
      const [orgs, branches, users, orders, customers, sub, flags, health] = await Promise.all([
        db()`select count(*)::int as n from orgs where deleted_at is null`,
        db()`select count(*)::int as n, count(*) filter (where active)::int as active from branches where deleted_at is null`,
        db()`select count(*)::int as n from users where deleted_at is null`,
        db()`select count(*)::int as n, coalesce(sum(total), 0) as revenue from orders where status = 'paid'`,
        db()`select count(*)::int as n from customers where deleted_at is null`,
        db()`select s.*, p.name as plan_name, p.key as plan_key, p.price_monthly from subscriptions s
            left join plans p on p.id = s.plan_id order by s.created_at desc limit 1`,
        db()`select key, enabled from feature_flags order by key`,
        db()`select count(*)::int as events, count(*) filter (where status >= 400)::int as errors
            from api_events where created_at > now() - interval '24 hours'`,
      ]);
      return json({
        orgs: orgs[0], branches: branches[0], users: users[0], orders: orders[0], customers: customers[0],
        subscription: sub[0] || null, flags, api_24h: health[0],
      });
    }

    if (path === '/platform/accounts' && method === 'GET') {
      const rows = await db()`select o.*,
          (select count(*)::int from branches b where b.org_id = o.id and b.deleted_at is null) as branches,
          (select count(*)::int from users u where u.org_id = o.id and u.deleted_at is null) as users,
          (select count(*)::int from orders od join branches b2 on b2.id = od.branch_id where b2.org_id = o.id) as orders,
          (select s.status from subscriptions s where s.org_id = o.id order by s.created_at desc limit 1) as subscription_status,
          (select p.name from subscriptions s join plans p on p.id = s.plan_id where s.org_id = o.id order by s.created_at desc limit 1) as plan_name
        from orgs o where o.deleted_at is null order by o.id`;
      return json({ accounts: rows });
    }

    const accountMatch = path.match(/^\/platform\/accounts\/(\d+)$/);
    if (accountMatch && method === 'PATCH') {
      const id = Number(accountMatch[1]);
      const [row] = await db()`update orgs set
          name = coalesce(${body.name ? String(body.name).slice(0, 120) : null}, name),
          currency = coalesce(${body.currency || null}, currency),
          timezone = coalesce(${body.timezone || null}, timezone),
          updated_at = now()
        where id = ${id} returning *`;
      if (!row) return json({ error: 'الحساب غير موجود' }, 404);
      if (body.suspended !== undefined) {
        await db()`update branches set active = ${!body.suspended} where org_id = ${id}`;
        await db()`update subscriptions set status = ${body.suspended ? 'suspended' : 'active'} where org_id = ${id}`;
      }
      await audit(req, 'platform.account.update', { actor: auth.id, entity: 'org', entityId: id });
      return json({ account: row });
    }

    if (path === '/platform/plans' && method === 'GET') {
      const rows = await db()`select p.*, (select count(*)::int from subscriptions s where s.plan_id = p.id) as subscribers
        from plans p order by p.price_monthly`;
      return json({ plans: rows });
    }

    if (path === '/platform/plans' && method === 'POST') {
      const key = String(body.key || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      if (!/^[a-z0-9-]{2,20}$/.test(key) || name.length < 2) return json({ error: 'الكود والاسم مطلوبان' }, 400);
      const [row] = await db()`insert into plans (key, name, price_monthly, max_branches, max_users, features)
        values (${key}, ${name.slice(0, 60)}, ${num(body.price_monthly)}, ${num(body.max_branches, 1)}, ${num(body.max_users, 5)},
          ${JSON.stringify(body.features || {})}::jsonb)
        on conflict (key) do update set name = excluded.name, price_monthly = excluded.price_monthly,
          max_branches = excluded.max_branches, max_users = excluded.max_users, features = excluded.features
        returning *`;
      await audit(req, 'platform.plan.save', { actor: auth.id, entity: 'plan', entityId: row.id });
      return json({ plan: row }, 201);
    }

    if (path === '/platform/subscription' && method === 'GET') {
      const rows = await db()`select s.*, p.name as plan_name, p.key as plan_key, o.name as org_name
        from subscriptions s left join plans p on p.id = s.plan_id left join orgs o on o.id = s.org_id
        order by s.created_at desc limit 20`;
      return json({ subscriptions: rows });
    }

    if (path === '/platform/subscription' && method === 'POST') {
      const planId = num(body.plan_id);
      const status = ['trialing', 'active', 'past_due', 'suspended', 'cancelled'].includes(body.status) ? body.status : 'active';
      const [org] = await db()`select id from orgs where deleted_at is null order by id limit 1`;
      const targetOrg = num(body.org_id) || (org ? org.id : null);
      if (!targetOrg || !planId) return json({ error: 'اختر الحساب والخطة' }, 400);
      const [row] = await db()`insert into subscriptions (org_id, plan_id, status, renews_at, note)
        values (${targetOrg}, ${planId}, ${status}, ${body.renews_at || null}::date, ${body.note || null}) returning *`;
      await audit(req, 'platform.subscription.create', { actor: auth.id, entity: 'subscription', entityId: row.id });
      return json({ subscription: row }, 201);
    }

    if (path === '/platform/users' && method === 'GET') {
      const rows = await db()`select s.id, s.name, s.role, s.active, s.created_at, s.last_login_at,
          (select u.branch_id from users u where u.name = s.name limit 1) as branch_id,
          (select b.name from users u join branches b on b.id = u.branch_id where u.name = s.name limit 1) as branch_name
        from staff s order by s.id`;
      return json({ users: rows, roles: Object.keys(ROLE_PERMISSIONS) });
    }

    if (path === '/platform/users' && method === 'POST') {
      const name = String(body.name || '').trim();
      const pin = String(body.pin || '').trim();
      const role = Object.keys(ROLE_PERMISSIONS).includes(body.role) ? body.role : 'cashier';
      if (name.length < 2) return json({ error: 'الاسم مطلوب' }, 400);
      if (!/^\d{4,8}$/.test(pin)) return json({ error: 'الرقم السري ٤ إلى ٨ أرقام' }, 400);
      const [dup] = await db()`select id from staff where name = ${name} and active = true`;
      if (dup) return json({ error: 'يوجد حساب نشط بنفس الاسم' }, 409);
      const [row] = await db()`insert into staff (name, role, pin_hash, active)
        values (${name.slice(0, 80)}, ${role}, ${hashPin(pin)}, true) returning id, name, role, active`;
      // Keep the mirrored users row in step so branch assignment keeps working.
      const [org] = await db()`select id from orgs where deleted_at is null order by id limit 1`;
      await db()`insert into users (org_id, branch_id, name, pin_hash, role, status)
        values (${org ? org.id : 1}, ${num(body.branch_id) || null}::int, ${name.slice(0, 80)}, ${hashPin(pin)}, ${role}, 'active')
        on conflict do nothing`;
      await audit(req, 'platform.user.create', { actor: auth.id, entity: 'staff', entityId: row.id, meta: { role } });
      return json({ user: row }, 201);
    }

    const puserMatch = path.match(/^\/platform\/users\/(\d+)$/);
    if (puserMatch && method === 'PATCH') {
      const id = Number(puserMatch[1]);
      if (body.role && !Object.keys(ROLE_PERMISSIONS).includes(body.role)) return json({ error: 'الدور غير معروف' }, 400);
      if (body.pin && !/^\d{4,8}$/.test(String(body.pin))) return json({ error: 'الرقم السري ٤ إلى ٨ أرقام' }, 400);
      const [before] = await db()`select id, name from staff where id = ${id}`;
      if (!before) return json({ error: 'المستخدم غير موجود' }, 404);
      if (id === auth.id && body.active === false) return json({ error: 'لا يمكنك إيقاف حسابك أنت' }, 400);
      const [row] = await db()`update staff set
          name = coalesce(${body.name ? String(body.name).slice(0, 80) : null}, name),
          role = coalesce(${body.role || null}, role),
          active = coalesce(${body.active === undefined ? null : !!body.active}, active),
          pin_hash = coalesce(${body.pin ? hashPin(String(body.pin)) : null}, pin_hash)
        where id = ${id} returning id, name, role, active`;
      await db()`update users set role = ${row.role}, status = ${row.active ? 'active' : 'suspended'},
          name = ${row.name}, branch_id = coalesce(${body.branch_id !== undefined ? (num(body.branch_id) || null) : null}::int, branch_id)
        where name = ${before.name}`;
      await audit(req, 'platform.user.update', { actor: auth.id, entity: 'staff', entityId: id, meta: { role: row.role, active: row.active, pin_reset: !!body.pin } });
      return json({ user: row });
    }

    if (path === '/platform/roles' && method === 'GET') {
      const overrides = await db()`select role, permission, allowed from role_permission_overrides`;
      const all = new Set();
      for (const perms of Object.values(ROLE_PERMISSIONS)) for (const p of perms) all.add(p);
      return json({
        permissions: [...all].sort(),
        roles: Object.keys(ROLE_PERMISSIONS).map((role) => ({
          role,
          base: ROLE_PERMISSIONS[role],
          overrides: overrides.filter((o) => o.role === role),
          effective: permissionsOf(role),
        })),
      });
    }

    const roleMatch = path.match(/^\/platform\/roles\/([a-z_]+)$/);
    if (roleMatch && method === 'PUT') {
      const role = roleMatch[1];
      if (!ROLE_PERMISSIONS[role]) return json({ error: 'الدور غير معروف' }, 400);
      const perms = Array.isArray(body.permissions) ? body.permissions.filter((p) => typeof p === 'string').slice(0, 200) : [];
      await db()`delete from role_permission_overrides where role = ${role}`;
      for (const p of perms) {
        await db()`insert into role_permission_overrides (role, permission, allowed) values (${role}, ${p}, true)
          on conflict (role, permission) do update set allowed = true`;
      }
      // Everything the base role had but the manager removed becomes an explicit deny.
      const keep = new Set(perms);
      for (const p of ROLE_PERMISSIONS[role]) {
        if (!keep.has(p)) await db()`insert into role_permission_overrides (role, permission, allowed) values (${role}, ${p}, false)
          on conflict (role, permission) do update set allowed = false`;
      }
      await loadPermOverrides();
      await audit(req, 'platform.role.update', { actor: auth.id, entity: 'role', entityId: role, meta: { permissions: perms } });
      return json({ role, effective: permissionsOf(role) });
    }

    if (path === '/platform/flags' && method === 'GET') {
      const rows = await db()`select key, enabled, description, updated_at from feature_flags order by key`;
      return json({ flags: rows });
    }

    const flagMatch = path.match(/^\/platform\/flags\/([a-zA-Z0-9_.]+)$/);
    if (flagMatch && method === 'PUT') {
      const key = flagMatch[1];
      const [row] = await db()`insert into feature_flags (key, enabled, description) values (${key}, ${!!body.enabled}, ${body.description || null})
        on conflict (key) do update set enabled = excluded.enabled, updated_at = now() returning *`;
      await audit(req, 'platform.flag.update', { actor: auth.id, entity: 'flag', entityId: key, meta: { enabled: !!body.enabled } });
      return json({ flag: row });
    }

    if (path === '/platform/settings' && method === 'GET') {
      const rows = await db()`select key, value from settings where key like 'platform.%' order by key`;
      return json({ settings: rows });
    }
    if (path === '/platform/settings' && method === 'PUT') {
      const entries = body.settings && typeof body.settings === 'object' ? Object.entries(body.settings) : [];
      for (const [k, v] of entries.slice(0, 40)) {
        if (!k.startsWith('platform.')) continue;
        await db()`insert into settings (key, value) values (${k}, ${String(v)}) on conflict (key) do update set value = excluded.value`;
      }
      const rows = await db()`select key, value from settings where key like 'platform.%' order by key`;
      await audit(req, 'platform.settings.update', { actor: auth.id, entity: 'settings', meta: { count: entries.length } });
      return json({ settings: rows });
    }

    if (path === '/platform/audit' && method === 'GET') {
      const limit = Math.min(200, Math.max(1, num(url.searchParams.get('limit'), 50)));
      const action = String(url.searchParams.get('action') || '').trim();
      const rows = action
        ? await db()`select a.id, a.action, a.entity, a.entity_id, a.ip, a.created_at, u.name as actor
            from audit_logs a left join users u on u.id = a.actor_user_id
            where a.action ilike ${'%' + action + '%'} order by a.id desc limit ${limit}`
        : await db()`select a.id, a.action, a.entity, a.entity_id, a.ip, a.created_at, u.name as actor
            from audit_logs a left join users u on u.id = a.actor_user_id order by a.id desc limit ${limit}`;
      const actions = await db()`select action, count(*)::int as n from audit_logs group by 1 order by n desc limit 20`;
      return json({ logs: rows, actions });
    }

    if (path === '/platform/health' && method === 'GET') {
      const t0 = Date.now();
      const [ping] = await db()`select now() as now`;
      const latency = Date.now() - t0;
      const [counts] = await db()`select
          (select count(*)::int from orders)::int as orders,
          (select count(*)::int from order_items) as items,
          (select count(*)::int from menu_items where deleted_at is null) as menu_items,
          (select count(*)::int from ingredients) as ingredients,
          (select count(*)::int from users where deleted_at is null) as users,
          (select count(*)::int from audit_logs) as audit_rows`;
      const [size] = await db()`select pg_size_pretty(pg_database_size(current_database())) as size`;
      const [snap] = await db()`select taken_at, note from system_snapshots where kind = 'backup' order by taken_at desc limit 1`;
      return json({
        ok: true, db_time: ping.now, latency_ms: latency, database_size: size ? size.size : null,
        counts, last_backup: snap || null, node: process.version,
        region: process.env.VERCEL_REGION || null, commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
        checked_at: new Date().toISOString(),
      });
    }

    if (path === '/platform/api' && method === 'GET') {
      const [totals] = await db()`select count(*)::int as calls, count(*) filter (where status >= 400)::int as errors,
          coalesce(round(avg(ms)), 0)::int as avg_ms,
          coalesce(percentile_disc(0.95) within group (order by ms), 0)::int as p95_ms
        from api_events where created_at > now() - interval '24 hours'`;
      const byPath = await db()`select path, method, count(*)::int as calls,
          count(*) filter (where status >= 400)::int as errors, coalesce(round(avg(ms)), 0)::int as avg_ms
        from api_events where created_at > now() - interval '24 hours'
        group by 1, 2 order by calls desc limit 15`;
      const recentErrors = await db()`select path, method, status, ms, created_at from api_events
        where status >= 400 order by created_at desc limit 15`;
      return json({ totals, by_path: byPath, recent_errors: recentErrors });
    }

    if (path === '/platform/backups' && method === 'GET') {
      const rows = await db()`select id, kind, taken_at, note, payload from system_snapshots order by taken_at desc limit 20`;
      return json({ snapshots: rows,
        note: 'قاعدة البيانات على Neon وتعمل بنسخ احتياطي مستمر (point-in-time). اللقطات هنا سجلّ منطقي لأعداد البيانات وقت اللقطة، وليست ملف نسخة كامل.' });
    }

    if (path === '/platform/backups' && method === 'POST') {
      const [counts] = await db()`select
          (select count(*)::int from orders) as orders,
          (select count(*)::int from order_items) as items,
          (select count(*)::int from customers) as customers,
          (select count(*)::int from journal_entries) as journal_entries,
          (select pg_size_pretty(pg_database_size(current_database()))) as size`;
      const [row] = await db()`insert into system_snapshots (kind, note, payload)
        values ('backup', ${body.note || 'لقطة يدوية'}, ${JSON.stringify(counts)}::jsonb) returning *`;
      await audit(req, 'platform.backup.snapshot', { actor: auth.id, entity: 'snapshot', entityId: row.id });
      return json({ snapshot: row }, 201);
    }

    if (path === '/platform/integrations' && method === 'GET') {
      const has = (...keys) => keys.some((k) => !!process.env[k]);
      const rows = [
        { key: 'database', name: 'قاعدة البيانات (Neon)', connected: has('TAWLA_DATABASE_URL', 'DATABASE_URL'), note: 'Postgres' },
        { key: 'email', name: 'البريد (مزود إرسال)', connected: has('RESEND_API_KEY', 'SMTP_URL', 'SENDGRID_API_KEY'), note: 'بدون مزود: الحملات تُسجّل ولا تُرسل' },
        { key: 'sms', name: 'الرسائل النصية', connected: has('SMS_API_KEY', 'TWILIO_ACCOUNT_SID'), note: 'بدون مزود: الرسائل تُسجّل ولا تُرسل' },
        { key: 'push', name: 'إشعارات التطبيق', connected: has('FCM_SERVER_KEY', 'VAPID_PUBLIC_KEY'), note: 'بدون مزود: الإشعارات داخل التطبيق فقط' },
        { key: 'payments', name: 'بوابة الدفع الأونلاين', connected: has('PAYMOB_API_KEY', 'STRIPE_SECRET_KEY'), note: 'الدفع حالياً كاش/بطاقة على الكاشير' },
        { key: 'whatsapp', name: 'واتساب أعمال', connected: has('WHATSAPP_TOKEN', 'META_WA_TOKEN'), note: 'غير متصل' },
      ];
      return json({ integrations: rows, checked_at: new Date().toISOString() });
    }

    // ---------- multi-branch management (section 22) ----------
    if (path === '/branches' && method === 'GET') {
      const rows = await db()`select b.*,
          (select count(*)::int from orders o where o.branch_id = b.id and o.status = 'paid' and o.paid_at > now() - interval '30 days') as orders_30d,
          (select coalesce(sum(o.total), 0) from orders o where o.branch_id = b.id and o.status = 'paid' and o.paid_at > now() - interval '30 days') as revenue_30d,
          (select count(*)::int from users u where u.branch_id = b.id and u.deleted_at is null) as users_count,
          (select count(*)::int from employees e where e.branch_id = b.id and e.deleted_at is null) as staff_count,
          (select count(*)::int from branch_menu_items m where m.branch_id = b.id) as menu_overrides,
          (select coalesce(sum(bs.qty * i.cost_per_unit), 0) from branch_stock bs join ingredients i on i.id = bs.ingredient_id where bs.branch_id = b.id) as stock_value,
          (select count(*)::int from branch_stock bs join ingredients i on i.id = bs.ingredient_id where bs.branch_id = b.id and bs.qty <= i.low_threshold) as low_stock
        from branches b where b.deleted_at is null order by b.id`;
      const my = await myBranchId(auth);
      return json({ branches: rows, my_branch_id: my });
    }

    if (path === '/branches' && method === 'POST') {
      const name = String(body.name || '').trim();
      const code = String(body.code || '').trim().toUpperCase();
      if (name.length < 2) return json({ error: 'اسم الفرع مطلوب' }, 400);
      if (!/^[A-Z0-9-]{2,20}$/.test(code)) return json({ error: 'كود الفرع بحروف إنجليزية وأرقام فقط' }, 400);
      const [dup] = await db()`select id from branches where code = ${code} and deleted_at is null`;
      if (dup) return json({ error: 'الكود مستخدم في فرع آخر' }, 409);
      const [org] = await db()`select org_id from branches order by id limit 1`;
      const [row] = await db()`insert into branches (org_id, name, code, phone, address, city, timezone, tax_rate, service_rate, active)
        values (${org ? org.org_id : 1}, ${name.slice(0, 120)}, ${code}, ${body.phone || null}, ${body.address || null},
          ${body.city || null}, ${body.timezone || TZ}, ${num(body.tax_rate, 14)}, ${num(body.service_rate, 12)}, true)
        returning *`;
      // A new branch starts with the menu available at standard prices and the main branch's hours.
      await db()`insert into branch_menu_items (branch_id, item_id, available, price_override)
        select ${row.id}, mi.id, true, null from menu_items mi where mi.deleted_at is null
        on conflict do nothing`;
      await db()`insert into branch_hours (branch_id, dow, opens, closes, closed)
        select ${row.id}, g, h.opens, h.closes, h.closed
        from generate_series(0, 6) g
        left join (select dow, opens, closes, closed from branch_hours where branch_id = (select id from branches order by id limit 1)) h on h.dow = g
        on conflict do nothing`;
      await audit(req, 'branch.create', { actor: auth.id, entity: 'branch', entityId: row.id, meta: { code } });
      return json({ branch: row }, 201);
    }

    if (path === '/branches/compare' && method === 'GET') {
      const days = Math.min(365, Math.max(1, num(url.searchParams.get('days'), 30)));
      const rows = await db()`select b.id, b.name, b.code,
          count(o.id)::int as orders,
          coalesce(sum(o.total), 0) as revenue,
          coalesce(avg(o.total), 0) as avg_ticket,
          coalesce(sum(o.discount), 0) as discounts,
          (select coalesce(sum(bs.qty * i.cost_per_unit), 0) from branch_stock bs join ingredients i on i.id = bs.ingredient_id where bs.branch_id = b.id) as stock_value
        from branches b
        left join orders o on o.branch_id = b.id and o.status = 'paid' and o.paid_at > now() - (${days} || ' days')::interval
        where b.deleted_at is null group by 1, 2, 3 order by revenue desc`;
      const total = rows.reduce((s, r) => s + Number(r.revenue), 0);
      return json({ days, branches: rows.map((r) => ({ ...r,
        share: total > 0 ? Math.round((Number(r.revenue) / total) * 1000) / 10 : 0 })),
        total_revenue: Math.round(total * 100) / 100 });
    }

    const branchMatch = path.match(/^\/branches\/(\d+)(\/[a-z-]+)?(\/\d+)?$/);
    if (branchMatch) {
      const id = Number(branchMatch[1]);
      const sub = branchMatch[2] || '';
      const subId = branchMatch[3] ? Number(branchMatch[3].slice(1)) : null;
      const [branch] = await db()`select * from branches where id = ${id} and deleted_at is null`;
      if (!branch) return json({ error: 'الفرع غير موجود' }, 404);

      if (!sub && method === 'GET') {
        const [hours, managers, zones, staff, stock, menu] = await Promise.all([
          db()`select dow, opens, closes, closed from branch_hours where branch_id = ${id} order by dow`,
          db()`select u.id, u.name, u.phone, u.role from users u where u.branch_id = ${id} and u.deleted_at is null order by u.id`,
          db()`select id, name, fee, min_order, eta_min, active from delivery_zones where branch_id = ${id} order by id`,
          db()`select e.id, e.full_name, e.position, e.status from employees e where e.branch_id = ${id} and e.deleted_at is null order by e.id`,
          db()`select i.id, i.name, i.unit, bs.qty, i.low_threshold from branch_stock bs join ingredients i on i.id = bs.ingredient_id
              where bs.branch_id = ${id} order by i.name`,
          db()`select m.item_id, m.available, m.price_override, mi.name, mi.price
              from branch_menu_items m join menu_items mi on mi.id = m.item_id
              where m.branch_id = ${id} and (m.available = false or m.price_override is not null) order by mi.name`,
        ]);
        return json({ branch, hours, managers, zones, staff, stock, menu_overrides: menu });
      }

      if (!sub && method === 'PATCH') {
        const [row] = await db()`update branches set
            name = coalesce(${body.name ? String(body.name).slice(0, 120) : null}, name),
            phone = coalesce(${body.phone ?? null}, phone),
            address = coalesce(${body.address ?? null}, address),
            city = coalesce(${body.city ?? null}, city),
            timezone = coalesce(${body.timezone || null}, timezone),
            tax_rate = coalesce(${body.tax_rate !== undefined ? num(body.tax_rate, 14) : null}, tax_rate),
            service_rate = coalesce(${body.service_rate !== undefined ? num(body.service_rate, 12) : null}, service_rate),
            active = coalesce(${body.active === undefined ? null : !!body.active}, active),
            updated_at = now()
          where id = ${id} returning *`;
        await audit(req, 'branch.update', { actor: auth.id, entity: 'branch', entityId: id });
        return json({ branch: row });
      }

      if (sub === '/hours' && method === 'PUT') {
        const rows = Array.isArray(body.hours) ? body.hours : [];
        for (const h of rows) {
          const dow = num(h.dow, -1);
          if (dow < 0 || dow > 6) continue;
          await db()`insert into branch_hours (branch_id, dow, opens, closes, closed)
            values (${id}, ${dow}, ${h.opens || null}::time, ${h.closes || null}::time, ${!!h.closed})
            on conflict (branch_id, dow) do update set opens = excluded.opens, closes = excluded.closes, closed = excluded.closed`;
        }
        const hours = await db()`select dow, opens, closes, closed from branch_hours where branch_id = ${id} order by dow`;
        await audit(req, 'branch.hours', { actor: auth.id, entity: 'branch', entityId: id });
        return json({ hours });
      }

      if (sub === '/menu' && method === 'POST') {
        const itemId = num(body.item_id);
        if (!itemId) return json({ error: 'اختر صنفاً' }, 400);
        const price = body.price_override === '' || body.price_override === null || body.price_override === undefined
          ? null : num(body.price_override);
        await db()`insert into branch_menu_items (branch_id, item_id, available, price_override)
          values (${id}, ${itemId}, ${body.available !== false}, ${price})
          on conflict (branch_id, item_id) do update set available = excluded.available,
            price_override = excluded.price_override, updated_at = now()`;
        await audit(req, 'branch.menu', { actor: auth.id, entity: 'branch', entityId: id, meta: { itemId, price } });
        return json({ ok: true });
      }

      if (sub === '/menu' && method === 'DELETE' && subId) {
        await db()`delete from branch_menu_items where branch_id = ${id} and item_id = ${subId}`;
        return json({ ok: true });
      }

      if (sub === '/managers' && method === 'POST') {
        const userId = num(body.user_id);
        const [user] = await db()`select id, role from users where id = ${userId} and deleted_at is null`;
        if (!user) return json({ error: 'المستخدم غير موجود' }, 404);
        if (user.role !== 'manager') return json({ error: 'لازم يكون المستخدم مديراً أولاً' }, 400);
        await db()`update users set branch_id = ${id} where id = ${userId}`;
        await audit(req, 'branch.manager', { actor: auth.id, entity: 'branch', entityId: id, meta: { userId } });
        return json({ ok: true });
      }

      if (sub === '/managers' && method === 'DELETE' && subId) {
        await db()`update users set branch_id = null where id = ${subId} and branch_id = ${id}`;
        return json({ ok: true });
      }
    }

    // ---------- analytics intelligence (section 20) ----------
    if (path.startsWith('/insights')) {
      const daily = await dailySales(56);
      const fc = forecastFromDaily(daily, 7);

      if (path === '/insights/forecast' && method === 'GET') {
        const horizon = Math.min(30, Math.max(1, num(url.searchParams.get('days'), 7)));
        const f = forecastFromDaily(daily, horizon);
        return json({ forecast: f, history: daily.slice(-28).map((r) => ({ day: r.day, revenue: Number(r.revenue), orders: r.orders })),
          method: 'متوسط كل يوم من أيام الأسبوع في آخر ٨ أسابيع، معدّلاً باتجاه آخر أسبوعين. المدى المتوقع = المتوسط ± الانحراف المعياري لذلك اليوم.' });
      }

      if (path === '/insights/ingredients' && method === 'GET') {
        const sales = await itemDailySales(56);
        const recipes = await db()`select item_id, ingredient_id, qty from recipes`;
        const ings = await db()`select i.id, i.name, i.unit, i.qty, i.low_threshold, i.max_qty, i.cost_per_unit,
            coalesce((select sum(bs.qty) from branch_stock bs where bs.ingredient_id = i.id), i.qty) as stock
          from ingredients i order by i.name`;
        const demand = new Map();
        for (const s of sales) {
          const perDay = Number(s.qty) / Math.max(1, Number(s.days));
          for (const r of recipes.filter((x) => Number(x.item_id) === Number(s.item_id))) {
            const need = perDay * 7 * Number(r.qty);
            demand.set(Number(r.ingredient_id), (demand.get(Number(r.ingredient_id)) || 0) + need);
          }
        }
        const rows = ings.map((i) => {
          const need7 = Math.round((demand.get(Number(i.id)) || 0) * 100) / 100;
          const perDay = need7 / 7;
          const stock = Number(i.stock);
          const cover = perDay > 0 ? Math.round((stock / perDay) * 10) / 10 : null;
          const suggest = Math.max(0, Math.ceil((need7 * 1.2 - stock) * 100) / 100);
          return { ...i, stock, demand_7d: need7, days_cover: cover, reorder_qty: suggest,
            urgent: cover !== null && cover < 3, overstock: cover !== null && cover > 21 && stock > Number(i.low_threshold || 0) * 3 };
        });
        return json({ ingredients: rows.sort((a, b) => (a.days_cover ?? 999) - (b.days_cover ?? 999)),
          to_reorder: rows.filter((r) => r.reorder_qty > 0).length,
          method: 'الطلب المتوقع لكل مادة = متوسط بيع الأصناف في آخر ٨ أسابيع × كمية الوصفة × ٧ أيام. الكمية المقترحة = الطلب × ١٫٢ − المخزون.' });
      }

      if (path === '/insights/menu' && method === 'GET') {
        const rows = await db()`select mi.id, mi.name, mi.price, c.name as category,
            coalesce(sold.qty, 0)::int as units, coalesce(sold.revenue, 0) as revenue,
            coalesce(prev.qty, 0)::int as prev_units,
            coalesce((select sum(r.qty * i.cost_per_unit) from recipes r join ingredients i on i.id = r.ingredient_id where r.item_id = mi.id), 0) as recipe_cost
          from menu_items mi left join categories c on c.id = mi.category_id
          left join (
            select oi.item_id, sum(oi.qty)::int as qty, sum(oi.qty * oi.price) as revenue
            from order_items oi join orders o on o.id = oi.order_id
            where o.status = 'paid' and o.paid_at > now() - interval '30 days' group by 1
          ) sold on sold.item_id = mi.id
          left join (
            select oi.item_id, sum(oi.qty)::int as qty
            from order_items oi join orders o on o.id = oi.order_id
            where o.status = 'paid' and o.paid_at between now() - interval '60 days' and now() - interval '30 days' group by 1
          ) prev on prev.item_id = mi.id
          where mi.active = true and mi.deleted_at is null`;
        const totalRevenue = rows.reduce((s, r) => s + Number(r.revenue), 0);
        const out = rows.map((r) => {
          const price = Number(r.price);
          const cost = Number(r.recipe_cost) || Number(0);
          const margin = price > 0 && cost > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : null;
          const trend = Number(r.prev_units) > 0 ? Math.round(((Number(r.units) - Number(r.prev_units)) / Number(r.prev_units)) * 1000) / 10 : null;
          return { ...r, cost, margin, trend, share: totalRevenue > 0 ? Math.round((Number(r.revenue) / totalRevenue) * 1000) / 10 : 0,
            no_recipe: cost <= 0 };
        });
        return json({ items: out.sort((a, b) => Number(b.revenue) - Number(a.revenue)),
          best: out.slice().sort((a, b) => Number(b.revenue) - Number(a.revenue)).slice(0, 5),
          worst: out.filter((i) => i.trend !== null && i.trend < 0).sort((a, b) => a.trend - b.trend).slice(0, 5),
          most_profitable: out.filter((i) => i.margin !== null).sort((a, b) => b.margin - a.margin).slice(0, 5),
          without_recipe: out.filter((i) => i.no_recipe).length,
          total_revenue: Math.round(totalRevenue * 100) / 100 });
      }

      if (path === '/insights/customers' && method === 'GET') {
        const [agg] = await db()`select count(*)::int as customers,
            count(*) filter (where paid_orders > 1)::int as repeat_customers,
            coalesce(avg(paid_orders), 0) as avg_orders,
            coalesce(avg(spent), 0) as avg_spend
          from (
            select c.id, count(o.id)::int as paid_orders, coalesce(sum(o.total), 0) as spent
            from customers c left join orders o on o.status = 'paid' and (o.customer_id = c.id or o.customer_phone = c.phone)
            where c.deleted_at is null group by c.id
          ) t`;
        const segments = await db()`select segment, count(*)::int as n from (
            select case
              when coalesce(o.orders, 0) = 0 then 'no_orders'
              when o.days is not null and o.days >= 60 then 'inactive'
              when o.days is not null and o.days >= 30 then 'at_risk'
              when o.spent >= 1000 or o.orders >= 3 then 'vip'
              when o.orders >= 2 then 'loyal' else 'new' end as segment
            from customers c
            left join (select customer_phone as phone, count(*)::int as orders, sum(total) as spent,
                extract(day from now() - max(created_at))::int as days
              from orders where status = 'paid' and customer_phone is not null group by 1) o on o.phone = c.phone
            where c.deleted_at is null
          ) s group by 1 order by 2 desc`;
        const top = await db()`select c.name, c.phone, count(o.id)::int as orders, coalesce(sum(o.total), 0) as spent
          from customers c join orders o on o.status = 'paid' and (o.customer_id = c.id or o.customer_phone = c.phone)
          where c.deleted_at is null group by 1, 2 order by spent desc limit 5`;
        const all = await db()`select id, name, phone from customers where deleted_at is null order by name limit 300`;
        return json({ summary: { ...agg, repeat_rate: Number(agg.customers) > 0 ? Math.round((Number(agg.repeat_customers) / Number(agg.customers)) * 1000) / 10 : 0 }, segments, top, all });
      }

      if (path === '/insights/peak-hours' && method === 'GET') {
        const hours = await db()`select extract(hour from (o.paid_at at time zone ${TZ}))::int as hour,
            count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
          from orders o where o.status = 'paid' and o.paid_at > now() - interval '56 days'
          group by 1 order by 1`;
        const byDow = await db()`select extract(dow from (o.paid_at at time zone ${TZ}))::int as dow,
            count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
          from orders o where o.status = 'paid' and o.paid_at > now() - interval '56 days'
          group by 1 order by 1`;
        const peak = hours.slice().sort((a, b) => b.orders - a.orders)[0] || null;
        return json({ hours, by_dow: byDow, peak_hour: peak,
          method: 'عدد الطلبات المدفوعة في كل ساعة خلال آخر ٨ أسابيع، بتوقيت المطعم.' });
      }

      if (path === '/insights/staffing' && method === 'GET') {
        const profile = await db()`select extract(hour from (o.paid_at at time zone ${TZ}))::int as hour, count(*)::int as orders
          from orders o where o.status = 'paid' and o.paid_at > now() - interval '56 days' group by 1`;
        const totalOrders = profile.reduce((s, r) => s + Number(r.orders), 0) || 1;
        const perHour = new Map(profile.map((r) => [Number(r.hour), Number(r.orders) / totalOrders]));
        const days = fc.days.map((d) => {
          const plan = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].map((h) => {
            const share = perHour.get(h) || 0;
            const orders = Math.round(d.orders * share);
            return { hour: h, orders, staff: Math.max(1, Math.ceil(orders / 8)) };
          });
          return { date: d.date, orders: d.orders, peak_staff: Math.max(...plan.map((p) => p.staff)), plan };
        });
        return json({ days, method: 'توزيع الطلبات المتوقعة على الساعات بنسبة كل ساعة في آخر ٨ أسابيع، وطاقم مقترح = طلب واحد لكل ٨ طلبات في الساعة.' });
      }

      if (path === '/insights/waste' && method === 'GET') {
        const sales = await itemDailySales(56);
        const recipes = await db()`select item_id, ingredient_id, qty from recipes`;
        const ings = await db()`select id, name, unit, qty, low_threshold, cost_per_unit from ingredients`;
        const slow = await db()`select mi.id, mi.name, coalesce(sum(oi.qty), 0)::int as units_30
          from menu_items mi left join order_items oi on oi.item_id = mi.id
          left join orders o on o.id = oi.order_id and o.status = 'paid' and o.paid_at > now() - interval '30 days'
          where mi.active = true and mi.deleted_at is null group by 1, 2 order by units_30 limit 5`;
        const demand = new Map();
        for (const s of sales) {
          const perDay = Number(s.qty) / Math.max(1, Number(s.days));
          for (const r of recipes.filter((x) => Number(x.item_id) === Number(s.item_id))) {
            demand.set(Number(r.ingredient_id), (demand.get(Number(r.ingredient_id)) || 0) + perDay * 7 * Number(r.qty));
          }
        }
        const over = ings.map((i) => {
          const need = demand.get(Number(i.id)) || 0;
          const qty = Number(i.qty);
          return { name: i.name, unit: i.unit, stock: qty, demand_7d: Math.round(need * 100) / 100,
            cover_days: need > 0 ? Math.round((qty / (need / 7)) * 10) / 10 : null,
            tied_value: Math.round(qty * Number(i.cost_per_unit) * 100) / 100 };
        }).filter((r) => r.cover_days === null || r.cover_days > 21).sort((a, b) => b.tied_value - a.tied_value).slice(0, 8);
        return json({ overstock: over, slow_items: slow,
          advice: 'المواد التي يغطيها المخزون أكثر من ٢١ يوماً تربط نقداً؛ قلّل الكمية القادمة أو أضفها إلى عرض. الأصناف بطيئة الحركة مرشحة لعرض أو تعديل الوصفة.' });
      }

      if (path === '/insights/recommend' && method === 'GET') {
        const customerId = num(url.searchParams.get('customer_id'));
        if (!customerId) return json({ error: 'اختر العميل' }, 400);
        const [cust] = await db()`select id, name, phone from customers where id = ${customerId}`;
        if (!cust) return json({ error: 'العميل غير موجود' }, 404);
        const mine = await db()`select oi.item_id, mi.name, sum(oi.qty)::int as qty
          from order_items oi join orders o on o.id = oi.order_id join menu_items mi on mi.id = oi.item_id
          where o.status = 'paid' and (o.customer_id = ${customerId} or (${cust.phone}::text is not null and o.customer_phone = ${cust.phone}))
          group by 1, 2 order by qty desc limit 5`;
        const popular = await db()`select oi.item_id, mi.name, sum(oi.qty)::int as qty
          from order_items oi join orders o on o.id = oi.order_id join menu_items mi on mi.id = oi.item_id
          where o.status = 'paid' and o.paid_at > now() - interval '30 days'
          group by 1, 2 order by qty desc limit 6`;
        const tried = new Set(mine.map((m) => Number(m.item_id)));
        return json({ customer: cust, favourites: mine,
          suggestions: popular.filter((p) => !tried.has(Number(p.item_id))).slice(0, 4),
          method: 'أصنافه الأكثر طلباً، ثم الأكثر مبيعاً في آخر ٣٠ يوماً مما لم يجرّبه.' });
      }

      if (path === '/insights/summary' && method === 'GET') {
        const [today] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue
          from orders where status = 'paid' and (paid_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date`;
        const [week] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue
          from orders where status = 'paid' and paid_at > now() - interval '7 days'`;
        const [prevWeek] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue
          from orders where status = 'paid' and paid_at between now() - interval '14 days' and now() - interval '7 days'`;
        const delta = Number(prevWeek.revenue) > 0
          ? Math.round(((Number(week.revenue) - Number(prevWeek.revenue)) / Number(prevWeek.revenue)) * 1000) / 10 : null;
        const [low] = await db()`select count(*)::int as n from ingredients where qty <= low_threshold`;
        const [open] = await db()`select count(*)::int as n from orders where status in ('open','preparing','ready','served')`;
        const text = [
          `إيراد الأسبوع ${Math.round(Number(week.revenue)).toLocaleString('ar-EG')} ج.م من ${week.orders} طلب`,
          delta === null ? '' : delta >= 0 ? `بزيادة ${delta}% عن الأسبوع السابق` : `بانخفاض ${Math.abs(delta)}% عن الأسبوع السابق`,
          `اليوم ${today.orders} طلب بقيمة ${Math.round(Number(today.revenue)).toLocaleString('ar-EG')} ج.م`,
          low.n ? `${low.n} مادة تحت حد التنبيه` : 'لا مواد تحت حد التنبيه',
          open.n ? `${open.n} طلب مفتوح الآن` : 'لا طلبات مفتوحة',
          `توقع الغد ${Math.round(fc.days[0].orders)} طلب وحوالي ${Math.round(fc.days[0].revenue).toLocaleString('ar-EG')} ج.م`,
        ].filter(Boolean).join(' · ');
        return json({ summary: { today, week, prev_week: prevWeek, delta, low_stock: low.n, open_orders: open.n, forecast_tomorrow: fc.days[0] }, text });
      }

      if (path === '/insights/ask' && method === 'POST') {
        const q = String(body.question || '').trim();
        if (q.length < 3) return json({ error: 'اكتب سؤالاً' }, 400);
        const answer = await answerAnalyticsQuestion(q, daily, fc);
        return json(answer);
      }

      if (path === '/insights/summaries' && method === 'GET') {
        const rows = await db()`select day, text, created_at from business_summaries order by day desc limit 14`;
        return json({ summaries: rows });
      }

      if (path === '/insights/promotion-ideas' && method === 'GET') {
        const ideas = await promotionIdeas();
        return json({ ideas, note: 'كل فكرة مبنية على أرقامك: صنف بطيء، أو مادة راكدة، أو ساعة ميتة. أنشئها بضغطة وتظهر في الكاشير والموقع.' });
      }

      if (path === '/insights/promotion-ideas' && method === 'POST') {
        const ideas = await promotionIdeas();
        const idea = ideas.find((i) => i.key === String(body.key || ''));
        if (!idea) return json({ error: 'الفكرة غير موجودة، حدّث الصفحة' }, 404);
        const [row] = await db()`insert into promotions (name, kind, scope, target_item_id, target_category_id, value,
            buy_qty, get_qty, min_order, days, start_time, end_time, starts_at, ends_at, active, priority, stackable, note, created_by)
          values (${idea.title.slice(0, 120)}, ${idea.kind}, ${idea.scope},
            ${idea.target_item_id || null}::int, ${idea.target_category_id || null}::int,
            ${idea.value}, 0, 0, 0, ${idea.days || null}::int[],
            ${idea.start_time || null}::time, ${idea.end_time || null}::time,
            now(), now() + interval '14 days', true, 0, false, ${'مقترح من تحليل البيانات: ' + idea.basis}, ${await userIdOf(auth)})
          returning *`;
        await audit(req, 'promotion.create', { actor: auth.id, entity: 'promotion', entityId: row.id, meta: { source: 'insights', key: idea.key } });
        return json({ promotion: row }, 201);
      }
    }

    return json({ error: 'المسار غير موجود', path }, 404);
  } catch (err) {
    return json({ error: 'خطأ في السيرفر', detail: String(err.message || err) }, 500);
  }
}

// ---------------------------------------------------------------- loyalty
const LOYALTY_POINT_LIFE_MONTHS = 12;
const REFERRER_POINTS = 100;
const REFERRED_POINTS = 50;

async function loyaltyTierOf(points) {
  const tiers = await db()`select key, name_ar, min_points, earn_per_egp, redeem_rate, benefits from loyalty_tiers order by sort`;
  let tier = tiers[0] || { key: 'bronze', name_ar: 'برونزي', min_points: 0, earn_per_egp: 1, redeem_rate: 0.05 };
  for (const t of tiers) if (Number(points) >= Number(t.min_points)) tier = t;
  return { tiers, tier };
}

function randomCode(prefix, len = 5) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

async function nextReferralCode() {
  for (let i = 0; i < 6; i++) {
    const code = randomCode('TWL', 5);
    const [dup] = await db()`select 1 as x from loyalty_accounts where referral_code = ${code}`;
    if (!dup) return code;
  }
  return randomCode('TWL' + Date.now().toString(36).toUpperCase().slice(-3), 3);
}

async function nextPromoCode() {
  for (let i = 0; i < 6; i++) {
    const code = randomCode('TW', 6);
    const [dup] = await db()`select 1 as x from coupons where upper(code) = ${code}`;
    if (!dup) return code;
  }
  return randomCode('TW' + Date.now().toString(36).toUpperCase().slice(-4), 3);
}

async function nextGiftCode() {
  for (let i = 0; i < 6; i++) {
    const code = randomCode('GIFT-', 8);
    const [dup] = await db()`select 1 as x from gift_cards where code = ${code}`;
    if (!dup) return code;
  }
  return randomCode('GIFT-' + Date.now().toString(36).toUpperCase().slice(-6), 3);
}

async function ensureLoyaltyAccount(customerId) {
  let [acc] = await db()`select * from loyalty_accounts where customer_id = ${customerId}`;
  if (!acc) {
    const code = await nextReferralCode();
    [acc] = await db()`insert into loyalty_accounts (customer_id, points, tier, lifetime_points, referral_code)
      values (${customerId}, 0, 'bronze', 0, ${code}) returning *`;
    await db()`insert into loyalty_transactions (account_id, delta, kind, reason, balance_after)
      values (${acc.id}, 0, 'signup', 'فتح حساب الولاء', 0)`;
  } else if (!acc.referral_code) {
    const code = await nextReferralCode();
    [acc] = await db()`update loyalty_accounts set referral_code = ${code} where id = ${acc.id} returning *`;
  }
  return acc;
}

async function addLoyaltyPoints(accountId, delta, kind, { reason = null, orderId = null, note = null, createdBy = null, expiresAt = null } = {}) {
  const [acc] = await db()`select * from loyalty_accounts where id = ${accountId}`;
  if (!acc) return null;
  const balance = Math.max(0, Number(acc.points) + Number(delta));
  const lifetime = Number(delta) > 0 ? Number(acc.lifetime_points) + Number(delta) : Number(acc.lifetime_points);
  const { tier } = await loyaltyTierOf(lifetime);
  await db()`insert into loyalty_transactions (account_id, delta, kind, reason, order_id, note, expires_at, created_by, balance_after)
    values (${accountId}, ${Number(delta)}, ${kind}, ${reason}, ${orderId}::int, ${note}, ${expiresAt}::timestamptz, ${createdBy}::int, ${balance})`;
  await db()`update loyalty_accounts set points = ${balance}, lifetime_points = ${lifetime}, tier = ${tier.key}, updated_at = now()
    where id = ${accountId}`;
  return { account_id: accountId, points: balance, lifetime_points: lifetime, tier: tier.key, delta: Number(delta) };
}

/**
 * Points on a paid order: one earn row per order, at the tier's earn rate on the
 * money the customer actually paid. The first paid order of a referred customer
 * also credits both sides of the referral, once.
 */
async function awardOrderPoints(orderId) {
  const [o] = await db()`select * from orders where id = ${orderId}`;
  if (!o || o.status !== 'paid') return 0;
  let customerId = o.customer_id;
  if (!customerId && o.customer_phone) {
    const [c] = await db()`select id from customers where phone = ${o.customer_phone} limit 1`;
    if (c) {
      customerId = c.id;
      await db()`update orders set customer_id = ${customerId} where id = ${orderId}`;
    }
  }
  if (!customerId) return 0;
  const [already] = await db()`select 1 as x from loyalty_transactions t
    join loyalty_accounts a on a.id = t.account_id
    where t.order_id = ${orderId} and t.kind = 'earn'`;
  if (already) return 0;
  const acc = await ensureLoyaltyAccount(customerId);
  const { tier } = await loyaltyTierOf(acc.lifetime_points);
  const net = Math.max(0, Number(o.subtotal || 0) - Number(o.discount || 0));
  const points = Math.floor(net * Number(tier.earn_per_egp));
  const expires = new Date(Date.now() + LOYALTY_POINT_LIFE_MONTHS * 30 * 24 * 3600 * 1000);
  if (points > 0) {
    await addLoyaltyPoints(acc.id, points, 'earn', { reason: `طلب ${o.code || orderCode(orderId)}`, orderId, expiresAt: expires });
    await db()`update orders set points_earned = ${points} where id = ${orderId}`;
  }
  if (acc.referred_by) {
    const [rewarded] = await db()`select 1 as x from loyalty_transactions where account_id = ${acc.id} and kind = 'referral'`;
    if (!rewarded) {
      await addLoyaltyPoints(acc.referred_by, REFERRER_POINTS, 'referral', { reason: 'إحالة عميل جديد' });
      await addLoyaltyPoints(acc.id, REFERRED_POINTS, 'referral', { reason: 'مكافأة أول طلب بإحالة' });
    }
  }
  return points;
}

/** Coupon rules live in one place: window, caps, per-customer limit, minimum spend. */
async function validateCoupon(code, subtotal, { customerId = null, phone = null } = {}) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { valid: false, error: 'أدخل كود الخصم' };
  const [c] = await db()`select * from coupons where upper(code) = ${clean} and deleted_at is null`;
  if (!c) return { valid: false, error: 'الكود غير موجود' };
  if (!c.active) return { valid: false, error: 'الكود غير مفعّل' };
  const now = Date.now();
  if (c.starts_at && new Date(c.starts_at).getTime() > now) return { valid: false, error: 'الكود لم يبدأ بعد' };
  if (c.ends_at && new Date(c.ends_at).getTime() < now) return { valid: false, error: 'انتهت صلاحية الكود' };
  if (c.max_uses != null && Number(c.used_count) >= Number(c.max_uses)) return { valid: false, error: 'انتهى عدد مرات استخدام الكود' };
  if (Number(subtotal) < Number(c.min_order || 0)) return { valid: false, error: `أقل مبلغ لاستخدام الكود ${Number(c.min_order)}` };
  if (phone || customerId) {
    const [{ n }] = await db()`select count(*)::int as n from coupon_redemptions r
      where r.coupon_id = ${c.id}
        and ((${phone}::text is not null and r.customer_phone = ${phone})
          or (${customerId}::int is not null and r.customer_id = ${customerId}::int))`;
    if (Number(c.per_customer) > 0 && Number(n) >= Number(c.per_customer)) {
      return { valid: false, error: 'تم استخدام هذا الكود من قبل لهذا العميل' };
    }
  }
  let discount = 0;
  if (c.kind === 'percent') discount = Math.round(Number(subtotal) * (Number(c.value) / 100) * 100) / 100;
  else if (c.kind === 'fixed') discount = Math.min(Number(subtotal), Number(c.value));
  return { valid: true, coupon: c, discount };
}

async function giftCardByCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return null;
  const [g] = await db()`select * from gift_cards where upper(code) = ${clean}`;
  return g || null;
}

// ---------------------------------------------------------------- promotions
/**
 * A promotion only counts inside its own window: date range, weekday list and a
 * time-of-day range (happy hour). Times are read in the restaurant timezone.
 */
function promoInWindow(p, now = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t) => (parts.find((x) => x.type === t) || {}).value;
  const hhmm = `${get('hour')}:${get('minute')}`;
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const day = dayMap[get('weekday')];
  if (Array.isArray(p.days) && p.days.length && !p.days.includes(day)) return false;
  if (p.start_time && p.end_time) {
    const s = String(p.start_time).slice(0, 5);
    const e = String(p.end_time).slice(0, 5);
    if (s <= e) { if (!(hhmm >= s && hhmm <= e)) return false; }
    else if (!(hhmm >= s || hhmm <= e)) return false;
  }
  return true;
}

async function listActivePromotions() {
  return db()`select p.*, mi.name as item_name, c.name as category_name
    from promotions p
    left join menu_items mi on mi.id = p.target_item_id
    left join categories c on c.id = p.target_category_id
    where p.active = true and p.deleted_at is null
      and (p.starts_at is null or p.starts_at <= now())
      and (p.ends_at is null or p.ends_at >= now())
    order by p.priority desc, p.id`;
}

/**
 * Works out which promotions apply to a basket. lines carry item_id, category_id,
 * price and qty. The single best non-stackable promotion wins; stackable ones are
 * added on top of it.
 */
function computePromotions(promos, lines, subtotal, deliveryFee = 0) {
  const applicable = [];
  for (const p of promos) {
    if (!promoInWindow(p)) continue;
    if (Number(p.min_order || 0) > Number(subtotal)) continue;
    let amount = 0;
    let freeDelivery = false;
    const matching = lines.filter((l) => {
      if (p.scope === 'item') return Number(l.item_id) === Number(p.target_item_id);
      if (p.scope === 'category') return Number(l.category_id) === Number(p.target_category_id);
      return true;
    });
    const base = matching.reduce((s, l) => s + Number(l.price) * Number(l.qty), 0);
    if (p.kind === 'percent') amount = Math.round((p.scope === 'order' ? Number(subtotal) : base) * (Number(p.value) / 100) * 100) / 100;
    else if (p.kind === 'fixed') amount = Math.min(p.scope === 'order' ? Number(subtotal) : base, Number(p.value));
    else if (p.kind === 'free_delivery') { freeDelivery = true; amount = 0; }
    else if (p.kind === 'bogo') {
      const cycle = Number(p.buy_qty || 1) + Number(p.get_qty || 1);
      for (const l of matching) {
        const free = Math.floor(Number(l.qty) / cycle) * Number(p.get_qty || 1);
        amount += free * Number(l.price);
      }
      amount = Math.round(amount * 100) / 100;
    }
    if (amount > 0 || freeDelivery) applicable.push({ id: p.id, name: p.name, amount, free_delivery: freeDelivery, stackable: !!p.stackable, priority: Number(p.priority || 0) });
  }
  const stackable = applicable.filter((a) => a.stackable);
  const single = applicable.filter((a) => !a.stackable).sort((a, b) => b.amount - a.amount || b.priority - a.priority)[0] || null;
  const chosen = [...stackable, ...(single ? [single] : [])];
  const discount = Math.round(chosen.reduce((s, a) => s + a.amount, 0) * 100) / 100;
  return {
    discount,
    free_delivery: chosen.some((a) => a.free_delivery),
    applied: chosen.map((a) => ({ id: a.id, name: a.name, amount: a.amount })),
  };
}

/** The basket lines a promotion engine needs, straight from the order rows. */
async function orderPromoLines(orderId) {
  return db()`select oi.item_id, oi.price, oi.qty, mi.category_id
    from order_items oi left join menu_items mi on mi.id = oi.item_id
    where oi.order_id = ${orderId}`;
}

/** A combo is sold as one menu item but takes its components out of stock. */
async function expandCombos(items) {
  const out = [];
  for (const it of items) {
    const [mi] = await db()`select id, is_combo from menu_items where id = ${Number(it.item_id)}`;
    if (mi && mi.is_combo) {
      const comps = await db()`select component_item_id, qty from combo_items where menu_item_id = ${mi.id}`;
      for (const c of comps) out.push({ item_id: Number(c.component_item_id), qty: Number(c.qty) * Number(it.qty) });
    } else {
      out.push({ item_id: Number(it.item_id), qty: Number(it.qty) });
    }
  }
  return out;
}


// ---------------------------------------------------------------- campaigns
// The queue function runs from a request and from the daily cron, so it cannot use
// the rules that live inside the CRM request block; it keeps its own copies.
const CAMPAIGN_AUDIENCES = {
  all: { test: () => true },
  vip: { test: (r) => r.segment === 'vip' },
  loyal: { test: (r) => r.segment === 'loyal' },
  new: { test: (r) => r.segment === 'new' },
  at_risk: { test: (r) => r.segment === 'at_risk' },
  inactive: { test: (r) => r.segment === 'inactive' },
  birthday: { test: (r) => !!r.birthday && new Date(r.birthday).getMonth() === new Date().getMonth() },
  has_email: { test: (r) => !!r.email },
  abandoned: { test: (r) => Number(r.abandoned_orders || 0) > 0 },
};

function campaignSegmentOf(row) {
  const orders = Number(row.orders || 0);
  const spent = Number(row.spent || 0);
  const days = row.last_order ? Math.floor((Date.now() - new Date(row.last_order).getTime()) / 86400000) : null;
  if (!orders) return 'no_orders';
  if (days !== null && days >= 60) return 'inactive';
  if (days !== null && days >= 30) return 'at_risk';
  if (spent >= 1000 || orders >= 3) return 'vip';
  if (orders >= 2) return 'loyal';
  return 'new';
}

async function queueCampaignById(id, actorId) {
  const [campaign] = await db()`select * from campaigns where id = ${id}`;
  if (!campaign) return { error: 'الحملة غير موجودة', status: 404 };
  if (campaign.status === 'queued') return { error: 'الحملة مصفوفة بالفعل', status: 409 };
  if (campaign.status === 'cancelled') return { error: 'الحملة ملغاة', status: 400 };
  const rows = await db()`select c.id, c.name, c.phone, c.email, c.birthday,
      coalesce(a.orders, 0)::int as orders, coalesce(a.spent, 0) as spent, a.last_order,
      (select count(*)::int from orders o2 where o2.customer_phone = c.phone
        and o2.status = 'open' and o2.created_at < now() - interval '2 hours') as abandoned_orders
    from customers c
    left join (
      select customer_phone as phone, count(*)::int as orders, sum(total) as spent, max(created_at) as last_order
      from orders where status = 'paid' and customer_phone is not null group by 1
    ) a on a.phone = c.phone
    where c.deleted_at is null`;
  const def = CAMPAIGN_AUDIENCES[campaign.audience_key || 'all'] || CAMPAIGN_AUDIENCES.all;
  const needsOptIn = campaign.channel !== 'in_app';
  const targets = rows
    .map((r) => ({ ...r, segment: campaignSegmentOf(r) }))
    .filter(def.test)
    .filter((r) => (needsOptIn ? r.accepts_marketing : true));
  let queued = 0;
  for (const t of targets) {
    const text = String(campaign.message || '').replace(/\{name\}/g, t.name || '');
    const destination = campaign.channel === 'email' ? t.email : t.phone;
    if (campaign.channel === 'email' && !t.email) continue;
    await db()`insert into campaign_sends (campaign_id, customer_id, channel, destination, status)
      values (${id}, ${t.id}, ${campaign.channel}, ${destination}, 'queued')`;
    await db()`insert into notifications (customer_id, kind, title, body, channel)
      values (${t.id}, 'campaign', ${campaign.name}, ${text.slice(0, 300)}, ${campaign.channel})`;
    queued += 1;
  }
  const onSite = campaign.channel === 'in_app';
  await db()`update campaigns set status = ${onSite ? 'sent' : 'queued'}, recipients = ${queued},
      sent_at = ${onSite ? new Date().toISOString() : null}::timestamptz where id = ${id}`;
  return {
    queued, audience_size: targets.length, provider_connected: onSite, on_site: onSite,
    note: onSite
      ? 'تم نشر العرض على الموقع؛ العميل يراه عند فتح الموقع.'
      : 'تم تجهيز الرسائل وتسجيلها لكل عميل. لا يوجد مزود رسائل متصل، فلم يُرسل شيء بعد.',
  };
}

// ---------------------------------------------------------------- analytics intelligence (section 20)
const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const avgOf = (arr) => (arr.length ? arr.reduce((a, b) => a + Number(b), 0) / arr.length : 0);

async function dailySales(days = 56) {
  return db()`select (o.paid_at at time zone ${TZ})::date as day,
      count(*)::int as orders, coalesce(sum(o.total), 0) as revenue,
      extract(dow from (o.paid_at at time zone ${TZ}))::int as dow
    from orders o
    where o.status = 'paid' and o.paid_at is not null and o.paid_at > now() - (${days} || ' days')::interval
    group by 1, 4 order by 1`;
}

async function itemDailySales(days = 56) {
  return db()`select oi.item_id, sum(oi.qty) as qty,
      count(distinct (o.paid_at at time zone ${TZ})::date)::int as days
    from order_items oi join orders o on o.id = oi.order_id
    where o.status = 'paid' and o.paid_at > now() - (${days} || ' days')::interval
    group by 1`;
}

/**
 * Weekday-average forecast with a two-week trend factor. Deliberately simple and
 * explainable: with a few dozen orders a learned model would only look precise.
 * The range is the mean plus/minus one standard deviation for that weekday.
 */
function forecastFromDaily(rows, horizon = 7) {
  const byDow = new Map();
  for (const r of rows) {
    const d = Number(r.dow);
    if (!byDow.has(d)) byDow.set(d, []);
    byDow.get(d).push({ revenue: Number(r.revenue), orders: Number(r.orders) });
  }
  const allRev = rows.map((r) => Number(r.revenue));
  const last14 = allRev.slice(-14);
  const prev14 = allRev.slice(-28, -14);
  const trend = avgOf(prev14) > 0 ? Math.max(0.5, Math.min(1.6, avgOf(last14) / avgOf(prev14))) : 1;
  const days = [];
  for (let i = 1; i <= horizon; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const dow = d.getDay();
    const sample = byDow.get(dow) || [];
    const revs = sample.map((s) => s.revenue);
    const ords = sample.map((s) => s.orders);
    const meanRev = avgOf(revs) * trend;
    // With fewer than three matching days a standard deviation is meaningless, so the
    // band falls back to a flat 25% and the response says the data is thin.
    const sd = revs.length > 1 ? Math.sqrt(avgOf(revs.map((v) => (v - avgOf(revs)) ** 2))) : 0;
    const spread = sd > 0 ? sd : (sample.length < 3 ? meanRev * 0.25 : 0);
    days.push({
      date: d.toISOString().slice(0, 10),
      dow,
      revenue: round2(meanRev),
      orders: Math.round(avgOf(ords) * trend),
      low: round2(Math.max(0, meanRev - spread)),
      high: round2(meanRev + spread),
      sample_days: sample.length,
    });
  }
  const confidence = rows.length >= 28 ? 'medium' : rows.length >= 10 ? 'low' : 'very_low';
  return {
    days,
    trend: round2(trend),
    mean_daily: round2(avgOf(allRev)),
    sample_days: rows.length,
    confidence,
    confidence_note: rows.length >= 28
      ? 'مبني على ٤ أسابيع أو أكثر من المبيعات الفعلية.'
      : 'البيانات قليلة (أقل من ٤ أسابيع مبيعات)، فالتوقع تقريبي ويتحسن مع كل أسبوع تشغيل.',
  };
}

/** Answers a plain-language question from live numbers, and says which numbers it used. */
async function answerAnalyticsQuestion(question, daily, fc) {
  const q = question.toLowerCase();
  const has = (...words) => words.some((w) => q.includes(w));
  const used = [];
  const fmt = (n) => Math.round(Number(n || 0)).toLocaleString('ar-EG');

  if (has('توقع', 'forecast', 'هبيع', 'مبيعات بكره', 'بكرة', 'غدا', 'غداً', 'الأسبوع القادم', 'next week')) {
    used.push('forecast', 'orders paid');
    const total = fc.days.reduce((s, d) => s + d.revenue, 0);
    return {
      intent: 'forecast',
      answer: `المتوقع في الأيام السبعة القادمة حوالي ${fmt(total)} ج.م من ${fc.days.reduce((s, d) => s + d.orders, 0)} طلب. `
        + `الغد: ${fmt(fc.days[0].revenue)} ج.م (${fc.days[0].orders} طلب)، والمدى المحتمل ${fmt(fc.days[0].low)}–${fmt(fc.days[0].high)} ج.م. `
        + `${fc.confidence_note}`,
      data: fc,
      used,
    };
  }

  if (has('أطلب', 'اطلب', 'ناقص', 'reorder', 'مخزون', 'خامات', 'مكونات', 'ingredient', 'stock')) {
    used.push('ingredients', 'recipes', 'order_items', 'stock');
    const low = await db()`select name, unit, qty, low_threshold from ingredients where qty <= low_threshold order by qty limit 8`;
    const sales = await itemDailySales(56);
    const recipes = await db()`select item_id, ingredient_id, qty from recipes`;
    const need = new Map();
    for (const s of sales) {
      const perDay = Number(s.qty) / Math.max(1, Number(s.days));
      for (const r of recipes) if (Number(r.item_id) === Number(s.item_id)) {
        need.set(Number(r.ingredient_id), (need.get(Number(r.ingredient_id)) || 0) + perDay * 7 * Number(r.qty));
      }
    }
    const ings = await db()`select id, name, unit, qty, cost_per_unit from ingredients`;
    const short = ings.map((i) => {
      const want = need.get(Number(i.id)) || 0;
      return { name: i.name, unit: i.unit, stock: Number(i.qty), demand_7d: round2(want),
        short_qty: round2(Math.max(0, want - Number(i.qty))), cost: round2(Math.max(0, want - Number(i.qty)) * Number(i.cost_per_unit)) };
    }).filter((r) => r.short_qty > 0).sort((a, b) => b.cost - a.cost).slice(0, 8);
    const cost = short.reduce((s, r) => s + r.cost, 0);
    return {
      intent: 'reorder',
      answer: short.length
        ? `عندك ${short.length} مادة لا تكفي طلب الأسبوع القادم، وأهمها ${short.slice(0, 3).map((s) => `${s.name} (ناقص ${s.short_qty} ${s.unit})`).join('، ')}. `
          + `تكلفة تغطيتها حوالي ${fmt(cost)} ج.م. ${low.length ? `و${low.length} مادة تحت حد التنبيه بالفعل.` : ''}`
        : 'كل المواد تكفي طلب الأسبوع القادم حسب متوسط البيع الحالي. لا حاجة لشراء عاجل.',
      data: { short, below_threshold: low },
      used,
    };
  }

  if (has('ذروة', 'مزدحم', 'وقت', 'peak', 'busy', 'ساعات')) {
    used.push('orders paid_at hours');
    const hours = await db()`select extract(hour from (o.paid_at at time zone ${TZ}))::int as hour, count(*)::int as orders
      from orders o where o.status = 'paid' and o.paid_at > now() - interval '56 days' group by 1 order by 2 desc limit 3`;
    if (!hours.length) return { intent: 'peak', answer: 'لا توجد طلبات مدفوعة كافية لمعرفة ساعات الذروة بعد.', data: { hours: [] }, used };
    return {
      intent: 'peak',
      answer: `أكثر ساعات الزحمة: ${hours.map((h) => `${h.hour}:٠٠ (${h.orders} طلب)`).join('، ')}. `
        + 'خطّط الطاقم بحيث يكون العدد الأكبر في هذه الساعات.',
      data: { hours },
      used,
    };
  }

  if (has('ربح', 'هامش', 'margin', 'profitable', 'أربح')) {
    used.push('menu_items', 'recipes', 'ingredients');
    const rows = await db()`select mi.name, mi.price,
        coalesce((select sum(r.qty * i.cost_per_unit) from recipes r join ingredients i on i.id = r.ingredient_id where r.item_id = mi.id), 0) as cost
      from menu_items mi where mi.active = true and mi.deleted_at is null`;
    const ranked = rows.map((r) => ({ name: r.name, price: Number(r.price), cost: round2(r.cost),
      margin: Number(r.price) > 0 && Number(r.cost) > 0 ? round2(((Number(r.price) - Number(r.cost)) / Number(r.price)) * 100) : null }))
      .filter((r) => r.margin !== null).sort((a, b) => b.margin - a.margin);
    const noRecipe = rows.length - ranked.length;
    return {
      intent: 'margin',
      answer: ranked.length
        ? `أعلى هامش: ${ranked.slice(0, 3).map((r) => `${r.name} ${r.margin}%`).join('، ')}. `
          + `أقل هامش: ${ranked.slice(-3).reverse().map((r) => `${r.name} ${r.margin}%`).join('، ')}. `
          + 'الهامش محسوب من سعر البيع ناقص تكلفة مكونات الوصفة.'
          + (noRecipe ? ` (${noRecipe} صنف من غير وصفة مسجلة، فمش محسوب في الترتيب.)` : '')
        : 'لا توجد أصناف نشطة.',
      data: { ranked },
      used,
    };
  }

  if (has('أيام', 'يوم', 'days', 'أنهي يوم', 'أكثر إيراد', 'busiest')) {
    used.push('orders paid_at (56d)');
    const rows = await db()`select extract(dow from (o.paid_at at time zone ${TZ}))::int as dow,
        count(*)::int as orders, coalesce(sum(o.total), 0) as revenue
      from orders o where o.status = 'paid' and o.paid_at > now() - interval '56 days'
      group by 1 order by revenue desc`;
    if (!rows.length) return { intent: 'days', answer: 'لا توجد مبيعات مدفوعة كافية بعد.', data: { rows: [] }, used };
    const names = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    return {
      intent: 'days',
      answer: `أعلى الأيام إيراداً: ${rows.slice(0, 3).map((r) => `${names[Number(r.dow)]} (${fmt(r.revenue)} ج.م من ${r.orders} طلب)`).join('، ')}. `
        + `وأقلها: ${names[Number(rows[rows.length - 1].dow)]}.`,
      data: { rows },
      used,
    };
  }

  if (has('ليه', 'لماذا', 'ليه نزل', 'انخفض', 'نزل', 'قل', 'why', 'decrease', 'drop')) {
    used.push('orders (7d vs 7d)', 'order_items by category');
    const [cur] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue, coalesce(avg(total), 0) as ticket
      from orders where status = 'paid' and paid_at > now() - interval '7 days'`;
    const [prev] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue, coalesce(avg(total), 0) as ticket
      from orders where status = 'paid' and paid_at between now() - interval '14 days' and now() - interval '7 days'`;
    const cats = await db()`select coalesce(c.name, 'بدون قسم') as name,
        coalesce(sum(case when o.paid_at > now() - interval '7 days' then oi.qty * oi.price else 0 end), 0) as now_rev,
        coalesce(sum(case when o.paid_at <= now() - interval '7 days' then oi.qty * oi.price else 0 end), 0) as prev_rev
      from order_items oi join orders o on o.id = oi.order_id
      left join menu_items mi on mi.id = oi.item_id left join categories c on c.id = mi.category_id
      where o.status = 'paid' and o.paid_at > now() - interval '14 days'
      group by 1`;
    const diffs = cats.map((c) => ({ name: c.name, diff: Number(c.now_rev) - Number(c.prev_rev) }))
      .sort((a, b) => a.diff - b.diff).slice(0, 3);
    const revDiff = Number(cur.revenue) - Number(prev.revenue);
    const orderEffect = (Number(cur.orders) - Number(prev.orders)) * Number(prev.ticket);
    const ticketEffect = (Number(cur.ticket) - Number(prev.ticket)) * Number(cur.orders);
    const pct = Number(prev.revenue) > 0 ? Math.round((revDiff / Number(prev.revenue)) * 1000) / 10 : null;
    if (Number(prev.orders) === 0) {
      return {
        intent: 'why_moved',
        answer: `مفيش مبيعات مسجّلة في الأسبوع السابق للمقارنة، فمفيش انخفاض أفسّره. الأسبوع الحالي: ${fmt(cur.revenue)} ج.م من ${cur.orders} طلب. `
          + 'لما يبقى عندك أسبوعين كاملين، أقدر أفكّك الفرق بين عدد الطلبات ومتوسط الفاتورة والأقسام.',
        data: { current: cur, previous: prev },
        used,
      };
    }
    const head = revDiff < 0
      ? `الإيراد نزل ${fmt(Math.abs(revDiff))} ج.م${pct === null ? '' : ` (${Math.abs(pct)}%)`} عن الأسبوع السابق.`
      : `الإيراد زاد ${fmt(revDiff)} ج.م${pct === null ? '' : ` (${pct}%)`} عن الأسبوع السابق.`;
    const body = ` عدد الطلبات ${prev.orders} ← ${cur.orders} (أثره ${fmt(orderEffect)} ج.م)، ومتوسط الفاتورة ${fmt(prev.ticket)} ← ${fmt(cur.ticket)} ج.م (أثره ${fmt(ticketEffect)} ج.م).`;
    const tail = diffs.length && diffs[0].diff < 0
      ? ` أكثر ما نزل: ${diffs.filter((d) => d.diff < 0).map((d) => `${d.name} (${fmt(Math.abs(d.diff))} ج.م)`).join('، ')}.`
      : '';
    return { intent: 'why_moved', answer: head + body + tail, data: { current: cur, previous: prev, categories: diffs, order_effect: round2(orderEffect), ticket_effect: round2(ticketEffect) }, used };
  }

  if (has('عميل', 'عملاء', 'customer', 'زبون')) {
    used.push('customers', 'orders');
    const [s] = await db()`select count(*)::int as customers,
        count(*) filter (where paid > 1)::int as repeat from (
        select c.id, count(o.id)::int as paid from customers c
        left join orders o on o.status = 'paid' and (o.customer_id = c.id or o.customer_phone = c.phone)
        where c.deleted_at is null group by c.id) t`;
    return {
      intent: 'customers',
      answer: `عندك ${s.customers} عميل مسجّل، منهم ${s.repeat} طلبوا أكثر من مرة (${s.customers ? Math.round((s.repeat / s.customers) * 100) : 0}%). `
        + 'العملاء المتكررون هم أساس الربح؛ استهدفهم بعروض في الحملات.',
      data: s,
      used,
    };
  }

  if (has('الأكثر مبيعاً', 'أكثر مبيعا', 'مبيعاً', 'مبيعا', 'أكثر مبيع', 'الأكثر مبيع', 'best sell', 'الأكثر طلباً', 'أكثر طلبا')) {
    used.push('order_items', 'menu_items');
    const rows = await db()`select mi.name, sum(oi.qty)::int as qty, coalesce(sum(oi.qty * oi.price), 0) as revenue
      from order_items oi join orders o on o.id = oi.order_id join menu_items mi on mi.id = oi.item_id
      where o.status = 'paid' and (o.paid_at at time zone ${TZ}) >= date_trunc('month', (now() at time zone ${TZ}))
      group by 1 order by qty desc limit 5`;
    if (!rows.length) return { intent: 'best_sellers', answer: 'لا توجد مبيعات مدفوعة في آخر ٣٠ يوماً بعد.', data: { rows: [] }, used };
    return {
      intent: 'best_sellers',
      answer: `الأكثر مبيعاً من أول الشهر لحد النهارده: ${rows.map((r) => `${r.name} (${r.qty})`).join('، ')}. `
        + `الأول وحده جاب ${fmt(rows[0].revenue)} ج.م.`,
      data: { rows },
      used,
    };
  }

  const [week] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue
    from orders where status = 'paid' and paid_at > now() - interval '7 days'`;
  used.push('orders paid (7d)', 'forecast');
  return {
    intent: 'summary',
    answer: `إيراد آخر ٧ أيام ${fmt(week.revenue)} ج.م من ${week.orders} طلب، وتوقع الغد ${fmt(fc.days[0].revenue)} ج.م. `
      + 'أقدر أجاوب عن: التوقع، النواقص والمخزون، الأكثر مبيعاً، ساعات الذروة، هوامش الأصناف، والعملاء.',
    data: { week, forecast_tomorrow: fc.days[0] },
    used,
  };
}

/** Daily business summary text + numbers, stored by the cron and shown on the insights screen. */
async function buildBusinessSummary(dayIso) {
  const [day] = await db()`select count(*)::int as orders, coalesce(sum(total), 0) as revenue, coalesce(avg(total), 0) as avg_ticket
    from orders where status = 'paid' and (paid_at at time zone ${TZ})::date = ${dayIso}::date`;
  const [sameDow] = await db()`select coalesce(sum(total), 0) as revenue from orders
    where status = 'paid' and (paid_at at time zone ${TZ})::date = (${dayIso}::date - interval '7 days')::date`;
  const top = await db()`select mi.name, sum(oi.qty)::int as qty from order_items oi
    join orders o on o.id = oi.order_id join menu_items mi on mi.id = oi.item_id
    where o.status = 'paid' and (o.paid_at at time zone ${TZ})::date = ${dayIso}::date
    group by 1 order by 2 desc limit 3`;
  const [low] = await db()`select count(*)::int as n from ingredients where qty <= low_threshold`;
  const [open] = await db()`select count(*)::int as n from orders where status in ('open','preparing','ready','served')`;
  let waste = { v: 0 };
  try {
    const [w] = await db()`select coalesce(sum(cost), 0) as v from waste_logs
      where (created_at at time zone ${TZ})::date = ${dayIso}::date`;
    if (w) waste = w;
  } catch (e) { /* waste log is optional for the summary */ }
  const prevRev = Number(sameDow ? sameDow.revenue : 0);
  const delta = prevRev > 0 ? Math.round(((Number(day.revenue) - prevRev) / prevRev) * 1000) / 10 : null;
  const parts = [
    `إيراد ${dayIso}: ${Math.round(Number(day.revenue)).toLocaleString('ar-EG')} ج.م من ${day.orders} طلب`,
    delta === null ? 'لا مبيعات في نفس اليوم من الأسبوع الماضي للمقارنة' : delta >= 0 ? `بزيادة ${delta}% عن نفس اليوم الأسبوع الماضي` : `بانخفاض ${Math.abs(delta)}% عن نفس اليوم الأسبوع الماضي`,
    day.orders > 0 ? `متوسط الفاتورة ${Math.round(Number(day.avg_ticket)).toLocaleString('ar-EG')} ج.م` : '',
    top.length ? `الأكثر مبيعاً: ${top.map((t) => `${t.name} (${t.qty})`).join('، ')}` : '',
    waste && Number(waste.v) > 0 ? `هدر مسجل بقيمة ${Math.round(Number(waste.v))} ج.م` : '',
    low.n ? `${low.n} مادة تحت حد التنبيه` : 'لا مواد تحت حد التنبيه',
    open.n ? `${open.n} طلب ما زال مفتوحاً` : '',
  ].filter(Boolean);
  return { day: dayIso, text: parts.join(' · '), data: { orders: day.orders, revenue: day.revenue, avg_ticket: day.avg_ticket, delta, top, low_stock: low.n, open_orders: open.n } };
}

/** Concrete promotion ideas from what is actually slow, overstocked, or dead hours. */
async function promotionIdeas() {
  const ideas = [];
  const slow = await db()`select mi.id, mi.name, mi.price, coalesce(sum(oi.qty), 0)::int as units
    from menu_items mi
    left join order_items oi on oi.item_id = mi.id
    left join orders o on o.id = oi.order_id and o.status = 'paid' and o.paid_at > now() - interval '30 days'
    where mi.active = true and mi.deleted_at is null
    group by 1, 2, 3 order by units asc limit 3`;
  for (const s of slow) {
    ideas.push({ key: `slow-${s.id}`, title: `خصم ٢٠٪ على ${s.name}`, kind: 'percent', scope: 'item',
      target_item_id: s.id, value: 20, days: null, start_time: null, end_time: null,
      basis: `${s.name} اتباع ${s.units} مرة في ٣٠ يوماً فقط`, expected: 'تحريك الصنف الأبطأ وجذب طلبات جديدة عليه' });
  }
  const dead = await db()`select extract(hour from (paid_at at time zone ${TZ}))::int as hour, count(*)::int as orders
    from orders where status = 'paid' and paid_at > now() - interval '56 days' group by 1 order by 2 asc limit 1`;
  if (dead.length && Number(dead[0].orders) > 0) {
    const h = Number(dead[0].hour);
    ideas.push({ key: `hour-${h}`, title: `ساعة هادئة: خصم ١٥٪ من ${h}:٠٠ إلى ${h + 2}:٠٠`, kind: 'percent', scope: 'order',
      value: 15, days: null, start_time: `${String(h).padStart(2, '0')}:00`, end_time: `${String((h + 2) % 24).padStart(2, '0')}:00`,
      basis: `${h}:٠٠ أقل ساعة زحمة (${dead[0].orders} طلب في ٨ أسابيع)`, expected: 'توزيع الطلبات على ساعة ميتة بدل الزحمة' });
  }
  const over = await db()`select i.id, i.name, i.qty from ingredients i
    where i.qty > coalesce(i.low_threshold, 0) * 5 order by i.qty desc limit 2`;
  for (const o of over) {
    const items = await db()`select mi.id, mi.name from recipes r join menu_items mi on mi.id = r.item_id
      where r.ingredient_id = ${o.id} and mi.active = true and mi.deleted_at is null limit 1`;
    if (!items.length) continue;
    ideas.push({ key: `stock-${o.id}`, title: `عرض على ${items[0].name} لتصريف ${o.name}`, kind: 'percent', scope: 'item',
      target_item_id: items[0].id, value: 15, days: null, start_time: null, end_time: null,
      basis: `مخزون ${o.name} ${o.qty} وهو أعلى بكثير من حد التنبيه`, expected: 'تصريف المخزون الراكد قبل أن يهدر' });
  }
  return ideas;
}
