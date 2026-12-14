import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Modal, SectionTitle, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money } from '../lib/format';

type FloorTable = {
  id: number; label: string; zone: string; seats: number; status: string;
  waiter_id: number | null; waiter: string | null;
  order_id: number | null; order_code: string | null; order_status: string | null;
  order_total: string | null; order_subtotal: string | null; order_running: number;
  order_notes: string | null;
  lines: number; items: number; open_requests: number;
};
type ServiceRequest = {
  id: number; table_id: number | null; kind: string; note: string | null;
  status: string; table_label: string | null; raised_name: string | null; created_at: string;
};
type Floor = { tables: FloorTable[]; requests: ServiceRequest[]; staff: { id: number; name: string; role: string }[]; me: { id: number; name: string; role: string } };

// The six states of a table on the floor (section 10). The colours are the ones
// the rest of the dashboard already uses, so nothing new has to be learned.
const STATUS: Record<string, { label: string; box: string; chip: string }> = {
  free: { label: 'متاحة', box: 'border-emerald-200 bg-emerald-50/60', chip: 'bg-emerald-100 text-emerald-700' },
  reserved: { label: 'محجوزة', box: 'border-amber-200 bg-amber-50/60', chip: 'bg-amber-100 text-amber-800' },
  occupied: { label: 'مشغولة', box: 'border-ember-300 bg-ember-50', chip: 'bg-ember-100 text-ember-700' },
  waiting_food: { label: 'منتظرة أكل', box: 'border-orange-200 bg-orange-50/60', chip: 'bg-orange-100 text-orange-800' },
  waiting_payment: { label: 'منتظرة الحساب', box: 'border-indigo-200 bg-indigo-50/60', chip: 'bg-indigo-100 text-indigo-700' },
  cleaning: { label: 'تنظيف', box: 'border-ink-200 bg-surface', chip: 'bg-ink-100 text-ink-600' },
};

const KIND: Record<string, string> = { assistance: 'استعانة', cleaning: 'نظافة', bill: 'الحساب' };
const ORDER_STATUS: Record<string, string> = {
  open: 'مفتوح', preparing: 'في المطبخ', ready: 'جاهز', served: 'اتقدم', paid: 'مدفوع', cancelled: 'ملغي',
};

type Line = { itemId: number; qty: number };

