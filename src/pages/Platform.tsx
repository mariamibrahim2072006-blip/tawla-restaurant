import { useEffect, useState } from 'react';
import { Card, SectionTitle, Stat, Field, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money, arDateTime } from '../lib/format';
import Icon from '../components/Icon';

type Overview = {
  orgs: { n: number }; branches: { n: number; active: number }; users: { n: number };
  orders: { n: number; revenue: string }; customers: { n: number };
  subscription: { plan_name: string; plan_key: string; status: string; renews_at: string | null } | null;
  flags: { key: string; enabled: boolean }[];
  api_24h: { events: number; errors: number };
};
type Account = { id: number; name: string; slug: string; currency: string; timezone: string; branches: number; users: number; orders: number; subscription_status: string | null; plan_name: string | null };
type Plan = { id: number; key: string; name: string; price_monthly: string; max_branches: number; max_users: number; subscribers: number };
type Sub = { id: number; org_name: string; plan_name: string; status: string; started_at: string; renews_at: string | null };
type Staff = { id: number; name: string; role: string; active: boolean; branch_name: string | null; last_login_at: string | null };
type Roles = { permissions: string[]; roles: { role: string; base: string[]; effective: string[]; overrides: { permission: string; allowed: boolean }[] }[] };
type Flag = { key: string; enabled: boolean; description: string | null };
type Audit = { logs: { id: number; action: string; entity: string | null; entity_id: string | null; ip: string | null; created_at: string; actor: string | null }[]; actions: { action: string; n: number }[] };
type Health = { ok: boolean; latency_ms: number; database_size: string; counts: Record<string, number>; last_backup: { taken_at: string; note: string } | null; node: string; region: string | null; commit: string | null };
type ApiStat = { totals: { calls: number; errors: number; avg_ms: number; p95_ms: number }; by_path: { path: string; method: string; calls: number; errors: number; avg_ms: number }[]; recent_errors: { path: string; method: string; status: number; ms: number; created_at: string }[] };
type Backup = { snapshots: { id: number; taken_at: string; note: string; payload: Record<string, number> }[]; note: string };
type Integration = { key: string; name: string; connected: boolean; note: string };

const TABS = [
  ['overview', 'نظرة عامة'], ['accounts', 'الحسابات'], ['plans', 'الخطط والاشتراك'], ['users', 'المستخدمون'],
  ['roles', 'الأدوار والصلاحيات'], ['flags', 'مفاتيح الميزات'], ['audit', 'سجل العمليات'],
  ['health', 'صحة النظام'], ['api', 'مراقبة الـAPI'], ['backups', 'النسخ الاحتياطي'], ['integrations', 'التكاملات'],
] as const;

