import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, Field, Empty, useToast, Modal } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, todayISO, arDate, arTime } from '../lib/format';
import Icon from '../components/Icon';

type Tab = 'board' | 'drivers' | 'zones' | 'performance' | 'earnings';

type Delivery = {
  id: number; order_id: number; code?: string; customer_name?: string; customer_phone?: string;
  delivery_address?: string; total?: string; status: string; fee: string;
  zone_name?: string; driver_name?: string; driver_phone?: string; driver_id?: number;
  created_at: string; assigned_at?: string; picked_up_at?: string; delivered_at?: string;
  estimated_at?: string; failed_reason?: string; order_status?: string;
};
type Driver = { id: number; name: string; phone: string; vehicle?: string; status: string; active: boolean; active_orders: number; delivered_week: number; pay_per_delivery: string };
type Zone = { id: number; name: string; fee: string; min_order: string; eta_min: number; fee_per_km: string; active: boolean; orders: number };
type Earn = {
  from: string; to: string;
  per_driver: { id: number; name: string; pay_per_delivery: string; delivered: number; failed: number; earnings: string }[];
  totals: { delivered: number; failed: number; earnings: number };
};
type MyEarn = {
  driver?: { name: string; pay_per_delivery: string };
  month?: { from: string; to: string; delivered: number; earnings: number };
  days?: { day: string; n: number; earnings: string }[];
};
type Perf = {
  totals: { total: number; delivered: number; failed: number; avg_minutes: number; avg_ride_minutes: number; on_time_pct: number; fail_pct: number; fees: string };
  per_driver: { name: string; deliveries: number; delivered: number; failed: number; avg_minutes: string }[];
  per_zone: { name: string; deliveries: number; fees: string }[];
};

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار سائق', cls: 'bg-ink-100 text-ink-600' },
  assigned: { label: 'مع سائق', cls: 'bg-sky-100 text-sky-700' },
  picked_up: { label: 'في الطريق', cls: 'bg-amber-100 text-amber-700' },
  delivered: { label: 'تم التسليم', cls: 'bg-emerald-100 text-emerald-700' },
  failed: { label: 'فشل', cls: 'bg-rose-100 text-rose-600' },
};

const DRIVER_STATUS: Record<string, string> = { offline: 'خارج الخدمة', available: 'متاح', on_delivery: 'في توصيل' };

