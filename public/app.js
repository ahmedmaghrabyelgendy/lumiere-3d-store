// LUMIÈRE storefront — SPA router, cart/wishlist/compare state, all pages.
import { Viewer, attachViewerTools } from './viewer.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const money = (n) => new Intl.NumberFormat('ar-EG').format(n) + ' ج.م';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stars = (r) => '★★★★★'.slice(0, Math.round(r)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r));

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حدث خطأ غير متوقع');
  return data;
}

/* ---------------- state ---------------- */
const store = {
  get cart() { try { return JSON.parse(localStorage.getItem('lx_cart')) || []; } catch { return []; } },
  set cart(v) { localStorage.setItem('lx_cart', JSON.stringify(v)); },
  get wishlist() { try { return JSON.parse(localStorage.getItem('lx_wish')) || []; } catch { return []; } },
  set wishlist(v) { localStorage.setItem('lx_wish', JSON.stringify(v)); },
  get compare() { try { return JSON.parse(localStorage.getItem('lx_compare')) || []; } catch { return []; } },
  set compare(v) { localStorage.setItem('lx_compare', JSON.stringify(v)); },
};
let PRODUCTS = [];
const byId = (id) => PRODUCTS.find(p => p.id === id);
const bySlug = (slug) => PRODUCTS.find(p => p.slug === slug);

function toast(msg, icon = '◆') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="t-ico">${icon}</span><span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 360); }, 3400);
}

function updateBadges() {
  const cartN = store.cart.reduce((s, i) => s + i.qty, 0);
  const cc = $('#cartCount'), wc = $('#wishCount');
  cc.textContent = cartN; cc.hidden = !cartN;
  wc.textContent = store.wishlist.length; wc.hidden = !store.wishlist.length;
}

function addToCart(product, colorName, qty = 1, openDrawer = true) {
  const cart = store.cart;
  const color = colorName || product.colors[0][0];
  const line = cart.find(i => i.id === product.id && i.color === color);
  if (line) line.qty = Math.min(10, line.qty + qty);
  else cart.push({ id: product.id, color, qty });
  store.cart = cart;
  updateBadges(); renderDrawer();
  toast(`أُضيف «${product.name}» إلى السلة`, '🛍');
  if (openDrawer) openCartDrawer();
}
function toggleWish(id) {
  const w = store.wishlist;
  const i = w.indexOf(id);
  if (i >= 0) { w.splice(i, 1); toast('أُزيل من المفضلة', '♡'); }
  else { w.push(id); toast('أُضيف إلى المفضلة', '♥'); }
  store.wishlist = w; updateBadges();
  return i < 0;
}
function toggleCompare(id) {
  const c = store.compare;
  const i = c.indexOf(id);
  if (i >= 0) c.splice(i, 1);
  else {
    if (c.length >= 3) { toast('يمكن مقارنة 3 منتجات كحد أقصى', '⚠'); return false; }
    c.push(id); toast('أُضيف إلى المقارنة', '⚖');
  }
  store.compare = c;
  return i < 0;
}

