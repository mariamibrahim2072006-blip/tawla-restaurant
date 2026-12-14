import { useState } from 'react';
import Layout, { type PageKey, allowedPages } from './components/Layout';
import { ToastHost } from './components/ui';
import { useStore } from './store';
import Login from './pages/Login';
import Waiter from './pages/Waiter';
import Cashier from './pages/Cashier';
import Kitchen from './pages/Kitchen';
import Orders from './pages/Orders';
import Tables from './pages/Tables';
import Reservations from './pages/Reservations';
import MenuPage from './pages/MenuPage';
import Promotions from './pages/Promotions';
import SiteContent from './pages/SiteContent';
import Stock from './pages/Stock';
import Suppliers from './pages/Suppliers';
import Delivery from './pages/Delivery';
import Customers from './pages/Customers';
import Loyalty from './pages/Loyalty';
import Finance from './pages/Finance';
import Reports from './pages/Reports';
import Insights from './pages/Insights';
import Branches from './pages/Branches';
import Platform from './pages/Platform';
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

  const allowed = allowedPages(data.me.permissions);
  const safePage: PageKey = allowed.includes(page) ? page : ((allowed[0] as PageKey) || 'cashier');

  const goCashier = (tableId: number | null) => {
    setCashierTable(tableId);
    setPage('cashier');
  };

  return (
    <Layout page={safePage} setPage={(p) => { setPage(p); if (p !== 'cashier') setCashierTable(null); }}>
      {safePage === 'waiter' && <Waiter />}
      {safePage === 'cashier' && <Cashier initialTable={cashierTable} onDone={() => setCashierTable(null)} />}
      {safePage === 'kitchen' && <Kitchen />}
      {safePage === 'orders' && <Orders />}
      {safePage === 'tables' && <Tables onOpenTable={goCashier} />}
      {safePage === 'reservations' && <Reservations />}
      {safePage === 'menu' && <MenuPage />}
      {safePage === 'promotions' && <Promotions />}
      {safePage === 'content' && <SiteContent />}
      {safePage === 'stock' && <Stock />}
      {safePage === 'suppliers' && <Suppliers />}
      {safePage === 'delivery' && <Delivery />}
      {safePage === 'customers' && <Customers />}
      {safePage === 'loyalty' && <Loyalty />}
      {safePage === 'finance' && <Finance />}
      {safePage === 'reports' && <Reports />}
      {safePage === 'insights' && <Insights />}
      {safePage === 'branches' && <Branches />}
      {safePage === 'platform' && <Platform />}
      {safePage === 'staff' && <StaffPage />}
    </Layout>
  );
}
