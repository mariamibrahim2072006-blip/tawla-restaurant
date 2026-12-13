// Seeds the public website content for Tawla (phase 3, section 3).
// Idempotent: every insert is guarded, so running it twice changes nothing.
// Content is demo copy for Mariam's portfolio project, not a real restaurant's claims.
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.TAWLA_DATABASE_URL || process.env.DATABASE_URL);

const setSetting = async (key, value) => {
  await sql`insert into settings (key, value) values (${key}, ${value})
    on conflict (key) do update set value = excluded.value`;
};

const CONTENT = {
  tagline: 'مأكولات مشوية على الفحم',
  hero_title: 'طعم الفحم الأصلي، على بعد طلب واحد',
  hero_subtitle: 'كباب وكفتة وفراخ على الفحم، مع مقبلات بيتي وعيش بلدي. اطلب أونلاين، استلم من الفرع أو خلّينا نوصّلك.',
  about_text: 'طاولة مطعم مشويات في جمصة، شغلنا كله على الفحم: لحمة بلدي تتتبّل كل يوم، فراخ تتشوى على مهل، ومقبلات تتعمل في المطبخ مش بره.',
  brand_story:
    'بدأت طاولة من شواية واحدة على ناصية شارع الجمهورية، وبفكرة بسيطة: اللحمة الكويسة مش محتاجة غير ملح وفحم وصبر.\n' +
    'كل يوم الصبح بنختار اللحمة بنفسنا، بنتبّلها على مهل، وبنشوي على فحم طبيعي لأن الطعم ده مش بيتقلد.\n' +
    'النهارده بقى عندنا صالة بتساع ٦٠ فرد، ومطبخ مفتوح تشوف فيه الشواية وهي شغالة، ونفس الفكرة زي ما هي: أكل بسيط، طازة، ومظبوط.',
  history_text:
    '2015 — شواية واحدة وكام طاولة على الرصيف، وأول كباب خرج من مطبخ طاولة.\n' +
    '2018 — افتتحنا الصالة الأولى، وبقى عندنا مطبخ مقفول وصالة داخلية.\n' +
    '2021 — دخلنا التوصيل، وبدأنا نعمل المقبلات والعيش البلدي في المطبخ.\n' +
    '2024 — المنيو بقى ٢٢ صنف، والصالة اتوسّعت لـ ٦٠ فرد.\n' +
    '2026 — النظام بقى أونلاين: منيو، طلبات، وحجز طاولات من الموقع.',
  mission_text: 'إن كل طبق يخرج من مطبخنا يكون طعمه زي أول يوم: لحمة طازة، فحم طبيعي، وتتبيلة معمولة هنا مش جاهزة.',
  vision_text: 'إن طاولة تبقى اسم المشويات اللي الناس في جمصة والمنصورة تثق فيه وتطلبه وهي مطمنة.',
  philosophy_text: 'قليل لكن مظبوط: منيو قصير، كل صنف فيه معمول بإيد حد مسؤول عنه، ومفيش حاجة بنعملها بسرعة على حساب الطعم.',
  sourcing_text:
    'اللحمة من جزار ثابت في المنصورة بنختار منها بنفسنا، الفراخ بلدي طازة يومياً، الخضار من سوق جمصة الصبح، ' +
    'والفحم طبيعي مش مضغوط. التوابل بنطحنها في المطبخ، والعيش البلدي بيتخبز عند فرن جنبنا كل يوم.',
  email: 'hello@tawla.eg',
  instagram: 'https://www.instagram.com/tawla.restaurant',
  facebook: 'https://www.facebook.com/tawla.restaurant',
  tiktok: 'https://www.tiktok.com/@tawla.restaurant',
  whatsapp: '201001234567',
  map_query: 'شارع الجمهورية، جمصة، الدقهلية، مصر',
  hours: 'يومياً من ١٢ الظهر لـ ١ بعد منتصف الليل',
  seo_title: 'طاولة — مشويات على الفحم في جمصة | اطلب أونلاين',
  seo_description: 'مطعم طاولة في جمصة: كباب وكفتة وفراخ على الفحم، مقبلات بيتي، توصيل واستلام، وحجز طاولات أونلاين.',
  seo_keywords: 'مشويات, كباب, كفتة, مطعم جمصة, توصيل أكل, حجز طاولة',
};