/* ---------------- product card ---------------- */
function productCard(p, i = 0) {
  const wished = store.wishlist.includes(p.id);
  const compared = store.compare.includes(p.id);
  return `
  <article class="p-card glass reveal" style="transition-delay:${(i % 4) * 70}ms">
    <div class="p-media">
      <a href="/product/${p.slug}" data-link><img src="${p.images[0]}" alt="${esc(p.name)}" loading="lazy"></a>
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      ${p.discount_pct ? `<span class="badge badge-off">خصم ${p.discount_pct}%</span>` : ''}
      <span class="p-3d-tag">◆ مجسم 3D تفاعلي</span>
      <div class="p-actions">
        <button class="tool-btn ${wished ? 'wished' : ''}" data-act="wish" data-id="${p.id}" title="المفضلة">${wished ? '♥' : '♡'}</button>
        <button class="tool-btn ${compared ? 'on' : ''}" data-act="compare" data-id="${p.id}" title="قارن">⚖</button>
        <button class="tool-btn" data-act="quick" data-id="${p.id}" title="عرض سريع">◉</button>
      </div>
    </div>
    <div class="p-body">
      <span class="p-cat">${esc(p.category)}</span>
      <a href="/product/${p.slug}" data-link><h3 class="p-name">${esc(p.name)}</h3></a>
      <span class="p-name-en">${esc(p.name_en)}</span>
      <div class="p-meta"><span class="stars">${stars(p.rating)}</span><span>${p.rating} (${p.reviews_count} تقييم)</span></div>
      <span class="stock-note ${p.stock <= 15 ? 'low' : ''}">${p.stock <= 15 ? `⚠ تبقّى ${p.stock} فقط` : '● متوفر في المخزون'}</span>
      <div class="p-foot">
        <div class="p-price-box">
          ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span>` : ''}
          <span class="price">${money(p.price)}</span>
        </div>
        <button class="add-btn" data-act="add" data-id="${p.id}" title="أضف إلى السلة">＋</button>
      </div>
    </div>
  </article>`;
}

function bindCardActions(root) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const p = byId(Number(btn.dataset.id));
    if (!p) return;
    if (btn.dataset.act === 'add') addToCart(p);
    if (btn.dataset.act === 'wish') { const on = toggleWish(p.id); btn.classList.toggle('wished', on); btn.textContent = on ? '♥' : '♡'; }
    if (btn.dataset.act === 'compare') btn.classList.toggle('on', toggleCompare(p.id));
    if (btn.dataset.act === 'quick') openQuickView(p);
  });
}

/* ---------------- viewers lifecycle ---------------- */
let viewers = [];
function mountViewer(container, modelKey, opts) {
  const v = new Viewer(container, modelKey, opts);
  attachViewerTools(container, v);
  viewers.push(v);
  return v;
}
function destroyViewers() { viewers.forEach(v => v.dispose()); viewers = []; }

function observeReveals(root = document) {
  const io = new IntersectionObserver((es) => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  $$('.reveal', root).forEach(el => io.observe(el));
  // safety: never leave content invisible if the observer is throttled
  setTimeout(() => $$('.reveal', root).forEach(el => el.classList.add('visible')), 1400);
}
function animateCounters(root = document) {
  $$('[data-count]', root).forEach(el => {
    const target = Number(el.dataset.count);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 1600);
        const eased = 1 - Math.pow(1 - k, 3);
        el.textContent = new Intl.NumberFormat('ar-EG').format(Math.round(target * eased));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    // safety: show the final value even if rAF/observer is throttled
    setTimeout(() => {
      if (el.textContent === '0' || el.textContent === '٠')
        el.textContent = new Intl.NumberFormat('ar-EG').format(target);
    }, 2600);
  });
}

/* -------- 3D service showcase banner (home + product page) -------- */
function showcase3d(compact = false) {
  return `
  <div class="showcase-3d ${compact ? 'compact' : ''} reveal">
    <span class="eyebrow">خدمة المجسمات ثلاثية الأبعاد ◆ 3D Product Showcase</span>
    <h2>عندك منتج؟ نحوّله لمجسم 3D يفحصه عميلك بنفسه</h2>
    <p>ابعتلنا <b>فيديو بطيء ٣٦٠° حوالين منتجك، أو صور من جميع الجوانب</b>، وهنحوّله لمجسم
    ثلاثي الأبعاد تفاعلي طبق الأصل يقدر عميلك يلفّه ويفحصه من كل زاوية زي ما بتعمل هنا
    بالضبط — ألوان تتبدل، إضاءة استوديو، وتقريب يكشف أدق التفاصيل. تجربة تبيع قبل ما العميل يلمس المنتج.</p>
    <div class="steps-3d">
      <div class="step-3d"><span class="step-ico">🎥</span><b>١ · فيديو ٣٦٠° أو صور</b>
        <small>صوّر منتجك بالموبايل: فيديو بطيء تلفّ بيه حوالين المنتج دورة كاملة، أو صور من الأمام والخلف والجوانب والأعلى — الاتنين ينفعوا، بدون معدات خاصة</small></div>
      <span class="step-arrow">←</span>
      <div class="step-3d"><span class="step-ico">🧊</span><b>٢ · نبني المجسم 3D</b>
        <small>نحوّل الفيديو أو الصور لمجسم ثلاثي الأبعاد طبق الأصل بخامات وألوان مطابقة لمنتجك الحقيقي</small></div>
      <span class="step-arrow">←</span>
      <div class="step-3d"><span class="step-ico">🛍️</span><b>٣ · عرض تفاعلي في متجرك</b>
        <small>مجسم خفيف وسريع يندمج في صفحة منتجك — عميلك يلفّ ويفحص ويقرر بثقة</small></div>
    </div>
  </div>`;
}

/* ---------------- HOME ---------------- */
const CAT_ICONS = { 'ساعات': '⌚', 'صوتيات': '🎧', 'عطور': '✦', 'أحذية': '👟', 'إكسسوارات': '🕶', 'أثاث': '🛋', 'إضاءة': '💡', 'حقائب': '🎒' };

async function pageHome(app) {
  const featured = PRODUCTS.filter(p => p.featured);
  const heroProduct = featured[0] || PRODUCTS[0];
  app.innerHTML = `
  <section class="hero"><div class="wrap hero-grid">
    <div class="hero-copy">
      <span class="eyebrow">تشكيلة 2026 الفاخرة</span>
      <h1>فخامة تُرى<br>من <span class="gold-grad">كل زاوية</span></h1>
      <p>كل قطعة في لوميير تُعرض بمجسم ثلاثي الأبعاد تفاعلي: أدرها، قرّب منها، وبدّل ألوانها وإضاءتها قبل أن تقرر. لأن الفخامة الحقيقية لا تُوصف… بل تُفحص.</p>
      <div class="hero-cta">
        <a class="btn btn-gold" href="/catalog" data-link>تسوق التشكيلة ◆</a>
        <a class="btn btn-ghost" href="/product/${heroProduct.slug}" data-link>جرّب المجسم ثلاثي الأبعاد</a>
      </div>
      <div class="hero-trust">
        <span><b>شحن مجاني</b>للطلبات فوق 20,000 ج.م</span>
        <span><b>إرجاع 30 يومًا</b>بدون أسئلة</span>
        <span><b>ضمان دولي</b>على كل القطع</span>
      </div>
    </div>
    <div>
      <div class="viewer-shell hero-viewer" id="heroViewer">
        <div class="viewer-tag"><div class="en" id="heroEn">${esc(heroProduct.name_en)}</div><div class="ar" id="heroAr">${esc(heroProduct.name)}</div></div>
      </div>
      <div class="hero-switcher" id="heroSwitcher">
        ${featured.map((p, i) => `<button class="chip ${i === 0 ? 'active' : ''}" data-hero="${p.slug}">${esc(p.name)}</button>`).join('')}
      </div>
    </div>
  </div></section>

  <section class="section" style="padding-top:26px"><div class="wrap">
    ${showcase3d()}
  </div></section>

  <section class="section" style="padding-top:6px"><div class="wrap">
    <div class="stats-band" id="statsBand">
      ${[0, 1, 2, 3].map(() => '<div class="stat-card glass skeleton" style="height:128px"></div>').join('')}
    </div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="section-head reveal">
      <div><span class="eyebrow">تصفح حسب الفئة</span><h2>عوالم من الحرفية</h2></div>
      <a class="btn btn-ghost btn-sm" href="/catalog" data-link>كل المنتجات ←</a>
    </div>
    <div class="cat-grid" id="catGrid"></div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="section-head reveal">
      <div><span class="eyebrow">مختارات المحررين</span><h2>قطع مميزة</h2></div>
      <div class="carousel-btns">
        <button class="icon-btn" id="carPrev" aria-label="السابق">→</button>
        <button class="icon-btn" id="carNext" aria-label="التالي">←</button>
      </div>
    </div>
    <div class="carousel"><div class="carousel-track" id="featuredTrack">
      ${featured.concat(PRODUCTS.filter(p => !p.featured)).map((p, i) => productCard(p, i)).join('')}
    </div></div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="section-head reveal">
      <div><span class="eyebrow">آراء عملائنا</span><h2>ثقة تُبنى بالتجربة</h2></div>
    </div>
    <div class="testi-grid">
      ${[
        ['سارة محمود', 'القاهرة', 'أدرت الساعة في المجسم ثلاثي الأبعاد وبدّلت لونها ثلاث مرات قبل الشراء. وصلتني مطابقة تمامًا لما رأيته، والتغليف وحده يستحق الاحتفاظ به.'],
        ['كريم الشاذلي', 'الإسكندرية', 'تجربة شراء لم أرَ مثلها في أي متجر عربي. جودة المنتج والاهتمام بالتفاصيل من مستوى دور الأزياء العالمية.'],
        ['منى عبد الرحمن', 'الجيزة', 'طلبت العطر هدية لوالدتي، ووصل في يومين بعلبة هدايا فاخرة وبطاقة مكتوبة بخط اليد. عميلة دائمة من اليوم.'],
      ].map(([n, c, t], i) => `
        <div class="testi glass reveal" style="transition-delay:${i * 90}ms">
          <span class="stars">★★★★★</span><p>«${t}»</p>
          <div class="testi-who"><span class="avatar">${n[0]}</span><div><b>${n}</b><br><small style="color:var(--muted)">${c} · عملية شراء موثقة</small></div></div>
        </div>`).join('')}
    </div>
  </div></section>`;

  const viewer = mountViewer($('#heroViewer'), heroProduct.model_key, { color: heroProduct.colors[0][1] });
  $('#heroSwitcher').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hero]');
    if (!btn) return;
    const p = bySlug(btn.dataset.hero);
    $$('#heroSwitcher .chip').forEach(c => c.classList.toggle('active', c === btn));
    viewer.setModel(p.model_key, p.colors[0][1]);
    $('#heroEn').textContent = p.name_en;
    $('#heroAr').textContent = p.name;
  });

  const track = $('#featuredTrack');
  $('#carNext').onclick = () => track.scrollBy({ left: -340, behavior: 'smooth' });
  $('#carPrev').onclick = () => track.scrollBy({ left: 340, behavior: 'smooth' });
  bindCardActions(track);

  const [{ categories }, stats] = await Promise.all([api('/api/categories'), api('/api/stats')]);
  $('#catGrid').innerHTML = categories.map((c, i) => `
    <div class="cat-card glass reveal" style="transition-delay:${i * 60}ms" data-cat="${esc(c.category)}">
      <div class="ico">${CAT_ICONS[c.category] || '◆'}</div><b>${esc(c.category)}</b><span>${c.count} منتج</span>
    </div>`).join('');
  $('#catGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-cat]');
    if (card) navigate('/catalog?category=' + encodeURIComponent(card.dataset.cat));
  });
  $('#statsBand').innerHTML = [
    [stats.orders, 'طلب تم توصيله'], [stats.reviews, 'تقييم موثق'],
    [stats.products, 'قطعة فاخرة'], [stats.countries, 'دولة نخدمها'],
  ].map(([n, l]) => `<div class="stat-card glass reveal"><div class="stat-num" data-count="${n}">0</div><div class="stat-label">${l}</div></div>`).join('');
  observeReveals(app); animateCounters(app);
}

/* ---------------- CATALOG ---------------- */
async function pageCatalog(app, params) {
  const { categories } = await api('/api/categories');
  const state = {
    category: params.get('category') || 'الكل',
    q: params.get('q') || '', sort: 'featured',
    max: Math.max(...PRODUCTS.map(p => p.price)),
  };
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">التشكيلة الكاملة</span><h1>المنتجات</h1>
    <p>كل منتج بمجسم ثلاثي الأبعاد تفاعلي، وصوره لقطات من المجسم نفسه. اضغط ◉ للعرض السريع دون مغادرة الصفحة.</p></div>
    <section class="section" style="padding-top:26px"><div class="catalog-layout">
      <aside class="filters glass">
        <h3>تصفية</h3>
        <div class="filter-group"><label>الفئة</label>
          <div class="cat-list" id="catList">
            <button data-cat="الكل" class="${state.category === 'الكل' ? 'active' : ''}">الكل <span>${PRODUCTS.length}</span></button>
            ${categories.map(c => `<button data-cat="${esc(c.category)}" class="${state.category === c.category ? 'active' : ''}">${CAT_ICONS[c.category] || ''} ${esc(c.category)} <span>${c.count}</span></button>`).join('')}
          </div>
        </div>
        <div class="filter-group"><label>الحد الأقصى للسعر</label>
          <input type="range" id="priceRange" min="3000" max="${state.max}" step="500" value="${state.max}">
          <div class="range-vals"><span>3,000 ج.م</span><b id="priceVal">${money(state.max)}</b></div>
        </div>
        <div class="filter-group"><label>ترتيب حسب</label>
          <select class="select" id="sortSel">
            <option value="featured">المميزة أولًا</option>
            <option value="popular">الأكثر تقييمًا</option>
            <option value="rating">الأعلى تقييمًا</option>
            <option value="price-asc">السعر: من الأقل</option>
            <option value="price-desc">السعر: من الأعلى</option>
            <option value="name">الاسم</option>
          </select>
        </div>
        <button class="btn btn-ghost btn-block btn-sm" id="resetFilters">إعادة تعيين الفلاتر</button>
      </aside>
      <div>
        <div class="catalog-toolbar">
          <div class="search-inline"><span>⌕</span><input id="catSearch" type="search" placeholder="ابحث بالاسم أو الفئة…" value="${esc(state.q)}"></div>
          <span class="results-count" id="resultsCount"></span>
        </div>
        <div class="product-grid" id="catalogGrid"></div>
      </div>
    </div></section>
  </div>`;

  const grid = $('#catalogGrid');
  bindCardActions(grid);
  async function refresh() {
    grid.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton" style="height:420px"></div>').join('');
    const qs = new URLSearchParams({ category: state.category, q: state.q, sort: state.sort, max: state.max });
    const { products } = await api('/api/products?' + qs);
    $('#resultsCount').textContent = `${products.length} منتج`;
    grid.innerHTML = products.length
      ? products.map((p, i) => productCard(p, i)).join('')
      : `<div class="empty-state" style="grid-column:1/-1"><div class="big">◆</div><h3>لا توجد نتائج مطابقة</h3><p>جرّب توسيع نطاق السعر أو تغيير الفئة.</p></div>`;
    observeReveals(grid);
  }
  $('#catList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    $$('#catList button').forEach(b => b.classList.toggle('active', b === btn));
    refresh();
  });
  let debounce;
  $('#catSearch').addEventListener('input', (e) => { clearTimeout(debounce); debounce = setTimeout(() => { state.q = e.target.value; refresh(); }, 260); });
  $('#priceRange').addEventListener('input', (e) => {
    state.max = Number(e.target.value);
    $('#priceVal').textContent = money(state.max);
    clearTimeout(debounce); debounce = setTimeout(refresh, 200);
  });
  $('#sortSel').addEventListener('change', (e) => { state.sort = e.target.value; refresh(); });
  $('#resetFilters').onclick = () => navigate('/catalog');
  await refresh();
}

