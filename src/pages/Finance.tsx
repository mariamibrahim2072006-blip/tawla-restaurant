import { useEffect, useMemo, useState } from 'react';
import { Card, SectionTitle, Stat, Modal, Field, Empty, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, todayISO, arDate } from '../lib/format';
import Icon from '../components/Icon';

type Tab = 'overview' | 'pnl' | 'balance' | 'trial' | 'cashflow' | 'closing' | 'journal' | 'expenses' | 'refunds' | 'arap' | 'accounts';

const TABS: { key: Tab; label: string; perm?: string }[] = [
  { key: 'overview', label: 'نظرة عامة' },
  { key: 'pnl', label: 'قائمة الدخل' },
  { key: 'balance', label: 'الميزانية العمومية' },
  { key: 'trial', label: 'ميزان المراجعة' },
  { key: 'cashflow', label: 'التدفق النقدي' },
  { key: 'closing', label: 'الإغلاق اليومي' },
  { key: 'journal', label: 'القيود اليومية' },
  { key: 'expenses', label: 'المصروفات' },
  { key: 'refunds', label: 'المرتجعات والمدفوعات' },
  { key: 'arap', label: 'العملاء والموردين' },
  { key: 'accounts', label: 'دليل الحسابات' },
];

type Summary = { from: string; to: string; cash: number; revenue: number; orders: number; expenses: number; entries: number };
type Line = { code: string; name: string; amount: number };
type Pnl = { revenue: Line[]; expenses: Line[]; revenue_total: number; cogs: number; expenses_total: number; gross_profit: number; net_profit: number; margin: number };
type Bs = { assets: Line[]; liabilities: Line[]; equity: Line[]; profit: number; asset_total: number; liability_total: number; equity_total: number; balanced: boolean };
type TbRow = { code: string; name: string; kind: string; debit: string; credit: string; balance: number };
type Account = { code: string; name: string; kind: string; is_cash: boolean; is_contra: boolean; debit: string; credit: string; balance: number };
type JLine = { id: number; account_code: string; account_name: string; debit: string; credit: string; description?: string };
type JEntry = { id: number; code?: string; entry_date: string; memo?: string; source: string; ref_type?: string; ref_id?: number; total: string; lines: JLine[] };
type Expense = { id: number; category: string; amount: string; note?: string; spent_at: string; method?: string; account_code?: string; account_name?: string; branch_name?: string };
type Cat = { id: number; name: string; account_code: string; used: number };
type Ar = { orders: { id: number; code: string; customer_name?: string; customer_phone?: string; total: string; status: string; created_at: string; items: number }[]; total: string };
type ClosingNumbers = { cash_sales: number; card_sales: number; wallet_sales: number; orders_count: number; cash_in: number; cash_out: number; cash_refunds: number };
type Closing = { id: number; business_date: string; opening_float: string; expected_cash: string; counted_cash: string; difference: number; notes?: string; closed_by_name?: string; closed_at: string; journal_entry_id?: number };
type ClosingRes = { date: string; numbers: ClosingNumbers; opening_float: number; expected_cash: number; closing: Closing | null };
type Refund = { id: number; order_id: number; code?: string; customer_name?: string; amount: string; reason?: string; method?: string; created_at: string; created_by_name?: string };
type Payment = { id: number; order_id: number; code?: string; method: string; amount: string; refunded: string; status: string; created_at: string };
type Cf = { rows: { day: string; source: string; inn: string; out: string }[]; totals: { inn: number; out: number; net: number } };
type Ap = { invoices: { id: number; number?: string; supplier?: string; total: string; paid: string; remaining: number; due_on?: string; status: string }[]; total: number };

