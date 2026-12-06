import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, SectionTitle, Stat, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { arDate, money } from '../lib/format';

type Supplier = {
  id: number; name: string; contact_name: string | null; phone: string | null; email: string | null;
  address: string | null; payment_terms: string | null; active: boolean;
  category: string | null; lead_time_days: number | null;
  orders_count: number; spent: string; products_count: number; due: string;
};
type PurchaseLine = {
  id: number; purchase_order_id: number; ingredient_id: number; qty: string; received_qty: string;
  unit_cost: string; ingredient: string | null; unit: string | null;
};
type Purchase = {
  id: number; code: string | null; supplier_id: number | null; supplier_name: string | null;
  status: string; total: string; ordered_at: string; expected_at: string | null;
  note: string | null; items_count: number; items?: PurchaseLine[];
};
type PriceRow = {
  ingredient_id: number; ingredient: string | null; unit: string | null;
  supplier_id: number | null; supplier: string | null; unit_cost: string; ordered_at: string; code: string | null;
};
type RequestLine = {
  id: number; request_id: number; ingredient_id: number; qty: string; unit_cost: string;
  ingredient: string | null; unit: string | null;
};
type RequestRow = {
  id: number; code: string; supplier_id: number | null; supplier_name: string | null; status: string;
  total: string; note: string | null; requested_by_name: string | null; decided_by_name: string | null;
  decision_note: string | null; purchase_order_id: number | null; items_count: number; created_at: string;
};
type SupplierProduct = {
  id: number; supplier_id: number; ingredient_id: number; unit: string | null;
  unit_cost: string; min_order: string; is_preferred: boolean;
  ingredient: string | null; ingredient_unit: string | null;
};
type Perf = { id: number; orders: number; received: number; on_time: number; late: number; avg_lead_days: string | null };
type Invoice = {
  id: number; supplier_id: number; supplier_name: string | null; po_code: string | null; number: string;
  issued_on: string; due_on: string | null; total: string; paid: string; status: string; note: string | null;
};
type Waste = {
  id: number; ingredient_id: number; qty: string; reason: string | null; cost: string;
  note: string | null; created_at: string; ingredient: string | null; unit: string | null;
};

const PO_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-ink-100 text-ink-500' },
  sent: { label: 'مطلوب', cls: 'bg-ink-100 text-ink-600' },
  partial: { label: 'استلام جزئي', cls: 'bg-amber-100 text-amber-700' },
  received: { label: 'تم الاستلام', cls: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'ملغي', cls: 'bg-rose-100 text-rose-600' },
};

const WASTE_REASON: Record<string, string> = {  expired: 'منتهي الصلاحية',
  damaged: 'تالف',
  prep_loss: 'خطأ تحضير',
  returned: 'مرتجع عميل',
  other: 'أخرى',
};

const REQ_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار الاعتماد', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: 'معتمد', cls: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'مرفوض', cls: 'bg-rose-100 text-rose-600' },
  ordered: { label: 'تحوّل لأمر شراء', cls: 'bg-ink-100 text-ink-600' },
  cancelled: { label: 'ملغي', cls: 'bg-ink-100 text-ink-500' },
};

const DELIVERY: Record<string, string> = {
  pending: 'لم يُشحن', in_transit: 'في الطريق', delivered: 'تم التسليم', returned: 'مرتجع',
};

const INV_STATUS: Record<string, { label: string; cls: string }> = {
  unpaid: { label: 'غير مدفوعة', cls: 'bg-rose-100 text-rose-600' },
  partial: { label: 'مدفوعة جزئياً', cls: 'bg-amber-100 text-amber-700' },
  paid: { label: 'مدفوعة', cls: 'bg-emerald-100 text-emerald-700' },
  void: { label: 'ملغاة', cls: 'bg-ink-100 text-ink-500' },
};

const TABS = [
  { key: 'suppliers', label: 'الموردين' },
  { key: 'purchases', label: 'أوامر الشراء' },
  { key: 'requests', label: 'طلبات الشراء' },
  { key: 'invoices', label: 'الفواتير' },
  { key: 'waste', label: 'الهالك' },
  { key: 'prices', label: 'مقارنة الأسعار' },
] as const;

