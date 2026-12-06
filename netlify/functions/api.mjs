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
  ],
  cashier: [
    'orders.read', 'orders.write', 'orders.cancel', 'menu.read',
    'tables.read', 'tables.write', 'stock.read', 'settings.read',
    'kitchen.read', 'kitchen.write',
  ],
  waiter: [
    'orders.read', 'orders.write', 'menu.read', 'tables.read', 'tables.write',
    'stock.read', 'settings.read', 'kitchen.read',
  ],
  kitchen: [
    'orders.read', 'menu.read', 'stock.read', 'settings.read',
    'kitchen.read', 'kitchen.write',
  ],
  accountant: [
    'orders.read', 'reports.read', 'finance.read', 'settings.read',
  ],
  driver: [
    'orders.read', 'settings.read',
  ],
};

function permissionsOf(role) {
  return ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.cashier;
}

/** Which permission a route needs. Unknown routes fall back to a safe default. */
function permissionFor(path, method) {
  if (path === '/bootstrap') return 'orders.read';
  if (path === '/reports/summary') return 'reports.read';
  if (path === '/staff' || path.startsWith('/staff/')) {
    return method === 'GET' ? 'staff.read' : 'staff.write';
  }
  if (path === '/settings') return method === 'GET' ? 'settings.read' : 'settings.write';
  if (path.startsWith('/menu')) return method === 'GET' ? 'menu.read' : 'menu.write';
  if (path === '/stock/movements') return 'stock.movements';
  if (path.startsWith('/stock')) return method === 'GET' ? 'stock.read' : 'stock.write';
  if (path.startsWith('/tables')) return method === 'GET' ? 'tables.read' : 'tables.write';
  if (path.startsWith('/orders')) {
    if (/\/cancel$/.test(path)) return 'orders.cancel';
    return method === 'GET' ? 'orders.read' : 'orders.write';
  }
  // The kitchen board is its own permission pair, so a cook can move orders
  // through preparation without being able to create, discount or cancel them.
  if (path.startsWith('/kitchen')) return method === 'GET' ? 'kitchen.read' : 'kitchen.write';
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

async function deductStock(orderId, items) {
  for (const it of items) {
    const rec = await db()`select ingredient_id, qty from recipes where item_id = ${it.item_id}`;
    for (const r of rec) {
      const used = Number(r.qty) * Number(it.qty);
      if (used <= 0) continue;
      await db()`update ingredients set qty = qty - ${used}, updated_at = now() where id = ${r.ingredient_id}`;
      await db()`insert into stock_movements (ingredient_id, delta, reason, order_id) values (${r.ingredient_id}, ${-used}, 'sale', ${orderId})`;
    }
  }
}

async function restoreStock(orderId) {
  const moves = await db()`select ingredient_id, delta from stock_movements where order_id = ${orderId} and reason = 'sale'`;
  for (const m of moves) {
    await db()`update ingredients set qty = qty + ${-Number(m.delta)}, updated_at = now() where id = ${m.ingredient_id}`;
    await db()`insert into stock_movements (ingredient_id, delta, reason, order_id) values (${m.ingredient_id}, ${-Number(m.delta)}, 'cancel', ${orderId})`;
  }
}

async function loadOrder(id) {
  const [o] = await db()`select * from orders where id = ${id}`;
  if (!o) return null;
  const items = await db()`select * from order_items where order_id = ${id} order by id`;
  const [t] = o.table_id ? await db()`select label, zone from dining_tables where id = ${o.table_id}` : [null];
  return { ...o, items, table_label: t ? `${t.zone} · ${t.label}` : null };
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

function stationFor(item, categoryStation) {
  if (item.station && STATION_KEYS.includes(item.station)) return item.station;
  if (categoryStation && STATION_KEYS.includes(categoryStation)) return categoryStation;
  return 'hot';
}

/** Audit trail of every status change (spec section 9 / order_status_history). */
async function recordStatus(orderId, from, to, actorId, note = null) {
  try {
    await db()`insert into order_status_history (order_id, from_status, to_status, changed_by, note)
      values (${orderId}, ${from ?? null}, ${to}, ${actorId ?? null}, ${note})`;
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
  return { order: await loadOrder(orderId) };
}

export default async function handler(req) {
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
    });
  }

  if (path === '/public/menu' && method === 'GET') {
    const [categories, items] = await Promise.all([
      db()`select id, name from categories order by sort, id`,
      db()`select id, category_id, name, description, price, image_url, prep_minutes
             from menu_items where active = true and deleted_at is null order by sort, id`,
    ]);
    return json({ categories, items });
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

    const ids = [...new Set(items.map((i) => num(i.item_id)))];
    const menu = await db()`select id, name, price from menu_items
      where id = any(${ids}::int[]) and active = true and deleted_at is null`;
    if (menu.length !== ids.length) return json({ error: 'أحد الأصناف غير متاح' }, 400);
    const byId = new Map(menu.map((m) => [Number(m.id), m]));

    const [order] = await db()`insert into orders (type, status, notes, customer_name, customer_phone, delivery_address, source, source_ip)
      values (${type}, 'open', ${body.notes ? String(body.notes).slice(0, 300) : null}, ${name.slice(0, 80)}, ${phone}, ${address || null}, 'web', ${ip})
      returning id`;
    for (const i of items) {
      const m = byId.get(num(i.item_id));
      await db()`insert into order_items (order_id, item_id, name, price, qty)
        values (${order.id}, ${m.id}, ${m.name}, ${m.price}, ${num(i.qty, 1)})`;
    }
    const st = await getSettings();
    const [{ sub }] = await db()`select coalesce(sum(price * qty), 0) as sub from order_items where order_id = ${order.id}`;
    const subNum = Number(sub);
    const service = Math.round(subNum * (num(st.service_rate, 12) / 100) * 100) / 100;
    const tax = Math.round((subNum + service) * (num(st.tax_rate, 14) / 100) * 100) / 100;
    const deliveryFee = type === 'delivery' ? num(st.delivery_fee, 0) : 0;
    const total = Math.round((subNum + service + tax + deliveryFee) * 100) / 100;
    await db()`update orders set code = ${orderCode(order.id)}, subtotal = ${subNum},
        service = ${service}, tax = ${tax}, delivery_fee = ${deliveryFee}, total = ${total}
      where id = ${order.id}`;
    await deductStock(order.id, items.map((i) => ({ item_id: num(i.item_id), qty: num(i.qty, 1) })));

    // A web customer becomes a customer record, so the POS can recognise them next time.
    try {
      const [existing] = await db()`select id from customers where phone = ${phone} limit 1`;
      if (!existing) await db()`insert into customers (org_id, name, phone) values ((select id from orgs order by id limit 1), ${name.slice(0, 80)}, ${phone})`;
    } catch {}

    const fresh = await loadOrder(order.id);
    await audit(req, 'public.order', { actorKind: 'customer', entity: 'order', entityId: order.id, meta: { total: fresh.total, type } });
    return json({ order: { id: fresh.id, code: fresh.code, total: fresh.total, status: fresh.status } }, 201);
  }

  if (path.startsWith('/public/orders/') && method === 'GET') {
    const code = path.split('/').pop();
    const phone = new URL(req.url).searchParams.get('phone') || '';
    const [order] = await db()`select id, code, status, total, created_at, customer_phone from orders where code = ${code} limit 1`;
    if (!order || String(order.customer_phone || '') !== phone) return json({ error: 'لا يوجد طلب بهذا الرقم' }, 404);
    const items = await db()`select name, qty from order_items where order_id = ${order.id} order by id`;
    return json({ order: { code: order.code, status: order.status, total: order.total, created_at: order.created_at, items } });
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

  // everything below needs a token
  const auth = verify((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!auth) return json({ error: 'الجلسة منتهية، سجّل الدخول من جديد' }, 401);

  // Server-side authorization: the role in the signed token decides, never the UI.
  const needed = permissionFor(path, method);
  if (!can(auth.role, needed)) {
    await audit(req, 'authz.denied', { actor: auth.id, entity: path, entityId: auth.id, meta: { permission: needed, role: auth.role, method } });
    return json({ error: 'غير مصرح لك بهذا الإجراء', code: 'forbidden', permission: needed }, 403);
  }

  try {
    if (path === '/bootstrap' && method === 'GET') {
      const canSeeStaff = can(auth.role, 'staff.read');
      const [settings, staff, categories, items, tables, ingredients, openOrders] = await Promise.all([
        getSettings(),
        canSeeStaff
          ? db()`select id, name, role, active from staff order by id`
          : db()`select id, name, role, active from staff where id = ${auth.id}`,
        db()`select * from categories order by sort, id`,
        db()`select * from menu_items order by sort, id`,
        db()`select * from dining_tables order by id`,
        db()`select * from ingredients order by name`,
        db()`select count(*)::int as n from orders where status in ('open','preparing','ready','served')`,
      ]);
      const low = ingredients.filter((i) => Number(i.qty) <= Number(i.low_threshold));
      return json({
        settings,
        staff,
        categories,
        items,
        tables,
        ingredients,
        low_stock: low,
        open_orders: openOrders[0].n,
        me: {
          id: auth.id,
          name: auth.name,
          role: auth.role,
          permissions: permissionsOf(auth.role),
        },
      });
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
        if (o.status === 'paid') return json({ error: 'تم دفع الطلب بالفعل' }, 400);
        if (o.status === 'cancelled') return json({ error: 'الطلب ملغي' }, 400);
        const s = await getSettings();
        const items = await db()`select coalesce(sum(price * qty), 0) as subtotal from order_items where order_id = ${id}`;
        const subtotal = Number(items[0].subtotal);
        const discount = Math.min(subtotal, Math.max(0, num(body.discount, 0)));
        const net = subtotal - discount;
        const service = Math.round(net * (num(s.service_rate) / 100) * 100) / 100;
        const tax = Math.round((net + service) * (num(s.tax_rate) / 100) * 100) / 100;
        const total = Math.round((net + service + tax) * 100) / 100;
        const payment = ['cash', 'card', 'wallet'].includes(body.method) ? body.method : 'cash';
        await db()`update orders set status = 'paid', paid_at = now(), payment_method = ${payment},
            subtotal = ${subtotal}, discount = ${discount}, service = ${service}, tax = ${tax}, total = ${total},
            code = coalesce(code, ${orderCode(id)})
          where id = ${id}`;
        if (o.table_id) await db()`update dining_tables set status = 'free' where id = ${o.table_id}`;
        const fresh = await loadOrder(id);
        return json({ order: { ...fresh, code: fresh.code || orderCode(fresh.id) } });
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
        return json({ order: o && { ...o, code: o.code || orderCode(o.id) } });
      }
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
      const [order] = await db()`insert into orders (type, table_id, status, notes, customer_name, customer_phone, staff_id)
        values (${type}, ${tableId}, 'open', ${body.notes || null}, ${body.customer_name || null}, ${body.customer_phone || null}, ${auth.id})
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
      return json({ order: fresh }, 201);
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
            active = coalesce(${body.active != null ? !!body.active : null}::boolean, active)
          where id = ${id} returning *`;
        return row ? json({ item: row }) : json({ error: 'الصنف غير موجود' }, 404);
      }
      if (method === 'DELETE') {
        await db()`update menu_items set active = false where id = ${id}`;
        return json({ ok: true });
      }
    }
    if (path === '/menu/categories' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم القسم مطلوب' }, 400);
      const [row] = await db()`insert into categories (name, sort) values (${name}, ${num(body.sort, 0)}) returning *`;
      return json({ category: row }, 201);
    }

    // ---------- tables ----------
    if (path === '/tables' && method === 'GET') {
      const rows = await db()`select t.*, o.id as order_id, o.code as order_code
        from dining_tables t
        left join lateral (
          select id, code from orders where table_id = t.id and status in ('open','preparing','ready','served')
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
      const [row] = await db()`update dining_tables set
          label = coalesce(${body.label ?? null}, label),
          zone = coalesce(${body.zone ?? null}, zone),
          seats = coalesce(${body.seats != null ? num(body.seats) : null}::int, seats),
          status = coalesce(${body.status ?? null}, status)
        where id = ${id} returning *`;
      return row ? json({ table: row }) : json({ error: 'الطاولة غير موجودة' }, 404);
    }

    // ---------- stock ----------
    if (path === '/stock' && method === 'GET') {
      const rows = await db()`select * from ingredients order by name`;
      return json({ ingredients: rows, low: rows.filter((r) => Number(r.qty) <= Number(r.low_threshold)) });
    }
    if (path === '/stock' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'اسم المادة مطلوب' }, 400);
      const [row] = await db()`insert into ingredients (name, unit, qty, low_threshold, cost_per_unit)
        values (${name}, ${body.unit || 'كجم'}, ${num(body.qty, 0)}, ${num(body.low_threshold, 0)}, ${num(body.cost_per_unit, 0)})
        returning *`;
      return json({ ingredient: row }, 201);
    }
    const stockMatch = path.match(/^\/stock\/(\d+)(?:\/(adjust))?$/);
    if (stockMatch) {
      const id = Number(stockMatch[1]);
      const action = stockMatch[2];
      if (action === 'adjust' && method === 'POST') {
        const delta = num(body.delta, 0);
        if (!delta) return json({ error: 'أدخل كمية' }, 400);
        const [row] = await db()`update ingredients set qty = greatest(0, qty + ${delta}), updated_at = now()
          where id = ${id} returning *`;
        if (!row) return json({ error: 'المادة غير موجودة' }, 404);
        await db()`insert into stock_movements (ingredient_id, delta, reason) values (${id}, ${delta}, ${body.reason || 'adjust'})`;
        return json({ ingredient: row });
      }
      if (!action && method === 'PATCH') {
        const [row] = await db()`update ingredients set
            name = coalesce(${body.name ?? null}, name),
            unit = coalesce(${body.unit ?? null}, unit),
            low_threshold = coalesce(${body.low_threshold != null ? num(body.low_threshold) : null}::numeric, low_threshold),
            cost_per_unit = coalesce(${body.cost_per_unit != null ? num(body.cost_per_unit) : null}::numeric, cost_per_unit),
            updated_at = now()
          where id = ${id} returning *`;
        return row ? json({ ingredient: row }) : json({ error: 'المادة غير موجودة' }, 404);
      }
    }
    if (path === '/stock/movements' && method === 'GET') {
      const rows = await db()`select m.*, i.name as ingredient, i.unit from stock_movements m
        join ingredients i on i.id = m.ingredient_id order by m.created_at desc limit 50`;
      return json({ movements: rows });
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

    // ---------- staff ----------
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

    return json({ error: 'المسار غير موجود', path }, 404);
  } catch (err) {
    return json({ error: 'خطأ في السيرفر', detail: String(err.message || err) }, 500);
  }
}
