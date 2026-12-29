import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { apiFetch } from '../lib/api';
import type {
  AdminPermission,
  Banner,
  CartItem,
  Category,
  Coupon,
  DeliveryExecutive,
  Product,
  StoreSettings,
  UserProfile,
} from '../types';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export type LocationGateStatus = 'pending' | 'checking' | 'allowed' | 'outside' | 'denied';

export interface DetectedLocation {
  lat?: number;
  lng?: number;
  city?: string;
  state?: string;
  locality?: string;
  pincode?: string;
  nearestArea?: string | null;
  distanceKm?: number;
}

interface CatalogPayload {
  categories: Category[];
  products: Product[];
  banners: Banner[];
  storeSettings: StoreSettings;
  coupons: Coupon[];
}

interface StoreContextValue {
  user: User | null;
  profile: UserProfile | null;
  deliveryExecutive: DeliveryExecutive | null;
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  hasPermission: (perm: AdminPermission) => boolean;
  authLoading: boolean;
  authError: string | null;
  showPopupFallback: boolean;
  showAuthModal: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;

  categories: Category[];
  products: Product[];
  banners: Banner[];
  coupons: Coupon[];
  storeSettings: StoreSettings | null;
  catalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  selectedArea: string;
  setSelectedArea: (area: string) => void;
  locationGateStatus: LocationGateStatus;
  locationMessage: string;
  detectedLocation: DetectedLocation | null;
  requestLocationAccess: () => void;
  checkPincodeAccess: (pin: string) => Promise<void>;
  resetLocationGate: () => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;

  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  cartCount: number;
  cartSubtotal: number;
  cartMrpTotal: number;
  cartGst: number;
  addToCart: (product: Product, qty?: number) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  getCartQty: (productId: string) => number;

  wishlist: string[];
  toggleWishlist: (productId: string) => Promise<void>;

