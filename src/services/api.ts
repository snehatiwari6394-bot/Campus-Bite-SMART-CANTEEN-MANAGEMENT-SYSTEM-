import {
  AuthUser,
  BackendMode,
  DashboardSummary,
  FeedbackRecord,
  FoodCategory,
  FoodItem,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  PenaltyRecord,
  PenaltyStatus,
  RewardRecord,
  StaffRecord,
  StudentRecord,
  SystemSettings,
  UserRole,
  VoucherRecord,
} from '../types/canteen';
import { demoStore } from './demoStore';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
const SESSION_TOKEN_KEY = 'campusbite_auth_token';
const SESSION_MODE_KEY = 'campusbite_backend_mode';

let inMemoryAuthToken: string | null =
  typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_TOKEN_KEY) : null;
let activeMode: BackendMode =
  typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_MODE_KEY) === 'DEMO_MODE'
    ? 'DEMO_MODE'
    : 'LIVE_API';
let fallbackListener: ((reason: string) => void) | null = null;
let unauthorizedListener: ((reason: string) => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
  if (typeof sessionStorage !== 'undefined') {
    if (token) sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    else sessionStorage.removeItem(SESSION_TOKEN_KEY);
  }
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setBackendMode(mode: BackendMode) {
  activeMode = mode;
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(SESSION_MODE_KEY, mode);
  }
}

export function getBackendMode(): BackendMode {
  return activeMode;
}

export function onFallbackNotice(cb: ((reason: string) => void) | null) {
  fallbackListener = cb;
}

