import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { api } from '../lib/api';

type Banner = {
  id: number; title: string; subtitle: string | null; image_url: string | null; link_url: string | null;
  position: string; active: boolean; sort: number; starts_at: string | null; ends_at: string | null;
};

const POSITION: Record<string, string> = { top: 'أعلى الصفحة', menu: 'فوق المنيو', footer: 'أسفل الصفحة' };
const CONTENT_FIELDS: { key: string; label: string; area?: boolean; hint?: string }[] = [
  { key: 'restaurant_name', label: 'اسم المطعم' },
  { key: 'hero_title', label: 'عنوان الصفحة الرئيسية', hint: 'يظهر كبيراً أعلى الموقع' },
  { key: 'hero_subtitle', label: 'السطر التحتي', area: true },
  { key: 'about_text', label: 'نبذة عن المطعم', area: true },
  { key: 'phone', label: 'رقم الهاتف' },
  { key: 'address', label: 'العنوان' },
  { key: 'hours', label: 'مواعيد العمل' },
];
const SEO_FIELDS: { key: string; label: string; area?: boolean; hint?: string }[] = [
  { key: 'seo_title', label: 'عنوان الصفحة في جوجل', hint: 'يظهر في نتيجة البحث' },
  { key: 'seo_description', label: 'وصف الصفحة', area: true, hint: 'حتى ٥٠٠ حرف' },
  { key: 'seo_keywords', label: 'كلمات مفتاحية', hint: 'مفصولة بفاصلة' },
  { key: 'og_image', label: 'صورة المشاركة', hint: 'رابط صورة تظهر عند مشاركة الموقع' },
];

export default function SiteContent() {
  const { push } = useToast();
  const [tab, setTab] = useState<'banners' | 'content' | 'seo'>('banners');
  const [banners, setBanners] = useState<Banner[]>([]);
  const [content, setContent] = useState<any>({});
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<any>({ title: '', subtitle: '', image_url: '', link_url: '', position: 'top', starts_at: '', ends_at: '', sort: '0' });

  const load = async () => {
    const [b, c] = await Promise.all([api<any>('/site/banners'), api<any>('/site/content')]);
    setBanners(b.banners);
    setContent(c.content);
  };
  useEffect(() => { load().catch((e) => push(e.message, 'err')); }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); await load(); } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const save = async (fields: { key: string }[]) => {
    const body: any = {};
    for (const f of fields) body[f.key] = content[f.key] ?? '';
    await api('/site/content', { method: 'PATCH', body });
    push('تم الحفظ');
  };

  return (
    <div className="space-y-5">
      <Card className="p-2">
        <div className="flex items-center gap-1.5">
          {([['banners', 'البانرات'], ['content', 'الصفحة الرئيسية'], ['seo', 'SEO']] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`rounded-xl px-4 py-2 text-[13px] font-bold ${tab === k ? 'bg-ember-500 text-white' : 'text-ink-500 hover:bg-ink-50'}`}>
              {label}
            </button>
          ))}
          <div className="flex-1" />
          {tab === 'banners' && <button className="btn-primary" onClick={() => setOpen(true)}><Icon name="plus" className="w-4 h-4" /> بانر جديد</button>}
        </div>
      </Card>

      {tab === 'banners' && (
        <Card className="overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
              <tr>
                <th className="text-right px-4 py-2.5 font-bold">البانر</th>
                <th className="text-right px-3 py-2.5 font-bold">المكان</th>
                <th className="text-right px-3 py-2.5 font-bold">الفترة</th>
                <th className="text-right px-3 py-2.5 font-bold">الحالة</th>
                <th className="text-right px-3 py-2.5 font-bold"></th>
              </tr>
            </thead>
            <tbody>
              {banners.map((b) => (
                <tr key={b.id} className="border-t border-ink-100">
                  <td className="px-4 py-2.5">
                    <div className="font-bold">{b.title}</div>
                    <div className="text-[11px] text-ink-400">{b.subtitle || b.link_url || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5">{POSITION[b.position] || b.position}</td>
                  <td className="px-3 py-2.5 text-[11px] text-ink-500">
                    {b.starts_at ? new Date(b.starts_at).toLocaleDateString('ar-EG') : 'من الآن'} — {b.ends_at ? new Date(b.ends_at).toLocaleDateString('ar-EG') : 'بلا نهاية'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${b.active ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100 text-ink-500'}`}>
                      {b.active ? 'ظاهر' : 'مخفي'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-left">
                    <button className="text-[11px] font-bold text-ink-500 hover:underline"
                      onClick={() => run(async () => {
                        await api(`/site/banners/${b.id}`, { method: 'PATCH', body: { active: !b.active } });
                        push(b.active ? 'تم إخفاء البانر' : 'تم إظهار البانر');
                      })}>
                      {b.active ? 'إخفاء' : 'إظهار'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!banners.length && <Empty text="لا توجد بانرات — أضف بانراً ليظهر على الموقع" icon="sparkle" />}
        </Card>
      )}

      {tab !== 'banners' && (
        <Card className="p-5 space-y-3">
          {(tab === 'content' ? CONTENT_FIELDS : SEO_FIELDS).map((f) => (
            <Field key={f.key} label={f.label}>
              {f.area
                ? <textarea className="field" rows={3} value={content[f.key] || ''} onChange={(e) => setContent({ ...content, [f.key]: e.target.value })} placeholder={f.hint} />
                : <input className="field" value={content[f.key] || ''} onChange={(e) => setContent({ ...content, [f.key]: e.target.value })} placeholder={f.hint} />}
            </Field>
          ))}
          <button className="btn-primary" disabled={busy}
            onClick={() => run(() => save(tab === 'content' ? CONTENT_FIELDS : SEO_FIELDS))}>
            حفظ
          </button>
          <p className="text-[11px] text-ink-400">
            الموقع صفحة واحدة تُبنى في المتصفح، فالعنوان والوصف هنا يُطبّقان عند فتح الصفحة، ومعهما خريطة موقع على /sitemap.xml وملف /robots.txt.
          </p>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="بانر جديد">
        <div className="space-y-3">
          <Field label="العنوان"><input className="field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="سطر تحت العنوان"><input className="field" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} /></Field>
          <Field label="رابط الصورة (اختياري)"><input className="field" dir="ltr" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} /></Field>
          <Field label="الرابط عند الضغط (اختياري)"><input className="field" dir="ltr" value={form.link_url} onChange={(e) => setForm({ ...form, link_url: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="المكان">
              <select className="field" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}>
                {Object.entries(POSITION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="الترتيب"><input className="field num" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
            <Field label="من تاريخ"><input className="field" type="date" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></Field>
            <Field label="إلى تاريخ"><input className="field" type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></Field>
          </div>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              await api('/site/banners', {
                method: 'POST',
                body: {
                  title: form.title, subtitle: form.subtitle || null, image_url: form.image_url || null,
                  link_url: form.link_url || null, position: form.position, sort: Number(form.sort) || 0,
                  starts_at: form.starts_at || null, ends_at: form.ends_at || null,
                },
              });
              push('تم إضافة البانر');
              setOpen(false);
            })}>
            حفظ
          </button>
        </div>
      </Modal>
    </div>
  );
}
