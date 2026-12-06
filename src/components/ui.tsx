import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import Icon from './Icon';

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <div>
        <h2 className="text-lg font-bold text-ink-900">{title}</h2>
        {sub && <p className="text-xs text-ink-400 mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint, icon, tone = 'default' }: {
  label: string; value: string; hint?: string; icon?: string; tone?: 'default' | 'good' | 'warn' | 'dark';
}) {
  const tones: Record<string, string> = {
    default: 'bg-surface text-ink-900',
    good: 'bg-emerald-50 text-emerald-900',
    warn: 'bg-amber-50 text-amber-900',
    dark: 'bg-ember-500 text-white',
  };
  return (
    <div className={`rounded-2xl p-4 border border-ink-100/70 shadow-card ${tones[tone]}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold opacity-60">{label}</span>
        {icon && <span className={`grid place-items-center w-8 h-8 rounded-xl ${tone === 'dark' ? 'bg-surface/10' : 'bg-ink-50'}`}><Icon name={icon} className="w-4 h-4" /></span>}
      </div>
      <div className="mt-2 text-2xl font-extrabold num">{value}</div>
      {hint && <div className="text-[11px] opacity-50 mt-1">{hint}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'} bg-surface rounded-t-3xl sm:rounded-3xl shadow-pop animate-pop max-h-[92vh] overflow-auto scroll-thin`}>
        <div className="sticky top-0 bg-surface/90 backdrop-blur px-5 py-4 border-b border-ink-100 flex items-center justify-between">
          <h3 className="font-bold text-ink-900">{title}</h3>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400"><Icon name="close" className="w-4 h-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

type ToastItem = { id: number; text: string; tone: 'ok' | 'err' };
const ToastCtx = createContext<{ push: (text: string, tone?: 'ok' | 'err') => void }>({ push: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = (text: string, tone: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p, { id, text, tone }]);
    setTimeout(() => setItems((p) => p.filter((i) => i.id !== id)), 3200);
  };
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 items-center no-print">
        {items.map((i) => (
          <div key={i.id} className={`animate-in rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-pop ${i.tone === 'ok' ? 'bg-ink-950 text-[#F8F3EA]' : 'bg-rose-600 text-white'}`}>
            {i.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block mb-3">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ text, icon = 'box' }: { text: string; icon?: string }) {
  return (
    <div className="py-14 text-center text-ink-400">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-ink-50 grid place-items-center mb-3"><Icon name={icon} className="w-5 h-5" /></div>
      <p className="text-sm font-semibold">{text}</p>
    </div>
  );
}