export default function Waiter() {
  const { data, refresh } = useStore();
  const { push } = useToast();
  const [floor, setFloor] = useState<Floor | null>(null);
  const [zone, setZone] = useState<string>('all');
  const [mine, setMine] = useState(false);
  const [open, setOpen] = useState<FloorTable | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [cat, setCat] = useState<number | 'all'>('all');
  const [transferTo, setTransferTo] = useState<string>('');
  const [mergeFrom, setMergeFrom] = useState<string>('');
  const [note, setNote] = useState('');
  const [lines2, setLines2] = useState<{ id: number; name: string; qty: number; price: string }[]>([]);
  const [splitPick, setSplitPick] = useState<number[]>([]);
  const [splitOpen, setSplitOpen] = useState(false);

  const items = data?.items || [];
  const categories = data?.categories || [];
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const load = useCallback(async () => {
    try {
      const res = await api<Floor>('/waiter/floor');
      setFloor(res);
      setOpen((prev) => (prev ? res.tables.find((t) => t.id === prev.id) || null : null));
    } catch (e: any) {
      push(e.message, 'err');
    }
  }, [push]);

  useEffect(() => { load(); }, [load]);

  // The floor is a live board: a waiter keeps it open all shift, so it re-reads
  // every 20 seconds instead of going stale between taps.
  useEffect(() => {
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const tables = floor?.tables || [];
  const requests = floor?.requests || [];
  const zones = Array.from(new Set(tables.map((t) => t.zone)));
  const me = floor?.me;

  const shown = tables
    .filter((t) => (zone === 'all' ? true : t.zone === zone))
    .filter((t) => (mine ? t.waiter_id === me?.id : true));

  const setStatus = async (t: FloorTable, status: string) => {
    setBusy(true);
    try {
      await api(`/tables/${t.id}`, { method: 'PATCH', body: { status } });
      await load();
      push(`${t.label}: ${STATUS[status]?.label || status}`);
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const takeTable = async (t: FloorTable) => {
    if (!me) return;
    setBusy(true);
    try {
      await api(`/tables/${t.id}`, { method: 'PATCH', body: { waiter_id: me.id } });
      await load();
      push(`الطاولة ${t.label} بقت معاك`);
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const call = async (t: FloorTable, kind: string) => {
    setBusy(true);
    try {
      await api('/service-requests', { method: 'POST', body: { table_id: t.id, kind, note: note || undefined } });
      setNote('');
      await load();
      push(kind === 'bill' ? 'طلبت الحساب' : kind === 'cleaning' ? 'طلبت النظافة' : 'طلبت المساعدة');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const answer = async (r: ServiceRequest, status: 'ack' | 'done') => {
    try {
      await api(`/service-requests/${r.id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (e: any) { push(e.message, 'err'); }
  };

  const sendToKitchen = async (t: FloorTable) => {
    if (!t.order_id) return;
    setBusy(true);
    try {
      await api(`/orders/${t.order_id}/status`, { method: 'PATCH', body: { status: 'preparing' } });
      await load();
      refresh();
      push('الطلب راح المطبخ');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const transfer = async (t: FloorTable) => {
    const to = Number(transferTo);
    if (!to) return push('اختار الطاولة الجديدة', 'err');
    setBusy(true);
    try {
      await api(`/tables/${t.id}/transfer`, { method: 'POST', body: { to_table_id: to } });
      setTransferTo('');
      await load();
      push('اتنقل الطلب');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const add = (id: number) =>
    setLines((prev) => (prev.find((l) => l.itemId === id)
      ? prev.map((l) => (l.itemId === id ? { ...l, qty: l.qty + 1 } : l))
      : [...prev, { itemId: id, qty: 1 }]));
  const dec = (id: number) =>
    setLines((prev) => prev.flatMap((l) => (l.itemId === id ? (l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : []) : [l])));

  const cartTotal = lines.reduce((s, l) => s + Number(byId.get(l.itemId)?.price || 0) * l.qty, 0);

  const saveLines = async () => {
    if (!open || !lines.length) return;
    setBusy(true);
    try {
      if (open.order_id) {
        for (const l of lines) {
          await api(`/orders/${open.order_id}/items`, { method: 'POST', body: { item_id: l.itemId, qty: l.qty } });
        }
      } else {
        await api('/orders', {
          method: 'POST',
          body: { type: 'dine_in', table_id: open.id, items: lines.map((l) => ({ item_id: l.itemId, qty: l.qty })) },
        });
      }
      setLines([]);
      setPickerOpen(false);
      await load();
      refresh();
      push(open.order_id ? 'اتضافت الأصناف' : 'اتفتح الطلب');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const openTable = async (t: FloorTable) => {
    setOpen(t);
    setLines2([]);
    setSplitPick([]);
    setMergeFrom('');
    setTransferTo('');
    if (t.order_id) {
      try {
        const res = await api<{ order: { items: { id: number; name: string; qty: number; price: string }[] } }>(`/orders/${t.order_id}`);
        setLines2(res.order.items || []);
      } catch (e: any) { /* the sheet still works without the lines */ }
    }
  };

  const split = async () => {
    if (!open?.order_id || !splitPick.length) return;
    setBusy(true);
    try {
      await api(`/orders/${open.order_id}/split`, { method: 'POST', body: { item_ids: splitPick } });
      setSplitOpen(false);
      setSplitPick([]);
      await load();
      refresh();
      push('اتقسم الحساب لطلبين');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const merge = async (t: FloorTable) => {
    const from = Number(mergeFrom);
    if (!from) return push('اختار الطاولة اللي هتتدمج', 'err');
    setBusy(true);
    try {
      await api(`/tables/${t.id}/merge`, { method: 'POST', body: { from_table_id: from } });
      setMergeFrom('');
      await load();
      refresh();
      push('اتدمجت الطاولتين');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const visibleItems = items
    .filter((i) => i.active)
    .filter((i) => (cat === 'all' ? true : i.category_id === cat));

  const counts = tables.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      {/* calls from the floor */}
      {requests.length > 0 && (
        <Card className="p-4 border-amber-200 bg-amber-50/50">
          <div className="flex items-center gap-2 mb-3">
            <Icon name="bell" className="w-4 h-4 text-amber-700" />
            <span className="font-extrabold text-amber-900">نداءات على الصالة</span>
            <span className="chip bg-amber-100 text-amber-800">{requests.length}</span>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center gap-2 rounded-xl bg-surface border border-amber-200 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold text-ink-900">
                    {r.table_label || 'من غير طاولة'} · {KIND[r.kind] || r.kind}
                  </div>
                  <div className="text-[11px] text-ink-400 truncate">
                    {r.raised_name || '—'}{r.note ? ` · ${r.note}` : ''}
                  </div>
                </div>
                <button className="btn-outline text-[11px] px-2 py-1" onClick={() => answer(r, 'ack')} disabled={r.status === 'ack'}>
                  {r.status === 'ack' ? 'مستلم' : 'استلمت'}
                </button>
                <button className="btn-primary text-[11px] px-2 py-1" onClick={() => answer(r, 'done')}>تم</button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
        {Object.keys(STATUS).map((k) => (
          <Card key={k} className="p-3">
            <div className="text-[11px] font-semibold text-ink-400">{STATUS[k].label}</div>
            <div className="text-xl font-extrabold num mt-0.5">{counts[k] || 0}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className={`chip ${zone === 'all' ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`} onClick={() => setZone('all')}>كل المناطق</button>
        {zones.map((z) => (
          <button key={z} className={`chip ${zone === z ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`} onClick={() => setZone(z)}>{z}</button>
        ))}
        <button className={`chip ${mine ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`} onClick={() => setMine((v) => !v)}>
          طاولاتي
        </button>
        <button className="btn-outline text-[12px] py-2 ms-auto" onClick={load}><Icon name="clock" className="w-4 h-4" /> تحديث</button>
      </div>

      {!shown.length && <Card><Empty text="مفيش طاولات في المنطقة دي" icon="tables" /></Card>}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {shown.map((t) => {
          const st = STATUS[t.status] || STATUS.free;
          return (
            <button key={t.id} onClick={() => openTable(t)}
              className={`text-right rounded-2xl p-4 border shadow-card transition hover:shadow-pop ${st.box}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="font-extrabold text-ink-900">{t.label}</div>
                <span className={`chip ${st.chip}`}>{st.label}</span>
              </div>
              <div className="text-[11px] text-ink-400 mt-0.5">{t.seats} أفراد · {t.zone}</div>
              {t.order_code ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] font-bold num rounded-lg bg-surface/70 px-2 py-0.5">{t.order_code}</span>
                  <span className="text-[11px] font-semibold num">{money(Number(t.order_running || 0))}</span>
                </div>
              ) : (
                <div className="mt-2 text-[11px] text-ink-300">مفيش طلب</div>
              )}
              <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-400">
                {t.waiter ? <span className="truncate">ويتر: {t.waiter}</span> : <span>من غير ويتر</span>}
                {t.open_requests > 0 && <span className="chip bg-amber-100 text-amber-800 ms-auto">{t.open_requests} نداء</span>}
              </div>
            </button>
          );
        })}
      </div>

      <Modal open={!!open} onClose={() => { setOpen(null); setLines([]); }} title={open ? `${open.label} · ${open.zone}` : ''} wide>
        {open && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(STATUS) as string[]).map((k) => (
                <button key={k} onClick={() => setStatus(open, k)} disabled={busy}
                  className={`chip ${open.status === k ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`}>
                  {STATUS[k].label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-ink-100 p-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-bold">{open.order_code ? `طلب ${open.order_code}` : 'مفيش طلب مفتوح'}</span>
                <span className="text-ink-400 num">{open.order_code ? money(Number(open.order_running || 0)) : ''}</span>
              </div>
              {open.order_id && (
                <div className="text-[11px] text-ink-400 mt-1">
                  {open.items} صنف · الحالة: {ORDER_STATUS[open.order_status || ''] || open.order_status}
                  {open.order_notes ? ` · ${open.order_notes}` : ''}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button className="btn-primary" onClick={() => { setLines([]); setPickerOpen(true); }} disabled={busy}>
                <Icon name="plus" className="w-4 h-4" /> {open.order_id ? 'أضف أصناف' : 'افتح طلب'}
              </button>
              <button className="btn-outline" onClick={() => sendToKitchen(open)} disabled={busy || !open.order_id || open.order_status === 'preparing'}>
                <Icon name="orders" className="w-4 h-4" /> ابعت للمطبخ
              </button>
              <button className="btn-outline" onClick={() => call(open, 'bill')} disabled={busy || !open.order_id}>
                <Icon name="cash" className="w-4 h-4" /> طلب الحساب
              </button>
              <button className="btn-outline" onClick={() => call(open, 'cleaning')} disabled={busy}>
                <Icon name="sparkle" className="w-4 h-4" /> نظافة
              </button>
              <button className="btn-outline" onClick={() => call(open, 'assistance')} disabled={busy}>
                <Icon name="bell" className="w-4 h-4" /> استعانة
              </button>
              <button className="btn-outline" onClick={() => takeTable(open)} disabled={busy || open.waiter_id === me?.id}>
                <Icon name="staff" className="w-4 h-4" /> خد الطاولة
              </button>
            </div>

            {open.order_id && (
              <button className="btn-outline" onClick={() => { setSplitPick([]); setSplitOpen(true); }} disabled={busy || lines2.length < 2}>
                <Icon name="orders" className="w-4 h-4" /> قسّم الحساب
              </button>
            )}

            {open.order_id && (
              <div className="rounded-xl border border-ink-100 p-3">
                <div className="text-[12px] font-bold mb-2">دمج طاولة على نفس الحساب</div>
                <div className="flex gap-2">
                  <select className="field" value={mergeFrom} onChange={(e) => setMergeFrom(e.target.value)}>
                    <option value="">اختار طاولة عليها طلب</option>
                    {tables.filter((t) => t.id !== open.id && t.order_id).map((t) => (
                      <option key={t.id} value={t.id}>{t.label} · {t.order_code}</option>
                    ))}
                  </select>
                  <button className="btn-dark" onClick={() => merge(open)} disabled={busy || !mergeFrom}>دمج</button>
                </div>
              </div>
            )}

            {open.order_id && (
              <div className="rounded-xl border border-ink-100 p-3">
                <div className="text-[12px] font-bold mb-2">تحويل الطاولة</div>
                <div className="flex gap-2">
                  <select className="field" value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                    <option value="">اختار طاولة</option>
                    {tables.filter((t) => t.id !== open.id && !t.order_id).map((t) => (
                      <option key={t.id} value={t.id}>{t.label} · {t.zone}</option>
                    ))}
                  </select>
                  <button className="btn-dark" onClick={() => transfer(open)} disabled={busy || !transferTo}>تحويل</button>
                </div>
              </div>
            )}

            <div>
              <div className="text-[12px] font-bold mb-1">ملاحظة على الطاولة</div>
              <div className="flex gap-2">
                <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: عايزين شوكة زيادة" />
                <button className="btn-outline" onClick={() => call(open, 'assistance')} disabled={busy || !note.trim()}>ابعت</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={splitOpen} onClose={() => setSplitOpen(false)} title={open ? `قسّم الحساب · ${open.label}` : ''} wide>
        <div className="space-y-3">
          <p className="text-[12px] text-ink-400">اختار الأصناف اللي هتتحوّل لطلب منفصل. الطلب الأصلي يفضل عليه الباقي.</p>
          <div className="space-y-2 max-h-[45vh] overflow-auto">
            {lines2.map((l) => (
              <label key={l.id} className="flex items-center gap-3 rounded-xl border border-ink-100 px-3 py-2 cursor-pointer">
                <input type="checkbox" checked={splitPick.includes(l.id)}
                  onChange={(e) => setSplitPick((prev) => e.target.checked ? [...prev, l.id] : prev.filter((x) => x !== l.id))} />
                <span className="flex-1 text-[13px] font-bold">{l.qty} × {l.name}</span>
                <span className="text-[12px] text-ink-400 num">{money(Number(l.price) * l.qty)}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-ink-100 pt-3">
            <span className="text-[13px] font-bold num">
              {money(lines2.filter((l) => splitPick.includes(l.id)).reduce((s, l) => s + Number(l.price) * l.qty, 0))}
            </span>
            <button className="btn-primary" onClick={split} disabled={busy || !splitPick.length || splitPick.length === lines2.length}>
              <Icon name="check" className="w-4 h-4" /> قسّم
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={pickerOpen} onClose={() => { setPickerOpen(false); setLines([]); }} title={open?.order_id ? `أصناف إضافية · ${open?.label}` : `افتح طلب · ${open?.label}`} wide>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button className={`chip ${cat === 'all' ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`} onClick={() => setCat('all')}>الكل</button>
            {categories.map((c) => (
              <button key={c.id} className={`chip ${cat === c.id ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-200'}`} onClick={() => setCat(c.id)}>{c.name}</button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-2 max-h-[45vh] overflow-auto">
            {visibleItems.map((i) => {
              const line = lines.find((l) => l.itemId === i.id);
              return (
                <div key={i.id} className="flex items-center gap-2 rounded-xl border border-ink-100 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-bold truncate">{i.name}</div>
                    <div className="text-[11px] text-ink-400 num">{money(Number(i.price))}</div>
                  </div>
                  {line ? (
                    <div className="flex items-center gap-1">
                      <button className="btn-outline px-2 py-1" onClick={() => dec(i.id)}><Icon name="minus" className="w-3 h-3" /></button>
                      <span className="num font-bold w-5 text-center">{line.qty}</span>
                      <button className="btn-primary px-2 py-1" onClick={() => add(i.id)}><Icon name="plus" className="w-3 h-3" /></button>
                    </div>
                  ) : (
                    <button className="btn-outline text-[12px] py-1" onClick={() => add(i.id)}><Icon name="plus" className="w-3 h-3" /> أضف</button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-ink-100 pt-3">
            <span className="text-[13px] font-bold num">{money(cartTotal)}</span>
            <button className="btn-primary" onClick={saveLines} disabled={busy || !lines.length}>
              <Icon name="check" className="w-4 h-4" /> {open?.order_id ? 'أضف للطلب' : 'افتح الطلب'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
