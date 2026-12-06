import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getToken, setToken } from './lib/api';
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
};

const StoreCtx = createContext<Ctx>({} as Ctx);
export const useStore = () => useContext(StoreCtx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authed, setAuthed] = useState(!!getToken());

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
    onLoggedIn: () => {
      setLoading(true);
      refresh();
    },
  }), [data, loading, error, refresh, authed]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
