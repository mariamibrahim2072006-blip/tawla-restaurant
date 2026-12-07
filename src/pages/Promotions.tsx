import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money } from '../lib/format';

type Promo = {
  id: number; name: string; kind: string; scope: string; value: string; buy_qty: number; get_qty: number;
  min_order: string; days: number[] | null; start_time: string | null; end_time: string | null;
  starts_at: string | null; ends_at: string | null; active: boolean; priority: number; stackable: boolean;
  note: string | null; uses: number; given: string; live: boolean; item_name: string | null; category_name: string | null;
};
type Combo = { id: number; name: string; price: string; category_name: string | null; active: boolean; components: { name: string; qty: string }[] };

const KIND: Record<string, string> = { percent: 'نسبة %', fixed: 'مبلغ ثابت', bogo: 'اشترِ واحصل', free_delivery: 'توصيل مجاني' };
const SCOPE: Record<string, string> = { order: 'كل الطلب', item: 'صنف محدد', category: 'قسم كامل' };
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export default function Promotions() {
  const { push } = useToast();
  const { currency, data } = useStore();
  const [tab, setTab] = useState<'promos' | 'combos'>('promos');
  const [promos, setPromos] = useState<Promo[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [open, setOpen] = useState(false);
  const [comboOpen, setComboOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<any>({ name: '', kind: 'percent', scope: 'order', value: '10', min_order: '0', buy_qty: '1', get_qty: '1', item_id: '', category_id: '', days: [] as number[], start_time: '', end_time: '', starts_at: '', ends_at: '', priority: '0', stackable: false, note: '' });
  const [comboForm, setComboForm] = useState<any>({ name: '', price: '', category_id: '', components: [{ item_id: '', qty: '1' }, { item_id: '', qty: '1' }] });

  const items = data?.items || [];
  const categories = data?.categories || [];

  const load = async () => {
    const [p, c] = await Promise.all([api<any>('/promotions'), api<any>('/combos')]);
    setPromos(p.promotions);
    setCombos(c.combos);
  };
  useEffect(() => { load().catch((e) => push(e.message, 'err')); }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); await load(); } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <Card className="p-2">
        <div className="flex items-center gap-1.5">
          <button onClick={() => setTab('promos')} className={`rounded-xl px-4 py-2 text-[13px] font-bold ${tab === 'promos' ? 'bg-ember-500 text-white' : 'text-ink-500 hover:bg-ink-50'}`}>العروض</button>
          <button onClick={() => setTab('combos')} className={`rounded-xl px-4 py-2 text-[13px] font-bold ${tab === 'combos' ? 'bg-ember-500 text-white' : 'text-ink-500 hover:bg-ink-50'}`}>الكومبو</button>
          <div className="flex-1" />
          {tab === 'promos'
            ? <button className="btn-primary" onClick={() => setOpen(true)}><Icon name="plus" className="w-4 h-4" /> عرض جديد</button>
            : <button className="btn-primary" onClick={() => setComboOpen(true)}><Icon name="plus" className="w-4 h-4" /> كومبو جديد</button>}
        </div>
      </Card>

      {tab === 'promos' && (
        <Card className="overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
              <tr>
                <th className="text-right px-4 py-2.5 font-bold">العرض</th>
                <th className="text-right px-3 py-2.5 font-bold">النوع</th>
                <th className="text-right px-3 py-2.5 font-bold">النطاق</th>
                <th className="text-right px-3 py-2.5 font-bold">التوقيت</th>
                <th className="text-right px-3 py-2.5 font-bold">استخدام</th>
                <th className="text-right px-3 py-2.5 font-bold">الحالة</th>
                <th className="text-right px-3 py-2.5 font-bold"></th>
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id} className="border-t border-ink-100">
                  <td className="px-4 py-2.5">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-[11px] text-ink-400">{p.note || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 font-bold">
                    {p.kind === 'bogo' ? `اشترِ ${p.buy_qty} واحصل ${p.get_qty}` : p.kind === 'percent' ? `${Number(p.value)}%` : p.kind === 'fixed' ? money(p.value, currency) : 'توصيل مجاني'}
                  </td>
                  <td className="px-3 py-2.5 text-[12px]">
                    {SCOPE[p.scope]}{p.scope === 'item' && p.item_name ? ` · ${p.item_name}` : ''}{p.scope === 'category' && p.category_name ? ` · ${p.category_name}` : ''}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-ink-500">
                    {p.start_time && p.end_time ? `${String(p.start_time).slice(0, 5)}–${String(p.end_time).slice(0, 5)}` : 'طوال اليوم'}
                    {p.days && p.days.length ? ` · ${p.days.map((d) => DAYS[d]).join('، ')}` : ''}
                  </td>
                  <td className="px-3 py-2.5 num">{p.uses} · {money(p.given, currency)}</td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.active && p.live ? 'bg-emerald-100 text-emerald-700' : p.active ? 'bg-amber-100 text-amber-800' : 'bg-ink-100 text-ink-500'}`}>
                      {p.active ? (p.live ? 'يعمل الآن' : 'خارج وقته') : 'موقوف'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-left">
                    <button className="text-[11px] font-bold text-ink-500 hover:underline"
                      onClick={() => run(async () => {
                        await api(`/promotions/${p.id}`, { method: 'PATCH', body: { active: !p.active } });
                        push(p.active ? 'تم إيقاف العرض' : 'تم تفعيل العرض');
                      })}>
                      {p.active ? 'إيقاف' : 'تفعيل'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!promos.length && <Empty text="لا توجد عروض — أنشئ عرضاً ليُطبق تلقائياً على الطلبات" icon="sparkle" />}
        </Card>
      )}

      {tab === 'combos' && (
        <Card className="overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
              <tr>
                <th className="text-right px-4 py-2.5 font-bold">الكومبو</th>
                <th className="text-right px-3 py-2.5 font-bold">المكونات</th>
                <th className="text-right px-3 py-2.5 font-bold">السعر</th>
                <th className="text-right px-3 py-2.5 font-bold">الحالة</th>
                <th className="text-right px-3 py-2.5 font-bold"></th>
              </tr>
            </thead>
            <tbody>
              {combos.map((c) => (
                <tr key={c.id} className="border-t border-ink-100">
                  <td className="px-4 py-2.5 font-bold">{c.name}</td>
                  <td className="px-3 py-2.5 text-[12px] text-ink-500">{c.components.map((x) => `${x.name} × ${Number(x.qty)}`).join(' + ')}</td>
                  <td className="px-3 py-2.5 num font-extrabold">{money(c.price, currency)}</td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100 text-ink-500'}`}>{c.active ? 'متاح' : 'موقوف'}</span>
                  </td>
                  <td className="px-3 py-2.5 text-left">
                    <button className="text-[11px] font-bold text-ink-500 hover:underline"
                      onClick={() => run(async () => {
                        await api(`/combos/${c.id}`, { method: 'PATCH', body: { active: !c.active } });
                        push(c.active ? 'تم إيقاف الكومبو' : 'تم تفعيل الكومبو');
                      })}>
                      {c.active ? 'إيقاف' : 'تفعيل'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!combos.length && <Empty text="لا يوجد كومبو بعد — الكومبو يُباع كصنف واحد ويخصم مكوناته من المخزون" icon="menu" />}
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="عرض جديد" wide>
        <div className="space-y-3">
          <Field label="اسم العرض"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: ساعة سعيدة على المشويات" /></Field>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <Field label="النوع">
              <select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="النطاق">
              <select className="field" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
                {Object.entries(SCOPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            {form.kind !== 'bogo' && form.kind !== 'free_delivery' && (
              <Field label={form.kind === 'percent' ? 'النسبة %' : 'المبلغ'}><input className="field num" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
            )}
            {form.scope === 'item' && (
              <Field label="الصنف">
                <select className="field" value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
                  <option value="">اختر</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </Field>
            )}
            {form.scope === 'category' && (
              <Field label="القسم">
                <select className="field" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">اختر</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            {form.kind === 'bogo' && (
              <>
                <Field label="اشترِ"><input className="field num" value={form.buy_qty} onChange={(e) => setForm({ ...form, buy_qty: e.target.value })} /></Field>
                <Field label="واحصل مجاناً"><input className="field num" value={form.get_qty} onChange={(e) => setForm({ ...form, get_qty: e.target.value })} /></Field>
              </>
            )}
            <Field label="أقل مبلغ للطلب"><input className="field num" value={form.min_order} onChange={(e) => setForm({ ...form, min_order: e.target.value })} /></Field>
            <Field label="من الساعة"><input className="field" type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></Field>
            <Field label="إلى الساعة"><input className="field" type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></Field>
            <Field label="من تاريخ"><input className="field" type="date" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></Field>
            <Field label="إلى تاريخ"><input className="field" type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></Field>
          </div>
          <div>
            <span className="label">أيام الأسبوع (اتركها فارغة لكل يوم)</span>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => (
                <button key={d} type="button"
                  onClick={() => setForm({ ...form, days: form.days.includes(i) ? form.days.filter((x: number) => x !== i) : [...form.days, i] })}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border ${form.days.includes(i) ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface text-ink-500 border-ink-200'}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <Field label="ملاحظة"><input className="field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              await api('/promotions', {
                method: 'POST',
                body: {
                  name: form.name, kind: form.kind, scope: form.scope, value: Number(form.value) || 0,
                  min_order: Number(form.min_order) || 0, buy_qty: Number(form.buy_qty) || 0, get_qty: Number(form.get_qty) || 0,
                  target_item_id: form.item_id || null, target_category_id: form.category_id || null,
                  days: form.days, start_time: form.start_time || null, end_time: form.end_time || null,
                  starts_at: form.starts_at || null, ends_at: form.ends_at || null,
                  priority: Number(form.priority) || 0, stackable: form.stackable, note: form.note || null,
                },
              });
              push('تم إنشاء العرض');
              setOpen(false);
            })}>
            حفظ العرض
          </button>
        </div>
      </Modal>

      <Modal open={comboOpen} onClose={() => setComboOpen(false)} title="كومبو جديد" wide>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="اسم الكومبو"><input className="field" value={comboForm.name} onChange={(e) => setComboForm({ ...comboForm, name: e.target.value })} placeholder="وجبة عائلية" /></Field>
            <Field label="السعر"><input className="field num" value={comboForm.price} onChange={(e) => setComboForm({ ...comboForm, price: e.target.value })} /></Field>
            <Field label="القسم">
              <select className="field" value={comboForm.category_id} onChange={(e) => setComboForm({ ...comboForm, category_id: e.target.value })}>
                <option value="">بدون قسم</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="space-y-2">
            <span className="label">المكونات</span>
            {comboForm.components.map((c: any, idx: number) => (
              <div key={idx} className="grid grid-cols-[1fr_90px_auto] gap-2">
                <select className="field" value={c.item_id}
                  onChange={(e) => setComboForm({ ...comboForm, components: comboForm.components.map((x: any, i: number) => i === idx ? { ...x, item_id: e.target.value } : x) })}>
                  <option value="">اختر صنفاً</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
                <input className="field num" value={c.qty}
                  onChange={(e) => setComboForm({ ...comboForm, components: comboForm.components.map((x: any, i: number) => i === idx ? { ...x, qty: e.target.value } : x) })} />
                <button className="btn-outline" onClick={() => setComboForm({ ...comboForm, components: comboForm.components.filter((_: any, i: number) => i !== idx) })}>
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button className="btn-outline" onClick={() => setComboForm({ ...comboForm, components: [...comboForm.components, { item_id: '', qty: '1' }] })}>
              <Icon name="plus" className="w-4 h-4" /> مكوّن
            </button>
          </div>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              await api('/combos', {
                method: 'POST',
                body: {
                  name: comboForm.name, price: Number(comboForm.price), category_id: comboForm.category_id || null,
                  components: comboForm.components.filter((c: any) => c.item_id).map((c: any) => ({ item_id: Number(c.item_id), qty: Number(c.qty) || 1 })),
                },
              });
              push('تم إنشاء الكومبو');
              setComboOpen(false);
            })}>
            حفظ الكومبو
          </button>
        </div>
      </Modal>
    </div>
  );
}
