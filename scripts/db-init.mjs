// Creates the TAWLA schema and seeds demo data. Idempotent: existing data is kept.
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}
const sql = neon(url);

async function runSchema() {
  const file = path.join(process.cwd(), 'db', 'schema.sql');
  const text = fs.readFileSync(file, 'utf8').split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  const statements = text
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const st of statements) {
    await sql([st]);
  }
  console.log('schema ready:', statements.length, 'statements');
}

async function seed() {
  const [{ n }] = await sql`select count(*)::int as n from menu_items`;
  if (n > 0) {
    console.log('menu already seeded, skipping');
    return;
  }

  const settings = [
    ['restaurant_name', 'مطعم الطاولة'],
    ['tagline', 'مأكولات مشوية على الفحم'],
    ['service_rate', '12'],
    ['tax_rate', '14'],
    ['currency', 'ج.م'],
    ['phone', '0100 123 4567'],
    ['address', 'شارع الجمهورية، جمصة، الدقهلية'],
  ];
  for (const [k, v] of settings) {
    await sql`insert into settings (key, value) values (${k}, ${v}) on conflict (key) do update set value = excluded.value`;
  }

  const staff = [
    ['أحمد سيد', 'manager', '1234'],
    ['منة الله حسن', 'cashier', '2345'],
    ['كريم فتحي', 'cashier', '3456'],
  ];
  for (const [name, role, pin] of staff) {
    await sql`insert into staff (name, role, pin) values (${name}, ${role}, ${pin})`;
  }

  const cats = ['مشويات', 'برجر', 'مقبلات', 'مشروبات', 'حلويات'];
  const catId = {};
  for (let i = 0; i < cats.length; i++) {
    const [row] = await sql`insert into categories (name, sort) values (${cats[i]}, ${i}) returning id`;
    catId[cats[i]] = row.id;
  }

  const items = [
    ['كباب لحم', 'مشويات', 220, 'لحم بلدي مشوي على الفحم مع طماطم مشوية'],
    ['كفتة مشوية', 'مشويات', 185, 'كفتة لحم مفروم بالبقدونس والبصل'],
    ['شيش طاووق', 'مشويات', 195, 'صدور دجاج متبلة بالزبادي والليمون'],
    ['فراخ مشوية نصف', 'مشويات', 165, 'نصف فرخة مشوية مع توابل المطعم'],
    ['ريش ضاني', 'مشويات', 320, 'ريش ضاني طرية مشوية'],
    ['برجر كلاسيك', 'برجر', 145, 'لحم بقري ١٥٠ جرام، جبنة شيدر، خس وطماطم'],
    ['دبل تشيز برجر', 'برجر', 195, 'قطعتا لحم وجبنة شيدر مضاعفة'],
    ['تشيكن برجر', 'برجر', 135, 'دجاج مقرمش مع صوص الثوم'],
    ['بطاطس مقلية', 'برجر', 55, 'بطاطس مقرمشة مع توابل'],
    ['طحينة', 'مقبلات', 25, 'طحينة بالليمون'],
    ['سلطة خضراء', 'مقبلات', 35, 'خس وطماطم وخيار بصلصة الليمون'],
    ['بابا غنوج', 'مقبلات', 40, 'باذنجان مشوي بالطحينة'],
    ['شوربة عدس', 'مقبلات', 45, 'شوربة عدس بالكمون والليمون'],
    ['أرز بالخلطة', 'مقبلات', 50, 'أرز بالتوابل والمكسرات'],
    ['شاي', 'مشروبات', 15, 'شاي مصري'],
    ['عصير مانجو', 'مشروبات', 45, 'مانجو طازج'],
    ['بيبسي', 'مشروبات', 20, 'علبة ٣٣٠ مل'],
    ['مياه معدنية', 'مشروبات', 10, 'زجاجة ٦٠٠ مل'],
    ['قهوة تركي', 'مشروبات', 25, 'قهوة تركية'],
    ['أم علي', 'حلويات', 65, 'أم علي بالمكسرات'],
    ['بسبوسة', 'حلويات', 40, 'بسبوسة بالسمن البلدي'],
    ['كريم كراميل', 'حلويات', 45, 'كريم كراميل بارد'],
  ];
  const itemId = {};
  for (let i = 0; i < items.length; i++) {
    const [name, cat, price, desc] = items[i];
    const [row] = await sql`insert into menu_items (category_id, name, description, price, sort)
      values (${catId[cat]}, ${name}, ${desc}, ${price}, ${i}) returning id`;
    itemId[name] = row.id;
  }

  const ings = [
    ['لحم بقري', 'كجم', 28, 8, 420],
    ['لحم ضاني', 'كجم', 12, 5, 520],
    ['دجاج', 'كجم', 34, 10, 95],
    ['لحم مفروم', 'كجم', 18, 6, 380],
    ['خبز برجر', 'قطعة', 260, 60, 4],
    ['جبنة شيدر', 'قطعة', 180, 40, 6],
    ['بطاطس', 'كجم', 42, 12, 30],
    ['طماطم', 'كجم', 9, 4, 18],
    ['بصل', 'كجم', 7, 3, 15],
    ['أرز', 'كجم', 25, 8, 32],
    ['عدس', 'كجم', 6, 3, 45],
    ['زيت', 'لتر', 14, 5, 70],
    ['طحينة', 'كجم', 4, 2, 90],
    ['مياه', 'زجاجة', 120, 30, 3],
    ['بيبسي', 'علبة', 96, 24, 9],
    ['مانجو', 'كجم', 5, 3, 55],
    ['شاي', 'كجم', 2.5, 1, 120],
    ['سكر', 'كجم', 12, 4, 28],
    ['لبن', 'لتر', 8, 4, 22],
    ['سميد', 'كجم', 3, 2, 25],
  ];
  const ingId = {};
  for (const [name, unit, qty, low, cost] of ings) {
    const [row] = await sql`insert into ingredients (name, unit, qty, low_threshold, cost_per_unit)
      values (${name}, ${unit}, ${qty}, ${low}, ${cost}) returning id`;
    ingId[name] = row.id;
  }

  const recipes = {
    'كباب لحم': [['لحم بقري', 0.25], ['طماطم', 0.1], ['بصل', 0.05]],
    'كفتة مشوية': [['لحم مفروم', 0.22], ['بصل', 0.06], ['طماطم', 0.08]],
    'شيش طاووق': [['دجاج', 0.25], ['لبن', 0.05]],
    'فراخ مشوية نصف': [['دجاج', 0.5], ['زيت', 0.02]],
    'ريش ضاني': [['لحم ضاني', 0.3]],
    'برجر كلاسيك': [['لحم مفروم', 0.15], ['خبز برجر', 1], ['جبنة شيدر', 1], ['طماطم', 0.05]],
    'دبل تشيز برجر': [['لحم مفروم', 0.3], ['خبز برجر', 1], ['جبنة شيدر', 2], ['طماطم', 0.05]],
    'تشيكن برجر': [['دجاج', 0.15], ['خبز برجر', 1], ['زيت', 0.05]],
    'بطاطس مقلية': [['بطاطس', 0.25], ['زيت', 0.05]],
    'طحينة': [['طحينة', 0.05]],
    'سلطة خضراء': [['طماطم', 0.15], ['بصل', 0.02]],
    'شوربة عدس': [['عدس', 0.08], ['بصل', 0.03]],
    'أرز بالخلطة': [['أرز', 0.12], ['زيت', 0.02]],
    'شاي': [['شاي', 0.005], ['سكر', 0.01]],
    'عصير مانجو': [['مانجو', 0.2], ['سكر', 0.02]],
    'بيبسي': [['بيبسي', 1]],
    'مياه معدنية': [['مياه', 1]],
    'قهوة تركي': [['سكر', 0.005]],
    'أم علي': [['لبن', 0.2], ['سكر', 0.03]],
    'بسبوسة': [['سميد', 0.08], ['سكر', 0.04]],
  };
  for (const [item, rows] of Object.entries(recipes)) {
    for (const [ing, qty] of rows) {
      await sql`insert into recipes (item_id, ingredient_id, qty) values (${itemId[item]}, ${ingId[ing]}, ${qty})`;
    }
  }

  for (let i = 1; i <= 12; i++) {
    const zone = i <= 8 ? 'الصالة' : 'التراس';
    await sql`insert into dining_tables (label, zone, seats) values (${'طاولة ' + i}, ${zone}, ${i % 3 === 0 ? 6 : 4})`;
  }

  // ---- demo sales history (7 days) ----
  const menu = Object.entries(itemId).map(([name, id]) => ({ name, id, price: items.find((x) => x[0] === name)[2] }));
  const methods = ['cash', 'cash', 'cash', 'card', 'wallet'];
  let counter = 0;
  for (let d = 6; d >= 0; d--) {
    const perDay = 9 + Math.floor(Math.random() * 8);
    for (let k = 0; k < perDay; k++) {
      const hour = 12 + Math.floor(Math.random() * 11); // 12:00 - 22:00
      const minute = Math.floor(Math.random() * 60);
      const type = Math.random() < 0.65 ? 'dine_in' : Math.random() < 0.7 ? 'takeaway' : 'delivery';
      const table = type === 'dine_in' ? 1 + Math.floor(Math.random() * 12) : null;
      const picks = [];
      const nItems = 1 + Math.floor(Math.random() * 4);
      for (let j = 0; j < nItems; j++) picks.push(menu[Math.floor(Math.random() * menu.length)]);
      const subtotal = picks.reduce((s, p) => s + p.price, 0);
      const discount = Math.random() < 0.15 ? Math.round(subtotal * 0.1) : 0;
      const net = subtotal - discount;
      const service = Math.round(net * 0.12 * 100) / 100;
      const tax = Math.round((net + service) * 0.14 * 100) / 100;
      const total = Math.round((net + service + tax) * 100) / 100;
      const method = methods[Math.floor(Math.random() * methods.length)];
      const base = new Date(Date.now() - d * 86400000);
      const pad = (x) => String(x).padStart(2, '0');
      const dayStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
      const paidAt = new Date(`${dayStr}T${pad(hour)}:${pad(minute)}:00+02:00`).toISOString();
      const createdStr = new Date(`${dayStr}T${pad(hour)}:00:00+02:00`).toISOString();
      const [ord] = await sql`insert into orders
        (code, type, table_id, status, subtotal, discount, service, tax, total, payment_method, paid_at, created_at, staff_id,
         customer_name, customer_phone)
        values (${'ORD-' + (2000 + counter)}, ${type}, ${table}, 'paid', ${subtotal}, ${discount}, ${service}, ${tax}, ${total},
          ${method},
          ${paidAt}::timestamptz,
          ${createdStr}::timestamptz,
          ${1 + Math.floor(Math.random() * 3)},
          ${type === 'delivery' ? 'عميل توصيل' : null}, ${type === 'delivery' ? '0100' + Math.floor(1000000 + Math.random() * 8999999) : null})
        returning id`;
      for (const p of picks) {
        await sql`insert into order_items (order_id, item_id, name, price, qty) values (${ord.id}, ${p.id}, ${p.name}, ${p.price}, 1)`;
      }
      counter++;
    }
  }
  console.log('seeded demo orders:', counter);
}

await runSchema();
await seed();
const [{ c }] = await sql`select count(*)::int as c from orders`;
console.log('orders in db:', c);
