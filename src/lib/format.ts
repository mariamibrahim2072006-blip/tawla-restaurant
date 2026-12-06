export const EGP = (v: number | string | null | undefined) => {
  const n = Number(v || 0);
  return n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
};

export const money = (v: number | string | null | undefined, currency = 'ج.م') => `${EGP(v)} ${currency}`;

export const AR_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function todayISO() {
  const d = new Date();
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function arDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${AR_DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

export function arTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h < 12 ? 'ص' : 'م';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${m} ${suffix}`;
}

export function arDateTime(iso?: string | null) {
  if (!iso) return '—';
  return `${arDate(iso)} · ${arTime(iso)}`;
}

export const ORDER_TYPE: Record<string, string> = {
  dine_in: 'صالة',
  takeaway: 'تيك أواي',
  delivery: 'دليفري',
};

export const ORDER_STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: 'جديد', cls: 'bg-ink-100 text-ink-600' },
  preparing: { label: 'قيد التحضير', cls: 'bg-amber-100 text-amber-700' },
  ready: { label: 'جاهز', cls: 'bg-emerald-100 text-emerald-700' },
  served: { label: 'تم التقديم', cls: 'bg-sky-100 text-sky-700' },
  paid: { label: 'مدفوع', cls: 'bg-emerald-600/10 text-emerald-700' },
  cancelled: { label: 'ملغي', cls: 'bg-rose-100 text-rose-600' },
};

export const PAYMENT: Record<string, string> = { cash: 'كاش', card: 'بطاقة', wallet: 'محفظة إلكترونية' };

export const ROLES: { key: string; label: string }[] = [
  { key: 'manager', label: 'مدير' },
  { key: 'cashier', label: 'كاشير' },
  { key: 'waiter', label: 'ويتر' },
  { key: 'kitchen', label: 'مطبخ' },
  { key: 'accountant', label: 'محاسب' },
  { key: 'driver', label: 'دليفري' },
];
export const ROLE_LABEL: Record<string, string> = Object.fromEntries(ROLES.map((r) => [r.key, r.label]));
