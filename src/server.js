// LUMIÈRE — luxury product showcase store with interactive 3D models.
// Node.js + Express + SQLite (node:sqlite). Frontend: vanilla JS + Three.js.
const express = require('express');
const path = require('path');
const { db, transaction } = require('./db');
const auth = require('./auth');
const { seed } = require('./seed');

const app = express();
app.use(express.json({ limit: '256kb' }));

// Embedded images/fonts (base64 in src/assets-data.js) served as real
// binaries — keeps the GitHub repo text-only while working fully offline.
const ASSETS = { ...require('./assets-data'), ...require('./models-data'), ...require('./scanned-data'), ...require('./sketchfab-data') };
const ASSET_TYPES = { '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
app.get(['/img/:file', '/fonts/:file', '/models/:file'], (req, res, next) => {
  const key = req.path.slice(1);
  const data = ASSETS[key];
  if (!data) return next(); // fall through to static files (e.g. fonts.css)
  res.set('Content-Type', ASSET_TYPES[path.extname(key)] || 'application/octet-stream');
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(Buffer.from(data, 'base64'));
});

// Frontend + vendored Three.js (served from node_modules — works offline
// after `npm install`, no CDN at runtime).
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/vendor/three/addons', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm')));
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build')));

const PORT = process.env.PORT || 3000;
const SHIPPING = 150, FREE_SHIPPING_FROM = 20000, TAX_RATE = 0.14;

function productPublic(p) {
  return {
    ...p,
    specs: JSON.parse(p.specs), colors: JSON.parse(p.colors), images: JSON.parse(p.images),
    discount_pct: p.old_price ? Math.round((1 - p.price / p.old_price) * 100) : 0,
  };
}
const err = (res, status, msg) => res.status(status).json({ error: msg });

// ---------- public API ----------
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/products', (req, res) => {
  const { category, q, sort, min, max, featured } = req.query;
  let rows = db.prepare('SELECT * FROM products').all();
  if (category && category !== 'الكل') rows = rows.filter(p => p.category === category);
  if (featured) rows = rows.filter(p => p.featured);
  if (q) {
    const needle = String(q).trim().toLowerCase();
    rows = rows.filter(p => (p.name + ' ' + p.name_en + ' ' + p.category).toLowerCase().includes(needle));
  }
  if (min) rows = rows.filter(p => p.price >= Number(min));
  if (max) rows = rows.filter(p => p.price <= Number(max));
  const sorts = {
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    rating: (a, b) => b.rating - a.rating,
    name: (a, b) => a.name.localeCompare(b.name, 'ar'),
    popular: (a, b) => b.reviews_count - a.reviews_count,
  };
  rows.sort(sorts[sort] || ((a, b) => b.featured - a.featured || b.rating - a.rating));
  res.json({ products: rows.map(productPublic) });
});

app.get('/api/products/:slug', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE slug = ?').get(req.params.slug);
  if (!p) return err(res, 404, 'product not found');
  const reviews = db.prepare('SELECT author, rating, text, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC').all(p.id);
  const related = db.prepare('SELECT * FROM products WHERE id != ? ORDER BY (category = ?) DESC, rating DESC LIMIT 4')
    .all(p.id, p.category).map(productPublic);
  res.json({ product: productPublic(p), reviews, related });
});

app.get('/api/categories', (req, res) => {
  const rows = db.prepare('SELECT category, COUNT(*) AS count FROM products GROUP BY category ORDER BY count DESC').all();
  res.json({ categories: rows });
});

app.get('/api/stats', (req, res) => {
  const products = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  const reviews = db.prepare('SELECT COALESCE(SUM(reviews_count),0) AS c FROM products').get().c;
  const rating = db.prepare('SELECT AVG(rating) AS r FROM products').get().r;
  res.json({ products, orders: orders + 12400, reviews, rating: Number(rating.toFixed(1)), countries: 18 });
});

app.post('/api/promo/validate', (req, res) => {
  const code = String((req.body || {}).code || '').trim().toUpperCase();
  const promo = db.prepare('SELECT * FROM promos WHERE code = ? AND active = 1').get(code);
  if (!promo) return err(res, 404, 'كود الخصم غير صالح');
  res.json({ code: promo.code, percent: promo.percent });
});

