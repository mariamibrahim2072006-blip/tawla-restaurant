import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const B='https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return {raw:t.slice(0,300)}; } };
const mgr = (await j(await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'1234'})}))).token;
const H = {'content-type':'application/json', authorization:'Bearer '+mgr};
// opt two real customers in so a campaign has someone to prepare for
const ids = (await sql("select id from customers where deleted_at is null order by id limit 2", [])).map(r=>r.id);
for (const id of ids) await fetch(B+`/api/crm/customers/${id}`,{method:'PATCH',headers:H,body:JSON.stringify({accepts_marketing:true})});
const aud = await j(await fetch(B+'/api/crm/audiences',{headers:H}));
console.log('new audience', JSON.stringify(aud.audiences.find(a=>a.key==='new')));
const c = await j(await fetch(B+'/api/crm/campaigns',{method:'POST',headers:H,body:JSON.stringify({name:'عرض المشويات',channel:'sms',audience:'new',message:'أهلاً {name}، الليلة عرض على المشويات — اطلب من طاولة'})}));
const q = await j(await fetch(B+`/api/crm/campaigns/${c.campaign.id}/queue`,{method:'POST',headers:H}));
console.log('queue', JSON.stringify(q));
const d = await j(await fetch(B+`/api/crm/campaigns/${c.campaign.id}`,{headers:H}));
console.log('sends', d.sends.length, JSON.stringify(d.sends.map(s=>({n:s.customer_name,d:s.destination,st:s.status}))));
console.log('campaignId', c.campaign.id, 'optedIds', ids.join(','));
