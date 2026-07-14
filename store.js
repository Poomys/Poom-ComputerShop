// store.js
// ตัวเก็บข้อมูลออเดอร์แบบง่าย ๆ โดยเก็บลงไฟล์ JSON (data/orders.json)
// ไม่ต้องติดตั้งฐานข้อมูลแยก เหมาะกับร้านขนาดเล็ก-กลางที่มีออเดอร์ไม่เยอะมาก
// ถ้าในอนาคตออเดอร์เยอะขึ้นมาก ค่อยย้ายไปใช้ฐานข้อมูลจริง เช่น SQLite/Postgres ได้

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'orders.json');

// คิวสำหรับเขียนไฟล์ทีละงาน กันข้อมูลชนกันเวลามีคำขอเข้ามาพร้อมกัน
let writeQueue = Promise.resolve();

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ orders: [], nextId: 1 }, null, 2), 'utf-8');
  }
}

function readAll() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    // ไฟล์เสีย/ว่าง ให้เริ่มใหม่แบบปลอดภัยไว้ก่อน
    return { orders: [], nextId: 1 };
  }
}

function writeAll(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function withWriteLock(fn) {
  const result = writeQueue.then(() => fn());
  // ไม่ว่าจะสำเร็จหรือ error ก็ให้คิวเดินต่อได้
  writeQueue = result.catch(() => {});
  return result;
}

/**
 * เพิ่มออเดอร์ใหม่
 * @param {{type: string, name: string, phone: string, detail: string}} order
 */
function addOrder(order) {
  return withWriteLock(() => {
    const data = readAll();
    const newOrder = {
      id: data.nextId,
      type: order.type || 'other',       // 'product' | 'contact'
      name: order.name || '-',
      phone: order.phone || '-',
      detail: order.detail || '-',
      status: 'new',                      // 'new' | 'contacted' | 'done'
      createdAt: new Date().toISOString(),
    };
    data.orders.unshift(newOrder);
    data.nextId += 1;
    writeAll(data);
    return newOrder;
  });
}

function getAllOrders() {
  const data = readAll();
  return data.orders;
}

function updateOrderStatus(id, status) {
  return withWriteLock(() => {
    const data = readAll();
    const order = data.orders.find((o) => o.id === Number(id));
    if (!order) return null;
    order.status = status;
    writeAll(data);
    return order;
  });
}

function deleteOrder(id) {
  return withWriteLock(() => {
    const data = readAll();
    const before = data.orders.length;
    data.orders = data.orders.filter((o) => o.id !== Number(id));
    writeAll(data);
    return data.orders.length < before;
  });
}

module.exports = {
  addOrder,
  getAllOrders,
  updateOrderStatus,
  deleteOrder,
};
