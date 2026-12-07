const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 400) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));
import fs from 'node:fs';
const secret = fs.readFileSync('/downloads/.secrets/cron', 'utf8').trim();

const c = await call('/crm/campaigns', 'POST', { name: 'عرض مجدول تجربة', channel: 'in_app', audience: 'all', message: 'أهلاً {name}، عرض الليلة على المشويات' });
const id = c.campaign.id;
const patch = await call(`/crm/campaigns/${id}`, 'PATCH', { status: 'scheduled', scheduled_at: new Date(Date.now() - 60000).toISOString() });
console.log('scheduled', JSON.stringify(patch).slice(0, 160));
const cron = await j(await fetch(B + '/api/cron/daily', { headers: { authorization: 'Bearer ' + secret } }));
console.log('cron', JSON.stringify(cron));
const list = await call('/crm/campaigns');
console.log('campaigns', JSON.stringify(list.campaigns.map((x) => [x.id, x.name, x.status, x.recipients, x.sends, x.notices])));
const offers = await j(await fetch(B + '/api/public/offers'));
console.log('offers', JSON.stringify(offers));
