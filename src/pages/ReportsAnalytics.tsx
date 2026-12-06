import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, Empty, useToast } from '../components/ui';
import { useStore } from '../store';
import { api, getToken } from '../lib/api';
import { money, todayISO, arDate } from '../lib/format';
import Icon from '../components/Icon';

type Line = { name: string; revenue: number | string; qty?: number; orders?: number };
type Product = { name: string; qty: number; revenue: number; cost: number; profit: number; margin: number };
type Analytics = {
  from: string; to: string;
  totals: { orders: number; revenue: number; net_sales: string; avg_ticket: number; cogs: number; gross_profit: number; food_cost_pct: number; cash: string; card: string; wallet: string; dine_in: number; takeaway: number; delivery: number };
  cancellation: { cancelled: number; attempted: number; rate: number };
  trend: { days: { day: string; orders: number; revenue: string }[]; weeks: { bucket: string; orders: number; revenue: string }[]; months: { bucket: string; orders: number; revenue: string }[]; years: { bucket: string; orders: number; revenue: string }[] };
  by_branch: Line[];
  by_category: Line[];
  products: Product[];
  worst: Product[];
  best_margin: Product[];
  unsold: { id: number; name: string }[];
  operations: { avg_completion_minutes: number; avg_prep_minutes: number; prep_measured: number };
  tables: { rows: { label: string; orders: number; revenue: string; avg_minutes: string }[]; days: number; turnover: number };
  staff: { name: string; orders: number; revenue: string; avg_ticket: string }[];
  attendance: { name: string; days_present: number; days_absent: number; late_minutes: number; hours: string }[];
  shifts: { shift_name: string; assignments: number; completed: number }[];
  reservations: { total: number; seated: number; cancelled: number; conversion: number };
  deliveries: { total: number; delivered: number; avg_minutes: number };
};

const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const EXPORTS: { key: string; label: string }[] = [
  { key: 'daily', label: 'المبيعات اليومية' },
  { key: 'products', label: 'الأصناف' },
  { key: 'payments', label: 'المدفوعات' },
  { key: 'staff', label: 'الموظفين' },
  { key: 'expenses', label: 'المصروفات' },
];

