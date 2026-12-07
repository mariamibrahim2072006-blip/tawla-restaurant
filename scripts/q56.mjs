const B = 'https://tawla-restaurant.vercel.app';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 400) }; } };
const login = await j(await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) }));
const H = { 'content-type': 'application/json', authorization: 'Bearer ' + login.token };
const call = async (p, method = 'GET', body) => j(await fetch(B + '/api' + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined }));

console.log('content get', JSON.stringify(await call('/site/content')).slice(0, 200));
console.log('patch', JSON.stringify(await call('/site/content', 'PATCH', { hero_title: 'مشويات على الفحم كل يوم', hero_subtitle: 'اطلب أونلاين واستلم من الفرع في ٢٠ دقيقة', seo_title: 'طاولة — مشويات على الفحم', seo_description: 'مطعم طاولة: مشويات وبرجر ومقبلات، اطلب أونلاين مع توصيل أو استلام.', seo_keywords: 'مشويات, برجر, توصيل, مطعم' })));
const b = await call('/site/banners', 'POST', { title: 'ساعة السعادة من ٤ إلى ٧', subtitle: 'خصم ١٥٪ على المشويات', position: 'top' });
console.log('banner', JSON.stringify(b).slice(0, 150));
const pub = await j(await fetch(B + '/api/public/banners'));
console.log('public banners', JSON.stringify(pub));
const st = await j(await fetch(B + '/api/public/settings'));
console.log('public settings keys', JSON.stringify({ hero: st.hero_title, seo: st.seo_title }));
const sm = await fetch(B + '/sitemap.xml'); console.log('sitemap', sm.status, (await sm.text()).slice(0, 180));
const rb = await fetch(B + '/robots.txt'); console.log('robots', rb.status, (await rb.text()).slice(0, 120));
