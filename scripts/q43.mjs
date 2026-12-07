const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));

const cp = await call('/coupons', 'POST', { code: 'TWTEST20', kind: 'percent', value: 10, min_order: 100, per_customer: 2, description: 'اختبار ٢' });
console.log('coupon', JSON.stringify(cp).slice(0, 120));
const menu = await j(await fetch(B + '/api/public/menu'));
const item = menu.items.find((i) => Number(i.price) > 100) || menu.items[0];
const siteOrder = await j(await fetch(B + '/api/public/orders', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ type: 'takeaway', customer_name: 'عميل تجربة الولاء', customer_phone: '01000000999', items: [{ item_id: item.id, qty: 2 }], coupon: 'TWTEST20' }),
}));
console.log('site order', JSON.stringify(siteOrder));
const id = siteOrder.order.id;
const paid = await call(`/orders/${id}/pay`, 'POST', { method: 'cash', points: 100, gift_card: 'GIFT-AZRQKTMM' });
const o = paid.order;
console.log('paid', JSON.stringify({ id: o.id, subtotal: o.subtotal, discount: o.discount, service: o.service, tax: o.tax, total: o.total, points_redeemed: o.points_redeemed, points_discount: o.points_discount, gift: o.gift_card_amount, earned: o.points_earned, loyalty: paid.loyalty }));
const acct = await call('/loyalty/accounts/22');
console.log('account', JSON.stringify({ points: acct.account.points, lifetime: acct.account.lifetime_points, tier: acct.account.tier }));
console.log('history', JSON.stringify(acct.history.map((h) => [h.kind, h.delta])));
const sum = await call('/loyalty/summary');
console.log('summary', JSON.stringify(sum.summary));
