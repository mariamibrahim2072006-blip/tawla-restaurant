import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { ORDER_TYPE, arTime } from '../lib/format';
import type { KitchenMetrics, KitchenOrder, KitchenStation } from '../types';

/** Fallback interval. The board is pushed the moment an order changes, so this only
 *  covers a dropped realtime connection. */
const POLL_MS = 30000;

const AGING = [
  { over: 20 * 60, cls: 'border-rose-400/70 bg-rose-50/60 dark:bg-rose-500/5', chip: 'bg-rose-500 text-white', label: 'متأخر' },
  { over: 10 * 60, cls: 'border-amber-400/70 bg-amber-50/60 dark:bg-amber-500/5', chip: 'bg-amber-500 text-white', label: 'اقترب' },
  { over: 0, cls: 'border-emerald-400/50', chip: 'bg-emerald-600 text-white', label: 'في الوقت' },
];

const STATUS_LABEL: Record<string, string> = {
  open: 'جديد',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
};

const ITEM_STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: 'لم يبدأ', cls: 'bg-ink-100 text-ink-600' },
  preparing: { label: 'يُحضَّر', cls: 'bg-amber-100 text-amber-700' },
  ready: { label: 'جاهز', cls: 'bg-emerald-100 text-emerald-700' },
};

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export default function Kitchen() {
  const { data, refresh, lastEvent } = useStore();
  const { push } = useToast();
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [station, setStation] = useState('');
  const [metrics, setMetrics] = useState<KitchenMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [sound, setSound] = useState<boolean>(() => {
    try { return localStorage.getItem('tawla.kds.sound') !== 'off'; } catch { return true; }
  });
  const [busy, setBusy] = useState<number | null>(null);
  const known = useRef<Set<number> | null>(null);

  const beep = useCallback(() => {
    if (!sound) return;
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
      setTimeout(() => ctx.close(), 700);
    } catch {}
  }, [sound]);

  const load = useCallback(async () => {
    try {
      const res = await api<{ orders: KitchenOrder[]; stations: KitchenStation[]; server_now: string }>(
        `/kitchen/orders${station ? `?station=${station}` : ''}`,
      );
      setStations(res.stations);
      setOrders(res.orders);
      const ids = new Set(res.orders.map((o) => o.id));
      if (known.current) {
        const fresh = res.orders.filter((o) => !known.current!.has(o.id));
        if (fresh.length) {
          beep();
          push(`طلب جديد: ${fresh.map((o) => o.code || '#' + o.id).join('، ')}`, 'ok');
        }
      }
      known.current = ids;
      setNow(new Date(res.server_now).getTime());
    } catch (e: any) {
      if (e.status !== 401) push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  }, [station, beep, push]);

  const loadMetrics = useCallback(async () => {
    try {
      setMetrics(await api<KitchenMetrics>('/kitchen/metrics'));
    } catch {}
  }, []);

  useEffect(() => {
    setLoading(true);
    known.current = null;
    load();
    loadMetrics();
    const poll = setInterval(load, POLL_MS);
    const tick = setInterval(() => setNow((n) => n + 1000), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load, loadMetrics]);

  // A pushed event means the board changed: reload at once, no waiting for the fallback.
  useEffect(() => {
    if (!lastEvent || !['order', 'kitchen'].includes(lastEvent.topic)) return;
    load();
    if (lastEvent.topic === 'order') loadMetrics();
  }, [lastEvent, load, loadMetrics]);

  const setItem = async (order: KitchenOrder, itemId: number, status: string) => {
    setBusy(itemId);
    try {
      await api(`/kitchen/items/${itemId}`, { method: 'PATCH', body: { status } });
      await load();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const setStatus = async (order: KitchenOrder, status: string) => {
    setBusy(order.id);
    try {
      await api(`/kitchen/orders/${order.id}/status`, { method: 'PATCH', body: { status } });
      push(
        status === 'preparing' ? `بدأ تحضير ${order.code}` : status === 'ready' ? `${order.code} جاهز للتسليم` : `${order.code} تم تسليمه`,
        'ok',
      );
      await load();
      await loadMetrics();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const setPriority = async (order: KitchenOrder) => {
    const next = (Number(order.kitchen_priority || 0) + 1) % 3;
    try {
      await api(`/kitchen/orders/${order.id}/priority`, { method: 'PATCH', body: { priority: next } });
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try { localStorage.setItem('tawla.kds.sound', next ? 'on' : 'off'); } catch {}
    if (next) beep();
  };

  const elapsedOf = (iso: string) => (now - new Date(iso).getTime()) / 1000;

  const sorted = useMemo(() => {
    const rank = (o: KitchenOrder) => (o.status === 'open' ? 0 : o.status === 'preparing' ? 1 : 2);
    return [...orders].sort(
      (a, b) =>
        Number(b.kitchen_priority || 0) - Number(a.kitchen_priority || 0) ||
        rank(a) - rank(b) ||
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }, [orders]);

  const canWrite = (data?.me?.permissions || []).includes('kitchen.write');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-surface border border-ink-100 p-1 overflow-x-auto scroll-thin">
          <button onClick={() => setStation('')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-bold whitespace-nowrap ${station === '' ? 'bg-ember-500 text-white' : 'text-ink-500 hover:text-ink-900'}`}>
            كل المحطات
          </button>
          {stations.map((s) => (
            <button key={s.key} onClick={() => setStation(s.key)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-bold whitespace-nowrap ${station === s.key ? 'bg-ember-500 text-white' : 'text-ink-500 hover:text-ink-900'}`}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button onClick={toggleSound}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-bold ${sound ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-ink-100 text-ink-400 bg-surface'}`}>
          <Icon name="bell" className="w-4 h-4" />
          {sound ? 'التنبيه الصوتي مفعّل' : 'التنبيه الصوتي مغلق'}
        </button>
        <button onClick={() => { load(); loadMetrics(); }}
          className="flex items-center gap-2 rounded-xl border border-ink-100 bg-surface px-3 py-2 text-[12px] font-bold text-ink-500 hover:text-ink-900">
          <Icon name="arrow" className="w-4 h-4 rotate-180" />
          تحديث
        </button>
      </div>

      {metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-surface border border-ink-100 p-3">
            <div className="text-[11px] text-ink-400 font-semibold">طلبات قيد العمل</div>
            <div className="text-xl font-extrabold num">{metrics.today.active}</div>
          </div>
          <div className="rounded-2xl bg-surface border border-ink-100 p-3">
            <div className="text-[11px] text-ink-400 font-semibold">متوسط التحضير اليوم</div>
            <div className="text-xl font-extrabold num">{metrics.today.avg_minutes} د</div>
          </div>
          <div className="rounded-2xl bg-surface border border-ink-100 p-3">
            <div className="text-[11px] text-ink-400 font-semibold">أطول تحضير اليوم</div>
            <div className="text-xl font-extrabold num">{metrics.today.slowest_minutes} د</div>
          </div>
          <div className={`rounded-2xl border p-3 ${metrics.delayed > 0 ? 'bg-rose-50 border-rose-200' : 'bg-surface border-ink-100'}`}>
            <div className="text-[11px] text-ink-400 font-semibold">طلبات متأخرة (أكثر من ٢٠ د)</div>
            <div className={`text-xl font-extrabold num ${metrics.delayed > 0 ? 'text-rose-600' : ''}`}>{metrics.delayed}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-sm text-ink-400 font-semibold">جاري تحميل طلبات المطبخ…</div>
      ) : sorted.length === 0 ? (
        <div className="py-20 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-ink-100 grid place-items-center text-ink-400 mb-3">
            <Icon name="check" className="w-7 h-7" />
          </div>
          <p className="text-sm font-bold text-ink-500">لا توجد طلبات في هذه المحطة الآن</p>
          <p className="text-[12px] text-ink-400 mt-1">الطلبات الجديدة تظهر هنا تلقائياً</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((o) => {
            const elapsed = elapsedOf(o.created_at);
            const age = AGING.find((a) => elapsed >= a.over) || AGING[AGING.length - 1];
            const target = Math.max(5, ...o.items.map((i) => Number(i.prep_minutes) || 0));
            const late = elapsed > target * 60;
            const done = o.items.filter((i) => i.status === 'ready').length;
            return (
              <div key={o.id} className={`rounded-2xl border-2 bg-surface p-3.5 flex flex-col gap-2.5 ${age.cls}`}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold num text-[15px]">{o.code || '#' + o.id}</span>
                      <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-ink-100 text-ink-600">{ORDER_TYPE[o.type] || o.type}</span>
                      {o.source === 'web' && <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-sky-100 text-sky-700">أونلاين</span>}
                      {o.table_label && <span className="text-[11px] text-ink-400 font-semibold">{o.table_label}</span>}
                    </div>
                    <div className="text-[11px] text-ink-400 mt-0.5">
                      {arTime(o.created_at)} · {done}/{o.items.length} جاهز
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className={`rounded-lg px-2 py-1 text-white font-extrabold num text-[13px] ${late ? 'bg-rose-600' : age.chip}`}>
                      {mmss(elapsed)}
                    </div>
                    <div className="text-[10px] text-ink-400 text-center mt-1">هدف {target} د</div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${o.status === 'open' ? 'bg-ink-900 text-white' : o.status === 'preparing' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {STATUS_LABEL[o.status] || o.status}
                  </span>
                  <button onClick={() => setPriority(o)} title="ترتيب الأولوية"
                    className={`text-[10px] font-bold rounded-full px-2 py-0.5 border ${Number(o.kitchen_priority) > 0 ? 'border-gold-400 text-gold-700 bg-gold-400/10' : 'border-ink-200 text-ink-400'}`}>
                    أولوية {Number(o.kitchen_priority) || 0}
                  </button>
                  <div className="flex-1" />
                  {late && <span className="text-[10px] font-bold text-rose-600">متأخر</span>}
                </div>

                <ul className="space-y-1.5">
                  {o.items.map((i) => (
                    <li key={i.id} className={`rounded-xl border px-2.5 py-2 ${i.status === 'ready' ? 'border-emerald-200 bg-emerald-50/60' : 'border-ink-100'}`}>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-extrabold num text-ink-900">{i.qty}×</span>
                        <span className={`text-[13px] font-bold flex-1 ${i.status === 'ready' ? 'line-through text-ink-400' : ''}`}>{i.name}</span>
                        <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${ITEM_STATUS[i.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                          {ITEM_STATUS[i.status]?.label || i.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span className="text-[10px] text-ink-400">{stations.find((s) => s.key === i.station)?.label || i.station}</span>
                        {i.notes && (
                          <span className="text-[10px] font-bold text-gold-700 bg-gold-400/15 rounded px-1.5 py-0.5">📝 {i.notes}</span>
                        )}
                        {i.allergens?.length > 0 && (
                          <span className="text-[10px] font-bold text-rose-700 bg-rose-100 rounded px-1.5 py-0.5">⚠ {i.allergens.join('، ')}</span>
                        )}
                        <div className="flex-1" />
                        {canWrite && i.status !== 'ready' && (
                          <button disabled={busy === i.id}
                            onClick={() => setItem(o, i.id, i.status === 'new' ? 'preparing' : 'ready')}
                            className={`text-[11px] font-bold rounded-lg px-2 py-1 ${i.status === 'new' ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'} disabled:opacity-50`}>
                            {i.status === 'new' ? 'ابدأ' : 'جاهز'}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                {o.notes && (
                  <div className="rounded-xl bg-gold-400/10 border border-gold-400/40 px-2.5 py-1.5 text-[11px] font-bold text-gold-800">
                    ملاحظة الطلب: {o.notes}
                  </div>
                )}

                {canWrite && (
                  <div className="flex gap-2 pt-0.5">
                    {o.status === 'open' && (
                      <button disabled={busy === o.id} onClick={() => setStatus(o, 'preparing')}
                        className="flex-1 rounded-xl bg-amber-500 text-white text-[12px] font-extrabold py-2 disabled:opacity-50">
                        بدء التحضير
                      </button>
                    )}
                    {o.status === 'preparing' && (
                      <button disabled={busy === o.id} onClick={() => setStatus(o, 'ready')}
                        className="flex-1 rounded-xl bg-emerald-600 text-white text-[12px] font-extrabold py-2 disabled:opacity-50">
                        الطلب جاهز
                      </button>
                    )}
                    {o.status === 'ready' && (
                      <button disabled={busy === o.id} onClick={() => setStatus(o, 'served')}
                        className="flex-1 rounded-xl bg-ink-900 text-white text-[12px] font-extrabold py-2 disabled:opacity-50">
                        تم التسليم
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
