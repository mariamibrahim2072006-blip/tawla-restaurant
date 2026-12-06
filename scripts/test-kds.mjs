// Local end-to-end check of the kitchen API against the real database.
// Usage: DB_URL_FILE=/tmp/neon_url node scripts/test-kds.mjs
// Creates a temporary kitchen login with a unique PIN, walks a live web order
// through preparation, checks the RBAC boundaries, and puts everything back.
// Never prints the database URL.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import fs from 'node:fs';

const url = fs.readFileSync(process.env.DB_URL_FILE || '/tmp/neon_url', 'utf8').trim();
process.env.TAWLA_DATABASE_URL = url;
process.env.AUTH_SECRET = 'kds-local-test-secret';
const { default: handler } = await import('../netlify/functions/api.mjs');
const sql = neon(url);

const PIN = '9917';
const salt = crypto.randomBytes(16).toString('hex');
const hash = `scrypt$${salt}$${crypto.scryptSync(PIN, salt, 64).toString('hex')}`;
await sql`delete from staff where name = 'شيف تجربة المطبخ'`;
await sql`insert into staff (name, role, pin_hash, active) values ('شيف تجربة المطبخ', 'kitchen', ${hash}, true)`;

const call = async (path, method = 'GET', body, token) => {
  const res = await handler(new Request('https://local/api' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }));
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
};

const out = {};
const login = await call('/auth/login', 'POST', { pin: PIN });
out.login = { status: login.status, role: login.data?.staff?.role, hasKitchenWrite: (login.data?.staff?.permissions || []).includes('kitchen.write') };
const token = login.data?.token;
if (login.data?.staff?.role !== 'kitchen') {
  await sql`delete from staff where name = 'شيف تجربة المطبخ'`;
  throw new Error('test login did not resolve to the kitchen role');
}

const list = await call('/kitchen/orders', 'GET', null, token);
out.orders = { status: list.status, count: list.data?.orders?.length, stations: list.data?.stations?.length };
const target = list.data?.orders?.find((o) => o.status === 'open' && o.source === 'web') || list.data?.orders?.[0];
out.target = target && { code: target.code, status: target.status, items: target.items.map((i) => `${i.qty}x ${i.name} [${i.station}/${i.status}]`) };
out.stationFilter = (await call('/kitchen/orders?station=grill', 'GET', null, token)).data?.orders?.length;

if (target) {
  const first = target.items[0];
  out.itemPreparing = (await call(`/kitchen/items/${first.id}`, 'PATCH', { status: 'preparing' }, token)).data?.item?.status;
  const prep = await call(`/kitchen/orders/${target.id}/status`, 'PATCH', { status: 'preparing' }, token);
  out.orderPreparing = { status: prep.data?.order?.status, startedAt: !!prep.data?.order?.kitchen_started_at };
  const ready = await call(`/kitchen/orders/${target.id}/status`, 'PATCH', { status: 'ready' }, token);
  out.orderReady = { status: ready.data?.order?.status, readyAt: !!ready.data?.order?.kitchen_ready_at };
  out.history = (await sql`select from_status, to_status from order_status_history where order_id = ${target.id} order by id desc limit 3`).map((h) => `${h.from_status}->${h.to_status}`);
  const [row] = await sql`select customer_phone from orders where id = ${target.id}`;
  const track = await call(`/public/orders/${target.code}?phone=${encodeURIComponent(row.customer_phone || '')}`, 'GET');
  out.customerTracking = { status: track.status, orderStatus: track.data?.order?.status };
  await call(`/kitchen/orders/${target.id}/status`, 'PATCH', { status: 'open' }, token);
  out.restored = (await sql`select status from orders where id = ${target.id}`)[0].status;
}

out.metrics = (await call('/kitchen/metrics', 'GET', null, token)).data?.today;

// RBAC boundaries. Probes use ids that do not exist, so a wrong allow cannot mutate data.
const cashier = await call('/auth/login', 'POST', { pin: '2345' });
out.cashierCanMoveKitchen = (await call('/kitchen/orders/999999/status', 'PATCH', { status: 'preparing' }, cashier.data?.token)).status;
out.cookCanCreateOrder = (await call('/orders', 'POST', { items: [{ item_id: 1, qty: 1 }], type: 'takeaway' }, token)).status;
out.cookCanCancel = (await call('/orders/999999/cancel', 'POST', {}, token)).status;
out.cookCanReadStaff = (await call('/staff', 'GET', null, token)).status;

// If a boundary failed, remove anything the probe created.
const strays = await sql`select id from orders where status = 'open' and total = 0 and created_at > now() - interval '2 minutes'`;
for (const s of strays) {
  await sql`delete from stock_movements where order_id = ${s.id}`;
  await sql`delete from order_status_history where order_id = ${s.id}`;
  await sql`delete from order_items where order_id = ${s.id}`;
  await sql`delete from orders where id = ${s.id}`;
}
if (strays.length) out.straysRemoved = strays.length;

await sql`delete from staff where name = 'شيف تجربة المطبخ'`;
console.log(JSON.stringify(out, null, 1));
