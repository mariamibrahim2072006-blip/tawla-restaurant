import type { ArticleSummary, Chef, DayHours, GalleryImage, Item, Review, SiteContent } from './types';
import { DAY_NAME, DIET_LABEL, KIND_LABEL, money } from './types';

export const SITE_CSS = `
@keyframes siteRise { from { opacity: 0; transform: translateY(20px) } to { opacity: 1; transform: none } }
@keyframes siteFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes siteZoom { from { transform: scale(1.02) } to { transform: scale(1.12) } }
.site-rise { animation: siteRise .9s cubic-bezier(.2,.8,.2,1) both }
.site-fade { animation: siteFade 1.4s ease both }
.site-zoom { animation: siteZoom 26s ease-in-out infinite alternate }
.site-rise-1 { animation-delay: .08s } .site-rise-2 { animation-delay: .18s } .site-rise-3 { animation-delay: .3s }
@media (prefers-reduced-motion: reduce) { .site-rise, .site-fade, .site-zoom { animation: none } }
`;

export function Icon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === 'star') return <svg {...common} fill="currentColor" stroke="none"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" /></svg>;
  if (name === 'clock') return <svg {...common}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
  if (name === 'phone') return <svg {...common}><path d="M6.5 4h3l1.5 4-2 1.5a11 11 0 005.5 5.5L16 13l4 1.5v3a2 2 0 01-2.2 2A15.5 15.5 0 014.5 6.2 2 2 0 016.5 4z" /></svg>;
  if (name === 'mail') return <svg {...common}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M4 7l8 5.5L20 7" /></svg>;
  if (name === 'pin') return <svg {...common}><path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21z" /><circle cx="12" cy="10" r="2.3" /></svg>;
  if (name === 'arrow') return <svg {...common}><path d="M14 6l-6 6 6 6" /></svg>;
  if (name === 'play') return <svg {...common}><path d="M9 6.5l8 5.5-8 5.5z" /></svg>;
  if (name === 'user') return <svg {...common}><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c.8-3.5 3.6-5.3 7-5.3s6.2 1.8 7 5.3" /></svg>;
  if (name === 'close') return <svg {...common}><path d="M6 6l12 12M18 6L6 18" /></svg>;
  if (name === 'instagram') return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.6" /><circle cx="16.6" cy="7.4" r=".9" fill="currentColor" /></svg>;
  if (name === 'facebook') return <svg {...common}><path d="M14.5 8.5h2.2V5.6h-2.6c-2 0-3.3 1.3-3.3 3.4v1.7H8.5v3h2.3V21h3.1v-7.3h2.3l.4-3h-2.7V9.4c0-.6.2-.9.6-.9z" /></svg>;
  if (name === 'tiktok') return <svg {...common}><path d="M14 4v9.2a3.1 3.1 0 11-2.6-3.1" /><path d="M14 4c.4 2 1.7 3.3 3.8 3.5" /></svg>;
  if (name === 'whatsapp') return <svg {...common}><path d="M20 12a8 8 0 01-11.9 7L4 20l1.1-4A8 8 0 1120 12z" /><path d="M9.2 9.4c.3 2.2 2.2 4.1 4.4 4.4l1-1.1 1.7.7-.4 1.5c-2.6.4-5.9-2.5-6.6-5.3l1.5-.4.7 1.7z" /></svg>;
  return null;
}

export function SectionHead({ eyebrow, title, lead, center }: { eyebrow?: string; title: string; lead?: string; center?: boolean }) {
  return (
    <div className={center ? 'text-center max-w-2xl mx-auto' : 'max-w-2xl'}>
      {eyebrow && <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[.18em] text-gold-500 uppercase">
        <span className="w-8 h-px bg-gold-400" />{eyebrow}
      </div>}
      <h2 className="mt-3 text-3xl sm:text-4xl leading-tight">{title}</h2>
      {lead && <p className="mt-3 text-ink-500 leading-relaxed">{lead}</p>}
    </div>
  );
}

