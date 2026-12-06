import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, SectionTitle, Stat, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, EGP, arDateTime } from '../lib/format';
import type { Ingredient } from '../types';

type Movement = { id: number; ingredient: string; unit: string; delta: string; reason: string; created_at: string };
type Batch = { id: number; ingredient: string | null; unit: string | null; batch_no: string | null; qty: string; expires_on: string | null; days_left: number | null };
type Transfer = {
  id: number; code: string; from_branch: string | null; to_branch: string | null; status: string;
  note: string | null; created_at: string; received_at: string | null;
  created_by_name: string | null; items_count: number; total_qty: string;
};
type TransferLine = { id: number; transfer_id: number; ingredient_id: number; qty: string; ingredient: string | null; unit: string | null };
type Branch = { id: number; name: string; code: string | null };

const REASON: Record<string, string> = {
  sale: 'بيع', purchase: 'شراء', waste: 'هالك', count: 'جرد', adjust: 'تسوية',
  cancel: 'إلغاء طلب', transfer_out: 'تحويل صادر', transfer_in: 'تحويل وارد', transfer_cancel: 'إلغاء تحويل',
};

const KIND: Record<string, string> = {
  raw: 'مادة خام', ingredient: 'مكوّن', finished: 'منتج نهائي',
  packaging: 'تغليف', beverage: 'مشروب', supply: 'مستلزم',
};

type BranchBalance = { id: number; name: string; code: string | null; value: string; items: number };

const TR_STATUS: Record<string, { label: string; cls: string }> = {
  in_transit: { label: 'في الطريق', cls: 'bg-amber-100 text-amber-700' },
  received: { label: 'تم الاستلام', cls: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'ملغي', cls: 'bg-rose-100 text-rose-600' },
};