export default function ReportsAnalytics() {
  const { currency } = useStore();
  const { push } = useToast();
  const [from, setFrom] = useState(() => shift(29));
  const [to, setTo] = useState(todayISO());
  const [a, setA] = useState<Analytics | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    try {
      setA(await api<Analytics>(`/reports/analytics?from=${from}&to=${to}`));
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };
  useEffect(() => { load(); }, [from, to]);

  const download = async (kind: string) => {
    try {
      const res = await fetch(`/api/reports/export?type=${kind}&from=${from}&to=${to}`, {
        headers: getToken() ? { authorization: `Bearer ${getToken()}` } : {},
      });
      if (!res.ok) throw new Error('تعذر التصدير');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tawla-${kind}-${from}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      push('تم تنزيل الملف', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const maxDay = Math.max(1, ...(a?.trend.days || []).map((d) => Number(d.revenue)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="field w-auto num" />
        <span className="text-ink-300 text-xs">إلى</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="field w-auto num" />
        {[7, 30, 90].map((d) => (
          <button key={d} onClick={() => { setFrom(shift(d - 1)); setTo(todayISO()); }} className="btn-ghost text-xs">{d} يوم</button>
        ))}
        <div className="flex-1" />
        {EXPORTS.map((x) => (
          <button key={x.key} onClick={() => download(x.key)} className="btn-ghost text-xs">
            <Icon name="print" className="w-3.5 h-3.5" /> {x.label}
          </button>
        ))}
      </div>

      {!a ? (
        <Card className="p-8 text-center text-sm text-ink-400">{busy ? 'جاري التحليل…' : 'لا بيانات'}</Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="إجمالي المبيعات" value={money(a.totals.revenue, currency)} icon="reports" tone="dark" hint={`${a.totals.orders} طلب مدفوع`} />
            <Stat label="متوسط الفاتورة" value={money(a.totals.avg_ticket, currency)} icon="cash" hint={`صافي ${money(a.totals.net_sales, currency)}`} />
            <Stat label="تكلفة الطعام" value={`${a.totals.food_cost_pct}%`} icon="box" tone="warn" hint={`تكلفة ${money(a.totals.cogs, currency)}`} />
            <Stat label="الربح الإجمالي" value={money(a.totals.gross_profit, currency)} icon="sparkle" tone="good" hint="مبيعات − تكلفة طعام" />
          </div>

          <Card className="p-5">
            <SectionTitle title="اتجاه المبيعات" sub={`${arDate(a.from)} — ${arDate(a.to)} · ${a.trend.days.length} يوم`} />
            <div className="flex items-end gap-1 h-28">
              {a.trend.days.map((d) => (
                <div key={d.day} className="flex-1 h-full flex items-end group relative">
                  <div className="w-full bg-ember-500/80 rounded-t" style={{ height: `${Math.max(3, (Number(d.revenue) / maxDay) * 100)}%` }} />
                  <div className="absolute -top-7 right-1/2 translate-x-1/2 hidden group-hover:block whitespace-nowrap rounded bg-ink-900 text-white text-[10px] px-2 py-1 num">
                    {money(d.revenue, currency)}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mt-4 text-[12px]">
              <div>
                <div className="text-ink-400 font-semibold mb-1">أسبوعي</div>
                {a.trend.weeks.map((w) => <div key={w.bucket} className="flex justify-between border-b border-ink-100 py-0.5"><span className="num text-ink-500">{w.bucket}</span><span className="num font-bold">{money(w.revenue, currency)}</span></div>)}
              </div>
              <div>
                <div className="text-ink-400 font-semibold mb-1">شهري</div>
                {a.trend.months.map((m) => <div key={m.bucket} className="flex justify-between border-b border-ink-100 py-0.5"><span className="num text-ink-500">{m.bucket}</span><span className="num font-bold">{money(m.revenue, currency)}</span></div>)}
              </div>
              <div>
                <div className="text-ink-400 font-semibold mb-1">سنوي</div>
                {a.trend.years.map((y) => <div key={y.bucket} className="flex justify-between border-b border-ink-100 py-0.5"><span className="num text-ink-500">{y.bucket}</span><span className="num font-bold">{money(y.revenue, currency)}</span></div>)}
              </div>
            </div>
          </Card>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="المبيعات حسب الفرع" />
              {a.by_branch.length === 0 ? <Empty text="لا مبيعات" /> : a.by_branch.map((b) => (
                <div key={b.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{b.name}</span>
                  <span className="num font-bold">{money(b.revenue, currency)} <span className="text-ink-300 text-xs">({b.orders})</span></span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <SectionTitle title="المبيعات حسب القسم" />
              {a.by_category.length === 0 ? <Empty text="لا مبيعات" /> : a.by_category.map((c) => (
                <div key={c.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{c.name} <span className="text-ink-300 text-xs num">{c.qty}</span></span>
                  <span className="num font-bold">{money(c.revenue, currency)}</span>
                </div>
              ))}
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-ink-100"><SectionTitle title="أفضل الأصناف" sub="بالإيراد" /></div>
              <table className="w-full text-sm">
                <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                  <th className="text-right p-2 font-semibold">الصنف</th><th className="text-left p-2 font-semibold">كمية</th>
                  <th className="text-left p-2 font-semibold">إيراد</th><th className="text-left p-2 font-semibold">هامش</th>
                </tr></thead>
                <tbody>
                  {a.products.slice(0, 8).map((p) => (
                    <tr key={p.name} className="border-t border-ink-100">
                      <td className="p-2 font-semibold">{p.name}</td>
                      <td className="p-2 text-left num">{p.qty}</td>
                      <td className="p-2 text-left num">{money(p.revenue, currency)}</td>
                      <td className={`p-2 text-left num font-bold ${p.margin >= 40 ? 'text-emerald-700' : 'text-amber-700'}`}>{p.margin}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-ink-100"><SectionTitle title="أقل الأصناف مبيعاً" sub="فرصة لمراجعة المنيو" /></div>
              <table className="w-full text-sm">
                <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                  <th className="text-right p-2 font-semibold">الصنف</th><th className="text-left p-2 font-semibold">كمية</th>
                  <th className="text-left p-2 font-semibold">إيراد</th><th className="text-left p-2 font-semibold">هامش</th>
                </tr></thead>
                <tbody>
                  {a.worst.slice(0, 8).map((p) => (
                    <tr key={p.name} className="border-t border-ink-100">
                      <td className="p-2 font-semibold">{p.name}</td>
                      <td className="p-2 text-left num">{p.qty}</td>
                      <td className="p-2 text-left num">{money(p.revenue, currency)}</td>
                      <td className="p-2 text-left num">{p.margin}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5">
              <SectionTitle title="التشغيل" sub="من سجل حالات الطلب" />
              <div className="space-y-2 text-sm">
                <div className="flex justify-between border-b border-ink-100 pb-2"><span className="text-ink-500">متوسط إتمام الطلب</span><span className="num font-bold">{a.operations.avg_completion_minutes} د</span></div>
                <div className="flex justify-between border-b border-ink-100 pb-2"><span className="text-ink-500">متوسط التحضير</span><span className="num font-bold">{a.operations.avg_prep_minutes} د</span></div>
                <div className="flex justify-between border-b border-ink-100 pb-2"><span className="text-ink-500">طلبات ملغاة</span><span className="num font-bold">{a.cancellation.cancelled} ({a.cancellation.rate}%)</span></div>
                <div className="flex justify-between"><span className="text-ink-500">دوران الطاولة</span><span className="num font-bold">{a.tables.turnover} طلب/طاولة/يوم</span></div>
              </div>
              <p className="text-[11px] text-ink-400 mt-3 leading-relaxed">
                {a.operations.prep_measured < 5
                  ? `زمن التحضير مقيس على ${a.operations.prep_measured} طلب فقط لأن المطبخ بدأ يسجّل أوقاته حديثاً.`
                  : `زمن التحضير مقيس على ${a.operations.prep_measured} طلب.`}
              </p>
            </Card>
            <Card className="p-5">
              <SectionTitle title="الموظفون" sub="مبيعات الفترة" />
              {a.staff.length === 0 ? <Empty text="لا مبيعات مسجلة على موظف" /> : a.staff.slice(0, 6).map((s) => (
                <div key={s.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{s.name} <span className="text-ink-300 text-xs num">{s.orders}</span></span>
                  <span className="num font-bold">{money(s.revenue, currency)}</span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <SectionTitle title="الحضور والورديات" />
              {a.attendance.length === 0 ? <Empty text="لا حضور مسجل في الفترة" /> : a.attendance.slice(0, 5).map((x) => (
                <div key={x.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{x.name}</span>
                  <span className="num text-ink-500">{x.days_present} يوم · {Number(x.hours).toFixed(1)} س</span>
                </div>
              ))}
              {a.shifts.length > 0 && (
                <div className="mt-3 text-[12px] text-ink-400">
                  {a.shifts.map((s) => <div key={s.shift_name} className="flex justify-between"><span>{s.shift_name}</span><span className="num">{s.completed}/{s.assignments}</span></div>)}
                </div>
              )}
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="أصناف لم تُبع في الفترة" sub={`${a.unsold.length} صنف`} />
              {a.unsold.length === 0 ? <Empty text="كل الأصناف بيعت" icon="check" /> : (
                <div className="flex flex-wrap gap-2">
                  {a.unsold.map((u) => <span key={u.id} className="chip bg-ink-50 text-ink-500">{u.name}</span>)}
                </div>
              )}
            </Card>
            <Card className="p-5">
              <SectionTitle title="الحجوزات والتوصيل" sub="يظهر الرقم فقط إذا كانت الوحدة مستخدمة" />
              <div className="space-y-2 text-sm">
                <div className="flex justify-between border-b border-ink-100 pb-2"><span className="text-ink-500">حجوزات</span><span className="num font-bold">{a.reservations.total} · تحويل {a.reservations.conversion}%</span></div>
                <div className="flex justify-between"><span className="text-ink-500">توصيل</span><span className="num font-bold">{a.deliveries.delivered}/{a.deliveries.total} · {a.deliveries.avg_minutes} د</span></div>
              </div>
              {a.reservations.total === 0 && a.deliveries.total === 0 && (
                <p className="text-[11px] text-ink-400 mt-3 leading-relaxed">لا توجد حجوزات أو توصيلات مسجلة بعد، فالشاشة تعرض أصفاراً حقيقية وليست تقديرات.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