// dow: 0 = Sunday … 6 = Saturday. The kitchen closes after midnight, so Friday
// opens late and the rest of the week runs 12:00 → 01:00.
const HOURS = [
  [0, '12:00', '01:00', false],
  [1, '12:00', '01:00', false],
  [2, '12:00', '01:00', false],
  [3, '12:00', '01:00', false],
  [4, '12:00', '01:00', false],
  [5, '13:00', '01:00', false],
  [6, '12:00', '01:00', false],
];

// id, tags, ingredients, kcal, protein, carbs, fat, featured, seasonal, chef_pick
const ITEMS = [
  [1, ['charcoal', 'gluten_free'], 'لحمة بقري بلدي مفرومة، بصل، بقدونس، بهارات طاولة', 520, 34, 6, 40, true, false, true],
  [2, ['charcoal'], 'لحمة بقري مفرومة، بصل، بقدونس، كمون، فلفل أسود', 480, 30, 8, 36, false, false, false],
  [3, ['charcoal', 'gluten_free'], 'صدور فراخ متبّلة بالزبادي والليمون والثوم', 390, 42, 5, 18, true, false, false],
  [4, ['charcoal', 'gluten_free'], 'فراخ بلدي متبّلة، تتشوى على الفحم', 450, 45, 4, 26, false, false, false],
  [5, ['charcoal', 'gluten_free'], 'ريش ضاني متبّلة بالروزماري والثوم', 610, 38, 3, 48, false, true, true],
  [6, [], 'لحمة بقري، خس، طماطم، جبنة شيدر، صوص طاولة، عيش برجر', 640, 32, 46, 36, false, false, false],
  [7, [], 'دبل لحمة بقري، دبل جبنة شيدر، بصل مكرمل، صوص طاولة', 880, 48, 48, 54, true, false, false],
  [8, [], 'صدور فراخ مشوية، مخلل، خس، مايونيز، عيش برجر', 590, 34, 44, 28, false, false, false],
  [9, ['vegan', 'gluten_free'], 'بطاطس طازة مقطعة، ملح، بهارات', 310, 4, 41, 15, false, false, false],
  [10, ['vegan'], 'طحينة سمسم، ليمون، ثوم، ماء', 180, 5, 6, 16, false, false, false],
  [11, ['vegan', 'gluten_free'], 'خس، خيار، طماطم، بصل، ليمون وزيت زيتون', 90, 2, 8, 6, false, false, false],
  [12, ['vegan', 'gluten_free'], 'باذنجان مشوي على الفحم، طحينة، ليمون، ثوم', 150, 4, 10, 11, false, false, false],
  [13, ['vegan'], 'عدس أصفر، بصل، جزر، كمون، ليمون', 210, 9, 30, 6, false, true, false],
  [14, ['vegetarian'], 'أرز مصري، شعرية، بهارات، مكسرات', 340, 6, 58, 9, false, false, false],
  [15, ['vegan', 'gluten_free'], 'شاي أسود، نعناع طازة', 5, 0, 1, 0, false, false, false],
  [16, ['vegan', 'gluten_free'], 'مانجو طازة، سكر، ليمون', 190, 1, 46, 1, false, true, false],
  [17, ['vegan'], 'بيبسي مبردة', 140, 0, 39, 0, false, false, false],
  [18, ['vegan', 'gluten_free'], 'مياه معدنية', 0, 0, 0, 0, false, false, false],
  [19, ['vegan', 'gluten_free'], 'قهوة تركي محمصة، سكر حسب الطلب', 15, 0, 2, 0, false, false, false],
  [20, ['vegetarian'], 'عيش مقلي، لبن، سكر، مكسرات، قشطة', 420, 8, 52, 19, true, false, true],
  [21, ['vegetarian'], 'سميد، سمن، عسل، مكسرات', 360, 5, 48, 16, false, false, false],
  [22, ['vegetarian'], 'لبن، بيض، سكر، فانيلا، كراميل', 280, 6, 38, 11, false, false, false],
];

