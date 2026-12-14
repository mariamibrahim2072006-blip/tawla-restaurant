import { type ReactNode, useState } from 'react';
import Icon from './Icon';
import { useStore } from '../store';
import { arDate, ROLE_LABEL } from '../lib/format';

export type PageKey = 'waiter' | 'cashier' | 'kitchen' | 'orders' | 'tables' | 'reservations' | 'menu' | 'promotions' | 'stock' | 'suppliers' | 'delivery' | 'customers' | 'loyalty' | 'content' | 'finance' | 'reports' | 'insights' | 'branches' | 'platform' | 'staff';

export const NAV: { key: PageKey; label: string; icon: string; perm: string }[] = [
  { key: 'waiter', label: 'الويتر', icon: 'bell', perm: 'tables.write' },
  { key: 'cashier', label: 'الكاشير', icon: 'cashier', perm: 'orders.write' },
  { key: 'kitchen', label: 'شاشة المطبخ', icon: 'orders', perm: 'kitchen.read' },
  { key: 'orders', label: 'الطلبات', icon: 'orders', perm: 'orders.read' },
  { key: 'tables', label: 'الطاولات', icon: 'tables', perm: 'tables.read' },
  { key: 'reservations', label: 'الحجوزات', icon: 'orders', perm: 'tables.read' },
  { key: 'menu', label: 'المنيو', icon: 'menu', perm: 'menu.write' },
  { key: 'promotions', label: 'العروض والكومبو', icon: 'sparkle', perm: 'menu.read' },
  { key: 'stock', label: 'المخزون', icon: 'stock', perm: 'stock.write' },
  { key: 'suppliers', label: 'الموردين والمشتريات', icon: 'box', perm: 'stock.write' },
  { key: 'delivery', label: 'التوصيل', icon: 'box', perm: 'orders.read' },
  { key: 'customers', label: 'العملاء', icon: 'staff', perm: 'customers.read' },
  { key: 'loyalty', label: 'الولاء والعروض', icon: 'sparkle', perm: 'customers.read' },
  { key: 'content', label: 'الموقع والمحتوى', icon: 'menu', perm: 'settings.read' },
  { key: 'finance', label: 'المالية والحسابات', icon: 'cash', perm: 'finance.read' },
  { key: 'reports', label: 'التقارير', icon: 'reports', perm: 'reports.read' },
  { key: 'insights', label: 'ذكاء الأعمال', icon: 'sparkle', perm: 'reports.read' },
  { key: 'branches', label: 'الفروع', icon: 'tables', perm: 'settings.read' },
  { key: 'platform', label: 'إدارة المنصة', icon: 'alert', perm: 'platform.admin' },
  { key: 'staff', label: 'الموظفين', icon: 'staff', perm: 'staff.read' },
];

export const allowedPages = (permissions: string[] = []) =>
  NAV.filter((n) => permissions.includes(n.perm)).map((n) => n.key);

const TITLES: Record<PageKey, { title: string; sub: string }> = {
  waiter: { title: 'الويتر', sub: 'الصالة لحظة بلحظة: الطاولات، النداءات، وطلبات المطبخ' },
  cashier: { title: 'الكاشير', sub: 'أنشئ طلباً جديداً واختر الأصناف' },
  kitchen: { title: 'شاشة المطبخ', sub: 'الطلبات الواردة، المؤقتات، والمحطات' },
  orders: { title: 'الطلبات', sub: 'متابعة الطلبات النشطة وحالتها' },
  tables: { title: 'الطاولات', sub: 'حالة الصالة والتراس لحظة بلحظة' },
  reservations: { title: 'الحجوزات', sub: 'حجوزات اليوم، الصالة، وقائمة الانتظار' },
  menu: { title: 'المنيو', sub: 'الأصناف والأسعار والأقسام' },
  promotions: { title: 'العروض والكومبو', sub: 'الخصومات التلقائية، ساعة السعادة، اشترِ واحصل، والكومبو' },
  stock: { title: 'المخزون', sub: 'كميات المواد الخام وتنبيهات النقص' },
  suppliers: { title: 'الموردين والمشتريات', sub: 'الموردون، أوامر الشراء، والاستلام' },
  delivery: { title: 'التوصيل', sub: 'الطلبات في الطريق، السائقون، المناطق، والأداء' },
  customers: { title: 'العملاء', sub: 'دفتر العملاء، الشرائح، والقيمة مدى الحياة' },
  loyalty: { title: 'الولاء والعروض', sub: 'النقاط، المستويات، القسائم، بطاقات الهدايا، والإحالات' },
  content: { title: 'الموقع والمحتوى', sub: 'البانرات، نصوص الصفحة الرئيسية، وإعدادات البحث' },
  finance: { title: 'المالية والحسابات', sub: 'القيود، قائمة الدخل، الميزانية، والمصروفات' },
  reports: { title: 'تقارير المبيعات', sub: 'أرقام اليوم والفترة السابقة' },
  insights: { title: 'ذكاء الأعمال', sub: 'توقعات المبيعات، احتياج المخزون، هوامش الأصناف، وساعات الذروة' },
  branches: { title: 'الفروع', sub: 'بيانات كل فرع، ساعاته، منيوه وأسعاره، فريقه، ومقارنة الأداء' },
  platform: { title: 'إدارة المنصة', sub: 'الحسابات، الخطط والاشتراك، المستخدمون، الصلاحيات، السجلات، وصحة النظام' },
  staff: { title: 'الموظفين والإعدادات', sub: 'الحسابات والصلاحيات وبيانات المطعم' },
};

