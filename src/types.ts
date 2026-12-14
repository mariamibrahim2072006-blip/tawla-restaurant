export type Staff = { id: number; name: string; role: string; active: boolean };
export type Category = { id: number; name: string; sort: number };
export type MenuItem = {
  id: number; category_id: number | null; name: string; description: string | null;
  price: string; active: boolean; sort: number;
};
export type Ingredient = {
  id: number; name: string; unit: string; qty: string; low_threshold: string; cost_per_unit: string; updated_at: string;
};
export type DiningTable = {
  id: number; label: string; zone: string; seats: number; status: string;
  waiter_id?: number | null; waiter?: string | null;
  order_id?: number | null; order_code?: string | null; order_status?: string | null; order_total?: string | null;
};
export type OrderItem = {
  id: number; order_id: number; item_id: number | null; name: string; price: string; qty: number; notes: string | null; status: string;
};
export type Order = {
  id: number; code: string | null; type: 'dine_in' | 'takeaway' | 'delivery'; table_id: number | null;
  status: 'open' | 'preparing' | 'ready' | 'served' | 'paid' | 'cancelled';
  subtotal: string; discount: string; service: string; tax: string; total: string;
  amount_paid?: string;
  payment_method: string | null; paid_at: string | null; created_at: string;
  customer_name: string | null; customer_phone: string | null; notes: string | null;
  table_label?: string | null; table_zone?: string | null; items_count?: number; items?: OrderItem[];
};
export type Settings = Record<string, string>;
export type Bootstrap = {
  settings: Settings; staff: Staff[]; categories: Category[]; items: MenuItem[];
  tables: DiningTable[]; ingredients: Ingredient[]; low_stock: Ingredient[];
  open_orders: number; notifications_unread?: number; me: { id: number; name: string; role: string; permissions: string[] };
};

export type KitchenItem = {
  id: number; order_id: number; item_id: number | null; name: string; qty: number;
  notes: string | null; status: string; station: string;
  started_at: string | null; ready_at: string | null; prep_minutes: number; allergens: string[];
};
export type KitchenOrder = {
  id: number; code: string | null; type: string; status: string; notes: string | null;
  created_at: string; kitchen_priority: number; kitchen_started_at: string | null;
  kitchen_ready_at: string | null; customer_name: string | null; source: string | null;
  table_label: string | null; table_zone: string | null; items: KitchenItem[];
};
export type KitchenStation = { key: string; label: string };
export type KitchenMetrics = {
  today: { completed: number; avg_minutes: string | number; slowest_minutes: string | number; active: number };
  stations: { station: string; items: number }[];
  delayed: number;
};
