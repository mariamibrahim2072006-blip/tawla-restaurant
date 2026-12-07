import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, Field, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, AR_DAYS } from '../lib/format';
import Icon from '../components/Icon';

type Branch = {
  id: number; name: string; code: string; phone: string | null; address: string | null; city: string | null;
  timezone: string; tax_rate: string; service_rate: string; active: boolean;
  orders_30d: number; revenue_30d: string; users_count: number; staff_count: number;
  menu_overrides: number; stock_value: string; low_stock: number;
};
type Detail = {
  branch: Branch;
  hours: { dow: number; opens: string | null; closes: string | null; closed: boolean }[];
  managers: { id: number; name: string; phone: string | null; role: string }[];
  zones: { id: number; name: string; fee: string; min_order: string; eta_min: number; active: boolean }[];
  staff: { id: number; full_name: string; position: string | null; status: string | null }[];
  stock: { id: number; name: string; unit: string; qty: string; low_threshold: string }[];
  menu_overrides: { item_id: number; name: string; price: string; available: boolean; price_override: string | null }[];
};
type Compare = { days: number; total_revenue: number; branches: { id: number; name: string; code: string; orders: number; revenue: string; avg_ticket: string; discounts: string; stock_value: string; share: number }[] };

const TABS = [
  { key: 'profile', label: 'بيانات الفرع' },
  { key: 'hours', label: 'ساعات العمل' },
  { key: 'menu', label: 'المنيو والأسعار' },
  { key: 'team', label: 'المديرون والفريق' },
  { key: 'stock', label: 'المخزون والتوصيل' },
] as const;

