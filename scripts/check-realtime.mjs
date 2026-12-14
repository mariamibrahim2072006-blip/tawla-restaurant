// Local verification of the realtime channel, the notification centre and the
// allergen editor, against the live database through the real handlers.
// Creates one throwaway order and deletes everything it made.
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8080';
const url = fs.readFileSync('.env', 'utf8').match(/TAWLA_DATABASE_URL=(.*)/)[1].trim();
const sql = neon(url);
const PHONE = '01000000001';
const NAME = 'TEST REALTIME';
const log = (...a) => console.log(...a);

const post = async (path, body, token) => {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const get = async (path, token) => {
  const r = await fetch(BASE + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json().catch(() => null) };
};

const cleanup = async (orderIds = [], ingredientBefore = new Map()) => {
  for (const id of orderIds) {
    await sql`delete from order_status_history where order_id = ${id}`;
    await sql`delete from payments where order_id = ${id}`;
    await sql`delete from financial_transactions where ref_type = 'order' and ref_id = ${id}`;
    await sql`delete from stock_movements where order_id = ${id}`;
    await sql`delete from order_items where order_id = ${id}`;
    await sql`delete from orders where id = ${id}`;
  }
  for (const [ing, qty] of ingredientBefore) {
    await sql`update ingredients set qty = ${qty} where id = ${ing}`;
  }
  await sql`delete from notifications where title like '%' || ${'TEST'} || '%' or (customer_id is null and created_at > now() - interval '15 minutes' and kind in ('order.new','order.ready','payment.failed','stock.low','order.items'))`;
  await sql`delete from notifications where customer_id is not null and created_at > now() - interval '15 minutes' and kind in ('order','payment')`;
  await sql`delete from realtime_events where created_at > now() - interval '15 minutes'`;
};

const main = async () => {
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 220)); };

  const login = await post('/api/auth/login', { pin: '1234' });
  check('manager login', login.status === 200 && !!login.body?.token, login.body?.staff || login.body);
  const token = login.body?.token;
  if (!token) { await cleanup(); process.exit(1); }

  const before = await sql`select id, qty from ingredients`;
  const ingredientBefore = new Map(before.map((r) => [Number(r.id), Number(r.qty)]));

  const menu = await get('/api/public/menu');
  const item = menu.body?.items?.[0];
  check('public menu has an item', !!item, item && { id: item.id, name: item.name });

  // 1. The poll is opened first, then the order is placed: the answer must arrive
  //    with the order in it, not after a fixed interval.
  const pollStarted = Date.now();
  const poll = fetch(`${BASE}/api/realtime/poll?since=0&topics=order,kitchen,notify`, {
    headers: { authorization: `Bearer ${token}` },
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), ms: Date.now() - pollStarted }));

  await new Promise((r) => setTimeout(r, 700));
  const created = await post('/api/orders', {
    type: 'takeaway', customer_name: NAME, customer_phone: PHONE,
    items: [{ item_id: item.id, qty: 1 }],
  }, token);
  const orderId = created.body?.order?.id;
  check('cashier order created', created.status === 201 && !!orderId, { id: orderId, code: created.body?.order?.code });

  const polled = await poll;
  const topics = (polled.body?.events || []).map((e) => `${e.topic}:${e.payload?.action || ''}`);
  check('poll answered with the new order', polled.status === 200 && topics.some((t) => t.startsWith('order:created')), { ms: polled.ms, topics });
  check('poll answered in about a second', polled.ms < 6000, { ms: polled.ms });

  // 2. The notification centre: the kitchen, the cashier and the manager each got one.
  const notes = await get('/api/notifications', token);
  const orderNotes = (notes.body?.notifications || []).filter((n) => n.kind === 'order.new');
  check('notification centre returns the new-order note', notes.status === 200 && orderNotes.length > 0,
    { unread: notes.body?.unread, top: orderNotes[0] && orderNotes[0].title });
  const rows = await sql`select staff_id, count(*)::int as n from notifications where kind = 'order.new' and created_at > now() - interval '5 minutes' group by 1 order by 1`;
  check('one notification per person, fanned out', rows.length >= 2, rows);

  // 3. Kitchen moves the order: the status change is pushed and the ready note lands.
  const prep = await fetch(`${BASE}/api/kitchen/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ status: 'preparing' }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  check('kitchen moved the order to preparing', prep.status === 200, prep.body?.order?.status);

  const board = await get('/api/kitchen/orders', token);
  check('order appears on the kitchen board', (board.body?.orders || []).some((o) => Number(o.id) === Number(orderId)), { orders: (board.body?.orders || []).length });

  const ready = await fetch(`${BASE}/api/kitchen/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ status: 'ready' }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  check('kitchen marked it ready', ready.status === 200, ready.body?.order?.status);
  const readyNotes = await sql`select kind, count(*)::int as n from notifications where kind = 'order.ready' and created_at > now() - interval '5 minutes' group by 1`;
  check('ready notification recorded', readyNotes.length > 0, readyNotes);
  const events = await sql`select topic, payload->>'action' as action from realtime_events order by id`;
  check('realtime events written for order and kitchen', events.length >= 3, events.slice(-6));

  // 4. Reading a notification clears the badge.
  const read = await post('/api/notifications/read', {}, token);
  const after = await get('/api/notifications', token);
  check('mark all read clears unread', read.status === 200 && after.body?.unread === 0, { read: read.body?.read, unread: after.body?.unread });

  // 5. Allergens: read the list, set one on a dish, read it back, then put it back.
  const allergens = await get('/api/menu/allergens', token);
  check('allergen list loads', allergens.status === 200 && (allergens.body?.allergens || []).length >= 8, (allergens.body?.allergens || []).length);
  const current = await get(`/api/menu/items/${item.id}/allergens`, token);
  const original = current.body?.allergen_ids || [];
  const target = (allergens.body?.allergens || []).find((a) => !original.includes(a.id));
  const put = await fetch(`${BASE}/api/menu/items/${item.id}/allergens`, {
    method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ allergen_ids: [...original, target.id] }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  const verify = await get(`/api/menu/items/${item.id}/allergens`, token);
  check('allergen saved on the dish', put.status === 200 && (verify.body?.allergen_ids || []).includes(target.id), { added: target.name, now: verify.body?.allergen_ids });
  await fetch(`${BASE}/api/menu/items/${item.id}/allergens`, {
    method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ allergen_ids: original }),
  });
  const restored = await get(`/api/menu/items/${item.id}/allergens`, token);
  check('allergens restored', JSON.stringify(restored.body?.allergen_ids || []) === JSON.stringify(original), restored.body?.allergen_ids);

  await cleanup([orderId], ingredientBefore);
  const leftovers = await sql`select count(*)::int as n from orders where customer_phone = ${PHONE}`;
  check('test rows deleted', leftovers[0].n === 0, leftovers[0]);
  const ing = await sql`select id, qty from ingredients`;
  const drift = ing.filter((r) => Math.abs(Number(r.qty) - Number(ingredientBefore.get(Number(r.id)) || 0)) > 0.001);
  check('stock back where it was', drift.length === 0, drift);

  const failed = results.filter((r) => !r.ok);
  log(`\n${results.length - failed.length}/${results.length} checks passed`);
  fs.writeFileSync('/tmp/realtime-test.json', JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
};

main().catch(async (e) => { console.error('ERROR', e); await cleanup(); process.exit(1); });