export default function Layout({ page, setPage, children }: { page: PageKey; setPage: (p: PageKey) => void; children: ReactNode }) {
  const { data, logout, settings } = useStore();
  const perms = data?.me?.permissions || [];
  const nav = NAV.filter((n) => perms.includes(n.perm));
  const [theme, setTheme] = useState<string>(
    () => (typeof document !== 'undefined' && document.documentElement.dataset.theme) || 'light',
  );
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('tawla-theme', next); } catch {}
    setTheme(next);
  };
  const low = data?.low_stock?.length || 0;
  const open = data?.open_orders || 0;

  return (
    <div className="min-h-screen flex">
      <aside className="hidden lg:flex w-[248px] shrink-0 flex-col bg-ink-950 text-white sticky top-0 h-screen">
        <div className="p-5 flex items-center gap-3 border-b border-white/5">
          <div className="grid place-items-center w-10 h-10 rounded-2xl bg-ember-500 text-gold-300 font-extrabold text-lg font-display ring-1 ring-gold-400/40">ط</div>
          <div className="min-w-0">
            <div className="font-extrabold leading-tight truncate">{settings.restaurant_name || 'مطعم الطاولة'}</div>
            <div className="text-[10px] text-white/40">طاولة · نظام إدارة المطاعم</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-auto scroll-thin">
          {nav.map((n) => {
            const active = page === n.key;
            return (
              <button key={n.key} onClick={() => setPage(n.key)}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition
                  ${active ? 'bg-ember-500 text-white shadow-[0_8px_20px_-10px_rgba(254,125,18,.9)]' : 'text-white/60 hover:text-white hover:bg-surface/5'}`}>
                <Icon name={n.icon} className="w-[18px] h-[18px]" />
                <span className="flex-1 text-right">{n.label}</span>
                {n.key === 'orders' && open > 0 && (
                  <span className={`text-[10px] font-extrabold rounded-full px-1.5 py-0.5 ${active ? 'bg-surface/20' : 'bg-ember-500/20 text-ember-300'}`}>{open}</span>
                )}
                {n.key === 'stock' && low > 0 && (
                  <span className={`text-[10px] font-extrabold rounded-full px-1.5 py-0.5 ${active ? 'bg-surface/20' : 'bg-rose-500/20 text-rose-300'}`}>{low}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/5">
          <div className="rounded-2xl bg-surface/5 p-3 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-ember-500/20 text-ember-300 grid place-items-center font-extrabold text-sm">
              {(data?.me?.name || 'م').slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold truncate">{data?.me?.name}</div>
              <div className="text-[10px] text-white/40">{ROLE_LABEL[data?.me?.role || ''] || data?.me?.role}</div>
            </div>
            <button onClick={logout} title="خروج" className="p-2 rounded-lg text-white/40 hover:text-white hover:bg-surface/10">
              <Icon name="logout" className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-bg/85 backdrop-blur border-b border-ink-100">
          <div className="px-4 sm:px-7 h-16 flex items-center gap-4">
            <div className="min-w-0">
              <h1 className="text-[17px] font-extrabold leading-tight">{TITLES[page].title}</h1>
              <p className="text-[11px] text-ink-400">{TITLES[page].sub}</p>
            </div>
            <div className="flex-1" />
            <div className="hidden md:flex items-center gap-2 rounded-xl bg-surface border border-ink-100 px-3 py-2 text-[12px] font-semibold text-ink-500">
              <Icon name="clock" className="w-4 h-4 text-ink-300" />
              {arDate(new Date().toISOString())}
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-surface border border-ink-100 px-3 py-2 text-[12px] font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-ink-500">طلبات نشطة</span>
              <span className="num font-extrabold text-ink-900">{open}</span>
            </div>
            <button onClick={toggleTheme} title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="grid place-items-center w-10 h-10 rounded-xl bg-surface border border-ink-100 text-ink-500 hover:text-ember-500 hover:border-gold-400 transition">
              {theme === 'dark' ? <Icon name="sun" className="w-[18px] h-[18px]" /> : <Icon name="moon" className="w-[18px] h-[18px]" />}
            </button>
            <button onClick={() => setPage('stock')} className="relative grid place-items-center w-10 h-10 rounded-xl bg-surface border border-ink-100 text-ink-500 hover:text-ink-900">
              <Icon name="bell" className="w-[18px] h-[18px]" />
              {low > 0 && <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-extrabold grid place-items-center px-1">{low}</span>}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-7 pb-24 lg:pb-8">{children}</main>

        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-ink-100 px-2 py-1.5 flex justify-around">
          {nav.slice(0, 5).map((n) => (
            <button key={n.key} onClick={() => setPage(n.key)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[10px] font-bold ${page === n.key ? 'text-ember-600' : 'text-ink-400'}`}>
              <Icon name={n.icon} className="w-5 h-5" />
              {n.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
