import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, Stat, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, EGP } from '../lib/format';

type Tier = { key: string; name_ar: string; min_points: number; earn_per_egp: number; redeem_rate: number; benefits: string | null };
type Account = {
  customer_id: number; name: string; phone: string | null; birthday: string | null;
  account_id: number; points: number; lifetime_points: number; tier: string;
  referral_code: string | null; joined_at: string | null; last_activity: string | null; orders: number;
};
type Summary = {
  members: number; points_outstanding: number; upgraded: number; referred: number; redemptions: number;
  expired: number; coupons: number; active_coupons: number; coupon_discount: number;
  gift_balance: number; gift_cards: number;
};
type Coupon = {
  id: number; code: string; kind: string; value: string; min_order: string; max_uses: number | null;
  used_count: number; per_customer: number; starts_at: string | null; ends_at: string | null;
  active: boolean; description: string | null; redemptions: number; discount_given: string;
};
type GiftCard = {
  id: number; code: string; initial_amount: string; balance: string; status: string;
  customer_name: string | null; created_at: string; expires_at: string | null; uses: number;
};
type Txn = { id: number; delta: number; kind: string; reason: string | null; note: string | null; order_code: string | null; created_at: string; balance_after: number | null };

const TABS = [
  ['members', 'الأعضاء'],
  ['coupons', 'القسائم'],
  ['gifts', 'بطاقات الهدايا'],
  ['referrals', 'الإحالات'],
] as const;

const TIER_STYLE: Record<string, string> = {
  bronze: 'bg-amber-100 text-amber-800',
  silver: 'bg-ink-100 text-ink-700',
  gold: 'bg-yellow-100 text-yellow-800',
  platinum: 'bg-violet-100 text-violet-800',
};
const TIER_LABEL: Record<string, string> = { bronze: 'برونزي', silver: 'فضي', gold: 'ذهبي', platinum: 'بلاتيني' };
const KIND_LABEL: Record<string, string> = {
  earn: 'كسب', redeem: 'استبدال', adjust: 'تعديل', expire: 'انتهاء', birthday: 'عيد ميلاد', referral: 'إحالة', signup: 'فتح حساب',
};

