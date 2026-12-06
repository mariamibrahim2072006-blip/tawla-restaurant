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
  order_id?: number | null; order_code?: string | null;
};
export type OrderItem = {
  id: number; order_id: number; item_id: number | null; name: string; price: string; qty: number; notes: string | null; status: string;
};
export type Order = {
  id: number; code: string | null; type: 'dine_in' | 'takeaway' | 'delivery'; table_id: number | null;
  status: 'open' | 'preparing' | 'ready' | 'served' | 'paid' | 'cancelled';
  subtotal: string; discount: string; service: string; tax: string; total: string;
  payment_method: string | null; paid_at: string | null; created_at: string;
  customer_name: string | null; customer_phone: string | null; notes: string | null;
  table_label?: string | null; table_zone?: string | null; items_count?: number; items?: OrderItem[];
};
export type Settings = Record<string, string>;
export type Bootstrap = {
  settings: Settings; staff: Staff[]; categories: Category[]; items: MenuItem[];
  tables: DiningTable[]; ingredients: Ingredient[]; low_stock: Ingredient[];
  open_orders: number; me: { id: number; name: string; role: string; permissions: string[] };
};