const ALLERGENS = [
  ['gluten', 'جلوتين'], ['dairy', 'ألبان'], ['nuts', 'مكسرات'], ['sesame', 'سمسم'],
  ['eggs', 'بيض'], ['soy', 'صويا'], ['fish', 'أسماك'], ['shellfish', 'قشريات'],
];
// items whose food genuinely contains these, keyed by allergen code
const ALLERGEN_MAP = {
  gluten: [6, 7, 8, 14, 20, 21, 22],
  dairy: [6, 7, 8, 20, 21, 22],
  nuts: [14, 20, 21],
  sesame: [10],
  eggs: [22],
};

const VARIANTS = [
  [4, [['ربع فرخة', -60], ['نصف فرخة', 0], ['فرخة كاملة', 120]]],
  [14, [['طبق وسط', 0], ['طبق كبير', 20]]],
  [15, [['كوباية', 0], ['كوباية كبيرة', 5]]],
  [16, [['كوباية', 0], ['كوباية كبيرة', 15]]],
  [17, [['وسط', 0], ['كبير', 8]]],
  [20, [['طبق وسط', 0], ['طبق كبير', 30]]],
];

const GROUPS = [
  { key: 'grill', name: 'إضافات الشواية', min: 0, max: 3, required: false,
    options: [['جبنة شيدر', 15], ['صوص باربكيو', 10], ['شطة', 5]],
    items: [1, 2, 3, 4, 5] },
  { key: 'doneness', name: 'درجة التسوية', min: 1, max: 1, required: true,
    options: [['ميديوم', 0], ['ميديوم ويل', 0], ['ويل دون', 0]],
    items: [1, 2, 5, 6, 7] },
  { key: 'burger', name: 'إضافات البرجر', min: 0, max: 3, required: false,
    options: [['جبنة إضافية', 20], ['بيكون', 25], ['بصل مكرمل', 10]],
    items: [6, 7, 8] },
  { key: 'sides', name: 'مع المقبلات', min: 0, max: 2, required: false,
    options: [['طحينة', 25], ['بابا غنوج', 40], ['سلطة خضراء', 35]],
    items: [1, 2, 3, 4, 5, 6, 7, 8] },
];

const CHEFS = [
  ['محمود عبد العال', 'الشيف التنفيذي', '٢٢ سنة في المطابخ المصرية، مسؤول عن التتبيلات والشواية. بيقول إن أسرّر الكباب هي الصبر على الفحم.', '/media/chef-portrait.jpg'],
  ['هبة مصطفى', 'شيف المقبلات', 'مسؤولة عن المقبلات والعيش والسلطات، وبتعمل الطحينة والبابا غنوج في المطبخ كل يوم الصبح.', '/media/gallery-bread.jpg'],
  ['كريم السيد', 'شيف الحلويات', 'عنده ٩ سنين في الحلويات الشرقية، وأم علي بتاعته هي اللي الناس بترجع عشانها.', '/media/dish-dessert.jpg'],
];

const GALLERY = [
  ['الشواية', 'food', '/media/hero-grill.jpg', 'كباب وكفتة وفراخ على الفحم'],
  ['الصالة', 'interior', '/media/hero-interior.jpg', 'الصالة الرئيسية بالليل'],
  ['طبق مشويات', 'food', '/media/dish-mixed.jpg', 'مشويات مشكلة مع الأرز والطحينة'],
  ['دبل تشيز برجر', 'food', '/media/dish-burger.jpg', 'دبل لحمة ودبل جبنة'],
  ['أم علي', 'food', '/media/dish-dessert.jpg', 'أم علي بالمكسرات والقشطة'],
  ['على الطاولة', 'interior', '/media/gallery-table.jpg', 'مقبلات ومشويات على طاولة واحدة'],
  ['عيش ومقبلات', 'food', '/media/gallery-bread.jpg', 'عيش بلدي وطحينة وبابا غنوج'],
  ['الشيف في المطبخ', 'chef', '/media/chef-portrait.jpg', 'الشيف محمود عند الشواية'],
];