export default function Stock() {
  const { data, refresh, currency } = useStore();
  const { push } = useToast();
  const [adjusting, setAdjusting] = useState<Ingredient | null>(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('شراء');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', unit: 'كجم', qty: '', low_threshold: '', max_qty: '', cost_per_unit: '', kind: 'raw' });
  const [movements, setMovements] = useState<Movement[]>([]);
  const [countOpen, setCountOpen] = useState(false);
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [batches, setBatches] = useState<Batch[]>([]);
  const [expired, setExpired] = useState(0);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [transferLines, setTransferLines] = useState<TransferLine[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [fifoValue, setFifoValue] = useState(0);
  const [layers, setLayers] = useState(0);
  const [auditDays, setAuditDays] = useState('30');
  const [auditReason, setAuditReason] = useState('');
  const [branchBalances, setBranchBalances] = useState<BranchBalance[]>([]);
  const [trOpen, setTrOpen] = useState(false);
  const [trf, setTrf] = useState<{ to_branch_id: string; note: string; items: { ingredient_id: string; qty: string }[] }>({
    to_branch_id: '', note: '', items: [{ ingredient_id: '', qty: '' }],
  });

  const ingredients = data?.ingredients || [];
  const low = ingredients.filter((i) => Number(i.qty) <= Number(i.low_threshold));
  const value = ingredients.reduce((s, i) => s + Number(i.qty) * Number(i.cost_per_unit), 0);

  const loadMovements = async (days = auditDays, reason = auditReason) => {
    try {
      const qs = `?days=${days}${reason ? `&reason=${reason}` : ''}`;
      const res = await api<{ movements: Movement[] }>(`/stock/movements${qs}`);
      setMovements(res.movements);
    } catch {}
  };
  const loadTransfers = async () => {
    try {
      const res = await api<{ transfers: Transfer[]; items: TransferLine[]; branches: Branch[] }>('/stock/transfers');
      setTransfers(res.transfers);
      setTransferLines(res.items);
      setBranches(res.branches);
    } catch {}
  };
  const writeOffExpired = async () => {
    try {
      const res = await api<{ batches: number; cost: number }>('/stock/expiry/writeoff', { method: 'POST', body: {} });
      push(res.batches ? `تم تسجيل ${res.batches} دفعة منتهية كهالك (${money(res.cost, currency)})` : 'لا توجد دفعات منتهية', 'ok');
      await loadExpiry();
      await loadValuation();
      await loadBranchStock();
      await loadMovements();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const loadBranchStock = async () => {
    try {
      const res = await api<{ branches: BranchBalance[] }>('/stock/branches');
      setBranchBalances(res.branches);
    } catch {}
  };
  const loadValuation = async () => {
    try {
      const res = await api<{ totals: { value: string; layers: number } }>('/stock/valuation');
      setFifoValue(Number(res.totals.value) || 0);
      setLayers(Number(res.totals.layers) || 0);
    } catch {}
  };
  const loadExpiry = async () => {
    try {
      const res = await api<{ batches: Batch[]; expired: number }>('/stock/expiry?days=30');
      setBatches(res.batches);
      setExpired(res.expired);
    } catch {}
  };
  useEffect(() => { loadMovements(); loadExpiry(); loadTransfers(); loadValuation(); loadBranchStock(); }, []);
  useEffect(() => { loadMovements(auditDays, auditReason); }, [auditDays, auditReason]);

  const submitCount = async () => {
    const items = Object.entries(counts)
      .filter(([, v]) => v !== '')
      .map(([id, v]) => ({ ingredient_id: Number(id), counted_qty: Number(v) }));
    if (!items.length) return push('أدخل كمية واحدة على الأقل', 'err');
    try {
      const res = await api<{ results: { name?: string; delta: number }[] }>('/stock/count', { method: 'POST', body: { items } });
      const changed = res.results.filter((r) => r.delta !== 0).length;
      push(changed ? `تم تسوية ${changed} مادة بعد الجرد` : 'لا فروق في الجرد', 'ok');
      setCountOpen(false);
      setCounts({});
      refresh();
      loadMovements();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const doAdjust = async () => {
    if (!adjusting) return;
    try {
      await api(`/stock/${adjusting.id}/adjust`, { method: 'POST', body: { delta: Number(delta) || 0, reason } });
      push('تم تحديث الكمية');
      setAdjusting(null);
      setDelta('');
      refresh();
      loadMovements();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const submitTransfer = async () => {
    const items = trf.items
      .filter((i) => Number(i.ingredient_id) > 0 && Number(i.qty) > 0)
      .map((i) => ({ ingredient_id: Number(i.ingredient_id), qty: Number(i.qty) }));
    if (!Number(trf.to_branch_id)) return push('اختر الفرع المستلم', 'err');
    if (!items.length) return push('أضف مادة واحدة على الأقل', 'err');
    try {
      await api('/stock/transfers', { method: 'POST', body: { to_branch_id: Number(trf.to_branch_id), note: trf.note || null, items } });
      push('تم إنشاء التحويل وخصمه من المخزون', 'ok');
      setTrOpen(false);
      setTrf({ to_branch_id: '', note: '', items: [{ ingredient_id: '', qty: '' }] });
      await loadTransfers();
      await loadMovements();
      await loadValuation();
      await loadBranchStock();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const receiveTransfer = async (tr: Transfer, action: 'receive' | 'cancel') => {
    try {
      await api(`/stock/transfers/${tr.id}/${action}`, { method: 'POST', body: {} });
      push(action === 'receive' ? 'تم استلام التحويل وإضافته للمخزون' : 'تم إلغاء التحويل وإرجاع الكمية', 'ok');
      await loadTransfers();
      await loadMovements();
      await loadValuation();
      await loadBranchStock();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const create = async () => {
    try {
      await api('/stock', {
        method: 'POST',
        body: {
          ...form, qty: Number(form.qty) || 0, low_threshold: Number(form.low_threshold) || 0,
          cost_per_unit: Number(form.cost_per_unit) || 0,
          max_qty: form.max_qty === '' ? null : Number(form.max_qty),
        },
      });
      push('تمت إضافة المادة');
      setCreating(false);
      setForm({ name: '', unit: 'كجم', qty: '', low_threshold: '', max_qty: '', cost_per_unit: '', kind: 'raw' });
      await loadBranchStock();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="عدد المواد" value={String(ingredients.length)} icon="box" />
        <Stat label="مواد تحت الحد" value={String(low.length)} icon="alert" tone={low.length ? 'warn' : 'good'} hint="تنبيه تلقائي عند النقص" />
        <Stat label="قيمة المخزون" value={money(value, currency)} icon="stock" tone="dark"
          hint={layers ? `مُقيَّم بالدفعات: ${money(fifoValue, currency)} · ${layers} دفعة` : undefined} />
        <Card className="p-4 flex flex-col gap-2 justify-center">
          <button className="btn-primary w-full" onClick={() => setCreating(true)}><Icon name="plus" className="w-4 h-4" /> مادة جديدة</button>
          <button className="btn-outline w-full" onClick={() => { setCounts({}); setCountOpen(true); }}>
            <Icon name="check" className="w-4 h-4" /> جرد المخزون
          </button>
        </Card>
      </div>

      {low.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex items-center gap-2 text-rose-700 font-extrabold text-[14px] mb-2">
            <Icon name="alert" className="w-4 h-4" /> تنبيه نقص مخزون ({low.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {low.map((i) => (
              <span key={i.id} className="rounded-xl bg-surface border border-rose-200 px-3 py-1.5 text-[12px] font-bold text-rose-700">
                {i.name}: {EGP(i.qty)} {i.unit} <span className="text-rose-400 font-semibold">(الحد {EGP(i.low_threshold)})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {(batches.length > 0 || expired > 0) && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-100 bg-ink-50/50 flex items-center justify-between">
            <h3 className="font-extrabold text-[15px]">الصلاحية (٣٠ يوماً)</h3>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold ${expired ? 'text-rose-600' : 'text-ink-400'}`}>
                {expired ? `${expired} دفعة منتهية` : `${batches.length} دفعة قريبة`}
              </span>
              {expired > 0 && (
                <button className="btn-primary !py-1 !px-2.5 text-[11px]" onClick={writeOffExpired}>
                  سجّل المنتهي كهالك
                </button>
              )}
            </div>
          </div>
          <div className="divide-y divide-ink-50">
            {batches.slice(0, 6).map((b) => (
              <div key={b.id} className="px-4 py-2.5 flex items-center gap-3 text-[12px]">
                <span className="font-bold flex-1">{b.ingredient || '—'} <span className="text-ink-400 font-normal num">{b.batch_no}</span></span>
                <span className="num text-ink-500">{EGP(b.qty)} {b.unit || ''}</span>
                <span className={`num font-bold ${b.days_left != null && b.days_left < 0 ? 'text-rose-600' : b.days_left != null && b.days_left <= 7 ? 'text-amber-600' : 'text-ink-500'}`}>
                  {b.expires_on ? (b.days_left != null && b.days_left < 0 ? `منتهية منذ ${Math.abs(b.days_left)} يوم` : `باقي ${b.days_left} يوم`) : 'بدون تاريخ'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-ink-100 bg-ink-50/50 flex items-center justify-between">
          <h3 className="font-extrabold text-[15px]">مخزون الفروع</h3>
          <span className="text-[11px] text-ink-400">قيمة كل فرع من الطبقات المسعّرة</span>
        </div>
        <div className="divide-y divide-ink-50">
          {branchBalances.map((b) => (
            <div key={b.id} className="px-4 py-2.5 flex items-center gap-3 text-[12px]">
              <span className="font-bold flex-1">{b.name}</span>
              <span className="text-[11px] text-ink-400 num">{b.items} مادة</span>
              <span className="num font-extrabold">{money(b.value, currency)}</span>
            </div>
          ))}
        </div>
        {Math.abs(fifoValue - value) > Math.max(1, value * 0.01) && (
          <div className="px-4 py-2 text-[11px] text-ink-400 border-t border-ink-50">
            الفرق بين القيمتين لأن الدفعات مسعّرة بسعر الشراء الفعلي والمخزون بمتوسط التكلفة.
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-ink-100 bg-ink-50/50 flex items-center justify-between">
          <h3 className="font-extrabold text-[15px]">التحويلات بين الفروع</h3>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-ink-400">{transfers.length} تحويل</span>
            <button className="btn-primary !py-1.5 !px-3 text-[12px]" onClick={() => setTrOpen(true)}>
              <Icon name="plus" className="w-3.5 h-3.5" /> تحويل
            </button>
          </div>
        </div>
        {transfers.length === 0 ? (
          <div className="px-4 py-6 text-center text-[12px] text-ink-400">لا توجد تحويلات بعد</div>
        ) : (
          <div className="divide-y divide-ink-50">
            {transfers.slice(0, 8).map((tr) => {
              const lines = transferLines.filter((l) => l.transfer_id === tr.id);
              return (
                <div key={tr.id} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-extrabold num">{tr.code}</span>
                    <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${TR_STATUS[tr.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                      {TR_STATUS[tr.status]?.label || tr.status}
                    </span>
                    <span className="font-bold text-ink-600">{tr.from_branch} ← {tr.to_branch}</span>
                    <div className="flex-1" />
                    <span className="text-[11px] text-ink-400 num">{Number(tr.total_qty)} وحدة</span>
                    {tr.status === 'in_transit' && (
                      <div className="flex gap-1.5">
                        <button className="btn-primary !py-1 !px-2 text-[11px]" onClick={() => receiveTransfer(tr, 'receive')}>استلام</button>
                        <button className="btn-ghost !py-1 !px-2 text-[11px]" onClick={() => receiveTransfer(tr, 'cancel')}>إلغاء</button>
                      </div>
                    )}
                  </div>
                  {lines.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {lines.map((l) => (
                        <span key={l.id} className="text-[11px] rounded-lg bg-ink-100/60 px-2 py-0.5">
                          {l.ingredient || '—'} · <b className="num">{Number(l.qty)}</b> {l.unit || ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-ink-100 bg-ink-50/50 flex items-center justify-between">
          <h3 className="font-extrabold text-[15px]">المواد الخام</h3>
          <span className="text-[11px] text-ink-400">اضغط + أو − لتعديل الكمية</span>
        </div>
        {ingredients.length === 0 ? <Empty text="لا توجد مواد بعد" /> : (
          <div className="divide-y divide-ink-50">
            {ingredients.map((i) => {
              const qty = Number(i.qty);
              const thr = Number(i.low_threshold);
              const isLow = qty <= thr;
              const pct = thr > 0 ? Math.min(100, (qty / (thr * 3)) * 100) : 100;
              return (
                <div key={i.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[14px]">{i.name}</span>
                      {isLow && <span className="chip bg-rose-100 text-rose-600">ناقص</span>}
                      {Number((i as any).max_qty) > 0 && qty > Number((i as any).max_qty) && (
                        <span className="chip bg-amber-100 text-amber-700">فوق الحد الأقصى</span>
                      )}
                      <span className="text-[10px] text-ink-400">{(KIND[(i as any).kind] || 'مادة خام')}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-40 max-w-full rounded-full bg-ink-100 overflow-hidden">
                      <div className={`h-full rounded-full ${isLow ? 'bg-rose-400' : 'bg-emerald-400'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="w-28 text-left">
                    <div className={`num font-extrabold text-[14px] ${isLow ? 'text-rose-600' : 'text-ink-900'}`}>{EGP(i.qty)} <span className="text-[10px] font-semibold text-ink-400">{i.unit}</span></div>
                    <div className="text-[10px] text-ink-400 num">الحد {EGP(i.low_threshold)}</div>
                  </div>
                  <div className="w-24 text-left text-[11px] text-ink-400 num hidden sm:block">{money(i.cost_per_unit, currency)}/{i.unit}</div>
                  <button onClick={() => { setAdjusting(i); setDelta(''); }} className="p-2 rounded-lg bg-ink-50 text-ink-500 hover:bg-ink-100"><Icon name="edit" className="w-4 h-4" /></button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <SectionTitle title="حركات المخزون" sub="سجل تدقيق: بيع، شراء، جرد، هالك، تحويل" />
          <div className="flex-1" />
          <select className="field !py-1.5 !px-2 !w-auto text-[12px]" value={auditReason} onChange={(e) => setAuditReason(e.target.value)}>
            <option value="">كل الأسباب</option>
            {Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="field !py-1.5 !px-2 !w-auto text-[12px]" value={auditDays} onChange={(e) => setAuditDays(e.target.value)}>
            <option value="1">اليوم</option>
            <option value="7">٧ أيام</option>
            <option value="30">٣٠ يوم</option>
            <option value="365">سنة</option>
          </select>
        </div>
        <Card className="overflow-hidden">
          {movements.length === 0 ? <Empty text="لا توجد حركات" icon="clock" /> : (
            <div className="divide-y divide-ink-50">
              {movements.slice(0, 20).map((m) => (
                <div key={m.id} className="px-4 py-2.5 flex items-center gap-3 text-[13px]">
                  <span className={`chip ${Number(m.delta) > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
                    {Number(m.delta) > 0 ? '+' : ''}{EGP(m.delta)} {m.unit}
                  </span>
                  <span className="font-bold flex-1">{m.ingredient}</span>
                  <span className="text-[11px] text-ink-400">{REASON[m.reason] || m.reason}</span>
                  <span className="text-[11px] text-ink-300 num w-32 text-left">{arDateTime(m.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal open={trOpen} onClose={() => setTrOpen(false)} title="تحويل مخزون بين الفروع" wide>
        <p className="text-[12px] text-ink-500 mb-3">تُخصم الكمية من مخزون الفرع الحالي عند الإنشاء، وتُضاف عند استلام الفرع الآخر.</p>
        <Field label="الفرع المستلم">
          <select className="field" value={trf.to_branch_id} onChange={(e) => setTrf({ ...trf, to_branch_id: e.target.value })}>
            <option value="">اختر</option>
            {branches.filter((b) => b.code !== 'MAIN').map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <div className="space-y-2 mt-2">
          {trf.items.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-8">
                <select className="field" value={line.ingredient_id}
                  onChange={(e) => setTrf({ ...trf, items: trf.items.map((l, i) => (i === idx ? { ...l, ingredient_id: e.target.value } : l)) })}>
                  <option value="">اختر المادة</option>
                  {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit}) · متاح {Number(i.qty)}</option>)}
                </select>
              </div>
              <div className="col-span-3">
                <input className="field num" placeholder="كمية" inputMode="decimal" value={line.qty}
                  onChange={(e) => setTrf({ ...trf, items: trf.items.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)) })} />
              </div>
              <button className="col-span-1 grid place-items-center h-10 rounded-xl text-ink-400 hover:text-rose-600"
                onClick={() => setTrf({ ...trf, items: trf.items.filter((_, i) => i !== idx) })}>
                <Icon name="trash" className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-2" onClick={() => setTrf({ ...trf, items: [...trf.items, { ingredient_id: '', qty: '' }] })}>
          <Icon name="plus" className="w-4 h-4" /> إضافة مادة
        </button>
        <Field label="ملاحظة"><input className="field" value={trf.note} onChange={(e) => setTrf({ ...trf, note: e.target.value })} /></Field>
        <button className="btn-primary w-full mt-2" onClick={submitTransfer}>إنشاء التحويل</button>
      </Modal>

      <Modal open={!!adjusting} onClose={() => setAdjusting(null)} title={`تعديل كمية — ${adjusting?.name || ''}`}>
        <div className="rounded-2xl bg-ink-50 p-4 mb-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink-500">الكمية الحالية</span>
          <span className="text-xl font-extrabold num">{EGP(adjusting?.qty)} {adjusting?.unit}</span>
        </div>
        <Field label="الكمية المضافة (استخدم سالب للخصم)">
          <input className="field num" inputMode="decimal" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="مثال: 10" />
        </Field>
        <Field label="السبب">
          <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>شراء</option><option>تسوية جرد</option><option>هالك</option><option>تحويل</option>
          </select>
        </Field>
        <button className="btn-primary w-full" onClick={doAdjust}>حفظ</button>
      </Modal>

      <Modal open={countOpen} onClose={() => setCountOpen(false)} title="جرد المخزون" wide>
        <p className="text-[12px] text-ink-500 mb-3">اكتب الكمية الفعلية التي عددتها. الفرق يُسجَّل كحركة جرد ويصحّح الرصيد.</p>
        <div className="space-y-2 max-h-[50vh] overflow-auto scroll-thin">
          {ingredients.map((i) => (
            <div key={i.id} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-6 text-[13px] font-bold">{i.name}</div>
              <div className="col-span-3 text-[11px] text-ink-400 num">بالنظام {EGP(i.qty)} {i.unit}</div>
              <div className="col-span-3">
                <input className="field num" inputMode="decimal" placeholder="المعدود"
                  value={counts[i.id] ?? ''}
                  onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} />
              </div>
            </div>
          ))}
        </div>
        <button className="btn-primary w-full mt-4" onClick={submitCount}>حفظ الجرد</button>
      </Modal>

      <Modal open={creating} onClose={() => setCreating(false)} title="مادة جديدة">
        <Field label="الاسم"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="الوحدة">
            <select className="field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              <option>كجم</option><option>لتر</option><option>قطعة</option><option>علبة</option><option>زجاجة</option>
            </select>
          </Field>
          <Field label="الكمية"><input className="field num" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
          <Field label="حد التنبيه"><input className="field num" value={form.low_threshold} onChange={(e) => setForm({ ...form, low_threshold: e.target.value })} /></Field>
          <Field label="الحد الأقصى"><input className="field num" value={form.max_qty} onChange={(e) => setForm({ ...form, max_qty: e.target.value })} /></Field>
          <Field label="سعر الوحدة"><input className="field num" value={form.cost_per_unit} onChange={(e) => setForm({ ...form, cost_per_unit: e.target.value })} /></Field>
          <Field label="النوع">
            <select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        <button className="btn-primary w-full" onClick={create}>إضافة</button>
      </Modal>
    </div>
  );
}