/* ---------------- PRODUCT DETAIL ---------------- */
async function pageProduct(app, slug) {
  app.innerHTML = '<div class="wrap section"><div class="skeleton" style="height:560px"></div></div>';
  let data;
  try { data = await api('/api/products/' + encodeURIComponent(slug)); }
  catch { app.innerHTML = `<div class="wrap empty-state"><div class="big">◆</div><h2>المنتج غير موجود</h2><p><a href="/catalog" data-link style="color:var(--gold2)">عودة إلى المنتجات</a></p></div>`; return; }
  const p = data.product;
  let colorIdx = 0, qty = 1;

  app.innerHTML = `
  <div class="wrap">
    <nav class="breadcrumb"><a href="/" data-link>الرئيسية</a> ← <a href="/catalog" data-link>المنتجات</a> ←
      <a href="/catalog?category=${encodeURIComponent(p.category)}" data-link>${esc(p.category)}</a> ← <span>${esc(p.name)}</span></nav>
    <div class="detail-grid">
      <div>
        <div class="viewer-shell detail-viewer" id="detailViewer">
          <div class="viewer-tag"><div class="en">${esc(p.name_en)}</div><div class="ar">مجسم ثلاثي الأبعاد</div></div>
        </div>
        <p class="viewer-note">مجسم تفاعلي للعرض — والصور بالأسفل لقطات من المجسم نفسه. منتجك الحقيقي يُبنى طبق الأصل من صورك من جميع الجوانب أو فيديو ٣٦٠° حوله.</p>
        <div class="gallery" id="gallery">
          ${p.images.map((src, i) => `<button class="${i === 0 ? 'active' : ''}" data-img="${src}"><img src="${src}" alt="${esc(p.name)} صورة ${i + 1}"></button>`).join('')}
          <button data-img="3d" class="active-3d" title="المجسم ثلاثي الأبعاد" style="display:grid;place-items:center;background:var(--surface);color:var(--gold2);font-weight:700">◆ 3D</button>
        </div>
        <div id="photoStage" hidden style="margin-top:14px;border-radius:22px;overflow:hidden;border:1px solid var(--border-soft)">
          <img id="photoImg" alt="${esc(p.name)}" style="width:100%;aspect-ratio:4/3;object-fit:cover">
        </div>
        ${showcase3d(true)}
      </div>
      <div class="detail-info">
        <span class="p-cat">${esc(p.category)} ${p.badge ? '· ' + esc(p.badge) : ''}</span>
        <h1>${esc(p.name)}</h1>
        <div class="en">${esc(p.name_en)}</div>
        <div class="p-meta" style="margin-top:12px"><span class="stars">${stars(p.rating)}</span>
          <span>${p.rating} · ${p.reviews_count} تقييم موثق</span>
          <span class="stock-note ${p.stock <= 15 ? 'low' : ''}">${p.stock <= 15 ? `⚠ تبقّى ${p.stock} فقط في المخزون` : '● متوفر'}</span></div>
        <div class="detail-price">
          <span class="price">${money(p.price)}</span>
          ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span><span class="chip active">وفّر ${p.discount_pct}%</span>` : ''}
        </div>
        <p class="detail-desc">${esc(p.description)}</p>

        <div class="opt-label">اللون — يتبدل على المجسم فورًا</div>
        <div class="swatches" id="swatches">
          ${p.colors.map(([name, hex], i) => `<button class="swatch ${i === 0 ? 'active' : ''}" data-color="${i}" title="${esc(name)}"><i style="background:${hex}"></i></button>`).join('')}
        </div>
        <div class="color-name" id="colorName">${esc(p.colors[0][0])}</div>

        <div class="buy-row">
          <div class="qty-ctrl">
            <button id="qtyMinus" aria-label="إنقاص">−</button><output id="qtyOut">1</output><button id="qtyPlus" aria-label="زيادة">＋</button>
          </div>
          <button class="btn btn-gold" id="addBtn">أضف إلى السلة 🛍</button>
          <button class="icon-toggle ${store.wishlist.includes(p.id) ? 'on' : ''}" id="wishBtn" title="المفضلة">${store.wishlist.includes(p.id) ? '♥' : '♡'}</button>
          <button class="icon-toggle ${store.compare.includes(p.id) ? 'on' : ''}" id="compareBtn" title="قارن">⚖</button>
        </div>
        <button class="btn btn-ghost btn-block" id="buyNow" style="margin-top:14px">اشترِ الآن — إتمام فوري</button>

        <div class="perks">
          <div class="perk glass"><b>🚚</b>شحن مجاني فوق 20,000 ج.م</div>
          <div class="perk glass"><b>↩</b>إرجاع خلال 30 يومًا</div>
          <div class="perk glass"><b>🛡</b>ضمان دولي معتمد</div>
        </div>
      </div>
    </div>

    <div class="tabs">
      <button class="chip active" data-tab="specs">المواصفات</button>
      <button class="chip" data-tab="reviews">التقييمات (${data.reviews.length})</button>
    </div>
    <div id="tab-specs">
      <table class="specs-table glass">${p.specs.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    </div>
    <div id="tab-reviews" hidden>
      ${data.reviews.map(r => `
        <div class="review-card glass">
          <div class="testi-who"><span class="avatar">${esc(r.author[0])}</span>
            <div><b>${esc(r.author)}</b><br><span class="stars">${stars(r.rating)}</span>
            <small style="color:var(--muted)"> · عملية شراء موثقة</small></div></div>
          <p>${esc(r.text)}</p>
        </div>`).join('')}
    </div>

    <section class="section">
      <div class="section-head reveal"><div><span class="eyebrow">قد يعجبك أيضًا</span><h2>منتجات ذات صلة</h2></div></div>
      <div class="product-grid" id="relatedGrid">${data.related.map((r, i) => productCard(r, i)).join('')}</div>
    </section>
  </div>`;

  const viewer = mountViewer($('#detailViewer'), p.model_key, { color: p.colors[0][1] });
  bindCardActions($('#relatedGrid'));
  observeReveals(app);

  $('#swatches').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    colorIdx = Number(btn.dataset.color);
    $$('#swatches .swatch').forEach(s => s.classList.toggle('active', s === btn));
    $('#colorName').textContent = p.colors[colorIdx][0];
    viewer.setColor(p.colors[colorIdx][1]);
  });
  $('#gallery').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-img]');
    if (!btn) return;
    $$('#gallery button').forEach(b => b.classList.toggle('active', b === btn));
    const stage = $('#photoStage');
    if (btn.dataset.img === '3d') { stage.hidden = true; $('#detailViewer').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else { $('#photoImg').src = btn.dataset.img; stage.hidden = false; stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  });
  $('#qtyPlus').onclick = () => { qty = Math.min(10, qty + 1); $('#qtyOut').textContent = qty; };
  $('#qtyMinus').onclick = () => { qty = Math.max(1, qty - 1); $('#qtyOut').textContent = qty; };
  $('#addBtn').onclick = () => addToCart(p, p.colors[colorIdx][0], qty);
  $('#buyNow').onclick = () => { addToCart(p, p.colors[colorIdx][0], qty, false); navigate('/checkout'); };
  $('#wishBtn').onclick = (e) => { const on = toggleWish(p.id); e.currentTarget.classList.toggle('on', on); e.currentTarget.textContent = on ? '♥' : '♡'; };
  $('#compareBtn').onclick = (e) => e.currentTarget.classList.toggle('on', toggleCompare(p.id));
  $$('.tabs .chip').forEach(chip => chip.onclick = () => {
    $$('.tabs .chip').forEach(c => c.classList.toggle('active', c === chip));
    $('#tab-specs').hidden = chip.dataset.tab !== 'specs';
    $('#tab-reviews').hidden = chip.dataset.tab !== 'reviews';
  });
}

/* ---------------- cart helpers ---------------- */
function cartLines() {
  return store.cart.map(i => ({ ...i, product: byId(i.id) })).filter(i => i.product);
}
function cartTotals(promoPercent = 0) {
  const subtotal = cartLines().reduce((s, i) => s + i.product.price * i.qty, 0);
  const discount = Math.round(subtotal * promoPercent / 100);
  const shipping = subtotal === 0 || (subtotal - discount) >= 20000 ? 0 : 150;
  const tax = Math.round((subtotal - discount) * 0.14);
  return { subtotal, discount, shipping, tax, total: subtotal - discount + shipping + tax };
}
function summaryHTML(t, promoCode) {
  const remaining = Math.max(0, 20000 - (t.subtotal - t.discount));
  const pct = Math.min(100, ((t.subtotal - t.discount) / 20000) * 100);
  return `
    ${remaining > 0
      ? `<p style="color:var(--muted);font-size:14px">أضف منتجات بقيمة <b style="color:var(--gold2)">${money(remaining)}</b> لتحصل على شحن مجاني</p>
         <div class="progress-ship"><i style="width:${pct}%"></i></div>`
      : '<p style="color:var(--ok);font-weight:700">🎉 حصلت على شحن مجاني</p>'}
    <div class="sum-row"><span>المجموع الفرعي</span><span>${money(t.subtotal)}</span></div>
    ${t.discount ? `<div class="sum-row"><span>خصم ${esc(promoCode || '')}</span><span style="color:var(--ok)">− ${money(t.discount)}</span></div>` : ''}
    <div class="sum-row"><span>الشحن</span><span>${t.shipping === 0 ? '<span class="free">مجاني</span>' : money(t.shipping)}</span></div>
    <div class="sum-row"><span>ضريبة القيمة المضافة 14%</span><span>${money(t.tax)}</span></div>
    <div class="sum-row total"><span>الإجمالي</span><span>${money(t.total)}</span></div>`;
}
function qtyMiniHTML(i) {
  return `<span class="qty-mini">
    <button data-qty="-1" data-id="${i.id}" data-color="${esc(i.color)}">−</button>
    <output>${i.qty}</output>
    <button data-qty="1" data-id="${i.id}" data-color="${esc(i.color)}">＋</button></span>`;
}
function bindQtyControls(root, rerender) {
  root.addEventListener('click', (e) => {
    const q = e.target.closest('[data-qty]');
    const rm = e.target.closest('[data-remove]');
    let cart = store.cart;
    if (q) {
      const line = cart.find(i => i.id === Number(q.dataset.id) && i.color === q.dataset.color);
      if (line) line.qty = Math.max(1, Math.min(10, line.qty + Number(q.dataset.qty)));
    } else if (rm) {
      cart = cart.filter(i => !(i.id === Number(rm.dataset.remove) && i.color === rm.dataset.color));
      toast('أُزيل المنتج من السلة', '🗑');
    } else return;
    store.cart = cart; updateBadges(); renderDrawer(); rerender?.();
  });
}

/* ---------------- CART PAGE ---------------- */
function pageCart(app) {
  const lines = cartLines();
  if (!lines.length) {
    app.innerHTML = `<div class="wrap empty-state section"><div class="big">🛍</div>
      <h2>سلتك فارغة</h2><p style="margin:12px 0 24px">اكتشف التشكيلة وجرّب المجسمات ثلاثية الأبعاد.</p>
      <a class="btn btn-gold" href="/catalog" data-link>تصفح المنتجات</a></div>`;
    return;
  }
  let promo = JSON.parse(sessionStorage.getItem('lx_promo') || 'null');
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">خطوة أخيرة قبل الفخامة</span><h1>سلة التسوق</h1></div>
    <section class="section" style="padding-top:24px"><div class="cart-layout">
      <div id="cartLines">
        ${lines.map(i => `
        <div class="cart-line glass">
          <a href="/product/${i.product.slug}" data-link><img src="${i.product.images[0]}" alt="${esc(i.product.name)}"></a>
          <div class="grow">
            <h4>${esc(i.product.name)}</h4>
            <div class="sub">${esc(i.product.name_en)} · اللون: ${esc(i.color)}</div>
            <div style="margin-top:10px;display:flex;gap:16px;align-items:center">
              ${qtyMiniHTML(i)}
              <button class="remove-btn" data-remove="${i.id}" data-color="${esc(i.color)}">إزالة</button>
            </div>
          </div>
          <div style="text-align:end"><div class="price">${money(i.product.price * i.qty)}</div>
          <div class="sub" style="color:var(--muted);font-size:13px">${money(i.product.price)} للقطعة</div></div>
        </div>`).join('')}
        <a href="/catalog" data-link style="color:var(--gold2);font-weight:600">→ متابعة التسوق</a>
      </div>
      <aside class="summary-card glass">
        <h3>ملخص الطلب</h3>
        <div id="summaryBox"></div>
        <div class="promo-row">
          <input id="promoInput" placeholder="كود الخصم (جرّب AHMED10)" value="${promo ? esc(promo.code) : ''}">
          <button class="btn btn-ghost btn-sm" id="promoBtn">تطبيق</button>
        </div>
        <a class="btn btn-gold btn-block" href="/checkout" data-link>إتمام الشراء ◆</a>
        <p style="color:var(--muted);font-size:13px;text-align:center;margin-top:14px">دفع آمن · إرجاع خلال 30 يومًا · ضمان دولي</p>
      </aside>
    </div></section>
  </div>`;
  const renderSummary = () => { $('#summaryBox').innerHTML = summaryHTML(cartTotals(promo?.percent || 0), promo?.code); };
  renderSummary();
  bindQtyControls($('#cartLines'), () => pageCart(app));
  $('#promoBtn').onclick = async () => {
    const code = $('#promoInput').value.trim();
    if (!code) return;
    try {
      promo = await api('/api/promo/validate', { method: 'POST', body: JSON.stringify({ code }) });
      sessionStorage.setItem('lx_promo', JSON.stringify(promo));
      toast(`تم تطبيق خصم ${promo.percent}%`, '🎟');
    } catch (e) { promo = null; sessionStorage.removeItem('lx_promo'); toast(e.message, '⚠'); }
    renderSummary();
  };
}

