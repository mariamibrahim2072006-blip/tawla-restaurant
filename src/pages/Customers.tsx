import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, Field, Empty, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, arDate } from '../lib/format';
import Icon from '../components/Icon';

type Tab = 'book' | 'segments' | 'reviews' | 'tickets';

type Customer = {
  id: number; name: string; phone: string; email?: string | null; birthday?: string | null;
  notes?: string | null; tags?: string[] | null; accepts_marketing: boolean; created_at: string;
  orders: number; spent: string; first_order?: string | null; last_order?: string | null;
  avg_ticket: string; segment: string; days_since: number | null;
};

type Segment = { count: number; rule: string; spent: number };

type Overview = {
  totals: {
    customers: number; with_orders: number; orders: number; revenue: number;
    avg_orders: number; avg_spend: number; repeat_rate: number; ltv: number;
  };
  segments: Record<string, Segment>;
  top: Customer[];
};

type Review = {
  id: number; rating: number; comment?: string | null; reply?: string | null; replied_at?: string | null;
  created_at: string; code?: string; customer_id?: number; customer_name?: string; phone?: string;
};
type Reviews = {
  reviews: Review[]; count: number; average: number; replied: number; unreplied: number;
  distribution: { rating: number; count: number }[];
};
type Ticket = {
  id: number; subject: string; status: string; priority: string; category: string;
  created_at: string; updated_at: string; resolved_at?: string | null;
  customer_id?: number; customer_name?: string; phone?: string;
  messages: number; last_message_at?: string | null;
};
type Tickets = { tickets: Ticket[]; count: number; counts: Record<string, number> };
type TicketDetail = { ticket: Ticket; messages: { id: number; author_kind: string; body: string; created_at: string }[] };

type Profile = {
  customer: Customer;
  orders: { id: number; code: string; created_at: string; total: string; type: string; status: string }[];
  reviews: { id: number; rating: number; comment?: string; created_at: string }[];
  tickets: { id: number; subject: string; status: string; priority?: string; created_at: string }[];
  loyalty: { points: number; tier?: string; joined_at: string } | null;
  communications?: { kind: string; created_at: string; title: string; body?: string | null }[];
};

const SEGMENTS: { key: string; label: string; cls: string }[] = [
  { key: 'vip', label: 'VIP', cls: 'bg-amber-100 text-amber-700' },
  { key: 'loyal', label: 'متكرر', cls: 'bg-emerald-100 text-emerald-700' },
  { key: 'new', label: 'جديد', cls: 'bg-sky-100 text-sky-700' },
  { key: 'at_risk', label: 'على وشك الفقد', cls: 'bg-orange-100 text-orange-700' },
  { key: 'inactive', label: 'غير نشط', cls: 'bg-rose-100 text-rose-600' },
  { key: 'no_orders', label: 'بلا طلبات', cls: 'bg-ink-100 text-ink-600' },
];

const segMeta = (key: string) => SEGMENTS.find((s) => s.key === key) || SEGMENTS[5];

const TICKET_STATUS: Record<string, string> = {
  open: 'bg-sky-100 text-sky-700', in_progress: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700', closed: 'bg-ink-100 text-ink-600',
};
const TICKET_LABEL: Record<string, string> = {
  open: 'مفتوحة', in_progress: 'قيد المعالجة', resolved: 'تم الحل', closed: 'مغلقة',
};
const PRIORITY: Record<string, string> = {
  low: 'bg-ink-100 text-ink-600', normal: 'bg-sky-100 text-sky-700',
  high: 'bg-orange-100 text-orange-700', urgent: 'bg-rose-100 text-rose-600',
};
const PRIORITY_LABEL: Record<string, string> = { low: 'منخفضة', normal: 'عادية', high: 'عالية', urgent: 'عاجلة' };
const CATEGORY: Record<string, string> = { complaint: 'شكوى', inquiry: 'استفسار', feedback: 'ملاحظة', other: 'أخرى' };
const COMM_KIND: Record<string, string> = { notification: 'إشعار', ticket: 'رسالة تذكرة', review_reply: 'رد تقييم' };

