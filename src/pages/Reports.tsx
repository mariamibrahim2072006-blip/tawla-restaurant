import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, EGP, todayISO, AR_DAYS } from '../lib/format';
import Icon from '../components/Icon';
import ReportsAnalytics from './ReportsAnalytics';

type Summary = {
  totals: { orders: number; revenue: string; discounts: string; service: string; tax: string; avg_ticket: string; cash: string; card: string; wallet: string };
  top: { name: string; qty: number; revenue: string }[];
  hourly: { hour: number; orders: number; revenue: string }[];
  byType: { type: string; orders: number; revenue: string }[];
  days: { day: string; orders: number; revenue: string }[];
  open_orders: number;
  stock: { value: string; low: number };
};


const fmtDay = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

export default function Reports() {
  const { currency } = useStore();
  const { push } = useToast();
  const [view, setView] = useState<'day' | 'analytics'>('day');
  const [date, setDate] = useState(todayISO());
  const [s, setS] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (d: string) => {
    setLoading(true);
    try {
      const res = await api<Summary>(`/reports/summary?date=${d}`);
      setS(res);
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(date); }, [date]);

  const totals = s?.totals;
  const maxHour = Math.max(1, ...(s?.hourly || []).map((h) => Number(h.revenue)));
  const maxDay = Math.max(1, ...(s?.days || []).map((d) => Number(d.revenue)));
  const payTotal = Number(totals?.cash || 0) + Number(totals?.card || 0) + Number(totals?.wallet || 0);

  if (view === 'analytics') {
    return (
      <div className="space-y-4">
        <div className="flex gap-1 rounded-2xl bg-ink-50 p-1 w-fit">
          <button onClick={() => setView('day')} className="px-3 py-2 rounded-xl text-[12px] font-bold text-ink-400 hover:text-ink-700">يوم محدد</button>
          <button onClick={() => setView('analytics')} className="px-3 py-2 rounded-xl text-[12px] font-bold bg-surface text-ink-900 shadow-card">تحليلات الفترة</button>
        </div>
        <ReportsAnalytics />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setView('analytics')} className="btn-ghost text-xs">تحليلات الفترة</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="field w-auto num" />
        <button onClick={() => setDate(todayISO())} className="btn-ghost">اليوم</button>
        <div className="flex-1" />
        <span className="chip bg-amber-100 text-amber-700">بيانات تجريبية للعرض</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="إيرادات اليوم" value={money(totals?.revenue || 0, currency)} icon="reports" tone="dark" hint={`${totals?.orders || 0} طلب مدفوع`} />
        <Stat label="متوسط الفاتورة" value={money(totals?.avg_ticket || 0, currency)} icon="cash" />
        <Stat label="الخصومات" value={money(totals?.discounts || 0, currency)} icon="wallet" tone="warn" />
        <Stat label="قيمة المخزون" value={money(s?.stock.value || 0, currency)} icon="stock" hint={`${s?.stock.low || 0} مادة تحت الحد`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-5">
          <SectionTitle title="مبيعات آخر ١٤ يوم" sub="الإيراد اليومي" />
          <AreaChart data={(s?.days || []).map((d) => ({ label: fmtDay(d.day), value: Number(d.revenue) }))} max={maxDay} currency={currency} />
        </Card>

        <Card className="p-5">
          <SectionTitle title="طرق الدفع" sub="توزيع إيراد اليوم" />
          <div className="space-y-3 mt-2">
            {[
              ['كاش', Number(totals?.cash || 0), 'bg-emerald-500'],
              ['بطاقة', Number(totals?.card || 0), 'bg-ink-800'],
              ['محفظة', Number(totals?.wallet || 0), 'bg-ember-500'],
            ].map(([label, v, cls]: any) => (
              <div key={label}>
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="font-semibold text-ink-600">{label}</span>
                  <span className="num font-extrabold">{money(v, currency)}</span>
                </div>
                <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                  <div className={`h-full rounded-full ${cls}`} style={{ width: `${payTotal ? (v / payTotal) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-ink-100 space-y-1.5 text-[12px]">
            <div className="flex justify-between"><span className="text-ink-500">ضريبة محصلة</span><span className="num font-bold">{money(totals?.tax || 0, currency)}</span></div>
            <div className="flex justify-between"><span className="text-ink-500">خدمة محصلة</span><span className="num font-bold">{money(totals?.service || 0, currency)}</span></div>
            <div className="flex justify-between"><span className="text-ink-500">طلبات نشطة الآن</span><span className="num font-bold">{s?.open_orders || 0}</span></div>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <SectionTitle title="المبيعات بالساعة" sub="ذروة اليوم" />
          <div className="flex items-end gap-1.5 h-40">
            {(s?.hourly || []).length === 0 && <p className="text-[12px] text-ink-400 m-auto">لا مبيعات في هذا اليوم</p>}
            {(s?.hourly || []).map((h) => (
              <div key={h.hour} className="flex-1 flex flex-col items-center justify-end gap-1 group">
                <span className="text-[9px] num font-bold text-ink-400 opacity-0 group-hover:opacity-100">{EGP(h.revenue)}</span>
                <div className="w-full rounded-t-md bg-ember-400/80 hover:bg-ember-500 transition" style={{ height: `${Math.max(4, (Number(h.revenue) / maxHour) * 100)}%` }} />
                <span className="text-[9px] num text-ink-400">{h.hour}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="الأصناف الأكثر مبيعاً" sub="حسب الكمية" />
          <div className="space-y-2.5">
            {(s?.top || []).map((t, i) => {
              const max = Math.max(1, ...(s?.top || []).map((x) => Number(x.qty)));
              return (
                <div key={t.name} className="flex items-center gap-3">
                  <span className="w-5 text-[11px] font-extrabold text-ink-300 num">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-[12px] mb-1">
                      <span className="font-bold truncate">{t.name}</span>
                      <span className="num font-extrabold">{t.qty} <span className="text-ink-400 font-semibold">· {money(t.revenue, currency)}</span></span>
                    </div>
                    <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden">
                      <div className="h-full rounded-full bg-ink-800" style={{ width: `${(Number(t.qty) / max) * 100}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
            {!(s?.top || []).length && <p className="text-[12px] text-ink-400 py-8 text-center">لا مبيعات في هذا اليوم</p>}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle title="أنواع الطلبات" sub="صالة / تيك أواي / دليفري" />
        <div className="grid sm:grid-cols-3 gap-3">
          {(s?.byType || []).map((t) => (
            <div key={t.type} className="rounded-2xl border border-ink-100 p-4">
              <div className="text-[11px] font-bold text-ink-400">{t.type === 'dine_in' ? 'صالة' : t.type === 'takeaway' ? 'تيك أواي' : 'دليفري'}</div>
              <div className="text-xl font-extrabold num mt-1">{money(t.revenue, currency)}</div>
              <div className="text-[11px] text-ink-400 mt-0.5">{t.orders} طلب</div>
            </div>
          ))}
          {!(s?.byType || []).length && <p className="text-[12px] text-ink-400">لا بيانات</p>}
        </div>
      </Card>
    </div>
  );
}

function AreaChart({ data, max, currency }: { data: { label: string; value: number }[]; max: number; currency: string }) {
  if (!data.length) return <p className="text-[12px] text-ink-400 py-16 text-center">لا مبيعات بعد</p>;
  const w = 640;
  const h = 170;
  const pad = 8;
  const step = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0;
  const pts = data.map((d, i) => [pad + i * step, h - pad - (d.value / max) * (h - pad * 2)]);
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h - pad} L${pts[0][0].toFixed(1)},${h - pad} Z`;
  return (
    <div className="mt-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[170px]" preserveAspectRatio="none">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fe7d12" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#fe7d12" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad} x2={w - pad} y1={h - pad - f * (h - pad * 2)} y2={h - pad - f * (h - pad * 2)} stroke="#eeeef1" strokeWidth="1" />
        ))}
        <path d={area} fill="url(#g)" />
        <path d={line} fill="none" stroke="#ef6108" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="#fff" stroke="#ef6108" strokeWidth="2" />)}
      </svg>
      <div className="flex justify-between text-[9px] text-ink-400 num mt-1 px-1">
        {data.map((d, i) => <span key={i}>{i % 2 === 0 ? d.label : ''}</span>)}
      </div>
    </div>
  );
}
