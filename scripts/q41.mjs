const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));

const order = await call('/orders/115');
console.log('order before pay', JSON.stringify({ subtotal: order.order.subtotal, discount: order.order.discount, total: order.order.total, coupon_id: order.order.coupon_id }));

const adj = await call('/loyalty/accounts/22/adjust', 'POST', { points: 300, note: 'رصيد تجربة' });
console.log('adjust', JSON.stringify(adj));

const preview = await call('/loyalty/preview', 'POST', { subtotal: Number(order.order.subtotal), points: 100, phone: '01000000999' });
console.log('preview', JSON.stringify(preview));

const paid = await call('/orders/115/pay', 'POST', { method: 'cash', points: 100, gift_card: 'GIFT-JGNSDQRB' });
console.log('pay', JSON.stringify(paid).slice(0, 400));

const acct = await call('/loyalty/accounts/22');
console.log('account', JSON.stringify({ points: acct.account.points, lifetime: acct.account.lifetime_points, tier: acct.account.tier, history: acct.history.map((h) => [h.kind, h.delta, h.reason]) }));

const cps = await call('/coupons');
console.log('coupon usage', JSON.stringify(cps.coupons.map((c) => [c.code, c.used_count, c.redemptions])));
const gifts = await call('/gift-cards');
console.log('gift', JSON.stringify(gifts.gift_cards.map((g) => [g.code, g.balance, g.status])));
const sum = await call('/loyalty/summary');
console.log('summary', JSON.stringify(sum));