  toasts: ToastItem[];
  toast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [deliveryExecutive, setDeliveryExecutive] = useState<DeliveryExecutive | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showPopupFallback, setShowPopupFallback] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedArea, setSelectedArea] = useState('Harmoti');
  const [locationGateStatus, setLocationGateStatus] = useState<LocationGateStatus>('pending');
  const [locationMessage, setLocationMessage] = useState('');
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
    }
  }, []);

  const toast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const requestLocationAccess = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationGateStatus('denied');
      setLocationMessage('Your browser does not support GPS location. Please check your 6-digit pincode below.');
      return;
    }
    setLocationGateStatus('checking');
    setLocationMessage('Checking your delivery location...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lng } = pos.coords;
          const res = await fetch(`/api/location/check?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
          const data = await res.json().catch(() => null);
          if (!res.ok || !data) {
            setLocationGateStatus('denied');
            setLocationMessage('Unable to verify your coordinates right now. Please try again.');
            return;
          }
          setDetectedLocation({
            lat,
            lng,
            city: data.city,
            state: data.state,
            locality: data.locality,
            pincode: data.suggestedPincode,
            nearestArea: data.nearestArea,
            distanceKm: data.distanceKm,
          });
          setLocationMessage(data.message || '');
          if (data.inServiceArea) {
            if (data.nearestArea) setSelectedArea(data.nearestArea);
            setLocationGateStatus('allowed');
            toast(`Welcome! Delivering to ${data.nearestArea || 'your area'}`);
          } else {
            setLocationGateStatus('outside');
          }
        } catch {
          setLocationGateStatus('denied');
          setLocationMessage('Network error while verifying location. Please retry.');
        }
      },
      (err) => {
        setLocationGateStatus('denied');
        setLocationMessage(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission is required to open GHARTAK. Please allow location access in your browser settings, or verify using your 6-digit pincode below.'
            : 'Could not detect your GPS signal. Please retry or verify with your pincode.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, [toast]);

  const checkPincodeAccess = useCallback(
    async (pin: string) => {
      const clean = pin.replace(/\D/g, '').slice(0, 6);
      if (clean.length !== 6) {
        setLocationMessage('Enter a valid 6-digit pincode.');
        return;
      }
      setLocationGateStatus('checking');
      setLocationMessage(`Checking service availability for pincode ${clean}...`);
      try {
        const res = await fetch(`/api/pincode/${clean}`);
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          setLocationGateStatus('outside');
          setDetectedLocation({ pincode: clean });
          setLocationMessage(data?.error || `Pincode ${clean} could not be verified.`);
          return;
        }
        const firstArea = data.areas?.[0]?.name || data.city || '';
        setDetectedLocation({
          pincode: clean,
          city: data.city,
          state: data.state,
          locality: firstArea,
        });
        if (data.inServiceArea) {
          const areaMap: Record<string, string> = {
            '784160': 'Harmoti',
            '784163': 'Pathali Pahar',
            '791123': 'Bandardewa',
            '791109': 'Banderdewa Gate',
          };
          setSelectedArea(areaMap[clean] || 'Harmoti');
          setLocationGateStatus('allowed');
          setLocationMessage(`We deliver to ${data.city}, ${data.state} (${clean})!`);
          toast(`Delivering to ${firstArea || data.city} (${clean})`);
        } else {
          setLocationGateStatus('outside');
          setLocationMessage(
            `Sorry, GHARTAK is not available in ${data.city || clean}, ${data.state || ''} yet. We currently deliver only from Pathali Pahar to Harmoti (including Bandardewa).`
          );
        }
      } catch {
        setLocationGateStatus('denied');
        setLocationMessage('Could not reach pincode lookup service.');
      }
    },
    [toast]
  );

  const resetLocationGate = useCallback(() => {
    setLocationGateStatus('pending');
    setLocationMessage('');
    setDetectedLocation(null);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const data = await apiFetch<CatalogPayload>(
        `/api/catalog?area=${encodeURIComponent(selectedArea)}`
      );
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setBanners(data.banners || []);
      setCoupons(data.coupons || []);
      setStoreSettings(data.storeSettings || null);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load store.');
    } finally {
      setCatalogLoading(false);
    }
  }, [selectedArea]);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    let profileUnsub: Unsubscribe | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      profileUnsub?.();
      profileUnsub = null;
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setDeliveryExecutive(null);
        setIsSuperAdmin(false);
        setPermissions([]);
        setAuthLoading(false);
        return;
      }

      try {
        const synced = await apiFetch<{
          profile: UserProfile;
          deliveryExecutive: DeliveryExecutive | null;
          isSuperAdmin?: boolean;
          permissions?: AdminPermission[];
        }>('/api/auth/sync', { method: 'POST' }, true);
        setProfile(synced.profile);
        setDeliveryExecutive(synced.deliveryExecutive);
        setIsSuperAdmin(Boolean(synced.isSuperAdmin));
        setPermissions(synced.permissions || []);
      } catch (err) {
        console.error('Auth sync error:', err);
      }

      profileUnsub = onSnapshot(
        doc(db, 'users', nextUser.uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as UserProfile;
            setProfile((prev) => ({
              ...d,
              isSuperAdmin: prev?.isSuperAdmin,
              permissions: prev?.permissions,
            }));
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${nextUser.uid}`);
          } catch {
            // logged cleanly
          }
        }
      );

      setAuthLoading(false);
    });

    return () => {
      profileUnsub?.();
      unsubAuth();
    };
  }, []);

  const hasPermission = useCallback(
    (perm: AdminPermission) => {
      if (isSuperAdmin) return true;
      return profile?.role === 'admin' && permissions.includes(perm);
    },
    [isSuperAdmin, profile?.role, permissions]
  );

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    setShowPopupFallback(false);
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return null;
    }
    if (window.self !== window.top) {
      setShowPopupFallback(true);
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setShowAuthModal(false);
      toast(`Welcome to GHARTAK, ${cred.user.displayName?.split(' ')[0] || 'Friend'}!`);
      return cred.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (
        ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(
          code
        )
      ) {
        setShowPopupFallback(true);
        setAuthError('Popup sign-in was interrupted or blocked. You can open GHARTAK in a new browser tab to sign in.');
      } else {
        setAuthError(msg);
      }
      return null;
    }
  }, [toast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setDeliveryExecutive(null);
    setIsSuperAdmin(false);
    setPermissions([]);
    toast('Signed out successfully', 'info');
  }, [toast]);

  const addToCart = useCallback(
    (product: Product, qty = 1) => {
      if (!product.isAvailable || product.stock <= 0) {
        toast(`${product.name} is out of stock`, 'error');
        return;
      }
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.product.id === product.id);
        if (idx >= 0) {
          const nextQty = Math.min(product.stock, prev[idx].quantity + qty);
          if (nextQty === prev[idx].quantity) {
            toast(`Only ${product.stock} available in stock`, 'info');
            return prev;
          }
          const copy = [...prev];
          copy[idx] = { product, quantity: nextQty };
          return copy;
        }
        toast(`Added ${product.name} to cart`);
        return [...prev, { product, quantity: Math.min(product.stock, qty) }];
      });
    },
    [toast]
  );

  const updateCartQty = useCallback(
    (productId: string, qty: number) => {
      setCart((prev) => {
        if (qty <= 0) return prev.filter((i) => i.product.id !== productId);
        return prev.map((i) => {
          if (i.product.id !== productId) return i;
          const clamped = Math.min(i.product.stock, qty);
          if (clamped < qty) toast(`Max ${i.product.stock} in stock`, 'info');
          return { ...i, quantity: clamped };
        });
      });
    },
    [toast]
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const getCartQty = useCallback(
    (productId: string) => cart.find((i) => i.product.id === productId)?.quantity || 0,
    [cart]
  );

  const wishlist = profile?.wishlist || [];

  const toggleWishlist = useCallback(
    async (productId: string) => {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        activeUser = await signInWithGoogle();
        if (!activeUser) return;
      }
      try {
        const res = await apiFetch<{ wishlist: string[] }>(
          '/api/account/wishlist',
          { method: 'POST', body: JSON.stringify({ productId }) },
          true
        );
        setProfile((prev) => (prev ? { ...prev, wishlist: res.wishlist } : prev));
        toast(res.wishlist.includes(productId) ? 'Saved to wishlist' : 'Removed from wishlist', 'info');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not update wishlist', 'error');
      }
    },
    [signInWithGoogle, toast]
  );

  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((s, i) => s + i.product.price * i.quantity, 0), [cart]);
  const cartMrpTotal = useMemo(() => cart.reduce((s, i) => s + i.product.mrp * i.quantity, 0), [cart]);
  const cartGst = useMemo(
    () =>
      Math.round(
        cart.reduce((s, i) => s + (i.product.price * i.quantity * (i.product.gstPercent || 0)) / 100, 0) * 100
      ) / 100,
    [cart]
  );

  const value: StoreContextValue = {
    user,
    profile,
    deliveryExecutive,
    isSuperAdmin,
    permissions,
    hasPermission,
    authLoading,
    authError,
    showPopupFallback,
    showAuthModal,
    openAuthModal: () => setShowAuthModal(true),
    closeAuthModal: () => setShowAuthModal(false),
    signInWithGoogle,
    logout,
    categories,
    products,
    banners,
    coupons,
    storeSettings,
    catalogLoading,
    catalogError,
    refreshCatalog,
    selectedArea,
    setSelectedArea,
    locationGateStatus,
    locationMessage,
    detectedLocation,
    requestLocationAccess,
    checkPincodeAccess,
    resetLocationGate,
    searchQuery,
    setSearchQuery,
    cart,
    cartOpen,
    setCartOpen,
    cartCount,
    cartSubtotal,
    cartMrpTotal,
    cartGst,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    getCartQty,
    wishlist,
    toggleWishlist,
    toasts,
    toast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
