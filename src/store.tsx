import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getToken, setToken } from './lib/api';
import { startRealtime, type RealtimeEvent } from './lib/realtime';
import type { Bootstrap } from './types';

type Ctx = {
  data: Bootstrap | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  logout: () => void;
  settings: Record<string, string>;
  currency: string;
  authed: boolean;
  onLoggedIn: () => void;
  /** The newest change the server pushed, so a screen can react to what it cares about. */
  lastEvent: RealtimeEvent | null;
};

const StoreCtx = createContext<Ctx>({} as Ctx);
export const useStore = () => useContext(StoreCtx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authed, setAuthed] = useState(!!getToken());
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setLoading(false);
      setAuthed(false);
      return;
    }
    try {
      const res = await api<Bootstrap>('/bootstrap');
      setData(res);
      setAuthed(true);
      setError(null);
    } catch (e: any) {
      if (e.status === 401) {
        setAuthed(false);
        setData(null);
      } else {
        setError(e.message || 'تعذر تحميل البيانات');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // One realtime connection for the whole app: the counts in the header and every
  // screen follow the server instead of each one polling on its own timer.
  useEffect(() => {
    if (!authed) return;
    let lastRefresh = 0;
    const stop = startRealtime(
      ['order', 'kitchen', 'table', 'reservation', 'delivery', 'stock', 'menu', 'feedback', 'notify'],
      (events) => {
        setLastEvent(events[events.length - 1]);
        const counts = events.some((e) => ['order', 'table', 'reservation', 'delivery', 'stock'].includes(e.topic));
        if (counts && Date.now() - lastRefresh > 2500) {
          lastRefresh = Date.now();
          refresh();
        }
      },
    );
    return stop;
  }, [authed, refresh]);

  const logout = () => {
    setToken(null);
    setAuthed(false);
    setData(null);
  };

  const value = useMemo<Ctx>(() => ({
    data,
    loading,
    error,
    refresh,
    logout,
    settings: data?.settings || {},
    currency: data?.settings?.currency || 'ج.م',
    authed,
    lastEvent,
    onLoggedIn: () => {
      setLoading(true);
      refresh();
    },
  }), [data, loading, error, refresh, authed, lastEvent]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