/* ---------------- CHECKOUT ---------------- */
function pageCheckout(app) {
  const lines = cartLines();
  if (!lines.length) { navigate('/cart'); return; }
  const promo = JSON.parse(sessionStorage.getItem('lx_promo') || 'null');
  const t = cartTotals(promo?.percent || 0);
  let payment = 'cod';
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">إتمام الطلب</span><h1>بيانات الشحن والدفع</h1></div>
    <section class="section" style="padding-top:24px"><div class="cart-layout">
      <form id="checkoutForm" class="glass" style="border-radius:var(--radius);padding:30px" novalidate>
        <div class="form-grid">
          <div class="field"><label>الاسم بالكامل *</label><input name="customer_name" placeholder="مثال: أحمد محمد" required><p class="hint">من فضلك أدخل الاسم</p></div>
          <div class="field"><label>رقم الهاتف *</label><input name="phone" placeholder="01xxxxxxxxx" inputmode="tel" required><p class="hint">أدخل رقم هاتف مصري صحيح (11 رقمًا يبدأ بـ 01)</p></div>
          <div class="field full"><label>البريد الإلكتروني</label><input name="email" type="email" placeholder="name@example.com"><p class="hint">بريد إلكتروني غير صالح</p></div>
          <div class="field"><label>المحافظة / المدينة *</label>
            <select name="city" required><option value="">اختر المدينة</option>
            ${['القاهرة','الجيزة','الإسكندرية','المنصورة','طنطا','أسيوط','الفيوم','بورسعيد','الإسماعيلية','أخرى'].map(c => `<option>${c}</option>`).join('')}
            </select><p class="hint">اختر المدينة</p></div>
          <div class="field"><label>العنوان بالتفصيل *</label><input name="address" placeholder="الشارع، رقم العمارة، الشقة" required><p class="hint">أدخل العنوان</p></div>
        </div>
        <div class="opt-label">طريقة الدفع</div>
        <div class="pay-options">
          <div class="pay-opt active" data-pay="cod"><b>💵 الدفع عند الاستلام</b><span>ادفع نقدًا أو بالبطاقة عند وصول طلبك</span></div>
          <div class="pay-opt" data-pay="card"><b>💳 بطاقة بنكية</b><span>فيزا / ماستركارد — دفع تجريبي آمن</span></div>
        </div>
        <div id="cardFields" hidden style="margin-top:18px">
          <div class="form-grid">
            <div class="field full"><label>رقم البطاقة</label><input name="card" placeholder="4242 4242 4242 4242" inputmode="numeric" maxlength="19"><p class="hint">أدخل 16 رقمًا</p></div>
            <div class="field"><label>تاريخ الانتهاء</label><input name="exp" placeholder="MM/YY" maxlength="5"><p class="hint">صيغة MM/YY</p></div>
            <div class="field"><label>CVV</label><input name="cvv" placeholder="123" maxlength="3" inputmode="numeric"><p class="hint">3 أرقام</p></div>
          </div>
        </div>
        <button class="btn btn-gold btn-block" type="submit" id="placeOrder" style="margin-top:28px;padding:16px">تأكيد الطلب — ${money(t.total)}</button>
      </form>
      <aside class="summary-card glass">
        <h3>طلبك (${lines.reduce((s, i) => s + i.qty, 0)} قطعة)</h3>
        ${lines.map(i => `<div class="mini-line"><img src="${i.product.images[0]}" alt="">
          <div class="grow"><h5>${esc(i.product.name)}</h5><div class="sub">${esc(i.color)} × ${i.qty}</div></div>
          <b>${money(i.product.price * i.qty)}</b></div>`).join('')}
        <div style="margin-top:16px">${summaryHTML(t, promo?.code)}</div>
      </aside>
    </div></section>
  </div>`;

  $$('.pay-opt').forEach(opt => opt.onclick = () => {
    payment = opt.dataset.pay;
    $$('.pay-opt').forEach(o => o.classList.toggle('active', o === opt));
    $('#cardFields').hidden = payment !== 'card';
  });
  const cardInput = $('[name=card]');
  cardInput.addEventListener('input', () => {
    cardInput.value = cardInput.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
  });

  $('#checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const val = (n) => f.elements[n].value.trim();
    let ok = true;
    const mark = (n, valid) => { f.elements[n].closest('.field').classList.toggle('invalid', !valid); if (!valid) ok = false; };
    mark('customer_name', val('customer_name').length >= 3);
    mark('phone', /^01[0-9]{9}$/.test(val('phone').replace(/\s/g, '')));
    mark('email', !val('email') || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email')));
    mark('city', !!val('city'));
    mark('address', val('address').length >= 6);
    if (payment === 'card') {
      mark('card', val('card').replace(/\s/g, '').length === 16);
      mark('exp', /^(0[1-9]|1[0-2])\/\d{2}$/.test(val('exp')));
      mark('cvv', /^\d{3}$/.test(val('cvv')));
    }
    if (!ok) { toast('راجع الحقول المحددة بالأحمر', '⚠'); return; }

    const btn = $('#placeOrder');
    btn.disabled = true; btn.textContent = 'جارٍ تأكيد الطلب…';
    try {
      const order = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: val('customer_name'), phone: val('phone'), email: val('email'),
          address: val('address'), city: val('city'), payment,
          promo: promo?.code || null,
          items: lines.map(i => ({ product_id: i.id, color: i.color, qty: i.qty })),
        }),
      });
      store.cart = []; sessionStorage.removeItem('lx_promo');
      updateBadges(); renderDrawer();
      PRODUCTS = (await api('/api/products')).products;
      app.innerHTML = `
      <div class="wrap section"><div class="success-box glass reveal visible">
        <div class="ring">✓</div>
        <h2 style="font-size:34px">تم استلام طلبك بنجاح</h2>
        <p style="color:var(--muted);margin:16px auto;max-width:520px;line-height:1.9">
          شكرًا لثقتك في لوميير. رقم طلبك هو
          <b style="color:var(--gold2);font-size:20px;letter-spacing:1px">${order.order_number}</b><br>
          الإجمالي <b>${money(order.total)}</b> — ${payment === 'cod' ? 'الدفع عند الاستلام' : 'تم الدفع بالبطاقة'}.
          سيصلك تأكيد وتحديثات الشحن على هاتفك.</p>
        <div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap">
          <a class="btn btn-gold" href="/track?order=${order.order_number}" data-link>تتبع طلبك</a>
          <a class="btn btn-ghost" href="/catalog" data-link>متابعة التسوق</a>
        </div>
      </div></div>`;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast(err.message, '⚠');
      btn.disabled = false; btn.textContent = `تأكيد الطلب — ${money(t.total)}`;
    }
  });
}

/* ---------------- WISHLIST / COMPARE / TRACK ---------------- */
function pageWishlist(app) {
  const items = store.wishlist.map(byId).filter(Boolean);
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">اختياراتك المحفوظة</span><h1>المفضلة</h1></div>
    <section class="section" style="padding-top:24px">
      ${items.length ? `<div class="product-grid" id="wishGrid">${items.map((p, i) => productCard(p, i)).join('')}</div>`
        : `<div class="empty-state"><div class="big">♡</div><h2>لا توجد منتجات مفضلة بعد</h2>
           <p style="margin:12px 0 24px">اضغط قلب أي منتج لحفظه هنا.</p>
           <a class="btn btn-gold" href="/catalog" data-link>اكتشف المنتجات</a></div>`}
    </section>
  </div>`;
  if (items.length) { bindCardActions($('#wishGrid')); observeReveals(app); }
}

