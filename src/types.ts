export type UserRole = 'customer' | 'admin' | 'delivery';

export type AdminPermission =
  | 'overview'
  | 'products'
  | 'orders'
  | 'customers'
  | 'delivery'
  | 'business'
  | 'reports';

export const ALL_ADMIN_PERMISSIONS: { id: AdminPermission; label: string; desc: string }[] = [
  { id: 'overview', label: 'Dashboard Overview', desc: 'Revenue KPIs, charts & low-stock alerts' },
  { id: 'products', label: 'Products & Categories', desc: 'Add, edit, delete products & prices' },
  { id: 'orders', label: 'Order Management', desc: 'View, update status & assign riders' },
  { id: 'customers', label: 'Customer Management', desc: 'View profiles & block/unblock accounts' },
  { id: 'delivery', label: 'Delivery Fleet', desc: 'Add, toggle & remove delivery partners' },
  { id: 'business', label: 'Business Settings', desc: 'Coupons, banners, areas & store hours' },
  { id: 'reports', label: 'Reports & GST', desc: 'Sales, GST, inventory & audit exports' },
];

export interface AdminMember {
  id: string;
  email: string;
  name: string;
  permissions: AdminPermission[];
  status: 'active' | 'inactive';
  isSuperAdmin?: boolean;
  addedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  photoURL: string;
  role: UserRole;
  isSuperAdmin?: boolean;
  permissions?: AdminPermission[];
  status: 'active' | 'blocked';
  wishlist: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  tint: string;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unit: string;
  description: string;
  mrp: number;
  price: number;
  discountPercent: number;
  gstPercent: number;
  stock: number;
  lowStockThreshold: number;
  imageUrl: string;
  isAvailable: boolean;
  isBestSeller: boolean;
  isRecommended: boolean;
  isRecentlyAdded: boolean;
  isSpecialOffer: boolean;
  serviceAreas: string[];
  rating: number;
  reviewCount: number;
  sku: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Address {
  id: string;
  ownerId: string;
  label: 'Home' | 'Work' | 'Other';
  recipientName: string;
  phone: string;
  addressLine: string;
  landmark: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
  createdAt: string;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'rider_assigned'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export interface OrderItemSnapshot {
  productId: string;
  productName: string;
  categoryId: string;
  unit: string;
  imageUrl: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  gstPercent: number;
  gstAmount: number;
  lineTotal: number;
}

export interface StatusEvent {
  status: OrderStatus;
  label: string;
  at: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  ownerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressSnapshot: Omit<Address, 'id' | 'ownerId' | 'createdAt' | 'isDefault'>;
  items: OrderItemSnapshot[];
  purchasedProductIds?: string[];
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  deliveryCharge: number;
  gstAmount: number;
  totalAmount: number;
  paymentMethod: 'online' | 'cod';
  paymentStatus: 'paid' | 'pending' | 'refunded';
  paymentRef: string;
  status: OrderStatus;
  statusHistory: StatusEvent[];
  deliveryExecutiveId: string | null;
  deliveryExecutiveName: string | null;
  deliveryExecutivePhone: string | null;
  deliveryOtp?: string;
  deliveryProofNote?: string;
  deliveryProofImage?: string;
  notes?: string;
  refundReason?: string;
  createdAt: string;
  updatedAt: string;
  deliveredAt?: string | null;
}

export interface DeliveryExecutive {
  id: string;
  uid: string | null;
  email: string;
  name: string;
  phone: string;
  photoURL: string;
  vehicleType: string;
  vehicleNumber: string;
  isOnline: boolean;
  isAvailable: boolean;
  currentOrderId: string | null;
  location: { lat: number; lng: number; updatedAt: string };
  totalDeliveries: number;
  completedDeliveries: number;
  todayEarnings: number;
  totalEarnings: number;
  rating: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTracking {
  orderId: string;
  ownerId: string;
  deliveryExecutiveId: string | null;
  pickupLocation: { lat: number; lng: number; address: string };
  dropoffLocation: { lat: number; lng: number; address: string };
  currentLocation: { lat: number; lng: number };
  encodedPolyline: string;
  etaMinutes: number;
  distanceMeters: number;
  status: OrderStatus;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  imageUrl: string;
  bgColor: string;
  textColor: string;
  badge: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CorridorBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface StoreSettings {
  storeName: string;
  slogan: string;
  currency: string;
  storeAddress: string;
  storeLocation: { lat: number; lng: number };
  deliveryCharge: number;
  freeDeliveryAbove: number;
  minOrderValue: number;
  deliveryRadiusKm: number;
  operatingHours: string;
  codEnabled: boolean;
  serviceAvailable: boolean;
  supportPhone: string;
  supportEmail: string;
  serviceAreas: string[];
  allowedPincodes?: string[];
  corridorBounds?: CorridorBounds;
  corridorVersion?: number;
  gstin: string;
  etaBannerText: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  ownerId: string;
  method: 'online' | 'cod';
  amount: number;
  status: 'paid' | 'pending' | 'refunded' | 'failed';
  transactionRef: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: 'order' | 'restock' | 'cancel' | 'manual';
  orderId: string | null;
  actorId: string;
  createdAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
