import { useState } from 'react';
import { api, setToken } from '../lib/api';
import Icon from '../components/Icon';
import { useStore } from '../store';

export default function Login() {
  const { onLoggedIn, settings } = useStore();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (value?: string) => {
    const code = value ?? pin;
    if (code.length < 4) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await api<{ token: string }>('/auth/login', { method: 'POST', body: { pin: code } });
      setToken(res.token);
      onLoggedIn();
    } catch (e: any) {
      setErr(e.message || 'تعذر الدخول');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const press = (d: string) => {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) setTimeout(() => submit(next), 120);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-ink-950 text-white p-12">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-ember-500/25 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-ember-700/20 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="grid place-items-center w-11 h-11 rounded-2xl bg-ember-500 text-gold-300 font-extrabold text-lg font-display ring-1 ring-gold-400/40">ط</div>
            <div>
              <div className="font-extrabold text-xl leading-tight">طاولة</div>
              <div className="text-[11px] text-white/50">نظام إدارة المطاعم</div>
            </div>
          </div>
        </div>
        <div className="relative max-w-md">
          <div className="w-16 h-px bg-gold-400 mb-6" />
          <h1 className="text-[42px] leading-[1.3] text-[#F8F3EA]">كل مطعمك في شاشة واحدة</h1>
          <p className="mt-4 text-white/60 leading-relaxed text-sm">
            كاشير سريع، طاولات، منيو، مخزون بتنبيهات نقص، وتقارير مبيعات يومية — كل البيانات محفوظة في قاعدة بيانات حقيقية.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3 text-[13px]">
            {[
              ['cashier', 'كاشير وطلبات'],
              ['tables', 'إدارة الطاولات'],
              ['stock', 'مخزون وتنبيهات'],
              ['reports', 'تقارير مبيعات'],
            ].map(([icon, label]) => (
              <div key={label} className="flex items-center gap-2.5 rounded-2xl bg-surface/5 border border-white/10 px-3.5 py-3">
                <Icon name={icon} className="w-4 h-4 text-gold-400" />
                <span className="text-white/80 font-semibold">{label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-[11px] text-white/35">© 2026 {settings.restaurant_name || 'طاولة'} — جميع الحقوق محفوظة</div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm animate-in">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="grid place-items-center w-10 h-10 rounded-2xl bg-ember-500 text-gold-300 font-extrabold font-display ring-1 ring-gold-400/40">ط</div>
            <div>
              <div className="font-extrabold">طاولة</div>
              <div className="text-[11px] text-ink-400">نظام إدارة المطاعم</div>
            </div>
          </div>
          <h2 className="text-2xl font-extrabold">أهلاً بعودتك</h2>
          <p className="text-sm text-ink-400 mt-1">أدخل رمز الدخول الخاص بك للمتابعة</p>

          <div className="mt-7 flex items-center justify-center gap-3" dir="ltr">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`w-14 h-16 rounded-2xl border-2 grid place-items-center text-2xl font-extrabold transition
                ${pin.length > i ? 'border-ember-400 bg-ember-50 text-ink-900' : 'border-ink-200 bg-surface text-ink-300'}`}>
                {pin.length > i ? '•' : ''}
              </div>
            ))}
          </div>

          {err && <p className="mt-4 text-center text-sm font-semibold text-rose-600">{err}</p>}

          <div className="mt-6 grid grid-cols-3 gap-2.5" dir="ltr">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} onClick={() => press(d)} disabled={busy}
                className="h-14 rounded-2xl bg-surface border border-ink-200 text-xl font-bold hover:border-ink-300 hover:bg-ink-50 active:scale-95 transition">
                {d}
              </button>
            ))}
            <button onClick={() => setPin('')} className="h-14 rounded-2xl bg-ink-50 text-sm font-bold text-ink-500 hover:bg-ink-100">مسح</button>
            <button onClick={() => press('0')} disabled={busy} className="h-14 rounded-2xl bg-surface border border-ink-200 text-xl font-bold hover:border-ink-300 hover:bg-ink-50 active:scale-95 transition">0</button>
            <button onClick={() => submit()} disabled={busy || pin.length < 4}
              className="h-14 rounded-2xl bg-ember-500 text-white grid place-items-center hover:bg-ember-600 active:scale-95 transition disabled:opacity-40">
              <Icon name="check" className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-6 rounded-2xl bg-ink-50 border border-ink-100 p-3.5">
            <p className="text-[12px] text-ink-500 font-semibold text-center mb-2">رموز الدخول التجريبية</p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-xl bg-surface border border-ink-100 px-3 py-2">
                <span className="text-[13px] font-bold text-ink-700">مدير — كل الصلاحيات</span>
                <span className="num text-sm font-extrabold tracking-widest text-ember-500">1234</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-surface border border-ink-100 px-3 py-2">
                <span className="text-[13px] font-bold text-ink-700">كاشير — الكاشير والطلبات والطاولات</span>
                <span className="num text-sm font-extrabold tracking-widest text-ember-500">2345</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