app.post('/api/newsletter', (req, res) => {
  const email = String((req.body || {}).email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(res, 400, 'بريد إلكتروني غير صالح');
  try {
    db.prepare('INSERT INTO newsletter (email) VALUES (?)').run(email);
    res.json({ ok: true, message: 'تم الاشتراك بنجاح' });
  } catch { res.json({ ok: true, message: 'أنت مشترك بالفعل' }); }
});

// Create order: totals are computed server-side from DB prices (never trust
// client-sent prices), stock is checked and decremented atomically.
app.post('/api/orders', (req, res) => {
  const b = req.body || {};
  const { customer_name, phone, email, address, city, payment, items, promo } = b;
  if (!customer_name || !phone || !address || !city) return err(res, 400, 'بيانات العميل ناقصة');
  if (!/^01[0-9]{9}$/.test(String(phone).replace(/\s/g, ''))) return err(res, 400, 'رقم الهاتف غير صالح');
  if (!Array.isArray(items) || items.length === 0) return err(res, 400, 'السلة فارغة');

  try {
    const result = transaction(() => {
      let subtotal = 0;
      const lines = [];
      const wanted = new Map(); // aggregate per product so duplicate lines can't oversell
      for (const it of items) {
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(it.product_id);
        if (!p) throw Object.assign(new Error('منتج غير موجود'), { status: 400 });
        const qty = Math.max(1, Math.min(10, parseInt(it.qty, 10) || 1));
        wanted.set(p.id, (wanted.get(p.id) || 0) + qty);
        if (p.stock < wanted.get(p.id)) throw Object.assign(new Error(`المخزون لا يكفي: ${p.name}`), { status: 409 });
        subtotal += p.price * qty;
        lines.push({ p, qty, color: it.color || null });
      }
      let discount = 0, promoCode = null;
      if (promo) {
        const pr = db.prepare('SELECT * FROM promos WHERE code = ? AND active = 1').get(String(promo).toUpperCase());
        if (pr) { discount = Math.round(subtotal * pr.percent / 100); promoCode = pr.code; }
      }
      const shipping = (subtotal - discount) >= FREE_SHIPPING_FROM ? 0 : SHIPPING;
      const tax = Math.round((subtotal - discount) * TAX_RATE);
      const total = subtotal - discount + shipping + tax;
      const orderNumber = 'LX-' + Math.floor(10000 + Math.random() * 90000);
      const r = db.prepare(`INSERT INTO orders
        (order_number,customer_name,phone,email,address,city,payment,subtotal,discount,shipping,tax,total,promo,status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'pending')`)
        .run(orderNumber, customer_name, phone, email || null, address, city,
          payment === 'card' ? 'card' : 'cod', subtotal, discount, shipping, tax, total, promoCode);
      const orderId = Number(r.lastInsertRowid);
      const insI = db.prepare('INSERT INTO order_items (order_id, product_id, name, color, qty, price) VALUES (?,?,?,?,?,?)');
      const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
      for (const { p, qty, color } of lines) { insI.run(orderId, p.id, p.name, color, qty, p.price); dec.run(qty, p.id); }
      return { order_number: orderNumber, subtotal, discount, shipping, tax, total };
    });
    res.status(201).json(result);
  } catch (e) {
    err(res, e.status || 500, e.message);
  }
});

app.get('/api/orders/track/:number', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(req.params.number.trim().toUpperCase());
  if (!o) return err(res, 404, 'لم يتم العثور على طلب بهذا الرقم');
  const items = db.prepare('SELECT name, color, qty, price FROM order_items WHERE order_id = ?').all(o.id);
  res.json({ order: { ...o, items } });
});

// ---------- admin ----------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username || '');
  if (!user || !auth.verifyPassword(password || '', user.password_hash)) return err(res, 401, 'بيانات الدخول غير صحيحة');
  res.json({ token: auth.createSession(user.id), username: user.username });
});

app.get('/api/admin/stats', auth.requireAdmin, (req, res) => {
  const revenue = db.prepare("SELECT COALESCE(SUM(total),0) AS s FROM orders WHERE status != 'cancelled'").get().s;
  const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  const products = db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(stock),0) AS stock FROM products').get();
  const lowStock = db.prepare('SELECT name, stock FROM products WHERE stock <= 15 ORDER BY stock').all();
  const daily = db.prepare(`SELECT date(created_at) AS day, SUM(total) AS revenue, COUNT(*) AS orders
    FROM orders WHERE created_at >= datetime('now','-14 days') GROUP BY day ORDER BY day`).all();
  const byCategory = db.prepare(`SELECT p.category, SUM(oi.qty * oi.price) AS revenue
    FROM order_items oi JOIN products p ON p.id = oi.product_id GROUP BY p.category ORDER BY revenue DESC`).all();
  const recent = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 8').all();
  res.json({ revenue, orders, products: products.c, stock: products.stock, lowStock, daily, byCategory, recent });
});

app.get('/api/admin/orders', auth.requireAdmin, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 100').all();
  for (const o of orders) o.items = db.prepare('SELECT name, color, qty, price FROM order_items WHERE order_id = ?').all(o.id);
  res.json({ orders });
});

app.patch('/api/admin/orders/:id/status', auth.requireAdmin, (req, res) => {
  const status = String((req.body || {}).status || '');
  if (!['pending', 'processing', 'shipped', 'delivered', 'cancelled'].includes(status)) return err(res, 400, 'حالة غير صالحة');
  const r = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!r.changes) return err(res, 404, 'الطلب غير موجود');
  res.json({ ok: true, status });
});

app.patch('/api/admin/products/:id', auth.requireAdmin, (req, res) => {
  const { stock, price } = req.body || {};
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) return err(res, 404, 'المنتج غير موجود');
  const newStock = stock === undefined ? p.stock : Math.max(0, parseInt(stock, 10) || 0);
  const newPrice = price === undefined ? p.price : Math.max(1, parseInt(price, 10) || p.price);
  db.prepare('UPDATE products SET stock = ?, price = ? WHERE id = ?').run(newStock, newPrice, p.id);
  res.json({ ok: true, product: productPublic(db.prepare('SELECT * FROM products WHERE id = ?').get(p.id)) });
});

// SPA fallback for client-side routes (/catalog, /product/..., /admin ...)
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.includes('.')) {
    return res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  }
  next();
});

seed();
if (require.main === module) {
  app.listen(PORT, () => console.log(`LUMIÈRE 3D Store listening on http://localhost:${PORT}`));
}
module.exports = app;
