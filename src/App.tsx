import { useState } from 'react';
import Layout, { type PageKey } from './components/Layout';
import { ToastHost } from './components/ui';
import { useStore } from './store';
import Login from './pages/Login';
import Cashier from './pages/Cashier';
import Orders from './pages/Orders';
import Tables from './pages/Tables';
import MenuPage from './pages/MenuPage';
import Stock from './pages/Stock';
import Reports from './pages/Reports';
import StaffPage from './pages/StaffPage';

export default function App() {
  const { authed, loading, error, data } = useStore();
  const [page, setPage] = useState<PageKey>('cashier');
  const [cashierTable, setCashierTable] = useState<number | null>(null);

  if (!authed) return <Login />;
  if (loading || !data) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-ember-500 text-white grid place-items-center font-extrabold mb-3 animate-pulse">ط</div>
          <p className="text-sm text-ink-400 font-semibold">{error || 'جاري تحميل البيانات…'}</p>
        </div>
      </div>
    );
  }

  const goCashier = (tableId: number | null) => {
    setCashierTable(tableId);
    setPage('cashier');
  };

  return (
    <Layout page={page} setPage={(p) => { setPage(p); if (p !== 'cashier') setCashierTable(null); }}>
      {page === 'cashier' && <Cashier initialTable={cashierTable} onDone={() => setCashierTable(null)} />}
      {page === 'orders' && <Orders />}
      {page === 'tables' && <Tables onOpenTable={goCashier} />}
      {page === 'menu' && <MenuPage />}
      {page === 'stock' && <Stock />}
      {page === 'reports' && <Reports />}
      {page === 'staff' && <StaffPage />}
    </Layout>
  );
}
