import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Download,
  Edit3,
  LayoutDashboard,
  Package,
  Plus,
  Printer,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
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
import { BrandLogo } from '../../components/BrandLogo';
import { useStore } from '../../context/StoreContext';
import { apiFetch, fileToCompactDataUrl } from '../../lib/api';
import { STATUS_BADGE, formatDateTime, formatINR } from '../../lib/constants';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminMember,
  type AdminPermission,
  type Banner,
  type Coupon,
  type DeliveryExecutive,
  type InventoryLog,
  type Order,
  type OrderStatus,
  type Product,
  type StoreSettings,
  type UserProfile,
} from '../../types';

type AdminTab = 'overview' | 'products' | 'orders' | 'customers' | 'delivery' | 'business' | 'reports' | 'admins';

interface OverviewData {
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    todaysOrders: number;
    totalCustomers: number;
    activeRiders: number;
    totalRiders: number;
    pendingOrders: number;
    cancelledOrders: number;
    lowStockCount: number;
  };
  salesChart: { date: string; revenue: number; orders: number }[];
  categoryBreakdown: { category: string; revenue: number }[];
  bestSellers: { productId: string; name: string; units: number; revenue: number; imageUrl: string }[];
  lowStockProducts: Product[];
  recentOrders: Order[];
}

interface ReportData {
  summary: {
    dailySales: number;
    weeklySales: number;
    monthlySales: number;
    totalGstCollected: number;
    totalDiscounts: number;
    onlineRevenue: number;
    codRevenue: number;
  };
  inventoryReport: { id: string; name: string; sku: string; categoryName: string; stock: number; lowStockThreshold: number; price: number; value: number }[];
  deliveryReport: DeliveryExecutive[];
  inventoryLogs: InventoryLog[];
}

const EMPTY_PROD_FORM = {
  id: '',
  name: '',
  categoryId: 'fruits-vegetables',
  categoryName: 'Fruits & Vegetables',
  unit: '500 g',
  description: '',
  mrp: 100,
  price: 80,
  gstPercent: 0,
  stock: 25,
  lowStockThreshold: 10,
  imageUrl: '/images/prod-tomato.jpg',
  isAvailable: true,
  isBestSeller: false,
  isRecommended: true,
  isSpecialOffer: false,
  sku: '',
};