export default function Loyalty() {
  const { push } = useToast();
  const { currency } = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('members');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [gifts, setGifts] = useState<GiftCard[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [invited, setInvited] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [adjustPoints, setAdjustPoints] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [couponOpen, setCouponOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [form, setForm] = useState<any>({ kind: 'percent', value: '10', min_order: '0', max_uses: '', per_customer: '1', code: '', description: '', ends_at: '' });
  const [giftForm, setGiftForm] = useState<any>({ amount: '250', customer_id: '', note: '', expires_at: '' });
  const [claim, setClaim] = useState<any>({ customer_id: '', code: '' });

  const load = async () => {
    const [s, t, a, c, g, r] = await Promise.all([
      api<any>('/loyalty/summary'),
      api<any>('/loyalty/tiers'),
      api<any>(`/loyalty/accounts?q=${encodeURIComponent(q)}`),
      api<any>('/coupons'),
      api<any>('/gift-cards'),
      api<any>('/loyalty/referrals'),
    ]);
    setSummary(s.summary);
    setTiers(t.tiers);
    setAccounts(a.accounts);
    setCoupons(c.coupons);
    setGifts(g.gift_cards);
    setReferrals(r.referrals);
    setInvited(r.invited);
  };

  useEffect(() => { load().catch((e) => push(e.message, 'err')); }, []);
  useEffect(() => {
    const t = setTimeout(() => { api<any>(`/loyalty/accounts?q=${encodeURIComponent(q)}`).then((r) => setAccounts(r.accounts)).catch(() => {}); }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const openDetail = async (customerId: number) => {
    try {
      const d = await api<any>(`/loyalty/accounts/${customerId}`);
      setDetail(d);
      setAdjustPoints('');
      setAdjustNote('');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); await load(); } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const tierOf = useMemo(() => new Map(tiers.map((t) => [t.key, t])), [tiers]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="أعضاء الولاء" value={String(summary?.members ?? 0)} icon="sparkle" />
        <Stat label="نقاط مستحقة" value={String(summary?.points_outstanding ?? 0)} hint="قابلة للاستبدال" />
        <Stat label="ترقيات" value={String(summary?.upgraded ?? 0)} hint="فوق البرونزي" />
        <Stat label="قسائم فعّالة" value={String(summary?.active_coupons ?? 0)} hint={`${summary?.coupons ?? 0} إجمالاً`} />
        <Stat label="رصيد بطاقات الهدايا" value={money(summary?.gift_balance ?? 0, currency)} hint={`${summary?.gift_cards ?? 0} بطاقة`} />
        <Stat label="إحالات" value={String(summary?.referred ?? 0)} hint={`${summary?.redemptions ?? 0} استبدال`} />
      </div>

      <Card className="p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2 text-[13px] font-bold transition ${tab === key ? 'bg-ember-500 text-white' : 'text-ink-500 hover:bg-ink-50'}`}>
              {label}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'members' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="relative flex-1">
                <Icon name="search" className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3 text-ink-300" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الهاتف…" className="field pr-9" />
              </div>
              <button className="btn-outline" disabled={busy}
                onClick={() => run(async () => {
                  const r = await api<any>('/loyalty/birthday-run', { method: 'POST' });
                  push(r.count ? `تم منح هدايا عيد الميلاد لـ ${r.count} عميل` : 'لا يوجد عميل عيد ميلاده هذا الشهر');
                })}>
                هدايا عيد الميلاد
              </button>
              <button className="btn-outline" disabled={busy}
                onClick={() => run(async () => {
                  const r = await api<any>('/loyalty/expire-run', { method: 'POST' });
                  push(r.expired_points ? `تم إنهاء ${r.expired_points} نقطة قديمة` : 'لا توجد نقاط منتهية');
                })}>
                تطبيق انتهاء الصلاحية
              </button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
                <tr>
                  <th className="text-right px-4 py-2.5 font-bold">العميل</th>
                  <th className="text-right px-3 py-2.5 font-bold">المستوى</th>
                  <th className="text-right px-3 py-2.5 font-bold">النقاط</th>
                  <th className="text-right px-3 py-2.5 font-bold">مدى الحياة</th>
                  <th className="text-right px-3 py-2.5 font-bold">طلبات</th>
                  <th className="text-right px-3 py-2.5 font-bold">آخر حركة</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.customer_id} onClick={() => openDetail(a.customer_id)}
                    className="border-t border-ink-100 hover:bg-ink-50/60 cursor-pointer">
                    <td className="px-4 py-2.5">
                      <div className="font-bold">{a.name}</div>
                      <div className="text-[11px] text-ink-400 num">{a.phone || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TIER_STYLE[a.tier] || TIER_STYLE.bronze}`}>
                        {TIER_LABEL[a.tier] || a.tier}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 num font-extrabold">{a.points}</td>
                    <td className="px-3 py-2.5 num text-ink-500">{a.lifetime_points}</td>
                    <td className="px-3 py-2.5 num">{a.orders}</td>
                    <td className="px-3 py-2.5 text-[11px] text-ink-400">{a.last_activity ? new Date(a.last_activity).toLocaleDateString('ar-EG') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!accounts.length && <Empty text="لا يوجد عملاء بعد" icon="staff" />}
          </Card>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button className="btn-primary" onClick={() => setCouponOpen(true)}><Icon name="plus" className="w-4 h-4" /> قسيمة جديدة</button>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
                <tr>
                  <th className="text-right px-4 py-2.5 font-bold">الكود</th>
                  <th className="text-right px-3 py-2.5 font-bold">الخصم</th>
                  <th className="text-right px-3 py-2.5 font-bold">أقل مبلغ</th>
                  <th className="text-right px-3 py-2.5 font-bold">الاستخدام</th>
                  <th className="text-right px-3 py-2.5 font-bold">لكل عميل</th>
                  <th className="text-right px-3 py-2.5 font-bold">الحالة</th>
                  <th className="text-right px-3 py-2.5 font-bold"></th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-t border-ink-100">
                    <td className="px-4 py-2.5">
                      <div className="font-extrabold tracking-wider">{c.code}</div>
                      <div className="text-[11px] text-ink-400">{c.description || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5 font-bold">{c.kind === 'percent' ? `${Number(c.value)}%` : c.kind === 'fixed' ? money(c.value, currency) : 'توصيل مجاني'}</td>
                    <td className="px-3 py-2.5 num">{money(c.min_order, currency)}</td>
                    <td className="px-3 py-2.5 num">{c.used_count}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                    <td className="px-3 py-2.5 num">{c.per_customer}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100 text-ink-500'}`}>
                        {c.active ? 'مفعّل' : 'موقوف'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-left">
                      <button className="text-[11px] font-bold text-ink-500 hover:underline"
                        onClick={() => run(async () => {
                          await api(`/coupons/${c.id}`, { method: 'PATCH', body: { active: !c.active } });
                          push(c.active ? 'تم إيقاف الكود' : 'تم تفعيل الكود');
                        })}>
                        {c.active ? 'إيقاف' : 'تفعيل'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!coupons.length && <Empty text="لا توجد قسائم" icon="sparkle" />}
          </Card>
        </div>
      )}

      {tab === 'gifts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button className="btn-primary" onClick={() => setGiftOpen(true)}><Icon name="plus" className="w-4 h-4" /> إصدار بطاقة</button>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="bg-ink-50 text-ink-500 text-[11px] uppercase">
                <tr>
                  <th className="text-right px-4 py-2.5 font-bold">الكود</th>
                  <th className="text-right px-3 py-2.5 font-bold">القيمة</th>
                  <th className="text-right px-3 py-2.5 font-bold">الرصيد</th>
                  <th className="text-right px-3 py-2.5 font-bold">العميل</th>
                  <th className="text-right px-3 py-2.5 font-bold">الحالة</th>
                  <th className="text-right px-3 py-2.5 font-bold"></th>
                </tr>
              </thead>
              <tbody>
                {gifts.map((g) => (
                  <tr key={g.id} className="border-t border-ink-100">
                    <td className="px-4 py-2.5 font-extrabold tracking-wider">{g.code}</td>
                    <td className="px-3 py-2.5 num">{money(g.initial_amount, currency)}</td>
                    <td className="px-3 py-2.5 num font-extrabold">{money(g.balance, currency)}</td>
                    <td className="px-3 py-2.5">{g.customer_name || '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${g.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100 text-ink-500'}`}>
                        {g.status === 'active' ? 'فعّالة' : g.status === 'used' ? 'مستخدمة' : 'ملغاة'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-left">
                      {g.status === 'active' && (
                        <button className="text-[11px] font-bold text-rose-500 hover:underline"
                          onClick={() => run(async () => {
                            await api(`/gift-cards/${g.id}`, { method: 'PATCH', body: { status: 'void' } });
                            push('تم إلغاء البطاقة');
                          })}>
                          إلغاء
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!gifts.length && <Empty text="لا توجد بطاقات هدايا" icon="card" />}
          </Card>
        </div>
      )}

      {tab === 'referrals' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button className="btn-outline" onClick={() => setClaimOpen(true)}>تسجيل إحالة</button>
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-ink-100 font-extrabold text-[13px]">أكواد الإحالة</div>
              <table className="w-full text-[13px]">
                <tbody>
                  {referrals.map((r) => (
                    <tr key={r.id} className="border-t border-ink-100">
                      <td className="px-4 py-2.5">
                        <div className="font-bold">{r.name}</div>
                        <div className="text-[11px] text-ink-400 num">{r.phone || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 font-extrabold tracking-wider">{r.referral_code}</td>
                      <td className="px-3 py-2.5 num text-ink-500">{r.invited} مدعو</td>
                      <td className="px-3 py-2.5 num text-ink-500">{r.rewarded} مكافأة</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!referrals.length && <Empty text="لا توجد أكواد بعد" icon="sparkle" />}
            </Card>
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-ink-100 font-extrabold text-[13px]">الإحالات المسجّلة</div>
              <table className="w-full text-[13px]">
                <tbody>
                  {invited.map((r) => (
                    <tr key={r.id} className="border-t border-ink-100">
                      <td className="px-4 py-2.5">
                        <div className="font-bold">{r.invited}</div>
                        <div className="text-[11px] text-ink-400">من {r.referrer || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 num text-ink-500">{r.invited_orders} طلب</td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${r.invited_orders > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                          {r.invited_orders > 0 ? 'مؤهّلة' : 'بانتظار أول طلب'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!invited.length && <Empty text="لا توجد إحالات مسجّلة" icon="staff" />}
            </Card>
          </div>
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? `حساب ولاء — ${detail.customer.name}` : ''} wide>
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-bold">الرصيد</div>
                <div className="text-xl font-extrabold num">{detail.account.points}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-bold">مدى الحياة</div>
                <div className="text-xl font-extrabold num">{detail.account.lifetime_points}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-bold">المستوى</div>
                <div className="text-sm font-extrabold">{TIER_LABEL[detail.account.tier] || detail.account.tier}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-bold">قيمة النقطة</div>
                <div className="text-sm font-extrabold num">{Number(detail.tier?.redeem_rate || 0.05)} {currency}</div>
              </div>
            </div>

            {detail.next_tier && (
              <div className="rounded-2xl border border-dashed border-ink-200 p-3 text-[12px]">
                <div className="flex justify-between font-bold">
                  <span>التالي: {detail.next_tier.name_ar}</span>
                  <span className="num">{Math.max(0, Number(detail.next_tier.min_points) - Number(detail.account.lifetime_points))} نقطة</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-ink-100 overflow-hidden">
                  <div className="h-full bg-ember-500" style={{ width: `${Math.min(100, (Number(detail.account.lifetime_points) / Number(detail.next_tier.min_points)) * 100)}%` }} />
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-ink-100 p-3">
              <div className="font-extrabold text-[13px] mb-2">تعديل يدوي</div>
              <div className="grid grid-cols-[110px_1fr_auto] gap-2 items-end">
                <Field label="النقاط"><input className="field num" value={adjustPoints} onChange={(e) => setAdjustPoints(e.target.value)} placeholder="+50 أو -20" /></Field>
                <Field label="السبب"><input className="field" value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="مثال: تعويض عن طلب متأخر" /></Field>
                <button className="btn-outline" disabled={busy}
                  onClick={() => run(async () => {
                    await api(`/loyalty/accounts/${detail.customer.id}/adjust`, { method: 'POST', body: { points: Number(adjustPoints), note: adjustNote } });
                    push('تم تعديل النقاط');
                    const d = await api<any>(`/loyalty/accounts/${detail.customer.id}`);
                    setDetail(d);
                    setAdjustPoints(''); setAdjustNote('');
                  })}>
                  تنفيذ
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <div className="font-extrabold text-[13px] mb-2">سجل النقاط</div>
                <div className="space-y-1.5 max-h-64 overflow-auto scroll-thin">
                  {detail.history.map((t: Txn) => (
                    <div key={t.id} className="flex items-center justify-between rounded-xl border border-ink-100 px-3 py-2 text-[12px]">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{KIND_LABEL[t.kind] || t.kind} · {t.reason || '—'}</div>
                        <div className="text-[10px] text-ink-400">{new Date(t.created_at).toLocaleString('ar-EG')}{t.order_code ? ` · ${t.order_code}` : ''}{t.note ? ` · ${t.note}` : ''}</div>
                      </div>
                      <div className={`num font-extrabold ${t.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>{t.delta > 0 ? '+' : ''}{t.delta}</div>
                    </div>
                  ))}
                  {!detail.history.length && <Empty text="لا توجد حركات" icon="clock" />}
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="font-extrabold text-[13px] mb-2">قسائم استخدمها</div>
                  {detail.coupons.length ? detail.coupons.map((c: any) => (
                    <div key={c.id} className="flex justify-between text-[12px] py-1"><span className="font-bold">{c.code}</span><span className="num text-ink-500">{money(c.amount, currency)}</span></div>
                  )) : <p className="text-[12px] text-ink-400">لا يوجد</p>}
                </div>
                <div>
                  <div className="font-extrabold text-[13px] mb-2">بطاقات الهدايا</div>
                  {detail.gift_cards.length ? detail.gift_cards.map((g: any) => (
                    <div key={g.id} className="flex justify-between text-[12px] py-1"><span className="font-bold tracking-wider">{g.code}</span><span className="num text-ink-500">{money(g.balance, currency)}</span></div>
                  )) : <p className="text-[12px] text-ink-400">لا يوجد</p>}
                </div>
                <div>
                  <div className="font-extrabold text-[13px] mb-2">الإحالة</div>
                  <p className="text-[12px] text-ink-500">
                    كوده: <span className="font-extrabold tracking-wider">{detail.account.referral_code || '—'}</span>
                    {detail.referral?.referrer_name ? ` · أُحيل بواسطة ${detail.referral.referrer_name}` : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={couponOpen} onClose={() => setCouponOpen(false)} title="قسيمة جديدة">
        <div className="space-y-3">
          <Field label="الكود (اتركه فارغاً للتوليد)">
            <input className="field num" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="TW-XXXXXX" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="النوع">
              <select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="percent">نسبة %</option>
                <option value="fixed">مبلغ ثابت</option>
                <option value="free_delivery">توصيل مجاني</option>
              </select>
            </Field>
            <Field label="القيمة"><input className="field num" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
            <Field label="أقل مبلغ للطلب"><input className="field num" value={form.min_order} onChange={(e) => setForm({ ...form, min_order: e.target.value })} /></Field>
            <Field label="أقصى عدد استخدامات"><input className="field num" value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: e.target.value })} placeholder="بلا حد" /></Field>
            <Field label="لكل عميل"><input className="field num" value={form.per_customer} onChange={(e) => setForm({ ...form, per_customer: e.target.value })} /></Field>
            <Field label="ينتهي في"><input className="field" type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></Field>
          </div>
          <Field label="وصف"><input className="field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="عرض افتتاح الفرع" /></Field>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              const r = await api<any>('/coupons', {
                method: 'POST',
                body: {
                  code: form.code || undefined, kind: form.kind, value: Number(form.value),
                  min_order: Number(form.min_order), max_uses: form.max_uses ? Number(form.max_uses) : null,
                  per_customer: Number(form.per_customer || 1), description: form.description || null,
                  ends_at: form.ends_at || null,
                },
              });
              push(`تم إنشاء الكود ${r.coupon.code}`);
              setCouponOpen(false);
            })}>
            إنشاء
          </button>
        </div>
      </Modal>

      <Modal open={giftOpen} onClose={() => setGiftOpen(false)} title="إصدار بطاقة هدايا">
        <div className="space-y-3">
          <Field label="القيمة"><input className="field num" value={giftForm.amount} onChange={(e) => setGiftForm({ ...giftForm, amount: e.target.value })} /></Field>
          <Field label="العميل (اختياري)">
            <select className="field" value={giftForm.customer_id} onChange={(e) => setGiftForm({ ...giftForm, customer_id: e.target.value })}>
              <option value="">بدون عميل</option>
              {accounts.map((a) => <option key={a.customer_id} value={a.customer_id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="ملاحظة"><input className="field" value={giftForm.note} onChange={(e) => setGiftForm({ ...giftForm, note: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              const r = await api<any>('/gift-cards', {
                method: 'POST',
                body: { amount: Number(giftForm.amount), customer_id: giftForm.customer_id ? Number(giftForm.customer_id) : null, note: giftForm.note || null },
              });
              push(`تم إصدار البطاقة ${r.gift_card.code} برصيد ${money(r.gift_card.balance, currency)}`);
              setGiftOpen(false);
            })}>
            إصدار
          </button>
        </div>
      </Modal>

      <Modal open={claimOpen} onClose={() => setClaimOpen(false)} title="تسجيل إحالة">
        <div className="space-y-3">
          <Field label="العميل الجديد">
            <select className="field" value={claim.customer_id} onChange={(e) => setClaim({ ...claim, customer_id: e.target.value })}>
              <option value="">اختر العميل</option>
              {accounts.map((a) => <option key={a.customer_id} value={a.customer_id}>{a.name} — {a.phone || '—'}</option>)}
            </select>
          </Field>
          <Field label="كود الإحالة"><input className="field num" value={claim.code} onChange={(e) => setClaim({ ...claim, code: e.target.value.toUpperCase() })} /></Field>
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => run(async () => {
              const r = await api<any>('/loyalty/referrals/claim', { method: 'POST', body: { customer_id: Number(claim.customer_id), code: claim.code } });
              push(`تم تسجيل الإحالة من ${r.referrer}`);
              setClaimOpen(false);
            })}>
            تسجيل
          </button>
        </div>
      </Modal>
    </div>
  );
}
