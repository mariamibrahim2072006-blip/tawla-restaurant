import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, arTime, ORDER_STATUS, ORDER_TYPE } from '../lib/format';
import type { Order } from '../types';

const TABS = [
  { key: 'active', label: 'النشطة' },
  { key: 'today', label: 'طلبات اليوم' },
  { key: 'all', label: 'كل الطلبات' },
] as const;

export default function Orders() {
  const { currency, refresh, data } = useStore();
  const perms = data?.me?.permissions || [];
  const can = (p: string) => perms.includes(p) || perms.includes('*');
  const { push } = useToast();
  const [tab, setTab] = useState<'active' | 'today' | 'all'>('active');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Order | null>(null);
  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState<'cash' | 'card' | 'wallet'>('cash');
  const [busy, setBusy] = useState(false);

  const load = async (scope: string) => {
    setLoading(true);
    try {
      const res = await api<{ orders: Order[] }>(`/orders?scope=${scope}&limit=120`);
      setOrders(res.orders);
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab);
  }, [tab]);

  const openDetail = async (id: number) => {
    try {
      const res = await api<{ order: Order }>(`/orders/${id}`);
      setDetail(res.order);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const setStatus = async (o: Order, status: string) => {
    try {
      await api(`/orders/${o.id}/status`, { method: 'PATCH', body: { status } });
      push('تم تحديث حالة الطلب');
      load(tab);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const cancel = async (o: Order) => {
    if (!confirm(`إلغاء الطلب ${o.code}؟ سيتم إرجاع المواد للمخزون.`)) return;
    try {
      await api(`/orders/${o.id}/cancel`, { method: 'POST' });
      push('تم إلغاء الطلب');
      setDetail(null);
      load(tab);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const pay = async () => {
    if (!payOrder) return;
    setBusy(true);
    try {
      const res = await api<{ order: Order }>(`/orders/${payOrder.id}/pay`, { method: 'POST', body: { method } });
      // A partly paid bill only collects what is left of it.
      const due = Math.max(0, Number(res.order.total || 0) - Number(res.order.amount_paid || 0));
      push(`تم تحصيل ${money(due || res.order.total, currency)} — ${res.order.code}`);
      setPayOrder(null);
      setDetail(null);
      load(tab);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const payTotal = (o: Order) => {
    const sub = Number(o.subtotal || 0);
    const service = Math.round(sub * 0.12 * 100) / 100;
    const tax = Math.round((sub + service) * 0.14 * 100) / 100;
    return sub + service + tax;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`rounded-xl px-4 py-2.5 text-[13px] font-bold transition ${tab === t.key ? 'bg-ember-500 text-white' : 'bg-surface text-ink-600 border border-ink-100 hover:border-ink-200'}`}>
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <button className="btn-ghost" onClick={() => load(tab)}><Icon name="reports" className="w-4 h-4" /> تحديث</button>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-40 animate-pulse" />)}
        </div>
      ) : orders.length === 0 ? (
        <Card><Empty text="لا توجد طلبات في هذا القسم" icon="orders" /></Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status] || ORDER_STATUS.open;
            return (
              <Card key={o.id} className="p-4 hover:shadow-pop transition cursor-pointer" >
                <div onClick={() => openDetail(o.id)}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-extrabold num">{o.code}</div>
                      <div className="text-[11px] text-ink-400 mt-0.5">
                        {ORDER_TYPE[o.type]}{o.table_label ? ` · ${o.table_label}` : ''} · {arTime(o.created_at)}
                      </div>
                    </div>
                    <span className={`chip ${st.cls}`}>{st.label}</span>
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <div className="text-[11px] text-ink-400">{o.items_count ?? 0} صنف</div>
                    <div className="text-lg font-extrabold num">
                      {o.status === 'paid' ? money(o.total, currency) : money(payTotal(o), currency)}
                    </div>
                  </div>
                </div>
                {can('orders.write') && (o.status === 'open' || o.status === 'preparing' || o.status === 'ready' || o.status === 'served') && (
                  <div className="mt-3 flex gap-2">
                    {o.status === 'open' && <button className="btn-ghost flex-1 py-2 text-[12px]" onClick={() => setStatus(o, 'preparing')}>بدء التحضير</button>}
                    {o.status === 'preparing' && <button className="btn-ghost flex-1 py-2 text-[12px]" onClick={() => setStatus(o, 'ready')}>جاهز</button>}
                    {o.status === 'ready' && <button className="btn-ghost flex-1 py-2 text-[12px]" onClick={() => setStatus(o, 'served')}>تم التقديم</button>}
                    <button className="btn-primary flex-1 py-2 text-[12px]" onClick={() => { setPayOrder(o); setMethod('cash'); }}>تحصيل</button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={`تفاصيل الطلب ${detail?.code || ''}`}>
        {detail && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className={`chip ${(ORDER_STATUS[detail.status] || ORDER_STATUS.open).cls}`}>{(ORDER_STATUS[detail.status] || ORDER_STATUS.open).label}</span>
              <span className="text-[11px] text-ink-400">{ORDER_TYPE[detail.type]}{detail.table_label ? ` · ${detail.table_label}` : ''}</span>
            </div>
            <div className="rounded-2xl border border-ink-100 divide-y divide-ink-50">
              {(detail.items || []).map((it) => (
                <div key={it.id} className="flex items-center justify-between px-3.5 py-2.5 text-[13px]">
                  <span className="font-semibold">{it.name} <span className="text-ink-400 num">× {it.qty}</span></span>
                  <span className="num font-bold">{money(Number(it.price) * it.qty, currency)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 text-[12px]">
              <div className="flex justify-between"><span className="text-ink-500">المجموع</span><span className="num font-bold">{money(detail.subtotal, currency)}</span></div>
              {Number(detail.discount) > 0 && <div className="flex justify-between text-rose-500"><span>خصم</span><span className="num font-bold">- {money(detail.discount, currency)}</span></div>}
              {Number(detail.service) > 0 && <div className="flex justify-between"><span className="text-ink-500">خدمة</span><span className="num font-bold">{money(detail.service, currency)}</span></div>}
              {Number(detail.tax) > 0 && <div className="flex justify-between"><span className="text-ink-500">ضريبة</span><span className="num font-bold">{money(detail.tax, currency)}</span></div>}
              <div className="flex justify-between pt-2 border-t border-ink-100"><span className="font-extrabold">الإجمالي</span><span className="num font-extrabold">{money(detail.status === 'paid' ? detail.total : payTotal(detail), currency)}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-4">
              {can('orders.cancel') && detail.status !== 'paid' && detail.status !== 'cancelled' && (
                <button className="btn-outline" onClick={() => cancel(detail)}>إلغاء الطلب</button>
              )}
              {can('orders.write') && detail.status !== 'paid' && detail.status !== 'cancelled' && (
                <button className="btn-primary" onClick={() => { setPayOrder(detail); setMethod('cash'); }}>تحصيل</button>
              )}
              {(detail.status === 'paid' || !can('orders.write')) && <button className="btn-ghost col-span-2" onClick={() => setDetail(null)}>إغلاق</button>}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!payOrder} onClose={() => setPayOrder(null)} title={`تحصيل ${payOrder?.code || ''}`}>
        {payOrder && (
          <div>
            <div className="rounded-2xl bg-ink-50 p-4 mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink-500">الإجمالي</span>
              <span className="text-2xl font-extrabold num">{money(payTotal(payOrder), currency)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {([['cash', 'كاش', 'cash'], ['card', 'بطاقة', 'card'], ['wallet', 'محفظة', 'wallet']] as const).map(([k, label, icon]) => (
                <button key={k} onClick={() => setMethod(k)}
                  className={`rounded-2xl border-2 py-3 flex flex-col items-center gap-1.5 text-[12px] font-bold transition ${method === k ? 'border-ember-500 bg-ember-50 text-ember-700' : 'border-ink-100 text-ink-500'}`}>
                  <Icon name={icon} className="w-5 h-5" />{label}
                </button>
              ))}
            </div>
            <button className="btn-primary w-full py-3" disabled={busy} onClick={pay}>{busy ? '…' : 'تأكيد الدفع'}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
