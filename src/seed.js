// Seed data: 8 luxury products with 3D model keys, reviews, promos,
// an admin user, and sample orders so the dashboard chart is alive.
const { db, transaction } = require('./db');
const auth = require('./auth');

const PRODUCTS = [
  {
    slug: 'watch-aurelion', name: 'ساعة فاخرة كلاسيكية', name_en: 'Luxury Classic Watch — Datejust Style',
    category: 'ساعات', price: 48500, old_price: 62000, rating: 4.9, reviews_count: 214, stock: 14,
    model_key: 'watch', badge: 'الأكثر مبيعًا', featured: 1,
    description: 'ساعة كلاسيكية فاخرة بسوار ستيل مصقول وإطار مخدد ومينا بتاريخ عند الثالثة وعدسة مكبرة. المجسم المعروض نموذج ثلاثي الأبعاد واقعي والصور لقطات من المجسم نفسه — افحصها من كل زاوية قبل أن تقرر.',
    specs: [['الحركة','أوتوماتيك'],['العلبة','ستيل 36مم'],['المينا','مؤشرات عصوية + تاريخ'],['الزجاج','ياقوتي بعدسة مكبرة'],['السوار','ستيل مصقول'],['المجسم','نموذج 3D واقعي — Yevhen Artamonov (CC BY)']],
    colors: [['مينا فضية','#c0c6ce'],['مينا زرقاء','#1d3a6e'],['مينا سوداء','#1c1e24'],['مينا خضراء','#14532d']],
    images: ['/img/watch-1.jpg','/img/watch-2.jpg','/img/watch-3.jpg'],
  },
  {
    slug: 'headphones-sonaris', name: 'سماعات لاسلكية بعلبة شحن', name_en: 'Wireless Earbuds Pro — Charging Case',
    category: 'صوتيات', price: 9900, old_price: 12400, rating: 4.8, reviews_count: 532, stock: 42,
    model_key: 'headphones', badge: 'جديد', featured: 1,
    description: 'سماعات أذن لاسلكية بإلغاء ضوضاء نشط وعلبة شحن لاسلكية بغطاء مغناطيسي. المجسم المعروض نموذج ثلاثي الأبعاد واقعي والصور لقطات من المجسم نفسه.',
    specs: [['النوع','سماعات أذن لاسلكية'],['إلغاء الضوضاء','ANC نشط'],['البطارية','حتى 30 ساعة مع العلبة'],['الشحن','USB-C + لاسلكي'],['مقاومة الماء','IPX4'],['المجسم','نموذج 3D واقعي — Jed Falcone (CC BY)']],
    colors: [['أبيض لؤلؤي','#f2f2f0']],
    images: ['/img/headphones-1.jpg','/img/headphones-2.jpg','/img/headphones-3.jpg'],
  },
  {
    slug: 'perfume-noir', name: 'عطر نوار أمبريال', name_en: 'NOIR Impérial',
    category: 'عطور', price: 7400, old_price: 9200, rating: 4.9, reviews_count: 389, stock: 67,
    model_key: 'perfume', badge: 'إصدار محدود', featured: 1,
    description: 'عود كمبودي وجلد وعنبر رمادي في تركيبة فرنسية مركزة (Extrait de Parfum). ثبات يتجاوز 12 ساعة وحضور يُلاحَظ قبل أن تتكلم.',
    specs: [['التركيز','Extrait de Parfum 22%'],['الحجم','100 مل'],['المقدمة','برغموت، زعفران'],['القلب','عود، جلد، ورد طائفي'],['القاعدة','عنبر، مسك، خشب الصندل'],['الثبات','12+ ساعة']],
    colors: [['أسود ملكي','#17181c'],['عنبري','#8a4b16'],['زمردي','#0f4d3a'],['عنابي','#5e1224']],
    images: ['/img/perfume-1.jpg','/img/perfume-2.jpg','/img/perfume-3.jpg'],
  },
  {
    slug: 'sneaker-velocity', name: 'حذاء فيلوسيتي إكس', name_en: 'VELOCITY X Runner',
    category: 'أحذية', price: 6850, old_price: 8400, rating: 4.7, reviews_count: 841, stock: 88,
    model_key: 'sneaker', badge: null, featured: 1,
    description: 'نعل كربوني كامل وفرشة رغوية مرتدة بنسبة 87%. حذاء سباقات صُمم ليختفي من قدمك ويبقى أثره في زمنك.',
    specs: [['النعل','لوح كربون كامل'],['الفرشة','رغوة نيتروجين 87% ارتداد'],['الوزن','218 جرام (مقاس 42)'],['الجزء العلوي','شبك تقني قطعة واحدة'],['الاستخدام','سباقات / تدريب يومي'],['المقاسات','40 – 46']],
    colors: [['أصفر برق','#f2b705'],['أبيض نقي','#f2f2f0'],['أحمر ناري','#c1272d'],['أزرق كهربائي','#2456c8']],
    images: ['/img/sneaker-1.jpg','/img/sneaker-2.jpg','/img/sneaker-3.jpg'],
  },
  {
    slug: 'sunglasses-eclipse', name: 'نظارة إكليبس الشمسية', name_en: 'ECLIPSE Aviator',
    category: 'إكسسوارات', price: 4200, old_price: 5600, rating: 4.6, reviews_count: 267, stock: 53,
    model_key: 'sunglasses', badge: null, featured: 0,
    description: 'إطار تيتانيوم بوزن 14 جرامًا وعدسات مستقطبة بحماية UV400 كاملة. تصميم أفياتور خالد بلمسة عصرية حادة.',
    specs: [['الإطار','تيتانيوم ياباني'],['العدسات','مستقطبة UV400'],['الوزن','14 جرام'],['المفصلات','نابضية مرنة'],['الملحقات','علبة جلد + قماشة مايكروفايبر'],['الضمان','سنة']],
    colors: [['ذهبي','#c9a227'],['أسود مطفي','#1e2026'],['فضي','#c0c6ce'],['برونزي','#9a6a3f']],
    images: ['/img/sunglasses-1.jpg','/img/sunglasses-2.jpg','/img/sunglasses-3.jpg'],
  },
  {
    slug: 'chair-milano', name: 'كرسي ميلانو الجلدي', name_en: 'MILANO Lounge Chair',
    category: 'أثاث', price: 34900, old_price: 43000, rating: 4.8, reviews_count: 96, stock: 9,
    model_key: 'chair', badge: 'صناعة يدوية', featured: 0,
    description: 'جلد طبيعي كامل الحبة يُدبغ نباتيًا في توسكانا، وهيكل خشب زان مصمت. كرسي يُبنى ليبقى عقودًا ويزداد جمالًا مع كل سنة.',
    specs: [['الجلد','طبيعي كامل الحبة 1.4مم'],['الهيكل','خشب زان مصمت'],['الحشو','إسفنج عالي الكثافة + ريش'],['الأبعاد','82×84×78 سم'],['التحمل','150 كجم'],['الصناعة','يدوية – إيطاليا']],
    colors: [['بني كونياك','#7a4a26'],['أسود','#232428'],['بيج طبيعي','#cbb593'],['زيتي','#55613f']],
    images: ['/img/chair-1.jpg','/img/chair-2.jpg','/img/chair-3.jpg'],
  },
  {
    slug: 'lamp-lumiere', name: 'مصباح لوميير النحاسي', name_en: 'LUMIÈRE Desk Lamp',
    category: 'إضاءة', price: 3950, old_price: 5100, rating: 4.7, reviews_count: 178, stock: 74,
    model_key: 'lamp', badge: null, featured: 0,
    description: 'نحاس مصقول وذراع متوازنة تتحرك بلمسة إصبع، وإضاءة LED دافئة قابلة للتعتيم بثلاث درجات حرارة لون. منحوتة ضوئية لمكتبك.',
    specs: [['الخامة','نحاس مصقول + ستيل'],['الإضاءة','LED 9W – 800 لومن'],['حرارة اللون','2700K – 5000K'],['التعتيم','لمسي 3 مستويات'],['الارتفاع','58 سم قابل للضبط'],['الضمان','3 سنوات']],
    colors: [['نحاسي','#b08d57'],['أسود مطفي','#22242a'],['أبيض لؤلؤي','#ece7dd'],['ذهبي','#c9a227']],
    images: ['/img/lamp-1.jpg','/img/lamp-2.jpg','/img/lamp-3.jpg'],
  },
  {
    slug: 'backpack-voyager', name: 'حقيبة فوياجر الجلدية', name_en: 'VOYAGER Leather Pack',
    category: 'حقائب', price: 8900, old_price: 11400, rating: 4.8, reviews_count: 312, stock: 31,
    model_key: 'backpack', badge: null, featured: 0,
    description: 'جلد بقري كامل وبطانة قطنية مشمعة، جيب لابتوب مبطن 16 بوصة وسحابات YKK معدنية. رفيق سفر يتحمل المدينة والطريق معًا.',
    specs: [['الجلد','بقري كامل الحبة'],['السعة','22 لتر'],['جيب اللابتوب','حتى 16 بوصة مبطن'],['السحابات','YKK معدنية'],['الوزن','1.4 كجم'],['الضمان','مدى الحياة على الخياطة']],
    colors: [['بني عتيق','#6e4525'],['أسود','#212227'],['كحلي','#27324d'],['زيتي عسكري','#4c5638']],
    images: ['/img/backpack-1.jpg','/img/backpack-2.jpg','/img/backpack-3.jpg'],
  },
  // --- Photogrammetry-scanned REAL products (Poly Haven CC0): the 3D model
  // is a scan of the actual physical item and the photos are renders of that
  // exact model — photo and 3D are the same product, طبق الأصل. ---
  {
    slug: 'camera-vintage-scan', name: 'كاميرا فيلم كلاسيكية', name_en: 'Vintage Film Camera — Real Scan',
    category: 'إلكترونيات', price: 18400, old_price: 23000, rating: 4.9, reviews_count: 87, stock: 6,
    model_key: 'camera', badge: 'مسح حقيقي 3D', featured: 1,
    description: 'كاميرا فيلم كلاسيكية بحزام جلدي وعدسة زجاجية — والمجسم المعروض مسح ضوئي (Photogrammetry) للكاميرا الحقيقية نفسها، والصور لقطات من المجسم ذاته. افحصها من كل زاوية كما لو كانت في يدك.',
    specs: [['النوع','كاميرا فيلم 35مم'],['العدسة','زجاجية قابلة للتبديل'],['الجسم','معدن وجلد'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الحالة','كلاسيكية مُصانة']],
    colors: [['أسود كلاسيكي','#1c1e24']],
    images: ['/img/camera-1.jpg','/img/camera-2.jpg','/img/camera-3.jpg'],
  },
  {
    slug: 'chess-set-scan', name: 'طقم شطرنج خشبي فاخر', name_en: 'Wooden Chess Set — Real Scan',
    category: 'ألعاب', price: 9200, old_price: 11800, rating: 4.8, reviews_count: 143, stock: 12,
    model_key: 'chess', badge: 'مسح حقيقي 3D', featured: 0,
    description: 'رقعة وقطع شطرنج خشبية منحوتة يدويًا بقطع بيضاء وسوداء كاملة. المجسم مسح ضوئي للطقم الحقيقي نفسه والصور من المجسم ذاته — كل قطعة كما هي على الحقيقة.',
    specs: [['الخامة','خشب طبيعي منحوت'],['القطع','32 قطعة كاملة'],['الرقعة','خشبية بإطار'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الاستخدام','لعب وعرض']],
    colors: [['خشب طبيعي','#8a5a33']],
    images: ['/img/chess-1.jpg','/img/chess-2.jpg','/img/chess-3.jpg'],
  },
  {
    slug: 'vase-antique-scan', name: 'مزهرية خزفية أثرية', name_en: 'Antique Ceramic Vase — Real Scan',
    category: 'ديكور', price: 6700, old_price: 8500, rating: 4.7, reviews_count: 64, stock: 8,
    model_key: 'vase', badge: 'مسح حقيقي 3D', featured: 0,
    description: 'مزهرية خزفية بزخارف مرسومة يدويًا وطلاء زجاجي عتيق. المجسم مسح ضوئي للمزهرية الحقيقية نفسها والصور لقطات منه — الزخارف والملمس طبق الأصل.',
    specs: [['الخامة','خزف مطلي زجاجيًا'],['الزخرفة','رسم يدوي'],['الأسلوب','أثري كلاسيكي'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الاستخدام','ديكور وعرض']],
    colors: [['خزفي مزخرف','#7d8aa0']],
    images: ['/img/vase-1.jpg','/img/vase-2.jpg','/img/vase-3.jpg'],
  },
  {
    slug: 'mantel-clock-scan', name: 'ساعة رف كلاسيكية', name_en: 'Mantel Clock — Real Scan',
    category: 'ديكور', price: 5400, old_price: 6900, rating: 4.6, reviews_count: 58, stock: 15,
    model_key: 'mantelclock', badge: 'مسح حقيقي 3D', featured: 0,
    description: 'ساعة رف (مانتل) بإطار كلاسيكي وزجاج أمامي ومينا مرقمة. المجسم مسح ضوئي للساعة الحقيقية نفسها والصور من المجسم ذاته.',
    specs: [['النوع','ساعة رف كلاسيكية'],['المينا','مرقمة تقليدية'],['الزجاج','أمامي شفاف'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الاستخدام','ديكور مكتب ورف']],
    colors: [['كلاسيكي','#5b4632']],
    images: ['/img/mantelclock-1.jpg','/img/mantelclock-2.jpg','/img/mantelclock-3.jpg'],
  },
  {
    slug: 'ukulele-scan', name: 'يوكوليلي خشبي', name_en: 'Wooden Ukulele — Real Scan',
    category: 'موسيقى', price: 4800, old_price: 6200, rating: 4.7, reviews_count: 119, stock: 20,
    model_key: 'ukulele', badge: 'مسح حقيقي 3D', featured: 0,
    description: 'يوكوليلي بجسم خشبي دافئ وأربعة أوتار نايلون. المجسم مسح ضوئي للآلة الحقيقية نفسها والصور لقطات من المجسم ذاته — عروق الخشب كما هي.',
    specs: [['الجسم','خشب طبيعي'],['الأوتار','4 نايلون'],['الحجم','كونسرت'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الاستخدام','عزف وتعليم']],
    colors: [['خشب طبيعي','#a9743f']],
    images: ['/img/ukulele-1.jpg','/img/ukulele-2.jpg','/img/ukulele-3.jpg'],
  },
  {
    slug: 'pocket-watch-scan', name: 'ساعة جيب عتيقة', name_en: 'Vintage Pocket Watch — Real Scan',
    category: 'ساعات', price: 15800, old_price: 19900, rating: 4.9, reviews_count: 73, stock: 5,
    model_key: 'pocketwatch', badge: 'مسح حقيقي 3D', featured: 1,
    description: 'ساعة جيب عتيقة بعلبة معدنية منقوشة ومينا كلاسيكية وعقارب أصلية. المجسم مسح ضوئي للساعة الحقيقية نفسها والصور لقطات من المجسم ذاته — قطعة اقتناء تُفحص من كل زاوية.',
    specs: [['النوع','ساعة جيب عتيقة'],['العلبة','معدنية منقوشة'],['المينا','كلاسيكية مرقمة'],['المجسم','مسح ضوئي لمنتج حقيقي'],['الصور','لقطات من نفس المجسم'],['الحالة','قطعة اقتناء']],
    colors: [['معدني عتيق','#9a8a6a']],
    images: ['/img/pocketwatch-1.jpg','/img/pocketwatch-2.jpg','/img/pocketwatch-3.jpg'],
  },
  {
    slug: 'phone-pro', name: 'هاتف ذكي برو', name_en: 'Smartphone Pro — Titanium',
    category: 'إلكترونيات', price: 52900, old_price: 58900, rating: 4.9, reviews_count: 763, stock: 26,
    model_key: 'phone', badge: 'جديد', featured: 1,
    description: 'هاتف رائد بشاشة دائمة التشغيل وكاميرا احترافية ثلاثية وهيكل معدني مصقول. المجسم المعروض نموذج ثلاثي الأبعاد واقعي والصور لقطات من المجسم نفسه — لفّه وافحصه من كل جهة.',
    specs: [['الشاشة','6.1 بوصة OLED 120Hz'],['الكاميرا','ثلاثية 48MP + تقريب بصري'],['الهيكل','معدني مصقول'],['التخزين','256GB'],['الشحن','سريع + لاسلكي مغناطيسي'],['المجسم','نموذج 3D واقعي — mister dude (CC BY)']],
    colors: [['أسود فحمي','#23252b']],
    images: ['/img/phone-1.jpg','/img/phone-2.jpg','/img/phone-3.jpg'],
  },
];

const REVIEW_POOL = [
  ['سارة محمود', 5, 'الجودة فاقت توقعاتي، والتغليف نفسه تجربة فاخرة. التوصيل وصل قبل الموعد بيوم.'],
  ['كريم الشاذلي', 5, 'اشتريتها هدية وكانت أجمل هدية قدمتها. التفاصيل مدروسة بشكل مذهل.'],
  ['منى عبد الرحمن', 4, 'منتج ممتاز والسعر مبرر تمامًا مقارنة بالجودة. أتمنى ألوانًا إضافية.'],
  ['يوسف حمدي', 5, 'تجربة شراء راقية من أول نقرة لحد الاستلام. أكيد هكررها.'],
  ['هالة إبراهيم', 5, 'الصور لا تنصف المنتج على الحقيقة. خامة وتشطيب من مستوى آخر.'],
  ['عمر فاروق', 4, 'أداء ممتاز بعد شهر استخدام مكثف. خدمة العملاء ردت في دقائق.'],
];

function insertProduct(p) {
  const r = db.prepare(`INSERT INTO products
    (slug,name,name_en,category,price,old_price,rating,reviews_count,stock,model_key,badge,featured,description,specs,colors,images)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(p.slug, p.name, p.name_en, p.category, p.price, p.old_price, p.rating,
      p.reviews_count, p.stock, p.model_key, p.badge, p.featured, p.description,
      JSON.stringify(p.specs), JSON.stringify(p.colors), JSON.stringify(p.images));
  return Number(r.lastInsertRowid);
}

function seed() {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (existing > 0) {
    // Idempotent top-up: add any catalog products missing from an existing
    // DB (e.g. newly added scanned products) without touching orders/users.
    const have = new Set(db.prepare('SELECT slug FROM products').all().map(r => r.slug));
    const missing = PRODUCTS.filter(p => !have.has(p.slug));
    // Refresh catalog copy for products whose model/content changed
    // (watch → Datejust, headphones → earbuds) without touching stock/orders.
    const REFRESH = new Set(['watch-aurelion', 'headphones-sonaris']);
    transaction(() => {
      const upd = db.prepare(`UPDATE products SET name=?,name_en=?,category=?,price=?,old_price=?,
        model_key=?,badge=?,featured=?,description=?,specs=?,colors=?,images=? WHERE slug=?`);
      for (const p of PRODUCTS) {
        if (REFRESH.has(p.slug) && have.has(p.slug)) {
          upd.run(p.name, p.name_en, p.category, p.price, p.old_price, p.model_key,
            p.badge, p.featured, p.description, JSON.stringify(p.specs),
            JSON.stringify(p.colors), JSON.stringify(p.images), p.slug);
        }
      }
    });
    if (missing.length === 0) return { seeded: false };
    transaction(() => {
      const insR = db.prepare('INSERT INTO reviews (product_id, author, rating, text) VALUES (?,?,?,?)');
      missing.forEach((p, i) => {
        const id = insertProduct(p);
        for (let k = 0; k < 3; k++) {
          const [author, rating, text] = REVIEW_POOL[(i * 3 + k) % REVIEW_POOL.length];
          insR.run(id, author, rating, text);
        }
      });
    });
    console.log(`Added ${missing.length} new products to existing catalog: ${missing.map(p => p.slug).join(', ')}`);
    return { seeded: false, added: missing.length };
  }

  transaction(() => {
    const insP = db.prepare(`INSERT INTO products
      (slug,name,name_en,category,price,old_price,rating,reviews_count,stock,model_key,badge,featured,description,specs,colors,images)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const ids = {};
    for (const p of PRODUCTS) {
      const r = insP.run(p.slug, p.name, p.name_en, p.category, p.price, p.old_price, p.rating,
        p.reviews_count, p.stock, p.model_key, p.badge, p.featured, p.description,
        JSON.stringify(p.specs), JSON.stringify(p.colors), JSON.stringify(p.images));
      ids[p.slug] = Number(r.lastInsertRowid);
    }

    const insR = db.prepare('INSERT INTO reviews (product_id, author, rating, text) VALUES (?,?,?,?)');
    let reviewCount = 0;
    PRODUCTS.forEach((p, i) => {
      for (let k = 0; k < 3; k++) {
        const [author, rating, text] = REVIEW_POOL[(i * 3 + k) % REVIEW_POOL.length];
        insR.run(ids[p.slug], author, rating, text);
        reviewCount++;
      }
    });

    db.prepare('INSERT INTO promos (code, percent) VALUES (?,?)').run('AHMED10', 10);
    db.prepare('INSERT INTO promos (code, percent) VALUES (?,?)').run('LUXE20', 20);
    db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?,?,?)')
      .run('admin', auth.hashPassword('1234'), 'admin');

    // Sample orders over the last 14 days so the admin chart/KPIs are alive.
    const names = ['أحمد سامي','نور الدين علي','ريم خالد','طارق حسن','دينا وليد','مازن إيهاب','لمى سامح','زياد عمرو'];
    const cities = ['القاهرة','الجيزة','الإسكندرية','المنصورة','طنطا','أسيوط'];
    const statuses = ['delivered','delivered','shipped','processing','pending'];
    const insO = db.prepare(`INSERT INTO orders
      (order_number,customer_name,phone,email,address,city,payment,subtotal,discount,shipping,tax,total,promo,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now', ?))`);
    const insI = db.prepare('INSERT INTO order_items (order_id, product_id, name, color, qty, price) VALUES (?,?,?,?,?,?)');
    let orderCount = 0;
    for (let d = 13; d >= 0; d--) {
      const perDay = 1 + ((d * 7) % 3);
      for (let k = 0; k < perDay; k++) {
        const p = PRODUCTS[(d * 3 + k * 5) % PRODUCTS.length];
        const qty = 1 + ((d + k) % 2);
        const subtotal = p.price * qty;
        const shipping = subtotal >= 20000 ? 0 : 150;
        const tax = Math.round(subtotal * 0.14);
        const total = subtotal + shipping + tax;
        const num = `LX-${1000 + orderCount}`;
        const r = insO.run(num, names[(d + k) % names.length], '01001234567', 'customer@example.com',
          'شارع التحرير، عمارة 12', cities[(d + k) % cities.length], k % 2 ? 'card' : 'cod',
          subtotal, 0, shipping, tax, total, null, statuses[(d + k) % statuses.length], `-${d} days`);
        insI.run(Number(r.lastInsertRowid), ids[p.slug], p.name, p.colors[0][0], qty, p.price);
        orderCount++;
      }
    }
    seed.counts = { products: PRODUCTS.length, reviews: reviewCount, orders: orderCount };
  });

  const c = seed.counts;
  console.log(`Seeded ${c.products} products, ${c.reviews} reviews, ${c.orders} sample orders, 2 promos, admin user. LUMIÈRE 3D Store running on http://localhost:3000 — admin: /admin (admin/1234)`);
  return { seeded: true, ...c };
}

if (require.main === module) seed();
module.exports = { seed, PRODUCTS };