const KIND: Record<string, string> = { asset: 'أصول', liability: 'التزامات', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' };
const PAYMENT_LABEL: Record<string, string> = { cash: 'نقدي', card: 'بطاقة', wallet: 'محفظة' };
const SOURCE: Record<string, string> = { sale: 'مبيعات', purchase: 'مشتريات', payment: 'سداد موردين', payroll: 'رواتب', expense: 'مصروف', manual: 'يدوي' };

export default function Finance() {
  const { currency, data } = useStore();
  const { push } = useToast();
  const canWrite = (data?.me?.permissions || []).includes('finance.write');
  const [tab, setTab] = useState<Tab>('overview');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    const pad = (x: number) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [to, setTo] = useState(todayISO());
  const [busy, setBusy] = useState(false);

  const [summary, setSummary] = useState<Summary | null>(null);
  const [pnl, setPnl] = useState<Pnl | null>(null);
  const [bs, setBs] = useState<Bs | null>(null);
  const [tb, setTb] = useState<{ rows: TbRow[]; totals: { debit: number; credit: number } } | null>(null);
  const [journal, setJournal] = useState<JEntry[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expTotal, setExpTotal] = useState('0');
  const [cats, setCats] = useState<Cat[]>([]);
  const [ar, setAr] = useState<Ar | null>(null);
  const [ap, setAp] = useState<Ap | null>(null);
  const [cf, setCf] = useState<Cf | null>(null);
  const [closing, setClosing] = useState<ClosingRes | null>(null);
  const [counted, setCounted] = useState('');
  const [float, setFloat] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [refundTotal, setRefundTotal] = useState('0');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [byMethod, setByMethod] = useState<Record<string, number>>({});
  const [refForm, setRefForm] = useState(false);
  const [refDraft, setRefDraft] = useState({ order_code: '', amount: '', reason: '', method: 'cash' });
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [openEntry, setOpenEntry] = useState<JEntry | null>(null);
  const [expForm, setExpForm] = useState(false);
  const [draft, setDraft] = useState({ category: 'أخرى', amount: '', note: '', spent_at: todayISO(), method: 'cash' });

  const range = `from=${from}&to=${to}`;

  const loadOverview = async () => {
    try {
      const [s, p, b] = await Promise.all([
        api<Summary>(`/finance/summary?${range}`),
        api<Pnl>(`/finance/pnl?${range}`),
        api<{ rows: TbRow[]; totals: { debit: number; credit: number } }>(`/finance/trial-balance?${range}`),
      ]);
      setSummary(s);
      setPnl(p);
      setTb(b);
    } catch (e: any) { push(e.message, 'err'); }
  };

  const loadTab = async (t: Tab) => {
    setBusy(true);
    try {
      if (t === 'overview') await loadOverview();
      if (t === 'pnl') setPnl(await api<Pnl>(`/finance/pnl?${range}`));
      if (t === 'balance') setBs(await api<Bs>(`/finance/balance-sheet?as_of=${to}`));
      if (t === 'trial') setTb(await api<{ rows: TbRow[]; totals: { debit: number; credit: number } }>(`/finance/trial-balance?${range}`));
      if (t === 'cashflow') setCf(await api<Cf>(`/finance/cash-flow?${range}`));
      if (t === 'closing') {
        let c = await api<ClosingRes>(`/finance/daily-closing?date=${to}`);
        if (!c.closing && c.numbers.orders_count === 0) {
          // Before midnight there is nothing to close yet; show the last business day instead.
          const d = new Date(`${to}T12:00:00`);
          d.setDate(d.getDate() - 1);
          const pad = (x: number) => String(x).padStart(2, '0');
          const prev = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
          c = await api<ClosingRes>(`/finance/daily-closing?date=${prev}`);
          // Move the whole screen to the day being closed, so the totals and the form agree.
          if (c.numbers.orders_count > 0) { setTo(prev); return; }
        }
        setClosing(c);
        setFloat(String(c.closing?.opening_float ?? c.opening_float ?? ''));
        setCounted(String(c.closing?.counted_cash ?? ''));
        setCloseNote(c.closing?.notes || '');
      }
      if (t === 'refunds') {
        const [r, p] = await Promise.all([
          api<{ refunds: Refund[]; total: string }>(`/finance/refunds?${range}`),
          api<{ payments: Payment[]; by_method: Record<string, number> }>(`/finance/payments?${range}`),
        ]);
        setRefunds(r.refunds);
        setRefundTotal(r.total);
        setPayments(p.payments);
        setByMethod(p.by_method || {});
      }
      if (t === 'journal') setJournal((await api<{ entries: JEntry[] }>(`/finance/journal?${range}&limit=200`)).entries);
      if (t === 'expenses') {
        const [r, c] = await Promise.all([
          api<{ expenses: Expense[]; total: string }>(`/finance/expenses?${range}`),
          api<{ categories: Cat[] }>('/finance/expense-categories'),
        ]);
        setExpenses(r.expenses);
        setExpTotal(r.total);
        setCats(c.categories);
      }
      if (t === 'arap') {
        const [a, b] = await Promise.all([api<Ar>('/finance/receivable'), api<Ap>('/finance/payable')]);
        setAr(a);
        setAp(b);
      }
      if (t === 'accounts') setAccounts((await api<{ accounts: Account[] }>('/finance/accounts')).accounts);
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  useEffect(() => { loadTab(tab); }, [tab, from, to]);

  const postAll = async () => {
    setBusy(true);
    try {
      const r = await api<{ posted: Record<string, number> }>('/finance/post-all', { method: 'POST', body: { from, to } });
      const p = r.posted;
      push(`تم ترحيل ${p.sales} عملية بيع و${p.purchases} شراء و${p.expenses} مصروف`, 'ok');
      await loadTab(tab);
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addExpense = async () => {
    const amount = Number(draft.amount);
    if (!amount || amount <= 0) return push('اكتب المبلغ', 'err');
    setBusy(true);
    try {
      await api('/finance/expenses', { method: 'POST', body: { ...draft, amount } });
      push('تم تسجيل المصروف وترحيله', 'ok');
      setExpForm(false);
      setDraft({ category: 'أخرى', amount: '', note: '', spent_at: todayISO(), method: 'cash' });
      await loadTab('expenses');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const saveClosing = async () => {
    if (counted === '') return push('اكتب المبلغ المعدود في الدرج', 'err');
    setBusy(true);
    try {
      const r = await api<{ expected_cash: number; difference: number }>('/finance/daily-closing', {
        method: 'POST', body: { date: closing?.date || to, opening_float: Number(float || 0), counted_cash: Number(counted), notes: closeNote },
      });
      push(Math.abs(r.difference) < 0.01 ? 'تم إغلاق اليوم، الصندوق مطابق' : `تم إغلاق اليوم، الفرق ${money(r.difference, currency)}`, 'ok');
      await loadTab('closing');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addRefund = async () => {
    if (!refDraft.order_code.trim()) return push('اكتب كود الطلب', 'err');
    const amount = Number(refDraft.amount);
    if (!amount || amount <= 0) return push('اكتب المبلغ', 'err');
    setBusy(true);
    try {
      await api('/finance/refunds', { method: 'POST', body: { ...refDraft, amount } });
      push('تم تسجيل المرتجع وترحيله', 'ok');
      setRefForm(false);
      setRefDraft({ order_code: '', amount: '', reason: '', method: 'cash' });
      await loadTab('refunds');
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const totals = useMemo(() => {
    const debit = Number(tb?.totals.debit || 0);
    const credit = Number(tb?.totals.credit || 0);
    return { debit, credit, diff: Math.round((debit - credit) * 100) / 100 };
  }, [tb]);

  const bar = (v: number, max: number) => Math.max(2, Math.round((Math.abs(v) / (max || 1)) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-2xl bg-ink-50 p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-2 rounded-xl text-[12px] font-bold transition ${tab === t.key ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-400 hover:text-ink-700'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="field w-auto num" />
        <span className="text-ink-300 text-xs">إلى</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="field w-auto num" />
        {canWrite && (
          <button onClick={postAll} disabled={busy} className="btn-primary">
            <Icon name="sparkle" className="w-4 h-4" /> ترحيل تلقائي للقيود
          </button>
        )}
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="النقدية المتاحة" value={money(summary?.cash || 0, currency)} icon="cash" tone="dark" hint="الصندوق + البنك" />
            <Stat label="إيرادات الفترة" value={money(summary?.revenue || 0, currency)} icon="reports" hint={`${summary?.orders || 0} طلب مدفوع`} />
            <Stat label="المصروفات" value={money(summary?.expenses || 0, currency)} icon="box" tone="warn" hint="مصروفات مسجلة" />
            <Stat label="صافي الربح" value={money(pnl?.net_profit || 0, currency)} icon="sparkle" tone={(pnl?.net_profit || 0) >= 0 ? 'good' : 'warn'} hint={`هامش ${pnl?.margin || 0}%`} />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="قائمة الدخل المختصرة" sub={`${arDate(summary?.from)} — ${arDate(summary?.to)}`} />
              <div className="space-y-2 text-sm">
                {[
                  ['إيرادات المبيعات', pnl?.revenue_total || 0, 'text-emerald-700'],
                  ['تكلفة المبيعات (مواد)', -(pnl?.cogs || 0), 'text-ink-600'],
                  ['الربح الإجمالي', pnl?.gross_profit || 0, 'text-ink-900'],
                  ['مصروفات تشغيلية', -(pnl?.expenses_total || 0), 'text-ink-600'],
                ].map(([label, v, cls]) => (
                  <div key={String(label)} className="flex items-center justify-between border-b border-ink-100 pb-2">
                    <span className="text-ink-500">{label}</span>
                    <span className={`num font-extrabold ${cls}`}>{money(Number(v), currency)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1">
                  <span className="font-extrabold text-ink-900">صافي الربح</span>
                  <span className={`num font-extrabold ${(pnl?.net_profit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{money(pnl?.net_profit || 0, currency)}</span>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle title="حالة الدفاتر" sub="القيود المرحّلة وميزان المراجعة" />
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-ink-50 p-3 text-center">
                  <div className="text-[11px] text-ink-400 font-semibold">قيود الفترة</div>
                  <div className="num text-xl font-extrabold text-ink-900">{summary?.entries || 0}</div>
                </div>
                <div className="rounded-xl bg-ink-50 p-3 text-center">
                  <div className="text-[11px] text-ink-400 font-semibold">مدين</div>
                  <div className="num text-xl font-extrabold text-ink-900">{money(totals.debit, currency)}</div>
                </div>
                <div className="rounded-xl bg-ink-50 p-3 text-center">
                  <div className="text-[11px] text-ink-400 font-semibold">دائن</div>
                  <div className="num text-xl font-extrabold text-ink-900">{money(totals.credit, currency)}</div>
                </div>
              </div>
              <p className="text-[11px] text-ink-400 mt-3 leading-relaxed">
                كل عملية بيع أو شراء أو سداد أو راتب أو مصروف تُرحَّل كقيد مزدوج متوازن، وترحيل نفس العملية مرتين لا يكرر القيد.
              </p>
            </Card>
          </div>
        </>
      )}

      {tab === 'pnl' && pnl && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <SectionTitle title="الإيرادات" sub={`إجمالي ${money(pnl.revenue_total, currency)}`} />
            {pnl.revenue.length === 0 ? <Empty text="لا توجد إيرادات مرحّلة في الفترة" /> : (
              <div className="space-y-2">
                {pnl.revenue.map((r) => (
                  <div key={r.code} className="flex items-center gap-3">
                    <span className="text-xs text-ink-400 num w-10">{r.code}</span>
                    <span className="text-sm flex-1 truncate">{r.name}</span>
                    <div className="w-24 h-2 rounded-full bg-ink-100 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${bar(r.amount, pnl.revenue_total)}%` }} />
                    </div>
                    <span className="num text-sm font-bold w-24 text-left">{money(r.amount, currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-5">
            <SectionTitle title="المصروفات وتكلفة المبيعات" sub={`إجمالي ${money(pnl.expenses_total + pnl.cogs, currency)}`} />
            {pnl.expenses.length === 0 ? <Empty text="لا توجد مصروفات مرحّلة" /> : (
              <div className="space-y-2">
                {pnl.expenses.map((r) => (
                  <div key={r.code} className="flex items-center gap-3">
                    <span className="text-xs text-ink-400 num w-10">{r.code}</span>
                    <span className="text-sm flex-1 truncate">{r.name}</span>
                    <div className="w-24 h-2 rounded-full bg-ink-100 overflow-hidden">
                      <div className="h-full bg-ember-500" style={{ width: `${bar(r.amount, pnl.expenses_total + pnl.cogs)}%` }} />
                    </div>
                    <span className="num text-sm font-bold w-24 text-left">{money(r.amount, currency)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 pt-3 border-t border-ink-100 flex items-center justify-between text-sm">
              <span className="font-bold">صافي الربح · هامش {pnl.margin}%</span>
              <span className={`num font-extrabold ${pnl.net_profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{money(pnl.net_profit, currency)}</span>
            </div>
          </Card>
        </div>
      )}

      {tab === 'balance' && bs && (
        <>
          <div className="flex items-center gap-2">
            <span className={`chip ${bs.balanced ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}>
              {bs.balanced ? 'الميزانية متوازنة' : 'الميزانية غير متوازنة'}
            </span>
            <span className="text-[11px] text-ink-400">حتى {arDate(to)}</span>
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <SectionTitle title="الأصول" sub={`الإجمالي ${money(bs.asset_total, currency)}`} />
              {bs.assets.map((r) => (
                <div key={r.code} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span className="text-ink-500">{r.name}</span>
                  <span className="num font-bold">{money(r.amount, currency)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 text-sm font-extrabold">
                <span>إجمالي الأصول</span>
                <span className="num">{money(bs.asset_total, currency)}</span>
              </div>
            </Card>
            <Card className="p-5">
              <SectionTitle title="الالتزامات وحقوق الملكية" sub={`الإجمالي ${money(bs.liability_total + bs.equity_total, currency)}`} />
              {bs.liabilities.map((r) => (
                <div key={r.code} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span className="text-ink-500">{r.name}</span>
                  <span className="num font-bold">{money(r.amount, currency)}</span>
                </div>
              ))}
              <div className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                <span className="text-ink-500">أرباح الفترة المرحّلة</span>
                <span className="num font-bold">{money(bs.profit, currency)}</span>
              </div>
              {bs.equity.map((r) => (
                <div key={r.code} className="flex justify-between py-1.5 border-b border-ink-100 text-sm">
                  <span className="text-ink-500">{r.name}</span>
                  <span className="num font-bold">{money(r.amount, currency)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 text-sm font-extrabold">
                <span>إجمالي الالتزامات وحقوق الملكية</span>
                <span className="num">{money(bs.liability_total + bs.equity_total, currency)}</span>
              </div>
            </Card>
          </div>
        </>
      )}

      {tab === 'trial' && tb && (
        <Card className="p-0 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-ink-100">
            <SectionTitle title="ميزان المراجعة" sub={`${tb.rows.length} حساب · فرق ${money(totals.diff, currency)}`} />
            <span className={`chip ${Math.abs(totals.diff) < 0.05 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}>
              {Math.abs(totals.diff) < 0.05 ? 'متوازن' : 'غير متوازن'}
            </span>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-ink-50 text-ink-400 text-[11px]">
              <tr>
                <th className="text-right p-3 font-semibold">الكود</th>
                <th className="text-right p-3 font-semibold">الحساب</th>
                <th className="text-right p-3 font-semibold">النوع</th>
                <th className="text-left p-3 font-semibold">مدين</th>
                <th className="text-left p-3 font-semibold">دائن</th>
                <th className="text-left p-3 font-semibold">الرصيد</th>
              </tr>
            </thead>
            <tbody>
              {tb.rows.map((r) => (
                <tr key={r.code} className="border-t border-ink-100">
                  <td className="p-3 num text-ink-400">{r.code}</td>
                  <td className="p-3 font-semibold">{r.name}</td>
                  <td className="p-3 text-ink-400 text-xs">{KIND[r.kind] || r.kind}</td>
                  <td className="p-3 text-left num">{money(r.debit, currency)}</td>
                  <td className="p-3 text-left num">{money(r.credit, currency)}</td>
                  <td className={`p-3 text-left num font-bold ${r.balance >= 0 ? '' : 'text-rose-600'}`}>{money(r.balance, currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-ink-50 font-extrabold">
              <tr>
                <td className="p-3" colSpan={3}>الإجمالي</td>
                <td className="p-3 text-left num">{money(totals.debit, currency)}</td>
                <td className="p-3 text-left num">{money(totals.credit, currency)}</td>
                <td className="p-3" />
              </tr>
            </tfoot>
          </table>
        </Card>
      )}

      {tab === 'cashflow' && cf && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="داخل" value={money(cf.totals.inn, currency)} icon="cash" tone="good" />
            <Stat label="خارج" value={money(cf.totals.out, currency)} icon="box" tone="warn" />
            <Stat label="الصافي" value={money(cf.totals.net, currency)} icon="sparkle" tone="dark" />
          </div>
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100">
              <SectionTitle title="التدفق النقدي" sub="حركة الصندوق والبنك حسب اليوم والمصدر" />
            </div>
            {cf.rows.length === 0 ? <Empty text="لا حركة نقدية في الفترة" /> : (
              <table className="w-full text-sm">
                <thead className="bg-ink-50 text-ink-400 text-[11px]">
                  <tr>
                    <th className="text-right p-3 font-semibold">اليوم</th>
                    <th className="text-right p-3 font-semibold">المصدر</th>
                    <th className="text-left p-3 font-semibold">داخل</th>
                    <th className="text-left p-3 font-semibold">خارج</th>
                    <th className="text-left p-3 font-semibold">الصافي</th>
                  </tr>
                </thead>
                <tbody>
                  {cf.rows.map((r, i) => (
                    <tr key={`${r.day}-${r.source}-${i}`} className="border-t border-ink-100">
                      <td className="p-3 text-ink-500">{arDate(r.day)}</td>
                      <td className="p-3 font-semibold">{SOURCE[r.source] || r.source}</td>
                      <td className="p-3 text-left num text-emerald-700">{Number(r.inn) ? money(r.inn, currency) : '—'}</td>
                      <td className="p-3 text-left num text-rose-600">{Number(r.out) ? money(r.out, currency) : '—'}</td>
                      <td className="p-3 text-left num font-bold">{money(Number(r.inn) - Number(r.out), currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}

      {tab === 'closing' && closing && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="مبيعات نقدية" value={money(closing.numbers.cash_sales, currency)} icon="cash" hint={`${closing.numbers.orders_count} طلب مدفوع`} />
            <Stat label="بطاقة ومحفظة" value={money(closing.numbers.card_sales + closing.numbers.wallet_sales, currency)} icon="card" hint="لا تدخل الدرج" />
            <Stat label="خارج من الصندوق" value={money(closing.numbers.cash_out, currency)} icon="box" tone="warn" hint="مدفوعات ومصروفات نقدية" />
            <Stat label="المتوقع في الدرج" value={money(closing.expected_cash, currency)} icon="sparkle" tone="dark" hint={`رصيد بداية ${money(float || 0, currency)}`} />
          </div>
          <Card className="p-5">
            <SectionTitle title={`إغلاق يوم ${arDate(closing.date)}`} sub="عدّ الدرج واكتب المبلغ الفعلي؛ الفرق يُرحَّل على حساب الفروق النقدية" />
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="رصيد بداية اليوم (الفكة)">
                <input type="number" value={float} onChange={(e) => setFloat(e.target.value)} className="field num" placeholder="0" />
              </Field>
              <Field label="المعدود فعلياً في الدرج">
                <input type="number" value={counted} onChange={(e) => setCounted(e.target.value)} className="field num" placeholder="0" />
              </Field>
              <Field label="الفرق">
                <div className={`field num font-extrabold ${Math.abs(Number(counted || 0) - closing.expected_cash) < 0.01 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {counted === '' ? '—' : money(Number(counted) - closing.expected_cash, currency)}
                </div>
              </Field>
            </div>
            <div className="mt-3">
              <Field label="ملاحظات">
                <input value={closeNote} onChange={(e) => setCloseNote(e.target.value)} className="field" placeholder="مثال: عجز ٣٣ ج بسبب فكة ناقصة" />
              </Field>
            </div>
            <div className="flex gap-2 mt-3">
              {canWrite && <button onClick={saveClosing} disabled={busy} className="btn-primary">إغلاق اليوم وترحيل الفرق</button>}
              {closing.closing && (
                <span className="chip bg-emerald-100 text-emerald-700 self-center">
                  مُغلق · فرق {money(closing.closing.difference, currency)}{closing.closing.journal_entry_id ? ` · قيد #${closing.closing.journal_entry_id}` : ''}
                </span>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-ink-100 grid sm:grid-cols-3 gap-3 text-[12px] text-ink-500">
              <div>داخل الصندوق اليوم: <b className="num">{money(closing.numbers.cash_in, currency)}</b></div>
              <div>خارج الصندوق اليوم: <b className="num">{money(closing.numbers.cash_out, currency)}</b></div>
              <div>مرتجعات نقدية: <b className="num">{money(closing.numbers.cash_refunds, currency)}</b></div>
            </div>
          </Card>
        </>
      )}

      {tab === 'refunds' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="المرتجعات" value={money(refundTotal, currency)} icon="minus" tone="warn" hint={`${refunds.length} مرتجع`} />
            {['cash', 'card', 'wallet'].map((m) => (
              <Stat key={m} label={`محصّل ${m === 'cash' ? 'نقدي' : m === 'card' ? 'بطاقة' : 'محفظة'}`} value={money(byMethod[m] || 0, currency)} icon={m === 'cash' ? 'cash' : 'card'} hint="صافي بعد المرتجعات" />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1" />
            {canWrite && <button onClick={() => setRefForm(true)} className="btn-primary"><Icon name="minus" className="w-4 h-4" /> مرتجع جديد</button>}
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-ink-100">
                <SectionTitle title="المرتجعات" sub={`${refunds.length} مرتجع في الفترة`} />
              </div>
              {refunds.length === 0 ? <Empty text="لا مرتجعات في هذه الفترة" /> : (
                <div className="max-h-[400px] overflow-auto scroll-thin">
                  {refunds.map((r) => (
                    <div key={r.id} className="flex items-center gap-3 p-3 border-b border-ink-100">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold truncate">{r.code || `طلب ${r.order_id}`} · {r.customer_name || 'عميل'}</div>
                        <div className="text-[11px] text-ink-400">{r.reason || 'بدون سبب'} · {arDate(r.created_at)}</div>
                      </div>
                      <span className="num text-sm font-extrabold text-rose-600">{money(r.amount, currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-ink-100">
                <SectionTitle title="المدفوعات" sub={`${payments.length} عملية دفع مسجلة`} />
              </div>
              {payments.length === 0 ? <Empty text="لا مدفوعات مسجلة في هذه الفترة" /> : (
                <div className="max-h-[400px] overflow-auto scroll-thin">
                  {payments.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-3 border-b border-ink-100">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold truncate">{p.code || `طلب ${p.order_id}`}</div>
                        <div className="text-[11px] text-ink-400">{PAYMENT_LABEL[p.method] || p.method} · {arDate(p.created_at)}{Number(p.refunded) ? ` · مرتجع ${money(p.refunded, currency)}` : ''}</div>
                      </div>
                      <span className="num text-sm font-extrabold">{money(Number(p.amount) - Number(p.refunded), currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {tab === 'journal' && (
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100">
            <SectionTitle title="القيود اليومية" sub={`${journal.length} قيد في الفترة المحددة`} />
          </div>
          {journal.length === 0 ? <Empty text="لا توجد قيود في هذه الفترة" /> : (
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-400 text-[11px]">
                <tr>
                  <th className="text-right p-3 font-semibold">القيد</th>
                  <th className="text-right p-3 font-semibold">التاريخ</th>
                  <th className="text-right p-3 font-semibold">البيان</th>
                  <th className="text-right p-3 font-semibold">المصدر</th>
                  <th className="text-left p-3 font-semibold">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {journal.map((e) => (
                  <tr key={e.id} className="border-t border-ink-100 hover:bg-ink-50 cursor-pointer" onClick={() => setOpenEntry(e)}>
                    <td className="p-3 num font-semibold">{e.code || e.id}</td>
                    <td className="p-3 text-ink-500">{arDate(e.entry_date)}</td>
                    <td className="p-3">{e.memo || '—'}</td>
                    <td className="p-3"><span className="chip bg-ink-100 text-ink-600">{SOURCE[e.source] || e.source}</span></td>
                    <td className="p-3 text-left num font-bold">{money(e.total, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'expenses' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Stat label="مصروفات الفترة" value={money(expTotal, currency)} icon="box" tone="warn" hint={`${expenses.length} مصروف`} />
            <div className="flex-1" />
            {canWrite && <button onClick={() => setExpForm(true)} className="btn-primary"><Icon name="plus" className="w-4 h-4" /> مصروف جديد</button>}
          </div>
          <Card className="p-0 overflow-hidden">
            {expenses.length === 0 ? <Empty text="لا توجد مصروفات في هذه الفترة" /> : (
              <table className="w-full text-sm">
                <thead className="bg-ink-50 text-ink-400 text-[11px]">
                  <tr>
                    <th className="text-right p-3 font-semibold">التاريخ</th>
                    <th className="text-right p-3 font-semibold">التصنيف</th>
                    <th className="text-right p-3 font-semibold">الحساب</th>
                    <th className="text-right p-3 font-semibold">البيان</th>
                    <th className="text-right p-3 font-semibold">الدفع</th>
                    <th className="text-left p-3 font-semibold">المبلغ</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((e) => (
                    <tr key={e.id} className="border-t border-ink-100">
                      <td className="p-3 text-ink-500">{arDate(e.spent_at)}</td>
                      <td className="p-3 font-semibold">{e.category}</td>
                      <td className="p-3 text-ink-400 text-xs">{e.account_name || e.account_code || '—'}</td>
                      <td className="p-3 text-ink-500">{e.note || '—'}</td>
                      <td className="p-3 text-ink-400 text-xs">{e.method === 'bank' ? 'بنك' : 'نقدية'}</td>
                      <td className="p-3 text-left num font-bold">{money(e.amount, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <span key={c.id} className="chip bg-ink-50 text-ink-500">{c.name} · <span className="num">{c.account_code}</span></span>
            ))}
          </div>
        </>
      )}

      {tab === 'arap' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100">
              <SectionTitle title="مستحق على العملاء" sub={`${ar?.orders.length || 0} طلب · ${money(ar?.total || 0, currency)}`} />
            </div>
            {!ar?.orders.length ? <Empty text="لا توجد طلبات غير محصّلة" /> : (
              <div className="max-h-[420px] overflow-auto scroll-thin">
                {ar.orders.map((o) => (
                  <div key={o.id} className="flex items-center gap-3 p-3 border-b border-ink-100">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{o.customer_name || 'عميل نقدي'}</div>
                      <div className="text-[11px] text-ink-400 num">{o.code} · {arDate(o.created_at)}</div>
                    </div>
                    <span className="num text-sm font-extrabold">{money(o.total, currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100">
              <SectionTitle title="مستحق للموردين" sub={`${ap?.invoices.length || 0} فاتورة · ${money(ap?.total || 0, currency)}`} />
            </div>
            {!ap?.invoices.length ? <Empty text="لا توجد فواتير موردين مفتوحة" /> : (
              <div className="max-h-[420px] overflow-auto scroll-thin">
                {ap.invoices.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 p-3 border-b border-ink-100">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{i.supplier || 'مورد'} · {i.number || i.id}</div>
                      <div className="text-[11px] text-ink-400">استحقاق {arDate(i.due_on)} · مدفوع {money(i.paid, currency)}</div>
                    </div>
                    <span className="num text-sm font-extrabold text-rose-600">{money(i.remaining, currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'accounts' && (
        <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-ink-100">
            <SectionTitle title="دليل الحسابات" sub={`${accounts.length} حساب · قائمة مزدوجة`} />
          </div>
          <table className="w-full text-sm">
            <thead className="bg-ink-50 text-ink-400 text-[11px]">
              <tr>
                <th className="text-right p-3 font-semibold">الكود</th>
                <th className="text-right p-3 font-semibold">الحساب</th>
                <th className="text-right p-3 font-semibold">النوع</th>
                <th className="text-left p-3 font-semibold">مدين</th>
                <th className="text-left p-3 font-semibold">دائن</th>
                <th className="text-left p-3 font-semibold">الرصيد</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.code} className="border-t border-ink-100">
                  <td className="p-3 num text-ink-400">{a.code}</td>
                  <td className="p-3 font-semibold">
                    {a.name}
                    {a.is_cash && <span className="chip bg-sky-100 text-sky-700 mr-2">نقدية</span>}
                    {a.is_contra && <span className="chip bg-amber-100 text-amber-700 mr-2">مقابل</span>}
                  </td>
                  <td className="p-3 text-ink-400 text-xs">{KIND[a.kind] || a.kind}</td>
                  <td className="p-3 text-left num">{money(a.debit, currency)}</td>
                  <td className="p-3 text-left num">{money(a.credit, currency)}</td>
                  <td className="p-3 text-left num font-bold">{money(a.balance, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={!!openEntry} onClose={() => setOpenEntry(null)} title={`قيد ${openEntry?.code || openEntry?.id || ''}`} wide>
        {openEntry && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3 text-[12px] text-ink-500">
              <span>التاريخ: <b className="num">{openEntry.entry_date?.slice(0, 10)}</b></span>
              <span>المصدر: <b>{SOURCE[openEntry.source] || openEntry.source}</b></span>
              <span>البيان: <b>{openEntry.memo || '—'}</b></span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-400 text-[11px]">
                <tr>
                  <th className="text-right p-2 font-semibold">الحساب</th>
                  <th className="text-left p-2 font-semibold">مدين</th>
                  <th className="text-left p-2 font-semibold">دائن</th>
                </tr>
              </thead>
              <tbody>
                {openEntry.lines?.map((l) => (
                  <tr key={l.id} className="border-t border-ink-100">
                    <td className="p-2">{l.account_name || l.account_code} <span className="text-ink-300 text-xs num">{l.account_code}</span></td>
                    <td className="p-2 text-left num">{Number(l.debit) ? money(l.debit, currency) : '—'}</td>
                    <td className="p-2 text-left num">{Number(l.credit) ? money(l.credit, currency) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <Modal open={refForm} onClose={() => setRefForm(false)} title="مرتجع جديد">
        <div className="space-y-3">
          <Field label="كود الطلب">
            <input value={refDraft.order_code} onChange={(e) => setRefDraft({ ...refDraft, order_code: e.target.value })} className="field num" placeholder="ORD-1105" />
          </Field>
          <Field label="المبلغ">
            <input type="number" inputMode="decimal" value={refDraft.amount} onChange={(e) => setRefDraft({ ...refDraft, amount: e.target.value })} className="field num" placeholder="0" />
          </Field>
          <Field label="السبب">
            <input value={refDraft.reason} onChange={(e) => setRefDraft({ ...refDraft, reason: e.target.value })} className="field" placeholder="مثال: طبق رجع" />
          </Field>
          <Field label="طريقة الرد">
            <select value={refDraft.method} onChange={(e) => setRefDraft({ ...refDraft, method: e.target.value })} className="field">
              <option value="cash">نقدية</option>
              <option value="card">بطاقة</option>
              <option value="wallet">محفظة</option>
            </select>
          </Field>
          <div className="flex gap-2 pt-1">
            <button onClick={addRefund} disabled={busy} className="btn-primary flex-1">حفظ وترحيل</button>
            <button onClick={() => setRefForm(false)} className="btn-ghost">إلغاء</button>
          </div>
        </div>
      </Modal>

      <Modal open={expForm} onClose={() => setExpForm(false)} title="مصروف جديد">
        <div className="space-y-3">
          <Field label="التصنيف">
            <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="field">
              {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              <option value="أخرى">أخرى</option>
            </select>
          </Field>
          <Field label="المبلغ">
            <input type="number" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} className="field num" placeholder="0" />
          </Field>
          <Field label="البيان">
            <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className="field" placeholder="مثال: فاتورة غاز" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="التاريخ">
              <input type="date" value={draft.spent_at} onChange={(e) => setDraft({ ...draft, spent_at: e.target.value })} className="field num" />
            </Field>
            <Field label="طريقة الدفع">
              <select value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value })} className="field">
                <option value="cash">نقدية</option>
                <option value="bank">بنك / محفظة</option>
              </select>
            </Field>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={addExpense} disabled={busy} className="btn-primary flex-1">حفظ وترحيل</button>
            <button onClick={() => setExpForm(false)} className="btn-ghost">إلغاء</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
