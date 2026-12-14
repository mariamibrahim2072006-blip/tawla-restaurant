import { useEffect, useMemo, useState } from 'react';
import { Chefs, Featured, Gallery, Hero, Icon, Journal, Lightbox, Newsletter, Offers, Reviews, SITE_CSS, SectionHead, Story } from './sections';
import { SiteFooter, Visit } from './visit';
import { ItemDialog } from './ItemDialog';
import { ArticleView } from './ArticleView';
import Account from './Account';
import type { Article, ArticleSummary, CartLine, Category, Chef, DayHours, GalleryImage, Item, Review, Settings, SiteContent } from './types';
import { DIET_LABEL, money } from './types';

const apiBase = '/api';
async function get<T>(path: string): Promise<T> {
  const r = await fetch(apiBase + path);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as any).error || 'تعذر تحميل البيانات');
  return body as T;
}

type SavedLine = { item_id: number; qty: number; variant_id: number | null; modifiers: number[] };
const CART_KEY = 'tawla-site-cart';

export default function Storefront() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [site, setSite] = useState<SiteContent | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [chefs, setChefs] = useState<Chef[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [hours, setHours] = useState<DayHours[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState({ average: 0, count: 0 });
  const [offers, setOffers] = useState<{ name: string; message: string }[]>([]);
  const [banners, setBanners] = useState<{ id: number; title: string; subtitle: string | null; link_url: string | null; position: string }[]>([]);
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cat, setCat] = useState<number | 'all'>('all');
  const [q, setQ] = useState('');
  const [diet, setDiet] = useState<string | null>(null);
  const [sort, setSort] = useState<'default' | 'price_asc' | 'price_desc' | 'popular'>('default');
  const [dialogItem, setDialogItem] = useState<Item | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);

  const [lines, setLines] = useState<CartLine[]>([]);
  const [drawer, setDrawer] = useState<'cart' | 'checkout' | null>(null);
  const [type, setType] = useState<'takeaway' | 'delivery'>('takeaway');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponInfo, setCouponInfo] = useState<{ valid?: boolean; discount?: number; error?: string } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [zones, setZones] = useState<{ id: number; name: string; fee: number; min_order: number; eta_min: number | null }[]>([]);
  const [slots, setSlots] = useState<{ at: string; label: string }[]>([]);
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [scheduledFor, setScheduledFor] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<{ id: number; label: string | null; line1: string; area: string | null; city: string | null; is_default: boolean }[]>([]);
  const [giftCode, setGiftCode] = useState('');
  const [pointsBalance, setPointsBalance] = useState(0);
  const [usePoints, setUsePoints] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ code: string; total: string; status: string; gift_card_amount?: number; points_discount?: number } | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [track, setTrack] = useState<any>(null);
  const [trackErr, setTrackErr] = useState<string | null>(null);
  const [stars, setStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [rateBusy, setRateBusy] = useState(false);

  const [resDay, setResDay] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }));
  const [resParty, setResParty] = useState('2');
  const [resZone, setResZone] = useState('');
  const [resZones, setResZones] = useState<{ zone: string; seats: number }[]>([]);
  const [resTime, setResTime] = useState('');
  const [resSlots, setResSlots] = useState<{ time: string; free: number; available: boolean }[]>([]);
  const [resOff, setResOff] = useState(false);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resNotes, setResNotes] = useState('');
  const [resBusy, setResBusy] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [resDone, setResDone] = useState<{ code: string; time: string; table_label: string | null } | null>(null);

  // One load: the menu, the story, the gallery, the journal and the guest reviews.
  useEffect(() => {
    (async () => {
      try {
        const [st, menu, siteRes, rev] = await Promise.all([
          get<Settings>('/public/settings'),
          get<{ categories: Category[]; items: Item[] }>('/public/menu'),
          get<{ content: SiteContent; chefs: Chef[]; gallery: GalleryImage[]; articles: ArticleSummary[]; hours: DayHours[] }>('/public/site'),
          get<{ reviews: Review[]; count: number; average: number }>('/public/reviews').catch(() => ({ reviews: [], count: 0, average: 0 })),
        ]);
        setSettings(st);
        setCategories(menu.categories);
        setItems(menu.items);
        setSite(siteRes.content);
        setChefs(siteRes.chefs || []);
        setGallery(siteRes.gallery || []);
        setArticles(siteRes.articles || []);
        setHours(siteRes.hours || []);
        setReviews(rev.reviews || []);
        setRating({ average: rev.average || 0, count: rev.count || 0 });
        const opts = await get<{ zones: any[]; slots: any[] }>('/public/checkout-options').catch(() => ({ zones: [], slots: [] }));
        setZones(opts.zones || []);
        setSlots(opts.slots || []);
        const [off, bn] = await Promise.all([
          get<{ offers: { name: string; message: string }[] }>('/public/offers').catch(() => ({ offers: [] })),
          get<{ banners: any[] }>('/public/banners').catch(() => ({ banners: [] })),
        ]);
        setOffers(off.offers || []);
        setBanners(bn.banners || []);
        const slug = new URLSearchParams(window.location.search).get('article');
        if (slug) {
          const a = await get<{ article: Article }>(`/public/articles/${encodeURIComponent(slug)}`);
          setArticle(a.article);
        }
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }, []);

  // A cart that survives a reload: only ids and quantities are stored, and the
  // prices are read from the menu again when it comes back.
  useEffect(() => {
    if (!items.length) return;
    let saved: SavedLine[] = [];
    try { saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch { saved = []; }
    if (!Array.isArray(saved) || !saved.length) return;
    const restored: CartLine[] = [];
    for (const s of saved) {
      const item = items.find((i) => i.id === Number(s.item_id));
      if (!item) continue;
      const variant = item.variants.find((v) => v.id === Number(s.variant_id)) || null;
      const addons = item.modifier_groups.flatMap((g) => g.options).filter((o) => (s.modifiers || []).includes(o.id));
      const unit = item.price + (variant ? variant.price_delta : 0) + addons.reduce((sum, a) => sum + a.price_delta, 0);
      restored.push({
        key: `${item.id}|${variant ? variant.id : 0}|${[...(s.modifiers || [])].sort((a, b) => a - b).join(',')}`,
        item, qty: Math.max(1, Math.min(20, Number(s.qty) || 1)), variant, addons, unit,
      });
    }
    setLines(restored);
  }, [items]);

  useEffect(() => {
    if (drawer !== 'checkout') return;
    const token = (() => { try { return localStorage.getItem('tawla-customer-token') || ''; } catch { return ''; } })();
    if (!token) { setSavedAddresses([]); return; }
    fetch(`${apiBase}/public/account/loyalty`, { headers: { authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : { account: null }))
      .then((b) => setPointsBalance(Number(b.account?.points || 0)))
      .catch(() => setPointsBalance(0));
    fetch(`${apiBase}/public/account/addresses`, { headers: { authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : { addresses: [] }))
      .then((b) => {
        const list = b.addresses || [];
        setSavedAddresses(list);
        const def = list.find((a: any) => a.is_default) || list[0];
        if (def && !address) setAddress([def.line1, def.area, def.city].filter(Boolean).join('، '));
      })
      .catch(() => setSavedAddresses([]));
  }, [drawer]);

  useEffect(() => {
    const saved: SavedLine[] = lines.map((l) => ({
      item_id: l.item.id, qty: l.qty, variant_id: l.variant ? l.variant.id : null, modifiers: l.addons.map((a) => a.id),
    }));
    try { localStorage.setItem(CART_KEY, JSON.stringify(saved)); } catch { /* private mode */ }
  }, [lines]);

  // Title, description and the structured data search engines read.
  useEffect(() => {
    if (!site) return;
    const title = article ? `${article.title} — ${site.restaurant_name}` : (settings?.seo_title || `${site.restaurant_name} — اطلب أونلاين`);
    document.title = title;
    const setMeta = (key: string, content?: string | null) => {
      if (!content) return;
      let el = document.querySelector(`meta[name="${key}"], meta[property="${key}"]`) as HTMLMetaElement | null;
      if (!el) { el = document.createElement('meta'); el.setAttribute(key.startsWith('og:') ? 'property' : 'name', key); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    setMeta('description', article?.excerpt || settings?.seo_description);
    setMeta('keywords', settings?.seo_keywords);
    setMeta('og:title', title);
    setMeta('og:description', article?.excerpt || settings?.seo_description);
    setMeta('og:image', article?.image_url || settings?.og_image);
    setMeta('og:type', article ? 'article' : 'restaurant');
    let ld = document.getElementById('tawla-ld') as HTMLScriptElement | null;
    if (!ld) { ld = document.createElement('script'); ld.id = 'tawla-ld'; ld.type = 'application/ld+json'; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: site.restaurant_name,
      description: settings?.seo_description || site.about_text,
      telephone: site.phone,
      email: site.email,
      address: { '@type': 'PostalAddress', streetAddress: site.address, addressCountry: 'EG' },
      servesCuisine: 'مشويات مصرية',
      priceRange: 'EGP',
      openingHours: site.hours,
      image: `${window.location.origin}/media/hero-poster.jpg`,
      hasMenu: `${window.location.origin}/site`,
      aggregateRating: rating.count ? { '@type': 'AggregateRating', ratingValue: rating.average, reviewCount: rating.count } : undefined,
    });
  }, [site, settings, article, rating]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`${apiBase}/public/reservations/availability?date=${resDay}&party_size=${resParty}&zone=${encodeURIComponent(resZone)}`);
        const body = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.status === 503) { setResOff(true); return; }
        setResOff(false);
        setResZones(Array.isArray(body.zones) ? body.zones : []);
        setResSlots(Array.isArray(body.slots) ? body.slots : []);
        const first = (body.slots || []).find((x: any) => x.available);
        setResTime((prev) => (prev && (body.slots || []).some((x: any) => x.time === prev && x.available) ? prev : first ? first.time : ''));
      } catch { if (alive) setResOff(true); }
    })();
    return () => { alive = false; };
  }, [resDay, resParty, resZone]);

  const currency = settings?.currency === 'EGP' ? 'ج.م' : settings?.currency || 'ج.م';
  const dietTags = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => i.dietary_tags.forEach((t) => set.add(t)));
    return [...set];
  }, [items]);

  const visible = useMemo(() => {
    const term = q.trim();
    let out = items.filter((i) =>
      (cat === 'all' || i.category_id === cat) &&
      (!diet || i.dietary_tags.includes(diet)) &&
      (!term || i.name.includes(term) || (i.description || '').includes(term) || (i.ingredients || '').includes(term)));
    if (sort === 'price_asc') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'price_desc') out = [...out].sort((a, b) => b.price - a.price);
    if (sort === 'popular') out = [...out].sort((a, b) => b.sold - a.sold);
    return out;
  }, [items, cat, diet, q, sort]);

  const featured = useMemo(() => {
    const picks = items.filter((i) => i.is_featured || i.chef_pick);
    const seen = new Set<number>();
    const out: Item[] = [];
    for (const i of [...picks, ...items.filter((x) => x.is_seasonal), ...items]) {
      if (seen.has(i.id)) continue;
      seen.add(i.id);
      out.push(i);
      if (out.length === 4) break;
    }
    return out;
  }, [items]);

  const suggestions = useMemo(() => {
    const inCart = new Set(lines.map((l) => l.item.id));
    const cats = new Set(lines.map((l) => l.item.category_id));
    const pool = items.filter((i) => !inCart.has(i.id));
    const near = pool.filter((i) => cats.has(i.category_id)).sort((a, b) => b.sold - a.sold);
    const rest = pool.sort((a, b) => b.sold - a.sold);
    const out: Item[] = [];
    for (const i of [...near, ...rest]) {
      if (out.some((x) => x.id === i.id)) continue;
      out.push(i);
      if (out.length === 3) break;
    }
    return out;
  }, [items, lines]);

  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const couponDiscount = couponInfo?.valid ? Number(couponInfo.discount || 0) : 0;
  const netSub = Math.max(0, subtotal - couponDiscount);
  const service = settings ? (netSub * Number(settings.service_rate)) / 100 : 0;
  const tax = settings ? ((netSub + service) * Number(settings.tax_rate)) / 100 : 0;
  const chosenZone = zones.find((z) => z.id === zoneId) || null;
  const delivery = type === 'delivery' ? (chosenZone ? chosenZone.fee : Number(settings?.delivery_fee || 0)) : 0;
  const total = netSub + service + tax + delivery;
  const count = lines.reduce((s, l) => s + l.qty, 0);

  const addLine = (line: CartLine) => {
    setLines((prev) => {
      const found = prev.find((l) => l.key === line.key);
      if (found) return prev.map((l) => (l.key === line.key ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l));
      return [...prev, line];
    });
    setDrawer('cart');
  };
  const bump = (key: string, d: number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: Math.max(0, Math.min(20, l.qty + d)) } : l)).filter((l) => l.qty > 0));
  };

  const pickItem = (it: Item) => {
    if (it.sold_out) return;
    if (!it.variants.length && !it.modifier_groups.length) {
      addLine({ key: `${it.id}|0|`, item: it, qty: 1, variant: null, addons: [], unit: it.price });
      return;
    }
    setDialogItem(it);
  };

  const submit = async () => {
    setBusy(true);
    setFormError(null);
    try {
      const r = await fetch(`${apiBase}/public/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type, customer_name: name, customer_phone: phone, address, notes,
          zone_id: type === 'delivery' && zoneId ? zoneId : undefined,
          scheduled_for: scheduledFor || undefined,
          gift_card: giftCode.trim() ? giftCode.trim().toUpperCase() : undefined,
          points: usePoints && pointsBalance > 0 ? pointsBalance : undefined,
          items: lines.map((l) => ({
            item_id: l.item.id, qty: l.qty,
            variant_id: l.variant ? l.variant.id : undefined,
            modifiers: l.addons.map((a) => a.id),
          })),
          coupon: couponInfo?.valid ? coupon.trim().toUpperCase() : undefined,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as any).error || 'تعذر إرسال الطلب');
      setPlaced((body as any).order);
      setLines([]);
      setDrawer(null);
      setCouponInfo(null);
      setCoupon('');
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const applyCoupon = async () => {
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

  const bookTable = async () => {
    setResBusy(true);
    setResError(null);
    try {
      const r = await fetch(`${apiBase}/public/reservations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: resName, phone: resPhone, date: resDay, time: resTime, party_size: Number(resParty), notes: resNotes, zone_pref: resZone || undefined }),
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

  const sendContact = async (v: { name: string; phone: string; email: string; body: string }) => {
    const r = await fetch(`${apiBase}/public/contact`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((body as any).error || 'تعذر إرسال الرسالة');
    return 'تم إرسال رسالتك، هنرد عليك في أقرب وقت.';
  };

  const subscribe = async (email: string) => {
    const r = await fetch(`${apiBase}/public/newsletter`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return (body as any).error || 'تعذر الاشتراك';
    return 'تم الاشتراك، أول رسالة توصلك قريب.';
  };

  const statusLabel: Record<string, string> = {
    open: 'تم استلام الطلب', preparing: 'قيد التحضير', ready: 'جاهز', served: 'تم التسليم', paid: 'مكتمل ومدفوع', cancelled: 'ملغي',
  };

  const cartOpen = drawer !== null;
  const siteReady = !!site;

  return (
    <div className="min-h-screen bg-bg">
      <style>{SITE_CSS}</style>

      <SiteHeader content={site} count={count} onCart={() => setDrawer('cart')} onAccount={() => setAccountOpen(true)} />

      {article && site ? (
        <ArticleView article={article} content={site} />
      ) : (
        <>
          {siteReady && <Hero content={site!} rating={rating} onOrder={() => { document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }); }} onBook={() => { document.getElementById('book')?.scrollIntoView({ behavior: 'smooth' }); }} />}

          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            {banners.filter((b) => b.position === 'top').map((b) => (
              <div key={b.id} className="mt-6 rounded-2xl border border-gold-300/60 bg-gold-100/40 px-4 py-3">
                <div className="font-extrabold text-[15px]">{b.title}</div>
                {b.subtitle && <div className="text-[12px] text-ink-500 mt-0.5">{b.subtitle}</div>}
                {b.link_url && <a href={b.link_url} className="text-[12px] font-bold text-ember-600 underline mt-1 inline-block">اعرف المزيد</a>}
              </div>
            ))}
            <div className="mt-6"><Offers offers={offers} /></div>
          </div>

          <Featured items={featured} currency={currency} onPick={pickItem} />

          <section id="menu" className="mx-auto max-w-6xl px-4 sm:px-6 pb-4">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <SectionHead eyebrow="المنيو" title="اطلب من المنيو" lead="كل صنف بسعره وسعراته، وتقدر تختار الحجم والإضافات قبل ما تضيفه للسلة." />
              <div className="flex items-center gap-2">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في المنيو…" className="field max-w-[220px]" />
                <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="field max-w-[150px] text-[13px]">
                  <option value="default">الترتيب الافتراضي</option>
                  <option value="popular">الأكثر طلباً</option>
                  <option value="price_asc">الأرخص أولاً</option>
                  <option value="price_desc">الأغلى أولاً</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button onClick={() => setCat('all')} className={`rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === 'all' ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>الكل</button>
              {categories.map((c) => (
                <button key={c.id} onClick={() => setCat(c.id)} className={`rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === c.id ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>{c.name}</button>
              ))}
              <span className="w-px h-6 bg-ink-100 mx-1" />
              {dietTags.map((t) => (
                <button key={t} onClick={() => setDiet(diet === t ? null : t)}
                  className={`chip border ${diet === t ? 'bg-gold-400 text-ember-900 border-gold-400' : 'bg-surface border-ink-200 text-ink-600'}`}>
                  {DIET_LABEL[t] || t}
                </button>
              ))}
            </div>

            {placed && (
              <div className="mt-5 card p-5 border-gold-400/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center text-lg">✓</div>
                  <div>
                    <div className="font-extrabold">تم إرسال طلبك {placed.code}</div>
                    <div className="text-[12px] text-ink-500">الإجمالي {money(placed.total, currency)} — وصل إلى الكاشير، وتقدر تتابعه برقم الطلب تحت.</div>
                    {(Number(placed.gift_card_amount) > 0 || Number(placed.points_discount) > 0) && (
                      <div className="text-[12px] text-emerald-700 mt-1 space-y-0.5">
                        {Number(placed.gift_card_amount) > 0 && <div>مدفوع ببطاقة الهدايا: <span className="num">{money(Number(placed.gift_card_amount), currency)}</span></div>}
                        {Number(placed.points_discount) > 0 && <div>خصم النقاط: <span className="num">{money(Number(placed.points_discount), currency)}</span></div>}
                        <div className="font-bold">المطلوب عند الاستلام: <span className="num">{money(Number(placed.total) - Number(placed.gift_card_amount || 0), currency)}</span></div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((i) => (
                <article key={i.id} className={`card p-4 flex flex-col ${i.sold_out ? 'opacity-60' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-extrabold text-[15px] leading-snug">{i.name}</h3>
                    <span className="num text-[15px] font-extrabold text-ember-500 whitespace-nowrap">{money(i.price, currency)}</span>
                  </div>
                  {i.description && <p className="mt-1.5 text-[12px] text-ink-500 leading-relaxed flex-1">{i.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {i.chef_pick && <span className="chip bg-gold-100 text-gold-600">اختيار الشيف</span>}
                    {i.is_seasonal && <span className="chip bg-sage-400/15 text-sage-600">موسم</span>}
                    {i.dietary_tags.map((t) => <span key={t} className="chip bg-ink-50 text-ink-500">{DIET_LABEL[t] || t}</span>)}
                    {i.calories ? <span className="chip bg-ink-50 text-ink-400 num">{i.calories} كالوري</span> : null}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-ink-400">{i.sold_out ? 'خلص النهارده' : `${i.prep_minutes} دقيقة تحضير`}</span>
                    <button onClick={() => pickItem(i)} disabled={i.sold_out}
                      className={`${i.variants.length || i.modifier_groups.length ? 'btn-outline' : 'btn-primary'} text-[12px] py-2 disabled:opacity-40`}>
                      {i.sold_out ? 'غير متاح' : i.variants.length || i.modifier_groups.length ? 'اختار وأضف' : 'أضف'}
                    </button>
                  </div>
                </article>
              ))}
              {!visible.length && <div className="card p-8 text-center text-ink-400 col-span-full">لا توجد أصناف مطابقة</div>}
            </div>

            {lines.length > 0 && suggestions.length > 0 && (
              <div className="mt-8">
                <div className="text-[12px] font-extrabold text-ink-500">يناسب طلبك كمان</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button key={s.id} onClick={() => pickItem(s)} className="rounded-xl border border-ink-100 bg-surface px-3 py-2 text-[12px] font-bold text-ink-600 hover:border-gold-400">
                      {s.name} · <span className="num">{money(s.price, currency)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {siteReady && <Story content={site!} />}
          <Chefs chefs={chefs} />
          <Gallery images={gallery} onOpen={(i) => setLightbox(i)} />
          <Reviews reviews={reviews} average={rating.average} count={rating.count} />
          <Journal articles={articles} />
          {siteReady && <Visit content={site!} hours={hours} onContact={sendContact} />}

          {!resOff && (
            <section id="book" className="bg-surface/60 border-y border-ink-100/70 py-16">
              <div className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
                <div>
                  <SectionHead eyebrow="حجز طاولة" title="احجز طاولتك" lead="اختر اليوم وعدد الضيوف، وشوف الأوقات المتاحة فعلياً على أرض الصالة. الحجز يصل مباشرة للكاشير." />
                  <div className="mt-4 text-[12px] text-ink-500 leading-relaxed">
                    الأوقات محسوبة من مواعيد الفرع ومن الحجوزات الموجودة، فمستحيل تحجز طاولة محجوزة.
                  </div>
                </div>
                <div className="card p-5">
                  {resDone ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                      <div className="font-extrabold">تم تسجيل حجزك <span className="num">{resDone.code}</span></div>
                      <div className="text-[13px] text-ink-600 mt-1">{resDay} · {resDone.time} · {resParty} أفراد{resDone.table_label ? ` · ${resDone.table_label}` : ''}</div>
                      <div className="text-[12px] text-ink-500 mt-1">احتفظ بالكود لتأكيد الحجز أو تعديله على الهاتف.</div>
                      <button className="btn-ghost mt-3" onClick={() => setResDone(null)}>حجز آخر</button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <input type="date" className="field max-w-[170px] num" value={resDay} onChange={(e) => setResDay(e.target.value)} />
                        <select className="field max-w-[150px]" value={resZone} onChange={(e) => setResZone(e.target.value)}>
                          <option value="">أي منطقة</option>
                          {resZones.map((z) => <option key={z.zone} value={z.zone}>{z.zone}</option>)}
                        </select>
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
                            className={`chip num border ${resTime === sl.time ? 'bg-ember-500 text-white border-ember-500' : 'bg-ink-50 border-ink-100 text-ink-600'}`}>{sl.time}</button>
                        ))}
                      </div>
                      <input className="field mt-3" value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="ملاحظات (اختياري)" />
                      {resError && <div className="mt-3 text-[13px] text-rose-600 font-semibold">{resError}</div>}
                      <button onClick={bookTable} disabled={resBusy || !resTime || !resName || !resPhone} className="btn-primary mt-3 disabled:opacity-50">
                        {resBusy ? 'جاري الحجز…' : 'تأكيد الحجز'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          <section id="track" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
            <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <SectionHead eyebrow="متابعة الطلب" title="طلبك فين؟" lead="اكتب رقم الطلب ورقم الهاتف اللي طلبت بيه، وهتشوف الحالة لحظة بلحظة." />
              </div>
              <div className="card p-5">
                <div className="flex flex-wrap gap-2">
                  <input value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder="ORD-1099" className="field max-w-[180px] num" dir="ltr" />
                  <input value={trackPhone} onChange={(e) => setTrackPhone(e.target.value)} placeholder="01xxxxxxxxx" className="field max-w-[200px] num" dir="ltr" />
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
                      {track.items?.map((it: any, idx: number) => (
                        <li key={idx}>
                          {it.qty} × {it.name}{it.variant_name ? ` (${it.variant_name})` : ''}
                          {it.options?.addons?.length ? <span className="text-ink-400"> + {it.options.addons.map((a: any) => a.name).join('، ')}</span> : null}
                        </li>
                      ))}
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
                        {track.delivery.driver_name && track.delivery.status !== 'delivered' && (
                          <div className="mt-2 text-[12px] text-ink-500">السائق: <b>{track.delivery.driver_name}</b></div>
                        )}
                        {track.delivery.estimated_at && track.delivery.status !== 'delivered' && (
                          <div className="mt-1 text-[12px] text-ink-500">الوصول المتوقع: <b className="num">{new Date(track.delivery.estimated_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</b></div>
                        )}
                      </div>
                    )}
                    {track.status === 'paid' && !track.review && (
                      <div className="mt-3 rounded-lg bg-surface border border-ink-100 p-3">
                        <div className="text-[12px] font-bold text-ink-600 mb-1">قيّم تجربتك</div>
                        <div className="flex items-center gap-1 mb-2">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button key={n} type="button" onClick={() => setStars(n)} aria-label={`${n} نجوم`} className={`text-2xl leading-none ${n <= stars ? 'text-amber-500' : 'text-ink-200'}`}>★</button>
                          ))}
                        </div>
                        <textarea value={rateComment} onChange={(e) => setRateComment(e.target.value)} rows={2} placeholder="اكتب ملاحظتك (اختياري)" className="field w-full text-[13px]" />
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
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          <Newsletter onSubscribe={subscribe} />
        </>
      )}

      {site && <SiteFooter content={site} />}

      {cartOpen && (
        <div className="fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-sm" onClick={() => setDrawer(null)}>
          <div className="absolute inset-y-0 left-0 w-full sm:max-w-md bg-surface shadow-pop p-5 overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl">{drawer === 'checkout' ? 'إتمام الطلب' : 'سلة الطلبات'}</h2>
              <button onClick={() => setDrawer(null)} aria-label="إغلاق" className="w-9 h-9 rounded-xl bg-ink-50 text-ink-500 grid place-items-center"><Icon name="close" /></button>
            </div>

            {!lines.length && <p className="mt-6 text-sm text-ink-400">السلة فارغة، اختر صنفاً من المنيو.</p>}

            {drawer === 'cart' && lines.length > 0 && (
              <>
                <ul className="mt-4 space-y-2">
                  {lines.map((l) => (
                    <li key={l.key} className="rounded-xl border border-ink-100 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[13px]">{l.item.name}</div>
                          <div className="text-[11px] text-ink-400">
                            {l.variant ? l.variant.name : ''}
                            {l.variant && l.addons.length ? ' · ' : ''}
                            {l.addons.map((a) => a.name).join('، ')}
                          </div>
                          <div className="text-[11px] text-ink-400 num mt-0.5">{money(l.unit, currency)} للواحد</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button onClick={() => bump(l.key, -1)} className="w-7 h-7 rounded-md bg-ink-50 font-extrabold">−</button>
                          <span className="num font-extrabold">{l.qty}</span>
                          <button onClick={() => bump(l.key, 1)} className="w-7 h-7 rounded-md bg-ember-500 text-white font-extrabold">+</button>
                        </div>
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
                <button onClick={() => setDrawer('checkout')} className="btn-primary w-full mt-4 py-3">متابعة الطلب</button>
              </>
            )}

            {drawer === 'checkout' && (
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
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="field num" dir="ltr" placeholder="01xxxxxxxxx" />
                </div>
                {type === 'delivery' && zones.length > 0 && (
                  <div>
                    <label className="label">منطقة التوصيل</label>
                    <select className="field" value={zoneId ?? ''} onChange={(e) => setZoneId(e.target.value ? Number(e.target.value) : null)}>
                      <option value="">اختار المنطقة</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>{z.name} · {money(z.fee, currency)}{z.min_order > 0 ? ` · أقل طلب ${money(z.min_order, currency)}` : ''}</option>
                      ))}
                    </select>
                    {chosenZone && chosenZone.min_order > 0 && subtotal < chosenZone.min_order && (
                      <p className="text-[11px] font-bold text-rose-600 mt-1">أقل قيمة للطلب في {chosenZone.name}: {money(chosenZone.min_order, currency)}</p>
                    )}
                  </div>
                )}
                {type === 'delivery' && savedAddresses.length > 0 && (
                  <div>
                    <label className="label">عناوينك المحفوظة</label>
                    <select
                      className="field"
                      defaultValue=""
                      onChange={(e) => {
                        const a = savedAddresses.find((x) => String(x.id) === e.target.value);
                        if (a) setAddress([a.line1, a.area, a.city].filter(Boolean).join('، '));
                      }}
                    >
                      <option value="">اختار عنوان</option>
                      {savedAddresses.map((a) => <option key={a.id} value={a.id}>{a.label || a.line1} — {a.line1}</option>)}
                    </select>
                  </div>
                )}
                {type === 'delivery' && (
                  <div>
                    <label className="label">العنوان</label>
                    <textarea value={address} onChange={(e) => setAddress(e.target.value)} className="field" rows={2} />
                  </div>
                )}
                {slots.length > 0 && (
                  <div>
                    <label className="label">ميعاد {type === 'delivery' ? 'التوصيل' : 'الاستلام'}</label>
                    <select className="field" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)}>
                      <option value="">في أقرب وقت</option>
                      {slots.map((sl) => <option key={sl.at} value={sl.at}>{sl.label}</option>)}
                    </select>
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
                    <button className="btn-outline shrink-0" disabled={couponBusy || !coupon.trim()} onClick={applyCoupon}>تطبيق</button>
                  </div>
                  {couponInfo?.valid && <p className="text-[11px] font-bold text-emerald-600 mt-1">تم تطبيق الخصم: {money(Number(couponInfo.discount || 0), currency)}</p>}
                  {couponInfo?.error && <p className="text-[11px] font-bold text-rose-600 mt-1">{couponInfo.error}</p>}
                </div>
                <div>
                  <label className="label">بطاقة هدايا (اختياري)</label>
                  <input value={giftCode} onChange={(e) => setGiftCode(e.target.value.toUpperCase())} className="field num" placeholder="GC-XXXXXX" dir="ltr" />
                </div>
                {pointsBalance > 0 && (
                  <label className="flex items-center justify-between rounded-xl bg-gold-100/50 border border-gold-300/60 px-3 py-2.5 text-[12px] text-ink-700">
                    <span>استخدم نقاطي ({pointsBalance} نقطة)</span>
                    <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} />
                  </label>
                )}
                <div className="rounded-xl bg-ink-50 p-3 text-[13px]">
                  <div className="flex justify-between"><span>الأصناف</span><span className="num">{count}</span></div>
                  {couponDiscount > 0 && <div className="flex justify-between text-emerald-600 font-bold"><span>خصم الكود</span><span className="num">- {money(couponDiscount, currency)}</span></div>}
                  <div className="flex justify-between"><span>رسوم التوصيل</span><span className="num">{money(delivery, currency)}</span></div>
                  <div className="flex justify-between font-extrabold mt-1"><span>الإجمالي</span><span className="num">{money(total, currency)}</span></div>
                  <div className="text-[11px] text-ink-400 mt-1">الدفع عند الاستلام أو في الفرع.</div>
                </div>
                {formError && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-semibold px-3 py-2">{formError}</div>}
                <button onClick={submit} disabled={busy || !lines.length} className="btn-primary w-full py-3">{busy ? 'جاري الإرسال…' : 'تأكيد الطلب'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {accountOpen && (
        <Account
          currency={currency}
          items={items}
          onClose={() => setAccountOpen(false)}
          onReorder={(rows) => {
            setLines((prev) => {
              const next = [...prev];
              for (const row of rows) {
                const item = items.find((i) => i.id === row.item_id);
                if (!item) continue;
                const key = `${item.id}|0|`;
                const found = next.find((l) => l.key === key);
                if (found) found.qty = Math.min(20, found.qty + row.qty);
                else next.push({ key, item, qty: Math.min(20, row.qty), variant: null, addons: [], unit: item.price });
              }
              return next;
            });
            setDrawer('cart');
          }}
        />
      )}
      {dialogItem && <ItemDialog item={dialogItem} currency={currency} onClose={() => setDialogItem(null)} onAdd={addLine} />}
      {lightbox !== null && <Lightbox images={gallery} index={lightbox} onClose={() => setLightbox(null)} onMove={(d) => setLightbox((i) => (i === null ? 0 : (i + d + gallery.length) % gallery.length))} />}

      {count > 0 && !cartOpen && (
        <button onClick={() => setDrawer('cart')} className="fixed bottom-5 left-5 z-30 btn-primary shadow-pop px-5 py-3">
          السلة · <span className="num">{count}</span> · <span className="num">{money(total, currency)}</span>
        </button>
      )}
    </div>
  );
}

function SiteHeader({ content, count, onCart, onAccount }: { content: SiteContent | null; count: number; onCart: () => void; onAccount: () => void }) {
  const links = [
    ['#menu', 'المنيو'], ['#story', 'قصتنا'], ['#chefs', 'الشيف'], ['#gallery', 'المعرض'],
    ['#reviews', 'آراء الضيوف'], ['#journal', 'المدونة'], ['#book', 'حجز'], ['#visit', 'تواصل'],
  ];
  return (
    <header className="sticky top-0 z-30 bg-bg/85 backdrop-blur border-b border-ink-100">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center gap-4">
        <a href="/site" className="flex items-center gap-3 shrink-0">
          <span className="grid place-items-center w-10 h-10 rounded-2xl bg-ember-500 text-gold-300 font-display font-extrabold ring-1 ring-gold-400/40">ط</span>
          <span className="min-w-0">
            <span className="block font-extrabold leading-tight truncate">{content?.restaurant_name || 'طاولة'}</span>
            <span className="block text-[11px] text-ink-400 truncate">{content?.tagline || 'مأكولات مشوية على الفحم'}</span>
          </span>
        </a>
        <nav className="hidden lg:flex items-center gap-5 text-[13px] font-semibold text-ink-600">
          {links.map(([href, label]) => <a key={href} href={href} className="hover:text-ember-600 transition">{label}</a>)}
        </nav>
        <div className="flex-1" />
        {content?.phone && <a href={`tel:${content.phone.replace(/\s/g, '')}`} className="hidden sm:inline-flex num text-[12px] font-bold text-ink-600 hover:text-ember-600" dir="ltr">{content.phone}</a>}
        <button onClick={onAccount} aria-label="حسابي" className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[13px] font-bold text-ink-600 hover:text-ember-600"><Icon name="user" className="w-4 h-4" /><span className="hidden sm:inline">حسابي</span></button>
        <button onClick={onCart} className="relative btn-primary">
          السلة
          {count > 0 && <span className="absolute -top-2 -left-2 min-w-[20px] h-5 px-1 rounded-full bg-gold-400 text-ember-900 text-[11px] font-extrabold grid place-items-center">{count}</span>}
        </button>
      </div>
    </header>
  );
}
