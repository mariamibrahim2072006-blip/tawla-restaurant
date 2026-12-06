const B='https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return {raw:t.slice(0,300)}; } };
const mgr = (await j(await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'1234'})}))).token;
const H = {'content-type':'application/json', authorization:'Bearer '+mgr};
const ord = await j(await fetch(B+'/api/public/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'takeaway',customer_name:'عميل تجربة النموذج',customer_phone:'01077775555',items:[{item_id:2,qty:1}]})}));
await j(await fetch(B+`/api/orders/${ord.order.id}/pay`,{method:'POST',headers:H,body:JSON.stringify({method:'cash'})}));
console.log('code', ord.order.code, 'id', ord.order.id);
