import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { CanteenDatabase, createInitialDatabase } from './src/data/seedData';
import {
  AuthUser,
  OrderRecord,
  OrderStatus,
  PenaltyRecord,
  PenaltyStatus,
  UserRole,
  VoucherRecord,
} from './src/types/canteen';

const PORT = 3000;
const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'canteen-db.json');
const SECRET_FILE = path.join(DB_DIR, '.session-secret');

function loadOrCreateTokenSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  return generated;
}

const TOKEN_SECRET = loadOrCreateTokenSecret();

interface ServerDatabase extends CanteenDatabase {
  passwordHashes: {
    students: Record<string, string>;
    staff: Record<string, string>;
    admins: Record<string, string>;
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload: AuthUser): string {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthUser;
  } catch {
    return null;
  }
}

function seedServerDb(): ServerDatabase {
  const base = createInitialDatabase();
  const stuPass = hashPassword('Student@123');
  const staffPass = hashPassword('Staff@123');
  const adminPass = hashPassword('Admin@123');

  const passwordHashes = {
    students: Object.fromEntries(base.students.map((s) => [s.enrollmentNumber, stuPass])),
    staff: Object.fromEntries(base.staff.map((st) => [st.username, staffPass])),
    admins: Object.fromEntries(base.admins.map((a) => [a.username, adminPass])),
  };

  return { ...base, passwordHashes };
}

function loadDb(): ServerDatabase {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as ServerDatabase;
    } catch {
      // fall through to reseed
    }
  }
  const initial = seedServerDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
  return initial;
}

