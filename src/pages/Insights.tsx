import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, AR_DAYS } from '../lib/format';
import Icon from '../components/Icon';

type Forecast = {
  forecast: { days: { date: string; dow: number; revenue: number; orders: number; low: number; high: number; sample_days: number }[]; trend: number; mean_daily: number; sample_days: number; confidence: string; confidence_note: string };
  history: { day: string; revenue: number; orders: number }[];
  method: string;
};
type Summary = { summary: { today: { orders: number; revenue: string }; week: { orders: number; revenue: string }; prev_week: { orders: number; revenue: string }; delta: number | null; low_stock: number; open_orders: number; forecast_tomorrow: { orders: number; revenue: number } }; text: string };
type Ingredient = { id: number; name: string; unit: string; stock: number; demand_7d: number; days_cover: number | null; reorder_qty: number; urgent: boolean; overstock: boolean };
type Menu = { items: { id: number; name: string; price: string; cost: number; units: number; revenue: string; margin: number | null; no_recipe: boolean; trend: number | null; share: number }[]; best: any[]; worst: any[]; most_profitable: any[]; total_revenue: number; without_recipe: number };
type Peak = { hours: { hour: number; orders: number; revenue: string }[]; by_dow: { dow: number; orders: number }[]; peak_hour: { hour: number; orders: number } | null };
type Staffing = { days: { date: string; orders: number; peak_staff: number; plan: { hour: number; orders: number; staff: number }[] }[]; method: string };
type Waste = { overstock: { name: string; unit: string; stock: number; demand_7d: number; cover_days: number | null; tied_value: number }[]; slow_items: { name: string; units_30: number }[]; advice: string };
type Customers = { summary: { customers: number; repeat_customers: number; avg_orders: string; avg_spend: string; repeat_rate: number }; segments: { segment: string; n: number }[]; top: { name: string; phone: string; orders: number; spent: string }[]; all: { id: number; name: string; phone: string }[] };
type Idea = { key: string; title: string; kind: string; scope: string; target_item_id?: number | null; value: number; days: number[] | null; start_time: string | null; end_time: string | null; basis: string; expected: string };
type Reco = { customer: { name: string }; favourites: { name: string; qty: number }[]; suggestions: { name: string; qty: number }[]; method: string };

const dm = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

const SEG: Record<string, string> = { vip: 'VIP', loyal: 'مخلص', new: 'جديد', at_risk: 'متعرض للفقد', inactive: 'غير نشط', no_orders: 'بلا طلبات' };

function Bars({ rows, max }: { rows: { label: string; value: number; sub?: string }[]; max: number }) {
  return (
    <div className="flex items-stretch gap-2 h-44 mt-3">
      {rows.map((r, i) => (
        <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1 min-w-0">
          <div className="text-[10px] text-ink-400 font-semibold whitespace-nowrap">{r.sub || ''}</div>
          <div className="w-full flex-1 bg-ink-900/5 rounded-t-lg relative min-h-0">
            <div className="absolute bottom-0 left-0 right-0 bg-ember-500 rounded-t-lg" style={{ height: `${max > 0 ? Math.max(2, (r.value / max) * 100) : 0}%` }} />
          </div>
          <div className="text-[10px] text-ink-500 truncate w-full text-center">{r.label}</div>
        </div>
      ))}
    </div>
  );
}

