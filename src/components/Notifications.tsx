import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useStore } from '../store';
import { api } from '../lib/api';
import { arTime } from '../lib/format';

type Note = {
  id: number; kind: string; title: string; body: string | null; link: string | null;
  read_at: string | null; created_at: string;
};

const BROWSER_KEY = 'tawla.notify.browser';

export default function Notifications() {
  const { lastEvent, data } = useStore();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Note[]>([]);
  const [unread, setUnread] = useState<number>(data?.notifications_unread || 0);
  const [browser, setBrowser] = useState<boolean>(() => {
    try { return localStorage.getItem(BROWSER_KEY) === 'on'; } catch { return false; }
  });
  const boxRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ notifications: Note[]; unread: number }>('/notifications');
      setItems(res.notifications || []);
      setUnread(res.unread || 0);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  // Every new notification arrives on the realtime channel, so the bell updates
  // without asking, and the browser shows it when the person asked for that.
  useEffect(() => {
    if (!lastEvent || lastEvent.topic !== 'notify') return;
    load();
    const p = lastEvent.payload || {};
    if (browser && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(p.title || 'طاولة', { body: p.body || '', tag: `tawla-${lastEvent.id}` });
      } catch {}
    }
  }, [lastEvent, browser, load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [open]);

  const markAll = async () => {
    try {
      await api('/notifications/read', { method: 'POST', body: {} });
      setItems(items.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
      setUnread(0);
    } catch {}
  };

  const toggleBrowser = async () => {
    const next = !browser;
    if (next && typeof Notification !== 'undefined') {
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm !== 'granted') return;
    }
    setBrowser(next);
    try { localStorage.setItem(BROWSER_KEY, next ? 'on' : 'off'); } catch {}
  };

  return (
    <div className="relative" ref={boxRef}>
      <button onClick={() => { setOpen(!open); if (!open) load(); }}
        title="التنبيهات"
        className="relative grid place-items-center w-10 h-10 rounded-xl bg-surface border border-ink-100 text-ink-500 hover:text-ink-900">
        <Icon name="bell" className="w-[18px] h-[18px]" />
        {unread > 0 && (
          <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-ember-500 text-white text-[10px] font-extrabold grid place-items-center px-1">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-12 z-50 w-[330px] max-w-[92vw] rounded-2xl border border-ink-100 bg-surface shadow-pop overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-100 flex items-center gap-2">
            <span className="font-extrabold text-[13px]">التنبيهات</span>
            {unread > 0 && <span className="chip bg-ember-500/10 text-ember-600">{unread} جديد</span>}
            <div className="flex-1" />
            <button onClick={markAll} className="text-[11px] font-bold text-ink-500 hover:text-ink-900">تعليم الكل كمقروء</button>
          </div>

          <div className="max-h-[60vh] overflow-auto scroll-thin divide-y divide-ink-50">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-ink-400 font-semibold">مفيش تنبيهات جديدة</div>
            ) : items.map((n) => (
              <div key={n.id} className={`px-4 py-2.5 ${n.read_at ? '' : 'bg-ember-500/[0.04]'}`}>
                <div className="flex items-start gap-2">
                  {!n.read_at && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-ember-500 shrink-0" />}
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold text-ink-900 leading-snug">{n.title}</div>
                    {n.body && <div className="text-[11px] text-ink-500 mt-0.5">{n.body}</div>}
                    <div className="text-[10px] text-ink-400 mt-0.5 num">{arTime(n.created_at)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="px-4 py-2.5 border-t border-ink-100 flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-500">تنبيهات المتصفح</span>
            <button onClick={toggleBrowser}
              className={`text-[11px] font-extrabold rounded-lg px-2.5 py-1 ${browser ? 'bg-emerald-600 text-white' : 'bg-ink-100 text-ink-500'}`}>
              {browser ? 'مفعّلة' : 'مغلقة'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
