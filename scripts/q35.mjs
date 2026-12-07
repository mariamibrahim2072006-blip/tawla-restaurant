const B='https://tawla-restaurant.vercel.app';
const r=await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'1234'})});
const j=await r.json(); const t=j.token;
console.log('login',r.status,!!t);
const H={'content-type':'application/json',authorization:'Bearer '+t};
const c=await fetch(B+'/api/crm/campaigns',{method:'POST',headers:H,body:JSON.stringify({name:'عرض تجربة النشر',channel:'in_app',audience_key:'all',message:'أهلاً {name}، عرض الليلة على المشويات'})});
const cj=await c.json(); console.log('create',c.status,JSON.stringify(cj).slice(0,300));
const id=cj.campaign?.id; if(!id){process.exit(1);}
const q=await fetch(B+`/api/crm/campaigns/${id}/queue`,{method:'POST',headers:H,body:'{}'});
console.log('queue',q.status,JSON.stringify(await q.json()));
const o=await fetch(B+'/api/public/offers'); const oj=await o.json();
console.log('offers',o.status,JSON.stringify(oj).slice(0,400));
