import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, SectionTitle, useToast } from '../components/ui';
import { api } from '../lib/api';

type Reservation = {
  id: number; code: string | null; name: string; phone: string; party_size: number;
  reserved_at: string; ends_at: string; duration_min: number; table_id: number | null;
  table_label?: string | null; table_zone?: string | null; status: string; notes: string | null;
  vip: boolean; deposit: number; source: string;
};
type FloorTable = { id: number; label: string; zone: string; seats: number; status: string; reservations: Reservation[] };
type Summary = { total: number; upcoming: number; seated: number; completed: number; no_show: number; cancelled: number; waiting: number; guests: number };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار التأكيد', cls: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'مؤكد', cls: 'bg-emerald-50 text-emerald-700' },
  seated: { label: 'على الطاولة', cls: 'bg-ember-50 text-ember-600' },
  completed: { label: 'تم', cls: 'bg-ink-100 text-ink-500' },
  cancelled: { label: 'ملغي', cls: 'bg-ink-100 text-ink-400' },
  no_show: { label: 'لم يحضر', cls: 'bg-rose-50 text-rose-600' },
  waiting: { label: 'قائمة انتظار', cls: 'bg-sky-50 text-sky-700' },
};

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('ar-EG', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false });

export default function Reservations() {
  const { push } = useToast();
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<Reservation[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [floor, setFloor] = useState<{ zones: string[]; tables: FloorTable[] }>({ zones: [], tables: [] });
  const [waiting, setWaiting] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [waitOpen, setWaitOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', party_size: '2', date: today(), time: '19:00', duration_min: '90', table_id: '', vip: false, notes: '' });
  const [wait, setWait] = useState({ name: '', phone: '', party_size: '2', notes: '' });
  const [slots, setSlots] = useState<{ time: string; free: number }[]>([]);

  const load = async (day = date) => {
    setLoading(true);
    try {
      const [list, fl, wl] = await Promise.all([
        api<{ reservations: Reservation[]; summary: Summary }>(`/reservations?date=${day}`),
        api<{ zones: string[]; tables: FloorTable[] }>(`/reservations/floor?date=${day}`),
        api<{ waiting: Reservation[] }>(`/reservations/waitlist?date=${day}`),
      ]);
      setRows(list.reservations);
      setSummary(list.summary);
      setFloor({ zones: fl.zones, tables: fl.tables });
      setWaiting(wl.waiting);
    } catch (e: any) {
      push(e.message, 'err');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(date); }, [date]);

  // Free tables per half hour, straight from the same rule the API uses when it books.
  useEffect(() => {
    if (!open) return;
    api<{ slots: { time: string; free: number }[] }>(`/public/reservations/availability?date=${form.date}&party_size=${form.party_size}`)
      .then((r) => setSlots(r.slots || []))
      .catch(() => setSlots([]));
  }, [open, form.date, form.party_size]);

  const act = async (r: Reservation, status: string) => {
    try {
      await api(`/reservations/${r.id}`, { method: 'PATCH', body: { status } });
      push(status === 'seated' ? `تم جلوس ${r.name}` : 'تم تحديث الحجز', 'ok');
      load(date);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const create = async () => {
    try {
      await api('/reservations', {
        method: 'POST',
        body: {
          name: form.name, phone: form.phone, party_size: Number(form.party_size),
          date: form.date, time: form.time, duration_min: Number(form.duration_min),
          table_id: form.table_id ? Number(form.table_id) : null, vip: form.vip, notes: form.notes,
        },
      });
      push('تم تسجيل الحجز', 'ok');
      setOpen(false);
      setForm({ ...form, name: '', phone: '', notes: '', table_id: '' });
      if (form.date !== date) setDate(form.date); else load(date);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addWait = async () => {
    try {
      await api('/reservations/waitlist', { method: 'POST', body: { ...wait, party_size: Number(wait.party_size) } });
      push('أُضيف إلى قائمة الانتظار', 'ok');
      setWaitOpen(false);
      setWait({ name: '', phone: '', party_size: '2', notes: '' });
      load(date);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const freeTables = useMemo(() => floor.tables.filter((t) => t.status === 'free'), [floor]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">حجوزات اليوم</div><div className="text-2xl font-extrabold num mt-1">{summary?.total ?? 0}</div></Card>
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">ضيوف متوقعون</div><div className="text-2xl font-extrabold num mt-1">{summary?.guests ?? 0}</div></Card>
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">على الطاولة</div><div className="text-2xl font-extrabold num mt-1 text-ember-600">{summary?.seated ?? 0}</div></Card>
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">لم يحضر</div><div className="text-2xl font-extrabold num mt-1 text-rose-600">{summary?.no_show ?? 0}</div></Card>
        <Card className="p-4 flex items-center justify-center">
          <button className="btn-dark w-full" onClick={() => setOpen(true)}><Icon name="plus" className="w-4 h-4" /> حجز جديد</button>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input type="date" className="field w-auto num" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn-ghost" onClick={() => setWaitOpen(true)}><Icon name="staff" className="w-4 h-4" /> قائمة انتظار</button>
        <span className="text-xs text-ink-400">{freeTables.length} طاولة متاحة الآن</span>
      </div>

      {waiting.length > 0 && (
        <Card className="p-4">
          <SectionTitle title="قائمة الانتظار" sub={`${waiting.length} في الانتظار`} />
          <div className="space-y-2">
            {waiting.map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-3 rounded-xl bg-ink-50/60 px-3 py-2">
                <div className="text-sm font-bold">{w.name} <span className="text-ink-400 font-normal">· {w.party_size} أفراد · {w.phone}</span></div>
                <div className="flex gap-2">
                  <button className="btn-ghost text-xs" onClick={() => act(w, 'seated')}>جلوس</button>
                  <button className="btn-ghost text-xs" onClick={() => act(w, 'cancelled')}>إلغاء</button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <SectionTitle title="حجوزات اليوم" sub={date} />
          {loading ? (
            <div className="py-10 text-center text-ink-400">جاري التحميل…</div>
          ) : rows.length === 0 ? (
            <Empty text="لا توجد حجوزات في هذا اليوم" icon="tables" />
          ) : (
            <div className="space-y-2">
              {rows.map((r) => {
                const st = STATUS[r.status] || STATUS.pending;
                return (
                  <div key={r.id} className="rounded-2xl border border-ink-100 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold num">{hhmm(r.reserved_at)}</span>
                          <span className="font-bold">{r.name}</span>
                          {r.vip && <span className="chip bg-amber-50 text-amber-700">VIP</span>}
                          <span className={`chip ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="text-xs text-ink-400 mt-1">
                          {r.party_size} أفراد · {r.table_label || 'بلا طاولة'} · {r.phone} · {r.code}
                          {r.source === 'web' ? ' · من الموقع' : ''}
                          {r.notes ? ` · ${r.notes}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1 justify-end">
                        {r.status === 'pending' && <button className="btn-ghost text-xs" onClick={() => act(r, 'confirmed')}>تأكيد</button>}
                        {(r.status === 'pending' || r.status === 'confirmed') && <button className="btn-ghost text-xs" onClick={() => act(r, 'seated')}>جلوس</button>}
                        {r.status === 'seated' && <button className="btn-ghost text-xs" onClick={() => act(r, 'completed')}>إنهاء</button>}
                        {(r.status === 'pending' || r.status === 'confirmed') && <button className="btn-ghost text-xs" onClick={() => act(r, 'no_show')}>لم يحضر</button>}
                        {['pending', 'confirmed', 'seated', 'waiting'].includes(r.status) && (
                          <button className="btn-ghost text-xs" onClick={() => act(r, 'cancelled')}>إلغاء</button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="الصالة" sub="الطاولات وحجوزاتها" />
          <div className="space-y-4">
            {floor.zones.map((z) => (
              <div key={z}>
                <div className="text-xs font-bold text-ink-400 mb-2">{z}</div>
                <div className="grid grid-cols-2 gap-2">
                  {floor.tables.filter((t) => (t.zone || 'الصالة') === z).map((t) => {
                    const busy = t.status === 'occupied';
                    return (
                      <div key={t.id} className={`rounded-xl border p-2 ${busy ? 'border-ember-300 bg-ember-50' : 'border-ink-100'}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold">{t.label}</span>
                          <span className="text-[11px] text-ink-400 num">{t.seats}</span>
                        </div>
                        {t.reservations.length === 0 ? (
                          <div className="text-[11px] text-ink-300 mt-1">لا حجوزات</div>
                        ) : (
                          t.reservations.map((b) => (
                            <div key={b.id} className="text-[11px] mt-1 num">{hhmm(b.reserved_at)} · {b.name}</div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {!floor.tables.length && <Empty text="لا توجد طاولات" icon="tables" />}
          </div>
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="حجز جديد" wide>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="الاسم"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="الهاتف"><input className="field num" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01xxxxxxxxx" /></Field>
          <Field label="التاريخ"><input type="date" className="field num" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="الوقت">
            <select className="field num" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })}>
              {(slots.length ? slots : [{ time: form.time, free: 0 }]).map((s) => (
                <option key={s.time} value={s.time} disabled={s.free === 0}>{s.time} {s.free ? `(${s.free} طاولة)` : ''}</option>
              ))}
            </select>
          </Field>
          <Field label="عدد الضيوف"><input className="field num" inputMode="numeric" value={form.party_size} onChange={(e) => setForm({ ...form, party_size: e.target.value })} /></Field>
          <Field label="المدة (دقيقة)"><input className="field num" inputMode="numeric" value={form.duration_min} onChange={(e) => setForm({ ...form, duration_min: e.target.value })} /></Field>
          <Field label="الطاولة (اختياري)">
            <select className="field" value={form.table_id} onChange={(e) => setForm({ ...form, table_id: e.target.value })}>
              <option value="">تلقائي — أصغر طاولة تناسب العدد</option>
              {freeTables.map((t) => <option key={t.id} value={t.id}>{t.label} · {t.seats} أفراد</option>)}
            </select>
          </Field>
          <Field label="VIP">
            <label className="flex items-center gap-2 text-sm mt-2">
              <input type="checkbox" checked={form.vip} onChange={(e) => setForm({ ...form, vip: e.target.checked })} /> حجز مميز
            </label>
          </Field>
        </div>
        <Field label="ملاحظات"><input className="field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="طاولة بعيدة عن الباب، كرسي أطفال…" /></Field>
        <button className="btn-primary w-full mt-2" onClick={create}>تسجيل الحجز</button>
      </Modal>

      <Modal open={waitOpen} onClose={() => setWaitOpen(false)} title="قائمة الانتظار">
        <Field label="الاسم"><input className="field" value={wait.name} onChange={(e) => setWait({ ...wait, name: e.target.value })} /></Field>
        <Field label="الهاتف"><input className="field num" value={wait.phone} onChange={(e) => setWait({ ...wait, phone: e.target.value })} /></Field>
        <Field label="عدد الضيوف"><input className="field num" inputMode="numeric" value={wait.party_size} onChange={(e) => setWait({ ...wait, party_size: e.target.value })} /></Field>
        <Field label="ملاحظات"><input className="field" value={wait.notes} onChange={(e) => setWait({ ...wait, notes: e.target.value })} /></Field>
        <button className="btn-primary w-full mt-2" onClick={addWait}>إضافة</button>
      </Modal>
    </div>
  );
}