function saveDb(db: ServerDatabase) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function generateVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CANTEEN-${suffix}`;
}

function checkOverdueOrders(db: ServerDatabase): number {
  if (!db.settings.autoPenaltyEnabled) return 0;
  const limitMs = db.settings.collectionTimeLimitMinutes * 60_000;
  const nowMs = Date.now();
  let flagged = 0;

  for (const order of db.orders) {
    if (order.status === 'READY_FOR_COLLECTION' && order.readyAt) {
      const readyMs = new Date(order.readyAt).getTime();
      if (nowMs - readyMs >= limitMs && !db.penalties.some((p) => p.orderId === order.id)) {
        order.status = 'UNCOLLECTED';
        order.updatedAt = new Date().toISOString();
        const penalty: PenaltyRecord = {
          id: (db.penalties.reduce((m, p) => Math.max(m, p.id), 0) || 0) + 1,
          orderId: order.id,
          orderCode: order.orderCode,
          tokenNumber: order.tokenNumber,
          studentId: order.studentId,
          studentName: order.studentName,
          studentEnrollment: order.studentEnrollment,
          penaltyAmount: db.settings.penaltyAmount,
          reason: `Order ${order.orderCode} (${order.tokenNumber}) exceeded ${db.settings.collectionTimeLimitMinutes}-minute collection window.`,
          status: 'UNPAID',
          flaggedAt: new Date().toISOString(),
          resolvedAt: null,
        };
        db.penalties.unshift(penalty);
        db.notifications.unshift({
          id: (db.notifications.reduce((m, n) => Math.max(m, n.id), 0) || 0) + 1,
          studentId: order.studentId,
          title: `Uncollected Order Penalty: ${order.tokenNumber}`,
          message: `Order ${order.orderCode} was flagged uncollected. Penalty: ₹${db.settings.penaltyAmount}.`,
          notificationType: 'PENALTY',
          isRead: false,
          relatedOrderId: order.id,
          createdAt: new Date().toISOString(),
        });
        flagged++;
      }
    }
  }
  if (flagged > 0) saveDb(db);
  return flagged;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const user = verifyToken(auth.slice(7));
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  req.user = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    next();
  };
}

function addFolderToZip(zip: JSZip, folderPath: string, zipPrefix: string) {
  if (!fs.existsSync(folderPath)) return;
  for (const entry of fs.readdirSync(folderPath, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', 'data', 'target'].includes(entry.name)) continue;
    const full = path.join(folderPath, entry.name);
    const rel = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addFolderToZip(zip, full, rel);
    } else if (!entry.name.endsWith('.zip')) {
      zip.file(rel, fs.readFileSync(full));
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'CampusBite Smart Canteen API' });
  });

  // AUTH ROUTES
  app.post('/api/auth/student/login', (req, res) => {
    const db = loadDb();
    const clean = String(req.body.identifier || '').trim();
    const password = String(req.body.password || '');
    const stu = db.students.find(
      (s) => s.enrollmentNumber.toLowerCase() === clean.toLowerCase() || s.mobileNumber === clean
    );
    if (!stu || !stu.active || !verifyPassword(password, db.passwordHashes.students[stu.enrollmentNumber])) {
      res.status(401).json({ error: 'Invalid enrollment/mobile number or password.' });
      return;
    }
    const user: AuthUser = {
      id: stu.id,
      role: 'STUDENT',
      fullName: stu.fullName,
      identifier: stu.enrollmentNumber,
      email: stu.email,
      mobileNumber: stu.mobileNumber,
      department: stu.department,
      semester: stu.semester,
    };
    res.json({ token: signToken(user), user });
  });

  app.post('/api/auth/staff/login', (req, res) => {
    const db = loadDb();
    const clean = String(req.body.identifier || '').trim();
    const password = String(req.body.password || '');
    const st = db.staff.find((s) => s.username.toLowerCase() === clean.toLowerCase());
    if (!st || !st.active || !verifyPassword(password, db.passwordHashes.staff[st.username])) {
      res.status(401).json({ error: 'Invalid staff username or password.' });
      return;
    }
    const user: AuthUser = {
      id: st.id,
      role: 'STAFF',
      fullName: st.fullName,
      identifier: st.username,
      email: st.email,
      mobileNumber: st.mobileNumber,
      department: st.designation,
    };
    res.json({ token: signToken(user), user });
  });

  app.post('/api/auth/admin/login', (req, res) => {
    const db = loadDb();
    const clean = String(req.body.identifier || '').trim();
    const password = String(req.body.password || '');
    const adm = db.admins.find((a) => a.username.toLowerCase() === clean.toLowerCase());
    if (!adm || !adm.active || !verifyPassword(password, db.passwordHashes.admins[adm.username])) {
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }
    const user: AuthUser = {
      id: adm.id,
      role: 'ADMIN',
      fullName: adm.fullName,
      identifier: adm.username,
      email: adm.email,
      department: 'College Administration',
    };
    res.json({ token: signToken(user), user });
  });

  app.post('/api/auth/student/register', (req, res) => {
    const db = loadDb();
    const enroll = String(req.body.enrollmentNumber || '').trim().toUpperCase();
    const fullName = String(req.body.fullName || '').trim();
    const mobile = String(req.body.mobileNumber || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!enroll || !fullName || !email) {
      res.status(400).json({ error: 'Enrollment, full name, and email are required.' });
      return;
    }
    if (!/^[0-9]{10}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be 10 digits.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.students.some((s) => s.enrollmentNumber.toLowerCase() === enroll.toLowerCase())) {
      res.status(409).json({ error: 'Enrollment number already registered.' });
      return;
    }
    if (db.students.some((s) => s.mobileNumber === mobile)) {
      res.status(409).json({ error: 'Mobile number already registered.' });
      return;
    }

    const id = (db.students.reduce((m, s) => Math.max(m, s.id), 0) || 0) + 1;
    const student = {
      id,
      enrollmentNumber: enroll,
      fullName,
      mobileNumber: mobile,
      email,
      department: String(req.body.department || 'B.Tech CSE (Data Science)'),
      semester: Number(req.body.semester || 6),
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.students.push(student);
    db.rewards.push({
      id: (db.rewards.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1,
      studentId: id,
      studentName: student.fullName,
      enrollmentNumber: student.enrollmentNumber,
      cumulativeEligibleSpending: 0,
      currentCycleSpending: 0,
      totalVouchersUnlocked: 0,
      totalVouchersRedeemed: 0,
      lastUnlockedAt: null,
    });
    db.passwordHashes.students[enroll] = hashPassword(password);
    saveDb(db);

    const user: AuthUser = {
      id,
      role: 'STUDENT',
      fullName: student.fullName,
      identifier: enroll,
      email,
      mobileNumber: mobile,
      department: student.department,
      semester: student.semester,
    };
    res.status(201).json({ token: signToken(user), user });
  });

  app.post('/api/auth/student/reset-password', (req, res) => {
    const db = loadDb();
    const clean = String(req.body.identifier || '').trim();
    const newPass = String(req.body.newPassword || '');
    const stu = db.students.find(
      (s) => s.enrollmentNumber.toLowerCase() === clean.toLowerCase() || s.mobileNumber === clean
    );
    if (!stu) {
      res.status(404).json({ error: 'No student account found with that enrollment or mobile number.' });
      return;
    }
    if (newPass.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    db.passwordHashes.students[stu.enrollmentNumber] = hashPassword(newPass);
    saveDb(db);
    res.json({ message: 'Password updated.' });
  });

  // MENU & INVENTORY
  app.get('/api/menu/categories', (_req, res) => {
    const db = loadDb();
    res.json(db.categories.filter((c) => c.active));
  });

  app.post('/api/menu/categories', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    const cat = {
      id: (db.categories.reduce((m, c) => Math.max(m, c.id), 0) || 0) + 1,
      name: String(req.body.name || '').trim(),
      description: String(req.body.description || '').trim(),
      displayOrder: db.categories.length + 1,
      active: true,
    };
    db.categories.push(cat);
    saveDb(db);
    res.status(201).json(cat);
  });

  app.get('/api/menu/items', (_req, res) => {
    const db = loadDb();
    res.json(
      db.foodItems.map((f) => ({
        ...f,
        categoryName: db.categories.find((c) => c.id === f.categoryId)?.name || f.categoryName || 'General',
      }))
    );
  });

  app.post('/api/menu/items', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    const cat = db.categories.find((c) => c.id === Number(req.body.categoryId));
    const stock = Math.max(0, Number(req.body.stockQuantity ?? 20));
    const item = {
      id: (db.foodItems.reduce((m, f) => Math.max(m, f.id), 0) || 0) + 1,
      categoryId: cat ? cat.id : 1,
      categoryName: cat ? cat.name : 'General',
      name: String(req.body.name || '').trim(),
      description: String(req.body.description || '').trim(),
      price: Number(req.body.price || 50),
      dietType: (req.body.dietType === 'NON_VEG' ? 'NON_VEG' : 'VEG') as 'VEG' | 'NON_VEG',
      imageUrl: String(req.body.imageUrl || '').trim(),
      prepTimeMinutes: Number(req.body.prepTimeMinutes || 10),
      available: req.body.available !== false && stock > 0,
      stockQuantity: stock,
      lowStockThreshold: Number(req.body.lowStockThreshold || 8),
      unit: String(req.body.unit || 'servings'),
    };
    db.foodItems.push(item);
    saveDb(db);
    res.status(201).json(item);
  });

  app.put('/api/menu/items/:id', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    const item = db.foodItems.find((f) => f.id === Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Food item not found.' });
      return;
    }
    Object.assign(item, req.body);
    if (req.body.categoryId) {
      item.categoryName = db.categories.find((c) => c.id === Number(req.body.categoryId))?.name || item.categoryName;
    }
    saveDb(db);
    res.json(item);
  });

  app.delete('/api/menu/items/:id', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    db.foodItems = db.foodItems.filter((f) => f.id !== Number(req.params.id));
    saveDb(db);
    res.status(204).send();
  });

  app.patch('/api/inventory/:foodItemId', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    const item = db.foodItems.find((f) => f.id === Number(req.params.foodItemId));
    if (!item) {
      res.status(404).json({ error: 'Food item not found.' });
      return;
    }
    item.stockQuantity = Math.max(0, Number(req.body.stockQuantity));
    if (req.body.lowStockThreshold !== undefined) {
      item.lowStockThreshold = Math.max(1, Number(req.body.lowStockThreshold));
    }
    item.available = item.stockQuantity > 0;
    saveDb(db);
    res.json(item);
  });

  // ORDERS
  app.post('/api/orders', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const studentId = req.user!.id;
    const idempotencyKey = req.body.idempotencyKey as string | undefined;
    if (idempotencyKey) {
      const existing = db.orders.find((o) => o.idempotencyKey === idempotencyKey);
      if (existing) {
        res.json(existing);
        return;
      }
    }
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const reqItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (reqItems.length === 0) {
      res.status(400).json({ error: 'Order must contain at least one item.' });
      return;
    }

    let subtotal = 0;
    const orderItems: OrderRecord['items'] = [];
    for (const entry of reqItems) {
      const food = db.foodItems.find((f) => f.id === Number(entry.foodItemId));
      const qty = Math.max(1, Number(entry.quantity || 1));
      if (!food || !food.available || food.stockQuantity < qty) {
        res.status(400).json({ error: `${food?.name || 'Item'} is unavailable or out of stock.` });
        return;
      }
      const lineTotal = food.price * qty;
      subtotal += lineTotal;
      orderItems.push({
        id: orderItems.length + 1,
        foodItemId: food.id,
        itemNameSnapshot: food.name,
        unitPrice: food.price,
        quantity: qty,
        lineTotal,
      });
    }

    let voucher: VoucherRecord | undefined;
    let discount = 0;
    if (req.body.voucherCode?.trim()) {
      voucher = db.vouchers.find(
        (v) => v.voucherCode.toUpperCase() === String(req.body.voucherCode).trim().toUpperCase()
      );
      if (!voucher || voucher.studentId !== studentId) {
        res.status(400).json({ error: 'Invalid voucher code.' });
        return;
      }
      if (voucher.status !== 'UNLOCKED') {
        res.status(400).json({ error: 'Voucher has already been redeemed.' });
        return;
      }
      discount = Math.min(voucher.discountValue, subtotal);
    }

    const finalAmount = Math.max(0, subtotal - discount);
    const seq = db.nextOrderSeq++;
    const orderId = (db.orders.reduce((m, o) => Math.max(m, o.id), 0) || 0) + 1;
    const nowIso = new Date().toISOString();
    const paymentMethod = req.body.paymentMethod === 'ONLINE_DEMO' ? 'ONLINE_DEMO' : 'CASH_COUNTER';

    const payment = {
      id: (db.payments.reduce((m, p) => Math.max(m, p.id), 0) || 0) + 1,
      orderId,
      studentId,
      paymentMethod: paymentMethod as 'ONLINE_DEMO' | 'CASH_COUNTER',
      amount: finalAmount,
      paymentStatus: (paymentMethod === 'ONLINE_DEMO' ? 'DEMO_PAID' : 'PENDING') as 'DEMO_PAID' | 'PENDING',
      transactionReference: `${paymentMethod === 'ONLINE_DEMO' ? 'TXN-DEMO-' : 'CASH-'}${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      isSimulated: paymentMethod === 'ONLINE_DEMO',
      paidAt: paymentMethod === 'ONLINE_DEMO' ? nowIso : null,
      createdAt: nowIso,
    };

    const order: OrderRecord = {
      id: orderId,
      orderCode: `ORD-2026-${1000 + seq}`,
      tokenNumber: `TKN-${seq}`,
      studentId,
      studentName: student.fullName,
      studentEnrollment: student.enrollmentNumber,
      studentMobile: student.mobileNumber,
      subtotalAmount: subtotal,
      voucherDiscount: discount,
      finalAmount,
      appliedVoucherCode: voucher ? voucher.voucherCode : null,
      status: 'ORDER_PLACED',
      specialInstructions: req.body.specialInstructions,
      readyAt: null,
      collectedAt: null,
      rejectionReason: null,
      idempotencyKey,
      items: orderItems,
      payment,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (voucher) {
      voucher.status = 'REDEEMED';
      voucher.redeemedOrderId = order.id;
      voucher.redeemedOrderCode = order.orderCode;
      voucher.redeemedAt = nowIso;
      const rew = db.rewards.find((r) => r.studentId === studentId);
      if (rew) rew.totalVouchersRedeemed += 1;
    }

    db.orders.unshift(order);
    db.payments.unshift(payment);
    db.notifications.unshift({
      id: (db.notifications.reduce((m, n) => Math.max(m, n.id), 0) || 0) + 1,
      studentId,
      title: `Order Placed (${order.tokenNumber})`,
      message: `Order ${order.orderCode} for ₹${finalAmount} placed successfully.`,
      notificationType: 'GENERAL',
      isRead: false,
      relatedOrderId: order.id,
      createdAt: nowIso,
    });
    saveDb(db);
    res.status(201).json(order);
  });

  app.get('/api/orders/my', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    checkOverdueOrders(db);
    res.json(
      db.orders
        .filter((o) => o.studentId === req.user!.id)
        .map((o) => ({ ...o, payment: db.payments.find((p) => p.orderId === o.id) }))
    );
  });

  app.get('/api/orders', requireAuth, requireRole('STAFF', 'ADMIN'), (_req, res) => {
    const db = loadDb();
    checkOverdueOrders(db);
    res.json(db.orders.map((o) => ({ ...o, payment: db.payments.find((p) => p.orderId === o.id) })));
  });

  app.post('/api/orders/:id/cancel', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === Number(req.params.id) && o.studentId === req.user!.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status !== 'ORDER_PLACED' && order.status !== 'ACCEPTED') {
      res.status(400).json({ error: 'Cannot cancel after preparation starts.' });
      return;
    }
    order.status = 'CANCELLED';
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json(order);
  });

  app.patch('/api/orders/:id/status', requireAuth, requireRole('STAFF', 'ADMIN'), (req, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === Number(req.params.id));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const status = req.body.status as OrderStatus;
    if (order.status === status) {
      res.json(order);
      return;
    }
    const nowIso = new Date().toISOString();
    order.status = status;
    order.updatedAt = nowIso;

    if (status === 'READY_FOR_COLLECTION') {
      order.readyAt = nowIso;
    } else if (status === 'REJECTED') {
      order.rejectionReason = String(req.body.rejectionReason || 'Unavailable at counter');
    } else if (status === 'COMPLETED') {
      order.collectedAt = nowIso;
      for (const item of order.items) {
        const food = db.foodItems.find((f) => f.id === item.foodItemId);
        if (food) {
          food.stockQuantity = Math.max(0, food.stockQuantity - item.quantity);
          if (food.stockQuantity === 0) food.available = false;
        }
      }
      const pay = db.payments.find((p) => p.orderId === order.id);
      if (pay && pay.paymentStatus === 'PENDING') {
        pay.paymentStatus = 'PAID';
        pay.paidAt = nowIso;
      }
      if (order.finalAmount > 0) {
        let rew = db.rewards.find((r) => r.studentId === order.studentId);
        if (!rew) {
          rew = {
            id: (db.rewards.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1,
            studentId: order.studentId,
            studentName: order.studentName,
            enrollmentNumber: order.studentEnrollment,
            cumulativeEligibleSpending: 0,
            currentCycleSpending: 0,
            totalVouchersUnlocked: 0,
            totalVouchersRedeemed: 0,
            lastUnlockedAt: null,
          };
          db.rewards.push(rew);
        }
        rew.cumulativeEligibleSpending += order.finalAmount;
        let cycle = rew.currentCycleSpending + order.finalAmount;
        while (cycle >= db.settings.rewardSpendingThreshold) {
          cycle -= db.settings.rewardSpendingThreshold;
          const code = generateVoucherCode();
          db.vouchers.unshift({
            id: (db.vouchers.reduce((m, v) => Math.max(m, v.id), 0) || 0) + 1,
            voucherCode: code,
            studentId: order.studentId,
            studentName: order.studentName,
            discountValue: db.settings.voucherMonetaryValue,
            unlockedAtSpending: rew.cumulativeEligibleSpending,
            status: 'UNLOCKED',
            redeemedOrderId: null,
            redeemedOrderCode: null,
            redeemedAt: null,
            createdAt: nowIso,
          });
          rew.totalVouchersUnlocked += 1;
          rew.lastUnlockedAt = nowIso;
          db.notifications.unshift({
            id: (db.notifications.reduce((m, n) => Math.max(m, n.id), 0) || 0) + 1,
            studentId: order.studentId,
            title: `Free Food Voucher Unlocked: ${code}`,
            message: `You crossed ₹${db.settings.rewardSpendingThreshold} in completed orders! Redeem ₹${db.settings.voucherMonetaryValue} off your next order.`,
            notificationType: 'REWARD_UNLOCKED',
            isRead: false,
            relatedOrderId: order.id,
            createdAt: nowIso,
          });
        }
        rew.currentCycleSpending = cycle;
      }
    } else if (status === 'UNCOLLECTED') {
      if (!db.penalties.some((p) => p.orderId === order.id)) {
        db.penalties.unshift({
          id: (db.penalties.reduce((m, p) => Math.max(m, p.id), 0) || 0) + 1,
          orderId: order.id,
          orderCode: order.orderCode,
          tokenNumber: order.tokenNumber,
          studentId: order.studentId,
          studentName: order.studentName,
          studentEnrollment: order.studentEnrollment,
          penaltyAmount: db.settings.penaltyAmount,
          reason: `Marked uncollected for ${order.orderCode} (${order.tokenNumber}).`,
          status: 'UNPAID',
          flaggedAt: nowIso,
          resolvedAt: null,
        });
      }
    }

    const notifMap: Partial<
      Record<
        OrderStatus,
        { title: string; type: 'ORDER_ACCEPTED' | 'PREPARING' | 'ORDER_READY' | 'ORDER_CANCELLED' | 'PENALTY' }
      >
    > = {
      ACCEPTED: { title: `Order Accepted: ${order.tokenNumber}`, type: 'ORDER_ACCEPTED' },
      PREPARING: { title: `Preparing Meal: ${order.tokenNumber}`, type: 'PREPARING' },
      READY_FOR_COLLECTION: { title: `Order Ready: ${order.tokenNumber}`, type: 'ORDER_READY' },
      REJECTED: { title: `Order Rejected: ${order.tokenNumber}`, type: 'ORDER_CANCELLED' },
      UNCOLLECTED: { title: `Uncollected Penalty: ${order.tokenNumber}`, type: 'PENALTY' },
    };
    const meta = notifMap[status];
    if (meta) {
      db.notifications.unshift({
        id: (db.notifications.reduce((m, n) => Math.max(m, n.id), 0) || 0) + 1,
        studentId: order.studentId,
        title: meta.title,
        message: `Order ${order.orderCode} status updated to ${status.replace(/_/g, ' ')}.`,
        notificationType: meta.type,
        isRead: false,
        relatedOrderId: order.id,
        createdAt: nowIso,
      });
    }

    saveDb(db);
    res.json(order);
  });

  app.post('/api/orders/check-uncollected', requireAuth, requireRole('STAFF', 'ADMIN'), (_req, res) => {
    const db = loadDb();
    res.json({ flaggedCount: checkOverdueOrders(db) });
  });

  // REWARDS & SETTINGS
  app.get('/api/rewards/my', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const studentId = req.user!.id;
    const reward = db.rewards.find((r) => r.studentId === studentId) || {
      id: 0,
      studentId,
      cumulativeEligibleSpending: 0,
      currentCycleSpending: 0,
      totalVouchersUnlocked: 0,
      totalVouchersRedeemed: 0,
      lastUnlockedAt: null,
    };
    res.json({
      reward,
      threshold: db.settings.rewardSpendingThreshold,
      voucherValue: db.settings.voucherMonetaryValue,
      remainingToUnlock: Math.max(0, db.settings.rewardSpendingThreshold - reward.currentCycleSpending),
      vouchers: db.vouchers.filter((v) => v.studentId === studentId),
    });
  });

  app.get('/api/rewards/overview', requireAuth, requireRole('STAFF', 'ADMIN'), (_req, res) => {
    const db = loadDb();
    res.json({ rewards: db.rewards, vouchers: db.vouchers, settings: db.settings });
  });

  app.get('/api/admin/settings', requireAuth, (_req, res) => {
    res.json(loadDb().settings);
  });

  app.put('/api/admin/settings', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    db.settings = { ...db.settings, ...req.body };
    saveDb(db);
    res.json(db.settings);
  });

  // PENALTIES
  app.get('/api/penalties/my', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    checkOverdueOrders(db);
    res.json(db.penalties.filter((p) => p.studentId === req.user!.id));
  });

  app.get('/api/penalties', requireAuth, requireRole('STAFF', 'ADMIN'), (_req, res) => {
    const db = loadDb();
    checkOverdueOrders(db);
    res.json(db.penalties);
  });

  app.patch('/api/penalties/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const p = db.penalties.find((x) => x.id === Number(req.params.id));
    if (!p) {
      res.status(404).json({ error: 'Penalty not found.' });
      return;
    }
    p.status = req.body.status as PenaltyStatus;
    p.resolvedAt = p.status === 'UNPAID' ? null : new Date().toISOString();
    saveDb(db);
    res.json(p);
  });

  // FEEDBACK & NOTIFICATIONS
  app.get('/api/feedback', requireAuth, (_req, res) => {
    res.json(loadDb().feedback);
  });

  app.post('/api/feedback', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const stu = db.students.find((s) => s.id === req.user!.id);
    if (!stu) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const order = req.body.orderId ? db.orders.find((o) => o.id === Number(req.body.orderId)) : undefined;
    const fb = {
      id: (db.feedback.reduce((m, f) => Math.max(m, f.id), 0) || 0) + 1,
      studentId: stu.id,
      studentName: stu.fullName,
      studentEnrollment: stu.enrollmentNumber,
      orderId: order ? order.id : null,
      orderCode: order ? order.orderCode : null,
      rating: Number(req.body.rating || 5),
      comment: String(req.body.comment || '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(fb);
    saveDb(db);
    res.status(201).json(fb);
  });

  app.get('/api/notifications/my', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    res.json(loadDb().notifications.filter((n) => n.studentId === req.user!.id));
  });

  app.patch('/api/notifications/:id/read', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const n = db.notifications.find((x) => x.id === Number(req.params.id) && x.studentId === req.user!.id);
    if (n) {
      n.isRead = true;
      saveDb(db);
    }
    res.status(204).send();
  });

  app.post('/api/notifications/read-all', requireAuth, requireRole('STUDENT'), (req: AuthedRequest, res) => {
    const db = loadDb();
    db.notifications.forEach((n) => {
      if (n.studentId === req.user!.id) n.isRead = true;
    });
    saveDb(db);
    res.status(204).send();
  });

  // ADMIN USER MANAGEMENT & REPORTS
  app.get('/api/admin/users', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = loadDb();
    res.json({ students: db.students, staff: db.staff });
  });

  app.post('/api/admin/users/student', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const enroll = String(req.body.enrollmentNumber || '').trim().toUpperCase();
    const mobile = String(req.body.mobileNumber || '').trim();
    if (db.students.some((s) => s.enrollmentNumber.toLowerCase() === enroll.toLowerCase())) {
      res.status(409).json({ error: 'Enrollment number already exists.' });
      return;
    }
    const id = (db.students.reduce((m, s) => Math.max(m, s.id), 0) || 0) + 1;
    const stu = {
      id,
      enrollmentNumber: enroll,
      fullName: String(req.body.fullName || '').trim(),
      mobileNumber: mobile,
      email: String(req.body.email || '').trim().toLowerCase(),
      department: String(req.body.department || 'B.Tech CSE (Data Science)'),
      semester: Number(req.body.semester || 6),
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.students.push(stu);
    db.rewards.push({
      id: (db.rewards.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1,
      studentId: id,
      studentName: stu.fullName,
      enrollmentNumber: stu.enrollmentNumber,
      cumulativeEligibleSpending: 0,
      currentCycleSpending: 0,
      totalVouchersUnlocked: 0,
      totalVouchersRedeemed: 0,
      lastUnlockedAt: null,
    });
    db.passwordHashes.students[enroll] = hashPassword(String(req.body.password || 'Student@123'));
    saveDb(db);
    res.status(201).json(stu);
  });

  app.post('/api/admin/users/staff', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const uname = String(req.body.username || '').trim().toLowerCase();
    if (db.staff.some((s) => s.username.toLowerCase() === uname)) {
      res.status(409).json({ error: 'Username already exists.' });
      return;
    }
    const id = (db.staff.reduce((m, s) => Math.max(m, s.id), 0) || 0) + 1;
    const st = {
      id,
      username: uname,
      fullName: String(req.body.fullName || '').trim(),
      mobileNumber: String(req.body.mobileNumber || '').trim(),
      email: String(req.body.email || '').trim().toLowerCase(),
      designation: String(req.body.designation || 'Counter Staff'),
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.staff.push(st);
    db.passwordHashes.staff[uname] = hashPassword(String(req.body.password || 'Staff@123'));
    saveDb(db);
    res.status(201).json(st);
  });

  app.patch('/api/admin/users/:role/:id/status', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const active = Boolean(req.body.active);
    if (req.params.role === 'STUDENT') {
      const stu = db.students.find((s) => s.id === id);
      if (!stu) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      stu.active = active;
      saveDb(db);
      res.json(stu);
      return;
    }
    const st = db.staff.find((s) => s.id === id);
    if (!st) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    st.active = active;
    saveDb(db);
    res.json(st);
  });

  app.post('/api/admin/vouchers', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const studentId = Number(req.body.studentId);
    const discountValue = Math.max(10, Number(req.body.discountValue || db.settings.voucherMonetaryValue));
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const code = generateVoucherCode().replace('CANTEEN-', 'CANTEEN-ADM-');
    const voucher: VoucherRecord = {
      id: (db.vouchers.reduce((m, v) => Math.max(m, v.id), 0) || 0) + 1,
      voucherCode: code,
      studentId: stu.id,
      studentName: stu.fullName,
      discountValue,
      unlockedAtSpending: db.rewards.find((r) => r.studentId === stu.id)?.cumulativeEligibleSpending ?? 0,
      status: 'UNLOCKED',
      redeemedOrderId: null,
      redeemedOrderCode: null,
      redeemedAt: null,
      createdAt: nowIso,
    };
    db.vouchers.unshift(voucher);
    const rew = db.rewards.find((r) => r.studentId === stu.id);
    if (rew) {
      rew.totalVouchersUnlocked += 1;
      rew.lastUnlockedAt = nowIso;
    }
    db.notifications.unshift({
      id: (db.notifications.reduce((m, n) => Math.max(m, n.id), 0) || 0) + 1,
      studentId: stu.id,
      title: `Bonus Voucher Issued: ${code}`,
      message: `College Administration issued a ₹${discountValue} bonus food voucher to your account.`,
      notificationType: 'REWARD_UNLOCKED',
      isRead: false,
      relatedOrderId: null,
      createdAt: nowIso,
    });
    saveDb(db);
    res.status(201).json(voucher);
  });

  app.delete('/api/admin/users/:role/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    if (req.params.role === 'STUDENT') db.students = db.students.filter((s) => s.id !== id);
    else db.staff = db.staff.filter((s) => s.id !== id);
    saveDb(db);
    res.status(204).send();
  });

  app.get('/api/reports/summary', requireAuth, requireRole('STAFF', 'ADMIN'), (_req, res) => {
    const db = loadDb();
    checkOverdueOrders(db);
    const completed = db.orders.filter((o) => o.status === 'COMPLETED');
    const pending = db.orders.filter((o) =>
      ['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status)
    );
    const cancelledOrRejected = db.orders.filter((o) => ['CANCELLED', 'REJECTED'].includes(o.status));
    const uncollected = db.orders.filter((o) => o.status === 'UNCOLLECTED');

    const dailyMap = new Map<string, { revenue: number; orders: number }>();
    for (const o of db.orders) {
      const day = o.createdAt.slice(0, 10);
      const cur = dailyMap.get(day) || { revenue: 0, orders: 0 };
      cur.orders += 1;
      if (o.status === 'COMPLETED') cur.revenue += o.finalAmount;
      dailyMap.set(day, cur);
    }

    const itemMap = new Map<string, { quantity: number; revenue: number }>();
    for (const o of db.orders) {
      if (o.status === 'CANCELLED' || o.status === 'REJECTED') continue;
      for (const it of o.items) {
        const cur = itemMap.get(it.itemNameSnapshot) || { quantity: 0, revenue: 0 };
        cur.quantity += it.quantity;
        cur.revenue += it.lineTotal;
        itemMap.set(it.itemNameSnapshot, cur);
      }
    }

    res.json({
      totalStudents: db.students.length,
      totalStaff: db.staff.length,
      totalOrders: db.orders.length,
      pendingOrders: pending.length,
      completedOrders: completed.length,
      cancelledOrRejectedOrders: cancelledOrRejected.length,
      uncollectedOrders: uncollected.length,
      totalRevenue: completed.reduce((s, o) => s + o.finalAmount, 0),
      activeFoodItems: db.foodItems.filter((f) => f.available).length,
      unlockedVouchers: db.vouchers.filter((v) => v.status === 'UNLOCKED').length,
      redeemedVouchers: db.vouchers.filter((v) => v.status === 'REDEEMED').length,
      dailyRevenueSeries: Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, val]) => ({ date, revenue: val.revenue, orders: val.orders })),
      popularItemsSeries: Array.from(itemMap.entries())
        .map(([name, val]) => ({ name, quantity: val.quantity, revenue: val.revenue }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 6),
      topStudentsSeries: db.students
        .map((s) => ({
          name: s.fullName,
          enrollment: s.enrollmentNumber,
          spending: db.rewards.find((r) => r.studentId === s.id)?.cumulativeEligibleSpending ?? 0,
          ordersCount: db.orders.filter((o) => o.studentId === s.id).length,
        }))
        .sort((a, b) => b.spending - a.spending),
    });
  });

  app.post('/api/demo/seed-extra', (_req, res) => {
    const db = loadDb();
    const pastIso = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();
    const nowIso = new Date().toISOString();
    let addedStudents = 0;
    let addedItems = 0;
    let addedOrders = 0;

    const sampleStudents = [
      { enrollmentNumber: 'CS2024055', fullName: 'Ananya Gupta', mobileNumber: '9822334455', email: 'ananya.g@college.edu', department: 'B.Tech CSE', semester: 6 },
      { enrollmentNumber: 'CS2024071', fullName: 'Kabir Mehta', mobileNumber: '9833445566', email: 'kabir.m@college.edu', department: 'B.Tech IT', semester: 4 },
    ];
    for (const s of sampleStudents) {
      if (!db.students.some((x) => x.enrollmentNumber === s.enrollmentNumber)) {
        const id = (db.students.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
        db.students.push({ id, ...s, active: true, createdAt: pastIso(600) });
        db.passwordHashes.students[s.enrollmentNumber] = hashPassword('Student@123');
        db.rewards.push({
          id: (db.rewards.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1,
          studentId: id,
          studentName: s.fullName,
          enrollmentNumber: s.enrollmentNumber,
          cumulativeEligibleSpending: 520,
          currentCycleSpending: 520,
          totalVouchersUnlocked: 0,
          totalVouchersRedeemed: 0,
          lastUnlockedAt: null,
        });
        addedStudents++;
      }
    }

    const extraFoods = [
      { categoryId: 3, categoryName: 'Wraps & Fast Bites', name: 'Veg Cheese Grilled Sandwich', description: 'Three-layer toasted sandwich loaded with spiced veggies, mint mayo, and melted mozzarella.', price: 80, dietType: 'VEG' as const, prepTimeMinutes: 7, stockQuantity: 30, unit: 'sandwiches' },
      { categoryId: 3, categoryName: 'Wraps & Fast Bites', name: 'Campus Masala Maggi', description: 'Hot soupy masala noodles tossed with sweet corn, green peas, and butter.', price: 50, dietType: 'VEG' as const, prepTimeMinutes: 6, stockQuantity: 45, unit: 'bowls' },
      { categoryId: 4, categoryName: 'Beverages & Shakes', name: 'Chilled Mango Lassi', description: 'Thick creamy yogurt blended with Alphonso mango pulp and crushed pistachios.', price: 60, dietType: 'VEG' as const, prepTimeMinutes: 4, stockQuantity: 25, unit: 'glasses' },
    ];
    for (const f of extraFoods) {
      if (!db.foodItems.some((x) => x.name.toLowerCase() === f.name.toLowerCase())) {
        const id = (db.foodItems.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
        db.foodItems.push({ id, ...f, imageUrl: '', available: true, lowStockThreshold: 8 });
        addedItems++;
      }
    }

    const targetStu = db.students.find((s) => s.enrollmentNumber === 'CS2024055') || db.students[0];
    const foodA = db.foodItems[0];
    const foodB = db.foodItems[1] || db.foodItems[0];
    if (targetStu && foodA && db.orders.length < 12) {
      const seq1 = db.nextOrderSeq++;
      const oId1 = (db.orders.reduce((m, o) => Math.max(m, o.id), 0) || 0) + 1;
      const amt1 = foodA.price * 2;
      const pay1 = {
        id: (db.payments.reduce((m, p) => Math.max(m, p.id), 0) || 0) + 1,
        orderId: oId1,
        studentId: targetStu.id,
        paymentMethod: 'ONLINE_DEMO' as const,
        amount: amt1,
        paymentStatus: 'DEMO_PAID' as const,
        transactionReference: `TXN-DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        isSimulated: true,
        paidAt: pastIso(180),
        createdAt: pastIso(180),
      };
      db.payments.unshift(pay1);
      db.orders.unshift({
        id: oId1,
        orderCode: `ORD-2026-${1000 + seq1}`,
        tokenNumber: `TKN-${seq1}`,
        studentId: targetStu.id,
        studentName: targetStu.fullName,
        studentEnrollment: targetStu.enrollmentNumber,
        studentMobile: targetStu.mobileNumber,
        subtotalAmount: amt1,
        voucherDiscount: 0,
        finalAmount: amt1,
        appliedVoucherCode: null,
        status: 'COMPLETED',
        readyAt: pastIso(170),
        collectedAt: pastIso(165),
        rejectionReason: null,
        items: [{ id: 1, foodItemId: foodA.id, itemNameSnapshot: foodA.name, unitPrice: foodA.price, quantity: 2, lineTotal: amt1 }],
        payment: pay1,
        createdAt: pastIso(180),
        updatedAt: pastIso(165),
      });

      const seq2 = db.nextOrderSeq++;
      const oId2 = oId1 + 1;
      const amt2 = foodB.price;
      const pay2 = {
        id: pay1.id + 1,
        orderId: oId2,
        studentId: targetStu.id,
        paymentMethod: 'CASH_COUNTER' as const,
        amount: amt2,
        paymentStatus: 'PENDING' as const,
        transactionReference: `CASH-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        isSimulated: false,
        paidAt: null,
        createdAt: nowIso,
      };
      db.payments.unshift(pay2);
      db.orders.unshift({
        id: oId2,
        orderCode: `ORD-2026-${1000 + seq2}`,
        tokenNumber: `TKN-${seq2}`,
        studentId: targetStu.id,
        studentName: targetStu.fullName,
        studentEnrollment: targetStu.enrollmentNumber,
        studentMobile: targetStu.mobileNumber,
        subtotalAmount: amt2,
        voucherDiscount: 0,
        finalAmount: amt2,
        appliedVoucherCode: null,
        status: 'ORDER_PLACED',
        readyAt: null,
        collectedAt: null,
        rejectionReason: null,
        items: [{ id: 1, foodItemId: foodB.id, itemNameSnapshot: foodB.name, unitPrice: foodB.price, quantity: 1, lineTotal: amt2 }],
        payment: pay2,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      addedOrders += 2;
    }

    saveDb(db);
    res.json({
      message: `Added ${addedStudents} students, ${addedItems} menu items, and ${addedOrders} sample orders.`,
      addedStudents,
      addedItems,
      addedOrders,
    });
  });

  app.get('/api/download-project-zip', async (_req, res) => {
    const zip = new JSZip();
    addFolderToZip(zip, process.cwd(), 'smart-canteen-management-system');
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="smart-canteen-management-system.zip"');
    res.send(buffer);
  });

  // Frontend middleware
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusBite server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