const ARTICLES = [
  ['why-charcoal', 'ليه بنشوي على الفحم مش على الغاز؟', 'story', '/media/hero-grill.jpg',
    'الفرق مش في الدخان بس: الفحم بيدي حرارة جافة وقوية تسوّي اللحمة من بره وتسبّها طرية من جوه.',
    'الشواية على الغاز بتسوّي بسرعة، وده مريح، بس الطعم بيطلع مختلف. الفحم بيدي حرارة أعلى وجافة، فالسطح بيتحمر بسرعة والقفل ده بيحفظ العصارة جوه اللحمة.\n\n' +
    'في طاولة بنشوي على فحم طبيعي، وبنستنى الفحم يبقى جمر أحمر من غير لهب قبل ما نحط اللحمة. اللهب بيحرق بره اللحمة قبل ما جواها يستوي.\n\n' +
    'الحاجة التانية هي الصبر: الكباب بياخد ٧ لـ ٩ دقايق على الشواية، وبنقلبه مرة واحدة بس. كل تقليبة زيادة معناها عصارة على الفحم مش في الطبق.'],
  ['tahini-recipe', 'الطحينة بتاعتنا: ٣ مكونات بس', 'recipe', '/media/gallery-bread.jpg',
    'طحينة سمسم، ليمون، وثوم. السر في الترتيب والمية الباردة.',
    'المكونات: كوباية طحينة سمسم، نص كوباية عصير ليمون طازة، فص ثوم صغير، رشة ملح، ومية باردة.\n\n' +
    'الطريقة: بنخلط الطحينة والليمون الأول لوحدهم — الخلطة بتتقلب وتبقى جافة، ده طبيعي. بعدين بنضيف الثوم المدقوق والملح، وبنضيف المية الباردة بالتدريج مع التقليب لحد ما القوام يبقى زي الكريمة.\n\n' +
    'بنقدّمها مع العيش البلدي السخن، وبترش عليها شوية زيت زيتون وبقدونس.'],
  ['new-seasonal-menu', 'منيو الموسم: ريش ضاني وعصير مانجو', 'news', '/media/dish-mixed.jpg',
    'من النهارده: ريش ضاني على الفحم وشوربة عدس، وعصير مانجو طازة بدل الجاهز.',
    'الموسم الجديد وصل: ريش ضاني متبّلة بالروزماري والثوم، شوربة عدس بالليمون، وعصير مانجو طازة بيتعمل في البار كل يوم.\n\n' +
    'الريش بتتقدم مع أرز بالخلطة أو بطاطس، والكمية محدودة يومياً لأنها بتتقطّع طازة كل يوم الصبح.\n\n' +
    'تقدر تلاقي الأصناف الموسمية في المنيو تحت علامة «موسم».'],
  ['inside-our-kitchen', 'جولة في مطبخ طاولة', 'story', '/media/hero-interior.jpg',
    'المطبخ مفتوح على الصالة، وده مش ديكور: تقدر تشوف الشواية وهي شغالة.',
    'لما دخلنا المطبخ المفتوح كان القرار إن الناس تشوف إيه اللي بيحصل. الشواية في النص، والمقبلات على الشمال، والحلويات على اليمين.\n\n' +
    'كل صنف له حد مسؤول عنه، وكل طبق بيتجمّع مرة واحدة قبل ما يخرج. لو حاجة اتأخرت، الشيف بيشوفها على الشاشة قبل ما الطبق يخرج.\n\n' +
    'المطبخ بيقفل ساعة بعد آخر طلب، وبنعمل جرد للمخزون كل يوم بالليل.'],
];

const REVIEWS = [
  ['سارة', 'الكباب طري جداً والفحم باين في الطعم. الحجز من الموقع كان سهل والطاولة كانت جاهزة.', 5],
  ['أحمد', 'دبل تشيز برجر من أحسن اللي أكلتهم في جمصة، والبطاطس سخنة وطازة.', 5],
  ['منة', 'الأكل حلو بس الاستلام اتأخر ١٠ دقايق عن الميعاد، والمقبلات كانت تستاهل الانتظار.', 4],
  ['يوسف', 'أم علي تحفة، والمكان نضيف والخدمة سريعة.', 5],
];

