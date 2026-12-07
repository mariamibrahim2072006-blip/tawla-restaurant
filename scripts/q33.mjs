const B='https://tawla-restaurant-djvxcrr4e-mariam-b9a6.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return {raw:t.slice(0,200)}; } };
const mgr = (await j(await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'1234'})}))).token;
const H = {'content-type':'application/json', authorization:'Bearer '+mgr};
const c = await j(await fetch(B+'/api/crm/campaigns',{method:'POST',headers:H,body:JSON.stringify({name:'اختبار النشر',channel:'in_app',audience:'all',message:'عرض اختبار'})}));
const q = await j(await fetch(B+`/api/crm/campaigns/${c.campaign.id}/queue`,{method:'POST',headers:H}));
console.log('deployment-direct queue', JSON.stringify(q));
