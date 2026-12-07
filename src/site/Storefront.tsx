import { useEffect, useMemo, useState } from 'react';

type Category = { id: number; name: string };
type Item = { id: number; category_id: number | null; name: string; description: string | null; price: string; image_url: string | null; prep_minutes: number };
type Settings = {
  restaurant_name: string; currency: string; tax_rate: number; service_rate: number; delivery_fee: number;
  phone: string | null; address: string | null; hours: string | null;
  hero_title?: string | null; hero_subtitle?: string | null; about_text?: string | null;
  seo_title?: string | null; seo_description?: string | null; seo_keywords?: string | null; og_image?: string | null;
};
type Line = { item: Item; qty: number };
type Placed = { code: string; total: string; status: string };

const money = (v: number | string, currency = 'ج.م') =>
  `${Number(v || 0).toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

const apiBase = '/api';
async function get<T>(path: string): Promise<T> {
  const r = await fetch(apiBase + path);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as any).error || 'تعذر تحميل البيانات');
  return body as T;
}

export default function Storefront() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [cat, setCat] = useState<number | 'all'>('all');
  const [q, setQ] = useState('');
  const [lines, setLines] = useState<Record<number, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [type, setType] = useState<'takeaway' | 'delivery'>('takeaway');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [track, setTrack] = useState<any>(null);
  // Reservation form (section 7). The whole block disappears when the restaurant
  // switches storefront.reservations off, so the site never offers what does not exist.
  const [resDay, setResDay] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }));
  const [resParty, setResParty] = useState('2');
  const [resTime, setResTime] = useState('');
  const [resSlots, setResSlots] = useState<{ time: string; free: number; available: boolean }[]>([]);
  const [resOff, setResOff] = useState(false);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resNotes, setResNotes] = useState('');
  const [resBusy, setResBusy] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [resDone, setResDone] = useState<{ code: string; time: string; table_label: string | null } | null>(null);
  const [trackErr, setTrackErr] = useState<string | null>(null);
  const [offers, setOffers] = useState<{ name: string; message: string }[]>([]);
  const [banners, setBanners] = useState<{ id: number; title: string; subtitle: string | null; image_url: string | null; link_url: string | null; position: string }[]>([]);
  const [stars, setStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [rateBusy, setRateBusy] = useState(false);
  const [coupon, setCoupon] = useState('');
  const [couponInfo, setCouponInfo] = useState<{ valid?: boolean; discount?: number; error?: string; kind?: string; value?: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [s, m, o] = await Promise.all([
          get<Settings>('/public/settings'),
          get<{ categories: Category[]; items: Item[] }>('/public/menu'),
          get<{ offers: { name: string; message: string }[] }>('/public/offers').catch(() => ({ offers: [] })),
        ]);
        const bn = await get<{ banners: any[] }>('/public/banners').catch(() => ({ banners: [] }));
        setBanners(bn.banners || []);
        setSettings(s);
        setCategories(m.categories);
        setItems(m.items);
        setOffers(o.offers || []);
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }, []);

  useEffect(() => {
    if (!settings) return;
    const title = settings.seo_title || `${settings.restaurant_name || 'طاولة'} — اطلب أونلاين`;
    document.title = title;
    const setMeta = (name: string, content?: string | null) => {
      if (!content) return;
      let el = document.querySelector(`meta[name="${name}"], meta[property="${name}"]`) as HTMLMetaElement | null;
      if (!el) { el = document.createElement('meta'); el.setAttribute(name.startsWith('og:') ? 'property' : 'name', name); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    setMeta('description', settings.seo_description);
    setMeta('keywords', settings.seo_keywords);
    setMeta('og:title', title);
    setMeta('og:description', settings.seo_description);
    setMeta('og:image', settings.og_image);
    setMeta('og:type', 'restaurant');
  }, [settings]);

  const currency = settings?.currency === 'EGP' ? 'ج.م' : settings?.currency || 'ج.م';
  const visible = useMemo(
    () => items.filter((i) => (cat === 'all' || i.category_id === cat) && (!q.trim() || i.name.includes(q.trim()) || (i.description || '').includes(q.trim()))),
    [items, cat, q],
  );
  const chosen: Line[] = useMemo(
    () => Object.entries(lines).filter(([, n]) => n > 0).map(([id, qty]) => ({ item: items.find((i) => i.id === Number(id))!, qty })).filter((l) => l.item),
    [lines, items],
  );
  const subtotal = chosen.reduce((s, l) => s + Number(l.item.price) * l.qty, 0);
  const couponDiscount = couponInfo?.valid ? Number(couponInfo.discount || 0) : 0;
  const netSub = Math.max(0, subtotal - couponDiscount);
  const service = settings ? (netSub * Number(settings.service_rate)) / 100 : 0;
  const tax = settings ? ((netSub + service) * Number(settings.tax_rate)) / 100 : 0;
  const delivery = type === 'delivery' ? Number(settings?.delivery_fee || 0) : 0;
  const total = netSub + service + tax + delivery;
  const count = chosen.reduce((s, l) => s + l.qty, 0);

  const add = (id: number) => setLines((p) => ({ ...p, [id]: (p[id] || 0) + 1 }));
  const dec = (id: number) => setLines((p) => ({ ...p, [id]: Math.max(0, (p[id] || 0) - 1) }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`${apiBase}/public/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type,
          customer_name: name,
          customer_phone: phone,
          address,
          notes,
          items: chosen.map((l) => ({ item_id: l.item.id, qty: l.qty })),
          coupon: couponInfo?.valid ? coupon.trim().toUpperCase() : undefined,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as any).error || 'تعذر إرسال الطلب');
      setPlaced((body as any).order);
      setLines({});
      setCheckout(false);
      setCartOpen(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const lookUp = async () => {
    setTrackErr(null);
    setTrack(null);
    try {
      const r = await fetch(`${apiBase}/public/orders/${encodeURIComponent(trackCode.trim())}?phone=${encodeURIComponent(trackPhone.trim())}`);
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as any).error || 'لا يوجد طلب');
      setTrack((body as any).order);
    } catch (e: any) {
      setTrackErr(e.message);
    }
  };

  const sendReview = async () => {
    if (!track) return;
    setRateBusy(true);
    setRateMsg(null);
    try {
      const r = await fetch(`${apiBase}/public/reviews`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: track.code, phone: trackPhone.trim(), rating: stars, comment: rateComment }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as any).error || 'تعذر إرسال التقييم');
      setTrack({ ...track, review: (body as any).review });
      setRateMsg('شكراً لتقييمك');
      setRateComment('');
    } catch (e: any) {
      setRateMsg(e.message);
    } finally {
      setRateBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`${apiBase}/public/reservations/availability?date=${resDay}&party_size=${resParty}`);
        const body = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.status === 503) { setResOff(true); return; }
        setResOff(false);
        setResSlots(Array.isArray(body.slots) ? body.slots : []);
        const first = (body.slots || []).find((x: any) => x.available);
        setResTime((prev: string) => (prev && (body.slots || []).some((x: any) => x.time === prev && x.available) ? prev : first ? first.time : ''));
      } catch { if (alive) setResOff(true); }
    })();
    return () => { alive = false; };
  }, [resDay, resParty]);

  const bookTable = async () => {
    setResBusy(true);
    setResError(null);
    try {
      const r = await fetch(`${apiBase}/public/reservations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: resName, phone: resPhone, date: resDay, time: resTime, party_size: Number(resParty), notes: resNotes }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || 'تعذر إتمام الحجز');
      setResDone({ code: body.reservation.code, time: body.reservation.time, table_label: body.reservation.table_label });
      setResName(''); setResPhone(''); setResNotes('');
    } catch (e: any) {
      setResError(e.message);
    } finally {
      setResBusy(false);
    }
  };

  const statusLabel: Record<string, string> = {
    open: 'تم استلام الطلب',
    preparing: 'قيد التحضير',
    ready: 'جاهز',
    served: 'تم التسليم',
    paid: 'مكتمل ومدفوع',
    cancelled: 'ملغي',
  };

  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur border-b border-ink-100">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center gap-3">
          <div className="grid place-items-center w-10 h-10 rounded-2xl bg-ember-500 text-gold-300 font-display font-extrabold ring-1 ring-gold-400/40">ط</div>
          <div className="min-w-0">
            <div className="font-extrabold leading-tight truncate">{settings?.restaurant_name || 'مطعم الطاولة'}</div>
            <div className="text-[11px] text-ink-400">اطلب أونلاين · توصيل أو استلام</div>
          </div>
          <div className="flex-1" />
          <button onClick={() => setCartOpen(true)} className="relative btn-primary">
            السلة
            {count > 0 && <span className="absolute -top-2 -left-2 min-w-[20px] h-5 px-1 rounded-full bg-gold-400 text-ember-900 text-[11px] font-extrabold grid place-items-center">{count}</span>}
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-8">
        <div className="w-16 h-px bg-gold-400 mb-5" />
        <h1 className="text-4xl sm:text-5xl leading-[1.3] max-w-2xl">{settings?.hero_title || 'من مطبخنا إلى بابك'}</h1>
        <p className="mt-3 text-ink-500 max-w-xl leading-relaxed">
          {settings?.hero_subtitle || 'اختر أصنافك، أكمل الطلب في دقيقة، وتابع حالته برقم الطلب. كل طلب يصل إلى الكاشير والمطبخ مباشرة.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3 text-[12px] text-ink-500">
          {settings?.hours && <span className="chip bg-ink-50 border border-ink-100">ساعات العمل: {settings.hours}</span>}
          {settings?.phone && <span className="chip bg-ink-50 border border-ink-100" dir="ltr">{settings.phone}</span>}
          <span className="chip bg-ink-50 border border-ink-100">رسوم التوصيل {money(settings?.delivery_fee || 0, currency)}</span>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pb-24">
        {banners.filter((b) => b.position === 'top').map((b) => (
          <div key={b.id} className="mb-4 rounded-2xl border border-gold-300/60 bg-gold-50/50 px-4 py-3">
            <div className="font-extrabold text-[15px]">{b.title}</div>
            {b.subtitle && <div className="text-[12px] text-ink-500 mt-0.5">{b.subtitle}</div>}
            {b.link_url && <a href={b.link_url} className="text-[12px] font-bold text-ember-600 underline mt-1 inline-block">اعرف المزيد</a>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <button onClick={() => setCat('all')} className={`rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === 'all' ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>الكل</button>
          {categories.map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={`rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === c.id ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>{c.name}</button>
          ))}
          <div className="flex-1" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن صنف…" className="field max-w-[220px]" />
        </div>

        {offers.length > 0 && (
          <div className="mb-5 grid gap-2 sm:grid-cols-2">
            {offers.map((o, i) => (
              <div key={i} className="rounded-2xl border border-ember-200 bg-ember-50 p-4">
                <div className="text-[13px] font-extrabold text-ember-700">{o.name}</div>
                <div className="text-[13px] text-ink-700 mt-1 whitespace-pre-wrap">{o.message.replace(/\{name\}/g, '')}</div>
              </div>
            ))}
          </div>
        )}

        {error && !placed && <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold px-4 py-3">{error}</div>}

        {placed && (
          <div className="mb-6 card p-5 border-gold-400/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center text-lg">✓</div>
              <div>
                <div className="font-extrabold">تم إرسال طلبك {placed.code}</div>
                <div className="text-[12px] text-ink-500">الإجمالي {money(placed.total, currency)} — وصل إلى الكاشير، وسيتابع المطبخ التحضير.</div>
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((i) => (
            <article key={i.id} className="card p-4 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-extrabold text-[15px] leading-snug">{i.name}</h3>
                <span className="num text-[15px] font-extrabold text-ember-500 whitespace-nowrap">{money(i.price, currency)}</span>
              </div>
              {i.description && <p className="mt-1.5 text-[12px] text-ink-500 leading-relaxed flex-1">{i.description}</p>}
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] text-ink-400">{i.prep_minutes} دقيقة تحضير</span>
                {lines[i.id] ? (
                  <div className="flex items-center gap-2">
                    <button onClick={() => dec(i.id)} className="w-8 h-8 rounded-lg bg-ink-50 text-ink-700 font-extrabold">−</button>
                    <span className="num font-extrabold w-5 text-center">{lines[i.id]}</span>
                    <button onClick={() => add(i.id)} className="w-8 h-8 rounded-lg bg-ember-500 text-white font-extrabold">+</button>
                  </div>
                ) : (
                  <button onClick={() => add(i.id)} className="btn-outline text-[12px] py-2">أضف</button>
                )}
              </div>
            </article>
          ))}
          {!visible.length && !error && <div className="card p-8 text-center text-ink-400 col-span-full">لا توجد أصناف مطابقة</div>}
        </div>

        <section className="mt-12 card p-5">
          <h2 className="text-xl">تابع طلبك</h2>
          <p className="text-[12px] text-ink-500 mt-1">أدخل رقم الطلب ورقم الهاتف الذي استخدمته.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder="ORD-1099" className="field max-w-[180px]" dir="ltr" />
            <input value={trackPhone} onChange={(e) => setTrackPhone(e.target.value)} placeholder="01xxxxxxxxx" className="field max-w-[200px]" dir="ltr" />
            <button onClick={lookUp} className="btn-dark">تحقق</button>
          </div>
          {trackErr && <div className="mt-3 text-[13px] text-rose-600 font-semibold">{trackErr}</div>}
          {track && (
            <div className="mt-4 rounded-xl bg-ink-50 border border-ink-100 p-4">
              <div className="flex items-center justify-between">
                <span className="font-extrabold num">{track.code}</span>
                <span className="chip bg-emerald-50 text-emerald-700">{statusLabel[track.status] || track.status}</span>
              </div>
              <ul className="mt-2 text-[13px] text-ink-600 space-y-1">
                {track.items?.map((it: any, idx: number) => <li key={idx}>{it.qty} × {it.name}</li>)}
              </ul>
              <div className="mt-2 text-[13px] font-extrabold">الإجمالي {money(track.total, currency)}</div>
              {track.delivery && (
                <div className="mt-3 rounded-lg bg-surface border border-ink-100 p-3">
                  <div className="text-[12px] font-bold text-ink-600 mb-2">حالة التوصيل</div>
                  <div className="flex items-center gap-1">
                    {(['pending', 'assigned', 'picked_up', 'delivered'] as const).map((s, i) => {
                      const reached = ['pending', 'assigned', 'picked_up', 'delivered'].indexOf(track.delivery.status) >= i;
                      return (
                        <div key={s} className="flex-1">
                          <div className={`h-1.5 rounded-full ${reached ? 'bg-ember-500' : 'bg-ink-100'}`} />
                          <div className={`mt-1 text-[10px] ${reached ? 'text-ink-700 font-bold' : 'text-ink-300'}`}>
                            {({ pending: 'بانتظار سائق', assigned: 'مع السائق', picked_up: 'في الطريق', delivered: 'تم التسليم' } as Record<string, string>)[s]}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {track.delivery.status === 'failed' && (
                    <div className="mt-2 text-[12px] text-rose-600 font-semibold">تعذر التوصيل{track.delivery.failed_reason ? ` · ${track.delivery.failed_reason}` : ''} — سيتواصل معك المطعم.</div>
                  )}
                  {track.delivery.estimated_at && track.delivery.status !== 'delivered' && track.delivery.status !== 'failed' && (
                    <div className="mt-2 text-[12px] text-ink-500">
                      الوصول المتوقع: <b className="num">{new Date(track.delivery.estimated_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</b>
                    </div>
                  )}
                  {track.delivery.driver_name && track.delivery.status !== 'delivered' && (
                    <div className="text-[12px] text-ink-500">السائق: <b>{track.delivery.driver_name}</b></div>
                  )}
                  {track.delivery.delivered_at && (
                    <div className="mt-1 text-[12px] text-emerald-700 font-semibold">تم التسليم {new Date(track.delivery.delivered_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</div>
                  )}
                </div>
              )}
              {track.status === 'paid' && !track.review && (
                <div className="mt-3 rounded-lg bg-surface border border-ink-100 p-3">
                  <div className="text-[12px] font-bold text-ink-600 mb-1">قيّم تجربتك</div>
                  <div className="flex items-center gap-1 mb-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setStars(n)} aria-label={`${n} نجوم`}
                        className={`text-2xl leading-none ${n <= stars ? 'text-amber-500' : 'text-ink-200'}`}>★</button>
                    ))}
                  </div>
                  <textarea value={rateComment} onChange={(e) => setRateComment(e.target.value)} rows={2}
                    placeholder="اكتب ملاحظتك (اختياري)" className="field w-full text-[13px]" />
                  <div className="mt-2 flex items-center gap-2">
                    <button onClick={sendReview} disabled={rateBusy} className="btn-dark text-[12px]">{rateBusy ? 'جاري الإرسال…' : 'إرسال التقييم'}</button>
                    {rateMsg && <span className="text-[12px] text-ink-500">{rateMsg}</span>}
                  </div>
                </div>
              )}
              {track.review && (
                <div className="mt-3 rounded-lg bg-ink-50 border border-ink-100 p-3 text-[12px]">
                  <div className="text-amber-500 font-bold">{'★'.repeat(Number(track.review.rating))}<span className="text-ink-200">{'★'.repeat(5 - Number(track.review.rating))}</span></div>
                  {track.review.comment && <div className="text-ink-600 mt-1">{track.review.comment}</div>}
                  {track.review.reply && <div className="text-ink-500 mt-1">رد المطعم: {track.review.reply}</div>}
                </div>
              )}
            </div>
          )}
        </section>
        {!resOff && (
          <section className="mt-12 card p-5">
            <h2 className="text-xl">احجز طاولتك</h2>
            <p className="text-[12px] text-ink-500 mt-1">اختر اليوم وعدد الضيوف، وحدد الوقت المتاح. الحجز يصل مباشرة إلى الصالة.</p>
            {resDone ? (
              <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                <div className="font-extrabold">تم تسجيل حجزك <span className="num">{resDone.code}</span></div>
                <div className="text-[13px] text-ink-600 mt-1">
                  {resDay} · {resDone.time} · {resParty} أفراد{resDone.table_label ? ` · ${resDone.table_label}` : ''}
                </div>
                <div className="text-[12px] text-ink-500 mt-1">احتفظ بالكود لتأكيد الحجز أو تعديله على الهاتف.</div>
                <button className="btn-ghost mt-3" onClick={() => setResDone(null)}>حجز آخر</button>
              </div>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input type="date" className="field max-w-[170px] num" value={resDay} onChange={(e) => setResDay(e.target.value)} />
                  <select className="field max-w-[150px]" value={resParty} onChange={(e) => setResParty(e.target.value)}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12].map((n) => <option key={n} value={n}>{n} أفراد</option>)}
                  </select>
                  <input className="field max-w-[180px]" value={resName} onChange={(e) => setResName(e.target.value)} placeholder="الاسم" />
                  <input className="field max-w-[180px] num" value={resPhone} onChange={(e) => setResPhone(e.target.value)} placeholder="رقم الهاتف" dir="ltr" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {resSlots.length === 0 && <span className="text-[13px] text-ink-400">لا توجد أوقات متاحة في هذا اليوم، جرّب يوماً آخر أو كلّمنا هاتفياً.</span>}
                  {resSlots.filter((sl) => sl.available).map((sl) => (
                    <button key={sl.time} onClick={() => setResTime(sl.time)}
                      className={`chip num border ${resTime === sl.time ? 'bg-ember-500 text-white border-ember-500' : 'bg-ink-50 border-ink-100 text-ink-600'}`}>
                      {sl.time}
                    </button>
                  ))}
                </div>
                <input className="field mt-3" value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="ملاحظات (اختياري)" />
                {resError && <div className="mt-3 text-[13px] text-rose-600 font-semibold">{resError}</div>}
                <button onClick={bookTable} disabled={resBusy || !resTime || !resName || !resPhone} className="btn-primary mt-3 disabled:opacity-50">
                  {resBusy ? 'جاري الحجز…' : 'تأكيد الحجز'}
                </button>
              </>
            )}
          </section>
        )}
      </main>

      {(cartOpen || checkout) && (
        <div className="fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-sm" onClick={() => { setCartOpen(false); setCheckout(false); }}>
          <div className="absolute inset-y-0 left-0 w-full sm:max-w-md bg-surface shadow-pop p-5 overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl">{checkout ? 'إتمام الطلب' : 'سلة الطلبات'}</h2>
              <button onClick={() => { setCartOpen(false); setCheckout(false); }} className="w-9 h-9 rounded-xl bg-ink-50 text-ink-500">✕</button>
            </div>

            {!chosen.length && <p className="mt-6 text-sm text-ink-400">السلة فارغة، اختر صنفاً من المنيو.</p>}

            {!checkout && chosen.length > 0 && (
              <>
                <ul className="mt-4 space-y-2">
                  {chosen.map((l) => (
                    <li key={l.item.id} className="flex items-center justify-between rounded-xl border border-ink-100 p-3">
                      <div>
                        <div className="font-bold text-[13px]">{l.item.name}</div>
                        <div className="text-[11px] text-ink-400 num">{money(l.item.price, currency)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => dec(l.item.id)} className="w-7 h-7 rounded-md bg-ink-50 font-extrabold">−</button>
                        <span className="num font-extrabold">{l.qty}</span>
                        <button onClick={() => add(l.item.id)} className="w-7 h-7 rounded-md bg-ember-500 text-white font-extrabold">+</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 space-y-1 text-[13px] text-ink-600">
                  <div className="flex justify-between"><span>المجموع</span><span className="num">{money(subtotal, currency)}</span></div>
                  <div className="flex justify-between"><span>خدمة {settings?.service_rate}%</span><span className="num">{money(service, currency)}</span></div>
                  <div className="flex justify-between"><span>ضريبة {settings?.tax_rate}%</span><span className="num">{money(tax, currency)}</span></div>
                  <div className="flex justify-between font-extrabold text-ink-900 pt-2 border-t border-ink-100"><span>الإجمالي</span><span className="num">{money(total, currency)}</span></div>
                </div>
                <button onClick={() => setCheckout(true)} className="btn-primary w-full mt-4 py-3">متابعة الطلب</button>
              </>
            )}

            {checkout && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {([['takeaway', 'استلام من الفرع'], ['delivery', 'توصيل']] as const).map(([k, label]) => (
                    <button key={k} onClick={() => setType(k)} className={`rounded-xl border-2 py-2.5 text-[13px] font-bold ${type === k ? 'border-ember-500 bg-ember-50 text-ember-700' : 'border-ink-100 text-ink-500'}`}>{label}</button>
                  ))}
                </div>
                <div>
                  <label className="label">الاسم</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} className="field" />
                </div>
                <div>
                  <label className="label">رقم الهاتف</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="field" dir="ltr" placeholder="01xxxxxxxxx" />
                </div>
                {type === 'delivery' && (
                  <div>
                    <label className="label">العنوان</label>
                    <textarea value={address} onChange={(e) => setAddress(e.target.value)} className="field" rows={2} />
                  </div>
                )}
                <div>
                  <label className="label">ملاحظات (اختياري)</label>
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} className="field" />
                </div>
                <div>
                  <label className="label">كود الخصم (اختياري)</label>
                  <div className="flex gap-2">
                    <input value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setCouponInfo(null); }} className="field num flex-1" placeholder="TW-XXXXXX" />
                    <button
                      className="btn-outline shrink-0"
                      disabled={couponBusy || !coupon.trim()}
                      onClick={async () => {
                        setCouponBusy(true);
                        try {
                          const r = await fetch(`${apiBase}/public/coupon`, {
                            method: 'POST',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({ code: coupon, subtotal, phone }),
                          });
                          setCouponInfo(await r.json());
                        } catch {
                          setCouponInfo({ error: 'تعذر التحقق من الكود' });
                        } finally { setCouponBusy(false); }
                      }}
                    >
                      تطبيق
                    </button>
                  </div>
                  {couponInfo?.valid && (
                    <p className="text-[11px] font-bold text-emerald-600 mt-1">
                      تم تطبيق الخصم: {money(Number(couponInfo.discount || 0), currency)}
                    </p>
                  )}
                  {couponInfo?.error && <p className="text-[11px] font-bold text-rose-600 mt-1">{couponInfo.error}</p>}
                </div>
                <div className="rounded-xl bg-ink-50 p-3 text-[13px]">
                  <div className="flex justify-between"><span>الأصناف</span><span className="num">{count}</span></div>
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-bold"><span>خصم الكود</span><span className="num">- {money(couponDiscount, currency)}</span></div>
                  )}
                  <div className="flex justify-between"><span>رسوم التوصيل</span><span className="num">{money(delivery, currency)}</span></div>
                  <div className="flex justify-between font-extrabold mt-1"><span>الإجمالي</span><span className="num">{money(total, currency)}</span></div>
                  <div className="text-[11px] text-ink-400 mt-1">الدفع عند الاستلام أو في الفرع.</div>
                </div>
                {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-semibold px-3 py-2">{error}</div>}
                <button onClick={submit} disabled={busy || !chosen.length} className="btn-primary w-full py-3">
                  {busy ? 'جاري الإرسال…' : 'تأكيد الطلب'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <footer className="border-t border-ink-100 py-8 text-center text-[12px] text-ink-400">
        {settings?.address || 'القاهرة الجديدة'} · © 2026 {settings?.restaurant_name || 'طاولة'}
      </footer>
    </div>
  );
}