export function AdminDashboard() {
  const { user, profile, isSuperAdmin, hasPermission, authLoading, openAuthModal, categories, refreshCatalog, toast } = useStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<(UserProfile & { orderCount: number; totalSpent: number })[]>([]);
  const [executives, setExecutives] = useState<DeliveryExecutive[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [settingsForm, setSettingsForm] = useState<Partial<StoreSettings>>({});
  const [reports, setReports] = useState<ReportData | null>(null);
  const [superAdminInfo, setSuperAdminInfo] = useState<AdminMember | null>(null);
  const [subAdmins, setSubAdmins] = useState<AdminMember[]>([]);

  const [prodModal, setProdModal] = useState(false);
  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [newExec, setNewExec] = useState({ name: '', email: '', phone: '', vehicleType: 'Electric Scooter', vehicleNumber: 'AS-07-' });
  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', description: '', discountType: 'flat', discountValue: 50, minOrderValue: 299, maxDiscount: 100 });
  const [newBanner, setNewBanner] = useState({ title: '', subtitle: '', ctaText: 'Shop Now', ctaLink: '/category/all', badge: 'SPECIAL OFFER', imageUrl: '/images/banner-fresh-veg.jpg' });
  const [newCatName, setNewCatName] = useState('');
  const [newSubAdmin, setNewSubAdmin] = useState<{ name: string; email: string; permissions: AdminPermission[] }>({
    name: '',
    email: '',
    permissions: ['overview', 'orders', 'products'],
  });

  const isAdmin = profile?.role === 'admin' || isSuperAdmin;

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; visible: boolean }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, visible: hasPermission('overview') },
    { id: 'products', label: 'Products & Stock', icon: Package, visible: hasPermission('products') },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, visible: hasPermission('orders') },
    { id: 'customers', label: 'Customers', icon: Users, visible: hasPermission('customers') },
    { id: 'delivery', label: 'Delivery Fleet', icon: Truck, visible: hasPermission('delivery') },
    { id: 'business', label: 'Business Settings', icon: Settings, visible: hasPermission('business') },
    { id: 'reports', label: 'Reports & GST', icon: BarChart3, visible: hasPermission('reports') },
    { id: 'admins', label: 'Admins & Roles', icon: ShieldCheck, visible: isSuperAdmin },
  ];

  const visibleTabs = navItems.filter((n) => n.visible);

  useEffect(() => {
    if (isAdmin && visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === tab)) {
      setTab(visibleTabs[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isSuperAdmin, profile?.permissions]);

  const loadTabData = useCallback(async (target: AdminTab) => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      if (target === 'overview' && hasPermission('overview')) {
        const res = await apiFetch<OverviewData>('/api/admin/overview', {}, true);
        setOverview(res);
      } else if (target === 'products' && hasPermission('products')) {
        const res = await apiFetch<{ products: Product[] }>('/api/admin/products', {}, true);
        setAdminProducts(res.products);
      } else if (target === 'orders' && hasPermission('orders')) {
        const [ordRes, execRes] = await Promise.all([
          apiFetch<{ orders: Order[] }>('/api/admin/orders', {}, true),
          apiFetch<{ executives: DeliveryExecutive[] }>('/api/admin/delivery-executives', {}, true),
        ]);
        setOrders(ordRes.orders);
        setExecutives(execRes.executives);
      } else if (target === 'customers' && hasPermission('customers')) {
        const res = await apiFetch<{ customers: (UserProfile & { orderCount: number; totalSpent: number })[] }>('/api/admin/customers', {}, true);
        setCustomers(res.customers);
      } else if (target === 'delivery' && hasPermission('delivery')) {
        const res = await apiFetch<{ executives: DeliveryExecutive[] }>('/api/admin/delivery-executives', {}, true);
        setExecutives(res.executives);
      } else if (target === 'business' && hasPermission('business')) {
        const [cRes, bRes, catRes] = await Promise.all([
          apiFetch<{ coupons: Coupon[] }>('/api/admin/coupons', {}, true),
          apiFetch<{ banners: Banner[] }>('/api/admin/banners', {}, true),
          apiFetch<{ storeSettings: StoreSettings }>('/api/catalog'),
        ]);
        setCoupons(cRes.coupons);
        setBanners(bRes.banners);
        setSettingsForm(catRes.storeSettings);
      } else if (target === 'reports' && hasPermission('reports')) {
        const res = await apiFetch<ReportData>('/api/admin/reports', {}, true);
        setReports(res);
      } else if (target === 'admins' && isSuperAdmin) {
        const res = await apiFetch<{ superAdmin: AdminMember; subAdmins: AdminMember[] }>('/api/admin/admins', {}, true);
        setSuperAdminInfo(res.superAdmin);
        setSubAdmins(res.subAdmins);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load admin data', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isSuperAdmin, hasPermission, toast]);

  useEffect(() => {
    loadTabData(tab);
  }, [tab, loadTabData]);

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="skeleton h-20 w-64 rounded-2xl" /></div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F9F7] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-lg border border-[#E4E9E6] text-center">
          <div className="flex justify-center mb-4"><BrandLogo size="lg" /></div>
          <h1 className="font-display text-2xl font-extrabold text-[#202020]">Admin Console</h1>
          <p className="mt-2 text-sm text-[#5C635F]">Sign in with your Super Admin or authorized Sub-Admin Google account.</p>
          <button onClick={openAuthModal} className="mt-6 w-full rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white hover:bg-[#087333]">
            Sign in with Google
          </button>
          <Link to="/" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#5C635F] hover:text-[#159447]">
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F7F9F7] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-lg border border-[#E4E9E6] text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-[#D97706] mb-3" />
          <h1 className="font-display text-xl font-extrabold text-[#202020]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#5C635F]">
            Signed in as <span className="font-bold">{profile?.email}</span> ({profile?.role}). Ask the Super Admin to grant you admin access.
          </p>
          <Link to="/" className="mt-6 inline-block rounded-2xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
            Back to Customer Store
          </Link>
        </div>
      </div>
    );
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cat = categories.find((c) => c.id === prodForm.categoryId);
      const payload = {
        ...prodForm,
        categoryName: cat?.name || prodForm.categoryName,
        mrp: Number(prodForm.mrp),
        price: Number(prodForm.price),
        gstPercent: Number(prodForm.gstPercent),
        stock: Number(prodForm.stock),
        lowStockThreshold: Number(prodForm.lowStockThreshold),
      };
      if (prodForm.id) {
        await apiFetch(`/api/admin/products/${prodForm.id}`, { method: 'PATCH', body: JSON.stringify(payload) }, true);
        toast('Product updated!');
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) }, true);
        toast('Product added!');
      }
      setProdModal(false);
      await loadTabData('products');
      refreshCatalog();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save product', 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm('Delete this product from the store?')) return;
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' }, true);
      toast('Product deleted', 'info');
      loadTabData('products');
      refreshCatalog();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleRemoveExecutive = async (ex: DeliveryExecutive) => {
    if (!window.confirm(`Remove delivery partner "${ex.name}" (${ex.email}) from the fleet? Any assigned pending orders will return to unassigned queue.`)) return;
    try {
      await apiFetch(`/api/admin/delivery-executives/${ex.id}`, { method: 'DELETE' }, true);
      toast(`${ex.name} removed from delivery fleet`, 'info');
      loadTabData('delivery');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not remove partner', 'error');
    }
  };

  const handleToggleExecutiveStatus = async (ex: DeliveryExecutive) => {
    const next = ex.status === 'active' ? 'inactive' : 'active';
    try {
      await apiFetch(`/api/admin/delivery-executives/${ex.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }, true);
      toast(`${ex.name} marked ${next}`);
      loadTabData('delivery');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleImageUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await fileToCompactDataUrl(file, 420, 0.78);
      setProdForm((f) => ({ ...f, imageUrl: dataUrl }));
      toast('Image uploaded & compressed');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Image upload failed', 'error');
    }
  };

  const handleUpdateOrder = async (orderId: string, body: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}`, { method: 'PATCH', body: JSON.stringify(body) }, true);
      toast('Order updated');
      loadTabData('orders');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleToggleSubAdminPerm = async (sa: AdminMember, perm: AdminPermission) => {
    const exists = sa.permissions.includes(perm);
    const next = exists ? sa.permissions.filter((p) => p !== perm) : [...sa.permissions, perm];
    if (next.length === 0) {
      toast('Keep at least one permission (or remove the admin).', 'error');
      return;
    }
    try {
      await apiFetch(`/api/admin/admins/${sa.id}`, { method: 'PATCH', body: JSON.stringify({ permissions: next }) }, true);
      toast(`Updated permissions for ${sa.name}`);
      loadTabData('admins');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleExportCsv = () => {
    if (!reports) return;
    const rows = [
      ['SKU', 'Product', 'Category', 'Stock', 'Unit Price (INR)', 'Inventory Value (INR)'],
      ...reports.inventoryReport.map((r) => [r.sku, `"${r.name}"`, `"${r.categoryName}"`, r.stock, r.price, r.value]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ghartak-inventory-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV report downloaded');
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-[#087333] text-white shrink-0 flex flex-col no-print">
        <div className="p-5 border-b border-white/10">
          <BrandLogo size="sm" dark to="/admin" />
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FFD600]">
            <ShieldCheck className="h-3 w-3" /> {isSuperAdmin ? 'SUPER ADMIN' : 'SUB-ADMIN'}
          </div>
        </div>
        <nav className="flex lg:flex-col overflow-x-auto no-scrollbar gap-1 p-3">
          {visibleTabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                  active ? 'bg-[#FFD600] text-[#202020] shadow-xs' : 'text-[#D7F0E0] hover:bg-white/10 hover:text-white'
                }`}
              >
                <item.icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="mt-auto hidden lg:flex flex-col gap-2 border-t border-white/10 p-4 text-xs">
          <Link to="/" className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 font-bold hover:bg-white/20">
            <Store className="h-4 w-4 text-[#FFD600]" /> Customer Storefront
          </Link>
          <Link to="/delivery" className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 font-bold hover:bg-white/20">
            <Truck className="h-4 w-4 text-[#FFD600]" /> Delivery Partner App
          </Link>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#202020]">
              {visibleTabs.find((n) => n.id === tab)?.label || 'Admin Panel'}
            </h1>
            <p className="text-xs text-[#5C635F]">
              GHARTAK Pathali Pahar – Harmoti Ops · {profile?.displayName} ({profile?.email})
            </p>
          </div>
          <div className="flex gap-2">
            {tab === 'products' && (
              <button
                type="button"
                onClick={() => {
                  setProdForm(EMPTY_PROD_FORM);
                  setProdModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#159447] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#087333]"
              >
                <Plus className="h-4 w-4" /> Add Product
              </button>
            )}
            {tab === 'reports' && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD600] px-4 py-2 text-xs font-extrabold text-[#202020]"
              >
                <Download className="h-4 w-4" /> Export Inventory CSV
              </button>
            )}
            <Link to="/" className="lg:hidden rounded-xl border border-[#E4E9E6] bg-white px-3 py-2 text-xs font-bold text-[#202020]">
              Storefront
            </Link>
          </div>
        </header>

        {loading && <div className="skeleton h-64 rounded-3xl" />}

        {/* OVERVIEW */}
        {!loading && tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Revenue', val: formatINR(overview.kpis.totalRevenue), accent: 'bg-[#EAF6EF] text-[#087333]' },
                { label: 'Total Orders', val: String(overview.kpis.totalOrders), accent: 'bg-[#FFF6BF] text-[#6A5200]' },
                { label: "Today's Orders", val: String(overview.kpis.todaysOrders), accent: 'bg-[#E5F2FF] text-[#0B4F9A]' },
                { label: 'Total Customers', val: String(overview.kpis.totalCustomers), accent: 'bg-[#F3E8FF] text-[#6B21A8]' },
                { label: 'Active Riders', val: `${overview.kpis.activeRiders}/${overview.kpis.totalRiders}`, accent: 'bg-[#EAF6EF] text-[#087333]' },
                { label: 'Pending Orders', val: String(overview.kpis.pendingOrders), accent: 'bg-[#FEF3C7] text-[#92400E]' },
                { label: 'Cancelled Orders', val: String(overview.kpis.cancelledOrders), accent: 'bg-[#FEE2E2] text-[#991B1B]' },
                { label: 'Low-Stock Alerts', val: String(overview.kpis.lowStockCount), accent: 'bg-[#FFEDD5] text-[#9A3412]' },
              ].map((k) => (
                <div key={k.label} className="rounded-2xl border border-[#E4E9E6] bg-white p-4">
                  <div className="text-xs font-semibold text-[#5C635F]">{k.label}</div>
                  <div className={`mt-2 inline-block rounded-xl px-2.5 py-1 font-display text-xl font-extrabold ${k.accent}`}>
                    {k.val}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
                <h2 className="font-display text-base font-extrabold text-[#202020] mb-4">7-Day Sales Revenue (₹)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={overview.salesChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E9E6" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => formatINR(v)} />
                      <Area type="monotone" dataKey="revenue" stroke="#159447" strokeWidth={2.5} fill="#EAF6EF" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
                <h2 className="font-display text-base font-extrabold text-[#202020] mb-4">Revenue by Category</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.categoryBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E9E6" />
                      <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => formatINR(v)} />
                      <Bar dataKey="revenue" fill="#FFD600" stroke="#087333" strokeWidth={1} radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
                <h2 className="font-display text-base font-extrabold text-[#202020] mb-3">Best-Selling Products</h2>
                <div className="space-y-3">
                  {overview.bestSellers.map((bs) => (
                    <div key={bs.productId} className="flex items-center justify-between gap-3 rounded-xl bg-[#F7F9F7] p-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={bs.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover bg-white" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-[#202020]">{bs.name}</div>
                          <div className="text-[11px] text-[#5C635F]">{bs.units} units sold</div>
                        </div>
                      </div>
                      <span className="font-display text-sm font-extrabold text-[#087333]">{formatINR(bs.revenue)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
                <h2 className="font-display text-base font-extrabold text-[#202020] mb-3">Low-Stock Alerts</h2>
                {overview.lowStockProducts.length === 0 ? (
                  <p className="text-xs text-[#5C635F]">All SKUs are well stocked.</p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.lowStockProducts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#9A3412]">{p.name}</div>
                          <div className="text-[10px] text-[#C2410C]">SKU {p.sku} · Threshold {p.lowStockThreshold}</div>
                        </div>
                        <span className="rounded-lg bg-[#9A3412] px-2 py-0.5 text-[11px] font-extrabold text-white">
                          {p.stock} left
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PRODUCTS */}
        {!loading && tab === 'products' && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-[#E4E9E6] bg-white p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#5C635F]">Quick Add Category:</span>
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="e.g. Organic Honey" className="rounded-xl border border-[#E4E9E6] px-3 py-1.5 text-xs outline-none focus:border-[#159447]" />
              <button
                type="button"
                onClick={async () => {
                  if (!newCatName.trim()) return;
                  await apiFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: newCatName }) }, true);
                  setNewCatName('');
                  toast('Category added');
                  refreshCatalog();
                }}
                className="rounded-xl bg-[#FFD600] px-3.5 py-1.5 text-xs font-extrabold text-[#202020]"
              >
                + Add
              </button>
            </div>

            <div className="overflow-x-auto rounded-3xl border border-[#E4E9E6] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F9F7] text-[#5C635F] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">MRP / Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F4F2]">
                  {adminProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F9FBFA]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img src={p.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover bg-[#F7F9F7]" />
                          <div>
                            <div className="font-bold text-[#202020]">{p.name}</div>
                            <div className="text-[11px] text-[#5C635F]">{p.unit} · {p.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#5C635F]">{p.categoryName}</td>
                      <td className="px-4 py-3">
                        <span className="font-extrabold text-[#087333]">{formatINR(p.price)}</span>
                        <span className="ml-1 text-[#9CA3AF] line-through">{formatINR(p.mrp)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-lg px-2 py-0.5 font-bold ${p.stock <= (p.lowStockThreshold || 10) ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#EAF6EF] text-[#087333]'}`}>
                          {p.stock}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/products/${p.id}`, { method: 'PATCH', body: JSON.stringify({ isAvailable: !p.isAvailable }) }, true);
                            loadTabData('products');
                            refreshCatalog();
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${p.isAvailable ? 'bg-[#159447] text-white' : 'bg-[#E5E7EB] text-[#4B5563]'}`}
                        >
                          {p.isAvailable ? 'Live' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setProdForm({
                              id: p.id,
                              name: p.name,
                              categoryId: p.categoryId,
                              categoryName: p.categoryName,
                              unit: p.unit,
                              description: p.description,
                              mrp: p.mrp,
                              price: p.price,
                              gstPercent: p.gstPercent || 0,
                              stock: p.stock,
                              lowStockThreshold: p.lowStockThreshold || 10,
                              imageUrl: p.imageUrl,
                              isAvailable: p.isAvailable,
                              isBestSeller: p.isBestSeller,
                              isRecommended: p.isRecommended,
                              isSpecialOffer: p.isSpecialOffer,
                              sku: p.sku,
                            });
                            setProdModal(true);
                          }}
                          className="rounded-lg bg-[#EAF6EF] p-1.5 text-[#087333] hover:bg-[#159447] hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDeleteProduct(p.id)} className="rounded-lg bg-[#FEF2F2] p-1.5 text-[#991B1B] hover:bg-[#DC2626] hover:text-white">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {!loading && tab === 'orders' && (
          <div className="overflow-x-auto rounded-3xl border border-[#E4E9E6] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F9F7] text-[#5C635F] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Total / Pay</th>
                  <th className="px-4 py-3">Assign Rider</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F4F2]">
                {orders.map((ord) => {
                  const badge = STATUS_BADGE[ord.status] || STATUS_BADGE.placed;
                  return (
                    <tr key={ord.id} className="hover:bg-[#F9FBFA]">
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-[#202020]">{ord.orderNumber}</div>
                        <div className="text-[10px] text-[#5C635F]">{formatDateTime(ord.createdAt)}</div>
                        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#202020]">{ord.customerName}</div>
                        <div className="text-[11px] text-[#5C635F]">{ord.addressSnapshot.area} · {ord.customerPhone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-[#087333]">{formatINR(ord.totalAmount)}</div>
                        <div className="text-[10px] uppercase text-[#5C635F]">{ord.paymentMethod} · {ord.paymentStatus}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={ord.deliveryExecutiveId || ''}
                          onChange={(e) => e.target.value && handleUpdateOrder(ord.id, { deliveryExecutiveId: e.target.value })}
                          className="rounded-xl border border-[#E4E9E6] bg-white px-2.5 py-1.5 text-[11px] font-semibold outline-none"
                        >
                          <option value="">Unassigned</option>
                          {executives.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name} {ex.isOnline ? '(Online)' : '(Offline)'}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={ord.status}
                          onChange={(e) => handleUpdateOrder(ord.id, { status: e.target.value as OrderStatus })}
                          className="rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-2.5 py-1.5 text-[11px] font-bold outline-none"
                        >
                          {['placed', 'confirmed', 'preparing', 'rider_assigned', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'].map((st) => (
                            <option key={st} value={st}>{STATUS_BADGE[st as OrderStatus].label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => setInvoiceOrder(ord)} className="rounded-lg bg-[#FFF6BF] px-2.5 py-1.5 text-[11px] font-bold text-[#6A5200]">
                          <Printer className="inline h-3.5 w-3.5 mr-1" /> Invoice
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* CUSTOMERS */}
        {!loading && tab === 'customers' && (
          <div className="overflow-x-auto rounded-3xl border border-[#E4E9E6] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F9F7] text-[#5C635F] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Total Spent</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F4F2]">
                {customers.map((c) => (
                  <tr key={c.uid}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#202020]">{c.displayName}</div>
                      <div className="text-[11px] text-[#5C635F]">{c.email} · {c.phone || '—'}</div>
                    </td>
                    <td className="px-4 py-3 uppercase text-[10px] font-bold text-[#087333]">{c.role}</td>
                    <td className="px-4 py-3 font-bold">{c.orderCount}</td>
                    <td className="px-4 py-3 font-extrabold text-[#087333]">{formatINR(c.totalSpent)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={c.role === 'admin'}
                        onClick={async () => {
                          await apiFetch(`/api/admin/customers/${c.uid}`, { method: 'PATCH', body: JSON.stringify({ status: c.status === 'active' ? 'blocked' : 'active' }) }, true);
                          loadTabData('customers');
                        }}
                        className={`rounded-full px-3 py-1 text-[10px] font-bold ${c.status === 'active' ? 'bg-[#EAF6EF] text-[#087333]' : 'bg-[#FEE2E2] text-[#991B1B]'}`}
                      >
                        {c.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* DELIVERY FLEET — WITH REMOVE & ACTIVATE/DEACTIVATE! */}
        {!loading && tab === 'delivery' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/delivery-executives', { method: 'POST', body: JSON.stringify(newExec) }, true);
                  setNewExec({ name: '', email: '', phone: '', vehicleType: 'Electric Scooter', vehicleNumber: 'AS-07-' });
                  toast('Delivery partner added!');
                  loadTabData('delivery');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Failed', 'error');
                }
              }}
              className="rounded-3xl border border-[#E4E9E6] bg-white p-5 grid gap-3 sm:grid-cols-6 items-end"
            >
              <input required value={newExec.name} onChange={(e) => setNewExec((x) => ({ ...x, name: e.target.value }))} placeholder="Rider Name" className="rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs" />
              <input required type="email" value={newExec.email} onChange={(e) => setNewExec((x) => ({ ...x, email: e.target.value }))} placeholder="Google Email" className="rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs" />
              <input required value={newExec.phone} onChange={(e) => setNewExec((x) => ({ ...x, phone: e.target.value }))} placeholder="Phone" className="rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs" />
              <input value={newExec.vehicleType} onChange={(e) => setNewExec((x) => ({ ...x, vehicleType: e.target.value }))} placeholder="Vehicle" className="rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs" />
              <input value={newExec.vehicleNumber} onChange={(e) => setNewExec((x) => ({ ...x, vehicleNumber: e.target.value }))} placeholder="AS-07-XX-0000" className="rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs" />
              <button type="submit" className="rounded-xl bg-[#159447] py-2 text-xs font-extrabold text-white">+ Add Partner</button>
            </form>

            <div className="grid gap-4 md:grid-cols-3">
              {executives.map((ex) => (
                <div key={ex.id} className="rounded-3xl border border-[#E4E9E6] bg-white p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display text-base font-extrabold text-[#202020] truncate">{ex.name}</div>
                      <div className="text-[11px] text-[#5C635F] truncate">{ex.email}</div>
                      <div className="text-[11px] text-[#087333] font-semibold">{ex.phone}</div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ex.isOnline ? 'bg-[#EAF6EF] text-[#087333]' : 'bg-[#F3F4F6] text-[#6B7280]'}`}>
                      {ex.isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <div className="text-xs text-[#5C635F]">{ex.vehicleType} · {ex.vehicleNumber}</div>
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F7F9F7] p-3 text-center text-xs">
                    <div><div className="font-extrabold text-[#202020]">{ex.completedDeliveries}</div><div className="text-[10px] text-[#5C635F]">Done</div></div>
                    <div><div className="font-extrabold text-[#087333]">{formatINR(ex.todayEarnings)}</div><div className="text-[10px] text-[#5C635F]">Today</div></div>
                    <div><div className="font-extrabold text-[#6A5200]">★ {ex.rating}</div><div className="text-[10px] text-[#5C635F]">Rating</div></div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F1F4F2]">
                    <button
                      type="button"
                      onClick={() => handleToggleExecutiveStatus(ex)}
                      className={`flex-1 rounded-xl py-1.5 text-[11px] font-extrabold transition ${
                        ex.status === 'active'
                          ? 'bg-[#EAF6EF] text-[#087333] hover:bg-[#D4EEDF]'
                          : 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                      }`}
                    >
                      {ex.status === 'active' ? 'Active (Pause)' : 'Inactive (Enable)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveExecutive(ex)}
                      aria-label={`Remove ${ex.name}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-extrabold text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ADMINS & PERMISSIONS (SUPER ADMIN ONLY) */}
        {!loading && tab === 'admins' && isSuperAdmin && (
          <div className="space-y-6">
            {/* Super Admin Card */}
            {superAdminInfo && (
              <div className="rounded-3xl border-2 border-[#FFD600] bg-[#FFFCE6] p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#087333] text-[#FFD600]">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="font-display text-base font-extrabold text-[#202020]">{superAdminInfo.name}</div>
                    <div className="text-xs font-semibold text-[#5C635F]">{superAdminInfo.email}</div>
                  </div>
                </div>
                <span className="rounded-full bg-[#087333] px-3.5 py-1 text-[11px] font-extrabold text-[#FFD600]">
                  PRIMARY SUPER ADMIN · ALL PERMISSIONS
                </span>
              </div>
            )}

            {/* Add Sub-Admin Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/admins', { method: 'POST', body: JSON.stringify(newSubAdmin) }, true);
                  setNewSubAdmin({ name: '', email: '', permissions: ['overview', 'orders', 'products'] });
                  toast('Sub-admin added with selected permissions!');
                  loadTabData('admins');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Failed to add admin', 'error');
                }
              }}
              className="rounded-3xl border border-[#E4E9E6] bg-white p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#202020]">Add Sub-Admin</h2>
                <p className="text-xs text-[#5C635F]">Choose exactly which sections this admin can access below Super Admin.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <input required value={newSubAdmin.name} onChange={(e) => setNewSubAdmin((x) => ({ ...x, name: e.target.value }))} placeholder="Sub-Admin Full Name" className="rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 outline-none focus:border-[#159447]" />
                <input required type="email" value={newSubAdmin.email} onChange={(e) => setNewSubAdmin((x) => ({ ...x, email: e.target.value }))} placeholder="Google / Gmail Address" className="rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 outline-none focus:border-[#159447]" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#202020] mb-2">Assign Permissions:</div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {ALL_ADMIN_PERMISSIONS.map((perm) => {
                    const checked = newSubAdmin.permissions.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className={`cursor-pointer flex items-start gap-2.5 rounded-2xl border p-3 text-xs transition ${
                          checked ? 'border-[#159447] bg-[#EAF6EF]/70' : 'border-[#E4E9E6] bg-[#F9FBFA]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewSubAdmin((x) => ({
                              ...x,
                              permissions: checked
                                ? x.permissions.filter((p) => p !== perm.id)
                                : [...x.permissions, perm.id],
                            }))
                          }
                          className="mt-0.5 accent-[#159447]"
                        />
                        <div>
                          <div className="font-extrabold text-[#202020]">{perm.label}</div>
                          <div className="text-[10px] text-[#5C635F]">{perm.desc}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
              <button type="submit" className="rounded-xl bg-[#159447] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-[#087333]">
                + Add Sub-Admin
              </button>
            </form>

            {/* Sub-Admins List */}
            <div className="space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#202020]">Delegated Sub-Admins ({subAdmins.length})</h2>
              {subAdmins.length === 0 ? (
                <div className="rounded-3xl bg-white border border-dashed border-[#CBD5CF] p-8 text-center text-xs text-[#5C635F]">
                  No sub-admins added yet. Use the form above to delegate tasks with custom permissions.
                </div>
              ) : (
                subAdmins.map((sa) => (
                  <div key={sa.id} className="rounded-3xl border border-[#E4E9E6] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-base font-extrabold text-[#202020]">{sa.name}</span>
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${sa.status === 'active' ? 'bg-[#EAF6EF] text-[#087333]' : 'bg-[#FEE2E2] text-[#991B1B]'}`}>
                            {sa.status}
                          </span>
                        </div>
                        <div className="text-xs text-[#5C635F]">{sa.email}</div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/admins/${sa.id}`, { method: 'PATCH', body: JSON.stringify({ status: sa.status === 'active' ? 'inactive' : 'active' }) }, true);
                            loadTabData('admins');
                          }}
                          className="rounded-xl border border-[#E4E9E6] px-3 py-1.5 text-[11px] font-bold hover:bg-[#F7F9F7]"
                        >
                          {sa.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Remove admin access for ${sa.email}?`)) return;
                            await apiFetch(`/api/admin/admins/${sa.id}`, { method: 'DELETE' }, true);
                            toast(`Removed ${sa.name}`, 'info');
                            loadTabData('admins');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-extrabold text-[#991B1B] hover:bg-[#FEE2E2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F1F4F2]">
                      {ALL_ADMIN_PERMISSIONS.map((perm) => {
                        const on = sa.permissions.includes(perm.id);
                        return (
                          <button
                            key={perm.id}
                            type="button"
                            onClick={() => handleToggleSubAdminPerm(sa, perm.id)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                              on
                                ? 'border-[#159447] bg-[#159447] text-white'
                                : 'border-[#E4E9E6] bg-[#F7F9F7] text-[#5C635F] hover:border-[#159447]'
                            }`}
                          >
                            {on ? '✓ ' : '+ '}{perm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* BUSINESS SETTINGS */}
        {!loading && tab === 'business' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(settingsForm) }, true);
                toast('Store settings saved!');
                refreshCatalog();
              }}
              className="rounded-3xl border border-[#E4E9E6] bg-white p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-extrabold text-[#202020]">Corridor & Delivery Configuration (No Dark Store)</h2>
              <div className="grid gap-4 sm:grid-cols-3 text-xs">
                <label className="block"><span className="font-bold text-[#5C635F]">Delivery Charge (₹)</span><input type="number" value={settingsForm.deliveryCharge ?? 25} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryCharge: Number(e.target.value) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block"><span className="font-bold text-[#5C635F]">Free Delivery Above (₹)</span><input type="number" value={settingsForm.freeDeliveryAbove ?? 299} onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryAbove: Number(e.target.value) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block"><span className="font-bold text-[#5C635F]">Minimum Order Value (₹)</span><input type="number" value={settingsForm.minOrderValue ?? 99} onChange={(e) => setSettingsForm((s) => ({ ...s, minOrderValue: Number(e.target.value) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block"><span className="font-bold text-[#5C635F]">Delivery Corridor (km)</span><input type="number" value={settingsForm.deliveryRadiusKm ?? 12} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryRadiusKm: Number(e.target.value) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block sm:col-span-2"><span className="font-bold text-[#5C635F]">Operating Hours</span><input value={settingsForm.operatingHours ?? ''} onChange={(e) => setSettingsForm((s) => ({ ...s, operatingHours: e.target.value }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block sm:col-span-3"><span className="font-bold text-[#5C635F]">Service Areas (comma-separated)</span><input value={(settingsForm.serviceAreas || []).join(', ')} onChange={(e) => setSettingsForm((s) => ({ ...s, serviceAreas: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
                <label className="block sm:col-span-3"><span className="font-bold text-[#5C635F]">Allowed Pincodes (comma-separated)</span><input value={(settingsForm.allowedPincodes || []).join(', ')} onChange={(e) => setSettingsForm((s) => ({ ...s, allowedPincodes: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }))} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3 py-2" /></label>
              </div>
              <div className="flex flex-wrap gap-6 text-xs font-bold">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={settingsForm.codEnabled ?? true} onChange={(e) => setSettingsForm((s) => ({ ...s, codEnabled: e.target.checked }))} className="accent-[#159447]" /> Cash on Delivery Enabled</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={settingsForm.serviceAvailable ?? true} onChange={(e) => setSettingsForm((s) => ({ ...s, serviceAvailable: e.target.checked }))} className="accent-[#159447]" /> Accepting Orders</label>
              </div>
              <button type="submit" className="rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-extrabold text-white">Save Settings</button>
            </form>

            <section className="rounded-3xl border border-[#E4E9E6] bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#202020]">Coupon Codes</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify(newCoupon) }, true);
                  setNewCoupon({ code: '', title: '', description: '', discountType: 'flat', discountValue: 50, minOrderValue: 299, maxDiscount: 100 });
                  toast('Coupon created');
                  loadTabData('business');
                  refreshCatalog();
                }}
                className="grid gap-2.5 sm:grid-cols-6 text-xs"
              >
                <input required value={newCoupon.code} onChange={(e) => setNewCoupon((c) => ({ ...c, code: e.target.value.toUpperCase() }))} placeholder="CODE" className="rounded-xl border border-[#E4E9E6] px-3 py-2 font-bold" />
                <input required value={newCoupon.title} onChange={(e) => setNewCoupon((c) => ({ ...c, title: e.target.value }))} placeholder="Title" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <select value={newCoupon.discountType} onChange={(e) => setNewCoupon((c) => ({ ...c, discountType: e.target.value }))} className="rounded-xl border border-[#E4E9E6] px-3 py-2"><option value="flat">Flat ₹</option><option value="percent">Percent %</option></select>
                <input type="number" value={newCoupon.discountValue} onChange={(e) => setNewCoupon((c) => ({ ...c, discountValue: Number(e.target.value) }))} placeholder="Value" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <input type="number" value={newCoupon.minOrderValue} onChange={(e) => setNewCoupon((c) => ({ ...c, minOrderValue: Number(e.target.value) }))} placeholder="Min ₹" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <button type="submit" className="rounded-xl bg-[#FFD600] font-extrabold text-[#202020]">+ Add</button>
              </form>
              <div className="grid gap-2 sm:grid-cols-3">
                {coupons.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-2xl border border-[#E4E9E6] p-3 text-xs">
                    <div>
                      <div className="font-extrabold text-[#087333]">{c.code}</div>
                      <div className="text-[#5C635F]">{c.title} · min {formatINR(c.minOrderValue)}</div>
                    </div>
                    <button onClick={async () => { await apiFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' }, true); loadTabData('business'); refreshCatalog(); }} className="text-[#991B1B]"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-[#E4E9E6] bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#202020]">Promotional Banners</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/banners', { method: 'POST', body: JSON.stringify(newBanner) }, true);
                  setNewBanner({ title: '', subtitle: '', ctaText: 'Shop Now', ctaLink: '/category/all', badge: 'SPECIAL OFFER', imageUrl: '/images/banner-fresh-veg.jpg' });
                  toast('Banner added');
                  loadTabData('business');
                  refreshCatalog();
                }}
                className="grid gap-2.5 sm:grid-cols-4 text-xs"
              >
                <input required value={newBanner.title} onChange={(e) => setNewBanner((b) => ({ ...b, title: e.target.value }))} placeholder="Banner Headline" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <input value={newBanner.subtitle} onChange={(e) => setNewBanner((b) => ({ ...b, subtitle: e.target.value }))} placeholder="Subtitle" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <input value={newBanner.badge} onChange={(e) => setNewBanner((b) => ({ ...b, badge: e.target.value }))} placeholder="Badge Text" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
                <button type="submit" className="rounded-xl bg-[#159447] font-extrabold text-white">+ Add Banner</button>
              </form>
              <div className="grid gap-3 sm:grid-cols-2">
                {banners.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4E9E6] p-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={b.imageUrl} alt="" className="h-12 w-20 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0"><div className="truncate font-bold">{b.title}</div><div className="text-[10px] text-[#5C635F]">{b.badge}</div></div>
                    </div>
                    <button onClick={async () => { await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' }, true); loadTabData('business'); refreshCatalog(); }} className="text-[#991B1B]"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* REPORTS */}
        {!loading && tab === 'reports' && reports && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-[#E4E9E6] p-4"><div className="text-xs text-[#5C635F]">Daily Sales</div><div className="font-display text-xl font-extrabold text-[#087333] mt-1">{formatINR(reports.summary.dailySales)}</div></div>
              <div className="rounded-2xl bg-white border border-[#E4E9E6] p-4"><div className="text-xs text-[#5C635F]">Weekly Sales</div><div className="font-display text-xl font-extrabold text-[#087333] mt-1">{formatINR(reports.summary.weeklySales)}</div></div>
              <div className="rounded-2xl bg-white border border-[#E4E9E6] p-4"><div className="text-xs text-[#5C635F]">Monthly Sales</div><div className="font-display text-xl font-extrabold text-[#087333] mt-1">{formatINR(reports.summary.monthlySales)}</div></div>
              <div className="rounded-2xl bg-white border border-[#E4E9E6] p-4"><div className="text-xs text-[#5C635F]">GST Collected</div><div className="font-display text-xl font-extrabold text-[#202020] mt-1">{formatINR(reports.summary.totalGstCollected)}</div></div>
            </div>

            <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
              <h2 className="font-display text-base font-extrabold text-[#202020] mb-3">Recent Inventory Audit Logs</h2>
              {reports.inventoryLogs.length === 0 ? (
                <p className="text-xs text-[#5C635F]">No stock changes recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F7F9F7] text-[10px] uppercase text-[#5C635F]">
                      <tr><th className="px-3 py-2">Product</th><th className="px-3 py-2">Reason</th><th className="px-3 py-2">Change</th><th className="px-3 py-2">Stock</th><th className="px-3 py-2">Date</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F4F2]">
                      {reports.inventoryLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-3 py-2 font-semibold">{l.productName}</td>
                          <td className="px-3 py-2 uppercase text-[10px]">{l.reason}</td>
                          <td className={`px-3 py-2 font-extrabold ${l.delta >= 0 ? 'text-[#159447]' : 'text-[#DC2626]'}`}>{l.delta >= 0 ? `+${l.delta}` : l.delta}</td>
                          <td className="px-3 py-2">{l.previousStock} → {l.newStock}</td>
                          <td className="px-3 py-2 text-[#5C635F]">{formatDateTime(l.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Product Modal */}
      {prodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <form onSubmit={handleSaveProduct} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-lg font-extrabold">{prodForm.id ? 'Edit Product' : 'Add Product'}</h2>
              <button type="button" onClick={() => setProdModal(false)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <input required value={prodForm.name} onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))} placeholder="Product Name" className="sm:col-span-2 rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <select value={prodForm.categoryId} onChange={(e) => setProdForm((f) => ({ ...f, categoryId: e.target.value }))} className="rounded-xl border border-[#E4E9E6] px-3 py-2">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input required value={prodForm.unit} onChange={(e) => setProdForm((f) => ({ ...f, unit: e.target.value }))} placeholder="Pack unit (e.g. 500 g)" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <input required type="number" value={prodForm.mrp} onChange={(e) => setProdForm((f) => ({ ...f, mrp: Number(e.target.value) }))} placeholder="MRP (₹)" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <input required type="number" value={prodForm.price} onChange={(e) => setProdForm((f) => ({ ...f, price: Number(e.target.value) }))} placeholder="Selling Price (₹)" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <input required type="number" value={prodForm.stock} onChange={(e) => setProdForm((f) => ({ ...f, stock: Number(e.target.value) }))} placeholder="Stock qty" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <input type="number" value={prodForm.gstPercent} onChange={(e) => setProdForm((f) => ({ ...f, gstPercent: Number(e.target.value) }))} placeholder="GST %" className="rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <textarea value={prodForm.description} onChange={(e) => setProdForm((f) => ({ ...f, description: e.target.value }))} placeholder="Description" rows={2} className="sm:col-span-2 rounded-xl border border-[#E4E9E6] px-3 py-2" />
              <div className="sm:col-span-2 flex items-center gap-3">
                <img src={prodForm.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover bg-[#F7F9F7]" />
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#159447] bg-[#EAF6EF] px-3 py-2 font-bold text-[#087333]">
                  <Upload className="h-3.5 w-3.5" /> Upload Image
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e.target.files?.[0])} />
                </label>
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 font-semibold">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={prodForm.isAvailable} onChange={(e) => setProdForm((f) => ({ ...f, isAvailable: e.target.checked }))} /> Available</label>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={prodForm.isBestSeller} onChange={(e) => setProdForm((f) => ({ ...f, isBestSeller: e.target.checked }))} /> Best Seller</label>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={prodForm.isSpecialOffer} onChange={(e) => setProdForm((f) => ({ ...f, isSpecialOffer: e.target.checked }))} /> Special Offer</label>
              </div>
            </div>
            <button type="submit" className="w-full rounded-2xl bg-[#159447] py-3 text-xs font-extrabold text-white">Save Product</button>
          </form>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#087333]">GHARTAK TAX INVOICE</h2>
                <p className="text-[11px] text-[#5C635F]">{invoiceOrder.orderNumber} · {formatDateTime(invoiceOrder.createdAt)}</p>
              </div>
              <button onClick={() => setInvoiceOrder(null)} className="no-print"><X className="h-5 w-5" /></button>
            </div>
            <div className="text-xs text-[#5C635F] border-y border-[#E4E9E6] py-2">
              <div className="font-bold text-[#202020]">{invoiceOrder.customerName}</div>
              <div>{invoiceOrder.addressSnapshot.addressLine}, {invoiceOrder.addressSnapshot.area}</div>
            </div>
            <div className="space-y-1.5 text-xs">
              {invoiceOrder.items.map((it) => (
                <div key={it.productId} className="flex justify-between">
                  <span>{it.productName} × {it.quantity}</span>
                  <span className="font-bold">{formatINR(it.lineTotal)}</span>
                </div>
              ))}
              <div className="border-t border-[#E4E9E6] pt-2 flex justify-between font-extrabold text-sm">
                <span>Total (incl. GST {formatINR(invoiceOrder.gstAmount)})</span>
                <span>{formatINR(invoiceOrder.totalAmount)}</span>
              </div>
            </div>
            <button onClick={() => window.print()} className="no-print w-full rounded-xl bg-[#FFD600] py-2.5 text-xs font-extrabold text-[#202020]">
              Print Invoice
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