const run = async () => {
  for (const [k, v] of Object.entries(CONTENT)) await setSetting(k, v);

  const [branch] = await sql`select id from branches where deleted_at is null order by id limit 1`;
  if (branch) {
    const [{ n }] = await sql`select count(*)::int as n from branch_hours where branch_id = ${branch.id}`;
    if (n === 0) {
      for (const [dow, opens, closes, closed] of HOURS) {
        await sql`insert into branch_hours (branch_id, dow, opens, closes, closed)
          values (${branch.id}, ${dow}, ${opens}::time, ${closes}::time, ${closed})`;
      }
    }
  }

  for (const [id, tags, ingredients, kcal, protein, carbs, fat, featured, seasonal, chef] of ITEMS) {
    await sql`update menu_items set dietary_tags = ${tags}, ingredients = ${ingredients}, calories = ${kcal},
        protein = ${protein}, carbs = ${carbs}, fat = ${fat}, is_featured = ${featured},
        is_seasonal = ${seasonal}, chef_pick = ${chef}
      where id = ${id}`;
  }

  const allergenId = new Map();
  for (const [code, name] of ALLERGENS) {
    const [row] = await sql`insert into allergens (name, icon) values (${name}, ${code})
      on conflict do nothing returning id`;
    const [found] = row ? [row] : await sql`select id from allergens where name = ${name} limit 1`;
    allergenId.set(code, found.id);
  }
  for (const [code, items] of Object.entries(ALLERGEN_MAP)) {
    for (const itemId of items) {
      await sql`insert into product_allergens (product_id, allergen_id)
        values (${itemId}, ${allergenId.get(code)}) on conflict do nothing`;
    }
  }

  for (const [itemId, rows] of VARIANTS) {
    const [{ n }] = await sql`select count(*)::int as n from product_variants where product_id = ${itemId}`;
    if (n === 0) {
      let sort = 0;
      for (const [name, delta] of rows) {
        await sql`insert into product_variants (product_id, name, price_delta, active)
          values (${itemId}, ${name}, ${delta}, true)`;
        sort += 1;
      }
    }
  }

  for (const g of GROUPS) {
    let [group] = await sql`select id from modifier_groups where name = ${g.name} limit 1`;
    if (!group) {
      [group] = await sql`insert into modifier_groups (name, min_select, max_select, required)
        values (${g.name}, ${g.min}, ${g.max}, ${g.required}) returning id`;
      for (const [name, delta] of g.options) {
        await sql`insert into modifiers (group_id, name, price_delta, active) values (${group.id}, ${name}, ${delta}, true)`;
      }
    }
    for (const itemId of g.items) {
      await sql`insert into product_modifier_groups (product_id, group_id)
        values (${itemId}, ${group.id}) on conflict do nothing`;
    }
  }

  const [{ chefs }] = await sql`select count(*)::int as chefs from site_chefs`;
  if (chefs === 0) {
    let sort = 0;
    for (const [name, role, bio, image] of CHEFS) {
      await sql`insert into site_chefs (name, role, bio, image_url, sort) values (${name}, ${role}, ${bio}, ${image}, ${sort})`;
      sort += 1;
    }
  }

  const [{ gallery }] = await sql`select count(*)::int as gallery from site_gallery`;
  if (gallery === 0) {
    let sort = 0;
    for (const [title, kind, image, caption] of GALLERY) {
      await sql`insert into site_gallery (title, kind, image_url, caption, sort) values (${title}, ${kind}, ${image}, ${caption}, ${sort})`;
      sort += 1;
    }
  }

  const [{ articles }] = await sql`select count(*)::int as articles from site_articles`;
  if (articles === 0) {
    let offset = 0;
    for (const [slug, title, kind, image, excerpt, body] of ARTICLES) {
      await sql`insert into site_articles (slug, title, kind, image_url, excerpt, body, published_at)
        values (${slug}, ${title}, ${kind}, ${image}, ${excerpt}, ${body}, now() - (${offset} || ' days')::interval)`;
      offset += 3;
    }
  }

  const [{ reviews }] = await sql`select count(*)::int as reviews from reviews`;
  if (reviews === 0) {
    for (const [name, comment, rating] of REVIEWS) {
      const [customer] = await sql`insert into customers (org_id, name, phone)
        values ((select id from orgs order by id limit 1), ${name}, ${null}) returning id`;
      await sql`insert into reviews (customer_id, rating, comment, published)
        values (${customer.id}, ${rating}, ${comment}, true)`;
    }
  }

  console.log('site content seeded');
};

run().catch((e) => { console.error(e); process.exit(1); });
