import { CanteenDatabase, createInitialDatabase } from '../data/seedData';
import {
  AuthUser,
  DashboardSummary,
  FoodItem,
  OrderRecord,
  OrderStatus,
  PenaltyRecord,
  PenaltyStatus,
  SystemSettings,
  UserRole,
  VoucherRecord,
} from '../types/canteen';

const DEMO_STORAGE_KEY = 'campusbite_demo_db_v1';

interface DemoPasswordsMap {
  students: Record<string, string>;
  staff: Record<string, string>;
  admins: Record<string, string>;
}

const DEMO_PASS_KEY = 'campusbite_demo_passwords_v1';

function getPasswords(): DemoPasswordsMap {
  const raw = localStorage.getItem(DEMO_PASS_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as DemoPasswordsMap;
    } catch {
      // reset
    }
  }
  const initial: DemoPasswordsMap = {
    students: { DEMO2026: 'Student@123', CS2024018: 'Student@123', CS2024042: 'Student@123' },
    staff: { staff: 'Staff@123', kitchen_staff: 'Staff@123' },
    admins: { admin: 'Admin@123' },
  };
  localStorage.setItem(DEMO_PASS_KEY, JSON.stringify(initial));
  return initial;
}

function savePasswords(p: DemoPasswordsMap) {
  localStorage.setItem(DEMO_PASS_KEY, JSON.stringify(p));
}

function getDb(): CanteenDatabase {
  const raw = localStorage.getItem(DEMO_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<CanteenDatabase>;
      const fallback = createInitialDatabase();
      return {
        settings: { ...fallback.settings, ...(parsed.settings || {}) },
        students: Array.isArray(parsed.students) ? parsed.students : fallback.students,
        staff: Array.isArray(parsed.staff) ? parsed.staff : fallback.staff,
        admins: Array.isArray(parsed.admins) ? parsed.admins : fallback.admins,
        categories: Array.isArray(parsed.categories) ? parsed.categories : fallback.categories,
        foodItems: Array.isArray(parsed.foodItems) ? parsed.foodItems : fallback.foodItems,
        orders: Array.isArray(parsed.orders) ? parsed.orders : fallback.orders,
        payments: Array.isArray(parsed.payments) ? parsed.payments : fallback.payments,
        rewards: Array.isArray(parsed.rewards) ? parsed.rewards : fallback.rewards,
        vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : fallback.vouchers,
        penalties: Array.isArray(parsed.penalties) ? parsed.penalties : fallback.penalties,
        feedback: Array.isArray(parsed.feedback) ? parsed.feedback : fallback.feedback,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : fallback.notifications,
        nextOrderSeq: typeof parsed.nextOrderSeq === 'number' ? parsed.nextOrderSeq : fallback.nextOrderSeq,
      };
    } catch {
      // reset
    }
  }
  const initial = createInitialDatabase();
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDb(db: CanteenDatabase) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

function generateVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CANTEEN-DEMO-${suffix}`;
}

function checkOverdueOrders(db: CanteenDatabase): number {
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
          reason: `Order ${order.orderCode} (${order.tokenNumber}) exceeded ${db.settings.collectionTimeLimitMinutes}-minute collection window (Demo Mode).`,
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

export const demoStore = {
  resetDemoData() {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    localStorage.removeItem(DEMO_PASS_KEY);
    getDb();
    getPasswords();
  },

  login(role: UserRole, identifier: string, password: string): { token: string; user: AuthUser } {
    const db = getDb();
    const passwords = getPasswords();
    const clean = identifier.trim();

    if (role === 'STUDENT') {
      const stu = db.students.find(
        (s) => s.enrollmentNumber.toLowerCase() === clean.toLowerCase() || s.mobileNumber === clean
      );
      if (!stu || !stu.active || passwords.students[stu.enrollmentNumber] !== password) {
        throw new Error('Invalid enrollment/mobile number or password.');
      }
      return {
        token: `demo-token-student-${stu.id}`,
        user: {
          id: stu.id,
          role: 'STUDENT',
          fullName: stu.fullName,
          identifier: stu.enrollmentNumber,
          email: stu.email,
          mobileNumber: stu.mobileNumber,
          department: stu.department,
          semester: stu.semester,
        },
      };
    }

    if (role === 'STAFF') {
      const st = db.staff.find((s) => s.username.toLowerCase() === clean.toLowerCase());
      if (!st || !st.active || passwords.staff[st.username] !== password) {
        throw new Error('Invalid staff username or password.');
      }
      return {
        token: `demo-token-staff-${st.id}`,
        user: {
          id: st.id,
          role: 'STAFF',
          fullName: st.fullName,
          identifier: st.username,
          email: st.email,
          mobileNumber: st.mobileNumber,
          department: st.designation,
        },
      };
    }

    const adm = db.admins.find((a) => a.username.toLowerCase() === clean.toLowerCase());
    if (!adm || !adm.active || passwords.admins[adm.username] !== password) {
      throw new Error('Invalid admin username or password.');
    }
    return {
      token: `demo-token-admin-${adm.id}`,
      user: {
        id: adm.id,
        role: 'ADMIN',
        fullName: adm.fullName,
        identifier: adm.username,
        email: adm.email,
        department: 'College Administration',
      },
    };
  },

  registerStudent(payload: {
    enrollmentNumber: string;
    fullName: string;
    mobileNumber: string;
    email: string;
    department?: string;
    semester?: number;
    password: string;
  }) {
    const db = getDb();
    const passwords = getPasswords();
    const enroll = payload.enrollmentNumber.trim().toUpperCase();
    const mobile = payload.mobileNumber.trim();
    const email = payload.email.trim().toLowerCase();

    if (!/^[0-9]{10}$/.test(mobile)) throw new Error('Mobile number must be 10 digits.');
    if (payload.password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (db.students.some((s) => s.enrollmentNumber.toLowerCase() === enroll.toLowerCase())) {
      throw new Error('Enrollment number already registered.');
    }
    if (db.students.some((s) => s.mobileNumber === mobile)) {
      throw new Error('Mobile number already registered.');
    }

    const id = (db.students.reduce((m, s) => Math.max(m, s.id), 0) || 0) + 1;
    const student = {
      id,
      enrollmentNumber: enroll,
      fullName: payload.fullName.trim(),
      mobileNumber: mobile,
      email,
      department: payload.department || 'B.Tech CSE (Data Science)',
      semester: payload.semester || 6,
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
    passwords.students[enroll] = payload.password;
    savePasswords(passwords);
    saveDb(db);

    return {
      token: `demo-token-student-${id}`,
      user: {
        id,
        role: 'STUDENT' as const,
        fullName: student.fullName,
        identifier: enroll,
        email,
        mobileNumber: mobile,
        department: student.department,
        semester: student.semester,
      },
    };
  },

  resetStudentPassword(identifier: string, newPassword: string) {
    const db = getDb();
    const passwords = getPasswords();
    const clean = identifier.trim();
    const stu = db.students.find(
      (s) => s.enrollmentNumber.toLowerCase() === clean.toLowerCase() || s.mobileNumber === clean
    );
    if (!stu) throw new Error('No student account found with that enrollment or mobile number.');
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
    passwords.students[stu.enrollmentNumber] = newPassword;
    savePasswords(passwords);
  },

  getCategories() {
    return getDb().categories.filter((c) => c.active);
  },

  createCategory(name: string, description: string) {
    const db = getDb();
    const cat = {
      id: (db.categories.reduce((m, c) => Math.max(m, c.id), 0) || 0) + 1,
      name: name.trim(),
      description: description.trim(),
      displayOrder: db.categories.length + 1,
      active: true,
    };
    db.categories.push(cat);
    saveDb(db);
    return cat;
  },

  getMenuItems(): FoodItem[] {
    const db = getDb();
    return db.foodItems.map((f) => ({
      ...f,
      categoryName: db.categories.find((c) => c.id === f.categoryId)?.name || 'General',
    }));
  },

  createFoodItem(payload: Partial<FoodItem>) {
    const db = getDb();
    const cat = db.categories.find((c) => c.id === Number(payload.categoryId));
    const stock = Math.max(0, Number(payload.stockQuantity ?? 20));
    const item: FoodItem = {
      id: (db.foodItems.reduce((m, f) => Math.max(m, f.id), 0) || 0) + 1,
      categoryId: cat ? cat.id : 1,
      categoryName: cat ? cat.name : 'General',
      name: String(payload.name || '').trim(),
      description: String(payload.description || '').trim(),
      price: Number(payload.price || 50),
      dietType: payload.dietType === 'NON_VEG' ? 'NON_VEG' : 'VEG',
      imageUrl: String(payload.imageUrl || '').trim(),
      prepTimeMinutes: Number(payload.prepTimeMinutes || 10),
      available: payload.available !== false && stock > 0,
      stockQuantity: stock,
      lowStockThreshold: Number(payload.lowStockThreshold || 8),
      unit: String(payload.unit || 'servings'),
    };
    db.foodItems.push(item);
    saveDb(db);
    return item;
  },

  updateFoodItem(id: number, payload: Partial<FoodItem>) {
    const db = getDb();
    const item = db.foodItems.find((f) => f.id === id);
    if (!item) throw new Error('Food item not found.');
    Object.assign(item, payload);
    if (payload.categoryId) {
      item.categoryName = db.categories.find((c) => c.id === Number(payload.categoryId))?.name || item.categoryName;
    }
    saveDb(db);
    return item;
  },

  deleteFoodItem(id: number) {
    const db = getDb();
    db.foodItems = db.foodItems.filter((f) => f.id !== id);
    saveDb(db);
  },

  updateInventory(foodItemId: number, stockQuantity: number, lowStockThreshold?: number) {
    const db = getDb();
    const item = db.foodItems.find((f) => f.id === foodItemId);
    if (!item) throw new Error('Food item not found.');
    item.stockQuantity = Math.max(0, stockQuantity);
    if (lowStockThreshold !== undefined) item.lowStockThreshold = Math.max(1, lowStockThreshold);
    item.available = item.stockQuantity > 0;
    saveDb(db);
    return item;
  },

  placeOrder(
    studentId: number,
    payload: {
      items: { foodItemId: number; quantity: number }[];
      paymentMethod: 'CASH_COUNTER' | 'ONLINE_DEMO';
      voucherCode?: string;
      specialInstructions?: string;
      idempotencyKey?: string;
    }
  ): OrderRecord {
    const db = getDb();
    if (payload.idempotencyKey) {
      const existing = db.orders.find((o) => o.idempotencyKey === payload.idempotencyKey);
      if (existing) return existing;
    }
    const student = db.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');

    let subtotal = 0;
    const orderItems: OrderRecord['items'] = [];
    for (const entry of payload.items) {
      const food = db.foodItems.find((f) => f.id === entry.foodItemId);
      if (!food || !food.available || food.stockQuantity < entry.quantity) {
        throw new Error(`${food?.name || 'Item'} is unavailable or out of stock.`);
      }
      const lineTotal = food.price * entry.quantity;
      subtotal += lineTotal;
      orderItems.push({
        id: orderItems.length + 1,
        foodItemId: food.id,
        itemNameSnapshot: food.name,
        unitPrice: food.price,
        quantity: entry.quantity,
        lineTotal,
      });
    }

    let voucher: VoucherRecord | undefined;
    let discount = 0;
    if (payload.voucherCode?.trim()) {
      voucher = db.vouchers.find((v) => v.voucherCode.toUpperCase() === payload.voucherCode!.trim().toUpperCase());
      if (!voucher || voucher.studentId !== studentId) throw new Error('Invalid voucher code.');
      if (voucher.status !== 'UNLOCKED') throw new Error('Voucher has already been redeemed.');
      discount = Math.min(voucher.discountValue, subtotal);
    }

    const finalAmount = Math.max(0, subtotal - discount);
    const seq = db.nextOrderSeq++;
    const orderId = (db.orders.reduce((m, o) => Math.max(m, o.id), 0) || 0) + 1;
    const nowIso = new Date().toISOString();

    const payment = {
      id: (db.payments.reduce((m, p) => Math.max(m, p.id), 0) || 0) + 1,
      orderId,
      studentId,
      paymentMethod: payload.paymentMethod,
      amount: finalAmount,
      paymentStatus: (payload.paymentMethod === 'ONLINE_DEMO' ? 'DEMO_PAID' : 'PENDING') as 'DEMO_PAID' | 'PENDING',
      transactionReference: `${payload.paymentMethod === 'ONLINE_DEMO' ? 'TXN-DEMO-' : 'CASH-'}${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      isSimulated: payload.paymentMethod === 'ONLINE_DEMO',
      paidAt: payload.paymentMethod === 'ONLINE_DEMO' ? nowIso : null,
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
      specialInstructions: payload.specialInstructions,
      readyAt: null,
      collectedAt: null,
      rejectionReason: null,
      idempotencyKey: payload.idempotencyKey,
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
      message: `Order ${order.orderCode} for ₹${finalAmount} placed in Demo Mode.`,
      notificationType: 'GENERAL',
      isRead: false,
      relatedOrderId: order.id,
      createdAt: nowIso,
    });
    saveDb(db);
    return order;
  },

  getStudentOrders(studentId: number) {
    const db = getDb();
    checkOverdueOrders(db);
    return db.orders
      .filter((o) => o.studentId === studentId)
      .map((o) => ({ ...o, payment: db.payments.find((p) => p.orderId === o.id) }));
  },

  getAllOrders() {
    const db = getDb();
    checkOverdueOrders(db);
    return db.orders.map((o) => ({ ...o, payment: db.payments.find((p) => p.orderId === o.id) }));
  },

  cancelOrder(orderId: number, studentId: number) {
    const db = getDb();
    const order = db.orders.find((o) => o.id === orderId && o.studentId === studentId);
    if (!order) throw new Error('Order not found.');
    if (order.status !== 'ORDER_PLACED' && order.status !== 'ACCEPTED') {
      throw new Error('Cannot cancel after preparation starts.');
    }
    order.status = 'CANCELLED';
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    return order;
  },

  updateOrderStatus(orderId: number, status: OrderStatus, rejectionReason?: string) {
    const db = getDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found.');
    if (order.status === status) return order;
    const nowIso = new Date().toISOString();
    order.status = status;
    order.updatedAt = nowIso;

    if (status === 'READY_FOR_COLLECTION') {
      order.readyAt = nowIso;
    } else if (status === 'REJECTED') {
      order.rejectionReason = rejectionReason || 'Unavailable at counter';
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
      // Reward calculation on COMPLETED only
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

    const notifMap: Partial<Record<OrderStatus, { title: string; type: 'ORDER_ACCEPTED' | 'PREPARING' | 'ORDER_READY' | 'ORDER_CANCELLED' | 'PENALTY' }>> = {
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
    return order;
  },

  checkUncollected() {
    const db = getDb();
    return { flaggedCount: checkOverdueOrders(db) };
  },

  getMyRewards(studentId: number) {
    const db = getDb();
    const reward = db.rewards.find((r) => r.studentId === studentId) || {
      id: 0,
      studentId,
      cumulativeEligibleSpending: 0,
      currentCycleSpending: 0,
      totalVouchersUnlocked: 0,
      totalVouchersRedeemed: 0,
      lastUnlockedAt: null,
    };
    return {
      reward,
      threshold: db.settings.rewardSpendingThreshold,
      voucherValue: db.settings.voucherMonetaryValue,
      remainingToUnlock: Math.max(0, db.settings.rewardSpendingThreshold - reward.currentCycleSpending),
      vouchers: db.vouchers.filter((v) => v.studentId === studentId),
    };
  },

  getRewardsOverview() {
    const db = getDb();
    return { rewards: db.rewards, vouchers: db.vouchers, settings: db.settings };
  },

  getSettings() {
    return getDb().settings;
  },

  updateSettings(settings: SystemSettings) {
    const db = getDb();
    db.settings = settings;
    saveDb(db);
    return db.settings;
  },

  getPenalties(studentId?: number) {
    const db = getDb();
    checkOverdueOrders(db);
    return studentId ? db.penalties.filter((p) => p.studentId === studentId) : db.penalties;
  },

  resolvePenalty(id: number, status: PenaltyStatus) {
    const db = getDb();
    const p = db.penalties.find((x) => x.id === id);
    if (!p) throw new Error('Penalty not found.');
    p.status = status;
    p.resolvedAt = status === 'UNPAID' ? null : new Date().toISOString();
    saveDb(db);
    return p;
  },

  getFeedback() {
    return getDb().feedback;
  },

  createFeedback(studentId: number, rating: number, comment: string, orderId?: number) {
    const db = getDb();
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');
    const order = orderId ? db.orders.find((o) => o.id === orderId) : undefined;
    const fb = {
      id: (db.feedback.reduce((m, f) => Math.max(m, f.id), 0) || 0) + 1,
      studentId,
      studentName: stu.fullName,
      studentEnrollment: stu.enrollmentNumber,
      orderId: order ? order.id : null,
      orderCode: order ? order.orderCode : null,
      rating,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(fb);
    saveDb(db);
    return fb;
  },

  getNotifications(studentId: number) {
    return getDb().notifications.filter((n) => n.studentId === studentId);
  },

  markNotificationRead(id: number, studentId: number) {
    const db = getDb();
    const n = db.notifications.find((x) => x.id === id && x.studentId === studentId);
    if (n) {
      n.isRead = true;
      saveDb(db);
    }
  },

  markAllNotificationsRead(studentId: number) {
    const db = getDb();
    db.notifications.forEach((n) => {
      if (n.studentId === studentId) n.isRead = true;
    });
    saveDb(db);
  },

  getUsers() {
    const db = getDb();
    return { students: db.students, staff: db.staff };
  },

  addStudent(payload: { enrollmentNumber: string; fullName: string; mobileNumber: string; email: string; department?: string; semester?: number; password?: string }) {
    return this.registerStudent({ ...payload, password: payload.password || 'Student@123' }).user;
  },

  addStaff(payload: { username: string; fullName: string; mobileNumber: string; email: string; designation?: string; password?: string }) {
    const db = getDb();
    const passwords = getPasswords();
    const uname = payload.username.trim().toLowerCase();
    if (db.staff.some((s) => s.username.toLowerCase() === uname)) throw new Error('Username already exists.');
    const staff = {
      id: (db.staff.reduce((m, s) => Math.max(m, s.id), 0) || 0) + 1,
      username: uname,
      fullName: payload.fullName.trim(),
      mobileNumber: payload.mobileNumber.trim(),
      email: payload.email.trim().toLowerCase(),
      designation: payload.designation || 'Counter Staff',
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.staff.push(staff);
    passwords.staff[uname] = payload.password || 'Staff@123';
    savePasswords(passwords);
    saveDb(db);
    return staff;
  },

  toggleUserActive(role: 'STUDENT' | 'STAFF', id: number, active: boolean) {
    const db = getDb();
    if (role === 'STUDENT') {
      const stu = db.students.find((s) => s.id === id);
      if (!stu) throw new Error('Student not found.');
      stu.active = active;
      saveDb(db);
      return stu;
    }
    const st = db.staff.find((s) => s.id === id);
    if (!st) throw new Error('Staff member not found.');
    st.active = active;
    saveDb(db);
    return st;
  },

  issueBonusVoucher(studentId: number, discountValue: number): VoucherRecord {
    const db = getDb();
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');
    const nowIso = new Date().toISOString();
    const code = generateVoucherCode().replace('CANTEEN-DEMO-', 'CANTEEN-ADM-');
    const val = Math.max(10, discountValue || db.settings.voucherMonetaryValue);
    const voucher: VoucherRecord = {
      id: (db.vouchers.reduce((m, v) => Math.max(m, v.id), 0) || 0) + 1,
      voucherCode: code,
      studentId: stu.id,
      studentName: stu.fullName,
      discountValue: val,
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
      message: `College Administration issued a ₹${val} bonus food voucher to your account.`,
      notificationType: 'REWARD_UNLOCKED',
      isRead: false,
      relatedOrderId: null,
      createdAt: nowIso,
    });
    saveDb(db);
    return voucher;
  },

  deleteUser(role: 'STUDENT' | 'STAFF', id: number) {
    const db = getDb();
    if (role === 'STUDENT') db.students = db.students.filter((s) => s.id !== id);
    else db.staff = db.staff.filter((s) => s.id !== id);
    saveDb(db);
  },

  getSummary(): DashboardSummary {
    const db = getDb();
    checkOverdueOrders(db);
    const completed = db.orders.filter((o) => o.status === 'COMPLETED');
    const pending = db.orders.filter((o) => ['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status));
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

    return {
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
    };
  },

  addExtraDemoData() {
    const db = getDb();
    const passwords = getPasswords();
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
        passwords.students[s.enrollmentNumber] = 'Student@123';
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

    savePasswords(passwords);
    saveDb(db);
    return {
      message: `Added ${addedStudents} students, ${addedItems} menu items, and ${addedOrders} sample orders.`,
      addedStudents,
      addedItems,
      addedOrders,
    };
  },
};