export function onUnauthorized(cb: ((reason: string) => void) | null) {
  unauthorizedListener = cb;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    if (fallbackListener) {
      fallbackListener('Backend server unreachable. Switched to Working Demo Mode (localStorage).');
    }
    throw new NetworkUnavailableError();
  }

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    if (fallbackListener) {
      fallbackListener('Backend server temporarily unavailable. Switched to Working Demo Mode (localStorage).');
    }
    throw new NetworkUnavailableError();
  }

  if (!res.ok) {
    const text = await res.text();
    let msg = `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      msg = parsed.error || parsed.message || msg;
    } catch {
      if (text && !text.trim().startsWith('<')) msg = text;
    }
    if (res.status === 401 && !path.startsWith('/api/auth/') && unauthorizedListener) {
      unauthorizedListener('Your session expired. Please sign in again.');
    }
    throw new Error(msg);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

class NetworkUnavailableError extends Error {
  constructor() {
    super('NETWORK_UNAVAILABLE');
  }
}

async function withMode<T>(liveCall: () => Promise<T>, demoCall: () => T): Promise<T> {
  if (activeMode === 'DEMO_MODE') {
    return demoCall();
  }
  try {
    return await liveCall();
  } catch (err) {
    if (err instanceof NetworkUnavailableError) {
      setBackendMode('DEMO_MODE');
      return demoCall();
    }
    throw err;
  }
}

export const canteenApi = {
  async login(role: UserRole, identifier: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const endpoint =
      role === 'STUDENT'
        ? '/api/auth/student/login'
        : role === 'STAFF'
          ? '/api/auth/staff/login'
          : '/api/auth/admin/login';

    return withMode(
      () => request(endpoint, { method: 'POST', body: JSON.stringify({ identifier, password }) }),
      () => demoStore.login(role, identifier, password)
    );
  },

  async registerStudent(payload: {
    enrollmentNumber: string;
    fullName: string;
    mobileNumber: string;
    email: string;
    department?: string;
    semester?: number;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    return withMode(
      () => request('/api/auth/student/register', { method: 'POST', body: JSON.stringify(payload) }),
      () => demoStore.registerStudent(payload)
    );
  },

  async resetStudentPassword(identifier: string, newPassword: string): Promise<void> {
    await withMode(
      () => request('/api/auth/student/reset-password', { method: 'POST', body: JSON.stringify({ identifier, newPassword }) }),
      () => {
        demoStore.resetStudentPassword(identifier, newPassword);
        return undefined;
      }
    );
  },

  getCategories(): Promise<FoodCategory[]> {
    return withMode(
      () => request('/api/menu/categories'),
      () => demoStore.getCategories()
    );
  },

  createCategory(name: string, description: string): Promise<FoodCategory> {
    return withMode(
      () => request('/api/menu/categories', { method: 'POST', body: JSON.stringify({ name, description }) }),
      () => demoStore.createCategory(name, description)
    );
  },

  getMenuItems(): Promise<FoodItem[]> {
    return withMode(
      () => request('/api/menu/items'),
      () => demoStore.getMenuItems()
    );
  },

  createFoodItem(payload: Partial<FoodItem>): Promise<FoodItem> {
    return withMode(
      () => request('/api/menu/items', { method: 'POST', body: JSON.stringify(payload) }),
      () => demoStore.createFoodItem(payload)
    );
  },

  updateFoodItem(id: number, payload: Partial<FoodItem>): Promise<FoodItem> {
    return withMode(
      () => request(`/api/menu/items/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => demoStore.updateFoodItem(id, payload)
    );
  },

  deleteFoodItem(id: number): Promise<void> {
    return withMode(
      () => request(`/api/menu/items/${id}`, { method: 'DELETE' }),
      () => demoStore.deleteFoodItem(id)
    );
  },

  updateInventory(foodItemId: number, stockQuantity: number, lowStockThreshold?: number): Promise<FoodItem> {
    return withMode(
      () => request(`/api/inventory/${foodItemId}`, { method: 'PATCH', body: JSON.stringify({ stockQuantity, lowStockThreshold }) }),
      () => demoStore.updateInventory(foodItemId, stockQuantity, lowStockThreshold)
    );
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
  ): Promise<OrderRecord> {
    return withMode(
      () => request('/api/orders', { method: 'POST', body: JSON.stringify(payload) }),
      () => demoStore.placeOrder(studentId, payload)
    );
  },

  getMyOrders(studentId: number): Promise<OrderRecord[]> {
    return withMode(
      () => request('/api/orders/my'),
      () => demoStore.getStudentOrders(studentId)
    );
  },

  getAllOrders(): Promise<OrderRecord[]> {
    return withMode(
      () => request('/api/orders'),
      () => demoStore.getAllOrders()
    );
  },

  cancelOrder(orderId: number, studentId: number): Promise<OrderRecord> {
    return withMode(
      () => request(`/api/orders/${orderId}/cancel`, { method: 'POST' }),
      () => demoStore.cancelOrder(orderId, studentId)
    );
  },

  updateOrderStatus(orderId: number, status: OrderStatus, rejectionReason?: string): Promise<OrderRecord> {
    return withMode(
      () => request(`/api/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status, rejectionReason }) }),
      () => demoStore.updateOrderStatus(orderId, status, rejectionReason)
    );
  },

  checkUncollected(): Promise<{ flaggedCount: number }> {
    return withMode(
      () => request('/api/orders/check-uncollected', { method: 'POST' }),
      () => demoStore.checkUncollected()
    );
  },

  getMyRewards(studentId: number): Promise<{
    reward: RewardRecord;
    threshold: number;
    voucherValue: number;
    remainingToUnlock: number;
    vouchers: VoucherRecord[];
  }> {
    return withMode(
      () => request('/api/rewards/my'),
      () => demoStore.getMyRewards(studentId)
    );
  },

  getRewardsOverview(): Promise<{ rewards: RewardRecord[]; vouchers: VoucherRecord[]; settings: SystemSettings }> {
    return withMode(
      () => request('/api/rewards/overview'),
      () => demoStore.getRewardsOverview()
    );
  },

  getSettings(): Promise<SystemSettings> {
    return withMode(
      () => request('/api/admin/settings'),
      () => demoStore.getSettings()
    );
  },

  updateSettings(settings: SystemSettings): Promise<SystemSettings> {
    return withMode(
      () => request('/api/admin/settings', { method: 'PUT', body: JSON.stringify(settings) }),
      () => demoStore.updateSettings(settings)
    );
  },

  getMyPenalties(studentId: number): Promise<PenaltyRecord[]> {
    return withMode(
      () => request('/api/penalties/my'),
      () => demoStore.getPenalties(studentId)
    );
  },

  getAllPenalties(): Promise<PenaltyRecord[]> {
    return withMode(
      () => request('/api/penalties'),
      () => demoStore.getPenalties()
    );
  },

  resolvePenalty(id: number, status: PenaltyStatus): Promise<PenaltyRecord> {
    return withMode(
      () => request(`/api/penalties/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      () => demoStore.resolvePenalty(id, status)
    );
  },

  getFeedback(): Promise<FeedbackRecord[]> {
    return withMode(
      () => request('/api/feedback'),
      () => demoStore.getFeedback()
    );
  },

  createFeedback(studentId: number, rating: number, comment: string, orderId?: number): Promise<FeedbackRecord> {
    return withMode(
      () => request('/api/feedback', { method: 'POST', body: JSON.stringify({ rating, comment, orderId }) }),
      () => demoStore.createFeedback(studentId, rating, comment, orderId)
    );
  },

  getMyNotifications(studentId: number): Promise<NotificationRecord[]> {
    return withMode(
      () => request('/api/notifications/my'),
      () => demoStore.getNotifications(studentId)
    );
  },

  markNotificationRead(id: number, studentId: number): Promise<void> {
    return withMode(
      () => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
      () => demoStore.markNotificationRead(id, studentId)
    );
  },

  markAllNotificationsRead(studentId: number): Promise<void> {
    return withMode(
      () => request('/api/notifications/read-all', { method: 'POST' }),
      () => demoStore.markAllNotificationsRead(studentId)
    );
  },

  getUsers(): Promise<{ students: StudentRecord[]; staff: StaffRecord[] }> {
    return withMode(
      () => request('/api/admin/users'),
      () => demoStore.getUsers()
    );
  },

  addStudent(payload: { enrollmentNumber: string; fullName: string; mobileNumber: string; email: string; department?: string; semester?: number; password?: string }): Promise<StudentRecord | AuthUser> {
    return withMode(
      () => request('/api/admin/users/student', { method: 'POST', body: JSON.stringify(payload) }),
      () => demoStore.addStudent(payload)
    );
  },

  addStaff(payload: { username: string; fullName: string; mobileNumber: string; email: string; designation?: string; password?: string }): Promise<StaffRecord> {
    return withMode(
      () => request('/api/admin/users/staff', { method: 'POST', body: JSON.stringify(payload) }),
      () => demoStore.addStaff(payload)
    );
  },

  toggleUserActive(role: 'STUDENT' | 'STAFF', id: number, active: boolean): Promise<StudentRecord | StaffRecord> {
    return withMode(
      () => request(`/api/admin/users/${role}/${id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }),
      () => demoStore.toggleUserActive(role, id, active)
    );
  },

  issueBonusVoucher(studentId: number, discountValue: number): Promise<VoucherRecord> {
    return withMode(
      () => request('/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ studentId, discountValue }) }),
      () => demoStore.issueBonusVoucher(studentId, discountValue)
    );
  },

  deleteUser(role: 'STUDENT' | 'STAFF', id: number): Promise<void> {
    return withMode(
      () => request(`/api/admin/users/${role}/${id}`, { method: 'DELETE' }),
      () => demoStore.deleteUser(role, id)
    );
  },

  getSummary(): Promise<DashboardSummary> {
    return withMode(
      () => request('/api/reports/summary'),
      () => demoStore.getSummary()
    );
  },

  addExtraDemoData(): Promise<{ message: string; addedStudents: number; addedItems: number; addedOrders: number }> {
    return withMode(
      () => request('/api/demo/seed-extra', { method: 'POST' }),
      () => demoStore.addExtraDemoData()
    );
  },
};