function pageCompare(app) {
  const items = store.compare.map(byId).filter(Boolean);
  if (items.length < 2) {
    app.innerHTML = `<div class="wrap empty-state section"><div class="big">⚖</div>
      <h2>اختر منتجين على الأقل للمقارنة</h2>
      <p style="margin:12px 0 24px">اضغط زر ⚖ على أي منتج لإضافته هنا (حتى 3 منتجات).</p>
      <a class="btn btn-gold" href="/catalog" data-link>تصفح المنتجات</a></div>`;
    return;
  }
  const bestPrice = Math.min(...items.map(p => p.price));
  const bestRating = Math.max(...items.map(p => p.rating));
  const rows = [
    ['السعر', p => `<span class="${p.price === bestPrice ? 'best' : ''}">${money(p.price)}${p.price === bestPrice ? ' ◆ الأفضل' : ''}</span>`],
    ['التقييم', p => `<span class="${p.rating === bestRating ? 'best' : ''}"><span class="stars">${stars(p.rating)}</span> ${p.rating}</span>`],
    ['عدد التقييمات', p => p.reviews_count],
    ['الفئة', p => esc(p.category)],
    ['المخزون', p => p.stock > 0 ? `${p.stock} قطعة` : 'نفد'],
    ['الألوان', p => p.colors.map(([n, hex]) => `<span title="${esc(n)}" style="display:inline-block;width:20px;height:20px;border-radius:50%;background:${hex};border:1px solid var(--border-soft);margin:2px"></span>`).join('')],
    ...items[0].specs.map(([k], i) => [k, p => esc(p.specs[i]?.[1] ?? '—')]),
  ];
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">قرار مدروس</span><h1>مقارنة المنتجات</h1></div>
    <section class="section" style="padding-top:24px;overflow-x:auto">
      <table class="compare-table glass">
        <tr><th></th>${items.map(p => `<th>
          <a href="/product/${p.slug}" data-link><img src="${p.images[0]}" alt="${esc(p.name)}"></a>
          <div>${esc(p.name)}</div><div class="p-name-en">${esc(p.name_en)}</div>
          <div style="margin-top:12px;display:flex;gap:8px;justify-content:center">
            <button class="btn btn-gold btn-sm" data-add="${p.id}">أضف للسلة</button>
            <button class="btn btn-ghost btn-sm" data-uncompare="${p.id}">إزالة</button>
          </div></th>`).join('')}</tr>
        ${rows.map(([label, fn]) => `<tr><td>${esc(label)}</td>${items.map(p => `<td>${fn(p)}</td>`).join('')}</tr>`).join('')}
      </table>
    </section>
  </div>`;
  app.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const un = e.target.closest('[data-uncompare]');
    if (add) addToCart(byId(Number(add.dataset.add)));
    if (un) { toggleCompare(Number(un.dataset.uncompare)); pageCompare(app); }
  });
}

async function pageTrack(app, params) {
  app.innerHTML = `
  <div class="wrap">
    <div class="page-title"><span class="eyebrow">أين وصل طلبك؟</span><h1>تتبع الطلب</h1>
    <p>أدخل رقم الطلب (مثال: LX-12345) لعرض حالته لحظة بلحظة.</p></div>
    <section class="section" style="padding-top:24px;max-width:860px;margin:0 auto">
      <form id="trackForm" class="glass" style="border-radius:var(--radius);padding:26px;display:flex;gap:12px;flex-wrap:wrap">
        <input id="trackInput" placeholder="LX-_____" value="${esc(params.get('order') || '')}"
          style="flex:1;min-width:220px;padding:15px 20px;border-radius:14px;border:1px solid var(--border-soft);background:var(--surface);font-size:17px;letter-spacing:1px;text-transform:uppercase;outline:none">
        <button class="btn btn-gold" type="submit">تتبع ◆</button>
      </form>
      <div id="trackResult" style="margin-top:24px"></div>
    </section>
  </div>`;
  const STEPS = [['pending', 'تم الاستلام', '🧾'], ['processing', 'جارٍ التجهيز', '📦'], ['shipped', 'في الطريق', '🚚'], ['delivered', 'تم التسليم', '✓']];
  async function lookup(number) {
    const box = $('#trackResult');
    box.innerHTML = '<div class="skeleton" style="height:260px"></div>';
    try {
      const { order } = await api('/api/orders/track/' + encodeURIComponent(number));
      const idx = STEPS.findIndex(([s]) => s === order.status);
      box.innerHTML = `
      <div class="glass" style="border-radius:var(--radius);padding:30px">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div><b style="font-size:20px;letter-spacing:1px">${esc(order.order_number)}</b>
          <div style="color:var(--muted);font-size:14px;margin-top:5px">${esc(order.customer_name)} · ${esc(order.city)} · ${esc(order.created_at)}</div></div>
          <span class="status-pill st-${order.status}">${order.status === 'cancelled' ? 'ملغي' : STEPS[idx]?.[1] || order.status}</span>
        </div>
        ${order.status !== 'cancelled' ? `
        <div class="timeline"><div class="fill" style="width:${idx <= 0 ? 0 : (idx / (STEPS.length - 1)) * 88}%"></div>
          ${STEPS.map(([s, label, ico], i) => `<div class="t-step ${i <= idx ? 'done' : ''}"><div class="dot">${ico}</div>${label}</div>`).join('')}
        </div>` : '<p style="color:var(--danger);margin-top:20px">هذا الطلب ملغي. تواصل معنا إن احتجت مساعدة.</p>'}
        <div style="margin-top:22px">
          ${order.items.map(i => `<div class="mini-line"><div class="grow"><h5>${esc(i.name)}</h5><div class="sub">${esc(i.color || '')} × ${i.qty}</div></div><b>${money(i.price * i.qty)}</b></div>`).join('')}
          <div class="sum-row total"><span>الإجمالي ${order.payment === 'cod' ? '(عند الاستلام)' : '(مدفوع)'}</span><span>${money(order.total)}</span></div>
        </div>
      </div>`;
    } catch (e) {
      box.innerHTML = `<div class="empty-state glass" style="border-radius:var(--radius)"><div class="big">◆</div><h3>${esc(e.message)}</h3><p>تأكد من رقم الطلب وحاول مجددًا.</p></div>`;
    }
  }
  $('#trackForm').addEventListener('submit', (e) => { e.preventDefault(); lookup($('#trackInput').value.trim()); });
  if (params.get('order')) lookup(params.get('order'));
}

/* ---------------- ADMIN ---------------- */
const STATUS_AR = { pending: 'قيد الانتظار', processing: 'جارٍ التجهيز', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' };

function drawChart(canvas, daily) {
  const dpr = Math.min(devicePixelRatio, 2);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const pad = { t: 18, b: 30, l: 8, r: 8 };
  const max = Math.max(...daily.map(d => d.revenue), 1) * 1.15;
  const bw = (W - pad.l - pad.r) / daily.length;
  const gold = '#c9a227', gold2 = '#e8c766';
  const textColor = getComputedStyle(document.documentElement).getPropertyValue('--muted');
  // gridlines
  ctx.strokeStyle = 'rgba(160,150,120,.16)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = pad.t + (H - pad.t - pad.b) * (i / 3);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
  }
  let progress = 0;
  const t0 = performance.now();
  const animate = () => {
    progress = Math.min(1, (performance.now() - t0) / 900);
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(160,150,120,.16)';
    for (let i = 0; i <= 3; i++) {
      const y = pad.t + (H - pad.t - pad.b) * (i / 3);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
    }
    daily.forEach((d, i) => {
      const h = ((H - pad.t - pad.b) * (d.revenue / max)) * (1 - Math.pow(1 - progress, 3));
      const x = pad.l + i * bw + bw * 0.18;
      const y = H - pad.b - h;
      const grad = ctx.createLinearGradient(0, y, 0, H - pad.b);
      grad.addColorStop(0, gold2); grad.addColorStop(1, gold);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, bw * 0.64, h, [6, 6, 0, 0]);
      ctx.fill();
      ctx.fillStyle = textColor;
      ctx.font = '11px IBM Plex Sans Arabic';
      ctx.textAlign = 'center';
      ctx.fillText(d.day.slice(8) + '/' + d.day.slice(5, 7), x + bw * 0.32, H - 10);
      if (progress === 1 && d.revenue > 0) {
        ctx.fillStyle = gold2; ctx.font = 'bold 11px IBM Plex Sans Arabic';
        ctx.fillText(new Intl.NumberFormat('ar-EG', { notation: 'compact' }).format(d.revenue), x + bw * 0.32, y - 7);
      }
    });
    if (progress < 1) requestAnimationFrame(animate);
  };
  animate();
}

async function pageAdmin(app) {
  const token = sessionStorage.getItem('lx_admin');
  if (!token) {
    app.innerHTML = `
    <div class="wrap section">
      <form id="adminLogin" class="admin-login glass">
        <div style="text-align:center;margin-bottom:26px">
          <div class="brand-mark" style="font-size:40px">◆</div>
          <h2 style="margin-top:10px">لوحة تحكم لوميير</h2>
          <p style="color:var(--muted);margin-top:8px">حساب تجريبي: admin / 1234</p>
        </div>
        <div class="field" style="margin-bottom:16px"><label>اسم المستخدم</label><input name="username" value="admin" required></div>
        <div class="field" style="margin-bottom:22px"><label>كلمة المرور</label><input name="password" type="password" placeholder="••••" required></div>
        <button class="btn btn-gold btn-block" type="submit">دخول ◆</button>
      </form>
    </div>`;
    $('#adminLogin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        const { token } = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: f.username.value.trim(), password: f.password.value }),
        });
        sessionStorage.setItem('lx_admin', token);
        toast('مرحبًا بعودتك', '◆');
        pageAdmin(app);
      } catch (err) { toast(err.message, '⚠'); }
    });
    return;
  }

  app.innerHTML = '<div class="wrap section"><div class="skeleton" style="height:480px"></div></div>';
  const authH = { Authorization: 'Bearer ' + token };
  let stats, ordersData;
  try {
    [stats, ordersData] = await Promise.all([
      api('/api/admin/stats', { headers: authH }),
      api('/api/admin/orders', { headers: authH }),
    ]);
  } catch {
    sessionStorage.removeItem('lx_admin');
    return pageAdmin(app);
  }
  const maxCat = Math.max(...stats.byCategory.map(c => c.revenue), 1);

  app.innerHTML = `
  <div class="wrap">
    <div class="page-title" style="display:flex;justify-content:space-between;align-items:end;flex-wrap:wrap;gap:16px">
      <div><span class="eyebrow">إدارة المتجر</span><h1>لوحة التحكم</h1></div>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">تسجيل الخروج</button>
    </div>
    <section class="section" style="padding-top:24px">
      <div class="kpi-grid">
        <div class="kpi glass reveal"><span class="ico">💰</span><div class="lbl">إجمالي الإيرادات</div><div class="val" data-count="${stats.revenue}">0</div><div class="lbl">جنيه مصري</div></div>
        <div class="kpi glass reveal"><span class="ico">🧾</span><div class="lbl">الطلبات</div><div class="val" data-count="${stats.orders}">0</div><div class="lbl">طلب مسجل</div></div>
        <div class="kpi glass reveal"><span class="ico">◆</span><div class="lbl">المنتجات</div><div class="val" data-count="${stats.products}">0</div><div class="lbl">قطعة في التشكيلة</div></div>
        <div class="kpi glass reveal"><span class="ico">📦</span><div class="lbl">إجمالي المخزون</div><div class="val" data-count="${stats.stock}">0</div><div class="lbl">قطعة متاحة</div></div>
      </div>

      <div class="admin-grid">
        <div class="panel glass reveal">
          <h3>إيرادات آخر 14 يومًا</h3>
          <div class="chart-wrap"><canvas id="salesChart" style="width:100%;height:100%"></canvas></div>
        </div>
        <div class="panel glass reveal">
          <h3>الإيرادات حسب الفئة</h3>
          ${stats.byCategory.map(c => `
            <div class="bar-row"><span>${CAT_ICONS[c.category] || '◆'} ${esc(c.category)}</span>
            <span class="bar-track"><i style="width:${(c.revenue / maxCat) * 100}%"></i></span>
            <b>${money(c.revenue)}</b></div>`).join('')}
          <h3 style="margin-top:26px">تنبيهات المخزون</h3>
          ${stats.lowStock.length
            ? stats.lowStock.map(p => `<div class="sum-row"><span>${esc(p.name)}</span><span style="color:var(--danger);font-weight:700">تبقّى ${p.stock}</span></div>`).join('')
            : '<p style="color:var(--ok)">المخزون سليم في كل المنتجات ✓</p>'}
        </div>
      </div>

      <div class="panel glass reveal" style="overflow-x:auto">
        <h3>الطلبات الأخيرة</h3>
        <table class="data">
          <thead><tr><th>الرقم</th><th>العميل</th><th>المنتجات</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th>تغيير الحالة</th></tr></thead>
          <tbody>
          ${ordersData.orders.slice(0, 15).map(o => `
            <tr>
              <td><b style="letter-spacing:.5px">${esc(o.order_number)}</b><br><small style="color:var(--muted)">${esc(o.created_at.slice(0, 10))}</small></td>
              <td>${esc(o.customer_name)}<br><small style="color:var(--muted)">${esc(o.city)} · ${esc(o.phone)}</small></td>
              <td>${o.items.map(i => `${esc(i.name)} ×${i.qty}`).join('<br>')}</td>
              <td><b>${money(o.total)}</b></td>
              <td>${o.payment === 'cod' ? 'عند الاستلام' : 'بطاقة'}</td>
              <td><span class="status-pill st-${o.status}">${STATUS_AR[o.status]}</span></td>
              <td><select class="mini-select" data-order-status="${o.id}">
                ${Object.entries(STATUS_AR).map(([v, l]) => `<option value="${v}" ${v === o.status ? 'selected' : ''}>${l}</option>`).join('')}
              </select></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="panel glass reveal" style="overflow-x:auto">
        <h3>إدارة المنتجات والمخزون</h3>
        <table class="data">
          <thead><tr><th>المنتج</th><th>الفئة</th><th>السعر (ج.م)</th><th>المخزون</th><th></th></tr></thead>
          <tbody>
          ${PRODUCTS.map(p => `
            <tr>
              <td><div style="display:flex;gap:12px;align-items:center"><img src="${p.images[0]}" style="width:52px;height:46px;object-fit:cover;border-radius:10px" alt=""><b>${esc(p.name)}</b></div></td>
              <td>${esc(p.category)}</td>
              <td><input class="stock-input" type="number" min="1" value="${p.price}" data-price="${p.id}" style="width:110px"></td>
              <td><input class="stock-input" type="number" min="0" value="${p.stock}" data-stock="${p.id}"></td>
              <td><button class="btn btn-gold btn-sm" data-save-product="${p.id}">حفظ</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>
  </div>`;

  observeReveals(app); animateCounters(app);
  requestAnimationFrame(() => drawChart($('#salesChart'), stats.daily));
  $('#logoutBtn').onclick = () => { sessionStorage.removeItem('lx_admin'); toast('تم تسجيل الخروج', '◆'); navigate('/'); };
  app.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-order-status]');
    if (!sel) return;
    try {
      await api(`/api/admin/orders/${sel.dataset.orderStatus}/status`, {
        method: 'PATCH', headers: authH, body: JSON.stringify({ status: sel.value }),
      });
      const pill = sel.closest('tr').querySelector('.status-pill');
      pill.className = 'status-pill st-' + sel.value;
      pill.textContent = STATUS_AR[sel.value];
      toast('تم تحديث حالة الطلب', '✓');
    } catch (err) { toast(err.message, '⚠'); }
  });
  app.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-save-product]');
    if (!btn) return;
    const id = btn.dataset.saveProduct;
    try {
      const { product } = await api(`/api/admin/products/${id}`, {
        method: 'PATCH', headers: authH,
        body: JSON.stringify({
          stock: Number($(`[data-stock="${id}"]`).value),
          price: Number($(`[data-price="${id}"]`).value),
        }),
      });
      const i = PRODUCTS.findIndex(p => p.id === product.id);
      if (i >= 0) PRODUCTS[i] = product;
      toast(`تم حفظ «${product.name}»`, '✓');
    } catch (err) { toast(err.message, '⚠'); }
  });
}

/* ---------------- drawer / quick view / search ---------------- */
function renderDrawer() {
  const lines = cartLines();
  $('#drawerCount').textContent = lines.length ? `(${lines.reduce((s, i) => s + i.qty, 0)})` : '';
  $('#drawerItems').innerHTML = lines.length ? lines.map(i => `
    <div class="mini-line">
      <img src="${i.product.images[0]}" alt="">
      <div class="grow"><h5>${esc(i.product.name)}</h5>
        <div class="sub">${esc(i.color)} · ${money(i.product.price)}</div>
        <div style="margin-top:8px;display:flex;gap:14px;align-items:center">${qtyMiniHTML(i)}
        <button class="remove-btn" data-remove="${i.id}" data-color="${esc(i.color)}">إزالة</button></div>
      </div>
      <b>${money(i.product.price * i.qty)}</b>
    </div>`).join('')
    : '<div class="empty-state"><div class="big">🛍</div><p>سلتك فارغة</p></div>';
  const t = cartTotals();
  $('#drawerFoot').innerHTML = lines.length ? `
    <div class="sum-row total" style="border:none;margin:0;padding:0 0 16px"><span>المجموع الفرعي</span><span>${money(t.subtotal)}</span></div>
    <a class="btn btn-gold btn-block" href="/checkout" data-link id="drawerCheckout">إتمام الشراء ◆</a>
    <a class="btn btn-ghost btn-block" href="/cart" data-link id="drawerCart" style="margin-top:10px">عرض السلة كاملة</a>` : '';
}
function openCartDrawer() {
  renderDrawer();
  $('#cartDrawer').classList.add('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'false');
  $('#drawerBackdrop').hidden = false;
}
function closeCartDrawer() {
  $('#cartDrawer').classList.remove('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'true');
  $('#drawerBackdrop').hidden = true;
}

let quickViewer = null;
function openQuickView(p) {
  const backdrop = $('#modalBackdrop');
  $('#modalBox').innerHTML = `
    <div class="quick-grid">
      <div class="viewer-shell quick-viewer" id="quickViewer">
        <div class="viewer-tag"><div class="en">${esc(p.name_en)}</div></div>
      </div>
      <div class="quick-info">
        <button class="icon-btn" id="closeModal" style="float:inline-end" aria-label="إغلاق">✕</button>
        <span class="p-cat">${esc(p.category)}</span>
        <h2 style="font-size:28px;margin:8px 0">${esc(p.name)}</h2>
        <div class="p-meta"><span class="stars">${stars(p.rating)}</span><span>${p.rating} (${p.reviews_count} تقييم)</span></div>
        <p style="color:var(--muted);line-height:1.95;margin:16px 0">${esc(p.description)}</p>
        <div class="opt-label" style="margin-top:6px">اللون</div>
        <div class="swatches" id="quickSwatches">
          ${p.colors.map(([name, hex], i) => `<button class="swatch ${i === 0 ? 'active' : ''}" data-qcolor="${i}" title="${esc(name)}"><i style="background:${hex}"></i></button>`).join('')}
        </div>
        <div class="detail-price"><span class="price">${money(p.price)}</span>
          ${p.old_price ? `<span class="price-old">${money(p.old_price)}</span>` : ''}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button class="btn btn-gold" id="quickAdd" style="flex:1">أضف إلى السلة 🛍</button>
          <a class="btn btn-ghost" href="/product/${p.slug}" data-link id="quickDetails">التفاصيل الكاملة</a>
        </div>
      </div>
    </div>`;
  backdrop.hidden = false;
  quickViewer = mountViewer($('#quickViewer'), p.model_key, { color: p.colors[0][1] });
  let colorIdx = 0;
  $('#quickSwatches').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-qcolor]');
    if (!btn) return;
    colorIdx = Number(btn.dataset.qcolor);
    $$('#quickSwatches .swatch').forEach(s => s.classList.toggle('active', s === btn));
    quickViewer.setColor(p.colors[colorIdx][1]);
  });
  $('#quickAdd').onclick = () => { closeQuickView(); addToCart(p, p.colors[colorIdx][0]); };
  $('#closeModal').onclick = closeQuickView;
  $('#quickDetails').onclick = closeQuickView;
}
function closeQuickView() {
  $('#modalBackdrop').hidden = true;
  if (quickViewer) { quickViewer.dispose(); viewers = viewers.filter(v => v !== quickViewer); quickViewer = null; }
}

function openSearch() {
  $('#searchOverlay').hidden = false;
  const input = $('#globalSearch');
  input.value = '';
  renderSearchResults('');
  setTimeout(() => input.focus(), 60);
}
function closeSearch() { $('#searchOverlay').hidden = true; }
function renderSearchResults(q) {
  const needle = q.trim().toLowerCase();
  const hits = PRODUCTS.filter(p => !needle || (p.name + ' ' + p.name_en + ' ' + p.category).toLowerCase().includes(needle)).slice(0, 6);
  $('#searchResults').innerHTML = hits.length ? hits.map(p => `
    <a class="search-hit" href="/product/${p.slug}" data-link>
      <img src="${p.images[0]}" alt="">
      <span style="flex:1"><b>${esc(p.name)}</b><br><small style="color:var(--muted)">${esc(p.category)} · ${esc(p.name_en)}</small></span>
      <span class="price" style="font-size:16px">${money(p.price)}</span>
    </a>`).join('')
    : '<p style="color:var(--muted);text-align:center;padding:18px">لا توجد نتائج</p>';
}

/* ---------------- router ---------------- */
const app = $('#app');
function navigate(path) {
  history.pushState({}, '', path);
  route();
}
async function route() {
  destroyViewers();
  closeCartDrawer(); closeSearch();
  const url = new URL(location.href);
  const path = url.pathname;
  const navKey = path === '/' ? 'home' : path.split('/')[1];
  $$('#mainNav a').forEach(a => a.classList.toggle('active', a.dataset.nav === navKey));
  $('#mainNav').classList.remove('open');
  window.scrollTo({ top: 0 });
  try {
    if (path === '/') await pageHome(app);
    else if (path === '/catalog') await pageCatalog(app, url.searchParams);
    else if (path.startsWith('/product/')) await pageProduct(app, decodeURIComponent(path.split('/')[2]));
    else if (path === '/cart') pageCart(app);
    else if (path === '/checkout') pageCheckout(app);
    else if (path === '/wishlist') pageWishlist(app);
    else if (path === '/compare') pageCompare(app);
    else if (path === '/track') await pageTrack(app, url.searchParams);
    else if (path === '/admin') await pageAdmin(app);
    else app.innerHTML = `<div class="wrap empty-state section"><div class="big">◆</div><h2>الصفحة غير موجودة</h2><p style="margin:14px 0 24px"><a class="btn btn-gold" href="/" data-link>العودة للرئيسية</a></p></div>`;
  } catch (e) {
    app.innerHTML = `<div class="wrap empty-state section"><div class="big">⚠</div><h2>حدث خطأ</h2><p>${esc(e.message)}</p></div>`;
  }
  observeReveals(app);
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-link]');
  if (!link) return;
  const href = link.getAttribute('href');
  if (!href || href.startsWith('http')) return;
  e.preventDefault();
  navigate(href);
});
window.addEventListener('popstate', route);

/* ---------------- chrome wiring ---------------- */
function initChrome() {
  const savedTheme = localStorage.getItem('lx_theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  $('#themeBtn').textContent = document.documentElement.dataset.theme === 'light' ? '☀' : '☾';
  $('#themeBtn').onclick = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('lx_theme', next);
    $('#themeBtn').textContent = next === 'light' ? '☀' : '☾';
  };
  $('#burgerBtn').onclick = () => $('#mainNav').classList.toggle('open');
  $('#cartBtn').onclick = openCartDrawer;
  $('#closeDrawer').onclick = closeCartDrawer;
  $('#drawerBackdrop').onclick = closeCartDrawer;
  bindQtyControls($('#drawerItems'), null);
  $('#modalBackdrop').addEventListener('click', (e) => { if (e.target.id === 'modalBackdrop') closeQuickView(); });
  $('#searchBtn').onclick = openSearch;
  $('#searchOverlay').addEventListener('click', (e) => { if (e.target.id === 'searchOverlay') closeSearch(); });
  $('#globalSearch').addEventListener('input', (e) => renderSearchResults(e.target.value));
  $('#searchResults').addEventListener('click', () => closeSearch());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSearch(); closeCartDrawer(); closeQuickView(); }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault(); openSearch();
    }
  });
  window.addEventListener('scroll', () => {
    $('#siteHeader').classList.toggle('scrolled', scrollY > 24);
  }, { passive: true });
  $('#newsletterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    try {
      const r = await api('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
      toast(r.message + ' — أهلًا بك في نادي لوميير', '✉');
      e.target.reset();
    } catch (err) { toast(err.message, '⚠'); }
  });
}

/* ---------------- boot ---------------- */
(async () => {
  initChrome();
  app.innerHTML = '<div class="wrap section"><div class="skeleton" style="height:520px"></div></div>';
  PRODUCTS = (await api('/api/products')).products;
  updateBadges(); renderDrawer();
  await route();
})();
