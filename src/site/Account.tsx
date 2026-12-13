import { useEffect, useState } from 'react';
import { Icon } from './sections';
import type { Item } from './types';
import { money } from './types';

const TOKEN_KEY = 'tawla-customer-token';

type Profile = { id: number; name: string; phone: string; email: string; birthday: string | null; accepts_marketing: boolean; preferences: { dietary?: string[] } };
type Stats = { orders_count: number; spent_total: number; reservations_count: number; last_order_at: string | null };

export function getCustomerToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function setCustomerToken(t: string) {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getCustomerToken();
  const r = await fetch('/api' + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as any).error || 'حدث خطأ');
  return body as T;
}

export default function Account({ currency, items, onReorder, onClose }: { currency: string; items: Item[]; onReorder: (lines: { item_id: number; qty: number }[]) => void; onClose: () => void }) {
  const [token, setToken] = useState(getCustomerToken());
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [form, setForm] = useState({ name: '', phone: '', password: '', email: '', last_order_code: '' });
  const [error, setError] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'orders' | 'reservations' | 'favorites' | 'addresses' | 'rewards' | 'notifications' | 'support' | 'profile'>('orders');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loyalty, setLoyalty] = useState<any>(null);
  const [data, setData] = useState<Record<string, any>>({});

  const load = async () => {
    const me = await call<{ customer: Profile; stats: Stats; loyalty: any }>('/public/account');
    setProfile(me.customer);
    setStats(me.stats);
    setLoyalty(me.loyalty);
  };

  useEffect(() => { if (token) load().catch((e) => { setError(e.message); setCustomerToken(''); setToken(''); }); }, [token]);

  const loadTab = async (t: string) => {
    try {
      if (t === 'orders') setData({ ...data, orders: (await call<any>('/public/account/orders')).orders });
      if (t === 'reservations') setData({ ...data, reservations: (await call<any>('/public/account/reservations')).reservations });
      if (t === 'favorites') setData({ ...data, favorites: (await call<any>('/public/account/favorites')).favorites });
      if (t === 'addresses') setData({ ...data, addresses: (await call<any>('/public/account/addresses')).addresses });
      if (t === 'rewards') setData({ ...data, rewards: await call<any>('/public/account/loyalty'), coupons: (await call<any>('/public/account/coupons')).coupons });
      if (t === 'notifications') setData({ ...data, notifications: await call<any>('/public/account/notifications') });
      if (t === 'support') setData({ ...data, tickets: (await call<any>('/public/account/support')).tickets });
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => { if (token) loadTab(tab); }, [tab, token]);

  const auth = async () => {
    setBusy(true);
    setError(null);
    try {
      const path = mode === 'signup' ? '/public/account/signup' : '/public/account/login';
      const out = await call<{ token: string }>(path, { method: 'POST', body: JSON.stringify(form) });
      setCustomerToken(out.token);
      setToken(out.token);
    } catch (e: any) {
      setError(e.message);
      setNeedsCode(/رقم آخر طلب/.test(e.message));
    } finally { setBusy(false); }
  };

  const logout = async () => {
    try { await call('/public/account/logout', { method: 'POST' }); } catch { /* already gone */ }
    setCustomerToken('');
    setToken('');
    setProfile(null);
  };

  const TABS: [typeof tab, string][] = [
    ['orders', 'طلباتي'], ['reservations', 'حجوزاتي'], ['favorites', 'المفضلة'], ['addresses', 'العناوين'],
    ['rewards', 'النقاط والكوبونات'], ['notifications', 'الإشعارات'], ['support', 'الشكاوى'], ['profile', 'بياناتي'],
  ];

  return (
    <div className="fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-sm" onClick={onClose}>
      <div className="absolute inset-y-0 left-0 w-full sm:max-w-xl bg-surface shadow-pop overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-surface/95 backdrop-blur border-b border-ink-100 px-5 py-4 flex items-center justify-between">
          <h2 className="text-xl">حسابي</h2>
          <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-xl bg-ink-50 text-ink-500 grid place-items-center"><Icon name="close" /></button>
        </div>

        {!token && (
          <div className="p-5">
            <div className="grid grid-cols-2 gap-2">
              {([['login', 'تسجيل الدخول'], ['signup', 'حساب جديد']] as const).map(([k, label]) => (
                <button key={k} onClick={() => { setMode(k); setError(null); }} className={`rounded-xl border-2 py-2.5 text-[13px] font-bold ${mode === k ? 'border-ember-500 bg-ember-50 text-ember-700' : 'border-ink-100 text-ink-500'}`}>{label}</button>
              ))}
            </div>
            <div className="mt-4 space-y-3">
              {mode === 'signup' && (
                <div><label className="label">الاسم</label><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              )}
              <div><label className="label">رقم الهاتف</label><input className="field num" dir="ltr" placeholder="01xxxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><label className="label">كلمة السر</label><input className="field" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
              {mode === 'signup' && (
                <>
                  <div><label className="label">البريد (اختياري)</label><input className="field" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                  {needsCode && (
                    <div>
                      <label className="label">رقم آخر طلب (لإثبات إن الرقم بتاعك)</label>
                      <input className="field num" dir="ltr" placeholder="ORD-1099" value={form.last_order_code} onChange={(e) => setForm({ ...form, last_order_code: e.target.value.toUpperCase() })} />
                    </div>
                  )}
                </>
              )}
              {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-semibold px-3 py-2">{error}</div>}
              <button onClick={auth} disabled={busy} className="btn-primary w-full py-3">{busy ? 'لحظة…' : mode === 'signup' ? 'إنشاء الحساب' : 'دخول'}</button>
              <p className="text-[11px] text-ink-400 leading-relaxed">الحساب بيخليك تتابع طلباتك وحجوزاتك، تحفظ عناوينك، وتجمع نقاط على كل طلب.</p>
            </div>
          </div>
        )}

        {token && profile && (
          <div className="p-5">
            <div className="rounded-2xl bg-ember-500 text-white p-4 flex items-center justify-between">
              <div>
                <div className="text-lg">{profile.name}</div>
                <div className="text-[12px] text-white/70 num" dir="ltr">{profile.phone}</div>
              </div>
              <div className="text-left">
                <div className="num text-2xl font-display">{loyalty?.points ?? 0}</div>
                <div className="text-[11px] text-white/70">نقطة</div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[['طلبات', stats?.orders_count ?? 0], ['حجوزات', stats?.reservations_count ?? 0], ['إجمالي', money(stats?.spent_total ?? 0, currency)]].map(([k, v]) => (
                <div key={String(k)} className="card p-3">
                  <div className="num text-[15px] font-extrabold">{v}</div>
                  <div className="text-[11px] text-ink-400">{k}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-1.5 overflow-x-auto scroll-thin pb-1">
              {TABS.map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-xl px-3 py-2 text-[12px] font-bold ${tab === k ? 'bg-ink-900 text-white' : 'bg-ink-50 text-ink-600'}`}>{label}</button>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              {tab === 'orders' && (data.orders || []).map((o: any) => (
                <div key={o.id} className="card p-3">
                  <div className="flex items-center justify-between">
                    <span className="num font-extrabold text-[13px]">{o.code}</span>
                    <span className="chip bg-ink-50 text-ink-500">{o.status}</span>
                  </div>
                  <div className="text-[12px] text-ink-500 mt-1">{new Date(o.created_at).toLocaleString('ar-EG')} · {o.items} أصناف · <span className="num">{money(o.total, currency)}</span></div>
                  <button
                    className="btn-outline mt-2 text-[12px] py-1.5"
                    onClick={async () => {
                      try {
                        const r = await call<{ items: { item_id: number; qty: number }[]; skipped: number }>(`/public/account/orders/${o.id}/reorder`, { method: 'POST' });
                        onReorder(r.items);
                        onClose();
                      } catch (e: any) { setError(e.message); }
                    }}
                  >أعد الطلب</button>
                </div>
              ))}
              {tab === 'orders' && !(data.orders || []).length && <div className="text-[13px] text-ink-400">مفيش طلبات لسه.</div>}

              {tab === 'reservations' && (data.reservations || []).map((r: any) => (
                <div key={r.id} className="card p-3">
                  <div className="flex items-center justify-between">
                    <span className="num font-extrabold text-[13px]">{r.code}</span>
                    <span className="chip bg-ink-50 text-ink-500">{r.status}</span>
                  </div>
                  <div className="text-[12px] text-ink-500 mt-1">{new Date(r.reserved_at).toLocaleString('ar-EG')} · {r.party_size} أفراد</div>
                </div>
              ))}
              {tab === 'reservations' && !(data.reservations || []).length && <div className="text-[13px] text-ink-400">مفيش حجوزات.</div>}

              {tab === 'favorites' && (data.favorites || []).map((f: any) => (
                <div key={f.id} className="card p-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-[13px]">{f.name}</div>
                    <div className="text-[12px] text-ink-400 num">{money(f.price, currency)}</div>
                  </div>
                  <button className="btn-ghost text-[11px] py-1.5" onClick={async () => {
                    await call('/public/account/favorites', { method: 'DELETE', body: JSON.stringify({ item_id: f.id }) });
                    loadTab('favorites');
                  }}>إزالة</button>
                </div>
              ))}
              {tab === 'favorites' && !(data.favorites || []).length && <div className="text-[13px] text-ink-400">ضيف أصنافك المفضلة من المنيو.</div>}

              {tab === 'addresses' && <AddressBook addresses={data.addresses || []} reload={() => loadTab('addresses')} />}

              {tab === 'rewards' && (
                <div className="space-y-2">
                  <div className="card p-3">
                    <div className="text-[12px] font-bold text-ink-600">رصيد النقاط</div>
                    <div className="num text-2xl font-display text-ember-600">{data.rewards?.account?.points ?? 0}</div>
                    <div className="text-[11px] text-ink-400">المستوى: {data.rewards?.account?.tier || '—'}</div>
                  </div>
                  {(data.coupons || []).map((c: any) => (
                    <div key={c.code} className="card p-3 flex items-center justify-between">
                      <div>
                        <div className="num font-extrabold text-[13px]">{c.code}</div>
                        <div className="text-[11px] text-ink-400">{c.description || (c.kind === 'percent' ? `${c.value}% خصم` : `${c.value} ج.م خصم`)}</div>
                      </div>
                      <span className="chip bg-gold-100 text-gold-600">متاح</span>
                    </div>
                  ))}
                  {(data.rewards?.transactions || []).slice(0, 10).map((t: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-[12px] text-ink-500 px-1">
                      <span>{t.reason}</span><span className={`num font-bold ${t.delta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{t.delta > 0 ? '+' : ''}{t.delta}</span>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'notifications' && (
                <div className="space-y-2">
                  {(data.notifications?.notifications || []).map((n: any) => (
                    <div key={n.id} className={`card p-3 ${n.read_at ? 'opacity-70' : ''}`}>
                      <div className="font-bold text-[13px]">{n.title}</div>
                      <div className="text-[12px] text-ink-500 mt-1 whitespace-pre-wrap">{n.body}</div>
                      <div className="text-[11px] text-ink-400 mt-1 num">{new Date(n.created_at).toLocaleString('ar-EG')}</div>
                    </div>
                  ))}
                  {!(data.notifications?.notifications || []).length && <div className="text-[13px] text-ink-400">مفيش إشعارات.</div>}
                  {(data.notifications?.unread || 0) > 0 && (
                    <button className="btn-ghost text-[12px]" onClick={async () => { await call('/public/account/notifications/read', { method: 'POST' }); loadTab('notifications'); }}>تحديد الكل كمقروء</button>
                  )}
                </div>
              )}

              {tab === 'support' && <Support tickets={data.tickets || []} reload={() => loadTab('support')} />}

              {tab === 'profile' && <ProfileForm profile={profile} onSaved={load} />}

              {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-semibold px-3 py-2">{error}</div>}
            </div>

            <button onClick={logout} className="btn-ghost w-full mt-6 text-[12px]">تسجيل الخروج</button>
          </div>
        )}
      </div>
    </div>
  );
}

function AddressBook({ addresses, reload }: { addresses: any[]; reload: () => void }) {
  const [form, setForm] = useState({ label: '', line1: '', area: '', city: '', is_default: false });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {addresses.map((a) => (
        <div key={a.id} className="card p-3 flex items-start justify-between gap-2">
          <div>
            <div className="font-bold text-[13px]">{a.label || 'عنوان'}{a.is_default && <span className="chip bg-emerald-50 text-emerald-700 mr-2">افتراضي</span>}</div>
            <div className="text-[12px] text-ink-500">{a.line1}{a.area ? ` · ${a.area}` : ''}{a.city ? ` · ${a.city}` : ''}</div>
          </div>
          <button className="btn-ghost text-[11px] py-1.5" onClick={async () => {
            await call(`/public/account/addresses/${a.id}`, { method: 'DELETE' });
            reload();
          }}>حذف</button>
        </div>
      ))}
      <div className="card p-3 space-y-2">
        <div className="text-[12px] font-bold text-ink-600">عنوان جديد</div>
        <input className="field" placeholder="اسم العنوان (البيت، الشغل)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input className="field" placeholder="الشارع والمبنى" value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input className="field" placeholder="المنطقة" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          <input className="field" placeholder="المدينة" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-[12px] text-ink-600">
          <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} /> العنوان الافتراضي
        </label>
        {err && <div className="text-[12px] text-rose-600 font-semibold">{err}</div>}
        <button className="btn-dark text-[12px]" onClick={async () => {
          try {
            await call('/public/account/addresses', { method: 'POST', body: JSON.stringify(form) });
            setForm({ label: '', line1: '', area: '', city: '', is_default: false });
            reload();
          } catch (e: any) { setErr(e.message); }
        }}>حفظ العنوان</button>
      </div>
    </div>
  );
}

function Support({ tickets, reload }: { tickets: any[]; reload: () => void }) {
  const [form, setForm] = useState({ subject: '', body: '', category: 'complaint' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {tickets.map((t) => (
        <div key={t.id} className="card p-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[13px]">{t.subject}</span>
            <span className="chip bg-ink-50 text-ink-500">{t.status}</span>
          </div>
          {(t.messages || []).map((m: any, i: number) => (
            <div key={i} className={`mt-2 text-[12px] ${m.author === 'customer' ? 'text-ink-600' : 'text-ember-600'}`}>{m.body}</div>
          ))}
        </div>
      ))}
      <div className="card p-3 space-y-2">
        <div className="text-[12px] font-bold text-ink-600">شكوى أو استفسار جديد</div>
        <input className="field" placeholder="الموضوع" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        <textarea className="field" rows={3} placeholder="التفاصيل" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        {err && <div className="text-[12px] text-rose-600 font-semibold">{err}</div>}
        <button className="btn-dark text-[12px]" onClick={async () => {
          try {
            await call('/public/account/support', { method: 'POST', body: JSON.stringify(form) });
            setForm({ subject: '', body: '', category: 'complaint' });
            reload();
          } catch (e: any) { setErr(e.message); }
        }}>إرسال</button>
      </div>
    </div>
  );
}

function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [form, setForm] = useState({ name: profile.name, email: profile.email, birthday: profile.birthday || '', accepts_marketing: profile.accepts_marketing });
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card p-3 space-y-2">
      <div><label className="label">الاسم</label><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
      <div><label className="label">البريد</label><input className="field" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
      <div><label className="label">عيد الميلاد</label><input className="field" type="date" value={form.birthday} onChange={(e) => setForm({ ...form, birthday: e.target.value })} /></div>
      <label className="flex items-center gap-2 text-[12px] text-ink-600">
        <input type="checkbox" checked={form.accepts_marketing} onChange={(e) => setForm({ ...form, accepts_marketing: e.target.checked })} /> موافق على رسائل العروض
      </label>
      {msg && <div className="text-[12px] text-emerald-600 font-semibold">{msg}</div>}
      <button className="btn-dark text-[12px]" onClick={async () => {
        try {
          await call('/public/account', { method: 'PATCH', body: JSON.stringify({ ...form, birthday: form.birthday || null }) });
          setMsg('تم الحفظ');
          onSaved();
        } catch (e: any) { setMsg(e.message); }
      }}>حفظ</button>
    </div>
  );
}