export default function Delivery() {
  const { currency, data } = useStore();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('board');
  const [board, setBoard] = useState<{ active: Delivery[]; recent: Delivery[]; drivers: { id: number; name: string; status: string }[] } | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [perf, setPerf] = useState<Perf | null>(null);
  const [earn, setEarn] = useState<Earn | null>(null);
  const [myEarn, setMyEarn] = useState<MyEarn | null>(null);
  const [range, setRange] = useState({ from: `${todayISO().slice(0, 8)}01`, to: todayISO() });
  const [busy, setBusy] = useState(false);
  const [driverForm, setDriverForm] = useState(false);
  const [zoneForm, setZoneForm] = useState(false);
  const [draft, setDraft] = useState({ name: '', phone: '', vehicle: '' });
  const [zDraft, setZDraft] = useState({ name: '', fee: '', min_order: '', eta_min: '40', fee_per_km: '' });
  const [proof, setProof] = useState<{ d: Delivery; kind: 'delivered' | 'failed' } | null>(null);
  const [proofNote, setProofNote] = useState('');

  const isDriver = data?.me?.role === 'driver';
  const canWrite = (data?.me?.permissions || []).includes('orders.write') || (data?.me?.permissions || []).includes('*');
  const [mine, setMine] = useState<{ driver?: { id: number; name: string; status: string }; deliveries: Delivery[]; recent: { id: number; status: string; code: string; delivered_at?: string; proof_note?: string; failed_reason?: string }[] } | null>(null);

  const loadMine = async () => {
    setBusy(true);
    try {
      const [m, e] = await Promise.all([api('/delivery/mine'), api<MyEarn>('/delivery/earnings/mine')]);
      setMine(m as any);
      setMyEarn(e);
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };
  useEffect(() => { if (isDriver) loadMine(); }, [isDriver]);

  const load = async (t: Tab = tab) => {
    setBusy(true);
    try {
      if (t === 'board') setBoard(await api('/delivery/board'));
      if (t === 'drivers') setDrivers((await api<{ drivers: Driver[] }>('/delivery/drivers')).drivers);
      if (t === 'zones') setZones((await api<{ zones: Zone[] }>('/delivery/zones')).zones);
      if (t === 'performance') setPerf(await api<Perf>('/delivery/performance'));
      if (t === 'earnings') setEarn(await api<Earn>(`/delivery/earnings?from=${range.from}&to=${range.to}`));
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };
  useEffect(() => { load(tab); }, [tab]);
  useEffect(() => {
    if (tab !== 'board') return;
    const id = setInterval(() => load('board'), 15000);
    return () => clearInterval(id);
  }, [tab]);

  const assign = async (d: Delivery, driverId: number) => {
    setBusy(true);
    try {
      await api(`/delivery/${d.id}/assign`, { method: 'POST', body: { driver_id: driverId } });
      push('تم إسناد الطلب للسائق', 'ok');
      await load('board');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const move = async (d: Delivery, status: string, extra: Record<string, any> = {}) => {
    setBusy(true);
    try {
      await api(`/delivery/${d.id}/status`, { method: 'POST', body: { status, ...extra } });
      push('تم تحديث حالة التوصيل', 'ok');
      setProof(null);
      setProofNote('');
      await load('board');
      if (isDriver) await loadMine();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addDriver = async () => {
    setBusy(true);
    try {
      await api('/delivery/drivers', { method: 'POST', body: draft });
      push('تم إضافة السائق', 'ok');
      setDriverForm(false);
      setDraft({ name: '', phone: '', vehicle: '' });
      await load('drivers');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addZone = async () => {
    setBusy(true);
    try {
      await api('/delivery/zones', { method: 'POST', body: { ...zDraft, fee: Number(zDraft.fee || 0), min_order: Number(zDraft.min_order || 0), eta_min: Number(zDraft.eta_min || 40), fee_per_km: Number(zDraft.fee_per_km || 0) } });
      push('تم إضافة المنطقة', 'ok');
      setZoneForm(false);
      setZDraft({ name: '', fee: '', min_order: '', eta_min: '40', fee_per_km: '' });
      await load('zones');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const setDriverStatus = async (d: Driver, status: string) => {
    try {
      await api(`/delivery/drivers/${d.id}`, { method: 'PATCH', body: { status } });
      await load('drivers');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const setDriverPay = async (d: Driver, pay_per_delivery: number) => {
    try {
      await api(`/delivery/drivers/${d.id}`, { method: 'PATCH', body: { pay_per_delivery } });
      push('تم تحديث أجر التوصيلة', 'ok');
      await load('drivers');
    } catch (e: any) { push(e.message, 'err'); }
  };

  if (isDriver) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="توصيلاتي الآن" value={String(mine?.deliveries.length || 0)} icon="orders" tone="dark" hint={mine?.driver?.name || ''} />
          <Stat label="آخر التوصيلات" value={String(mine?.recent.length || 0)} icon="check" hint="سجل حديث" />
          <Stat label="توصيلات الشهر" value={String(myEarn?.month?.delivered || 0)} icon="orders" hint={myEarn?.month ? `من ${arDate(myEarn.month.from)}` : ''} />
          <Stat label="أرباحي هذا الشهر" value={money(myEarn?.month?.earnings || 0, currency)} icon="finance" tone="dark"
            hint={Number(myEarn?.driver?.pay_per_delivery || 0) ? `${money(myEarn?.driver?.pay_per_delivery || 0, currency)} للتوصيلة` : 'لم يُحدد أجر بعد'} />
        </div>
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100"><SectionTitle title="توصيلاتي" sub="استلم ثم أكّد التسليم" /></div>
          {!mine?.deliveries.length ? <Empty text="لا توصيلات مسندة إليك الآن" icon="orders" /> : (
            <div className="divide-y divide-ink-100">
              {mine.deliveries.map((d) => (
                <div key={d.id} className="p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold num">{d.code}</span>
                    <span className={`chip ${STATUS[d.status]?.cls}`}>{STATUS[d.status]?.label}</span>
                    <div className="flex-1" />
                    <span className="num font-bold">{money(d.total, currency)}</span>
                  </div>
                  <div className="text-[12px] text-ink-600">{d.customer_name} · <span className="num">{d.customer_phone}</span></div>
                  <div className="text-[12px] text-ink-500">{d.delivery_address}</div>
                  <div className="text-[11px] text-ink-400">{d.zone_name || 'بدون منطقة'} · {arTime(d.created_at)}</div>
                  <div className="flex gap-2 pt-1">
                    {d.status === 'assigned' && <button onClick={() => move(d, 'picked_up')} className="btn-primary text-xs" disabled={busy}>استلمت الطلب</button>}
                    {d.status === 'picked_up' && <button onClick={() => { setProof({ d, kind: 'delivered' }); setProofNote(''); }} className="btn-primary text-xs" disabled={busy}>تم التسليم</button>}
                    <button onClick={() => { setProof({ d, kind: 'failed' }); setProofNote(''); }} className="btn-ghost text-xs text-rose-600" disabled={busy}>تعذر التوصيل</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100"><SectionTitle title="آخر ما سلّمته" /></div>
          {!mine?.recent.length ? <Empty text="لا سجل بعد" /> : mine.recent.map((r) => (
            <div key={r.id} className="flex items-center gap-2 p-3 border-b border-ink-100 text-sm">
              <span className="num font-semibold">{r.code}</span>
              <span className={`chip ${STATUS[r.status]?.cls}`}>{STATUS[r.status]?.label}</span>
              <div className="flex-1" />
              <span className="text-[11px] text-ink-400">{r.proof_note || r.failed_reason || ''}</span>
            </div>
          ))}
        </Card>
        <Modal open={!!proof} onClose={() => setProof(null)} title={proof?.kind === 'delivered' ? 'تأكيد التسليم' : 'سبب عدم التوصيل'}>
          <div className="space-y-3">
            <Field label={proof?.kind === 'delivered' ? 'اسم من استلم الطلب' : 'السبب'}>
              <input value={proofNote} onChange={(e) => setProofNote(e.target.value)} className="field" />
            </Field>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={busy}
                onClick={async () => {
                  if (!proof) return;
                  await move(proof.d, proof.kind, proof.kind === 'delivered' ? { proof_note: proofNote } : { failed_reason: proofNote });
                  await loadMine();
                }}>تأكيد</button>
              <button className="btn-ghost" onClick={() => setProof(null)}>إلغاء</button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-2xl bg-ink-50 p-1">
          {([['board', 'لوحة التوصيل'], ['drivers', 'السائقون'], ['zones', 'المناطق والأسعار'], ['performance', 'الأداء'], ['earnings', 'أرباح السائقين']] as [Tab, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-3 py-2 rounded-xl text-[12px] font-bold transition ${tab === k ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-400 hover:text-ink-700'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {tab === 'drivers' && <button onClick={() => setDriverForm(true)} className="btn-primary"><Icon name="plus" className="w-4 h-4" /> سائق جديد</button>}
        {tab === 'zones' && <button onClick={() => setZoneForm(true)} className="btn-primary"><Icon name="plus" className="w-4 h-4" /> منطقة جديدة</button>}
      </div>

      {tab === 'board' && board && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="قيد التوصيل" value={String(board.active.length)} icon="orders" tone="dark" hint="بانتظار أو في الطريق" />
            <Stat label="سائقون متاحون" value={String(board.drivers.filter((d) => d.status === 'available').length)} icon="staff" tone="good" hint={`${board.drivers.length} في الخدمة`} />
            <Stat label="تم اليوم" value={String(board.recent.filter((r) => r.status === 'delivered' && r.delivered_at && new Date(r.delivered_at).toLocaleDateString('en-CA') === todayISO()).length)} icon="check" />
            <Stat label="فشل" value={String(board.recent.filter((r) => r.status === 'failed').length)} icon="alert" tone="warn" hint="آخر 40 توصيل" />
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100"><SectionTitle title="طلبات التوصيل النشطة" sub="تحديث تلقائي كل ١٥ ثانية" /></div>
            {board.active.length === 0 ? <Empty text="لا توجد طلبات توصيل الآن" icon="orders" /> : (
              <div className="divide-y divide-ink-100">
                {board.active.map((d) => (
                  <div key={d.id} className="p-4 flex flex-wrap items-center gap-3">
                    <div className="min-w-[160px]">
                      <div className="font-bold text-sm">{d.code} · {d.customer_name || 'عميل'}</div>
                      <div className="text-[11px] text-ink-400 num">{d.customer_phone}</div>
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-[12px] text-ink-500 truncate">{d.delivery_address || 'بدون عنوان'}</div>
                      <div className="text-[11px] text-ink-400">{d.zone_name || 'بدون منطقة'} · {money(d.fee, currency)} · {arTime(d.created_at)}</div>
                    </div>
                    <span className={`chip ${STATUS[d.status]?.cls || 'bg-ink-100 text-ink-600'}`}>{STATUS[d.status]?.label || d.status}</span>
                    {d.driver_name ? <span className="text-[12px] font-semibold">{d.driver_name}</span> : (
                      <select className="field w-auto text-xs" defaultValue="" onChange={(e) => e.target.value && assign(d, Number(e.target.value))} disabled={busy}>
                        <option value="">إسناد سائق…</option>
                        {board.drivers.map((dr) => <option key={dr.id} value={dr.id} disabled={dr.status === 'offline'}>{dr.name}</option>)}
                      </select>
                    )}
                    <div className="flex gap-1">
                      {d.status === 'assigned' && <button onClick={() => move(d, 'picked_up')} className="btn-ghost text-xs" disabled={busy}>استلم</button>}
                      {d.status === 'picked_up' && <button onClick={() => { setProof({ d, kind: 'delivered' }); setProofNote(''); }} className="btn-primary text-xs" disabled={busy}>تم التسليم</button>}
                      <button onClick={() => { setProof({ d, kind: 'failed' }); setProofNote(''); }} className="btn-ghost text-xs text-rose-600" disabled={busy}>فشل</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100"><SectionTitle title="آخر التوصيلات" /></div>
            {board.recent.length === 0 ? <Empty text="لا سجل بعد" /> : (
              <table className="w-full text-sm">
                <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                  <th className="text-right p-2 font-semibold">الطلب</th><th className="text-right p-2 font-semibold">السائق</th>
                  <th className="text-right p-2 font-semibold">الحالة</th><th className="text-right p-2 font-semibold">الاستلام</th>
                  <th className="text-left p-2 font-semibold">المدة</th>
                </tr></thead>
                <tbody>
                  {board.recent.slice(0, 12).map((r) => {
                    const mins = r.delivered_at ? Math.round((new Date(r.delivered_at).getTime() - new Date(r.created_at).getTime()) / 60000) : null;
                    return (
                      <tr key={r.id} className="border-t border-ink-100">
                        <td className="p-2 font-semibold num">{r.code}</td>
                        <td className="p-2">{r.driver_name || '—'}</td>
                        <td className="p-2"><span className={`chip ${STATUS[r.status]?.cls}`}>{STATUS[r.status]?.label}</span></td>
                        <td className="p-2 text-ink-500">{arTime(r.delivered_at)}</td>
                        <td className="p-2 text-left num">{mins != null ? `${mins} د` : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}

      {tab === 'drivers' && (
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100"><SectionTitle title="السائقون" sub={`${drivers.length} سائق`} /></div>
          {drivers.length === 0 ? <Empty text="لا سائقين مسجلين" icon="staff" /> : (
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                <th className="text-right p-3 font-semibold">السائق</th><th className="text-right p-3 font-semibold">الهاتف</th>
                <th className="text-right p-3 font-semibold">المركبة</th><th className="text-right p-3 font-semibold">الحالة</th>
                <th className="text-left p-3 font-semibold">أجر التوصيلة</th>
                <th className="text-left p-3 font-semibold">طلبات مفتوحة</th><th className="text-left p-3 font-semibold">هذا الأسبوع</th>
                <th className="text-left p-3 font-semibold" />
              </tr></thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d.id} className="border-t border-ink-100">
                    <td className="p-3 font-semibold">{d.name}</td>
                    <td className="p-3 num text-ink-500">{d.phone}</td>
                    <td className="p-3 text-ink-500">{d.vehicle || '—'}</td>
                    <td className="p-3"><span className={`chip ${d.status === 'available' ? 'bg-emerald-100 text-emerald-700' : d.status === 'on_delivery' ? 'bg-amber-100 text-amber-700' : 'bg-ink-100 text-ink-600'}`}>{DRIVER_STATUS[d.status] || d.status}</span></td>
                    <td className="p-3 text-left">
                      <input type="number" min="0" step="1" defaultValue={Number(d.pay_per_delivery)} disabled={!canWrite}
                        onBlur={(e) => { const v = Number(e.target.value); if (v !== Number(d.pay_per_delivery)) setDriverPay(d, v); }}
                        className="field w-24 text-xs num text-left" />
                    </td>
                    <td className="p-3 text-left num">{d.active_orders}</td>
                    <td className="p-3 text-left num">{d.delivered_week}</td>
                    <td className="p-3 text-left">
                      <select className="field w-auto text-xs" value={d.status} onChange={(e) => setDriverStatus(d, e.target.value)}>
                        <option value="available">متاح</option>
                        <option value="on_delivery">في توصيل</option>
                        <option value="offline">خارج الخدمة</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'zones' && (
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100"><SectionTitle title="مناطق التوصيل" sub="السعر والحد الأدنى ووقت الوصول المتوقع" /></div>
          {zones.length === 0 ? <Empty text="لا مناطق" /> : (
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                <th className="text-right p-3 font-semibold">المنطقة</th><th className="text-left p-3 font-semibold">رسم التوصيل</th>
                <th className="text-left p-3 font-semibold">حد أدنى</th><th className="text-left p-3 font-semibold">وصول متوقع</th>
                <th className="text-left p-3 font-semibold">لكل كم</th><th className="text-left p-3 font-semibold">طلبات</th>
              </tr></thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id} className="border-t border-ink-100">
                    <td className="p-3 font-semibold">{z.name}</td>
                    <td className="p-3 text-left num">{money(z.fee, currency)}</td>
                    <td className="p-3 text-left num">{money(z.min_order, currency)}</td>
                    <td className="p-3 text-left num">{z.eta_min} د</td>
                    <td className="p-3 text-left num">{Number(z.fee_per_km) ? money(z.fee_per_km, currency) : '—'}</td>
                    <td className="p-3 text-left num">{z.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'performance' && perf && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="توصيلات الفترة" value={String(perf.totals.total)} icon="orders" tone="dark" hint={`${perf.totals.delivered} تم · ${perf.totals.failed} فشل`} />
            <Stat label="متوسط الزمن" value={`${perf.totals.avg_minutes} د`} icon="clock" hint={`من الطلب للتسليم · ${perf.totals.avg_ride_minutes} د في الطريق`} />
            <Stat label="في الموعد" value={`${perf.totals.on_time_pct}%`} icon="check" tone="good" hint="مقارنة بالوقت المتوقع" />
            <Stat label="رسوم التوصيل" value={money(perf.totals.fees, currency)} icon="cash" tone="warn" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="حسب السائق" />
              {perf.per_driver.length === 0 ? <Empty text="لا بيانات" /> : perf.per_driver.map((d) => (
                <div key={d.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{d.name}</span>
                  <span className="num text-ink-500">{d.delivered}/{d.deliveries} · {Number(d.avg_minutes).toFixed(0)} د</span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <SectionTitle title="حسب المنطقة" />
              {perf.per_zone.length === 0 ? <Empty text="لا بيانات" /> : perf.per_zone.map((z) => (
                <div key={z.name} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span>{z.name}</span>
                  <span className="num text-ink-500">{z.deliveries} · {money(z.fees, currency)}</span>
                </div>
              ))}
            </Card>
          </div>
        </>
      )}

      <Modal open={!!proof} onClose={() => setProof(null)} title={proof?.kind === 'delivered' ? 'تأكيد التسليم' : 'تسجيل فشل التوصيل'}>
        <div className="space-y-3">
          <Field label={proof?.kind === 'delivered' ? 'اسم من استلم الطلب' : 'سبب الفشل'}>
            <input value={proofNote} onChange={(e) => setProofNote(e.target.value)} className="field" placeholder={proof?.kind === 'delivered' ? 'مثال: العميل نفسه' : 'مثال: لم يرد والرقم مغلق'} />
          </Field>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={busy}
              onClick={() => proof && move(proof.d, proof.kind, proof.kind === 'delivered' ? { proof_note: proofNote } : { failed_reason: proofNote })}>
              تأكيد
            </button>
            <button className="btn-ghost" onClick={() => setProof(null)}>إلغاء</button>
          </div>
        </div>
      </Modal>

      {tab === 'earnings' && (
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100 flex flex-wrap items-end gap-3">
            <SectionTitle title="أرباح السائقين" sub="عدد التوصيلات المسلَّمة × أجر التوصيلة لكل سائق" />
            <div className="flex-1" />
            <Field label="من"><input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="field w-auto num" /></Field>
            <Field label="إلى"><input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="field w-auto num" /></Field>
            <button className="btn-ghost" onClick={() => load('earnings')} disabled={busy}>تحديث</button>
          </div>
          {earn && (
            <div className="p-4 grid grid-cols-2 lg:grid-cols-3 gap-3 border-b border-ink-100">
              <Stat label="توصيلات مسلَّمة" value={String(earn.totals.delivered)} icon="check" tone="dark" />
              <Stat label="إجمالي الأرباح" value={money(earn.totals.earnings, currency)} icon="finance" hint="مستحقة للسائقين في الفترة" />
              <Stat label="توصيلات فاشلة" value={String(earn.totals.failed)} icon="orders" hint="لا تُحتسب في الأرباح" />
            </div>
          )}
          {!earn?.per_driver.length ? <Empty text="لا سائقين مسجلين" icon="staff" /> : (
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                <th className="text-right p-3 font-semibold">السائق</th>
                <th className="text-left p-3 font-semibold">مسلَّمة</th>
                <th className="text-left p-3 font-semibold">فاشلة</th>
                <th className="text-left p-3 font-semibold">أجر التوصيلة</th>
                <th className="text-left p-3 font-semibold">الأرباح</th>
              </tr></thead>
              <tbody>
                {earn.per_driver.map((r) => (
                  <tr key={r.id} className="border-t border-ink-100">
                    <td className="p-3 font-semibold">{r.name}</td>
                    <td className="p-3 text-left num">{r.delivered}</td>
                    <td className="p-3 text-left num text-ink-400">{r.failed}</td>
                    <td className="p-3 text-left num">{Number(r.pay_per_delivery) ? money(r.pay_per_delivery, currency) : 'لم يُحدد'}</td>
                    <td className="p-3 text-left num font-extrabold">{money(r.earnings, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Modal open={driverForm} onClose={() => setDriverForm(false)} title="سائق جديد">
        <div className="space-y-3">
          <Field label="الاسم"><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="field" /></Field>
          <Field label="الهاتف"><input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className="field num" placeholder="01xxxxxxxxx" /></Field>
          <Field label="المركبة"><input value={draft.vehicle} onChange={(e) => setDraft({ ...draft, vehicle: e.target.value })} className="field" placeholder="موتوسيكل / سيارة" /></Field>
          <div className="flex gap-2"><button onClick={addDriver} disabled={busy} className="btn-primary flex-1">حفظ</button><button onClick={() => setDriverForm(false)} className="btn-ghost">إلغاء</button></div>
        </div>
      </Modal>

      <Modal open={zoneForm} onClose={() => setZoneForm(false)} title="منطقة توصيل">
        <div className="space-y-3">
          <Field label="المنطقة"><input value={zDraft.name} onChange={(e) => setZDraft({ ...zDraft, name: e.target.value })} className="field" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="رسم التوصيل"><input type="number" value={zDraft.fee} onChange={(e) => setZDraft({ ...zDraft, fee: e.target.value })} className="field num" /></Field>
            <Field label="حد أدنى للطلب"><input type="number" value={zDraft.min_order} onChange={(e) => setZDraft({ ...zDraft, min_order: e.target.value })} className="field num" /></Field>
            <Field label="وصول متوقع (دقيقة)"><input type="number" value={zDraft.eta_min} onChange={(e) => setZDraft({ ...zDraft, eta_min: e.target.value })} className="field num" /></Field>
            <Field label="لكل كم (اختياري)"><input type="number" value={zDraft.fee_per_km} onChange={(e) => setZDraft({ ...zDraft, fee_per_km: e.target.value })} className="field num" /></Field>
          </div>
          <div className="flex gap-2"><button onClick={addZone} disabled={busy} className="btn-primary flex-1">حفظ</button><button onClick={() => setZoneForm(false)} className="btn-ghost">إلغاء</button></div>
        </div>
      </Modal>
    </div>
  );
}
