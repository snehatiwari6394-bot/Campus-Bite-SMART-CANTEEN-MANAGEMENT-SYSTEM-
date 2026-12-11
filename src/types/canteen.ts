export type UserRole = 'STUDENT' | 'STAFF' | 'ADMIN';

export type OrderStatus =
  | 'ORDER_PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_COLLECTION'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'UNCOLLECTED';

export type PaymentMethod = 'CASH_COUNTER' | 'ONLINE_DEMO';
export type PaymentStatus = 'PENDING' | 'DEMO_PAID' | 'PAID' | 'REFUNDED' | 'FAILED';
export type VoucherStatus = 'UNLOCKED' | 'REDEEMED' | 'EXPIRED';
export type PenaltyStatus = 'UNPAID' | 'PAID' | 'WAIVED';
export type DietType = 'VEG' | 'NON_VEG';

export type NotificationType =
  | 'ORDER_ACCEPTED'
  | 'PREPARING'
  | 'ORDER_READY'
  | 'ORDER_CANCELLED'
  | 'REWARD_UNLOCKED'
  | 'PENALTY'
  | 'GENERAL';

export type BackendMode = 'LIVE_API' | 'DEMO_MODE';

export interface AuthUser {
  id: number;
  role: UserRole;
  fullName: string;
  identifier: string; // enrollmentNumber for Student, username for Staff/Admin
  email: string;
  mobileNumber?: string;
  department?: string;
  semester?: number;
}

export interface StudentRecord {
  id: number;
  enrollmentNumber: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  department: string;
  semester: number;
  passwordHash?: string;
  active: boolean;
  createdAt: string;
}

export interface StaffRecord {
  id: number;
  username: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  designation: string;
  passwordHash?: string;
  active: boolean;
  createdAt: string;
}

export interface AdminRecord {
  id: number;
  username: string;
  fullName: string;
  email: string;
  passwordHash?: string;
  active: boolean;
}

export interface SystemSettings {
  rewardSpendingThreshold: number;
  voucherMonetaryValue: number;
  collectionTimeLimitMinutes: number;
  penaltyAmount: number;
  autoPenaltyEnabled: boolean;
}

export interface FoodCategory {
  id: number;
  name: string;
  description: string;
  displayOrder: number;
  active: boolean;
}

export interface FoodItem {
  id: number;
  categoryId: number;
  categoryName?: string;
  name: string;
  description: string;
  price: number;
  dietType: DietType;
  imageUrl: string;
  prepTimeMinutes: number;
  available: boolean;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
}

export interface CartItem {
  foodItem: FoodItem;
  quantity: number;
}

export interface OrderItemRecord {
  id: number;
  foodItemId: number;
  itemNameSnapshot: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  studentId: number;
  paymentMethod: PaymentMethod;
  amount: number;
  paymentStatus: PaymentStatus;
  transactionReference: string;
  isSimulated: boolean;
  paidAt: string | null;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderCode: string;
  tokenNumber: string;
  studentId: number;
  studentName: string;
  studentEnrollment: string;
  studentMobile: string;
  subtotalAmount: number;
  voucherDiscount: number;
  finalAmount: number;
  appliedVoucherCode: string | null;
  status: OrderStatus;
  specialInstructions?: string;
  readyAt: string | null;
  collectedAt: string | null;
  rejectionReason: string | null;
  idempotencyKey?: string;
  items: OrderItemRecord[];
  payment?: PaymentRecord;
  createdAt: string;
  updatedAt: string;
}

export interface RewardRecord {
  id: number;
  studentId: number;
  studentName?: string;
  enrollmentNumber?: string;
  cumulativeEligibleSpending: number;
  currentCycleSpending: number;
  totalVouchersUnlocked: number;
  totalVouchersRedeemed: number;
  lastUnlockedAt: string | null;
}

export interface VoucherRecord {
  id: number;
  voucherCode: string;
  studentId: number;
  studentName?: string;
  discountValue: number;
  unlockedAtSpending: number;
  status: VoucherStatus;
  redeemedOrderId: number | null;
  redeemedOrderCode?: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

export interface PenaltyRecord {
  id: number;
  orderId: number;
  orderCode: string;
  tokenNumber: string;
  studentId: number;
  studentName: string;
  studentEnrollment: string;
  penaltyAmount: number;
  reason: string;
  status: PenaltyStatus;
  flaggedAt: string;
  resolvedAt: string | null;
}

export interface FeedbackRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentEnrollment: string;
  orderId: number | null;
  orderCode?: string | null;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  studentId: number;
  title: string;
  message: string;
  notificationType: NotificationType;
  isRead: boolean;
  relatedOrderId: number | null;
  createdAt: string;
}

export interface DashboardSummary {
  totalStudents: number;
  totalStaff: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  cancelledOrRejectedOrders: number;
  uncollectedOrders: number;
  totalRevenue: number;
  activeFoodItems: number;
  unlockedVouchers: number;
  redeemedVouchers: number;
  dailyRevenueSeries: { date: string; revenue: number; orders: number }[];
  popularItemsSeries: { name: string; quantity: number; revenue: number }[];
  topStudentsSeries: { name: string; enrollment: string; spending: number; ordersCount: number }[];
}
