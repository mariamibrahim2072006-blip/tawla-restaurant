const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 200) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));

console.log('tiers', JSON.stringify(await call('/loyalty/tiers')).slice(0, 200));
const summary = await call('/loyalty/summary');
console.log('summary', JSON.stringify(summary).slice(0, 300));

// a test customer for the whole flow
const cust = await call('/crm/customers', 'POST', { name: 'عميل تجربة الولاء', phone: '01000000999' });
console.log('customer', JSON.stringify(cust).slice(0, 200));
const customerId = cust.customer?.id;
if (!customerId) process.exit(1);

const coupon = await call('/coupons', 'POST', { code: 'TWTEST10', kind: 'percent', value: 10, min_order: 100, max_uses: 5, per_customer: 1, description: 'اختبار' });
console.log('coupon', JSON.stringify(coupon).slice(0, 200));
const gift = await call('/gift-cards', 'POST', { amount: 100, customer_id: customerId, note: 'اختبار' });
console.log('gift', JSON.stringify(gift).slice(0, 200));

// site order with the coupon
const menu = await j(await fetch(B + '/api/public/menu'));
const item = menu.items.find((i) => Number(i.price) > 100) || menu.items[0];
const siteOrder = await j(await fetch(B + '/api/public/orders', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ type: 'takeaway', customer_name: 'عميل تجربة الولاء', customer_phone: '01000000999', items: [{ item_id: item.id, qty: 2 }], coupon: 'TWTEST10' }),
}));
console.log('site order', JSON.stringify(siteOrder).slice(0, 300));
