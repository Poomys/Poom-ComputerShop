// server.js
// หลังบ้านของ Poom ComputerShop
// - เสิร์ฟหน้าเว็บร้าน (public/)
// - รับออเดอร์จากปุ่ม "สนใจสินค้า" และฟอร์มติดต่อ ผ่าน POST /api/orders
// - มีหน้า Admin (ล็อกอินด้วยรหัสผ่านเดียว) ไว้ดู/อัปเดตสถานะออเดอร์

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const store = require('./store');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.ADMIN_PASSWORD) {
  console.warn('⚠️  ไม่พบ ADMIN_PASSWORD ใน .env — กรุณาคัดลอก .env.example เป็น .env แล้วตั้งรหัสผ่านก่อนใช้งานจริง');
}
if (!process.env.SESSION_SECRET) {
  console.warn('⚠️  ไม่พบ SESSION_SECRET ใน .env — ระบบจะใช้ค่าเริ่มต้นชั่วคราว ควรตั้งค่าเองก่อนใช้งานจริง');
}

// เข้ารหัสรหัสผ่าน admin ไว้ครั้งเดียวตอนสตาร์ทเซิร์ฟเวอร์
const ADMIN_PASSWORD_HASH = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'changeme123', 10);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 8, // 8 ชั่วโมง
      httpOnly: true,
      sameSite: 'lax',
    },
  })
);

// เสิร์ฟหน้าเว็บร้าน (index.html, profile.jpg ฯลฯ)
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Middleware ----------
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  if (req.path.startsWith('/api/')) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  return res.redirect('/admin/login');
}

// ---------- Public API: รับออเดอร์จากหน้าเว็บ ----------
app.post('/api/orders', (req, res) => {
  const { type, name, phone, detail } = req.body || {};

  if (!detail || typeof detail !== 'string' || !detail.trim()) {
    return res.status(400).json({ error: 'missing detail' });
  }

  const order = store.addOrder({
    type: type === 'contact' ? 'contact' : 'product',
    name: (name || '-').toString().slice(0, 200),
    phone: (phone || '-').toString().slice(0, 50),
    detail: detail.toString().slice(0, 1000),
  });

  return res.status(201).json({ ok: true, order });
});

// ---------- Admin: login ----------
app.get('/admin/login', (req, res) => {
  if (req.session && req.session.isAdmin) {
    return res.redirect('/admin');
  }
  res.sendFile(path.join(__dirname, 'views', 'login.html'));
});

app.post('/admin/login', (req, res) => {
  const { password } = req.body || {};
  const ok = password && bcrypt.compareSync(password, ADMIN_PASSWORD_HASH);
  if (!ok) {
    return res.redirect('/admin/login?error=1');
  }
  req.session.isAdmin = true;
  return res.redirect('/admin');
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

// ---------- Admin: dashboard (ต้องล็อกอินก่อน) ----------
app.get('/admin', requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});

// ---------- Admin API: ดู/แก้ไขออเดอร์ (ต้องล็อกอินก่อน) ----------
app.get('/api/orders', requireAdmin, (req, res) => {
  res.json({ orders: store.getAllOrders() });
});

app.patch('/api/orders/:id', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!['new', 'contacted', 'done'].includes(status)) {
    return res.status(400).json({ error: 'invalid status' });
  }
  const updated = store.updateOrderStatus(req.params.id, status);
  if (!updated) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true, order: updated });
});

app.delete('/api/orders/:id', requireAdmin, (req, res) => {
  const deleted = store.deleteOrder(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`✅ Poom ComputerShop server กำลังทำงานที่ http://localhost:${PORT}`);
  console.log(`   หน้าร้าน:   http://localhost:${PORT}/`);
  console.log(`   หน้า Admin: http://localhost:${PORT}/admin/login`);
});
