// Automated verification: boots the app on a scratch DB + port, exercises
// pages, static assets, APIs, order flow, and admin. Run: npm run verify
process.env.STORE_DB_PATH = require('path').join(__dirname, '..', 'data', 'verify.db');
process.env.PORT = '3107';
const fs = require('fs');
for (const f of [process.env.STORE_DB_PATH, process.env.STORE_DB_PATH + '-wal', process.env.STORE_DB_PATH + '-shm']) {
  try { fs.unlinkSync(f); } catch {}
}
const app = require('../src/server');

const BASE = 'http://localhost:3107';
let passed = 0, failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}
async function req(path, opts = {}) {
  const res = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json, type: res.headers.get('content-type') || '' };
}

(async () => {
  const server = app.listen(3107);
  await new Promise(r => server.on('listening', r));
  try {
    console.log('— pages & static —');
    for (const p of ['/', '/catalog', '/cart', '/checkout', '/wishlist', '/compare', '/track', '/admin', '/product/watch-aurelion']) {
      const r = await req(p);
      check(`GET ${p} → 200 HTML`, r.status === 200 && r.text.includes('LUMIÈRE'));
    }
    for (const asset of ['/styles.css', '/app.js', '/models.js', '/viewer.js', '/fonts/fonts.css',
      '/vendor/three/three.module.js', '/vendor/three/addons/controls/OrbitControls.js',
      '/vendor/three/addons/geometries/RoundedBoxGeometry.js', '/vendor/three/addons/environments/RoomEnvironment.js']) {
      const r = await req(asset);
      check(`static ${asset}`, r.status === 200 && r.text.length > 200);
    }
    const img = await fetch(BASE + '/img/watch-1.jpg');
    const buf = Buffer.from(await img.arrayBuffer());
    check('product image is JPEG', img.status === 200 && buf[0] === 0xff && buf[1] === 0xd8);
    const font = await fetch(BASE + '/fonts/IBMPlexSansArabic-400-arabic.woff2');
    check('arabic font served', font.status === 200);
    const glb = await fetch(BASE + '/models/camera.glb');
    const gbuf = Buffer.from(await glb.arrayBuffer());
    check('scanned GLB served', glb.status === 200 && gbuf.toString('ascii', 0, 4) === 'glTF');
    const simg = await fetch(BASE + '/img/camera-1.jpg');
    const sbuf = Buffer.from(await simg.arrayBuffer());
    check('scanned product render is JPEG', simg.status === 200 && sbuf[0] === 0xff && sbuf[1] === 0xd8);

    console.log('— catalog API —');
    let r = await req('/api/health');
    check('health ok', r.json?.ok === true);
    r = await req('/api/products');
    check('14 products seeded', r.json.products.length === 14, `got ${r.json.products.length}`);
    const watch = r.json.products.find(p => p.slug === 'watch-aurelion');
    check('product has colors/specs/images/model', watch.colors.length === 4 && watch.specs.length === 6 && watch.images.length === 3 && watch.model_key === 'watch');
    check('discount_pct computed', watch.discount_pct === 22);
    r = await req('/api/products?category=' + encodeURIComponent('عطور'));
    check('category filter', r.json.products.length === 1 && r.json.products[0].slug === 'perfume-noir');
    r = await req('/api/products?q=' + encodeURIComponent('سماعات'));
    check('search filter', r.json.products.length === 1);
    r = await req('/api/products?sort=price-asc');
    check('sort price-asc', r.json.products[0].price <= r.json.products[r.json.products.length-1].price);
    r = await req('/api/products?max=5000');
    check('price cap filter', r.json.products.every(p => p.price <= 5000) && r.json.products.length >= 2);
    r = await req('/api/products/perfume-noir');
    check('detail + reviews + related', r.json.product.slug === 'perfume-noir' && r.json.reviews.length === 3 && r.json.related.length === 4);
    r = await req('/api/products/nope');
    check('unknown product 404', r.status === 404);
    r = await req('/api/categories');
    check('12 categories', r.json.categories.length === 12);
    r = await req('/api/stats');
    check('stats shape', r.json.products === 14 && r.json.rating > 4);

    console.log('— promo & newsletter —');
    r = await req('/api/promo/validate', { method: 'POST', body: JSON.stringify({ code: 'AHMED10' }) });
    check('AHMED10 = 10%', r.json.percent === 10);
    r = await req('/api/promo/validate', { method: 'POST', body: JSON.stringify({ code: 'BAD' }) });
    check('bad promo 404', r.status === 404);
    r = await req('/api/newsletter', { method: 'POST', body: JSON.stringify({ email: 'a@b.com' }) });
    check('newsletter subscribe', r.json.ok === true);
    r = await req('/api/newsletter', { method: 'POST', body: JSON.stringify({ email: 'not-an-email' }) });
    check('newsletter rejects bad email', r.status === 400);

    console.log('— orders —');
    const before = (await req('/api/products/watch-aurelion')).json.product.stock;
    r = await req('/api/orders', { method: 'POST', body: JSON.stringify({
      customer_name: 'أحمد محمد', phone: '01001234567', email: 'a@b.com',
      address: 'شارع التحرير 12', city: 'القاهرة', payment: 'cod', promo: 'AHMED10',
      items: [{ product_id: watch.id, color: 'ذهبي', qty: 1 }],
    }) });
    check('order created 201', r.status === 201, JSON.stringify(r.json));
    check('order number format', /^LX-\d{5}$/.test(r.json.order_number));
    check('totals: discount 10%', r.json.discount === Math.round(48500 * 0.1));
    check('totals: free shipping ≥20k', r.json.shipping === 0);
    check('totals: tax 14% after discount', r.json.tax === Math.round((48500 - 4850) * 0.14));
    check('totals: grand total', r.json.total === 48500 - 4850 + Math.round(43650 * 0.14));
    const orderNumber = r.json.order_number;
    const after = (await req('/api/products/watch-aurelion')).json.product.stock;
    check('stock decremented', after === before - 1);
    r = await req('/api/orders', { method: 'POST', body: JSON.stringify({
      customer_name: 'أحمد', phone: '123', address: 'x', city: 'القاهرة',
      items: [{ product_id: watch.id, qty: 1 }] }) });
    check('bad phone rejected', r.status === 400);
    r = await req('/api/orders', { method: 'POST', body: JSON.stringify({
      customer_name: 'أحمد محمد', phone: '01001234567', address: 'شارع طويل 1', city: 'القاهرة', items: [] }) });
    check('empty cart rejected', r.status === 400);
    r = await req('/api/orders', { method: 'POST', body: JSON.stringify({
      customer_name: 'أحمد محمد', phone: '01001234567', address: 'شارع طويل 1', city: 'القاهرة',
      items: [{ product_id: watch.id, qty: 10 }, { product_id: watch.id, qty: 10 }] }) });
    check('oversell rejected 409', r.status === 409);
    r = await req('/api/orders/track/' + orderNumber);
    check('track order', r.json.order.order_number === orderNumber && r.json.order.items.length === 1);
    r = await req('/api/orders/track/LX-00000');
    check('track unknown 404', r.status === 404);

    console.log('— admin —');
    r = await req('/api/admin/stats');
    check('admin stats requires auth', r.status === 401);
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'wrong' }) });
    check('wrong password 401', r.status === 401);
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: '1234' }) });
    check('admin login', !!r.json.token);
    const authH = { Authorization: 'Bearer ' + r.json.token };
    r = await req('/api/admin/stats', { headers: authH });
    check('admin stats revenue>0', r.json.revenue > 0 && r.json.daily.length >= 10 && r.json.byCategory.length >= 4);
    r = await req('/api/admin/orders', { headers: authH });
    check('admin orders list', r.json.orders.length >= 20 && !!r.json.orders[0].items);
    const firstId = r.json.orders[0].id;
    r = await req(`/api/admin/orders/${firstId}/status`, { method: 'PATCH', headers: authH, body: JSON.stringify({ status: 'shipped' }) });
    check('order status update', r.json.ok === true && r.json.status === 'shipped');
    r = await req(`/api/admin/orders/${firstId}/status`, { method: 'PATCH', headers: authH, body: JSON.stringify({ status: 'bogus' }) });
    check('bad status rejected', r.status === 400);
    r = await req(`/api/admin/products/${watch.id}`, { method: 'PATCH', headers: authH, body: JSON.stringify({ stock: 99 }) });
    check('product stock update', r.json.product.stock === 99);
  } finally {
    server.close();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