export function Hero({ content, rating, onOrder, onBook }: { content: SiteContent; rating: { average: number; count: number }; onOrder: () => void; onBook: () => void }) {
  return (
    <section className="relative isolate overflow-hidden min-h-[86vh] flex items-end">
      <video className="absolute inset-0 -z-20 h-full w-full object-cover site-zoom" autoPlay muted loop playsInline preload="metadata" poster="/media/hero-poster.jpg">
        <source src="/media/hero.mp4" type="video/mp4" />
      </video>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#160b0e] via-[#160b0e]/75 to-[#160b0e]/25" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_bottom_left,rgba(88,28,39,.55),transparent_60%)]" />
      <div className="mx-auto max-w-6xl w-full px-4 sm:px-6 pb-14 pt-28">
        <div className="site-rise flex items-center gap-3 text-gold-300">
          <span className="w-10 h-px bg-gold-400" />
          <span className="text-[11px] font-extrabold tracking-[.22em] uppercase">{content.tagline || 'مأكولات مشوية على الفحم'}</span>
        </div>
        <h1 className="site-rise site-rise-1 mt-5 text-white text-4xl sm:text-6xl lg:text-[64px] leading-[1.25] max-w-3xl">
          {content.hero_title || 'من مطبخنا إلى بابك'}
        </h1>
        <p className="site-rise site-rise-2 mt-4 max-w-xl text-cream/80 text-[15px] leading-relaxed text-ink-100/85">
          {content.hero_subtitle || 'اختر أصنافك، أكمل الطلب في دقيقة، وتابع حالته برقم الطلب.'}
        </p>
        <div className="site-rise site-rise-3 mt-7 flex flex-wrap items-center gap-3">
          <button onClick={onOrder} className="btn-primary px-6 py-3 text-[15px]">اطلب أونلاين</button>
          <button onClick={onBook} className="btn border border-white/35 text-white hover:bg-white/10 px-6 py-3 text-[15px]">احجز طاولتك</button>
        </div>
        <div className="site-fade mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-white/75">
          {rating.count > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-gold-300 inline-flex">{[...Array(5)].map((_, i) => <Icon key={i} name="star" className={`w-3.5 h-3.5 ${i < Math.round(rating.average) ? '' : 'opacity-25'}`} />)}</span>
              <span className="num font-bold text-white">{rating.average}</span> من {rating.count} تقييم
            </span>
          )}
          {content.hours && <span className="inline-flex items-center gap-1.5"><Icon name="clock" className="w-3.5 h-3.5" />{content.hours}</span>}
          {content.address && <span className="inline-flex items-center gap-1.5"><Icon name="pin" className="w-3.5 h-3.5" />{content.address}</span>}
        </div>
      </div>
    </section>
  );
}

