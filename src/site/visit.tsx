import { useState } from 'react';
import { Icon, HoursTable } from './sections';
import type { DayHours, SiteContent } from './types';

export function Visit({ content, hours, onContact }: { content: SiteContent; hours: DayHours[]; onContact: (v: { name: string; phone: string; email: string; body: string }) => Promise<string> }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', body: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(content.map_query || content.address || 'القاهرة')}&z=15&output=embed`;

  return (
    <section id="visit" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[.18em] text-gold-500 uppercase"><span className="w-8 h-px bg-gold-400" />زورونا</div>
          <h2 className="mt-3 text-3xl sm:text-4xl leading-tight">العنوان والمواعيد</h2>
          <div className="mt-5 space-y-2.5 text-[13px] text-ink-600">
            {content.address && <div className="flex items-start gap-2"><Icon name="pin" className="w-4 h-4 mt-0.5 text-gold-500 shrink-0" /><span>{content.address}</span></div>}
            {content.phone && <div className="flex items-center gap-2"><Icon name="phone" className="w-4 h-4 text-gold-500 shrink-0" /><a href={`tel:${content.phone.replace(/\s/g, '')}`} dir="ltr" className="num hover:text-ember-600">{content.phone}</a></div>}
            {content.email && <div className="flex items-center gap-2"><Icon name="mail" className="w-4 h-4 text-gold-500 shrink-0" /><a href={`mailto:${content.email}`} dir="ltr" className="hover:text-ember-600">{content.email}</a></div>}
          </div>
          <div className="mt-5 card p-4">
            <div className="text-[12px] font-extrabold text-ink-500 mb-1">مواعيد العمل</div>
            {hours.length ? <HoursTable hours={hours} /> : <p className="text-[13px] text-ink-500">{content.hours}</p>}
          </div>
          <div className="mt-4 flex items-center gap-2">
            {content.social.instagram && <a href={content.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram" className="w-9 h-9 rounded-xl bg-ink-50 grid place-items-center text-ink-600 hover:bg-ember-50 hover:text-ember-600"><Icon name="instagram" /></a>}
            {content.social.facebook && <a href={content.social.facebook} target="_blank" rel="noreferrer" aria-label="Facebook" className="w-9 h-9 rounded-xl bg-ink-50 grid place-items-center text-ink-600 hover:bg-ember-50 hover:text-ember-600"><Icon name="facebook" /></a>}
            {content.social.tiktok && <a href={content.social.tiktok} target="_blank" rel="noreferrer" aria-label="TikTok" className="w-9 h-9 rounded-xl bg-ink-50 grid place-items-center text-ink-600 hover:bg-ember-50 hover:text-ember-600"><Icon name="tiktok" /></a>}
            {content.social.whatsapp && <a href={`https://wa.me/${content.social.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="w-9 h-9 rounded-xl bg-ink-50 grid place-items-center text-ink-600 hover:bg-emerald-50 hover:text-emerald-600"><Icon name="whatsapp" /></a>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl overflow-hidden border border-ink-100 shadow-card aspect-[16/10] bg-ink-100">
            <iframe title="خريطة المطعم" src={mapSrc} className="w-full h-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setMsg(null);
              try {
                const out = await onContact(form);
                setMsg(out);
                if (out.startsWith('تم')) setForm({ name: '', phone: '', email: '', body: '' });
              } catch (err: any) {
                setMsg(err.message || 'تعذر إرسال الرسالة');
              } finally {
                setBusy(false);
              }
            }}
            className="card p-5"
          >
            <div className="text-lg">كلّمنا</div>
            <p className="text-[12px] text-ink-500 mt-1">حجز خاص، مناسبة، أو ملاحظة على طلب — اكتب لنا وهنرد عليك.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input required className="field" placeholder="الاسم" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="field num" placeholder="رقم الهاتف" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <input className="field mt-2" placeholder="البريد الإلكتروني (اختياري)" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <textarea required rows={3} className="field mt-2" placeholder="رسالتك" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <div className="mt-3 flex items-center gap-3">
              <button disabled={busy} className="btn-dark">{busy ? 'جاري الإرسال…' : 'إرسال'}</button>
              {msg && <span className={`text-[12px] font-semibold ${msg.startsWith('تم') ? 'text-emerald-600' : 'text-rose-600'}`}>{msg}</span>}
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter({ content }: { content: SiteContent }) {
  return (
    <footer className="bg-ink-950 text-white/70 pt-12 pb-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center w-10 h-10 rounded-2xl bg-ember-500 text-gold-300 font-display font-extrabold ring-1 ring-gold-400/40">ط</div>
            <div>
              <div className="text-white font-extrabold">{content.restaurant_name}</div>
              <div className="text-[11px] text-white/50">{content.tagline}</div>
            </div>
          </div>
          {content.about_text && <p className="mt-3 text-[12px] leading-relaxed text-white/50 line-clamp-4">{content.about_text}</p>}
        </div>
        <div>
          <div className="text-[11px] font-extrabold tracking-[.16em] text-gold-400 uppercase">الموقع</div>
          <ul className="mt-3 space-y-2 text-[13px]">
            <li><a href="#menu" className="hover:text-white">المنيو</a></li>
            <li><a href="#story" className="hover:text-white">قصتنا</a></li>
            <li><a href="#chefs" className="hover:text-white">الشيف</a></li>
            <li><a href="#gallery" className="hover:text-white">المعرض</a></li>
            <li><a href="#journal" className="hover:text-white">المدونة</a></li>
          </ul>
        </div>
        <div>
          <div className="text-[11px] font-extrabold tracking-[.16em] text-gold-400 uppercase">تواصل</div>
          <ul className="mt-3 space-y-2 text-[13px]">
            {content.phone && <li className="num" dir="ltr"><a href={`tel:${content.phone.replace(/\s/g, '')}`} className="hover:text-white">{content.phone}</a></li>}
            {content.email && <li dir="ltr"><a href={`mailto:${content.email}`} className="hover:text-white">{content.email}</a></li>}
            {content.address && <li>{content.address}</li>}
          </ul>
        </div>
        <div>
          <div className="text-[11px] font-extrabold tracking-[.16em] text-gold-400 uppercase">تابعنا</div>
          <div className="mt-3 flex items-center gap-2">
            {content.social.instagram && <a href={content.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram" className="w-9 h-9 rounded-xl bg-white/5 grid place-items-center hover:bg-white/10"><Icon name="instagram" /></a>}
            {content.social.facebook && <a href={content.social.facebook} target="_blank" rel="noreferrer" aria-label="Facebook" className="w-9 h-9 rounded-xl bg-white/5 grid place-items-center hover:bg-white/10"><Icon name="facebook" /></a>}
            {content.social.tiktok && <a href={content.social.tiktok} target="_blank" rel="noreferrer" aria-label="TikTok" className="w-9 h-9 rounded-xl bg-white/5 grid place-items-center hover:bg-white/10"><Icon name="tiktok" /></a>}
            {content.social.whatsapp && <a href={`https://wa.me/${content.social.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="w-9 h-9 rounded-xl bg-white/5 grid place-items-center hover:bg-white/10"><Icon name="whatsapp" /></a>}
          </div>
          <div className="mt-3 text-[12px] text-white/40">{content.hours}</div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 mt-10 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/40">
        <span>© 2026 {content.restaurant_name} — كل الحقوق محفوظة</span>
        <span>الأكل بيتحضّر في مطبخ فيه جلوتين ومكسرات وألبان؛ كلّمنا لو عندك حساسية.</span>
      </div>
    </footer>
  );
}
