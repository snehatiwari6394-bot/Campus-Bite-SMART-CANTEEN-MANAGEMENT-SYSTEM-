import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Star,
  Ticket,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { FoodVisual } from '../components/FoodVisual';
import { NavTab, PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';
import { canteenApi } from '../services/api';
import {
  CartItem,
  FeedbackRecord,
  FoodCategory,
  FoodItem,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  PenaltyRecord,
  RewardRecord,
  SystemSettings,
  VoucherRecord,
} from '../types/canteen';

type StudentTab = 'menu' | 'tracking' | 'rewards' | 'history' | 'notifications' | 'feedback' | 'profile';

const ORDER_STAGES: { status: OrderStatus; label: string }[] = [
  { status: 'ORDER_PLACED', label: 'Order Placed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Preparing' },
  { status: 'READY_FOR_COLLECTION', label: 'Ready for Collection' },
  { status: 'COMPLETED', label: 'Completed' },
];

export const StudentDashboard: React.FC = () => {
  const { user, mode } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentTab>('menu');

  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<FoodItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reward, setReward] = useState<RewardRecord | null>(null);
  const [threshold, setThreshold] = useState(1000);
  const [voucherValue, setVoucherValue] = useState(150);
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [penalties, setPenalties] = useState<PenaltyRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Menu filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<number | 'ALL'>('ALL');

  // Cart & Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedVoucherCode, setSelectedVoucherCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('ONLINE_DEMO');
  const [simPayChannel, setSimPayChannel] = useState<'UPI' | 'CARD'>('UPI');
  const [simUpiId, setSimUpiId] = useState('student@campusupi');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Feedback form
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [fbOrderId, setFbOrderId] = useState<string>('');
  const [submittingFb, setSubmittingFb] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [cats, items, myOrders, rewRes, myPens, myNotifs, allFb, sysSettings] = await Promise.all([
        canteenApi.getCategories(),
        canteenApi.getMenuItems(),
        canteenApi.getMyOrders(user.id),
        canteenApi.getMyRewards(user.id),
        canteenApi.getMyPenalties(user.id),
        canteenApi.getMyNotifications(user.id),
        canteenApi.getFeedback(),
        canteenApi.getSettings(),
      ]);
      setCategories(cats);
      setMenuItems(items);
      setOrders(myOrders);
      setReward(rewRes.reward);
      setThreshold(rewRes.threshold);
      setVoucherValue(rewRes.voucherValue);
      setVouchers(rewRes.vouchers);
      setPenalties(myPens);
      setNotifications(myNotifs);
      setFeedbackList(allFb);
      setSettings(sysSettings);
    } catch (err) {
      setToast({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [loadData]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  };

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (item.dietType === 'NON_VEG') return false;
      if (selectedCat !== 'ALL' && item.categoryId !== selectedCat) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, selectedCat, searchQuery]);

  const addToCart = (item: FoodItem) => {
    if (!item.available || item.stockQuantity <= 0) return;
    const existing = cart.find((c) => c.foodItem.id === item.id);
    if (existing && existing.quantity >= item.stockQuantity) {
      showToast('error', `Only ${item.stockQuantity} ${item.unit} left in stock.`);
      return;
    }
    setCheckoutError(null);
    setCart((prev) => {
      const found = prev.find((c) => c.foodItem.id === item.id);
      if (found) {
        if (found.quantity >= item.stockQuantity) return prev;
        return prev.map((c) =>
          c.foodItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { foodItem: item, quantity: 1 }];
    });
    showToast('success', `${item.name} added to cart.`);
  };

  const updateCartQty = (itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.foodItem.id !== itemId) return c;
          const next = c.quantity + delta;
          if (next <= 0) return null;
          if (next > c.foodItem.stockQuantity) {
            showToast('error', `Maximum stock (${c.foodItem.stockQuantity}) reached.`);
            return c;
          }
          return { ...c, quantity: next };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const unlockedVouchers = useMemo(
    () => vouchers.filter((v) => v.status === 'UNLOCKED'),
    [vouchers]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, c) => sum + c.foodItem.price * c.quantity, 0),
    [cart]
  );

  const activeVoucher = useMemo(
    () => unlockedVouchers.find((v) => v.voucherCode === selectedVoucherCode),
    [unlockedVouchers, selectedVoucherCode]
  );

  const discountAmount = activeVoucher ? Math.min(activeVoucher.discountValue, subtotal) : 0;
  const finalAmount = Math.max(0, subtotal - discountAmount);

  const handlePlaceOrder = async () => {
    if (!user || cart.length === 0 || placingOrder) return;
    setCheckoutError(null);
    if (paymentMethod === 'ONLINE_DEMO' && simPayChannel === 'UPI' && !simUpiId.trim()) {
      setCheckoutError('Please enter a UPI ID for simulated online payment.');
      return;
    }
    setPlacingOrder(true);
    try {
      const idempotencyKey = `ord-${user.id}-${Date.now()}`;
      const placed = await canteenApi.placeOrder(user.id, {
        items: cart.map((c) => ({ foodItemId: c.foodItem.id, quantity: c.quantity })),
        paymentMethod,
        voucherCode: activeVoucher?.voucherCode,
        specialInstructions,
        idempotencyKey,
      });
      setCart([]);
      setSelectedVoucherCode('');
      setSpecialInstructions('');
      setCartOpen(false);
      setConfirmedOrder(placed);
      showToast('success', `Order ${placed.orderCode} confirmed! Token: ${placed.tokenNumber}`);
      loadData().catch(() => {});
    } catch (err) {
      const msg = (err as Error).message || 'Could not confirm order. Please try again.';
      setCheckoutError(msg);
      showToast('error', msg);
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    if (!user) return;
    try {
      await canteenApi.cancelOrder(orderId, user.id);
      showToast('success', 'Order cancelled.');
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleReorder = (order: OrderRecord) => {
    const nextCart: CartItem[] = [];
    let skipped = 0;
    for (const oi of order.items) {
      const item = menuItems.find((m) => m.id === oi.foodItemId);
      if (item && item.available && item.stockQuantity > 0) {
        nextCart.push({ foodItem: item, quantity: Math.min(oi.quantity, item.stockQuantity) });
      } else {
        skipped++;
      }
    }
    if (nextCart.length === 0) {
      showToast('error', 'None of the items in this past order are currently in stock.');
      return;
    }
    setCart(nextCart);
    setCartOpen(true);
    if (skipped > 0) {
      showToast('success', `Added available items to cart (${skipped} unavailable skipped).`);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !fbComment.trim()) return;
    setSubmittingFb(true);
    try {
      await canteenApi.createFeedback(
        user.id,
        fbRating,
        fbComment,
        fbOrderId ? Number(fbOrderId) : undefined
      );
      setFbComment('');
      setFbOrderId('');
      showToast('success', 'Thank you! Your feedback has been submitted.');
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    } finally {
      setSubmittingFb(false);
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const activeOrders = orders.filter((o) =>
    ['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status)
  );
  const unpaidPenalties = penalties.filter((p) => p.status === 'UNPAID');
  const totalCartItems = cart.reduce((s, c) => s + c.quantity, 0);

  const cycleSpent = reward?.currentCycleSpending ?? 0;
  const remainingToUnlock = Math.max(0, threshold - cycleSpent);
  const progressPct = Math.min(100, Math.round((cycleSpent / threshold) * 100));

  const tabs: NavTab[] = [
    { id: 'menu', label: 'Food Menu', icon: <UtensilsCrossed className="h-4 w-4" /> },
    { id: 'tracking', label: 'Order Tracking', icon: <Clock className="h-4 w-4" />, badgeCount: activeOrders.length },
    { id: 'rewards', label: '₹1,000 Rewards', icon: <Award className="h-4 w-4" />, badgeCount: unlockedVouchers.length },
    { id: 'history', label: 'Order History', icon: <History className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" />, badgeCount: unreadNotifs + unpaidPenalties.length },
    { id: 'feedback', label: 'Feedback', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'profile', label: 'Student Profile', icon: <User className="h-4 w-4" /> },
  ];

  const breadcrumbMap: Record<StudentTab, string> = {
    menu: 'Food Menu',
    tracking: 'Live Order Tracking',
    rewards: 'Rewards & Vouchers',
    history: 'Order & Payment History',
    notifications: 'Notifications & Penalties',
    feedback: 'Ratings & Reviews',
    profile: 'My Profile',
  };

  return (
    <PortalLayout
      portalTitle="Student Portal"
      breadcrumb={breadcrumbMap[activeTab]}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as StudentTab)}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            title="Refresh order statuses"
            className="rounded-lg border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCheckoutError(null);
              setCartOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#114224] transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart</span>
            <span className="font-mono tabular-nums">({totalCartItems})</span>
          </button>
        </div>
      }
    >
      {toast && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-[#14532D]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            Close
          </button>
        </div>
      )}

      {/* Reward Milestone Summary Strip (Always visible on Menu & Rewards) */}
      {(activeTab === 'menu' || activeTab === 'rewards') && (
        <div
          role={activeTab === 'menu' ? 'button' : undefined}
          tabIndex={activeTab === 'menu' ? 0 : undefined}
          onClick={activeTab === 'menu' ? () => setActiveTab('rewards') : undefined}
          onKeyDown={
            activeTab === 'menu'
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTab('rewards');
                  }
                }
              : undefined
          }
          className={`mb-6 rounded-xl border border-stone-200 bg-white p-5 ${
            activeTab === 'menu' ? 'cursor-pointer transition-all hover:border-[#14532D] hover:shadow-sm' : ''
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-stone-500">
                Cumulative Eligible Spending · Completed Orders Only
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-2xl font-extrabold text-[#14532D] font-mono tabular-nums">
                  ₹{cycleSpent.toFixed(0)} / ₹{threshold}
                </span>
                <span className="text-xs text-stone-600 tabular-nums">
                  {remainingToUnlock > 0
                    ? `₹${remainingToUnlock.toFixed(0)} remaining to unlock a ₹${voucherValue} free voucher`
                    : 'Voucher unlocked!'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <div className="text-xs text-stone-500">Active Vouchers</div>
                <div className="text-base font-bold text-[#F59E0B] font-mono tabular-nums">
                  {unlockedVouchers.length} Unlocked
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveTab(activeTab === 'rewards' ? 'menu' : 'rewards');
                }}
                className="rounded-lg border border-stone-200 bg-[#F8FAF5] px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 transition-colors whitespace-nowrap"
              >
                {activeTab === 'rewards' ? 'Order Food' : 'View Vouchers'}
              </button>
            </div>
          </div>
          <div className="mt-3.5 h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* TAB 1: FOOD MENU */}
      {activeTab === 'menu' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('tracking')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-3.5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Live Active Orders</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-base font-extrabold text-[#14532D] font-mono tabular-nums">
                {activeOrders.length > 0
                  ? `${activeOrders.length} Active (${activeOrders[0].tokenNumber})`
                  : 'No active orders'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-3.5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Order History & Quick Reorder</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-base font-extrabold text-[#1F2937] font-mono tabular-nums">
                {orders.length} Total Orders
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-3.5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Alerts & Penalties</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-base font-extrabold text-[#F59E0B] font-mono tabular-nums">
                {unreadNotifs + unpaidPenalties.length} Pending Alerts
              </div>
            </button>
          </div>
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-stone-400 absolute left-3.5 top-3" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dosa, biryani, coffee, rolls..."
                className="w-full rounded-lg border border-stone-200 bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCat('ALL')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCat === 'ALL'
                  ? 'bg-[#14532D] text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:border-[#14532D]'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedCat === cat.id
                    ? 'bg-[#14532D] text-white'
                    : 'bg-white border border-stone-200 text-stone-700 hover:border-[#14532D]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-72 rounded-xl border border-stone-200 bg-white animate-pulse" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-stone-600">No food items match your current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCat('ALL');
                  setSearchQuery('');
                }}
                className="mt-3 text-xs font-semibold text-[#14532D] underline"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.map((item) => {
                const inCart = cart.find((c) => c.foodItem.id === item.id);
                const outOfStock = !item.available || item.stockQuantity <= 0;
                return (
                  <div
                    key={item.id}
                    className={`group rounded-xl border overflow-hidden flex flex-col justify-between transition-transform duration-200 ${
                      outOfStock
                        ? 'border-stone-200 bg-stone-50/90 opacity-80'
                        : 'border-stone-200 bg-white hover:-translate-y-0.5'
                    }`}
                  >
                    <div>
                      <FoodVisual
                        name={item.name}
                        imageUrl={item.imageUrl}
                        dietType={item.dietType}
                        categoryName={item.categoryName}
                        unavailable={outOfStock}
                      />
                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                          <span className={outOfStock ? 'text-stone-400' : ''}>{item.categoryName}</span>
                          <span className={`tabular-nums ${outOfStock ? 'text-stone-400' : ''}`}>
                            {outOfStock ? 'Not available' : `${item.prepTimeMinutes} mins`}
                          </span>
                        </div>
                        <h3 className={`mt-1.5 text-base font-bold ${outOfStock ? 'text-stone-500' : 'text-[#1F2937]'}`}>
                          {item.name}
                        </h3>
                        <p className={`mt-1 text-xs line-clamp-2 leading-relaxed ${outOfStock ? 'text-stone-400' : 'text-stone-600'}`}>
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 flex items-center justify-between border-t border-stone-100">
                      <span
                        className={`text-lg font-bold font-mono tabular-nums ${
                          outOfStock ? 'text-stone-400' : 'text-[#14532D]'
                        }`}
                      >
                        ₹{item.price.toFixed(0)}
                      </span>

                      {outOfStock ? (
                        <span className="rounded-lg border border-stone-200 bg-stone-200/70 px-3.5 py-2 text-xs font-semibold text-stone-500 cursor-not-allowed whitespace-nowrap">
                          Not Available
                        </span>
                      ) : inCart ? (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-[#14532D] bg-[#F8FAF5] px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, -1)}
                            aria-label="Decrease quantity"
                            className="rounded p-1 text-[#14532D] hover:bg-emerald-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-bold font-mono tabular-nums min-w-[1.25rem] text-center">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, 1)}
                            aria-label="Increase quantity"
                            className="rounded p-1 text-[#14532D] hover:bg-emerald-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#114224] transition-colors whitespace-nowrap"
                        >
                          Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORDER TRACKING */}
      {activeTab === 'tracking' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1F2937]">Live Order & Token Tracker</h2>
              <p className="text-xs text-stone-500">
                Statuses auto-refresh every 8 seconds. Present your token number at the counter when ready.
              </p>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-stone-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-10 text-center">
              <p className="text-sm text-stone-600">You have not placed any orders yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('menu')}
                className="mt-3 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
              >
                Browse Canteen Menu
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const isTerminalFail = ['REJECTED', 'CANCELLED', 'UNCOLLECTED'].includes(order.status);
                const stageIdx = ORDER_STAGES.findIndex((s) => s.status === order.status);

                return (
                  <div key={order.id} className="rounded-xl border border-stone-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="text-base font-extrabold text-[#14532D] font-mono tabular-nums">
                            {order.tokenNumber}
                          </span>
                          <span className="text-xs text-stone-400">·</span>
                          <span className="text-sm font-semibold text-[#1F2937] font-mono tabular-nums">
                            {order.orderCode}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-stone-500 tabular-nums">
                          {new Date(order.createdAt).toLocaleString('en-IN')} ·{' '}
                          {order.payment?.paymentMethod === 'ONLINE_DEMO' ? 'Online Demo Payment' : 'Cash at Counter'} (
                          {order.payment?.paymentStatus})
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold font-mono tabular-nums text-[#1F2937]">
                          ₹{order.finalAmount.toFixed(0)}
                        </span>
                        {(order.status === 'ORDER_PLACED' || order.status === 'ACCEPTED') && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Cancel Order
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 5-Stage Progress Stepper or Terminal Status */}
                    {isTerminalFail ? (
                      <div className="my-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>
                          Status: <strong>{order.status.replace(/_/g, ' ')}</strong>
                          {order.rejectionReason ? ` — ${order.rejectionReason}` : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="my-5 grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {ORDER_STAGES.map((st, idx) => {
                          const done = stageIdx >= idx;
                          const current = stageIdx === idx;
                          return (
                            <div
                              key={st.status}
                              className={`rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                                current
                                  ? 'border-[#14532D] bg-[#14532D] text-white font-semibold'
                                  : done
                                    ? 'border-emerald-200 bg-emerald-50 text-[#14532D] font-medium'
                                    : 'border-stone-200 bg-[#F8FAF5] text-stone-400'
                              }`}
                            >
                              <div className="font-mono text-[11px] tabular-nums">0{idx + 1}</div>
                              <div className="mt-0.5">{st.label}</div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 pt-2">
                      <div>
                        {order.items.map((it) => `${it.quantity}× ${it.itemNameSnapshot}`).join(' · ')}
                      </div>
                      {order.appliedVoucherCode && (
                        <span className="font-mono text-[#14532D] font-semibold">
                          Voucher {order.appliedVoucherCode} (-₹{order.voucherDiscount})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ₹1,000 REWARDS & VOUCHERS */}
      {activeTab === 'rewards' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Total Lifetime Eligible Spending</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#14532D] font-mono tabular-nums">
                ₹{(reward?.cumulativeEligibleSpending ?? 0).toFixed(0)}
              </div>
              <div className="mt-1 text-xs text-stone-500">Click to view order history</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Current Cycle Status</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#1F2937] font-mono tabular-nums">
                ₹{cycleSpent.toFixed(0)} / ₹{threshold}
              </div>
              <div className="mt-1 text-xs font-medium text-[#F59E0B] tabular-nums">
                {remainingToUnlock > 0
                  ? `Locked · Order ₹${remainingToUnlock.toFixed(0)} more from Menu`
                  : 'Reward Ready!'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                if (unlockedVouchers.length > 0) {
                  setSelectedVoucherCode(unlockedVouchers[0].voucherCode);
                  setActiveTab('menu');
                  setCartOpen(true);
                } else {
                  setActiveTab('menu');
                }
              }}
              className="group text-left rounded-xl border border-stone-200 bg-white p-5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Vouchers Earned / Redeemed</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#1F2937] font-mono tabular-nums">
                {reward?.totalVouchersUnlocked ?? 0} / {reward?.totalVouchersRedeemed ?? 0}
              </div>
              <div className="mt-1 text-xs text-stone-500">
                {unlockedVouchers.length > 0 ? 'Click to apply voucher in Cart' : `Current Voucher Value: ₹${voucherValue}`}
              </div>
            </button>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1F2937]">Your Free-Food Vouchers</h3>
              <span className="text-xs text-stone-500">Single-use per order</span>
            </div>

            {vouchers.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                No vouchers unlocked yet. Complete orders totaling ₹{threshold} to unlock your first ₹{voucherValue} voucher!
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {vouchers.map((v) => (
                  <div key={v.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <Ticket className="h-4 w-4 text-[#F59E0B]" />
                        <span className="text-base font-bold font-mono text-[#14532D]">{v.voucherCode}</span>
                        <span className="text-xs font-semibold text-stone-600 tabular-nums">
                          Value: ₹{v.discountValue}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-stone-500 tabular-nums">
                        Unlocked on {new Date(v.createdAt).toLocaleDateString('en-IN')} at ₹{v.unlockedAtSpending} spending
                        {v.status === 'REDEEMED' && v.redeemedAt
                          ? ` · Redeemed on ${new Date(v.redeemedAt).toLocaleDateString('en-IN')} (${v.redeemedOrderCode || `Order #${v.redeemedOrderId}`})`
                          : ''}
                      </div>
                    </div>

                    <div>
                      {v.status === 'UNLOCKED' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVoucherCode(v.voucherCode);
                            setActiveTab('menu');
                            setCartOpen(true);
                          }}
                          className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#114224]"
                        >
                          Redeem in Cart
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-stone-400 uppercase">{v.status}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ORDER HISTORY & PAYMENTS */}
      {activeTab === 'history' && (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#1F2937]">Order & Payment History</h3>
              <p className="text-xs text-stone-500">Review receipts, transaction references, and reorder favorites.</p>
            </div>
            <span className="text-sm font-bold text-[#14532D] font-mono tabular-nums">
              Total Paid: ₹
              {orders
                .filter((o) => o.status === 'COMPLETED')
                .reduce((s, o) => s + o.finalAmount, 0)
                .toFixed(0)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3">Order / Token</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F8FAF5]/60">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      <div className="font-bold text-[#14532D]">{o.tokenNumber}</div>
                      <div className="text-stone-500">{o.orderCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600 tabular-nums whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-700 max-w-xs">
                      {o.items.map((i) => `${i.quantity}× ${i.itemNameSnapshot}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      <div>{o.payment?.paymentMethod === 'ONLINE_DEMO' ? 'Online Demo' : 'Cash Counter'}</div>
                      <div className="font-mono text-[11px] text-stone-400">
                        {o.payment?.transactionReference}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      ₹{o.finalAmount.toFixed(0)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          o.status === 'COMPLETED'
                            ? 'text-[#16A34A]'
                            : o.status === 'REJECTED' || o.status === 'CANCELLED' || o.status === 'UNCOLLECTED'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                        }
                      >
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleReorder(o)}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2.5 py-1 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reorder</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: NOTIFICATIONS & PENALTIES */}
      {activeTab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1F2937]">Notifications</h3>
              {unreadNotifs > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!user) return;
                    try {
                      await canteenApi.markAllNotificationsRead(user.id);
                      await loadData();
                    } catch (err) {
                      showToast('error', (err as Error).message);
                    }
                  }}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  Mark All Read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">No notifications yet.</div>
            ) : (
              <div className="divide-y divide-stone-100">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      n.isRead ? 'bg-white' : 'bg-emerald-50/40'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#1F2937]">{n.title}</div>
                      <p className="mt-0.5 text-xs text-stone-600">{n.message}</p>
                      <div className="mt-1 text-[11px] text-stone-400 tabular-nums">
                        {new Date(n.createdAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!user) return;
                          try {
                            await canteenApi.markNotificationRead(n.id, user.id);
                            await loadData();
                          } catch (err) {
                            showToast('error', (err as Error).message);
                          }
                        }}
                        className="text-xs font-semibold text-[#14532D] shrink-0"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-[#1F2937]">Penalty Records</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Collection window: {settings?.collectionTimeLimitMinutes ?? 20} mins · Fine: ₹{settings?.penaltyAmount ?? 30}
              </p>
            </div>
            {penalties.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Clean record — zero uncollected order penalties.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {penalties.map((p) => (
                  <div key={p.id} className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#1F2937]">
                        {p.orderCode} ({p.tokenNumber})
                      </span>
                      <span className="font-mono text-sm font-bold text-red-700 tabular-nums">
                        ₹{p.penaltyAmount} · {p.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600">{p.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: FEEDBACK */}
      {activeTab === 'feedback' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-white p-5">
            <h3 className="text-base font-bold text-[#1F2937]">Submit Canteen Feedback</h3>
            <form onSubmit={handleSubmitFeedback} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFbRating(star)}
                      className="p-1"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`h-6 w-6 ${
                          star <= fbRating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Related Order (Optional)
                </label>
                <select
                  value={fbOrderId}
                  onChange={(e) => setFbOrderId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">General Canteen Feedback</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderCode} ({o.tokenNumber}) — ₹{o.finalAmount}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Review</label>
                <textarea
                  required
                  rows={4}
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="Share food quality, hygiene, or pickup speed feedback..."
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingFb}
                className="w-full rounded-lg bg-[#14532D] py-2.5 text-sm font-semibold text-white hover:bg-[#114224]"
              >
                {submittingFb ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-[#1F2937]">Recent Campus Reviews</h3>
            </div>
            <div className="divide-y divide-stone-100">
              {feedbackList.map((fb) => (
                <div key={fb.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-[#1F2937]">
                      {fb.studentName} · <span className="font-mono text-xs text-stone-500">{fb.studentEnrollment}</span>
                    </div>
                    <div className="flex items-center gap-0.5 text-[#F59E0B] text-xs font-bold tabular-nums">
                      {fb.rating}/5 ★
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm text-stone-600">{fb.comment}</p>
                  <div className="mt-1.5 text-xs text-stone-400 tabular-nums">
                    {new Date(fb.createdAt).toLocaleDateString('en-IN')}
                    {fb.orderCode ? ` · Order ${fb.orderCode}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: STUDENT PROFILE */}
      {activeTab === 'profile' && (
        <div className="rounded-xl border border-stone-200 bg-white p-6 max-w-2xl">
          <h3 className="text-lg font-bold text-[#1F2937] pb-4 border-b border-stone-100">
            Student Account Information
          </h3>
          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-stone-500">Full Name</dt>
              <dd className="font-semibold text-[#1F2937] mt-0.5">{user?.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Enrollment / Scholar Number</dt>
              <dd className="font-mono font-semibold text-[#14532D] mt-0.5">{user?.identifier}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Mobile Number</dt>
              <dd className="font-mono font-semibold text-[#1F2937] mt-0.5">{user?.mobileNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Email</dt>
              <dd className="font-medium text-[#1F2937] mt-0.5">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Department & Semester</dt>
              <dd className="font-medium text-[#1F2937] mt-0.5">
                {user?.department || 'B.Tech CSE (Data Science)'} · Sem {user?.semester || 6}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Total Completed Orders</dt>
              <dd className="font-mono font-semibold text-[#1F2937] mt-0.5 tabular-nums">
                {orders.filter((o) => o.status === 'COMPLETED').length} Orders
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* CART & CHECKOUT DRAWER */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={() => setCartOpen(false)} />
          <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col justify-between shadow-xl">
            <div className="p-5 border-b border-stone-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label="Back to menu"
                  className="rounded-lg p-1.5 text-[#14532D] hover:bg-emerald-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <h3 className="text-lg font-bold text-[#1F2937]">Your Canteen Cart</h3>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {cart.length === 0 ? (
                <div className="py-12 text-center text-sm text-stone-500">
                  Your cart is empty. Add items from the canteen menu!
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {cart.map((c) => (
                      <div
                        key={c.foodItem.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 p-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1F2937] truncate">
                            {c.foodItem.name}
                          </div>
                          <div className="text-xs text-stone-500 font-mono tabular-nums">
                            ₹{c.foodItem.price} × {c.quantity} = ₹{c.foodItem.price * c.quantity}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.foodItem.id, -1)}
                            className="rounded border border-stone-200 p-1 hover:bg-stone-50"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="text-xs font-mono font-bold w-6 text-center tabular-nums">
                            {c.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.foodItem.id, 1)}
                            className="rounded border border-stone-200 p-1 hover:bg-stone-50"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.foodItem.id, -c.quantity)}
                            className="ml-1 rounded p-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Voucher Selector */}
                  <div className="rounded-lg border border-stone-200 bg-[#F8FAF5] p-3.5">
                    <label className="block text-xs font-semibold text-[#14532D] mb-1.5">
                      Redeem Unlocked Voucher ({unlockedVouchers.length} available)
                    </label>
                    <select
                      value={selectedVoucherCode}
                      onChange={(e) => setSelectedVoucherCode(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-mono"
                    >
                      <option value="">No voucher applied</option>
                      {unlockedVouchers.map((v) => (
                        <option key={v.id} value={v.voucherCode}>
                          {v.voucherCode} — Save ₹{v.discountValue}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Payment Method (Clearly Labeled Demo Simulation) */}
                  <div>
                    <label className="block text-xs font-semibold text-[#1F2937] mb-2">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('ONLINE_DEMO');
                          setCheckoutError(null);
                        }}
                        className={`flex items-center justify-between rounded-lg border p-3 text-left text-xs ${
                          paymentMethod === 'ONLINE_DEMO'
                            ? 'border-[#14532D] bg-emerald-50/60 font-semibold text-[#14532D]'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <CreditCard className="h-4 w-4" />
                          <span>Online UPI / Card (Simulated Payment Demo)</span>
                        </span>
                        <span className="text-[11px] text-amber-700">Simulated</span>
                      </button>

                      {paymentMethod === 'ONLINE_DEMO' && (
                        <div className="rounded-lg border border-emerald-200 bg-[#F8FAF5] p-3 space-y-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSimPayChannel('UPI')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                                simPayChannel === 'UPI'
                                  ? 'bg-[#14532D] text-white'
                                  : 'bg-white border border-stone-200 text-stone-600'
                              }`}
                            >
                              UPI App
                            </button>
                            <button
                              type="button"
                              onClick={() => setSimPayChannel('CARD')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                                simPayChannel === 'CARD'
                                  ? 'bg-[#14532D] text-white'
                                  : 'bg-white border border-stone-200 text-stone-600'
                              }`}
                            >
                              Debit / Credit Card
                            </button>
                          </div>
                          {simPayChannel === 'UPI' ? (
                            <input
                              value={simUpiId}
                              onChange={(e) => setSimUpiId(e.target.value)}
                              placeholder="Enter UPI ID (e.g. student@campusupi)"
                              className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                            />
                          ) : (
                            <div className="rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-mono text-stone-600">
                              Demo Card •••• 4242 · Instant Approval
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('CASH_COUNTER');
                          setCheckoutError(null);
                        }}
                        className={`flex items-center justify-between rounded-lg border p-3 text-left text-xs ${
                          paymentMethod === 'CASH_COUNTER'
                            ? 'border-[#14532D] bg-emerald-50/60 font-semibold text-[#14532D]'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        <span>Cash at Canteen Counter</span>
                        <span className="text-[11px] text-stone-500">Pay on Pickup</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Cooking / Pickup Note (Optional)
                    </label>
                    <input
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                      placeholder="e.g. Less spicy, pack separately"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
                    />
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t border-stone-200 bg-[#F8FAF5] space-y-3">
                {checkoutError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">₹{subtotal.toFixed(0)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#16A34A] font-semibold">
                      <span>Voucher Discount</span>
                      <span className="font-mono tabular-nums">-₹{discountAmount.toFixed(0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-extrabold text-[#1F2937] pt-1 border-t border-stone-200">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums">₹{finalAmount.toFixed(0)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={placingOrder}
                  onClick={handlePlaceOrder}
                  className="w-full rounded-lg bg-[#14532D] py-3 text-sm font-semibold text-white hover:bg-[#114224] transition-colors disabled:opacity-60"
                >
                  {placingOrder
                    ? 'Confirming Order...'
                    : paymentMethod === 'ONLINE_DEMO'
                      ? `Pay & Confirm Order${mode === 'DEMO_MODE' ? ' (Demo)' : ''} · ₹${finalAmount.toFixed(0)}`
                      : `Confirm Order (Pay at Counter) · ₹${finalAmount.toFixed(0)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ORDER CONFIRMATION MODAL */}
      {confirmedOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 border border-stone-200 shadow-2xl">
            <div className="flex items-center gap-3 text-[#14532D]">
              <CheckCircle2 className="h-7 w-7 text-[#22C55E]" />
              <div>
                <h3 className="text-lg font-extrabold">Order Confirmed</h3>
                <p className="text-xs text-stone-500">
                  {confirmedOrder.payment?.isSimulated ? 'Simulated Online Demo Payment Recorded' : 'Cash at Counter Selected'}
                </p>
              </div>
            </div>

            <div className="my-5 rounded-xl bg-[#F8FAF5] border border-stone-200 p-4 text-center">
              <div className="text-xs text-stone-500">Your Pickup Token Number</div>
              <div className="mt-1 text-3xl font-extrabold font-mono text-[#14532D] tabular-nums">
                {confirmedOrder.tokenNumber}
              </div>
              <div className="mt-1 text-xs font-mono text-stone-600">
                Order ID: {confirmedOrder.orderCode} · Ref: {confirmedOrder.payment?.transactionReference}
              </div>
            </div>

            <div className="text-xs text-stone-600 space-y-1 mb-5">
              <div className="flex justify-between">
                <span>Order Total</span>
                <span className="font-mono font-bold text-[#1F2937]">₹{confirmedOrder.finalAmount.toFixed(0)}</span>
              </div>
              <div className="flex justify-between">
                <span>Placed At</span>
                <span className="tabular-nums">{new Date(confirmedOrder.createdAt).toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  setActiveTab('tracking');
                }}
                className="rounded-lg bg-[#14532D] py-2.5 text-xs font-semibold text-white hover:bg-[#114224]"
              >
                Track Order Live
              </button>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                className="rounded-lg border border-stone-200 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Continue Browsing
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};
