import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, EGP, ORDER_TYPE } from '../lib/format';
import type { Order } from '../types';

type Line = { itemId: number; qty: number; notes?: string };

export default function Cashier({ initialTable, onDone }: { initialTable: number | null; onDone: () => void }) {
  const { data, refresh, currency, settings } = useStore();
  const { push } = useToast();
  const [cat, setCat] = useState<number | 'all'>('all');
  const [q, setQ] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [type, setType] = useState<'dine_in' | 'takeaway' | 'delivery'>('dine_in');
  const [tableId, setTableId] = useState<number | null>(initialTable);
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState<'cash' | 'card' | 'wallet'>('cash');
  const [discount, setDiscount] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [pointsWant, setPointsWant] = useState('');
  const [giftCode, setGiftCode] = useState('');
  const [offer, setOffer] = useState<any>(null);
  const [offerBusy, setOfferBusy] = useState(false);
  const [shift, setShift] = useState<any>(null);
  const [shiftSummary, setShiftSummary] = useState<any>(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [floatIn, setFloatIn] = useState('0');
  const [countedIn, setCountedIn] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [payNow, setPayNow] = useState('');

  const items = data?.items || [];
  const tables = data?.tables || [];

  const loadShift = async () => {
    try {
      const res = await api<any>('/cash/shift');
      setShift(res.shift);
      setShiftSummary(res.summary);
    } catch (e: any) { /* the till still works if the drawer read fails */ }
  };

  useEffect(() => { loadShift(); }, []);

  const openShift = async () => {
    try {
      await api('/cash/shift/open', { method: 'POST', body: { opening_float: Number(floatIn) || 0 } });
      setShiftOpen(false);
      await loadShift();
      push('اتفتحت الوردية');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const closeShift = async () => {
    if (!shift) return;
    try {
      const res = await api<any>(`/cash/shift/${shift.id}/close`, { method: 'POST', body: { counted_cash: Number(countedIn) || 0, notes: shiftNotes } });
      setShiftOpen(false);
      setCountedIn('');
      setShiftNotes('');
      await loadShift();
      const d = Number(res.difference || 0);
      push(d === 0 ? 'الوردية اتقفلت والدرج مطابق' : `الوردية اتقفلت، الفرق ${money(d)}`, d === 0 ? 'ok' : 'err');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const visible = useMemo(() => {
    return items.filter((i) => i.active)
      .filter((i) => (cat === 'all' ? true : i.category_id === cat))
      .filter((i) => (q.trim() ? i.name.includes(q.trim()) : true));
  }, [items, cat, q]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const add = (id: number) => {
    setLines((prev) => {
      const found = prev.find((l) => l.itemId === id);
      if (found) return prev.map((l) => (l.itemId === id ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { itemId: id, qty: 1 }];
    });
  };
  const dec = (id: number) => {
    setLines((prev) => prev.flatMap((l) => (l.itemId === id ? (l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : []) : [l])));
  };
  const remove = (id: number) => setLines((prev) => prev.filter((l) => l.itemId !== id));

  const subtotal = lines.reduce((s, l) => s + Number(byId.get(l.itemId)?.price || 0) * l.qty, 0);
  const discNum = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const serviceRate = Number(settings.service_rate || 0);
  const taxRate = Number(settings.tax_rate || 0);
  const service = Math.round((subtotal - discNum) * (serviceRate / 100) * 100) / 100;
  const tax = Math.round((subtotal - discNum + service) * (taxRate / 100) * 100) / 100;
  const total = Math.round((subtotal - discNum + service + tax) * 100) / 100;
  const extraDisc = Math.min(Math.max(0, subtotal - discNum), Number(offer?.discount || 0));
  const netPayable = Math.max(0, subtotal - discNum - extraDisc);
  const payable = Math.round(netPayable * (1 + serviceRate / 100) * (1 + taxRate / 100) * 100) / 100;

  const reset = () => {
    setLines([]);
    setDiscount('');
    setCustomer('');
    setPhone('');
    setMethod('cash');
    setCouponCode('');
    setPointsWant('');
    setGiftCode('');
    setOffer(null);
    setTableId(null);
    onDone();
  };

  const createOrder = async () => {
    if (!lines.length) {
      push('أضف صنفاً واحداً على الأقل', 'err');
      return null;
    }
    if (type === 'dine_in' && !tableId) {
      push('اختر الطاولة أولاً', 'err');
      return null;
    }
    const res = await api<{ order: Order }>('/orders', {
      method: 'POST',
      body: {
        type,
        table_id: tableId,
        items: lines.map((l) => ({ item_id: l.itemId, qty: l.qty })),
        customer_name: customer || null,
        customer_phone: phone || null,
      },
    });
    return res.order;
  };

  const sendToKitchen = async () => {
    setBusy(true);
    try {
      const order = await createOrder();
      if (order) {
        push(`تم إنشاء الطلب ${order.code} وإرساله للمطبخ`);
        reset();
        refresh();
      }
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    setBusy(true);
    try {
      const order = await createOrder();
      if (!order) return;
      const part = Number(payNow);
      const partial = payNow.trim() !== '' && part > 0 && part < payable;
      const paid = await api<{ order: Order; loyalty?: any; partial?: { paid: number; remaining: number } }>(`/orders/${order.id}/pay`, {
        method: 'POST',
        body: {
          method,
          discount: discNum,
          coupon: couponCode.trim() || undefined,
          points: Number(pointsWant) || 0,
          gift_card: giftCode.trim() || undefined,
          amount: partial ? part : undefined,
        },
      });
      setPayOpen(false);
      if (paid.partial) {
        // The bill is not settled yet: no receipt, just what is still owed.
        push(`دفعة جزئية ${money(paid.partial.paid, currency)} — باقي ${money(paid.partial.remaining, currency)} على ${paid.order.code}`);
        setPayNow('');
      } else {
        setReceipt(paid.order);
        push(`تم تحصيل ${money(paid.order.total, currency)} — ${paid.order.code}`);
      }
      reset();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
      <div className="space-y-4">
        <Card className={`p-3.5 ${shift ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'}`}>
          {shift ? (
            <div className="flex flex-wrap items-center gap-3">
              <Icon name="cash" className="w-4 h-4 text-emerald-700" />
              <span className="text-[13px] font-extrabold">الوردية مفتوحة</span>
              <span className="text-[12px] text-ink-500">البداية {money(Number(shift.opening_float))}</span>
              <span className="text-[12px] text-ink-500">كاش محصّل {money(Number(shiftSummary?.cash_taken || 0))}</span>
              <span className="text-[12px] font-bold">المتوقع في الدرج {money(Number(shiftSummary?.expected_cash || 0))}</span>
              <button className="btn-dark text-[12px] py-1.5 ms-auto" onClick={() => { setCountedIn(String(shiftSummary?.expected_cash ?? '')); setShiftOpen(true); }}>
                إقفال الوردية
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Icon name="alert" className="w-4 h-4 text-amber-700" />
              <span className="text-[13px] font-extrabold">مفيش وردية مفتوحة</span>
              <span className="text-[12px] text-ink-500">افتح وردية وابدأ بالعُهدة اللي في الدرج</span>
              <button className="btn-primary text-[12px] py-1.5 ms-auto" onClick={() => { setFloatIn('0'); setShiftOpen(true); }}>فتح وردية</button>
            </div>
          )}
        </Card>

        <Card className="p-3.5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Icon name="search" className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3 text-ink-300" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن صنف…" className="field pr-9" />
            </div>
            <div className="flex gap-2 overflow-auto scroll-thin">
              <button onClick={() => setCat('all')}
                className={`shrink-0 rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === 'all' ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>
                الكل
              </button>
              {(data?.categories || []).map((c) => (
                <button key={c.id} onClick={() => setCat(c.id)}
                  className={`shrink-0 rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition ${cat === c.id ? 'bg-ember-500 text-white' : 'bg-ink-50 text-ink-600 hover:bg-ink-100'}`}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-3">
          {visible.map((it) => {
            const inCart = lines.find((l) => l.itemId === it.id)?.qty || 0;
            return (
              <button key={it.id} onClick={() => add(it.id)}
                className="group relative text-right bg-surface rounded-2xl border border-ink-100 shadow-card p-4 hover:border-ember-300 hover:shadow-pop transition active:scale-[.98]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] leading-tight truncate">{it.name}</div>
                    <div className="text-[11px] text-ink-400 mt-1 line-clamp-2 h-8">{it.description || '—'}</div>
                  </div>
                  {inCart > 0 && (
                    <span className="shrink-0 min-w-[22px] h-[22px] rounded-full bg-ember-500 text-white text-[11px] font-extrabold grid place-items-center px-1">{inCart}</span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-extrabold num text-[15px]">{EGP(it.price)} <span className="text-[10px] font-semibold text-ink-400">{currency}</span></span>
                  <span className="grid place-items-center w-7 h-7 rounded-lg bg-ink-50 text-ink-500 group-hover:bg-ember-500 group-hover:text-white transition">
                    <Icon name="plus" className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
          {!visible.length && <div className="col-span-full"><Empty text="لا توجد أصناف مطابقة" icon="menu" /></div>}
        </div>
      </div>

      <Card className="p-4 xl:sticky xl:top-[84px]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-extrabold">الطلب الحالي</h3>
          {lines.length > 0 && <button onClick={() => setLines([])} className="text-[11px] font-bold text-rose-500 hover:underline">مسح الكل</button>}
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-ink-50 p-1 mb-3">
          {(['dine_in', 'takeaway', 'delivery'] as const).map((t) => (
            <button key={t} onClick={() => setType(t)}
              className={`rounded-lg py-2 text-[12px] font-bold transition ${type === t ? 'bg-surface shadow-sm text-ink-900' : 'text-ink-500'}`}>
              {ORDER_TYPE[t]}
            </button>
          ))}
        </div>

        {type === 'dine_in' && (
          <div className="mb-3">
            <span className="label">الطاولة</span>
            <div className="grid grid-cols-4 gap-1.5">
              {tables.map((t) => {
                const busy = t.status === 'occupied' && t.id !== tableId;
                return (
                  <button key={t.id} onClick={() => setTableId(t.id)} disabled={busy}
                    className={`rounded-xl py-2 text-[11px] font-bold border transition
                      ${tableId === t.id ? 'bg-ember-500 text-white border-ember-500' : busy ? 'bg-ink-50 text-ink-300 border-ink-100' : 'bg-surface text-ink-600 border-ink-200 hover:border-ink-400'}`}>
                    {t.label.replace('طاولة ', '')}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {type !== 'dine_in' && (
          <div className="grid grid-cols-2 gap-2 mb-3">
            <Field label="اسم العميل"><input className="field" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="اختياري" /></Field>
            <Field label="الهاتف"><input className="field num" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="اختياري" /></Field>
          </div>
        )}

        <div className="border-t border-dashed border-ink-200 my-3" />

        <div className="space-y-2 max-h-[38vh] overflow-auto scroll-thin -mx-1 px-1">
          {lines.length === 0 && <p className="text-center text-[12px] text-ink-400 py-8">اختر الأصناف من القائمة</p>}
          {lines.map((l) => {
            const it = byId.get(l.itemId);
            if (!it) return null;
            return (
              <div key={l.itemId} className="flex items-center gap-2.5 animate-in">
                <div className="flex items-center gap-1 rounded-lg bg-ink-50 p-0.5">
                  <button onClick={() => dec(l.itemId)} className="w-6 h-6 grid place-items-center rounded-md bg-surface text-ink-600 hover:text-rose-500"><Icon name="minus" className="w-3 h-3" /></button>
                  <span className="w-5 text-center text-[12px] font-extrabold num">{l.qty}</span>
                  <button onClick={() => add(l.itemId)} className="w-6 h-6 grid place-items-center rounded-md bg-surface text-ink-600 hover:text-ember-600"><Icon name="plus" className="w-3 h-3" /></button>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold truncate">{it.name}</div>
                  <div className="text-[10px] text-ink-400 num">{EGP(it.price)} × {l.qty}</div>
                </div>
                <div className="text-[13px] font-extrabold num">{EGP(Number(it.price) * l.qty)}</div>
                <button onClick={() => remove(l.itemId)} className="text-ink-300 hover:text-rose-500"><Icon name="close" className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
        </div>

        <div className="border-t border-dashed border-ink-200 my-3" />

        <div className="space-y-1.5 text-[12px]">
          <Row label="المجموع" value={money(subtotal, currency)} />
          {discNum > 0 && <Row label="خصم" value={`- ${money(discNum, currency)}`} tone="rose" />}
          <Row label={`خدمة ${serviceRate}%`} value={money(service, currency)} />
          <Row label={`ضريبة ${taxRate}%`} value={money(tax, currency)} />
          <div className="flex items-center justify-between pt-2 mt-1 border-t border-ink-100">
            <span className="font-extrabold text-[13px]">الإجمالي</span>
            <span className="font-extrabold text-xl num">{money(total, currency)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <button className="btn-outline" disabled={busy || !lines.length} onClick={sendToKitchen}>إرسال للمطبخ</button>
          <button className="btn-primary" disabled={busy || !lines.length} onClick={() => setPayOpen(true)}>تحصيل</button>
        </div>
      </Card>

      <Modal open={shiftOpen} onClose={() => setShiftOpen(false)} title={shift ? 'إقفال الوردية' : 'فتح وردية'}>
        {shift ? (
          <div className="space-y-3">
            <p className="text-[12px] text-ink-400">
              المتوقع في الدرج {money(Number(shiftSummary?.expected_cash || 0))} (بداية {money(Number(shift.opening_float))} + كاش محصّل {money(Number(shiftSummary?.cash_taken || 0))} − مرتجعات {money(Number(shiftSummary?.cash_refunded || 0))}).
            </p>
            <Field label="الكاش المعدود فعلياً">
              <input className="field num" inputMode="decimal" value={countedIn} onChange={(e) => setCountedIn(e.target.value)} />
            </Field>
            <Field label="ملاحظات (اختياري)">
              <input className="field" value={shiftNotes} onChange={(e) => setShiftNotes(e.target.value)} placeholder="فرق، مشكلة، إلخ" />
            </Field>
            <button className="btn-dark w-full" onClick={closeShift}>إقفال الوردية</button>
          </div>
        ) : (
          <div className="space-y-3">
            <Field label="العُهدة اللي في الدرج">
              <input className="field num" inputMode="decimal" value={floatIn} onChange={(e) => setFloatIn(e.target.value)} />
            </Field>
            <button className="btn-primary w-full" onClick={openShift}>فتح الوردية</button>
          </div>
        )}
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="تحصيل الطلب">
        <div className="rounded-2xl bg-ink-50 p-4 mb-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-500 font-semibold">الإجمالي المطلوب</span>
            <span className="text-2xl font-extrabold num">{money(payable, currency)}</span>
          </div>
          <div className="text-[11px] text-ink-400 mt-1">{lines.reduce((s, l) => s + l.qty, 0)} صنف · {ORDER_TYPE[type]}{tableId && type === 'dine_in' ? ` · ${tables.find((t) => t.id === tableId)?.label}` : ''}</div>
        </div>

        <Field label="خصم (اختياري)">
          <input className="field num" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
        </Field>

        <div className="rounded-2xl border border-ink-100 p-3 mb-3 space-y-2">
          <div className="text-[12px] font-extrabold text-ink-600">العروض والولاء</div>
          <div className="grid grid-cols-2 gap-2">
            <input className="field num" value={couponCode} onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setOffer(null); }} placeholder="كود خصم" />
            <input className="field num" inputMode="numeric" value={pointsWant} onChange={(e) => { setPointsWant(e.target.value); setOffer(null); }} placeholder="نقاط" />
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input className="field num" value={giftCode} onChange={(e) => { setGiftCode(e.target.value.toUpperCase()); setOffer(null); }} placeholder="بطاقة هدايا" />
            <button type="button" className="btn-outline shrink-0" disabled={offerBusy || (!couponCode.trim() && !pointsWant.trim())}
              onClick={async () => {
                setOfferBusy(true);
                try {
                  const r = await api<any>('/loyalty/preview', {
                    method: 'POST',
                    body: { subtotal, coupon: couponCode.trim() || undefined, points: Number(pointsWant) || 0, phone: phone || undefined },
                  });
                  setOffer(r);
                  if (r.points_balance) push(`رصيد العميل ${r.points_balance} نقطة — سيُستخدم ${r.points_used}`);
                } catch (e: any) { push(e.message, 'err'); } finally { setOfferBusy(false); }
              }}>
              تطبيق
            </button>
          </div>
          {offer && (
            <div className="text-[11px] text-ink-500 space-y-0.5">
              {offer.coupon_discount > 0 && <div>خصم الكود: <span className="num font-bold">{money(offer.coupon_discount, currency)}</span></div>}
              {offer.points_used > 0 && <div>{offer.points_used} نقطة = <span className="num font-bold">{money(offer.points_discount, currency)}</span></div>}
              {!offer.coupon_discount && !offer.points_used && <div>لا يوجد خصم من الكود أو النقاط</div>}
              {offer.points_balance > 0 && <div>رصيد النقاط: <span className="num">{offer.points_balance}</span></div>}
            </div>
          )}
        </div>

        <Field label="المدفوع الآن (سيبه فاضي لو دفع الإجمالي)">
          <input className="field num" inputMode="decimal" value={payNow} onChange={(e) => setPayNow(e.target.value)} placeholder={String(payable)} />
        </Field>

        <span className="label">طريقة الدفع</span>
        <div className="grid grid-cols-3 gap-2 mb-5">
          {([['cash', 'كاش', 'cash'], ['card', 'بطاقة', 'card'], ['wallet', 'محفظة', 'wallet']] as const).map(([k, label, icon]) => (
            <button key={k} onClick={() => setMethod(k)}
              className={`rounded-2xl border-2 py-3 flex flex-col items-center gap-1.5 text-[12px] font-bold transition
                ${method === k ? 'border-ember-500 bg-ember-50 text-ember-700' : 'border-ink-100 bg-surface text-ink-500 hover:border-ink-200'}`}>
              <Icon name={icon} className="w-5 h-5" />
              {label}
            </button>
          ))}
        </div>

        <button className="btn-primary w-full py-3.5 text-base" disabled={busy} onClick={pay}>
          {busy ? 'جاري التحصيل…' : `تأكيد الدفع ${money(payable, currency)}`}
        </button>
      </Modal>

      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="تم التحصيل">
        {receipt && (
          <div>
            <div className="text-center py-3">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 grid place-items-center mb-3"><Icon name="check" className="w-7 h-7" /></div>
              <p className="font-extrabold text-lg">تم دفع الطلب {receipt.code}</p>
              <p className="text-sm text-ink-400 mt-1">{money(receipt.total, currency)} · {ORDER_TYPE[receipt.type]}</p>
            </div>
            <div className="rounded-2xl border border-dashed border-ink-200 p-4 text-[12px] space-y-1.5">
              {(receipt.items || []).map((it) => (
                <div key={it.id} className="flex justify-between"><span>{it.name} × {it.qty}</span><span className="num">{EGP(Number(it.price) * it.qty)}</span></div>
              ))}
              <div className="border-t border-dashed border-ink-200 pt-1.5 mt-1.5 flex justify-between font-extrabold"><span>الإجمالي</span><span className="num">{EGP(receipt.total)}</span></div>
            </div>
            <button className="btn-dark w-full mt-4" onClick={() => setReceipt(null)}>تم</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'rose' }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-500 font-semibold">{label}</span>
      <span className={`num font-bold ${tone === 'rose' ? 'text-rose-500' : 'text-ink-700'}`}>{value}</span>
    </div>
  );
}