export default function Platform() {
  const { currency } = useStore();
  const { push } = useToast();
  const [tab, setTab] = useState<typeof TABS[number][0]>('overview');
  const [ov, setOv] = useState<Overview | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [roles, setRoles] = useState<Roles | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [apiStat, setApiStat] = useState<ApiStat | null>(null);
  const [backups, setBackups] = useState<Backup | null>(null);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [newUser, setNewUser] = useState({ name: '', pin: '', role: 'cashier' });

  const load = async () => {
    try {
      const [o, a, p, s, u, r, f] = await Promise.all([
        api<Overview>('/platform/overview'), api<{ accounts: Account[] }>('/platform/accounts'),
        api<{ plans: Plan[] }>('/platform/plans'), api<{ subscriptions: Sub[] }>('/platform/subscription'),
        api<{ users: Staff[] }>('/platform/users'), api<Roles>('/platform/roles'), api<{ flags: Flag[] }>('/platform/flags'),
      ]);
      setOv(o); setAccounts(a.accounts); setPlans(p.plans); setSubs(s.subscriptions); setStaff(u.users); setRoles(r); setFlags(f.flags);
    } catch (e: any) { push(e.message, 'err'); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    (async () => {
      try {
        if (tab === 'audit' && !audit) setAudit(await api<Audit>('/platform/audit?limit=60'));
        if (tab === 'health' && !health) setHealth(await api<Health>('/platform/health'));
        if (tab === 'api' && !apiStat) setApiStat(await api<ApiStat>('/platform/api'));
        if (tab === 'backups' && !backups) setBackups(await api<Backup>('/platform/backups'));
        if (tab === 'integrations' && !integrations.length) setIntegrations((await api<{ integrations: Integration[] }>('/platform/integrations')).integrations);
      } catch (e: any) { push(e.message, 'err'); }
    })();
  }, [tab]);

  const toggleFlag = async (f: Flag) => {
    try {
      await api(`/platform/flags/${f.key}`, { method: 'PUT', body: { enabled: !f.enabled, description: f.description } });
      setFlags((prev) => prev.map((x) => (x.key === f.key ? { ...x, enabled: !x.enabled } : x)));
      push('تم تحديث المفتاح', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const saveRole = async (role: string, perms: string[]) => {
    try {
      await api(`/platform/roles/${role}`, { method: 'PUT', body: { permissions: perms } });
      setRoles(await api<Roles>('/platform/roles'));
      push('تم حفظ صلاحيات الدور', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const createUser = async () => {
    try {
      await api('/platform/users', { method: 'POST', body: newUser });
      setNewUser({ name: '', pin: '', role: 'cashier' });
      setStaff((await api<{ users: Staff[] }>('/platform/users')).users);
      push('تم إنشاء الحساب', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const patchUser = async (id: number, body: any) => {
    try {
      await api(`/platform/users/${id}`, { method: 'PATCH', body });
      setStaff((await api<{ users: Staff[] }>('/platform/users')).users);
      push('تم التحديث', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  const snapshot = async () => {
    try {
      await api('/platform/backups', { method: 'POST', body: { note: 'لقطة من لوحة الإدارة' } });
      setBackups(await api<Backup>('/platform/backups'));
      push('تم تسجيل لقطة', 'ok');
    } catch (e: any) { push(e.message, 'err'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-3 py-2 rounded-xl text-sm font-bold ${tab === k ? 'bg-ember-500 text-white' : 'bg-surface/70 text-ink-500 ring-1 ring-ink-900/5'}`}>{label}</button>
        ))}
      </div>

      {tab === 'overview' && ov && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="المطاعم" value={String(ov.orgs.n)} hint={`${ov.branches.n} فرع · ${ov.branches.active} يعمل`} icon="tables" />
            <Stat label="حسابات الدخول" value={String(ov.users.n)} icon="staff" />
            <Stat label="الطلبات المدفوعة" value={String(ov.orders.n)} hint={money(ov.orders.revenue, currency)} icon="orders" />
            <Stat label="طلبات الـAPI (٢٤ س)" value={String(ov.api_24h.events)} hint={`${ov.api_24h.errors} خطأ`} icon="reports" tone={ov.api_24h.errors > 0 ? 'warn' : 'default'} />
          </div>
          <Card className="p-5">
            <SectionTitle title="الاشتراك الحالي" />
            {ov.subscription ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-bold">{ov.subscription.plan_name}</span>
                <span className="text-ink-500">{ov.subscription.status}</span>
                {ov.subscription.renews_at && <span className="text-ink-400">يتجدد {ov.subscription.renews_at.slice(0, 10)}</span>}
              </div>
            ) : <p className="text-sm text-ink-400">لا اشتراك مسجّل.</p>}
          </Card>
          <Card className="p-5">
            <SectionTitle title="مفاتيح الميزات" sub="إيقاف ميزة يمنعها فوراً من السيرفر" />
            {ov.flags.map((f) => (
              <div key={f.key} className="flex items-center justify-between py-1.5 border-b border-ink-900/5 text-sm">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${f.enabled ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span className="font-mono text-xs">{f.key}</span>
                </div>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${f.enabled ? 'bg-emerald-500/12 text-emerald-700' : 'bg-rose-500/12 text-rose-600'}`}>
                  {f.enabled ? '✓ مفعّل' : '✕ متوقف'}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}

      {tab === 'accounts' && (
        <Card className="p-5">
          <SectionTitle title="حسابات المطاعم" sub="كل صف مطعم على المنصة" />
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">المطعم</th><th className="text-right">الفروع</th><th className="text-right">المستخدمون</th><th className="text-right">الطلبات</th><th className="text-right">الخطة</th><th className="text-right">الحالة</th><th className="text-right">إيقاف</th></tr></thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-t border-ink-900/5">
                    <td className="py-2 font-semibold">{a.name}</td>
                    <td>{a.branches}</td><td>{a.users}</td><td>{a.orders}</td>
                    <td className="text-ink-500">{a.plan_name || '—'}</td>
                    <td className="text-ink-500">{a.subscription_status || '—'}</td>
                    <td>
                      <button onClick={async () => {
                        await api(`/platform/accounts/${a.id}`, { method: 'PATCH', body: { suspended: a.subscription_status !== 'suspended' } });
                        load();
                      }} className={`text-xs font-bold px-2 py-1 rounded-lg ${a.subscription_status === 'suspended' ? 'bg-emerald-500/12 text-emerald-700' : 'bg-rose-500/12 text-rose-600'}`}>
                        {a.subscription_status === 'suspended' ? 'تفعيل' : 'إيقاف'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'plans' && (
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-5">
            <SectionTitle title="الخطط" />
            {plans.map((p) => (
              <div key={p.id} className="py-2 border-b border-ink-900/5 text-sm">
                <div className="flex justify-between"><span className="font-bold">{p.name}</span><span>{money(p.price_monthly, currency)}/شهر</span></div>
                <div className="text-xs text-ink-400">{p.max_branches} فرع · {p.max_users} مستخدم · {p.subscribers} مشترك</div>
              </div>
            ))}
          </Card>
          <Card className="p-5">
            <SectionTitle title="الاشتراكات" />
            {subs.map((s) => (
              <div key={s.id} className="py-2 border-b border-ink-900/5 text-sm flex justify-between">
                <span className="font-semibold">{s.org_name} · {s.plan_name}</span>
                <span className="text-ink-500">{s.status}{s.renews_at ? ` · ${s.renews_at.slice(0, 10)}` : ''}</span>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'users' && (
        <Card className="p-5">
          <SectionTitle title="المستخدمون" sub="هذه حسابات الدخول الفعلية بالرقم السري" />
          <div className="grid md:grid-cols-4 gap-2 mb-3">
            <Field label="الاسم"><input className="field" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} /></Field>
            <Field label="الرقم السري"><input className="field" value={newUser.pin} onChange={(e) => setNewUser({ ...newUser, pin: e.target.value })} inputMode="numeric" /></Field>
            <Field label="الدور">
              <select className="field" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                {(roles?.roles || []).map((r) => <option key={r.role} value={r.role}>{r.role}</option>)}
              </select>
            </Field>
            <div className="flex items-end"><button onClick={createUser} className="w-full px-3 py-2.5 rounded-xl bg-ember-500 text-white text-sm font-bold">إضافة</button></div>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">الاسم</th><th className="text-right">الدور</th><th className="text-right">الفرع</th><th className="text-right">آخر دخول</th><th className="text-right">الحالة</th><th className="text-right">إجراءات</th></tr></thead>
              <tbody>
                {staff.map((u) => (
                  <tr key={u.id} className="border-t border-ink-900/5">
                    <td className="py-2 font-semibold">{u.name}</td>
                    <td>
                      <select className="field py-1 text-xs" value={u.role} onChange={(e) => patchUser(u.id, { role: e.target.value })}>
                        {(roles?.roles || []).map((r) => <option key={r.role} value={r.role}>{r.role}</option>)}
                      </select>
                    </td>
                    <td className="text-ink-500">{u.branch_name || '—'}</td>
                    <td className="text-ink-400 text-xs">{u.last_login_at ? arDateTime(u.last_login_at) : '—'}</td>
                    <td className={u.active ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>{u.active ? 'نشط' : 'موقوف'}</td>
                    <td className="space-x-2 space-x-reverse">
                      <button onClick={() => patchUser(u.id, { active: !u.active })} className="text-xs font-bold px-2 py-1 rounded-lg bg-ink-900/5">{u.active ? 'إيقاف' : 'تفعيل'}</button>
                      <button onClick={() => { const pin = window.prompt('الرقم السري الجديد (٤ إلى ٨ أرقام)'); if (pin) patchUser(u.id, { pin }); }}
                        className="text-xs font-bold px-2 py-1 rounded-lg bg-ember-500/10 text-ember-700">تغيير الرقم</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'roles' && roles && (
        <Card className="p-5">
          <SectionTitle title="الأدوار والصلاحيات" sub="كل تغيير يُطبّق على السيرفر فوراً" />
          <div className="space-y-4">
            {roles.roles.map((r) => (
              <div key={r.role} className="rounded-2xl ring-1 ring-ink-900/8 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">{r.role}</span>
                  <span className="text-xs text-ink-400">{r.effective.length} صلاحية</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {roles.permissions.map((p) => {
                    const on = r.effective.includes(p);
                    return (
                      <button key={p} onClick={() => saveRole(r.role, on ? r.effective.filter((x) => x !== p) : [...r.effective, p])}
                        className={`text-[11px] font-mono px-2 py-1 rounded-lg ${on ? 'bg-ember-500 text-white' : 'bg-ink-900/5 text-ink-400'}`}>{p}</button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'flags' && (
        <Card className="p-5">
          <SectionTitle title="مفاتيح الميزات" sub="الإيقاف يمنع العملية من السيرفر لا من الواجهة فقط" />
          {flags.map((f) => (
            <div key={f.key} className="flex items-center justify-between py-2 border-b border-ink-900/5">
              <div>
                <div className="font-mono text-xs">{f.key}</div>
                <div className="text-xs text-ink-400">{f.description}</div>
              </div>
              <button onClick={() => toggleFlag(f)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${f.enabled ? 'bg-emerald-500/12 text-emerald-700' : 'bg-rose-500/12 text-rose-600'}`}>{f.enabled ? '✓ مفعّل' : '✕ متوقف'}</button>
            </div>
          ))}
        </Card>
      )}

      {tab === 'audit' && audit && (
        <Card className="p-5">
          <SectionTitle title="سجل العمليات" sub="آخر ٦٠ عملية على النظام" />
          <div className="overflow-auto max-h-[520px]">
            <table className="w-full text-sm">
              <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">الوقت</th><th className="text-right">العملية</th><th className="text-right">الكيان</th><th className="text-right">المستخدم</th><th className="text-right">IP</th></tr></thead>
              <tbody>
                {audit.logs.map((l) => (
                  <tr key={l.id} className="border-t border-ink-900/5">
                    <td className="py-1.5 text-xs text-ink-400">{arDateTime(l.created_at)}</td>
                    <td className="font-mono text-xs">{l.action}</td>
                    <td className="text-ink-500 text-xs">{l.entity || '—'} {l.entity_id || ''}</td>
                    <td className="text-ink-500 text-xs">{l.actor || '—'}</td>
                    <td className="text-ink-400 text-xs">{l.ip || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'health' && health && (
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-5">
            <SectionTitle title="صحة النظام" sub={`تحقق ${arDateTime(new Date().toISOString())}`} />
            <div className="space-y-2 text-sm">
              <Row k="قاعدة البيانات" v={health.ok ? 'متصلة' : 'لا'} good={health.ok} />
              <Row k="زمن الاستجابة" v={`${health.latency_ms} مللي`} />
              <Row k="حجم القاعدة" v={health.database_size} />
              <Row k="المنطقة" v={health.region || '—'} />
              <Row k="Node" v={health.node} />
              <Row k="آخر لقطة" v={health.last_backup ? arDateTime(health.last_backup.taken_at) : 'لا يوجد'} />
            </div>
          </Card>
          <Card className="p-5">
            <SectionTitle title="حجم البيانات" />
            <div className="space-y-2 text-sm">
              {Object.entries(health.counts).map(([k, v]) => <Row key={k} k={k} v={String(v)} />)}
            </div>
          </Card>
        </div>
      )}

      {tab === 'api' && apiStat && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="طلبات ٢٤ ساعة" value={String(apiStat.totals.calls)} icon="reports" />
            <Stat label="أخطاء" value={String(apiStat.totals.errors)} tone={apiStat.totals.errors > 0 ? 'warn' : 'default'} icon="alert" />
            <Stat label="متوسط الزمن" value={`${apiStat.totals.avg_ms} مللي`} icon="clock" />
            <Stat label="p95" value={`${apiStat.totals.p95_ms} مللي`} icon="clock" />
          </div>
          <Card className="p-5">
            <SectionTitle title="أكثر المسارات" sub="كل كتابة وكل خطأ مسجّلان؛ القراءات تُسجّل بنسبة ١٠٪" />
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-ink-400 text-xs"><th className="text-right py-2">المسار</th><th className="text-right">النوع</th><th className="text-right">طلبات</th><th className="text-right">أخطاء</th><th className="text-right">متوسط</th></tr></thead>
                <tbody>
                  {apiStat.by_path.map((p, i) => (
                    <tr key={i} className="border-t border-ink-900/5">
                      <td className="py-1.5 font-mono text-xs">{p.path}</td><td className="text-xs">{p.method}</td>
                      <td>{p.calls}</td><td className={p.errors ? 'text-rose-600 font-bold' : ''}>{p.errors}</td><td className="text-ink-500">{p.avg_ms} مللي</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === 'backups' && backups && (
        <Card className="p-5">
          <SectionTitle title="النسخ الاحتياطي" sub={backups.note} action={<button onClick={snapshot} className="px-3 py-1.5 rounded-lg bg-ember-500 text-white text-xs font-bold">سجّل لقطة</button>} />
          {backups.snapshots.length === 0 && <p className="text-sm text-ink-400">لا لقطات بعد.</p>}
          {backups.snapshots.map((s) => (
            <div key={s.id} className="py-2 border-b border-ink-900/5 text-sm">
              <div className="flex justify-between"><span className="font-semibold">{arDateTime(s.taken_at)}</span><span className="text-ink-400 text-xs">{s.note}</span></div>
              <div className="text-xs text-ink-500">{Object.entries(s.payload || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>
            </div>
          ))}
        </Card>
      )}

      {tab === 'integrations' && (
        <Card className="p-5">
          <SectionTitle title="حالة التكاملات" sub="ما هو متصل فعلاً بمفاتيحه، لا ما هو مكتوب في الواجهة" />
          {integrations.map((i) => (
            <div key={i.key} className="flex items-center justify-between py-2 border-b border-ink-900/5 text-sm">
              <div><div className="font-semibold">{i.name}</div><div className="text-xs text-ink-400">{i.note}</div></div>
              <span className={`text-xs font-bold px-2 py-1 rounded-lg ${i.connected ? 'bg-emerald-500/12 text-emerald-700' : 'bg-ink-900/8 text-ink-500'}`}>{i.connected ? 'متصل' : 'غير متصل'}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function Row({ k, v, good }: { k: string; v: string; good?: boolean }) {
  return (
    <div className="flex justify-between border-b border-ink-900/5 py-1.5">
      <span className="text-ink-500">{k}</span>
      <span className={good === undefined ? 'font-semibold' : good ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>{v}</span>
    </div>
  );
}