export function Featured({ items, currency, onPick }: { items: Item[]; currency: string; onPick: (i: Item) => void }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <SectionHead eyebrow="من الشواية" title="أطباق بنرشحها لك" lead="أصناف ثابتة في المنيو، والناس بترجع عشانها." />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.slice(0, 4).map((it) => (
          <button key={it.id} onClick={() => onPick(it)} className="group relative overflow-hidden rounded-2xl border border-ink-100/70 bg-surface text-right shadow-card">
            <div className="aspect-[4/3] overflow-hidden bg-ink-100">
              {it.image_url
                ? <img src={it.image_url} alt={it.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                : <div className="h-full w-full grid place-items-center font-display text-3xl text-gold-500/60">{it.name.slice(0, 2)}</div>}
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-extrabold text-[15px] leading-snug">{it.name}</h3>
                <span className="num text-[14px] font-extrabold text-ember-600 whitespace-nowrap">{money(it.price, currency)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {it.chef_pick && <span className="chip bg-gold-100 text-gold-600">اختيار الشيف</span>}
                {it.is_seasonal && <span className="chip bg-sage-400/15 text-sage-600">موسم</span>}
                {it.dietary_tags.slice(0, 2).map((t) => <span key={t} className="chip bg-ink-50 text-ink-500">{DIET_LABEL[t] || t}</span>)}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Offers({ offers }: { offers: { name: string; message: string }[] }) {
  if (!offers.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {offers.map((o, i) => (
          <div key={i} className="rounded-2xl border border-gold-300/60 bg-gradient-to-l from-gold-100/70 to-surface p-4">
            <div className="text-[13px] font-extrabold text-ember-700">{o.name}</div>
            <div className="text-[13px] text-ink-700 mt-1 whitespace-pre-wrap">{o.message.replace(/\{name\}/g, '')}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Story({ content }: { content: SiteContent }) {
  const timeline = (content.history_text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const cards = [
    ['رسالتنا', content.mission_text],
    ['رؤيتنا', content.vision_text],
    ['فلسفتنا', content.philosophy_text],
  ].filter(([, v]) => v);
  return (
    <section id="story" className="bg-surface/60 border-y border-ink-100/70 py-16 mt-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
        <div className="relative">
          <div className="absolute -inset-3 rounded-[28px] border border-gold-300/50" aria-hidden />
          <img src="/media/hero-interior.jpg" alt="صالة المطعم" className="relative rounded-2xl object-cover w-full aspect-[4/3] shadow-pop" />
        </div>
        <div>
          <SectionHead eyebrow="قصتنا" title={content.tagline || 'حكاية طاولة'} />
          <div className="mt-5 space-y-3 text-[15px] leading-relaxed text-ink-600">
            {(content.brand_story || content.about_text).split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {timeline.length > 0 && (
            <ol className="mt-6 space-y-2.5">
              {timeline.map((row, i) => {
                const [year, ...rest] = row.split('—');
                return (
                  <li key={i} className="flex gap-3 items-baseline">
                    <span className="num text-[12px] font-extrabold text-gold-600 w-14 shrink-0">{year.trim()}</span>
                    <span className="text-[13px] text-ink-600 leading-relaxed">{rest.join('—').trim()}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
      {cards.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 sm:px-6 mt-10 grid gap-4 sm:grid-cols-3">
          {cards.map(([title, body]) => (
            <div key={title} className="card p-5">
              <div className="text-[11px] font-extrabold tracking-[.16em] text-gold-500 uppercase">{title}</div>
              <p className="mt-2 text-[13px] text-ink-600 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      )}
      {content.sourcing_text && (
        <div className="mx-auto max-w-6xl px-4 sm:px-6 mt-4">
          <div className="rounded-2xl bg-ember-500 text-white p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="text-[11px] font-extrabold tracking-[.16em] text-gold-300 uppercase shrink-0">من فين بنجيب</div>
            <p className="text-[13px] leading-relaxed text-white/90">{content.sourcing_text}</p>
          </div>
        </div>
      )}
    </section>
  );
}

export function Chefs({ chefs }: { chefs: Chef[] }) {
  if (!chefs.length) return null;
  return (
    <section id="chefs" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
      <SectionHead eyebrow="في المطبخ" title="الناس اللي بتطبخ" lead="كل صنف في المنيو وراه حد مسؤول عنه." />
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {chefs.map((c) => (
          <article key={c.id} className="card overflow-hidden">
            <div className="aspect-[3/4] bg-ink-100 overflow-hidden">
              {c.image_url ? <img src={c.image_url} alt={c.name} loading="lazy" className="h-full w-full object-cover" /> : null}
            </div>
            <div className="p-5">
              <h3 className="text-lg">{c.name}</h3>
              {c.role && <div className="text-[12px] font-bold text-gold-600 mt-0.5">{c.role}</div>}
              {c.bio && <p className="mt-2 text-[13px] text-ink-500 leading-relaxed">{c.bio}</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Gallery({ images, onOpen }: { images: GalleryImage[]; onOpen: (i: number) => void }) {
  if (!images.length) return null;
  const wide = images.length % 4;
  return (
    <section id="gallery" className="bg-ink-950 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[.18em] text-gold-400 uppercase"><span className="w-8 h-px bg-gold-400" />المعرض</div>
          <h2 className="mt-3 text-3xl sm:text-4xl leading-tight text-white">من المطبخ والصالة</h2>
          <p className="mt-3 text-white/60 leading-relaxed">صور من الشواية، ومن الطاولة، ومن الصالة. اضغط على أي صورة تكبر.</p>
        </div>
        <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3">
          {images.map((g, i) => (
            <button key={g.id} onClick={() => onOpen(i)}
              className={`group relative overflow-hidden rounded-xl bg-ink-900 ${i < wide ? 'md:col-span-2 aspect-[16/10]' : 'aspect-square'}`}>
              <img src={g.image_url} alt={g.title || ''} loading="lazy" className="h-full w-full object-cover opacity-90 transition duration-700 group-hover:scale-105 group-hover:opacity-100" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 text-right">
                <span className="block text-[12px] font-bold text-white">{g.title}</span>
                {g.caption && <span className="block text-[11px] text-white/60">{g.caption}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Lightbox({ images, index, onClose, onMove }: { images: GalleryImage[]; index: number; onClose: () => void; onMove: (d: number) => void }) {
  const img = images[index];
  if (!img) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm grid place-items-center p-4" onClick={onClose}>
      <button onClick={onClose} className="absolute top-5 left-5 w-10 h-10 rounded-full bg-white/10 text-white grid place-items-center"><Icon name="close" /></button>
      <button onClick={(e) => { e.stopPropagation(); onMove(1); }} className="absolute right-4 w-11 h-11 rounded-full bg-white/10 text-white grid place-items-center"><Icon name="arrow" className="w-5 h-5 rotate-180" /></button>
      <button onClick={(e) => { e.stopPropagation(); onMove(-1); }} className="absolute left-4 w-11 h-11 rounded-full bg-white/10 text-white grid place-items-center"><Icon name="arrow" className="w-5 h-5" /></button>
      <figure onClick={(e) => e.stopPropagation()} className="max-w-4xl w-full">
        <img src={img.image_url} alt={img.title || ''} className="w-full max-h-[78vh] object-contain rounded-xl" />
        <figcaption className="mt-3 text-center text-white/80 text-[13px]">{img.title}{img.caption ? ` — ${img.caption}` : ''}</figcaption>
      </figure>
    </div>
  );
}

export function Reviews({ reviews, average, count }: { reviews: Review[]; average: number; count: number }) {
  if (!reviews.length) return null;
  return (
    <section id="reviews" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHead eyebrow="آراء الضيوف" title="الناس قالت إيه" />
        <div className="flex items-center gap-3">
          <div className="num text-5xl font-display text-ember-600">{average}</div>
          <div>
            <div className="flex text-gold-400">{[...Array(5)].map((_, i) => <Icon key={i} name="star" className={`w-4 h-4 ${i < Math.round(average) ? '' : 'opacity-25'}`} />)}</div>
            <div className="text-[12px] text-ink-400 mt-0.5">من {count} تقييم على الطلبات</div>
          </div>
        </div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reviews.slice(0, 6).map((r) => (
          <figure key={r.id} className="card p-5">
            <div className="flex text-gold-400">{[...Array(5)].map((_, i) => <Icon key={i} name="star" className={`w-3.5 h-3.5 ${i < r.rating ? '' : 'opacity-20'}`} />)}</div>
            {r.comment && <blockquote className="mt-2.5 text-[13px] text-ink-600 leading-relaxed">{r.comment}</blockquote>}
            <figcaption className="mt-3 text-[12px] font-bold text-ink-500">{r.name}</figcaption>
            {r.reply && <div className="mt-2 rounded-lg bg-ink-50 p-2.5 text-[12px] text-ink-500">رد المطعم: {r.reply}</div>}
          </figure>
        ))}
      </div>
    </section>
  );
}

export function Journal({ articles }: { articles: ArticleSummary[] }) {
  if (!articles.length) return null;
  return (
    <section id="journal" className="bg-surface/60 border-y border-ink-100/70 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead eyebrow="المدونة" title="حكايات ووصفات من المطبخ" lead="كل أسبوع بنكتب حاجة عن الأكل اللي بنعمله وإزاي بنعمله." />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {articles.slice(0, 4).map((a) => (
            <a key={a.slug} href={`/site?article=${encodeURIComponent(a.slug)}`} className="group card overflow-hidden">
              <div className="aspect-[16/10] bg-ink-100 overflow-hidden">
                {a.image_url ? <img src={a.image_url} alt={a.title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : null}
              </div>
              <div className="p-4">
                <span className="chip bg-gold-100 text-gold-600">{KIND_LABEL[a.kind] || a.kind}</span>
                <h3 className="mt-2 font-extrabold text-[14px] leading-snug group-hover:text-ember-600 transition">{a.title}</h3>
                {a.excerpt && <p className="mt-1.5 text-[12px] text-ink-500 leading-relaxed line-clamp-3">{a.excerpt}</p>}
                <div className="mt-2 text-[11px] text-ink-400 num">{new Date(a.published_at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HoursTable({ hours }: { hours: DayHours[] }) {
  if (!hours.length) return null;
  const today = new Date().getDay();
  const order = [6, 0, 1, 2, 3, 4, 5];
  return (
    <div className="divide-y divide-ink-100">
      {order.map((d) => {
        const row = hours.find((h) => Number(h.dow) === d);
        if (!row) return null;
        const isToday = d === today;
        return (
          <div key={d} className={`flex items-center justify-between py-2 text-[13px] ${isToday ? 'font-extrabold text-ember-600' : 'text-ink-600'}`}>
            <span>{DAY_NAME[d]}{isToday && <span className="chip bg-ember-50 text-ember-600 mr-2">النهارده</span>}</span>
            <span className="num">{row.closed ? 'مقفول' : `${String(row.opens).slice(0, 5)} — ${String(row.closes).slice(0, 5)}`}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Newsletter({ onSubscribe }: { onSubscribe: (email: string) => Promise<string> }) {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-16">
      <div className="rounded-2xl bg-ink-950 text-white p-6 sm:p-8 grid gap-5 sm:grid-cols-[1.2fr_1fr] sm:items-center">
        <div>
          <h2 className="text-2xl text-white">عروض المنيو في بريدك</h2>
          <p className="mt-2 text-[13px] text-white/60 leading-relaxed">رسالة واحدة كل أسبوعين: الأصناف الموسمية، والعروض، وأي جديد في المنيو. من غير إزعاج.</p>
        </div>
        <form onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const email = String(new FormData(f).get('email') || ''); const msg = await onSubscribe(email); const out = f.querySelector('[data-msg]'); if (out) out.textContent = msg; if (msg.startsWith('تم')) f.reset(); }}
          className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input name="email" type="email" required placeholder="بريدك الإلكتروني" dir="ltr" className="field flex-1 bg-white/5 border-white/20 text-white placeholder:text-white/40" />
            <button className="btn-gold shrink-0 px-5">اشترك</button>
          </div>
          <div data-msg className="text-[12px] text-gold-300 min-h-[18px]" />
        </form>
      </div>
    </section>
  );
}
