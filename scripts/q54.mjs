const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));

// site order with the automatic category promotion
const so = await j(await fetch(B + '/api/public/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'takeaway', customer_name: 'اختبار العروض', customer_phone: '01055556666', items: [{ item_id: 1, qty: 2 }] }) }));
console.log('site order', JSON.stringify(so));
const id = so.order.id;
const paid = await call(`/orders/${id}/pay`, 'POST', { method: 'cash' });
console.log('paid', JSON.stringify({ total: paid.order.total, discount: paid.order.discount, promotion_discount: paid.order.promotion_discount, promotion_id: paid.order.promotion_id }));

// combo order: sold as one item, components leave stock
const co = await call('/orders', 'POST', { type: 'takeaway', customer_name: 'اختبار كومبو', items: [{ item_id: 24, qty: 1 }] });
console.log('combo order', JSON.stringify(co).slice(0, 160));
const stock = await call('/stock/movements?limit=8');
console.log('recent moves', JSON.stringify((stock.movements || []).slice(0, 8).map((m) => [m.order_id, m.ingredient, m.delta, m.reason])));
console.log('ORDER_IDS', id, co.order.id);
