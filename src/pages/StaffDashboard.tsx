import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  ClipboardList,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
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
  DietType,
  FoodCategory,
  FoodItem,
  OrderRecord,
  OrderStatus,
  PenaltyRecord,
  SystemSettings,
} from '../types/canteen';

type StaffTab = 'orders' | 'menu' | 'inventory' | 'reports';

export const StaffDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<StaffTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [items, setItems] = useState<FoodItem[]>([]);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [penalties, setPenalties] = useState<PenaltyRecord[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [orderFilter, setOrderFilter] = useState<'ACTIVE' | 'COMPLETED' | 'UNCOLLECTED' | 'ALL'>('ACTIVE');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add / Edit Menu Item modal
  const [editingItem, setEditingItem] = useState<Partial<FoodItem> | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});
  const toastTimerRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [ord, menu, cats, pens, sum, sys] = await Promise.all([
        canteenApi.getAllOrders(),
        canteenApi.getMenuItems(),
        canteenApi.getCategories(),
        canteenApi.getAllPenalties(),
        canteenApi.getSummary(),
        canteenApi.getSettings(),
      ]);
      setOrders(ord);
      setItems(menu);
      setCategories(cats);
      setPenalties(pens);
      setSummary(sum);
      setSettings(sys);
    } catch (err) {
      setToast({ type: 'error', text: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 10000);
    return () => clearInterval(timer);
  }, [loadData]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  };

  const handleStatusChange = async (orderId: number, status: OrderStatus) => {
    try {
      await canteenApi.updateOrderStatus(
        orderId,
        status,
        status === 'REJECTED' ? 'Rejected by canteen counter staff' : undefined
      );
      showToast('success', `Order updated to ${status.replace(/_/g, ' ')}.`);
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleCheckOverdue = async () => {
    try {
      const res = await canteenApi.checkUncollected();
      showToast(
        'success',
        res.flaggedCount > 0
          ? `${res.flaggedCount} overdue ready order(s) flagged as Uncollected.`
          : 'No overdue ready orders found.'
      );
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleSaveFoodItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      if (editingItem.id) {
        await canteenApi.updateFoodItem(editingItem.id, editingItem);
        showToast('success', 'Food item updated.');
      } else {
        await canteenApi.createFoodItem(editingItem);
        showToast('success', 'New food item added to menu.');
      }
      setEditingItem(null);
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleStockUpdate = async (itemId: number, currentStock: number) => {
    const raw = stockDrafts[itemId] ?? String(currentStock);
    const val = Number(raw);
    if (Number.isNaN(val) || val < 0) {
      showToast('error', 'Please enter a valid stock quantity (0 or higher).');
      return;
    }
    try {
      await canteenApi.updateInventory(itemId, val);
      showToast('success', 'Inventory stock updated.');
      await loadData();
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const activeOrders = orders.filter((o) =>
    ['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status)
  );
  const readyOrdersCount = orders.filter((o) => o.status === 'READY_FOR_COLLECTION').length;
  const completedOrdersCount = orders.filter((o) => o.status === 'COMPLETED').length;
  const lowStockCount = items.filter((i) => i.stockQuantity <= i.lowStockThreshold).length;

  const displayedOrders = orders.filter((o) => {
    if (orderFilter === 'ACTIVE') {
      return ['ORDER_PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_COLLECTION'].includes(o.status);
    }
    if (orderFilter === 'COMPLETED') {
      return o.status === 'COMPLETED';
    }
    if (orderFilter === 'UNCOLLECTED') {
      return o.status === 'UNCOLLECTED';
    }
    return true;
  });

  const tabs: NavTab[] = [
    { id: 'orders', label: 'Order Queue', icon: <ClipboardList className="h-4 w-4" />, badgeCount: activeOrders.length },
    { id: 'menu', label: 'Menu Management', icon: <Utensils className="h-4 w-4" /> },
    { id: 'inventory', label: 'Inventory', icon: <Package className="h-4 w-4" />, badgeCount: lowStockCount },
    { id: 'reports', label: 'Daily Reports', icon: <BarChart3 className="h-4 w-4" /> },
  ];

  const breadcrumbMap: Record<StaffTab, string> = {
    orders: 'Live Order & Token Management',
    menu: 'Menu & Category Control',
    inventory: 'Stock & Low-Stock Monitor',
    reports: 'Daily Kitchen Summary',
  };

  return (
    <PortalLayout
      portalTitle="Staff Console"
      breadcrumb={breadcrumbMap[activeTab]}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as StaffTab)}
      headerAction={
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-stone-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Sync Queue</span>
        </button>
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

      {/* TAB 1: ORDER QUEUE */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setOrderFilter('ACTIVE')}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                orderFilter === 'ACTIVE'
                  ? 'border-[#14532D] bg-[#F8FAF5] ring-1 ring-[#14532D]'
                  : 'border-stone-200 bg-white hover:border-[#14532D]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Active Kitchen Queue</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
              </div>
              <div className="mt-1 text-xl font-extrabold font-mono text-[#F59E0B] tabular-nums">
                {activeOrders.length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setOrderFilter('COMPLETED')}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                orderFilter === 'COMPLETED'
                  ? 'border-[#16A34A] bg-emerald-50/50 ring-1 ring-[#16A34A]'
                  : 'border-stone-200 bg-white hover:border-[#16A34A]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Completed Today</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
              </div>
              <div className="mt-1 text-xl font-extrabold font-mono text-[#16A34A] tabular-nums">
                {completedOrdersCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setLowStockOnly(true);
                setActiveTab('inventory');
              }}
              className="text-left rounded-xl border border-stone-200 bg-white p-3.5 transition-all hover:border-[#F59E0B] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Low Stock Dishes</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
              </div>
              <div className="mt-1 text-xl font-extrabold font-mono text-[#1F2937] tabular-nums">
                {lowStockCount}{' '}
                <span className="text-[11px] font-normal text-stone-500">
                  ({readyOrdersCount} ready tokens)
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="text-left rounded-xl border border-stone-200 bg-white p-3.5 transition-all hover:border-[#14532D] hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Daily Sales</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-stone-400" />
              </div>
              <div className="mt-1 text-xl font-extrabold font-mono text-[#14532D] tabular-nums">
                ₹{(summary?.totalRevenue ?? 0).toFixed(0)}
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-white border border-stone-200 p-1">
              {(
                [
                  { id: 'ACTIVE', label: `Active (${activeOrders.length})` },
                  { id: 'COMPLETED', label: `Completed (${completedOrdersCount})` },
                  { id: 'UNCOLLECTED', label: 'Uncollected' },
                  { id: 'ALL', label: `All (${orders.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    orderFilter === f.id ? 'bg-[#14532D] text-white' : 'text-stone-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCheckOverdue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>
                Check Overdue Uncollected (&gt;{settings?.collectionTimeLimitMinutes ?? 20}m)
              </span>
            </button>
          </div>

          {displayedOrders.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
              No orders in this view.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedOrders.map((order) => (
                <div key={order.id} className="rounded-xl border border-stone-200 bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-100">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg font-extrabold font-mono text-[#14532D] tabular-nums">
                            {order.tokenNumber}
                          </span>
                          <span className="text-xs font-mono text-stone-500">{order.orderCode}</span>
                        </div>
                        <div className="mt-1 text-xs text-stone-600">
                          {order.studentName} · <span className="font-mono">{order.studentEnrollment}</span> ·{' '}
                          <span className="font-mono tabular-nums">{order.studentMobile}</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-base font-bold font-mono text-[#1F2937] tabular-nums">
                          ₹{order.finalAmount.toFixed(0)}
                        </div>
                        <div className="text-[11px] font-semibold text-[#14532D]">
                          {order.status.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>

                    <ul className="my-3 space-y-1.5 text-sm text-[#1F2937]">
                      {order.items.map((it) => (
                        <li key={it.id} className="flex justify-between text-xs">
                          <span>
                            <strong className="font-mono tabular-nums">{it.quantity}×</strong> {it.itemNameSnapshot}
                          </span>
                          <span className="font-mono text-stone-500 tabular-nums">₹{it.lineTotal}</span>
                        </li>
                      ))}
                    </ul>

                    {order.specialInstructions && (
                      <div className="mb-3 rounded-lg bg-[#F8FAF5] px-3 py-2 text-xs text-stone-600">
                        Note: {order.specialInstructions}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-stone-500 tabular-nums">
                      {order.payment?.paymentMethod === 'ONLINE_DEMO' ? 'Online Demo' : 'Cash'} ({order.payment?.paymentStatus})
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {order.status === 'ORDER_PLACED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(order.id, 'ACCEPTED')}
                            className="rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#114224]"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(order.id, 'REJECTED')}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {order.status === 'ACCEPTED' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(order.id, 'PREPARING')}
                          className="rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#114224]"
                        >
                          Start Preparing
                        </button>
                      )}
                      {order.status === 'PREPARING' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(order.id, 'READY_FOR_COLLECTION')}
                          className="rounded-lg bg-[#F59E0B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                        >
                          Mark Ready for Collection
                        </button>
                      )}
                      {order.status === 'READY_FOR_COLLECTION' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(order.id, 'COMPLETED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-600"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Mark Collected</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(order.id, 'UNCOLLECTED')}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Flag Uncollected
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MENU MANAGEMENT */}
      {activeTab === 'menu' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                try {
                  await canteenApi.createCategory(newCatName, '');
                  setNewCatName('');
                  showToast('success', 'Category added.');
                  await loadData();
                } catch (err) {
                  showToast('error', (err as Error).message);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name..."
                className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-stone-50"
              >
                Add Category
              </button>
            </form>

            <button
              type="button"
              onClick={() =>
                setEditingItem({
                  categoryId: categories[0]?.id ?? 1,
                  name: '',
                  description: '',
                  price: 60,
                  dietType: 'VEG',
                  imageUrl: '',
                  prepTimeMinutes: 10,
                  available: true,
                  stockQuantity: 25,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#114224]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Food Item</span>
            </button>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Diet</th>
                    <th className="px-4 py-3 text-right">Price (₹)</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F8FAF5]/60">
                      <td className="px-4 py-3 font-semibold text-[#1F2937]">{item.name}</td>
                      <td className="px-4 py-3 text-xs text-stone-600">{item.categoryName}</td>
                      <td className="px-4 py-3 text-xs">{item.dietType}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        ₹{item.price}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const nextAvail = !item.available;
                              const payload: Partial<FoodItem> = { available: nextAvail };
                              if (nextAvail && item.stockQuantity <= 0) {
                                payload.stockQuantity = 15;
                              }
                              await canteenApi.updateFoodItem(item.id, payload);
                              showToast(
                                'success',
                                `${item.name} marked ${nextAvail ? 'Available' : 'Unavailable'}.`
                              );
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className={`font-semibold ${item.available ? 'text-[#16A34A]' : 'text-red-600'}`}
                        >
                          {item.available ? 'Available' : 'Unavailable'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingItem(item)}
                          className="text-xs font-semibold text-[#14532D] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await canteenApi.deleteFoodItem(item.id);
                              showToast('success', `${item.name} removed from menu.`);
                              await loadData();
                            } catch (err) {
                              showToast('error', (err as Error).message);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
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

      {/* TAB 3: INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#1F2937]">Live Canteen Stock & Low-Stock Alerts</h3>
              <p className="text-xs text-stone-500">
                Stock automatically deducts when orders are marked Collected.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                lowStockOnly
                  ? 'border-[#F59E0B] bg-amber-50 text-amber-900'
                  : 'border-stone-200 bg-[#F8FAF5] text-[#F59E0B] hover:border-[#F59E0B]'
              }`}
            >
              {lowStockOnly
                ? `Showing Low Stock (${lowStockCount}) · Show All`
                : `${lowStockCount} Low / Out-of-Stock Items (Filter)`}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAF5] text-xs font-semibold text-stone-600 border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Current Stock</th>
                  <th className="px-4 py-3 text-right">Update Quantity</th>
                  <th className="px-4 py-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {items
                  .filter((i) => !lowStockOnly || i.stockQuantity <= i.lowStockThreshold)
                  .map((item) => {
                  const isOut = item.stockQuantity === 0;
                  const isLow = item.stockQuantity > 0 && item.stockQuantity <= item.lowStockThreshold;
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-medium text-[#1F2937]">{item.name}</td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span className={isOut ? 'text-red-700' : isLow ? 'text-amber-700' : 'text-[#16A34A]'}>
                          {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {item.stockQuantity} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={stockDrafts[item.id] ?? item.stockQuantity}
                          onChange={(e) =>
                            setStockDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleStockUpdate(item.id, item.stockQuantity)}
                          className="rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#114224]"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: STAFF DAILY REPORTS */}
      {activeTab === 'reports' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              {
                label: 'Total Orders',
                val: summary.totalOrders,
                accent: 'text-[#1F2937]',
                onClick: () => {
                  setOrderFilter('ALL');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Pending Queue',
                val: summary.pendingOrders,
                accent: 'text-[#F59E0B]',
                onClick: () => {
                  setOrderFilter('ACTIVE');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Completed Orders',
                val: summary.completedOrders,
                accent: 'text-[#16A34A]',
                onClick: () => {
                  setOrderFilter('COMPLETED');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Cancelled / Uncollected',
                val: summary.cancelledOrRejectedOrders + summary.uncollectedOrders,
                accent: 'text-red-700',
                onClick: () => {
                  setOrderFilter('UNCOLLECTED');
                  setActiveTab('orders');
                },
              },
              {
                label: 'Sales Revenue',
                val: `₹${summary.totalRevenue.toFixed(0)}`,
                accent: 'text-[#14532D]',
                onClick: () => {
                  setOrderFilter('COMPLETED');
                  setActiveTab('orders');
                },
              },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="group text-left rounded-xl border border-stone-200 bg-white p-4 transition-all hover:border-[#14532D] hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-stone-500">{card.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-stone-300 group-hover:text-[#14532D]" />
                </div>
                <div className={`mt-1 text-2xl font-extrabold font-mono tabular-nums ${card.accent}`}>
                  {card.val}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h3 className="text-sm font-bold text-[#1F2937] mb-4">Daily Sales Summary (₹)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.dailyRevenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#14532D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h3 className="text-sm font-bold text-[#1F2937] mb-4">Uncollected Penalties Log ({penalties.length})</h3>
              {penalties.length === 0 ? (
                <p className="text-sm text-stone-500 py-8 text-center">No uncollected order penalties logged.</p>
              ) : (
                <div className="space-y-2.5">
                  {penalties.slice(0, 6).map((p) => (
                    <div key={p.id} className="rounded-lg border border-stone-200 p-3 text-xs flex justify-between">
                      <div>
                        <div className="font-semibold text-[#1F2937]">
                          {p.studentName} ({p.studentEnrollment})
                        </div>
                        <div className="text-stone-500 font-mono">{p.orderCode}</div>
                      </div>
                      <div className="text-right font-mono font-bold text-red-700">
                        ₹{p.penaltyAmount} · {p.status}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT FOOD ITEM MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="text-lg font-bold text-[#1F2937]">
                {editingItem.id ? 'Edit Food Item' : 'Add New Food Item'}
              </h3>
              <button type="button" onClick={() => setEditingItem(null)}>
                <X className="h-5 w-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleSaveFoodItem} className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Item Name</label>
                <input
                  required
                  value={editingItem.name || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
                  <select
                    value={editingItem.categoryId || categories[0]?.id}
                    onChange={(e) => setEditingItem({ ...editingItem, categoryId: Number(e.target.value) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Diet Type</label>
                  <select
                    value={editingItem.dietType || 'VEG'}
                    onChange={(e) => setEditingItem({ ...editingItem, dietType: e.target.value as DietType })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="VEG">VEG</option>
                    <option value="NON_VEG">NON_VEG</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Price (₹)</label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={editingItem.price || 50}
                    onChange={(e) => setEditingItem({ ...editingItem, price: Number(e.target.value) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Stock Quantity</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={editingItem.stockQuantity ?? 25}
                    onChange={(e) => setEditingItem({ ...editingItem, stockQuantity: Number(e.target.value) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingItem.description || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Image Path / URL (Optional)
                </label>
                <input
                  value={editingItem.imageUrl || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, imageUrl: e.target.value })}
                  placeholder="/src/assets/images/... or leave blank for icon card"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-mono"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#1F2937]">
                <input
                  type="checkbox"
                  checked={editingItem.available !== false}
                  onChange={(e) => setEditingItem({ ...editingItem, available: e.target.checked })}
                  className="rounded border-stone-300"
                />
                <span>Available for student ordering</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#114224]"
                >
                  Save Food Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};