export default function Insights() {
  const { currency } = useStore();
  const { push } = useToast();
  const [tab, setTab] = useState<'overview' | 'forecast' | 'stock' | 'menu' | 'customers' | 'staff' | 'ask'>('overview');
  const [sum, setSum] = useState<Summary | null>(null);
  const [fc, setFc] = useState<Forecast | null>(null);
  const [ing, setIng] = useState<{ ingredients: Ingredient[]; to_reorder: number; method: string } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [peak, setPeak] = useState<Peak | null>(null);
  const [staff, setStaff] = useState<Staffing | null>(null);
  const [waste, setWaste] = useState<Waste | null>(null);
  const [cust, setCust] = useState<Customers | null>(null);
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState<{ answer: string; used: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [summaries, setSummaries] = useState<{ day: string; text: string }[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [pick, setPick] = useState('');
  const [reco, setReco] = useState<Reco | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [a, b, c, d, e, f, g, h] = await Promise.all([
          api<Summary>('/insights/summary'),
          api<Forecast>('/insights/forecast?days=7'),
          api<any>('/insights/ingredients'),
          api<Menu>('/insights/menu'),
          api<Peak>('/insights/peak-hours'),
          api<Staffing>('/insights/staffing'),
          api<Waste>('/insights/waste'),
          api<Customers>('/insights/customers'),
        ]);
        setSum(a); setFc(b); setIng(c); setMenu(d); setPeak(e); setStaff(f); setWaste(g); setCust(h);
        const [i9, i10] = await Promise.all([api<{ summaries: { day: string; text: string }[] }>('/insights/summaries'), api<{ ideas: Idea[] }>('/insights/promotion-ideas')]);
        setSummaries(i9.summaries); setIdeas(i10.ideas);
      } catch (err: any) {
        push(err.message, 'err');
      }
    })();
  }, []);

  const ask = async () => {
    if (q.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await api<{ answer: string; used: string[] }>('/insights/ask', { method: 'POST', body: { question: q } });
      setAnswer(res);
    } catch (err: any) {
      push(err.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const recommend = async (id: string) => {
    setPick(id);
    if (!id) return setReco(null);
    try {
      setReco(await api<Reco>(`/insights/recommend?customer_id=${id}`));
    } catch (err: any) {
      push(err.message, 'err');
    }
  };

  const applyIdea = async (key: string) => {
    try {
      await api('/insights/promotion-ideas', { method: 'POST', body: { key } });
      push('تم إنشاء العرض وتفعيله', 'ok');
      setIdeas((prev) => prev.filter((i) => i.key !== key));
    } catch (err: any) {
      push(err.message, 'err');
    }
  };

  const TABS: { key: typeof tab; label: string }[] = [
    { key: 'overview', label: 'نظرة عامة' },
    { key: 'forecast', label: 'التوقعات' },
    { key: 'stock', label: 'المخزون والشراء' },
    { key: 'menu', label: 'الأصناف' },
    { key: 'customers', label: 'العملاء' },
    { key: 'staff', label: 'الذروة والطاقم' },
    { key: 'ask', label: 'اسأل' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-xl text-sm font-bold transition ${tab === t.key ? 'bg-ember-500 text-white' : 'bg-surface/70 text-ink-500 hover:text-ink-700 ring-1 ring-ink-900/5'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <Card className="p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-ember-500/12 text-ember-600 grid place-items-center shrink-0"><Icon name="sparkle" className="w-5 h-5" /></div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink-400 mb-1">ملخص اليوم من المساعد</div>
                <p className="text-[15px] leading-7 font-semibold text-ink-800">{sum?.text || 'جاري التحليل…'}</p>
              </div>
            </div>
          </Card>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="إيراد اليوم" value={money(sum?.summary.today.revenue, currency)} hint={`${sum?.summary.today.orders ?? 0} طلب`} icon="cash" />
            <Stat label="إيراد الأسبوع" value={money(sum?.summary.week.revenue, currency)}
              hint={sum?.summary.delta == null ? `${sum?.summary.week.orders ?? 0} طلب` : `${sum.summary.delta >= 0 ? '▲' : '▼'} ${Math.abs(sum.summary.delta)}% عن الأسبوع السابق`} icon="reports" />
            <Stat label="توقع الغد" value={money(sum?.summary.forecast_tomorrow.revenue, currency)} hint={`${sum?.summary.forecast_tomorrow.orders ?? 0} طلب متوقع`} icon="clock" />
            <Stat label="مواد تحت الحد" value={String(sum?.summary.low_stock ?? 0)} hint={`${sum?.summary.open_orders ?? 0} طلب مفتوح`} icon="alert" tone={(sum?.summary.low_stock || 0) > 0 ? 'warn' : 'default'} />
          </div>
          <Card className="p-5">
            <SectionTitle title="ملخصات يومية محفوظة" sub="يكتبها النظام تلقائياً كل ليلة" />
            {summaries.length === 0 && <p className="text-sm text-ink-400">لا ملخصات محفوظة بعد؛ أول ملخص يُكتب بعد منتصف الليل.</p>}
            {summaries.map((sm) => (
              <div key={sm.day} className="py-2 border-b border-ink-900/5">
                <div className="text-[11px] font-bold text-ink-400 mb-0.5">{dm(sm.day)}</div>
                <p className="text-sm leading-6 text-ink-700">{sm.text}</p>
              </div>
            ))}
          </Card>
          <Card className="p-5">
            <SectionTitle title="آخر ٤ أسابيع" sub="الإيراد اليومي الفعلي" />
            <Bars rows={(fc?.history || []).slice(-28).map((h) => ({ label: dm(h.day), value: h.revenue }))} max={Math.max(1, ...(fc?.history || []).map((h) => h.revenue))} />
          </Card>
        </>
      )}

      {tab === 'forecast' && (
        <Card className="p-5">
          <SectionTitle title="توقع الأيام السبعة القادمة" sub={fc?.forecast.confidence_note} />
          <Bars rows={(fc?.forecast.days || []).map((d) => ({ label: `${AR_DAYS[d.dow]} ${d.date.slice(8)}`, value: d.revenue, sub: `${d.orders}` }))}
            max={Math.max(1, ...(fc?.forecast.days || []).map((d) => d.high))} />
          <div className="overflow-auto mt-4">
            <table className="w-full text-sm">
              <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">اليوم</th><th className="text-right">التاريخ</th><th className="text-right">طلبات</th><th className="text-right">إيراد متوقع</th><th className="text-right">المدى</th><th className="text-right">أيام مشابهة</th></tr></thead>
              <tbody>
                {(fc?.forecast.days || []).map((d) => (
                  <tr key={d.date} className="border-t border-ink-900/5">
                    <td className="py-2 font-semibold">{AR_DAYS[d.dow]}</td>
                    <td className="text-ink-500">{d.date}</td>
                    <td>{d.orders}</td>
                    <td className="font-bold">{money(d.revenue, currency)}</td>
                    <td className="text-ink-500 text-xs">{money(d.low, currency)} – {money(d.high, currency)}</td>
                    <td className="text-ink-500">{d.sample_days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-400 mt-3 leading-6">{fc?.method}</p>
        </Card>
      )}

      {tab === 'stock' && (
        <>
          <Card className="p-5">
            <SectionTitle title="المطلوب شراؤه" sub={`${ing?.to_reorder ?? 0} مادة لا تكفي طلب الأسبوع القادم`} />
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">المادة</th><th className="text-right">المخزون</th><th className="text-right">طلب ٧ أيام</th><th className="text-right">يكفي</th><th className="text-right">اطلب</th></tr></thead>
                <tbody>
                  {(ing?.ingredients || []).slice(0, 25).map((i) => (
                    <tr key={i.id} className="border-t border-ink-900/5">
                      <td className="py-2 font-semibold">{i.name}
                        {i.urgent && <span className="ms-2 text-[10px] font-bold bg-rose-500/15 text-rose-600 rounded-full px-1.5 py-0.5">عاجل</span>}
                        {i.overstock && <span className="ms-2 text-[10px] font-bold bg-amber-500/15 text-amber-600 rounded-full px-1.5 py-0.5">فائض</span>}
                      </td>
                      <td>{i.stock} {i.unit}</td>
                      <td>{i.demand_7d}</td>
                      <td className={i.urgent ? 'text-rose-600 font-bold' : ''}>{i.days_cover == null ? '—' : `${i.days_cover} يوم`}</td>
                      <td className="font-bold">{i.reorder_qty > 0 ? `${i.reorder_qty} ${i.unit}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-400 mt-3 leading-6">{ing?.method}</p>
          </Card>
          <Card className="p-5">
            <SectionTitle title="هدر محتمل" sub={waste?.advice} />
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold text-ink-400 mb-2">مخزون راكد (أكثر من ٢١ يوماً)</div>
                {(waste?.overstock || []).length === 0 && <p className="text-sm text-ink-400">لا يوجد مخزون راكد.</p>}
                {(waste?.overstock || []).map((o, i) => (
                  <div key={i} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                    <span className="font-semibold">{o.name}</span>
                    <span className="text-ink-500">{o.stock} {o.unit} · {o.cover_days == null ? 'بلا حركة' : `${o.cover_days} يوم`} · {money(o.tied_value, currency)}</span>
                  </div>
                ))}
              </div>
              <div>
                <div className="text-xs font-bold text-ink-400 mb-2">أصناف بطيئة (٣٠ يوماً)</div>
                {(waste?.slow_items || []).map((s, i) => (
                  <div key={i} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                    <span className="font-semibold">{s.name}</span><span className="text-ink-500">{s.units_30} طلب</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <SectionTitle title="عروض مقترحة" sub="من الأصناف البطيئة والساعات الهادئة والمخزون الراكد" />
            {ideas.length === 0 && <p className="text-sm text-ink-400">لا اقتراحات حالياً.</p>}
            <div className="grid md:grid-cols-2 gap-3">
              {ideas.map((i) => (
                <div key={i.key} className="rounded-2xl ring-1 ring-ink-900/8 p-3.5">
                  <div className="font-bold text-sm">{i.title}</div>
                  <p className="text-xs text-ink-500 mt-1 leading-6">{i.basis}</p>
                  <p className="text-xs text-ink-400 leading-6">{i.expected}</p>
                  <button onClick={() => applyIdea(i.key)} className="mt-2 px-3 py-1.5 rounded-lg bg-ember-500 text-white text-xs font-bold">أنشئ العرض</button>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {tab === 'menu' && (
        <>
          <div className="grid md:grid-cols-3 gap-3">
            <Card className="p-4"><div className="text-xs font-bold text-ink-400 mb-2">الأكثر مبيعاً</div>
              {(menu?.best || []).map((b: any, i: number) => <div key={i} className="flex justify-between text-sm py-1"><span className="font-semibold truncate">{b.name}</span><span className="text-ink-500">{b.units}</span></div>)}
            </Card>
            <Card className="p-4"><div className="text-xs font-bold text-ink-400 mb-2">أعلى هامش</div>
              {(menu?.most_profitable || []).map((b: any, i: number) => <div key={i} className="flex justify-between text-sm py-1"><span className="font-semibold truncate">{b.name}</span><span className="text-emerald-600 font-bold">{b.margin}%</span></div>)}
              {(menu?.without_recipe || 0) > 0 && <p className="text-[11px] text-ink-400 mt-2">{menu?.without_recipe} صنف بدون وصفة مسجلة، فهامشه غير محسوب.</p>}
            </Card>
            <Card className="p-4"><div className="text-xs font-bold text-ink-400 mb-2">تراجع</div>
              {(menu?.worst || []).length === 0 && <p className="text-sm text-ink-400">لا أصناف متراجعة.</p>}
              {(menu?.worst || []).map((b: any, i: number) => <div key={i} className="flex justify-between text-sm py-1"><span className="font-semibold truncate">{b.name}</span><span className="text-rose-600 font-bold">{b.trend}%</span></div>)}
            </Card>
          </div>
          <Card className="p-5">
            <SectionTitle title="أداء الأصناف" sub={`إيراد ٣٠ يوماً: ${money(menu?.total_revenue, currency)}`} />
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">الصنف</th><th className="text-right">السعر</th><th className="text-right">تكلفة الوصفة</th><th className="text-right">الهامش</th><th className="text-right">مبيع</th><th className="text-right">إيراد</th><th className="text-right">حصة</th><th className="text-right">تغير</th></tr></thead>
                <tbody>
                  {(menu?.items || []).map((m) => (
                    <tr key={m.id} className="border-t border-ink-900/5">
                      <td className="py-2 font-semibold">{m.name}</td>
                      <td>{money(m.price, currency)}</td>
                      <td className="text-ink-500">{money(m.cost, currency)}</td>
                      <td className={m.margin == null ? 'text-ink-400' : m.margin >= 60 ? 'text-emerald-600 font-bold' : m.margin < 30 ? 'text-rose-600 font-bold' : ''}>{m.margin == null ? 'بدون وصفة' : `${m.margin}%`}</td>
                      <td>{m.units}</td>
                      <td>{money(m.revenue, currency)}</td>
                      <td className="text-ink-500">{m.share}%</td>
                      <td className={m.trend == null ? 'text-ink-400' : m.trend >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{m.trend == null ? '—' : `${m.trend}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === 'customers' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="عملاء مسجلون" value={String(cust?.summary.customers ?? 0)} icon="staff" />
            <Stat label="عملاء متكررون" value={String(cust?.summary.repeat_customers ?? 0)} hint={`${cust?.summary.repeat_rate ?? 0}%`} icon="sparkle" />
            <Stat label="متوسط الطلبات" value={Number(cust?.summary.avg_orders || 0).toFixed(1)} icon="orders" />
            <Stat label="متوسط الإنفاق" value={money(cust?.summary.avg_spend, currency)} icon="cash" />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="الشرائح" />
              {(cust?.segments || []).map((s, i) => (
                <div key={i} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                  <span className="font-semibold">{SEG[s.segment] || s.segment}</span><span className="text-ink-500">{s.n}</span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <SectionTitle title="أعلى العملاء" />
              {(cust?.top || []).map((t, i) => (
                <div key={i} className="flex justify-between text-sm py-1.5 border-b border-ink-900/5">
                  <span className="font-semibold truncate">{t.name}</span>
                  <span className="text-ink-500">{t.orders} طلب · {money(t.spent, currency)}</span>
                </div>
              ))}
            </Card>
          </div>
          <Card className="p-5">
            <SectionTitle title="اقتراح أصناف لعميل" sub={reco?.method || 'يختار من أصنافه المفضلة وما لم يجرّبه'} />
            <select value={pick} onChange={(e) => recommend(e.target.value)}
              className="w-full md:w-72 rounded-xl bg-surface/70 ring-1 ring-ink-900/10 px-3 py-2.5 text-sm font-semibold">
              <option value="">اختر عميلاً…</option>
              {(cust?.all || []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
            </select>
            {reco && (
              <div className="grid md:grid-cols-2 gap-4 mt-4">
                <div>
                  <div className="text-xs font-bold text-ink-400 mb-2">المفضلة عند {reco.customer.name}</div>
                  {reco.favourites.length === 0 && <p className="text-sm text-ink-400">لا طلبات سابقة.</p>}
                  {reco.favourites.map((f, i) => <div key={i} className="flex justify-between text-sm py-1 border-b border-ink-900/5"><span>{f.name}</span><span className="text-ink-500">{f.qty}</span></div>)}
                </div>
                <div>
                  <div className="text-xs font-bold text-ink-400 mb-2">جرّب تقترح عليه</div>
                  {reco.suggestions.length === 0 && <p className="text-sm text-ink-400">جرّب كل الأصناف الرائجة بالفعل.</p>}
                  {reco.suggestions.map((f, i) => <div key={i} className="flex justify-between text-sm py-1 border-b border-ink-900/5"><span>{f.name}</span><span className="text-ink-500">{f.qty} طلب هذا الشهر</span></div>)}
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'staff' && (
        <>
          <Card className="p-5">
            <SectionTitle title="ساعات الذروة" sub="عدد الطلبات المدفوعة في كل ساعة خلال آخر ٨ أسابيع" />
            <Bars rows={(peak?.hours || []).map((h) => ({ label: `${h.hour}:00`, value: h.orders, sub: String(h.orders) }))}
              max={Math.max(1, ...(peak?.hours || []).map((h) => h.orders))} />
          </Card>
          <Card className="p-5">
            <SectionTitle title="توزيع الطاقم المقترح" sub={staff?.method} />
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">اليوم</th><th className="text-right">طلبات متوقعة</th><th className="text-right">أعلى عدد طاقم</th><th className="text-right">الساعات المزدحمة</th></tr></thead>
                <tbody>
                  {(staff?.days || []).map((d) => {
                    const busy = d.plan.slice().sort((a, b) => b.orders - a.orders).slice(0, 3).filter((p) => p.orders > 0).map((p) => `${p.hour}:00`).join('، ') || '—';
                    return (
                      <tr key={d.date} className="border-t border-ink-900/5">
                        <td className="py-2 font-semibold">{d.date}</td>
                        <td>{d.orders}</td>
                        <td className="font-bold">{d.peak_staff}</td>
                        <td className="text-ink-500 text-xs">{busy}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === 'ask' && (
        <Card className="p-5">
          <SectionTitle title="اسأل عن مطعمك" sub="الأسئلة تُجاب من أرقامك الفعلية، ويظهر مصدر كل رقم" />
          <div className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()}
              placeholder="مثال: إيه المتوقع بكره؟ / إيه اللي ناقص أشتريه؟ / إيه أكثر صنف مبيعاً؟"
              className="flex-1 rounded-xl bg-surface/70 ring-1 ring-ink-900/10 px-3 py-2.5 text-sm font-semibold" />
            <button onClick={ask} disabled={busy} className="px-4 py-2.5 rounded-xl bg-ember-500 text-white text-sm font-bold disabled:opacity-50">{busy ? '…' : 'اسأل'}</button>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {['إيه المتوقع بكره؟', 'إيه اللي ناقص أشتريه؟', 'إيه أكثر صنف مبيعاً؟', 'إمتى ساعات الزحمة؟', 'إيه أعلى صنف ربح؟', 'كام عميل عندي؟'].map((s) => (
              <button key={s} onClick={() => setQ(s)} className="text-xs font-bold px-2.5 py-1.5 rounded-full bg-surface/70 ring-1 ring-ink-900/10 text-ink-500">{s}</button>
            ))}
          </div>
          {answer && (
            <div className="mt-4 rounded-2xl bg-ember-500/8 p-4">
              <p className="text-[15px] leading-7 font-semibold text-ink-800">{answer.answer}</p>
              <p className="text-[11px] text-ink-400 mt-2">الأرقام المستخدمة: {answer.used.join(' · ')}</p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
