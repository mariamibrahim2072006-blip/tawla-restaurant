export type Category = { id: number; name: string };

export type Variant = { id: number; name: string; price_delta: number };

export type ModifierOption = { id: number; name: string; price_delta: number };

export type ModifierGroup = {
  id: number;
  name: string;
  required: boolean;
  min: number;
  max: number;
  options: ModifierOption[];
};

export type Item = {
  id: number;
  category_id: number | null;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  prep_minutes: number;
  dietary_tags: string[];
  allergens: string[];
  ingredients: string | null;
  calories: number | null;
  protein: string | null;
  carbs: string | null;
  fat: string | null;
  is_featured: boolean;
  is_seasonal: boolean;
  chef_pick: boolean;
  sold_out: boolean;
  variants: Variant[];
  modifier_groups: ModifierGroup[];
  sold: number;
};

export type Settings = {
  restaurant_name: string;
  currency: string;
  tax_rate: number;
  service_rate: number;
  delivery_fee: number;
  phone: string | null;
  address: string | null;
  hours: string | null;
  hero_title?: string | null;
  hero_subtitle?: string | null;
  about_text?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  seo_keywords?: string | null;
  og_image?: string | null;
};

export type SiteContent = {
  restaurant_name: string;
  tagline: string;
  hero_title: string;
  hero_subtitle: string;
  about_text: string;
  brand_story: string;
  history_text: string;
  mission_text: string;
  vision_text: string;
  philosophy_text: string;
  sourcing_text: string;
  phone: string;
  email: string;
  address: string;
  hours: string;
  map_query: string;
  currency: string;
  social: { instagram: string; facebook: string; tiktok: string; whatsapp: string };
};

export type Chef = { id: number; name: string; role: string | null; bio: string | null; image_url: string | null };

export type GalleryImage = { id: number; title: string | null; kind: string; image_url: string; caption: string | null };

export type ArticleSummary = {
  slug: string;
  title: string;
  kind: string;
  excerpt: string | null;
  image_url: string | null;
  published_at: string;
};

export type Article = ArticleSummary & { body: string | null };

export type Review = {
  id: number;
  rating: number;
  comment: string | null;
  reply: string | null;
  created_at: string;
  name: string;
};

export type DayHours = { dow: number; opens: string; closes: string; closed: boolean };

export type CartLine = {
  key: string;
  item: Item;
  qty: number;
  variant: Variant | null;
  addons: ModifierOption[];
  unit: number;
};

export const money = (v: number | string, currency = 'ج.م') =>
  `${Number(v || 0).toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

export const DIET_LABEL: Record<string, string> = {
  vegan: 'نباتي',
  vegetarian: 'بدون لحوم',
  gluten_free: 'بدون جلوتين',
  charcoal: 'على الفحم',
  spicy: 'حار',
};

export const DAY_NAME: Record<number, string> = {
  6: 'السبت',
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
};

export const KIND_LABEL: Record<string, string> = {
  story: 'حكاية',
  recipe: 'وصفة',
  news: 'خبر',
};