export default function Branches() {
  const { currency, data } = useStore();
  const { push } = useToast();
  const [list, setList] = useState<Branch[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [items, setItems] = useState<{ id: number; name: string; price: string; active: boolean }[]>([]);
  const [cmp, setCmp] = useState<Compare | null>(null);
  const [tab, setTab] = useState<typeof TABS[number]['key']>('profile');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', phone: '', city: '', tax_rate: '14', service_rate: '12' });

  const loadList = async () => {
    try {
      const r = await api<{ branches: Branch[] }>('/branches');
      setList(r.branches);
      if (!sel && r.branches.length) setSel(r.branches[0].id);
    } catch (e: any) { push(e.message, 'err'); }
  };
  const loadDetail = async (id: number) => {
    try {
      const [d, m, c] = await Promise.all([
        api<Detail>(`/branches/${id}`),
        api<{ items: any[] }>('/menu'),
        api<Compare>('/branches/compare?days=30'),
      ]);
      setDetail(d); setItems(m.items); setCmp(c);
    } catch (e: any) { push(e.message, 'err'); }
  };

  useEffect(() => { loadList(); }, []);
  useEffect(() => { if (sel) loadDetail(sel); }, [sel]);

  const saveProfile = async () => {
    if (!detail) return;
    try {
      await api(`/branches/${detail.branch.id}`, { method: 'PATCH', body: {
        name: detail.branch.name, phone: detail.branch.phone, address: detail.branch.address,
        city: detail.branch.city, tax_rate: detail.branch.tax_rate, service_rate: detail.branch.service_rate,
        active: detail.branch.active } });
      push('تم حفظ بيانات الفرع', 'ok');
      loadList(); loadDetail(detail.branch.id);
    } catch (e: any) { push(e.message, 'err'); }
  };

  const saveHours = async () => {
    if (!detail) return;
    try {
      await api(`/branches/${detail.branch.id}/hours`, { method: 'PUT', body: { hours: detail.hours } });
      push('تم حفظ ساعات العمل', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const setOverride = async (itemId: number, price: string | null, available: boolean) => {
    if (!detail) return;
    try {
      await api(`/branches/${detail.branch.id}/menu`, { method: 'POST', body: { item_id: itemId, price_override: price, available } });
      push('تم تحديث منيو الفرع', 'ok');
      loadDetail(detail.branch.id);
    } catch (e: any) { push(e.message, 'err'); }
  };

  const createBranch = async () => {
    try {
      await api('/branches', { method: 'POST', body: form });
      setCreating(false); setForm({ name: '', code: '', phone: '', city: '', tax_rate: '14', service_rate: '12' });
      push('تم إنشاء الفرع', 'ok');
      loadList();
    } catch (e: any) { push(e.message, 'err'); }
  };

  const assignManager = async (userId: number) => {
    if (!detail) return;
    try {
      await api(`/branches/${detail.branch.id}/managers`, { method: 'POST', body: { user_id: userId } });
      push('تم تعيين المدير على الفرع', 'ok');
      loadDetail(detail.branch.id);
    } catch (e: any) { push(e.message, 'err'); }
  };

  const managers = (data?.staff || []).filter((s: any) => s.role === 'manager');
  const stats = (detail && list.find((b) => b.id === detail.branch.id)) || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {list.map((b) => (
          <button key={b.id} onClick={() => setSel(b.id)}
            className={`px-3.5 py-2 rounded-xl text-sm font-bold transition ${sel === b.id ? 'bg-ember-500 text-white' : 'bg-surface/70 text-ink-500 ring-1 ring-ink-900/5'}`}>
            {b.name}
            {!b.active && <span className="ms-2 text-[10px] bg-ink-900/10 rounded-full px-1.5">متوقف</span>}
          </button>
        ))}
        <button onClick={() => setCreating((v) => !v)} className="px-3 py-2 rounded-xl text-sm font-bold text-ember-600 ring-1 ring-ember-500/30">
          + فرع جديد
        </button>
      </div>

      {creating && (
        <Card className="p-4">
          <SectionTitle title="فرع جديد" sub="الكود يُستخدم في التقارير والفواتير" />
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="الاسم"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="الكود (إنجليزي)"><input className="field" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="الهاتف"><input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="المدينة"><input className="field" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
            <Field label="ضريبة %"><input className="field" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} /></Field>
            <Field label="خدمة %"><input className="field" value={form.service_rate} onChange={(e) => setForm({ ...form, service_rate: e.target.value })} /></Field>
          </div>
          <button onClick={createBranch} className="mt-3 px-4 py-2 rounded-xl bg-ember-500 text-white text-sm font-bold">أنشئ الفرع</button>
        </Card>
      )}

      {detail && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="إيراد ٣٠ يوماً" value={money(stats?.revenue_30d, currency)} hint={`${stats?.orders_30d ?? 0} طلب`} icon="cash" />
            <Stat label="قيمة المخزون" value={money(stats?.stock_value, currency)} hint={`${stats?.low_stock ?? 0} مادة تحت الحد`} icon="stock" />
            <Stat label="الفريق" value={String(stats?.staff_count ?? detail.staff.length)} hint={`${stats?.users_count ?? 0} حساب دخول`} icon="staff" />
            <Stat label="تعديلات المنيو" value={String(detail.menu_overrides.length)} hint="سعر أو إخفاء خاص بالفرع" icon="menu" />
          </div>

          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`px-3 py-2 rounded-xl text-sm font-bold ${tab === t.key ? 'bg-ember-500 text-white' : 'bg-surface/70 text-ink-500 ring-1 ring-ink-900/5'}`}>{t.label}</button>
            ))}
          </div>

          {tab === 'profile' && (
            <Card className="p-5">
              <SectionTitle title="بيانات الفرع" sub="الضريبة والخدمة تُطبّق على كل طلب في هذا الفرع" />
              <div className="grid md:grid-cols-3 gap-3">
                <Field label="الاسم"><input className="field" value={detail.branch.name} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, name: e.target.value } })} /></Field>
                <Field label="الكود"><input className="field" value={detail.branch.code} readOnly /></Field>
                <Field label="الهاتف"><input className="field" value={detail.branch.phone || ''} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, phone: e.target.value } })} /></Field>
                <Field label="العنوان"><input className="field" value={detail.branch.address || ''} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, address: e.target.value } })} /></Field>
                <Field label="المدينة"><input className="field" value={detail.branch.city || ''} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, city: e.target.value } })} /></Field>
                <Field label="المنطقة الزمنية"><input className="field" value={detail.branch.timezone} readOnly /></Field>
                <Field label="ضريبة %"><input className="field" value={detail.branch.tax_rate} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, tax_rate: e.target.value } })} /></Field>
                <Field label="خدمة %"><input className="field" value={detail.branch.service_rate} onChange={(e) => setDetail({ ...detail, branch: { ...detail.branch, service_rate: e.target.value } })} /></Field>
                <Field label="الحالة">
                  <button onClick={() => setDetail({ ...detail, branch: { ...detail.branch, active: !detail.branch.active } })}
                    className={`px-3 py-2 rounded-xl text-sm font-bold w-full ${detail.branch.active ? 'bg-emerald-500/12 text-emerald-700' : 'bg-ink-900/8 text-ink-500'}`}>
                    {detail.branch.active ? 'يعمل' : 'متوقف'}
                  </button>
                </Field>
              </div>
              <button onClick={saveProfile} className="mt-3 px-4 py-2 rounded-xl bg-ember-500 text-white text-sm font-bold">حفظ</button>
            </Card>
          )}

          {tab === 'hours' && (
            <Card className="p-5">
              <SectionTitle title="ساعات العمل" sub="لكل يوم؛ عطّل اليوم لو الفرع مقفول" />
              <div className="space-y-2">
                {AR_DAYS.map((day, dow) => {
                  const h = detail.hours.find((x) => x.dow === dow) || { dow, opens: '10:00', closes: '23:59', closed: false };
                  return (
                    <div key={dow} className="flex items-center gap-2 text-sm">
                      <div className="w-20 font-semibold">{day}</div>
                      <input type="time" className="field w-32" value={(h.opens || '10:00').slice(0, 5)}
                        onChange={(e) => setDetail({ ...detail, hours: upsertHour(detail.hours, dow, { opens: e.target.value }) })} />
                      <span className="text-ink-400">إلى</span>
                      <input type="time" className="field w-32" value={(h.closes || '23:59').slice(0, 5)}
                        onChange={(e) => setDetail({ ...detail, hours: upsertHour(detail.hours, dow, { closes: e.target.value }) })} />
                      <button onClick={() => setDetail({ ...detail, hours: upsertHour(detail.hours, dow, { closed: !h.closed }) })}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${h.closed ? 'bg-rose-500/12 text-rose-600' : 'bg-emerald-500/12 text-emerald-700'}`}>
                        {h.closed ? 'مقفول' : 'مفتوح'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <button onClick={saveHours} className="mt-3 px-4 py-2 rounded-xl bg-ember-500 text-white text-sm font-bold">حفظ الساعات</button>
            </Card>
          )}

          {tab === 'menu' && (
            <Card className="p-5">
              <SectionTitle title="المنيو والأسعار" sub="سعر خاص أو إخفاء صنف في هذا الفرع فقط؛ الفارغ يعني سعر المنيو العام" />
              <div className="overflow-auto max-h-[520px]">
                <table className="w-full text-sm">
                  <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">الصنف</th><th className="text-right">السعر العام</th><th className="text-right">سعر الفرع</th><th className="text-right">متاح</th></tr></thead>
                  <tbody>
                    {items.map((it) => {
                      const ov = detail.menu_overrides.find((m) => m.item_id === it.id);
                      return (
                        <tr key={it.id} className="border-t border-ink-900/5">
                          <td className="py-1.5 font-semibold">{it.name}</td>
                          <td className="text-ink-500">{money(it.price, currency)}</td>
                          <td>
                            <input className="field w-28" defaultValue={ov?.price_override ? String(ov.price_override) : ''}
                              placeholder="—" onBlur={(e) => {
                                const v = e.target.value.trim();
                                const cur = ov?.price_override ? String(ov.price_override) : '';
                                if (v !== cur) setOverride(it.id, v === '' ? null : v, ov ? ov.available : true);
                              }} />
                          </td>
                          <td>
                            <button onClick={() => setOverride(it.id, ov?.price_override ?? null, !(ov ? ov.available : true))}
                              className={`px-2 py-1 rounded-lg text-xs font-bold ${(ov ? ov.available : true) ? 'bg-emerald-500/12 text-emerald-700' : 'bg-rose-500/12 text-rose-600'}`}>
                              {(ov ? ov.available : true) ? 'متاح' : 'مخفي'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'team' && (
            <div className="grid md:grid-cols-2 gap-4">
              <Card className="p-5">
                <SectionTitle title="مديرو الفرع" sub="المدير يرى بيانات فرعه" />
                {detail.managers.length === 0 && <p className="text-sm text-ink-400">لا مدير معيّن على هذا الفرع.</p>}
                {detail.managers.map((m) => (
                  <div key={m.id} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5"><span className="font-semibold">{m.name}</span><span className="text-ink-500">{m.phone || '—'}</span></div>
                ))}
                <div className="mt-3">
                  <div className="text-xs font-bold text-ink-400 mb-1">تعيين مدير</div>
                  <div className="flex flex-wrap gap-2">
                    {managers.filter((m: any) => !detail.managers.some((x) => x.id === m.id)).map((m: any) => (
                      <button key={m.id} onClick={() => assignManager(m.id)} className="text-xs font-bold px-2.5 py-1.5 rounded-full bg-surface/70 ring-1 ring-ink-900/10">{m.name}</button>
                    ))}
                  </div>
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle title="فريق الفرع" sub={`${detail.staff.length} موظف`} />
                {detail.staff.map((s) => (
                  <div key={s.id} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5"><span className="font-semibold">{s.full_name}</span><span className="text-ink-500">{s.position || '—'}</span></div>
                ))}
              </Card>
            </div>
          )}

          {tab === 'stock' && (
            <div className="grid md:grid-cols-2 gap-4">
              <Card className="p-5">
                <SectionTitle title="مخزون الفرع" sub="ما يملكه هذا الفرع فعلاً" />
                <div className="overflow-auto max-h-80">
                  {detail.stock.map((s) => (
                    <div key={s.id} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                      <span className="font-semibold">{s.name}</span>
                      <span className={Number(s.qty) <= Number(s.low_threshold) ? 'text-rose-600 font-bold' : 'text-ink-500'}>{Number(s.qty)} {s.unit}</span>
                    </div>
                  ))}
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle title="مناطق التوصيل" sub="لكل فرع مناطقه وأسعاره" />
                {detail.zones.length === 0 && <p className="text-sm text-ink-400">لا مناطق توصيل لهذا الفرع.</p>}
                {detail.zones.map((z) => (
                  <div key={z.id} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                    <span className="font-semibold">{z.name}</span>
                    <span className="text-ink-500">{money(z.fee, currency)} · {z.eta_min} د</span>
                  </div>
                ))}
              </Card>
            </div>
          )}

          {cmp && (
            <Card className="p-5">
              <SectionTitle title="مقارنة الفروع" sub={`آخر ${cmp.days} يوماً · الإجمالي ${money(cmp.total_revenue, currency)}`} />
              <div className="overflow-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">الفرع</th><th className="text-right">طلبات</th><th className="text-right">إيراد</th><th className="text-right">متوسط الفاتورة</th><th className="text-right">خصومات</th><th className="text-right">قيمة المخزون</th><th className="text-right">الحصة</th></tr></thead>
                  <tbody>
                    {cmp.branches.map((b) => (
                      <tr key={b.id} className="border-t border-ink-900/5">
                        <td className="py-2 font-semibold">{b.name}</td>
                        <td>{b.orders}</td>
                        <td className="font-bold">{money(b.revenue, currency)}</td>
                        <td>{money(b.avg_ticket, currency)}</td>
                        <td className="text-ink-500">{money(b.discounts, currency)}</td>
                        <td className="text-ink-500">{money(b.stock_value, currency)}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 bg-ink-900/8 rounded-full overflow-hidden"><div className="h-full bg-ember-500" style={{ width: `${b.share}%` }} /></div>
                            <span className="text-xs text-ink-500">{b.share}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
      {!detail && !list.length && <Card className="p-6"><div className="text-center text-ink-400"><Icon name="box" className="w-6 h-6 mx-auto mb-2" />جاري تحميل الفروع…</div></Card>}
    </div>
  );
}

function upsertHour(hours: Detail['hours'], dow: number, patch: Partial<Detail['hours'][number]>) {
  const found = hours.find((h) => h.dow === dow);
  if (found) return hours.map((h) => (h.dow === dow ? { ...h, ...patch } : h));
  return [...hours, { dow, opens: '10:00', closes: '23:59', closed: false, ...patch }].sort((a, b) => a.dow - b.dow);
}
