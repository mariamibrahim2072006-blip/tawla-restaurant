const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 300) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));
const menu = await j(await fetch(B + '/api/public/menu'));
const kabab = menu.items.find((i) => i.name.includes('كباب'));
const kofte = menu.items.find((i) => i.name.includes('كفتة'));
const cat = kabab.category_id;
console.log('items', kabab.id, kofte.id, 'cat', cat);

console.log('p1', JSON.stringify(await call('/promotions', 'POST', { name: 'ساعة سعادة المشويات', kind: 'percent', scope: 'category', target_category_id: cat, value: 15, start_time: '00:00', end_time: '23:59', note: 'خصم ١٥٪ على المشويات' })).slice(0, 140));
console.log('p2', JSON.stringify(await call('/promotions', 'POST', { name: 'اشترِ ٢ واحصل ١', kind: 'bogo', scope: 'item', target_item_id: kofte.id, buy_qty: 2, get_qty: 1 })).slice(0, 140));
const prev = await call('/promotions/preview', 'POST', { items: [{ item_id: kofte.id, qty: 3 }] });
console.log('preview 3x kofte', JSON.stringify(prev));
const combo = await call('/combos', 'POST', { name: 'وجبة كباب وكفتة', price: 350, category_id: cat, components: [{ item_id: kabab.id, qty: 1 }, { item_id: kofte.id, qty: 1 }] });
console.log('combo', JSON.stringify(combo).slice(0, 200));
const cl = await call('/combos');
console.log('combos list', JSON.stringify(cl.combos.map((c) => [c.name, c.price, c.components.length])));