export default function Suppliers() {
  const { data, currency, refresh } = useStore();
  const { push } = useToast();
  const [tab, setTab] = useState<'suppliers' | 'purchases' | 'requests' | 'invoices' | 'waste' | 'prices'>('suppliers');
  const [prices, setPrices] = useState<PriceRow[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [requestItems, setRequestItems] = useState<RequestLine[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceTotals, setInvoiceTotals] = useState<{ invoiced: string; paid_total: string; balance: number }>({ invoiced: '0', paid_total: '0', balance: 0 });
  const [waste, setWaste] = useState<Waste[]>([]);
  const [wasteToday, setWasteToday] = useState<{ cost: string; n: number }>({ cost: '0', n: 0 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [newSupplier, setNewSupplier] = useState(false);
  const [sf, setSf] = useState({ name: '', contact_name: '', phone: '', email: '', address: '', payment_terms: '', category: '', lead_time_days: '' });

  const [newRequest, setNewRequest] = useState(false);
  const [rf, setRf] = useState<{ supplier_id: string; note: string; items: { ingredient_id: string; qty: string; unit_cost: string }[] }>({
    supplier_id: '', note: '', items: [{ ingredient_id: '', qty: '', unit_cost: '' }],
  });

  const [newInvoice, setNewInvoice] = useState(false);
  const [inf, setInf] = useState({ supplier_id: '', number: '', total: '', due_on: '', purchase_order_id: '' });
  const [catalogFor, setCatalogFor] = useState<Supplier | null>(null);
  const [catalog, setCatalog] = useState<SupplierProduct[]>([]);
  const [cpf, setCpf] = useState({ ingredient_id: '', unit_cost: '', min_order: '' });
  const [perf, setPerf] = useState<Record<number, Perf>>({});
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [payf, setPayf] = useState({ amount: '', method: 'cash', reference: '' });

  const [newPO, setNewPO] = useState(false);
  const [pf, setPf] = useState<{ supplier_id: string; expected_at: string; note: string; items: { ingredient_id: string; qty: string; unit_cost: string }[] }>({
    supplier_id: '', expected_at: '', note: '', items: [{ ingredient_id: '', qty: '', unit_cost: '' }],
  });

  const [receiving, setReceiving] = useState<Purchase | null>(null);
  const [receiveQty, setReceiveQty] = useState<Record<number, string>>({});
  const [receiveExpiry, setReceiveExpiry] = useState('');

  const [wf, setWf] = useState({ ingredient_id: '', qty: '', reason: 'damaged', note: '' });

  const ingredients = data?.ingredients || [];
  const perms = data?.me?.permissions || [];
  const canWrite = perms.includes('stock.write');
  const canRequest = perms.includes('purchasing.request');
  const canApprove = perms.includes('purchasing.approve');
  const canFinance = perms.includes('finance.write');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'suppliers') {
        setSuppliers((await api<{ suppliers: Supplier[] }>('/suppliers')).suppliers);
        const rows = (await api<{ performance: Perf[] }>('/suppliers/performance')).performance;
        setPerf(Object.fromEntries(rows.map((r) => [Number(r.id), r])));
      } else if (tab === 'purchases') {
        setPurchases((await api<{ purchases: Purchase[] }>('/purchases')).purchases);
      } else if (tab === 'requests') {
        const res = await api<{ requests: RequestRow[]; items: RequestLine[] }>('/purchases/requests');
        setRequests(res.requests);
        setRequestItems(res.items);
        if (!suppliers.length) setSuppliers((await api<{ suppliers: Supplier[] }>('/suppliers')).suppliers);
      } else if (tab === 'invoices') {
        const res = await api<{ invoices: Invoice[]; totals: { invoiced: string; paid_total: string; balance: number } }>('/suppliers/invoices');
        setInvoices(res.invoices);
        setInvoiceTotals(res.totals);
        if (!suppliers.length) setSuppliers((await api<{ suppliers: Supplier[] }>('/suppliers')).suppliers);
      } else if (tab === 'prices') {
        setPrices((await api<{ prices: PriceRow[] }>('/purchases/prices')).prices);
      } else {
        const res = await api<{ waste: Waste[]; today: { cost: string; n: number } }>('/waste');
        setWaste(res.waste);
        setWasteToday(res.today);
      }
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  }, [tab, push, suppliers.length]);

  useEffect(() => { load(); }, [load]);

  const ingName = (id: number) => ingredients.find((i) => i.id === id)?.name || '—';
  const ingUnit = (id: number) => ingredients.find((i) => i.id === id)?.unit || '';

  const saveSupplier = async () => {
    if (sf.name.trim().length < 2) return push('اسم المورد مطلوب', 'err');
    setBusy(true);
    try {
      await api('/suppliers', { method: 'POST', body: sf });
      push('تم إضافة المورد', 'ok');
      setNewSupplier(false);
      setSf({ name: '', contact_name: '', phone: '', email: '', address: '', payment_terms: '', category: '', lead_time_days: '' });
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const poTotal = useMemo(
    () => pf.items.reduce((sum, i) => sum + (Number(i.qty) || 0) * (Number(i.unit_cost) || 0), 0),
    [pf.items],
  );

  const savePO = async () => {
    const items = pf.items
      .filter((i) => Number(i.ingredient_id) > 0 && Number(i.qty) > 0)
      .map((i) => ({ ingredient_id: Number(i.ingredient_id), qty: Number(i.qty), unit_cost: Number(i.unit_cost) || 0 }));
    if (!items.length) return push('أضف مادة واحدة على الأقل', 'err');
    setBusy(true);
    try {
      await api('/purchases', {
        method: 'POST',
        body: { supplier_id: Number(pf.supplier_id) || null, expected_at: pf.expected_at || null, note: pf.note || null, items },
      });
      push('تم إنشاء أمر الشراء', 'ok');
      setNewPO(false);
      setPf({ supplier_id: '', expected_at: '', note: '', items: [{ ingredient_id: '', qty: '', unit_cost: '' }] });
      setTab('purchases');
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const openReceive = async (p: Purchase) => {
    try {
      const res = await api<{ purchase: Purchase }>(`/purchases/${p.id}`);
      setReceiving(res.purchase);
      const q: Record<number, string> = {};
      for (const l of res.purchase.items || []) q[l.id] = String(Math.max(0, Number(l.qty) - Number(l.received_qty || 0)));
      setReceiveQty(q);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const submitReceive = async () => {
    if (!receiving) return;
    const items = Object.entries(receiveQty)
      .map(([id, v]) => ({ id: Number(id), received_qty: Number(v) || 0 }))
      .filter((i) => i.received_qty > 0);
    if (!items.length) return push('أدخل الكميات المستلمة', 'err');
    setBusy(true);
    try {
      await api(`/purchases/${receiving.id}/receive`, { method: 'POST', body: { items, expires_on: receiveExpiry || null } });
      push('تم استلام الكميات وإضافتها للمخزون', 'ok');
      setReceiving(null);
      await load();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const logWaste = async () => {
    if (!Number(wf.ingredient_id) || Number(wf.qty) <= 0) return push('اختر المادة والكمية', 'err');
    setBusy(true);
    try {
      await api('/waste', { method: 'POST', body: { ingredient_id: Number(wf.ingredient_id), qty: Number(wf.qty), reason: wf.reason, note: wf.note || null } });
      push('تم تسجيل الهالك وخصمه من المخزون', 'ok');
      setWf({ ingredient_id: '', qty: '', reason: 'damaged', note: '' });
      await load();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const cancelPO = async (p: Purchase) => {
    try {
      await api(`/purchases/${p.id}/cancel`, { method: 'POST' });
      push('تم إلغاء أمر الشراء', 'ok');
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const setDelivery = async (p: Purchase, status: string) => {
    try {
      await api(`/purchases/${p.id}/delivery`, { method: 'POST', body: { delivery_status: status } });
      push(`التسليم: ${DELIVERY[status] || status}`, 'ok');
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const openCatalog = async (s: Supplier) => {
    setCatalogFor(s);
    setCpf({ ingredient_id: '', unit_cost: '', min_order: '' });
    try {
      const res = await api<{ products: SupplierProduct[] }>(`/suppliers/${s.id}`);
      setCatalog(res.products);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveCatalogLine = async () => {
    if (!catalogFor) return;
    if (!Number(cpf.ingredient_id) || Number(cpf.unit_cost) <= 0) return push('اختر المادة وأدخل السعر', 'err');
    setBusy(true);
    try {
      await api('/supplier-products', {
        method: 'POST',
        body: {
          supplier_id: catalogFor.id, ingredient_id: Number(cpf.ingredient_id),
          unit_cost: Number(cpf.unit_cost), min_order: Number(cpf.min_order) || 0,
        },
      });
      push('تم حفظ الصنف على المورد', 'ok');
      setCpf({ ingredient_id: '', unit_cost: '', min_order: '' });
      const res = await api<{ products: SupplierProduct[] }>(`/suppliers/${catalogFor.id}`);
      setCatalog(res.products);
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const deleteCatalogLine = async (id: number) => {
    if (!catalogFor) return;
    try {
      await api(`/supplier-products/${id}`, { method: 'DELETE' });
      const res = await api<{ products: SupplierProduct[] }>(`/suppliers/${catalogFor.id}`);
      setCatalog(res.products);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveRequest = async () => {
    const items = rf.items
      .filter((i) => Number(i.ingredient_id) > 0 && Number(i.qty) > 0)
      .map((i) => ({ ingredient_id: Number(i.ingredient_id), qty: Number(i.qty), unit_cost: Number(i.unit_cost) || 0 }));
    if (!items.length) return push('أضف مادة واحدة على الأقل', 'err');
    setBusy(true);
    try {
      await api('/purchases/requests', { method: 'POST', body: { supplier_id: Number(rf.supplier_id) || null, note: rf.note || null, items } });
      push('تم إرسال الطلب للاعتماد', 'ok');
      setNewRequest(false);
      setRf({ supplier_id: '', note: '', items: [{ ingredient_id: '', qty: '', unit_cost: '' }] });
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const decideRequest = async (r: RequestRow, approve: boolean) => {
    setBusy(true);
    try {
      await api(`/purchases/requests/${r.id}/decide`, { method: 'POST', body: { approve } });
      push(approve ? 'تم اعتماد الطلب' : 'تم رفض الطلب', 'ok');
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const orderRequest = async (r: RequestRow) => {
    setBusy(true);
    try {
      await api(`/purchases/requests/${r.id}/order`, { method: 'POST', body: {} });
      push('تم تحويل الطلب إلى أمر شراء', 'ok');
      setTab('purchases');
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const saveInvoice = async () => {
    if (!Number(inf.supplier_id)) return push('اختر المورد', 'err');
    if (!inf.number.trim()) return push('رقم الفاتورة مطلوب', 'err');
    if (Number(inf.total) <= 0) return push('أدخل مبلغ الفاتورة', 'err');
    setBusy(true);
    try {
      await api('/suppliers/invoices', {
        method: 'POST',
        body: {
          supplier_id: Number(inf.supplier_id), number: inf.number.trim(), total: Number(inf.total),
          due_on: inf.due_on || null, purchase_order_id: Number(inf.purchase_order_id) || null,
        },
      });
      push('تم تسجيل الفاتورة', 'ok');
      setNewInvoice(false);
      setInf({ supplier_id: '', number: '', total: '', due_on: '', purchase_order_id: '' });
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const addPayment = async () => {
    if (!paying) return;
    if (Number(payf.amount) <= 0) return push('أدخل مبلغ الدفعة', 'err');
    setBusy(true);
    try {
      const res = await api<{ status: string; paid: number }>(`/suppliers/invoices/${paying.id}/payments`, {
        method: 'POST',
        body: { amount: Number(payf.amount), method: payf.method, reference: payf.reference || null },
      });
      push(res.status === 'paid' ? 'تم سداد الفاتورة بالكامل' : 'تم تسجيل دفعة جزئية', 'ok');
      setPaying(null);
      setPayf({ amount: '', method: 'cash', reference: '' });
      await load();
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-surface border border-ink-100 p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-bold ${tab === t.key ? 'bg-ember-500 text-white' : 'text-ink-500 hover:text-ink-900'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {canWrite && tab === 'suppliers' && (
          <button className="btn-primary" onClick={() => setNewSupplier(true)}>
            <Icon name="plus" className="w-4 h-4" /> مورد جديد
          </button>
        )}
        {canWrite && tab === 'purchases' && (
          <button className="btn-primary" onClick={() => setNewPO(true)}>
            <Icon name="plus" className="w-4 h-4" /> أمر شراء
          </button>
        )}
        {canRequest && tab === 'requests' && (
          <button className="btn-primary" onClick={() => setNewRequest(true)}>
            <Icon name="plus" className="w-4 h-4" /> طلب شراء
          </button>
        )}
        {canFinance && tab === 'invoices' && (
          <button className="btn-primary" onClick={() => setNewInvoice(true)}>
            <Icon name="plus" className="w-4 h-4" /> فاتورة
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-ink-400 font-semibold">جاري التحميل…</div>
      ) : tab === 'suppliers' ? (
        suppliers.length === 0 ? (
          <Empty text="لا يوجد موردون بعد" icon="box" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {suppliers.map((s) => (
              <Card key={s.id} className="p-4">
                <div className="flex items-start gap-2">
                  <div className="w-10 h-10 rounded-xl bg-ember-500/10 text-ember-600 grid place-items-center font-extrabold">
                    {s.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-[15px] truncate">{s.name}</div>
                    <div className="text-[11px] text-ink-400">{s.contact_name || 'بدون مسؤول'} {s.phone ? `· ${s.phone}` : ''}</div>
                  </div>
                </div>
                {s.email && <div className="text-[11px] text-ink-500 mt-2 truncate">{s.email}</div>}
                {s.category && (
                  <span className="inline-block mt-1 text-[10px] font-bold rounded-full bg-ink-100/70 text-ink-600 px-2 py-0.5">{s.category}</span>
                )}
                {s.payment_terms && <div className="text-[11px] text-ink-500 mt-1">الدفع: {s.payment_terms}</div>}
                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-ink-100 text-[11px] text-ink-500">
                  <span>أوامر: <b className="num text-ink-900">{s.orders_count}</b></span>
                  <span>مشتريات: <b className="num text-ink-900">{money(s.spent, currency)}</b></span>
                  <span>أصناف: <b className="num text-ink-900">{s.products_count}</b></span>
                </div>
                {Number(s.due) > 0 && (
                  <div className="mt-2 text-[11px] font-bold text-rose-600">مستحق للمورد: <span className="num">{money(s.due, currency)}</span></div>
                )}
                {perf[s.id] && perf[s.id].received > 0 && (
                  <div className="mt-1 text-[11px] text-ink-500">
                    تسليمات: <b className="num text-ink-900">{perf[s.id].received}</b>
                    {perf[s.id].on_time + perf[s.id].late > 0 && (
                      <> · التزام الموعد: <b className="num text-ink-900">{perf[s.id].on_time}/{perf[s.id].on_time + perf[s.id].late}</b></>
                    )}
                    {perf[s.id].late > 0 ? <span className="text-rose-600"> · متأخر {perf[s.id].late}</span> : null}
                    {perf[s.id].avg_lead_days ? <span className="num"> · متوسط {perf[s.id].avg_lead_days} يوم</span> : null}
                  </div>
                )}
                {canWrite && (
                  <button className="btn-ghost !py-1.5 !px-2 text-[11px] mt-2" onClick={() => openCatalog(s)}>
                    أصناف المورد ({s.products_count})
                  </button>
                )}
              </Card>
            ))}
          </div>
        )
      ) : tab === 'purchases' ? (
        purchases.length === 0 ? (
          <Empty text="لا توجد أوامر شراء بعد" icon="orders" />
        ) : (
          <div className="space-y-2">
            {purchases.map((p) => (
              <Card key={p.id} className="p-3.5 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold num text-[14px]">{p.code || '#' + p.id}</span>
                    <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${PO_STATUS[p.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                      {PO_STATUS[p.status]?.label || p.status}
                    </span>
                    <span className="text-[12px] font-bold text-ink-600">{p.supplier_name || 'بدون مورد'}</span>
                  </div>
                  <div className="text-[11px] text-ink-400 mt-0.5">
                    {arDate(p.ordered_at)} · {p.items_count} مادة{p.expected_at ? ` · متوقع ${arDate(p.expected_at)}` : ''}
                    {p.note ? ` · ${p.note}` : ''}
                  </div>
                </div>
                <div className="text-[13px] font-extrabold num">{money(p.total, currency)}</div>
                {p.status !== 'cancelled' && (
                  <select
                    className="field !py-1.5 !px-2 !w-auto text-[11px]"
                    value={(p as any).delivery_status || 'pending'}
                    disabled={!canWrite || p.status === 'received'}
                    onChange={(e) => setDelivery(p, e.target.value)}
                  >
                    {Object.entries(DELIVERY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                )}
                {canWrite && p.status !== 'received' && p.status !== 'cancelled' && (
                  <div className="flex gap-2">
                    <button className="btn-primary !py-2 !px-3 text-[12px]" onClick={() => openReceive(p)}>استلام</button>
                    <button className="btn-ghost !py-2 !px-3 text-[12px]" onClick={() => cancelPO(p)}>إلغاء</button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : tab === 'requests' ? (
        requests.length === 0 ? (
          <Empty text="لا توجد طلبات شراء بعد" icon="orders" />
        ) : (
          <div className="space-y-2">
            {requests.map((r) => {
              const lines = requestItems.filter((i) => i.request_id === r.id);
              return (
                <Card key={r.id} className="p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold num text-[14px]">{r.code}</span>
                    <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${REQ_STATUS[r.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                      {REQ_STATUS[r.status]?.label || r.status}
                    </span>
                    <span className="text-[12px] font-bold text-ink-600">{r.supplier_name || 'بدون مورد'}</span>
                    <div className="flex-1" />
                    <span className="text-[13px] font-extrabold num">{money(r.total, currency)}</span>
                  </div>
                  <div className="text-[11px] text-ink-400 mt-0.5">
                    {arDate(r.created_at)} · طلبه {r.requested_by_name || 'غير معروف'} · {lines.length} مادة
                    {r.decided_by_name ? ` · بتّ فيه ${r.decided_by_name}` : ''}
                    {r.decision_note ? ` · ${r.decision_note}` : ''}
                    {r.purchase_order_id ? ` · أمر شراء #${r.purchase_order_id}` : ''}
                  </div>
                  {lines.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {lines.map((l) => (
                        <span key={l.id} className="text-[11px] rounded-lg bg-ink-100/60 px-2 py-1">
                          {l.ingredient || ingName(l.ingredient_id)} · <b className="num">{Number(l.qty)}</b> {l.unit || ''}
                        </span>
                      ))}
                    </div>
                  )}
                  {canApprove && (r.status === 'pending' || r.status === 'approved') && (
                    <div className="flex gap-2 mt-3">
                      {r.status === 'pending' && (
                        <>
                          <button className="btn-primary !py-2 !px-3 text-[12px]" disabled={busy} onClick={() => decideRequest(r, true)}>اعتماد</button>
                          <button className="btn-ghost !py-2 !px-3 text-[12px]" disabled={busy} onClick={() => decideRequest(r, false)}>رفض</button>
                        </>
                      )}
                      {r.status === 'approved' && (
                        <button className="btn-primary !py-2 !px-3 text-[12px]" disabled={busy} onClick={() => orderRequest(r)}>
                          تحويل لأمر شراء
                        </button>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      ) : tab === 'invoices' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <Stat label="إجمالي الفواتير" value={money(invoiceTotals.invoiced, currency)} icon="reports" />
            <Stat label="مدفوع" value={money(invoiceTotals.paid_total, currency)} icon="stock" />
            <Stat label="المتبقي" value={money(invoiceTotals.balance, currency)} icon="alert" tone={Number(invoiceTotals.balance) > 0 ? 'warn' : 'default'} />
          </div>
          {invoices.length === 0 ? (
            <Empty text="لا توجد فواتير موردين بعد" icon="reports" />
          ) : (
            <div className="space-y-2">
              {invoices.map((v) => {
                const left = Math.round((Number(v.total) - Number(v.paid)) * 100) / 100;
                return (
                  <Card key={v.id} className="p-3.5 flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold num text-[14px]">{v.number}</span>
                        <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${INV_STATUS[v.status]?.cls || 'bg-ink-100 text-ink-600'}`}>
                          {INV_STATUS[v.status]?.label || v.status}
                        </span>
                        <span className="text-[12px] font-bold text-ink-600">{v.supplier_name || 'بدون مورد'}</span>
                      </div>
                      <div className="text-[11px] text-ink-400 mt-0.5">
                        {arDate(v.issued_on)}{v.due_on ? ` · تستحق ${arDate(v.due_on)}` : ''}
                        {v.po_code ? ` · ${v.po_code}` : ''}
                        {` · مدفوع ${money(v.paid, currency)}`}
                      </div>
                    </div>
                    <div className="text-left">
                      <div className="text-[13px] font-extrabold num">{money(v.total, currency)}</div>
                      {left > 0 && <div className="text-[10px] num text-rose-600">متبقٍ {money(left, currency)}</div>}
                    </div>
                    {canFinance && left > 0 && v.status !== 'void' && (
                      <button className="btn-primary !py-2 !px-3 text-[12px]"
                        onClick={() => { setPaying(v); setPayf({ amount: String(left), method: 'cash', reference: '' }); }}>
                        دفعة
                      </button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'prices' ? (
        prices.length === 0 ? (
          <Empty text="لا توجد أسعار مسجلة بعد. أنشئ أمر شراء أولاً." icon="reports" />
        ) : (
          <div className="space-y-2">
            {Object.values(
              prices.reduce<Record<number, { ingredient: string; unit: string; rows: PriceRow[] }>>((acc, r) => {
                const k = Number(r.ingredient_id);
                if (!acc[k]) acc[k] = { ingredient: r.ingredient || '—', unit: r.unit || '', rows: [] };
                acc[k].rows.push(r);
                return acc;
              }, {}),
            ).map((group) => {
              const sorted = [...group.rows].sort((a, b) => Number(a.unit_cost) - Number(b.unit_cost));
              const cheapest = Number(sorted[0]?.unit_cost || 0);
              return (
                <Card key={group.ingredient} className="p-3.5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-extrabold text-[14px]">{group.ingredient}</span>
                    <span className="text-[11px] text-ink-400">/ {group.unit}</span>
                    <div className="flex-1" />
                    <span className="text-[11px] text-ink-400">{sorted.length} مورد</span>
                  </div>
                  <div className="space-y-1.5">
                    {sorted.map((r) => {
                      const isCheapest = Number(r.unit_cost) === cheapest;
                      const diff = cheapest > 0 ? Math.round(((Number(r.unit_cost) - cheapest) / cheapest) * 1000) / 10 : 0;
                      return (
                        <div key={`${r.supplier_id}-${r.ingredient_id}`} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${isCheapest ? 'bg-emerald-50 border border-emerald-200' : 'border border-ink-100'}`}>
                          <span className="text-[12px] font-bold flex-1">{r.supplier || 'بدون مورد'}</span>
                          <span className="text-[10px] text-ink-400 num">{r.code}</span>
                          <span className="text-[12px] font-extrabold num">{money(r.unit_cost, currency)}</span>
                          {isCheapest ? (
                            <span className="text-[10px] font-bold text-emerald-700">الأرخص</span>
                          ) : (
                            <span className="text-[10px] num text-rose-600">+{diff}%</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <Stat label="هالك اليوم" value={money(wasteToday.cost, currency)} hint={`${wasteToday.n} عملية`} icon="trash" />
            <Stat label="عدد المواد في المخزون" value={String(ingredients.length)} icon="stock" />
            <Stat label="مواد تحت الحد" value={String(data?.low_stock?.length || 0)} icon="alert" tone={data?.low_stock?.length ? 'warn' : 'default'} />
          </div>
          {canWrite && (
            <Card className="p-4">
              <SectionTitle title="تسجيل هالك" sub="يُخصم من المخزون ويُحسب بتكلفته" />
              <div className="grid gap-3 md:grid-cols-4 mt-2">
                <Field label="المادة">
                  <select className="field" value={wf.ingredient_id} onChange={(e) => setWf({ ...wf, ingredient_id: e.target.value })}>
                    <option value="">اختر</option>
                    {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                  </select>
                </Field>
                <Field label="الكمية">
                  <input className="field num" value={wf.qty} onChange={(e) => setWf({ ...wf, qty: e.target.value })} inputMode="decimal" />
                </Field>
                <Field label="السبب">
                  <select className="field" value={wf.reason} onChange={(e) => setWf({ ...wf, reason: e.target.value })}>
                    <option value="damaged">تالف</option>
                    <option value="expired">منتهي الصلاحية</option>
                    <option value="prep_loss">خطأ تحضير</option>
                    <option value="returned">مرتجع عميل</option>
                    <option value="other">أخرى</option>
                  </select>
                </Field>
                <Field label="ملاحظة">
                  <input className="field" value={wf.note} onChange={(e) => setWf({ ...wf, note: e.target.value })} />
                </Field>
              </div>
              <button className="btn-primary" disabled={busy} onClick={logWaste}>تسجيل</button>
            </Card>
          )}
          {waste.length === 0 ? (
            <Empty text="لا يوجد هالك مسجل" icon="trash" />
          ) : (
            <div className="space-y-2">
              {waste.map((w) => (
                <Card key={w.id} className="p-3 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[13px]">{w.ingredient || ingName(w.ingredient_id)}</div>
                    <div className="text-[11px] text-ink-400">{arDate(w.created_at)} · {WASTE_REASON[w.reason || 'other'] || w.reason}{w.note ? ` · ${w.note}` : ''}</div>
                  </div>
                  <div className="text-[12px] font-bold num">{Number(w.qty)} {w.unit || ingUnit(w.ingredient_id)}</div>
                  <div className="text-[12px] font-extrabold num text-rose-600">{money(w.cost, currency)}</div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={newSupplier} onClose={() => setNewSupplier(false)} title="مورد جديد">
        <Field label="اسم المورد"><input className="field" value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} /></Field>
        <Field label="المسؤول"><input className="field" value={sf.contact_name} onChange={(e) => setSf({ ...sf, contact_name: e.target.value })} /></Field>
        <Field label="الهاتف"><input className="field num" value={sf.phone} onChange={(e) => setSf({ ...sf, phone: e.target.value })} /></Field>
        <Field label="البريد"><input className="field" value={sf.email} onChange={(e) => setSf({ ...sf, email: e.target.value })} /></Field>
        <Field label="العنوان"><input className="field" value={sf.address} onChange={(e) => setSf({ ...sf, address: e.target.value })} /></Field>
        <Field label="شروط الدفع"><input className="field" value={sf.payment_terms} onChange={(e) => setSf({ ...sf, payment_terms: e.target.value })} placeholder="مثال: ٣٠ يوم" /></Field>
        <Field label="التصنيف"><input className="field" value={sf.category} onChange={(e) => setSf({ ...sf, category: e.target.value })} placeholder="لحوم، خضار، مشروبات…" /></Field>
        <Field label="مدة التوريد (أيام)"><input className="field num" inputMode="numeric" value={sf.lead_time_days} onChange={(e) => setSf({ ...sf, lead_time_days: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy} onClick={saveSupplier}>حفظ</button>
      </Modal>

      <Modal open={newPO} onClose={() => setNewPO(false)} title="أمر شراء جديد" wide>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="المورد">
            <select className="field" value={pf.supplier_id} onChange={(e) => setPf({ ...pf, supplier_id: e.target.value })}>
              <option value="">بدون مورد</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="تاريخ التوريد المتوقع">
            <input className="field" type="date" value={pf.expected_at} onChange={(e) => setPf({ ...pf, expected_at: e.target.value })} />
          </Field>
          <Field label="ملاحظة">
            <input className="field" value={pf.note} onChange={(e) => setPf({ ...pf, note: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-2 mt-2">
          {pf.items.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-6">
                <select className="field" value={line.ingredient_id}
                  onChange={(e) => setPf({ ...pf, items: pf.items.map((l, i) => (i === idx ? { ...l, ingredient_id: e.target.value } : l)) })}>
                  <option value="">اختر المادة</option>
                  {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <input className="field num" placeholder="كمية" value={line.qty}
                  onChange={(e) => setPf({ ...pf, items: pf.items.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)) })} inputMode="decimal" />
              </div>
              <div className="col-span-3">
                <input className="field num" placeholder="سعر الوحدة" value={line.unit_cost}
                  onChange={(e) => setPf({ ...pf, items: pf.items.map((l, i) => (i === idx ? { ...l, unit_cost: e.target.value } : l)) })} inputMode="decimal" />
              </div>
              <button className="col-span-1 grid place-items-center h-10 rounded-xl text-ink-400 hover:text-rose-600"
                onClick={() => setPf({ ...pf, items: pf.items.filter((_, i) => i !== idx) })}>
                <Icon name="trash" className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-2" onClick={() => setPf({ ...pf, items: [...pf.items, { ingredient_id: '', qty: '', unit_cost: '' }] })}>
          <Icon name="plus" className="w-4 h-4" /> إضافة مادة
        </button>
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-ink-100">
          <span className="text-[13px] font-bold text-ink-500">الإجمالي</span>
          <span className="text-[16px] font-extrabold num">{money(poTotal, currency)}</span>
        </div>
        <button className="btn-primary w-full mt-3" disabled={busy} onClick={savePO}>إنشاء الأمر</button>
      </Modal>

      <Modal open={!!receiving} onClose={() => setReceiving(null)} title={`استلام ${receiving?.code || ''}`} wide>
        {receiving && (
          <>
            <p className="text-[12px] text-ink-500 mb-3">عدّل الكمية المستلمة لكل مادة. الاستلام يزيد المخزون ويسجّل حركة شراء.</p>
            <div className="space-y-2">
              {(receiving.items || []).map((l) => {
                const remaining = Math.max(0, Number(l.qty) - Number(l.received_qty || 0));
                return (
                  <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-6 text-[13px] font-bold">
                      {l.ingredient || ingName(l.ingredient_id)}
                      <span className="text-[11px] text-ink-400 font-normal"> · مطلوب {Number(l.qty)} {l.unit || ''}</span>
                    </div>
                    <div className="col-span-3 text-[11px] text-ink-400">متبقٍ {remaining}</div>
                    <div className="col-span-3">
                      <input className="field num" inputMode="decimal" value={receiveQty[l.id] ?? ''}
                        onChange={(e) => setReceiveQty({ ...receiveQty, [l.id]: e.target.value })} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3">
              <Field label="تاريخ انتهاء الصلاحية (اختياري، يُسجَّل على الدفعة)">
                <input className="field" type="date" value={receiveExpiry} onChange={(e) => setReceiveExpiry(e.target.value)} />
              </Field>
            </div>
            <button className="btn-primary w-full mt-2" disabled={busy} onClick={submitReceive}>تأكيد الاستلام</button>
          </>
        )}
      </Modal>

      <Modal open={!!catalogFor} onClose={() => setCatalogFor(null)} title={`أصناف ${catalogFor?.name || ''}`} wide>
        <p className="text-[12px] text-ink-500 mb-3">أسعار هذا المورد لكل مادة. تُستخدم في المقارنة وفي تعبئة أوامر الشراء.</p>
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-6">
            <select className="field" value={cpf.ingredient_id} onChange={(e) => setCpf({ ...cpf, ingredient_id: e.target.value })}>
              <option value="">اختر المادة</option>
              {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
            </select>
          </div>
          <div className="col-span-3">
            <input className="field num" placeholder="سعر الوحدة" inputMode="decimal" value={cpf.unit_cost}
              onChange={(e) => setCpf({ ...cpf, unit_cost: e.target.value })} />
          </div>
          <div className="col-span-2">
            <input className="field num" placeholder="أقل كمية" inputMode="decimal" value={cpf.min_order}
              onChange={(e) => setCpf({ ...cpf, min_order: e.target.value })} />
          </div>
          <button className="col-span-1 btn-primary !py-2 !px-0" disabled={busy} onClick={saveCatalogLine}>
            <Icon name="plus" className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-1.5 mt-3">
          {catalog.length === 0 ? (
            <p className="text-[12px] text-ink-400">لا توجد أصناف مسجلة لهذا المورد.</p>
          ) : (
            catalog.map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-xl border border-ink-100 px-2.5 py-1.5">
                <span className="text-[12px] font-bold flex-1">{c.ingredient || ingName(c.ingredient_id)}</span>
                <span className="text-[11px] text-ink-400">أقل {Number(c.min_order)}</span>
                <span className="text-[12px] font-extrabold num">{money(c.unit_cost, currency)}</span>
                <button className="text-ink-400 hover:text-rose-600" onClick={() => deleteCatalogLine(c.id)}>
                  <Icon name="trash" className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>

      <Modal open={newRequest} onClose={() => setNewRequest(false)} title="طلب شراء جديد" wide>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="المورد (اختياري)">
            <select className="field" value={rf.supplier_id} onChange={(e) => setRf({ ...rf, supplier_id: e.target.value })}>
              <option value="">بدون مورد</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="ملاحظة">
            <input className="field" value={rf.note} onChange={(e) => setRf({ ...rf, note: e.target.value })} placeholder="مثال: نقص في المخزون" />
          </Field>
        </div>
        <div className="space-y-2 mt-2">
          {rf.items.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-6">
                <select className="field" value={line.ingredient_id}
                  onChange={(e) => setRf({ ...rf, items: rf.items.map((l, i) => (i === idx ? { ...l, ingredient_id: e.target.value } : l)) })}>
                  <option value="">اختر المادة</option>
                  {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <input className="field num" placeholder="كمية" value={line.qty} inputMode="decimal"
                  onChange={(e) => setRf({ ...rf, items: rf.items.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)) })} />
              </div>
              <div className="col-span-3">
                <input className="field num" placeholder="سعر تقديري" value={line.unit_cost} inputMode="decimal"
                  onChange={(e) => setRf({ ...rf, items: rf.items.map((l, i) => (i === idx ? { ...l, unit_cost: e.target.value } : l)) })} />
              </div>
              <button className="col-span-1 grid place-items-center h-10 rounded-xl text-ink-400 hover:text-rose-600"
                onClick={() => setRf({ ...rf, items: rf.items.filter((_, i) => i !== idx) })}>
                <Icon name="trash" className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-2" onClick={() => setRf({ ...rf, items: [...rf.items, { ingredient_id: '', qty: '', unit_cost: '' }] })}>
          <Icon name="plus" className="w-4 h-4" /> إضافة مادة
        </button>
        <button className="btn-primary w-full mt-3" disabled={busy} onClick={saveRequest}>إرسال للاعتماد</button>
      </Modal>

      <Modal open={newInvoice} onClose={() => setNewInvoice(false)} title="فاتورة مورد" wide>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="المورد">
            <select className="field" value={inf.supplier_id} onChange={(e) => setInf({ ...inf, supplier_id: e.target.value })}>
              <option value="">اختر</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="رقم الفاتورة">
            <input className="field" value={inf.number} onChange={(e) => setInf({ ...inf, number: e.target.value })} placeholder="INV-1001" />
          </Field>
          <Field label="المبلغ">
            <input className="field num" inputMode="decimal" value={inf.total} onChange={(e) => setInf({ ...inf, total: e.target.value })} />
          </Field>
          <Field label="تاريخ الاستحقاق">
            <input className="field" type="date" value={inf.due_on} onChange={(e) => setInf({ ...inf, due_on: e.target.value })} />
          </Field>
          <Field label="أمر الشراء (اختياري)">
            <select className="field" value={inf.purchase_order_id} onChange={(e) => setInf({ ...inf, purchase_order_id: e.target.value })}>
              <option value="">بدون</option>
              {purchases.map((p) => <option key={p.id} value={p.id}>{p.code || '#' + p.id}</option>)}
            </select>
          </Field>
        </div>
        <button className="btn-primary w-full mt-3" disabled={busy} onClick={saveInvoice}>حفظ الفاتورة</button>
      </Modal>

      <Modal open={!!paying} onClose={() => setPaying(null)} title={`دفعة على ${paying?.number || ''}`}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="المبلغ">
            <input className="field num" inputMode="decimal" value={payf.amount} onChange={(e) => setPayf({ ...payf, amount: e.target.value })} />
          </Field>
          <Field label="طريقة الدفع">
            <select className="field" value={payf.method} onChange={(e) => setPayf({ ...payf, method: e.target.value })}>
              <option value="cash">نقدي</option>
              <option value="bank">تحويل بنكي</option>
              <option value="card">بطاقة</option>
              <option value="cheque">شيك</option>
              <option value="wallet">محفظة</option>
            </select>
          </Field>
          <Field label="مرجع">
            <input className="field" value={payf.reference} onChange={(e) => setPayf({ ...payf, reference: e.target.value })} />
          </Field>
        </div>
        <button className="btn-primary w-full mt-3" disabled={busy} onClick={addPayment}>تسجيل الدفعة</button>
      </Modal>
    </div>
  );
}