export default function Customers() {
  const { currency, data } = useStore();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('book');
  const [rows, setRows] = useState<Customer[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [q, setQ] = useState('');
  const [segment, setSegment] = useState('all');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [edit, setEdit] = useState<{ email: string; birthday: string; notes: string; tags: string } | null>(null);
  const [addForm, setAddForm] = useState(false);
  const [draft, setDraft] = useState({ name: '', phone: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState<Reviews | null>(null);
  const [tk, setTk] = useState<Tickets | null>(null);
  const [ticketStatus, setTicketStatus] = useState('all');
  const [ticketDetail, setTicketDetail] = useState<TicketDetail | null>(null);
  const [msgDraft, setMsgDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState<Record<number, string>>({});
  const [ticketForm, setTicketForm] = useState(false);
  const [ticketDraft, setTicketDraft] = useState({ subject: '', body: '', category: 'complaint', priority: 'normal', customer_id: '' });

  const canWrite = (data?.me?.permissions || []).includes('customers.write') || (data?.me?.permissions || []).includes('*');

  const load = async () => {
    setLoading(true);
    try {
      const [book, ov] = await Promise.all([
        api<{ customers: Customer[] }>(`/crm/customers?q=${encodeURIComponent(q)}&segment=${segment}`),
        api<Overview>('/crm/overview'),
      ]);
      setRows(book.customers);
      setOverview(ov);
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [segment]);

  const loadReviews = async () => {
    try { setRev(await api<Reviews>('/crm/reviews')); } catch (e: any) { push(e.message, 'err'); }
  };
  const loadTickets = async () => {
    try { setTk(await api<Tickets>(`/crm/tickets?status=${ticketStatus}`)); } catch (e: any) { push(e.message, 'err'); }
  };
  useEffect(() => { if (tab === 'reviews') loadReviews(); if (tab === 'tickets') loadTickets(); }, [tab, ticketStatus]);

  const replyToReview = async (id: number) => {
    const reply = (replyDraft[id] || '').trim();
    if (reply.length < 2) { push('اكتب الرد أولاً', 'err'); return; }
    setBusy(true);
    try {
      await api(`/crm/reviews/${id}/reply`, { method: 'POST', body: { reply } });
      push('تم إرسال الرد');
      setReplyDraft({ ...replyDraft, [id]: '' });
      loadReviews();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const openTicket = async (id: number) => {
    try {
      setTicketDetail(await api<TicketDetail>(`/crm/tickets/${id}`));
      setMsgDraft('');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const setTicketState = async (id: number, status: string) => {
    try {
      await api(`/crm/tickets/${id}`, { method: 'PATCH', body: { status } });
      push('تم تحديث التذكرة');
      if (ticketDetail) openTicket(id);
      loadTickets();
    } catch (e: any) { push(e.message, 'err'); }
  };

  const sendTicketMessage = async () => {
    if (!ticketDetail || !msgDraft.trim()) return;
    setBusy(true);
    try {
      await api(`/crm/tickets/${ticketDetail.ticket.id}/messages`, { method: 'POST', body: { body: msgDraft } });
      setMsgDraft('');
      await openTicket(ticketDetail.ticket.id);
      loadTickets();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addTicket = async () => {
    setBusy(true);
    try {
      await api('/crm/tickets', { method: 'POST', body: { ...ticketDraft, customer_id: ticketDraft.customer_id || null } });
      push('تم تسجيل التذكرة');
      setTicketForm(false);
      setTicketDraft({ subject: '', body: '', category: 'complaint', priority: 'normal', customer_id: '' });
      loadTickets();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const openProfile = async (id: number) => {
    try {
      const res = await api<Profile>(`/crm/customers/${id}`);
      setProfile(res);
      setEdit({
        email: res.customer.email || '',
        birthday: (res.customer.birthday || '').slice(0, 10),
        notes: res.customer.notes || '',
        tags: (res.customer.tags || []).join('، '),
      });
    } catch (e: any) { push(e.message, 'err'); }
  };

  const saveProfile = async () => {
    if (!profile || !edit) return;
    setBusy(true);
    try {
      await api(`/crm/customers/${profile.customer.id}`, {
        method: 'PATCH',
        body: {
          email: edit.email || null,
          birthday: edit.birthday || null,
          notes: edit.notes || null,
          tags: edit.tags ? edit.tags.split(/[،,]/).map((t) => t.trim()).filter(Boolean) : [],
        },
      });
      push('تم حفظ بيانات العميل');
      await openProfile(profile.customer.id);
      load();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  const addCustomer = async () => {
    setBusy(true);
    try {
      await api('/crm/customers', { method: 'POST', body: draft });
      push('تمت إضافة العميل');
      setAddForm(false);
      setDraft({ name: '', phone: '', email: '' });
      load();
    } catch (e: any) { push(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-2xl bg-ink-50 p-1">
          {([['book', 'العملاء'], ['segments', 'الشرائح'], ['reviews', 'التقييمات'], ['tickets', 'الشكاوى والتذاكر']] as [Tab, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-3 py-2 rounded-xl text-[12px] font-bold transition ${tab === k ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-400 hover:text-ink-700'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {canWrite && tab === 'tickets' && <button onClick={() => setTicketForm(true)} className="btn-primary"><Icon name="plus" className="w-4 h-4" /> تذكرة جديدة</button>}
        {canWrite && (tab === 'book' || tab === 'segments') && <button onClick={() => setAddForm(true)} className="btn-primary"><Icon name="plus" className="w-4 h-4" /> عميل جديد</button>}
      </div>

      {tab === 'book' && (
        <>
          <Card className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <Field label="بحث بالاسم أو الهاتف">
                  <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') load(); }}
                    className="field" placeholder="اسم العميل أو 01xxxxxxxxx" />
                </Field>
              </div>
              <button className="btn-ghost" onClick={load} disabled={loading}>بحث</button>
              <div className="flex flex-wrap gap-1">
                <button onClick={() => setSegment('all')}
                  className={`chip ${segment === 'all' ? 'bg-ember-500 text-white' : 'bg-ink-100 text-ink-600'}`}>الكل</button>
                {SEGMENTS.map((s) => (
                  <button key={s.key} onClick={() => setSegment(s.key)}
                    className={`chip ${segment === s.key ? 'bg-ember-500 text-white' : s.cls}`}>{s.label}</button>
                ))}
              </div>
            </div>
          </Card>

          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100">
              <SectionTitle title="دفتر العملاء" sub={`${rows.length} عميل${segment !== 'all' ? ` في شريحة ${segMeta(segment).label}` : ''}`} />
            </div>
            {loading ? <div className="p-6 text-sm text-ink-400">جاري التحميل…</div>
              : rows.length === 0 ? <Empty text="لا عملاء مطابقين" icon="staff" />
                : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-ink-50 text-ink-400 text-[11px]"><tr>
                        <th className="text-right p-3 font-semibold">العميل</th>
                        <th className="text-right p-3 font-semibold">الهاتف</th>
                        <th className="text-left p-3 font-semibold">طلبات</th>
                        <th className="text-left p-3 font-semibold">إجمالي الصرف</th>
                        <th className="text-left p-3 font-semibold">متوسط الطلب</th>
                        <th className="text-left p-3 font-semibold">آخر طلب</th>
                        <th className="text-right p-3 font-semibold">الشريحة</th>
                      </tr></thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.id} className="border-t border-ink-100 hover:bg-ink-50 cursor-pointer" onClick={() => openProfile(c.id)}>
                            <td className="p-3 font-semibold">{c.name}</td>
                            <td className="p-3 num text-ink-500">{c.phone}</td>
                            <td className="p-3 text-left num">{c.orders}</td>
                            <td className="p-3 text-left num font-bold">{money(c.spent, currency)}</td>
                            <td className="p-3 text-left num text-ink-500">{Number(c.orders) ? money(c.avg_ticket, currency) : '—'}</td>
                            <td className="p-3 text-left text-[12px] text-ink-500">{c.last_order ? `${arDate(c.last_order)} · ${c.days_since} يوم` : '—'}</td>
                            <td className="p-3 text-right"><span className={`chip ${segMeta(c.segment).cls}`}>{segMeta(c.segment).label}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
          </Card>
        </>
      )}

      {tab === 'segments' && overview && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="عملاء مسجلون" value={String(overview.totals.customers)} icon="staff" tone="dark" hint={`${overview.totals.with_orders} لهم طلبات`} />
            <Stat label="متوسط الصرف للعميل" value={money(overview.totals.avg_spend, currency)} icon="finance" hint="القيمة الإجمالية مدى الحياة" />
            <Stat label="متوسط الطلبات" value={String(overview.totals.avg_orders)} icon="orders" hint="لكل عميل له طلبات" />
            <Stat label="نسبة العودة" value={`${overview.totals.repeat_rate}%`} icon="check" hint="عملاء طلبوا أكثر من مرة" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {SEGMENTS.map((s) => {
              const seg = overview.segments[s.key];
              if (!seg) return null;
              return (
                <Card key={s.key} className="p-4">
                  <div className="flex items-center justify-between">
                    <span className={`chip ${s.cls}`}>{s.label}</span>
                    <span className="text-2xl font-extrabold num">{seg.count}</span>
                  </div>
                  <div className="text-[12px] text-ink-500 mt-2">{seg.rule}</div>
                  <div className="text-[12px] text-ink-400 mt-1 num">صرفوا {money(seg.spent, currency)}</div>
                </Card>
              );
            })}
          </div>
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100"><SectionTitle title="أعلى العملاء" sub="بحسب إجمالي الصرف" /></div>
            {overview.top.length === 0 ? <Empty text="لا عملاء بعد" icon="staff" /> : (
              <div className="divide-y divide-ink-100">
                {overview.top.map((c) => (
                  <div key={c.id} className="p-3.5 flex items-center gap-3 cursor-pointer hover:bg-ink-50" onClick={() => openProfile(c.id)}>
                    <span className="font-semibold flex-1">{c.name}</span>
                    <span className="num text-[12px] text-ink-400">{c.phone}</span>
                    <span className="num font-bold">{money(c.spent, currency)}</span>
                    <span className="num text-[12px] text-ink-400">{c.orders} طلب</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}


      {tab === 'reviews' && rev && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="متوسط التقييم" value={`${rev.average} / 5`} icon="check" tone="dark" hint={`${rev.count} تقييم`} />
            <Stat label="بلا رد" value={String(rev.unreplied)} icon="orders" hint="تقييمات تحتاج رداً" />
            <Stat label="تم الرد عليها" value={String(rev.replied)} icon="check" />
            <Stat label="خمس نجوم" value={String(rev.distribution.find((d) => d.rating === 5)?.count || 0)} icon="check" hint="أعلى تقييم" />
          </div>
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100"><SectionTitle title="تقييمات العملاء" sub="ما يقوله العملاء عن الطلبات المكتملة" /></div>
            {rev.count === 0 ? <Empty text="لا تقييمات بعد" icon="staff" /> : (
              <div className="divide-y divide-ink-100">
                {rev.reviews.map((r) => (
                  <div key={r.id} className="p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-amber-500 font-bold num">{'★'.repeat(Number(r.rating))}<span className="text-ink-200">{'★'.repeat(5 - Number(r.rating))}</span></span>
                      <span className="font-semibold text-[13px]">{r.customer_name || 'عميل'}</span>
                      {r.code && <span className="chip bg-ink-100 text-ink-600 num">{r.code}</span>}
                      <div className="flex-1" />
                      <span className="text-[11px] text-ink-400">{arDate(r.created_at)}</span>
                    </div>
                    {r.comment && <div className="text-[13px] text-ink-600">{r.comment}</div>}
                    {r.reply ? (
                      <div className="rounded-xl bg-ink-50 p-3 text-[12px] text-ink-600">
                        <span className="font-bold text-ink-700">رد المطعم: </span>{r.reply}
                      </div>
                    ) : canWrite ? (
                      <div className="flex gap-2">
                        <input value={replyDraft[r.id] || ''} onChange={(e) => setReplyDraft({ ...replyDraft, [r.id]: e.target.value })}
                          className="field flex-1 text-[13px]" placeholder="اكتب رداً للعميل…" />
                        <button className="btn-ghost" onClick={() => replyToReview(r.id)} disabled={busy}>رد</button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'tickets' && tk && (
        <>
          <div className="flex flex-wrap gap-1">
            {([['all', 'الكل'], ['open', 'مفتوحة'], ['in_progress', 'قيد المعالجة'], ['resolved', 'تم الحل'], ['closed', 'مغلقة']] as [string, string][]).map(([k, label]) => (
              <button key={k} onClick={() => setTicketStatus(k)}
                className={`chip ${ticketStatus === k ? 'bg-ember-500 text-white' : 'bg-ink-100 text-ink-600'}`}>{label}</button>
            ))}
          </div>
          <Card className="p-0 overflow-hidden">
            <div className="p-4 border-b border-ink-100"><SectionTitle title="الشكاوى والتذاكر" sub={`${tk.count} تذكرة · ${tk.counts.open || 0} مفتوحة · ${tk.counts.in_progress || 0} قيد المعالجة`} /></div>
            {tk.tickets.length === 0 ? <Empty text="لا تذاكر في هذا القسم" icon="orders" /> : (
              <div className="divide-y divide-ink-100">
                {tk.tickets.map((t) => (
                  <div key={t.id} className="p-4 flex items-center gap-3 cursor-pointer hover:bg-ink-50" onClick={() => openTicket(t.id)}>
                    <div className="flex-1">
                      <div className="font-semibold text-[13px]">{t.subject}</div>
                      <div className="text-[11px] text-ink-400">
                        {t.customer_name || 'بدون عميل'} · {CATEGORY[t.category] || t.category} · {arDate(t.created_at)} · {t.messages} رسالة
                      </div>
                    </div>
                    <span className={`chip ${PRIORITY[t.priority] || 'bg-ink-100 text-ink-600'}`}>{PRIORITY_LABEL[t.priority] || t.priority}</span>
                    <span className={`chip ${TICKET_STATUS[t.status] || 'bg-ink-100 text-ink-600'}`}>{TICKET_LABEL[t.status] || t.status}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <Modal open={!!profile} onClose={() => setProfile(null)} title={profile ? `ملف العميل · ${profile.customer.name}` : 'ملف العميل'}>
        {profile && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-semibold">إجمالي الصرف</div>
                <div className="text-lg font-extrabold num">{money(profile.customer.spent, currency)}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-semibold">عدد الطلبات</div>
                <div className="text-lg font-extrabold num">{profile.customer.orders}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-semibold">متوسط الطلب</div>
                <div className="text-lg font-extrabold num">{Number(profile.customer.orders) ? money(profile.customer.avg_ticket, currency) : '—'}</div>
              </div>
              <div className="rounded-2xl bg-ink-50 p-3">
                <div className="text-[11px] text-ink-400 font-semibold">آخر طلب</div>
                <div className="text-sm font-bold">{profile.customer.last_order ? `${arDate(profile.customer.last_order)} · قبل ${profile.customer.days_since} يوم` : '—'}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`chip ${segMeta(profile.customer.segment).cls}`}>{segMeta(profile.customer.segment).label}</span>
              <span className="num text-[12px] text-ink-500">{profile.customer.phone}</span>
              {profile.loyalty && <span className="chip bg-amber-100 text-amber-700">{profile.loyalty.points} نقطة</span>}
            </div>

            {edit && canWrite && (
              <div className="space-y-2 border-t border-ink-100 pt-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="البريد"><input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} className="field" /></Field>
                  <Field label="عيد الميلاد"><input type="date" value={edit.birthday} onChange={(e) => setEdit({ ...edit, birthday: e.target.value })} className="field num" /></Field>
                </div>
                <Field label="وسوم (مفصولة بفاصلة)"><input value={edit.tags} onChange={(e) => setEdit({ ...edit, tags: e.target.value })} className="field" placeholder="عربي، نباتي، تيك أواي" /></Field>
                <Field label="ملاحظات"><input value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="field" /></Field>
                <button className="btn-primary w-full" onClick={saveProfile} disabled={busy}>حفظ البيانات</button>
              </div>
            )}

            <div>
              <div className="text-[12px] font-bold text-ink-600 mb-2">آخر الطلبات</div>
              {profile.orders.length === 0 ? <div className="text-[12px] text-ink-400">لا طلبات مسجلة</div> : (
                <div className="rounded-2xl border border-ink-100 divide-y divide-ink-50 max-h-56 overflow-auto">
                  {profile.orders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between px-3 py-2 text-[12px]">
                      <span className="num font-bold">{o.code}</span>
                      <span className="text-ink-400">{arDate(o.created_at)}</span>
                      <span className="num font-bold">{money(o.total, currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(profile.communications?.length || 0) > 0 && (
              <div>
                <div className="text-[12px] font-bold text-ink-600 mb-2">سجل التواصل</div>
                <div className="rounded-2xl border border-ink-100 divide-y divide-ink-50 max-h-48 overflow-auto">
                  {profile.communications!.map((m, i) => (
                    <div key={i} className="px-3 py-2 text-[12px]">
                      <div className="flex items-center gap-2">
                        <span className="chip bg-ink-100 text-ink-600">{COMM_KIND[m.kind] || m.kind}</span>
                        <span className="text-ink-400">{arDate(m.created_at)}</span>
                      </div>
                      <div className="text-ink-600 mt-0.5">{m.body || m.title}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(profile.reviews.length > 0 || profile.tickets.length > 0) && (
              <div className="grid grid-cols-1 gap-2">
                {profile.reviews.length > 0 && (
                  <div>
                    <div className="text-[12px] font-bold text-ink-600 mb-1">تقييمات</div>
                    {profile.reviews.map((r) => (
                      <div key={r.id} className="text-[12px] text-ink-600">★ {r.rating} {r.comment || ''}</div>
                    ))}
                  </div>
                )}
                {profile.tickets.length > 0 && (
                  <div>
                    <div className="text-[12px] font-bold text-ink-600 mb-1">شكاوى وتذاكر</div>
                    {profile.tickets.map((t) => (
                      <div key={t.id} className="text-[12px] text-ink-600">{t.subject} · {TICKET_LABEL[t.status] || t.status}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!ticketDetail} onClose={() => setTicketDetail(null)} title={ticketDetail ? `تذكرة · ${ticketDetail.ticket.subject}` : 'تذكرة'}>
        {ticketDetail && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`chip ${TICKET_STATUS[ticketDetail.ticket.status] || 'bg-ink-100 text-ink-600'}`}>{TICKET_LABEL[ticketDetail.ticket.status] || ticketDetail.ticket.status}</span>
              <span className={`chip ${PRIORITY[ticketDetail.ticket.priority] || 'bg-ink-100 text-ink-600'}`}>{PRIORITY_LABEL[ticketDetail.ticket.priority] || ticketDetail.ticket.priority}</span>
              <span className="text-[12px] text-ink-500">{ticketDetail.ticket.customer_name || 'بدون عميل'}</span>
              <div className="flex-1" />
              {canWrite && (
                <select className="field w-auto text-xs" value={ticketDetail.ticket.status}
                  onChange={(e) => setTicketState(ticketDetail.ticket.id, e.target.value)}>
                  <option value="open">مفتوحة</option>
                  <option value="in_progress">قيد المعالجة</option>
                  <option value="resolved">تم الحل</option>
                  <option value="closed">مغلقة</option>
                </select>
              )}
            </div>
            <div className="rounded-2xl border border-ink-100 divide-y divide-ink-50 max-h-64 overflow-auto">
              {ticketDetail.messages.length === 0 ? <div className="p-3 text-[12px] text-ink-400">لا رسائل</div> : ticketDetail.messages.map((m) => (
                <div key={m.id} className="p-3">
                  <div className="text-[11px] text-ink-400">{m.author_kind === 'staff' ? 'المطعم' : 'العميل'} · {arDate(m.created_at)}</div>
                  <div className="text-[13px] text-ink-700">{m.body}</div>
                </div>
              ))}
            </div>
            {canWrite && (
              <div className="flex gap-2">
                <input value={msgDraft} onChange={(e) => setMsgDraft(e.target.value)} className="field flex-1 text-[13px]" placeholder="رد على العميل…" />
                <button className="btn-primary" onClick={sendTicketMessage} disabled={busy}>إرسال</button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={ticketForm} onClose={() => setTicketForm(false)} title="تذكرة أو شكوى جديدة">
        <div className="space-y-3">
          <Field label="الموضوع"><input value={ticketDraft.subject} onChange={(e) => setTicketDraft({ ...ticketDraft, subject: e.target.value })} className="field" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="النوع">
              <select value={ticketDraft.category} onChange={(e) => setTicketDraft({ ...ticketDraft, category: e.target.value })} className="field">
                <option value="complaint">شكوى</option>
                <option value="inquiry">استفسار</option>
                <option value="feedback">ملاحظة</option>
                <option value="other">أخرى</option>
              </select>
            </Field>
            <Field label="الأولوية">
              <select value={ticketDraft.priority} onChange={(e) => setTicketDraft({ ...ticketDraft, priority: e.target.value })} className="field">
                <option value="low">منخفضة</option>
                <option value="normal">عادية</option>
                <option value="high">عالية</option>
                <option value="urgent">عاجلة</option>
              </select>
            </Field>
          </div>
          <Field label="العميل (اختياري)">
            <select value={ticketDraft.customer_id} onChange={(e) => setTicketDraft({ ...ticketDraft, customer_id: e.target.value })} className="field">
              <option value="">بدون عميل</option>
              {rows.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
            </select>
          </Field>
          <Field label="التفاصيل"><textarea value={ticketDraft.body} onChange={(e) => setTicketDraft({ ...ticketDraft, body: e.target.value })} className="field" rows={3} /></Field>
          <div className="flex gap-2">
            <button onClick={addTicket} disabled={busy} className="btn-primary flex-1">حفظ</button>
            <button onClick={() => setTicketForm(false)} className="btn-ghost">إلغاء</button>
          </div>
        </div>
      </Modal>

      <Modal open={addForm} onClose={() => setAddForm(false)} title="عميل جديد">
        <div className="space-y-3">
          <Field label="الاسم"><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="field" /></Field>
          <Field label="الهاتف"><input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className="field num" placeholder="01xxxxxxxxx" /></Field>
          <Field label="البريد (اختياري)"><input value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className="field" /></Field>
          <div className="flex gap-2">
            <button onClick={addCustomer} disabled={busy} className="btn-primary flex-1">حفظ</button>
            <button onClick={() => setAddForm(false)} className="btn-ghost">إلغاء</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
