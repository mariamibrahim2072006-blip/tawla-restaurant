const B='https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return {raw:t.slice(0,300)}; } };
const mgr = (await j(await fetch(B+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:'1234'})}))).token;
const H = {'content-type':'application/json', authorization:'Bearer '+mgr};
// 1. a real paid order to review
const ord = await j(await fetch(B+'/api/public/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'takeaway',customer_name:'عميل تجربة التقييم',customer_phone:'01077776666',items:[{item_id:1,qty:1}]})}));
const orderId = ord.order?.id;
const pay = await j(await fetch(B+`/api/orders/${orderId}/pay`,{method:'POST',headers:H,body:JSON.stringify({method:'cash'})}));
console.log('order', orderId, ord.order?.code, 'paid', pay.order?.status);
// 2. the customer rates it from the tracking card
const rev = await j(await fetch(B+'/api/public/reviews',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:ord.order?.code,phone:'01077776666',rating:5,comment:'الأكل كان ممتاز والتوصيل سريع'})}));
console.log('review', JSON.stringify(rev).slice(0,200));
// 3. the manager answers it
const list = await j(await fetch(B+'/api/crm/reviews',{headers:H}));
console.log('reviews list', list.count, 'avg', list.average, 'unreplied', list.unreplied);
const reply = await j(await fetch(B+`/api/crm/reviews/${list.reviews[0].id}/reply`,{method:'POST',headers:H,body:JSON.stringify({reply:'شكراً لك، يسعدنا أن التجربة أعجبتك'})}));
console.log('reply', JSON.stringify(reply).slice(0,160));
// 4. a complaint ticket with a first message
const tk = await j(await fetch(B+'/api/crm/tickets',{method:'POST',headers:H,body:JSON.stringify({subject:'تأخر الطلب ٢٠ دقيقة',category:'complaint',priority:'high',customer_id:list.reviews[0].customer_id,body:'العميل اتصل يقول الطلب اتأخر'})}));
console.log('ticket', JSON.stringify(tk).slice(0,160));
const msg = await j(await fetch(B+`/api/crm/tickets/${tk.ticket?.id}/messages`,{method:'POST',headers:H,body:JSON.stringify({body:'اعتذرنا للعميل وخصمنا ٥٠ ج.م على الطلب القادم'})}));
console.log('message', JSON.stringify(msg).slice(0,120));
const tks = await j(await fetch(B+'/api/crm/tickets',{headers:H}));
console.log('tickets', tks.count, JSON.stringify(tks.counts));
// 5. the communication log on the customer profile
const prof = await j(await fetch(B+`/api/crm/customers/${list.reviews[0].customer_id}`,{headers:H}));
console.log('comms', JSON.stringify(prof.communications));
console.log('orderCode', ord.order?.code, 'customerId', list.reviews[0].customer_id, 'ticketId', tk.ticket?.id);
