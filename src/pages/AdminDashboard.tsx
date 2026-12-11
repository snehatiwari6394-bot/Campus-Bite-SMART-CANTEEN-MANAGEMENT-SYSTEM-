import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart3,
  ClipboardList,
  Download,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Star,
  Ticket,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { NavTab, PortalLayout } from '../components/PortalLayout';
import { canteenApi } from '../services/api';
import {
  DashboardSummary,
  FeedbackRecord,
  FoodItem,
  OrderRecord,
  PenaltyRecord,
  RewardRecord,
  StaffRecord,
  StudentRecord,
  SystemSettings,
  VoucherRecord,
} from '../types/canteen';

type AdminTab = 'overview' | 'users' | 'food' | 'orders' | 'rewards' | 'penalties' | 'analytics';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [items, setItems] = useState<FoodItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [rewards, setRewards] = useState<RewardRecord[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [penalties, setPenalties] = useState<PenaltyRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettings>({
    rewardSpendingThreshold: 1000,
    voucherMonetaryValue: 150,
    collectionTimeLimitMinutes: 20,
    penaltyAmount: 30,
    autoPenaltyEnabled: true,
  });

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & Admin quick actions
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'STUDENT' | 'STAFF'>('ALL');
  const [foodSearch, setFoodSearch] = useState('');
  const [foodStatusFilter, setFoodStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'LOW_STOCK' | 'UNAVAILABLE'>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'ALL' | 'ONLINE_DEMO' | 'CASH_COUNTER'>('ALL');
  const [orderDateFilter, setOrderDateFilter] = useState('');
  const [voucherStatusFilter, setVoucherStatusFilter] = useState<'ALL' | 'UNLOCKED' | 'REDEEMED'>('ALL');
  const [inspectOrder, setInspectOrder] = useState<OrderRecord | null>(null);
  const [bonusStudentId, setBonusStudentId] = useState<string>('');
  const [bonusValue, setBonusValue] = useState<number>(150);

  // Modals
  const [newStudentOpen, setNewStudentOpen] = useState(false);
  const [stuForm, setStuForm] = useState({
    enrollmentNumber: '',
    fullName: '',
    mobileNumber: '',
    email: '',
    department: 'B.Tech CSE (Data Science)',
    semester: 6,
    password: 'Student@123',
  });

  const [newStaffOpen, setNewStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    username: '',
    fullName: '',
    mobileNumber: '',
    email: '',
    designation: 'Counter Staff',
    password: 'Staff@123',
  });

  const toastTimerRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [sum, users, menu, allOrders, rewRes, allPens, sys, fb] = await Promise.all([
        canteenApi.getSummary(),
        canteenApi.getUsers(),
        canteenApi.getMenuItems(),
        canteenApi.getAllOrders(),
        canteenApi.getRewardsOverview(),
        canteenApi.getAllPenalties(),
        canteenApi.getSettings(),
        canteenApi.getFeedback(),
      ]);
      setSummary(sum);
      setStudents(users.students);
      setStaff(users.staff);
      setItems(menu);
      setOrders(allOrders);
      setRewards(rewRes.rewards);
      setVouchers(rewRes.vouchers);
      setPenalties(allPens);
      setSettings(sys);
      setFeedbackList(fb);
      if (users.students.length > 0) {
        setBonusStudentId((prev) => prev || String(users.students[0].id));
      }
    } catch (err) {
      setToast({ type: 'error', text: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await canteenApi.updateSettings(settings);
      setSettings(updated);
      showToast('success', 'System reward & penalty configuration saved.');
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderStatusFilter === 'PENDING_QUEUE') {
        if (!['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status)) return false;
      } else if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) {
        return false;
      }
      if (orderPaymentFilter !== 'ALL') {
        const method = o.payment?.paymentMethod || 'CASH_COUNTER';
        if (method !== orderPaymentFilter) return false;
      }
      if (orderDateFilter && !o.createdAt.startsWith(orderDateFilter)) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        const match =
          o.orderCode.toLowerCase().includes(q) ||
          o.tokenNumber.toLowerCase().includes(q) ||
          o.studentName.toLowerCase().includes(q) ||
          o.studentEnrollment.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderPaymentFilter, orderDateFilter, orderSearch]);

  const filteredStudents = useMemo(() => {
    if (!userSearch.trim()) return students;
    const q = userSearch.toLowerCase();
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.enrollmentNumber.toLowerCase().includes(q) ||
        s.mobileNumber.includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [students, userSearch]);

  const filteredStaff = useMemo(() => {
    if (!userSearch.trim()) return staff;
    const q = userSearch.toLowerCase();
    return staff.filter(
      (st) =>
        st.fullName.toLowerCase().includes(q) ||
        st.username.toLowerCase().includes(q) ||
        st.designation.toLowerCase().includes(q) ||
        st.mobileNumber.includes(q)
    );
  }, [staff, userSearch]);

  const filteredFoodItems = useMemo(() => {
    return items.filter((i) => {
      if (foodStatusFilter === 'AVAILABLE' && (!i.available || i.stockQuantity <= 0)) return false;
      if (foodStatusFilter === 'LOW_STOCK' && !(i.stockQuantity > 0 && i.stockQuantity <= i.lowStockThreshold)) {
        return false;
      }
      if (foodStatusFilter === 'UNAVAILABLE' && i.available && i.stockQuantity > 0) return false;
      if (foodSearch.trim()) {
        const q = foodSearch.toLowerCase();
        if (!i.name.toLowerCase().includes(q) && !(i.categoryName || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, foodSearch, foodStatusFilter]);

  const filteredVouchers = useMemo(() => {
    if (voucherStatusFilter === 'ALL') return vouchers;
    return vouchers.filter((v) => v.status === voucherStatusFilter);
  }, [vouchers, voucherStatusFilter]);

  const paymentBreakdown = useMemo(() => {
    let onlineRev = 0;
    let onlineCount = 0;
    let cashRev = 0;
    let cashCount = 0;
    for (const o of orders) {
      if (o.status === 'CANCELLED' || o.status === 'REJECTED') continue;
      if (o.payment?.paymentMethod === 'ONLINE_DEMO') {
        onlineCount++;
        if (o.status === 'COMPLETED') onlineRev += o.finalAmount;
      } else {
        cashCount++;
        if (o.status === 'COMPLETED') cashRev += o.finalAmount;
      }
    }
    return { onlineRev, onlineCount, cashRev, cashCount };
  }, [orders]);

  const avgRating = useMemo(() => {
    if (feedbackList.length === 0) return 0;
    return feedbackList.reduce((sum, f) => sum + f.rating, 0) / feedbackList.length;
  }, [feedbackList]);

  const exportCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'users', label: 'User Management', icon: <Users className="h-4 w-4" /> },
    { id: 'food', label: 'Food & Menu', icon: <Utensils className="h-4 w-4" /> },
    { id: 'orders', label: 'All Orders', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'rewards', label: 'Rewards & Vouchers', icon: <Award className="h-4 w-4" /> },
    { id: 'penalties', label: 'Penalties', icon: <AlertTriangle className="h-4 w-4" />, badgeCount: penalties.filter((p) => p.status === 'UNPAID').length },
    { id: 'analytics', label: 'Analytics & Reports', icon: <BarChart3 className="h-4 w-4" /> },
  ];

  const breadcrumbMap: Record<AdminTab, string> = {
    overview: 'Executive Canteen Overview',
    users: 'Students & Staff Directory',
    food: 'Menu & Pricing Administration',
    orders: 'Central Order Explorer',
    rewards: '₹1,000 Threshold & Voucher Engine',
    penalties: 'Uncollected Order Penalties',
    analytics: 'Revenue & Student Analytics',
  };

  return (
    <PortalLayout
      portalTitle="Admin Console"
      breadcrumb={breadcrumbMap[activeTab]}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as AdminTab)}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await canteenApi.addExtraDemoData();
                showToast('success', res.message);
                await loadData();
              } catch (err) {
                showToast('error', (err as Error).message);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D]/30 bg-[#F8FAF5] px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Demo Data</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-stone-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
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

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              {
                label: 'Total Revenue',
                val: `₹${summary.totalRevenue.toFixed(0)}`,
                accent: 'text-[#14532D]',
                hint: 'View analytics',
                onClick: () => setActiveTab('analytics'),
              },
              {
                label: 'Total Orders',
                val: summary.totalOrders,
                accent: 'text-[#1F2937]',
                hint: 'Browse all orders',
                onClick: () => {
                  setOrderStatusFilter('ALL');
                  setOrderPaymentFilter('ALL');
                  setOrderDateFilter('');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Pending Orders',
                val: summary.pendingOrders,
                accent: 'text-[#F59E0B]',
                hint: 'Filter active queue',
                onClick: () => {
                  setOrderStatusFilter('PENDING_QUEUE');
                  setOrderPaymentFilter('ALL');
                  setOrderDateFilter('');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Completed Orders',
                val: summary.completedOrders,
                accent: 'text-[#16A34A]',
                hint: 'View completed',
                onClick: () => {
                  setOrderStatusFilter('COMPLETED');
                  setOrderPaymentFilter('ALL');
                  setOrderDateFilter('');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Uncollected Orders',
                val: summary.uncollectedOrders,
                accent: 'text-red-700',
                hint: 'Review uncollected',
                onClick: () => {
                  setOrderStatusFilter('UNCOLLECTED');
                  setOrderPaymentFilter('ALL');
                  setOrderDateFilter('');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Total Students',
                val: summary.totalStudents,
                accent: 'text-[#1F2937]',
                hint: 'Manage students',
                onClick: () => {
                  setUserRoleFilter('STUDENT');
                  setActiveTab('users');
                },
              },
              {
                label: 'Total Staff',
                val: summary.totalStaff,
                accent: 'text-[#1F2937]',
                hint: 'Manage staff',
                onClick: () => {
                  setUserRoleFilter('STAFF');
                  setActiveTab('users');
                },
              },
              {
                label: 'Active Food Items',
                val: summary.activeFoodItems,
                accent: 'text-[#14532D]',
                hint: 'Inspect menu items',
                onClick: () => {
                  setFoodStatusFilter('AVAILABLE');
                  setFoodSearch('');
                  setActiveTab('food');
                },
              },
              {
                label: 'Unlocked Vouchers',
                val: summary.unlockedVouchers,
                accent: 'text-[#F59E0B]',
                hint: 'View active vouchers',
                onClick: () => {
                  setVoucherStatusFilter('UNLOCKED');
                  setActiveTab('rewards');
                },
              },
              {
                label: 'Redeemed Vouchers',
                val: summary.redeemedVouchers,
                accent: 'text-[#16A34A]',
                hint: 'View redeemed',
                onClick: () => {
                  setVoucherStatusFilter('REDEEMED');
                  setActiveTab('rewards');
                },
              },
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={k.onClick}
                className="group text-left rounded-xl border border-stone-200 bg-white p-4 transition-all hover:border-[#14532D] hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-stone-500 group-hover:text-[#1F2937]">{k.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D] transition-colors shrink-0" />
                </div>
                <div className={`mt-1 text-2xl font-extrabold font-mono tabular-nums ${k.accent}`}>
                  {k.val}
                </div>
                <div className="mt-1 text-[11px] font-medium text-stone-400 group-hover:text-[#14532D]">
                  {k.hint}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('ALL');
                setOrderPaymentFilter('ONLINE_DEMO');
                setOrderDateFilter('');
                setActiveTab('orders');
              }}
              className="group text-left rounded-xl border border-stone-200 bg-white p-4 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-stone-500">Online Demo Payments</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-xl font-extrabold text-[#14532D] font-mono tabular-nums">
                ₹{paymentBreakdown.onlineRev.toFixed(0)}{' '}
                <span className="text-xs font-normal text-stone-500">({paymentBreakdown.onlineCount} orders)</span>
              </div>
              <div className="mt-1 text-[11px] text-stone-400 group-hover:text-[#14532D]">Click to filter online orders</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('ALL');
                setOrderPaymentFilter('CASH_COUNTER');
                setOrderDateFilter('');
                setActiveTab('orders');
              }}
              className="group text-left rounded-xl border border-stone-200 bg-white p-4 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-stone-500">Cash Counter Payments</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 text-xl font-extrabold text-[#1F2937] font-mono tabular-nums">
                ₹{paymentBreakdown.cashRev.toFixed(0)}{' '}
                <span className="text-xs font-normal text-stone-500">({paymentBreakdown.cashCount} orders)</span>
              </div>
              <div className="mt-1 text-[11px] text-stone-400 group-hover:text-[#14532D]">Click to filter cash orders</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className="group text-left rounded-xl border border-stone-200 bg-white p-4 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-stone-500">Student Satisfaction Rating</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-[#F59E0B] font-mono tabular-nums">
                  {feedbackList.length > 0 ? `${avgRating.toFixed(1)} / 5 ★` : 'No reviews'}
                </span>
                <span className="text-xs text-stone-500">({feedbackList.length} reviews)</span>
              </div>
              <div className="mt-1 text-[11px] text-stone-400 group-hover:text-[#14532D]">Click to read student reviews</div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1F2937]">Daily Revenue Trend (₹)</h3>
                  <p className="text-[11px] text-stone-400">Click any date point to filter orders for that day</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  Full Report
                </button>
              </div>
              <div className="h-64 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={summary.dailyRevenueSeries}
                    onClick={(state) => {
                      const label = state?.activeLabel;
                      if (typeof label === 'string' && /^\d{4}-\d{2}-\d{2}/.test(label)) {
                        setOrderDateFilter(label.slice(0, 10));
                        setOrderStatusFilter('ALL');
                        setOrderPaymentFilter('ALL');
                        setActiveTab('orders');
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="revenue" stroke="#14532D" fill="#22C55E" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1F2937]">Most Popular Canteen Items (Qty Sold)</h3>
                  <p className="text-[11px] text-stone-400">Click any dish bar to inspect its stock & availability</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFoodSearch('');
                    setFoodStatusFilter('ALL');
                    setActiveTab('food');
                  }}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  All Items
                </button>
              </div>
              <div className="h-64 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.popularItemsSeries}
                    layout="vertical"
                    margin={{ left: 20 }}
                    onClick={(state) => {
                      const label = state?.activeLabel;
                      if (typeof label === 'string' && label.trim()) {
                        setFoodSearch(label);
                        setFoodStatusFilter('ALL');
                        setActiveTab('food');
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="quantity" fill="#14532D" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-stone-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#1F2937]">Recent Orders Feed</h3>
                  <p className="text-[11px] text-stone-500">Click any row to inspect token, items & payment status</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOrderStatusFilter('ALL');
                    setOrderPaymentFilter('ALL');
                    setOrderDateFilter('');
                    setActiveTab('orders');
                  }}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  View All ({orders.length})
                </button>
              </div>
              <div className="divide-y divide-stone-100">
                {orders.slice(0, 5).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setInspectOrder(o)}
                    className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAF5] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#14532D]">{o.tokenNumber}</span>
                        <span className="text-xs font-semibold text-[#1F2937] truncate">{o.studentName}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 truncate">
                        {o.items.map((it) => `${it.quantity}× ${it.itemNameSnapshot}`).join(', ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-bold text-[#1F2937] tabular-nums">₹{o.finalAmount}</div>
                      <div className="text-[11px] font-semibold text-stone-500">{o.status.replace(/_/g, ' ')}</div>
                    </div>
                  </button>
                ))}
                {orders.length === 0 && (
                  <div className="p-6 text-center text-xs text-stone-500">No orders placed yet.</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#1F2937]">Quick Admin Actions</h3>
              <p className="text-[11px] text-stone-500">Jump straight to common daily management tasks</p>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserRoleFilter('STUDENT');
                    setActiveTab('users');
                    setNewStudentOpen(true);
                  }}
                  className="w-full flex items-center justify-between rounded-lg border border-stone-200 px-3.5 py-2.5 text-xs font-semibold text-[#1F2937] hover:border-[#14532D] hover:bg-[#F8FAF5] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Plus className="h-3.5 w-3.5 text-[#14532D]" />
                    Register New Student
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserRoleFilter('STAFF');
                    setActiveTab('users');
                    setNewStaffOpen(true);
                  }}
                  className="w-full flex items-center justify-between rounded-lg border border-stone-200 px-3.5 py-2.5 text-xs font-semibold text-[#1F2937] hover:border-[#14532D] hover:bg-[#F8FAF5] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-[#14532D]" />
                    Add Canteen Staff
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rewards')}
                  className="w-full flex items-center justify-between rounded-lg border border-stone-200 px-3.5 py-2.5 text-xs font-semibold text-[#1F2937] hover:border-[#14532D] hover:bg-[#F8FAF5] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Ticket className="h-3.5 w-3.5 text-[#F59E0B]" />
                    Issue Bonus Voucher
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('penalties')}
                  className="w-full flex items-center justify-between rounded-lg border border-stone-200 px-3.5 py-2.5 text-xs font-semibold text-[#1F2937] hover:border-[#14532D] hover:bg-[#F8FAF5] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                    Check Uncollected Penalties
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="h-4 w-4 text-stone-400 absolute left-3.5 top-2.5" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search students or staff by name, ID, mobile..."
                className="w-full rounded-lg border border-stone-200 bg-white pl-10 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>

            <div className="inline-flex rounded-lg border border-stone-200 bg-white p-1">
              {(
                [
                  { id: 'ALL', label: `All (${students.length + staff.length})` },
                  { id: 'STUDENT', label: `Students (${students.length})` },
                  { id: 'STAFF', label: `Staff (${staff.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserRoleFilter(f.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    userRoleFilter === f.id ? 'bg-[#14532D] text-white' : 'text-stone-600 hover:text-[#1F2937]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {userRoleFilter !== 'STAFF' && (
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1F2937]">Registered Students ({filteredStudents.length})</h3>
              <button
                type="button"
                onClick={() => setNewStudentOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Student</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Enrollment</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredStudents.map((s) => (
                    <tr key={s.id} className={!s.active ? 'bg-stone-50/80 text-stone-500' : ''}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#14532D]">{s.enrollmentNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#1F2937]">{s.fullName}</div>
                        <div className="text-[11px] text-stone-500">{s.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">{s.mobileNumber}</td>
                      <td className="px-4 py-3 text-xs text-stone-600">{s.department}</td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await canteenApi.toggleUserActive('STUDENT', s.id, !s.active);
                              showToast('success', `${s.fullName} ${!s.active ? 'activated' : 'suspended'}.`);
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border ${
                            s.active
                              ? 'border-emerald-200 bg-emerald-50 text-[#14532D] hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {s.active ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          title="Reset password to Student@123"
                          onClick={async () => {
                            try {
                              await canteenApi.resetStudentPassword(s.enrollmentNumber, 'Student@123');
                              showToast('success', `Password reset to Student@123 for ${s.enrollmentNumber}.`);
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-stone-200 px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>Reset PW</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await canteenApi.deleteUser('STUDENT', s.id);
                              showToast('success', 'Student removed.');
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className="rounded p-1.5 text-red-600 hover:bg-red-50 align-middle"
                          aria-label="Remove student"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {userRoleFilter !== 'STUDENT' && (
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1F2937]">Canteen Staff ({filteredStaff.length})</h3>
              <button
                type="button"
                onClick={() => setNewStaffOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Staff</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Username</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Designation</th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredStaff.map((st) => (
                    <tr key={st.id} className={!st.active ? 'bg-stone-50/80 text-stone-500' : ''}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#14532D]">{st.username}</td>
                      <td className="px-4 py-3 font-medium">{st.fullName}</td>
                      <td className="px-4 py-3 text-xs text-stone-600">{st.designation}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">{st.mobileNumber}</td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await canteenApi.toggleUserActive('STAFF', st.id, !st.active);
                              showToast('success', `${st.fullName} ${!st.active ? 'activated' : 'suspended'}.`);
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border ${
                            st.active
                              ? 'border-emerald-200 bg-emerald-50 text-[#14532D] hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {st.active ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await canteenApi.deleteUser('STAFF', st.id);
                              showToast('success', 'Staff member removed.');
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className="rounded p-1.5 text-red-600 hover:bg-red-50"
                          aria-label="Remove staff"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </div>
      )}

      {/* TAB 3: FOOD OVERSIGHT */}
      {activeTab === 'food' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setFoodStatusFilter('ALL')}
              className={`text-left rounded-xl border p-4 transition-all ${
                foodStatusFilter === 'ALL'
                  ? 'border-[#14532D] bg-[#F8FAF5] ring-1 ring-[#14532D]'
                  : 'border-stone-200 bg-white hover:border-[#14532D]'
              }`}
            >
              <div className="text-xs text-stone-500">Total Menu Dishes</div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-[#1F2937] tabular-nums">{items.length}</div>
            </button>
            <button
              type="button"
              onClick={() => setFoodStatusFilter(foodStatusFilter === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}
              className={`text-left rounded-xl border p-4 transition-all ${
                foodStatusFilter === 'LOW_STOCK'
                  ? 'border-[#F59E0B] bg-amber-50/70 ring-1 ring-[#F59E0B]'
                  : 'border-stone-200 bg-white hover:border-[#F59E0B]'
              }`}
            >
              <div className="text-xs text-stone-500">Low Stock Alerts (Click to filter)</div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-[#F59E0B] tabular-nums">
                {items.filter((i) => i.stockQuantity > 0 && i.stockQuantity <= i.lowStockThreshold).length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setFoodStatusFilter(foodStatusFilter === 'UNAVAILABLE' ? 'ALL' : 'UNAVAILABLE')}
              className={`text-left rounded-xl border p-4 transition-all ${
                foodStatusFilter === 'UNAVAILABLE'
                  ? 'border-red-600 bg-red-50/60 ring-1 ring-red-600'
                  : 'border-stone-200 bg-white hover:border-red-500'
              }`}
            >
              <div className="text-xs text-stone-500">Out of Stock / Unavailable (Click to filter)</div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-red-700 tabular-nums">
                {items.filter((i) => !i.available || i.stockQuantity === 0).length}
              </div>
            </button>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1F2937]">Canteen Menu Overview ({filteredFoodItems.length})</h3>
                <p className="text-xs text-stone-500">
                  Adding, editing, removing items, and availability toggles are managed by Canteen Staff.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-stone-400 absolute left-3 top-2.5" />
                <input
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                  placeholder="Filter menu items..."
                  className="w-full rounded-lg border border-stone-200 bg-[#F8FAF5] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Price (₹)</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredFoodItems.map((item) => {
                    const isLow = item.stockQuantity > 0 && item.stockQuantity <= item.lowStockThreshold;
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-medium">{item.name}</td>
                        <td className="px-4 py-3 text-xs text-stone-600">{item.categoryName}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">₹{item.price}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          <span className={item.stockQuantity === 0 ? 'text-red-700 font-semibold' : isLow ? 'text-amber-700 font-semibold' : ''}>
                            {item.stockQuantity} {item.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={item.available ? 'text-[#16A34A] font-semibold' : 'text-red-600 font-semibold'}>
                            {item.available ? 'Available' : 'Unavailable'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ALL ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center">
            <input
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search token, order ID, student..."
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs flex-1 min-w-[200px]"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_QUEUE">Active / Pending Queue</option>
              <option value="ORDER_PLACED">Order Placed</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="PREPARING">Preparing</option>
              <option value="READY_FOR_COLLECTION">Ready for Collection</option>
              <option value="COMPLETED">Completed</option>
              <option value="UNCOLLECTED">Uncollected</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <select
              value={orderPaymentFilter}
              onChange={(e) => setOrderPaymentFilter(e.target.value as 'ALL' | 'ONLINE_DEMO' | 'CASH_COUNTER')}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
            >
              <option value="ALL">All Payments</option>
              <option value="ONLINE_DEMO">Online Demo Payment</option>
              <option value="CASH_COUNTER">Cash at Counter</option>
            </select>
            <input
              type="date"
              value={orderDateFilter}
              onChange={(e) => setOrderDateFilter(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
            />
            {(orderSearch || orderStatusFilter !== 'ALL' || orderPaymentFilter !== 'ALL' || orderDateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setOrderSearch('');
                  setOrderStatusFilter('ALL');
                  setOrderPaymentFilter('ALL');
                  setOrderDateFilter('');
                }}
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                exportCsv(
                  'campusbite-orders-report.csv',
                  ['Order Code', 'Token', 'Student', 'Enrollment', 'Status', 'Payment Method', 'Final Amount (INR)', 'Created At'],
                  filteredOrders.map((o) => [
                    o.orderCode,
                    o.tokenNumber,
                    o.studentName,
                    o.studentEnrollment,
                    o.status,
                    o.payment?.paymentMethod || 'CASH_COUNTER',
                    o.finalAmount,
                    o.createdAt,
                  ])
                );
                showToast('success', `Exported ${filteredOrders.length} orders to CSV.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D]/30 bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Order / Token</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <div className="font-bold text-[#14532D]">{o.tokenNumber}</div>
                        <div className="text-stone-500">{o.orderCode}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">{o.studentName}</div>
                        <div className="font-mono text-stone-500">{o.studentEnrollment}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600 tabular-nums">
                        {new Date(o.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">₹{o.finalAmount}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{o.status.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectOrder(o)}
                          className="text-xs font-semibold text-[#14532D] hover:underline"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: REWARD MANAGEMENT */}
      {activeTab === 'rewards' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveSettings} className="rounded-xl border border-stone-200 bg-white p-5">
              <h3 className="text-base font-bold text-[#1F2937] mb-1">
                Configure ₹1,000 Spending Threshold & Voucher Value
              </h3>
              <p className="text-xs text-stone-500 mb-4">
                Threshold determines cumulative spending needed; voucher value sets the rupee discount unlocked.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Spending Threshold (₹)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={settings.rewardSpendingThreshold}
                    onChange={(e) =>
                      setSettings({ ...settings, rewardSpendingThreshold: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Free Voucher Value (₹)
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={settings.voucherMonetaryValue}
                    onChange={(e) =>
                      setSettings({ ...settings, voucherMonetaryValue: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#14532D] py-2.5 px-4 text-xs font-semibold text-white hover:bg-[#114224]"
                >
                  Save Rules
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bonusStudentId) return;
                try {
                  const v = await canteenApi.issueBonusVoucher(Number(bonusStudentId), bonusValue);
                  showToast('success', `Issued ${v.voucherCode} (₹${v.discountValue}) to ${v.studentName}.`);
                  await loadData();
                } catch (err) {
                  showToast('error', (err as Error).message);
                }
              }}
              className="rounded-xl border border-stone-200 bg-white p-5"
            >
              <h3 className="text-base font-bold text-[#1F2937] mb-1">Issue Bonus Food Voucher</h3>
              <p className="text-xs text-stone-500 mb-4">
                Grant a single-use promotional or goodwill voucher directly to a student.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Select Student</label>
                  <select
                    value={bonusStudentId}
                    onChange={(e) => setBonusStudentId(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.enrollmentNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Voucher Value (₹)</label>
                  <input
                    type="number"
                    min={10}
                    value={bonusValue}
                    onChange={(e) => setBonusValue(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#F59E0B] py-2.5 px-4 text-xs font-semibold text-white hover:bg-amber-600"
                >
                  Issue Voucher
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-100">
                <h3 className="text-sm font-bold text-[#1F2937]">Student Spending Progress</h3>
              </div>
              <div className="divide-y divide-stone-100">
                {rewards.map((r) => (
                  <div key={r.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#1F2937]">{r.studentName}</div>
                      <div className="font-mono text-stone-500">{r.enrollmentNumber}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-[#14532D]">
                        ₹{r.currentCycleSpending} / ₹{settings.rewardSpendingThreshold}
                      </div>
                      <div className="text-stone-500">Lifetime: ₹{r.cumulativeEligibleSpending}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1F2937]">All Vouchers ({filteredVouchers.length})</h3>
                <div className="inline-flex rounded-lg border border-stone-200 bg-[#F8FAF5] p-0.5 text-[11px]">
                  {(['ALL', 'UNLOCKED', 'REDEEMED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVoucherStatusFilter(st)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        voucherStatusFilter === st ? 'bg-[#14532D] text-white' : 'text-stone-600'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st === 'UNLOCKED' ? 'Unlocked' : 'Redeemed'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-stone-100">
                {filteredVouchers.map((v) => (
                  <div key={v.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-mono font-bold text-[#14532D]">{v.voucherCode}</div>
                      <div className="text-stone-500">{v.studentName}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-semibold tabular-nums">₹{v.discountValue}</div>
                      <div className={v.status === 'UNLOCKED' ? 'text-[#16A34A] font-semibold' : 'text-stone-500'}>
                        {v.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PENALTY MANAGEMENT */}
      {activeTab === 'penalties' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-stone-200 bg-white p-5">
            <h3 className="text-base font-bold text-[#1F2937] mb-3">Uncollected Order Penalty Rules</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Collection Time Limit (Mins)
                </label>
                <input
                  type="number"
                  min={5}
                  value={settings.collectionTimeLimitMinutes}
                  onChange={(e) =>
                    setSettings({ ...settings, collectionTimeLimitMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Penalty Fine (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.penaltyAmount}
                  onChange={(e) =>
                    setSettings({ ...settings, penaltyAmount: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-[#1F2937] py-2">
                <input
                  type="checkbox"
                  checked={settings.autoPenaltyEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, autoPenaltyEnabled: e.target.checked })
                  }
                  className="rounded border-stone-300"
                />
                <span>Auto-flag overdue ready orders</span>
              </label>
              <button
                type="submit"
                className="rounded-lg bg-[#14532D] py-2.5 px-4 text-xs font-semibold text-white hover:bg-[#114224]"
              >
                Save Penalty Rules
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1F2937]">Penalty Records ({penalties.length})</h3>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await canteenApi.checkUncollected();
                    showToast('success', `Checked overdue orders (${res.flaggedCount} flagged).`);
                    await loadData();
                  } catch (err) {
                    showToast('error', (err as Error).message);
                  }
                }}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900"
              >
                Scan Overdue Ready Orders Now
              </button>
            </div>

            {penalties.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">No penalty records logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Resolve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {penalties.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs">{p.orderCode}</td>
                        <td className="px-4 py-3 text-xs">
                          <div>{p.studentName}</div>
                          <div className="font-mono text-stone-500">{p.studentEnrollment}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600 max-w-xs">{p.reason}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-red-700 tabular-nums">
                          ₹{p.penaltyAmount}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">{p.status}</td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {p.status === 'UNPAID' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await canteenApi.resolvePenalty(p.id, 'PAID');
                                    showToast('success', 'Penalty marked Paid.');
                                    await loadData();
                                  } catch (err) {
                                    showToast('error', (err as Error).message);
                                  }
                                }}
                                className="text-xs font-semibold text-[#16A34A] hover:underline"
                              >
                                Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await canteenApi.resolvePenalty(p.id, 'WAIVED');
                                    showToast('success', 'Penalty waived.');
                                    await loadData();
                                  } catch (err) {
                                    showToast('error', (err as Error).message);
                                  }
                                }}
                                className="text-xs font-semibold text-stone-600 hover:underline"
                              >
                                Waive
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: ANALYTICS & REPORTS */}
      {activeTab === 'analytics' && summary && (
        <div className="space-y-6">
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#1F2937]">Most Active Students (Spending & Orders)</h3>
              <button
                type="button"
                onClick={() => {
                  exportCsv(
                    'campusbite-student-spending.csv',
                    ['Student Name', 'Enrollment', 'Orders Placed', 'Cumulative Eligible Spending (INR)'],
                    summary.topStudentsSeries.map((s) => [s.name, s.enrollment, s.ordersCount, s.spending])
                  );
                  showToast('success', 'Student spending analytics exported to CSV.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D]/30 bg-[#F8FAF5] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Spending CSV</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Enrollment</th>
                    <th className="px-4 py-3 text-right">Orders Placed</th>
                    <th className="px-4 py-3 text-right">Cumulative Eligible Spending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {summary.topStudentsSeries.map((s) => (
                    <tr key={s.enrollment}>
                      <td className="px-4 py-3 font-medium">{s.name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.enrollment}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{s.ordersCount}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#14532D] tabular-nums">
                        ₹{s.spending.toFixed(0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#14532D]" />
                <h3 className="text-base font-bold text-[#1F2937]">
                  Student Feedback & Quality Ratings ({feedbackList.length})
                </h3>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B] tabular-nums">
                <Star className="h-4 w-4 fill-[#F59E0B]" />
                <span>{feedbackList.length > 0 ? `${avgRating.toFixed(1)} / 5 Average` : 'No ratings yet'}</span>
              </div>
            </div>
            {feedbackList.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">No student feedback submitted yet.</div>
            ) : (
              <div className="divide-y divide-stone-100">
                {feedbackList.map((fb) => (
                  <div key={fb.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[#1F2937]">
                        {fb.studentName}{' '}
                        <span className="font-mono text-xs font-normal text-stone-500">({fb.studentEnrollment})</span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600">{fb.comment}</p>
                      <div className="mt-1 text-[11px] text-stone-400 tabular-nums">
                        {new Date(fb.createdAt).toLocaleDateString('en-IN')}
                        {fb.orderCode ? ` · Order ${fb.orderCode}` : ''}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#F59E0B] shrink-0">
                      {fb.rating} / 5 ★
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD STUDENT MODAL */}
      {newStudentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-bold">Add Student Account</h3>
              <button type="button" onClick={() => setNewStudentOpen(false)}>
                <X className="h-5 w-5 text-stone-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await canteenApi.addStudent(stuForm);
                  setNewStudentOpen(false);
                  setStuForm({
                    enrollmentNumber: '',
                    fullName: '',
                    mobileNumber: '',
                    email: '',
                    department: 'B.Tech CSE (Data Science)',
                    semester: 6,
                    password: 'Student@123',
                  });
                  showToast('success', 'Student account added.');
                  await loadData();
                } catch (err) {
                  showToast('error', (err as Error).message);
                }
              }}
              className="mt-4 space-y-3 text-sm"
            >
              <input
                required
                placeholder="Enrollment Number"
                value={stuForm.enrollmentNumber}
                onChange={(e) => setStuForm({ ...stuForm, enrollmentNumber: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Full Name"
                value={stuForm.fullName}
                onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="10-digit Mobile"
                value={stuForm.mobileNumber}
                onChange={(e) => setStuForm({ ...stuForm, mobileNumber: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                type="email"
                placeholder="College Email"
                value={stuForm.email}
                onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#14532D] py-2.5 text-xs font-semibold text-white"
              >
                Create Student
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ADD STAFF MODAL */}
      {newStaffOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-bold">Add Canteen Staff</h3>
              <button type="button" onClick={() => setNewStaffOpen(false)}>
                <X className="h-5 w-5 text-stone-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await canteenApi.addStaff(staffForm);
                  setNewStaffOpen(false);
                  setStaffForm({
                    username: '',
                    fullName: '',
                    mobileNumber: '',
                    email: '',
                    designation: 'Counter Staff',
                    password: 'Staff@123',
                  });
                  showToast('success', 'Staff account added.');
                  await loadData();
                } catch (err) {
                  showToast('error', (err as Error).message);
                }
              }}
              className="mt-4 space-y-3 text-sm"
            >
              <input
                required
                placeholder="Username"
                value={staffForm.username}
                onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Full Name"
                value={staffForm.fullName}
                onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Mobile Number"
                value={staffForm.mobileNumber}
                onChange={(e) => setStaffForm({ ...staffForm, mobileNumber: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="Designation"
                value={staffForm.designation}
                onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#14532D] py-2.5 text-xs font-semibold text-white"
              >
                Create Staff Account
              </button>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT ORDER MODAL */}
      {inspectOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-base font-bold font-mono">
                {inspectOrder.orderCode} ({inspectOrder.tokenNumber})
              </h3>
              <button type="button" onClick={() => setInspectOrder(null)}>
                <X className="h-5 w-5 text-stone-500" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div>
                <strong>Student:</strong> {inspectOrder.studentName} ({inspectOrder.studentEnrollment})
              </div>
              <div>
                <strong>Status:</strong> {inspectOrder.status.replace(/_/g, ' ')}
              </div>
              <div>
                <strong>Payment:</strong> {inspectOrder.payment?.paymentMethod} ·{' '}
                {inspectOrder.payment?.paymentStatus} ({inspectOrder.payment?.transactionReference})
              </div>
              <div className="pt-2 border-t border-stone-100 space-y-1">
                {inspectOrder.items.map((it) => (
                  <div key={it.id} className="flex justify-between font-mono">
                    <span>
                      {it.quantity}× {it.itemNameSnapshot}
                    </span>
                    <span>₹{it.lineTotal}</span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-stone-100 flex justify-between font-bold text-sm font-mono">
                <span>Final Amount</span>
                <span>₹{inspectOrder.finalAmount}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};
