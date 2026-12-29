import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import { CORRIDOR_AREAS, CORRIDOR_PINCODES, HARMOTI_CENTER, formatINR } from '../lib/constants';
import type { Address, Coupon, Order } from '../types';

interface PincodeLookupResult {
  pincode: string;
  city: string;
  district: string;
  state: string;
  areas: { name: string; block: string; branchType: string }[];
  inServiceArea: boolean;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const {
    user,
    profile,
    signInWithGoogle,
    cart,
    cartSubtotal,
    cartGst,
    storeSettings,
    detectedLocation,
    selectedArea,
    clearCart,
    refreshCatalog,
    toast,
  } = useStore();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [loadingAddr, setLoadingAddr] = useState(false);
  const [showAddrForm, setShowAddrForm] = useState(false);

  const [label, setLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState(detectedLocation?.pincode || '784160');
  const [city, setCity] = useState(detectedLocation?.city || 'Lakhimpur');
  const [stateName, setStateName] = useState(detectedLocation?.state || 'Assam');
  const [area, setArea] = useState(selectedArea || 'Harmoti');
  const [pinAreas, setPinAreas] = useState<string[]>([]);
  const [pinLoading, setPinLoading] = useState(false);
  const [pinStatus, setPinStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [lat, setLat] = useState(detectedLocation?.lat || HARMOTI_CENTER.lat);
  const [lng, setLng] = useState(detectedLocation?.lng || HARMOTI_CENTER.lng);

  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [razorpayModalOpen, setRazorpayModalOpen] = useState(false);

  const corridorAreas = storeSettings?.serviceAreas || CORRIDOR_AREAS;
  const allowedPins = storeSettings?.allowedPincodes || CORRIDOR_PINCODES;
  const freeAbove = storeSettings?.freeDeliveryAbove ?? 299;
  const deliveryCharge = cartSubtotal >= freeAbove || cartSubtotal === 0 ? 0 : storeSettings?.deliveryCharge ?? 25;
  const totalPayable = Math.max(0, cartSubtotal - discountAmount + deliveryCharge + cartGst);

  const loadAddresses = async () => {
    if (!user) return;
    setLoadingAddr(true);
    try {
      const res = await apiFetch<{ addresses: Address[] }>('/api/addresses', {}, true);
      setAddresses(res.addresses);
      if (res.addresses.length > 0 && !selectedAddressId) {
        const def = res.addresses.find((a) => a.isDefault) || res.addresses[0];
        setSelectedAddressId(def.id);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load addresses', 'error');
    } finally {
      setLoadingAddr(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadAddresses();
      setRecipientName(profile?.displayName || user.displayName || '');
      setPhone(profile?.phone || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Auto-fetch City, State, and Area suggestions as soon as a 6-digit Indian pincode is entered!
  useEffect(() => {
    const clean = pincode.replace(/\D/g, '');
    if (clean.length !== 6) {
      setPinStatus(null);
      setPinAreas([]);
      return;
    }
    let cancelled = false;
    setPinLoading(true);
    fetch(`/api/pincode/${clean}`)
      .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => null) }))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok || !data) {
          setPinStatus({ ok: false, text: data?.error || `Pincode ${clean} not found.` });
          setPinAreas([]);
          return;
        }
        const res = data as PincodeLookupResult;
        setCity(res.city || res.district || '');
        setStateName(res.state || '');
        const officeNames = res.areas.map((a) => a.name).filter(Boolean);
        const merged = Array.from(new Set([...corridorAreas, ...officeNames]));
        setPinAreas(res.inServiceArea ? merged : officeNames);
        if (res.inServiceArea) {
          if (!merged.includes(area)) setArea(officeNames[0] || corridorAreas[0]);
          setPinStatus({
            ok: true,
            text: `Serviceable! Auto-filled ${res.city}, ${res.state}. Just pick your area below.`,
          });
        } else {
          setPinStatus({
            ok: false,
            text: `Outside delivery area (${res.city}, ${res.state}). We deliver only Pathali Pahar to Harmoti (${allowedPins.join(', ')}).`,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setPinStatus({ ok: false, text: 'Could not look up pincode right now.' });
      })
      .finally(() => {
        if (!cancelled) setPinLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pincode]);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      toast('GPS location is not supported by this browser.', 'error');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(`/api/location/check?lat=${latitude}&lng=${longitude}`);
          const data = await res.json().catch(() => null);
          if (!res.ok || !data) {
            toast('Could not resolve your GPS coordinates.', 'error');
            return;
          }
          setLat(latitude);
          setLng(longitude);
          if (data.suggestedPincode) setPincode(data.suggestedPincode);
          if (data.city) setCity(data.city);
          if (data.state) setStateName(data.state);
          if (data.nearestArea) setArea(data.nearestArea);
          if (data.addressLine && !addressLine) setAddressLine(data.addressLine);
          if (data.inServiceArea) {
            toast(`Location captured: ${data.nearestArea || data.city}`);
          } else {
            toast('Your GPS location is outside Pathali Pahar – Harmoti.', 'error');
          }
        } catch {
          toast('Failed to fetch address details from GPS.', 'error');
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        toast('Please allow browser location access or enter your 6-digit pincode.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinStatus && !pinStatus.ok) {
      toast('This pincode is outside our Pathali Pahar to Harmoti delivery corridor.', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ address: Address }>(
        '/api/addresses',
        {
          method: 'POST',
          body: JSON.stringify({
            label,
            recipientName,
            phone,
            addressLine,
            landmark,
            area,
            city: city || 'Lakhimpur',
            state: stateName || 'Assam',
            pincode,
            lat,
            lng,
            isDefault: addresses.length === 0,
          }),
        },
        true
      );
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address.id);
      setShowAddrForm(false);
      setAddressLine('');
      setLandmark('');
      toast('Delivery address saved!');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save address', 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await apiFetch(`/api/addresses/${id}`, { method: 'DELETE' }, true);
      const next = addresses.filter((a) => a.id !== id);
      setAddresses(next);
      if (selectedAddressId === id) setSelectedAddressId(next[0]?.id || '');
      toast('Address deleted', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete address', 'error');
    }
  };

  const handleApplyCoupon = async () => {
    setCouponMsg(null);
    if (!user) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) return;
    }
    try {
      const res = await apiFetch<{ coupon: Coupon; discountAmount: number }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponCodeInput.trim().toUpperCase(), subtotal: cartSubtotal }),
        },
        true
      );
      setAppliedCoupon(res.coupon);
      setDiscountAmount(res.discountAmount);
      setCouponMsg(`Applied ${res.coupon.code} — Saved ${formatINR(res.discountAmount)}!`);
    } catch (err) {
      setAppliedCoupon(null);
      setDiscountAmount(0);
      setCouponMsg(err instanceof Error ? err.message : 'Invalid coupon.');
    }
  };

  const finalizeOrder = async (onlineRef?: string) => {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: Order }>(
        '/api/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            addressId: selectedAddressId,
            items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
            couponCode: appliedCoupon?.code || null,
            paymentMethod,
            paymentRef: onlineRef,
            notes,
          }),
        },
        true
      );
      clearCart();
      refreshCatalog();
      setRazorpayModalOpen(false);
      toast(`Order ${res.order.orderNumber} placed!`);
      navigate(`/orders/${res.order.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not place order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const onPlaceOrderClick = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!selectedAddressId) {
      toast('Please select or add a delivery address.', 'error');
      return;
    }
    if (paymentMethod === 'online') {
      setRazorpayModalOpen(true);
      return;
    }
    await finalizeOrder();
  };

  if (cart.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Your cart is empty</h1>
        <p className="mt-2 text-sm text-[#5C635F]">Add fresh groceries to proceed with checkout.</p>
        <Link to="/" className="mt-5 inline-block rounded-xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
          Browse Store
        </Link>
      </main>
    );
  }

  const areaOptions = pinAreas.length > 0 ? pinAreas : corridorAreas;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#202020] mb-6">Checkout</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-3xl border border-[#E4E9E6] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#202020] flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-[#159447]" /> Delivery Address
                </h2>
                <p className="text-xs text-[#5C635F]">
                  Pathali Pahar – Bandardewa – Harmoti ({addresses.length}/4 saved)
                </p>
              </div>
              {user && addresses.length < 4 && (
                <button
                  type="button"
                  onClick={() => setShowAddrForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#EAF6EF] px-3 py-2 text-xs font-extrabold text-[#087333] hover:bg-[#159447] hover:text-white transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add New Address
                </button>
              )}
            </div>

            {!user ? (
              <div className="rounded-2xl bg-[#FFFCE6] border border-[#F3DC7A] p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#202020]">Sign in to select or save delivery addresses.</p>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-extrabold text-white"
                >
                  Sign in with Google
                </button>
              </div>
            ) : loadingAddr ? (
              <div className="skeleton h-24 rounded-2xl" />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => setSelectedAddressId(a.id)}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      selectedAddressId === a.id
                        ? 'border-[#159447] bg-[#EAF6EF]/50 ring-2 ring-[#159447]/20'
                        : 'border-[#E4E9E6] hover:border-[#159447]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-lg bg-[#FFD600] px-2 py-0.5 text-[10px] font-extrabold text-[#202020]">
                        {a.label}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAddress(a.id);
                        }}
                        className="text-[#9CA3AF] hover:text-[#DC2626]"
                        aria-label="Delete address"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 font-display text-sm font-bold text-[#202020]">{a.recipientName}</div>
                    <p className="mt-0.5 text-xs text-[#5C635F] leading-relaxed">
                      {a.addressLine}
                      {a.landmark ? `, ${a.landmark}` : ''}, {a.area}, {a.city}, {a.state} - {a.pincode}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#087333]">{a.phone}</p>
                  </div>
                ))}
              </div>
            )}

            {user && (showAddrForm || addresses.length === 0) && addresses.length < 4 && (
              <form onSubmit={handleSaveAddress} className="mt-5 space-y-4 border-t border-[#E4E9E6] pt-5">
                {/* Auto GPS Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#EAF6EF] p-3.5">
                  <div className="text-xs">
                    <div className="font-extrabold text-[#087333]">Auto-detect address with GPS</div>
                    <div className="text-[#5C635F]">Captures exact pin, city, state & coordinates for our rider.</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseCurrentGps}
                    disabled={gpsLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#159447] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#087333] disabled:opacity-60"
                  >
                    {gpsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
                    {gpsLoading ? 'Detecting...' : 'Use My Location'}
                  </button>
                </div>

                {/* Pincode auto-fill */}
                <div>
                  <label className="text-xs font-bold text-[#202020]">
                    Step 1: Enter 6-digit Pincode (auto-fills City, State & Areas)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      required
                      inputMode="numeric"
                      maxLength={6}
                      pattern="\d{6}"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="784160 / 784163 / 791123"
                      className="w-full sm:w-56 rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3.5 py-2.5 text-sm font-extrabold tracking-widest outline-none focus:border-[#159447] focus:bg-white"
                    />
                    {pinLoading && <Loader2 className="h-4 w-4 animate-spin text-[#159447]" />}
                  </div>
                  {pinStatus && (
                    <p className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-bold ${pinStatus.ok ? 'text-[#159447]' : 'text-[#991B1B]'}`}>
                      {pinStatus.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
                      {pinStatus.text}
                    </p>
                  )}
                </div>

                {/* Auto-filled State, City & Area selector */}
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div>
                    <label className="font-bold text-[#5C635F]">State (auto-filled)</label>
                    <input
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3.5 py-2.5 font-semibold outline-none focus:border-[#159447]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#5C635F]">District / City (auto-filled)</label>
                    <input
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3.5 py-2.5 font-semibold outline-none focus:border-[#159447]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#087333]">Step 2: Select Your Area *</label>
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#159447] bg-white px-3.5 py-2.5 font-bold text-[#202020] outline-none"
                    >
                      {areaOptions.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                </div>

                <div className="flex gap-2">
                  {(['Home', 'Work', 'Other'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLabel(l)}
                      className={`rounded-xl px-4 py-1.5 text-xs font-bold border ${
                        label === l ? 'border-[#159447] bg-[#159447] text-white' : 'border-[#E4E9E6] text-[#202020]'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <input required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Recipient Full Name" className="rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-xs outline-none focus:border-[#159447]" />
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number (+91...)" className="rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-xs outline-none focus:border-[#159447]" />
                  <input required value={addressLine} onChange={(e) => setAddressLine(e.target.value)} placeholder="House / Flat / Road / Shop Name" className="sm:col-span-2 rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-xs outline-none focus:border-[#159447]" />
                  <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Nearby Landmark (optional)" className="sm:col-span-2 rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-xs outline-none focus:border-[#159447]" />
                </div>

                <button
                  type="submit"
                  disabled={pinStatus !== null && !pinStatus.ok}
                  className="rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#087333] disabled:opacity-50"
                >
                  Save Address
                </button>
              </form>
            )}
          </section>

          <section className="rounded-3xl border border-[#E4E9E6] bg-white p-5 sm:p-6">
            <h2 className="font-display text-lg font-extrabold text-[#202020] mb-4">Payment Method</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('online')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  paymentMethod === 'online'
                    ? 'border-[#159447] bg-[#EAF6EF]/60 ring-2 ring-[#159447]/20'
                    : 'border-[#E4E9E6]'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#159447] text-[#FFD600]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-extrabold text-[#202020]">UPI / Card / Netbanking</div>
                  <div className="text-[11px] text-[#5C635F]">Instant online checkout (demo gateway)</div>
                </div>
              </button>

              <button
                type="button"
                disabled={storeSettings?.codEnabled === false}
                onClick={() => setPaymentMethod('cod')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition disabled:opacity-45 disabled:cursor-not-allowed ${
                  paymentMethod === 'cod'
                    ? 'border-[#159447] bg-[#EAF6EF]/60 ring-2 ring-[#159447]/20'
                    : 'border-[#E4E9E6]'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD600] text-[#202020]">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-extrabold text-[#202020]">Cash on Delivery</div>
                  <div className="text-[11px] text-[#5C635F]">
                    {storeSettings?.codEnabled === false ? 'Currently unavailable' : 'Pay cash or UPI to delivery partner'}
                  </div>
                </div>
              </button>
            </div>

            <div className="mt-4">
              <label className="text-xs font-bold text-[#202020]">Delivery / Shopping instructions (optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="E.g., Prefer ripe tomatoes, call on arrival..."
                className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-xs outline-none focus:border-[#159447]"
              />
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-3xl border border-[#E4E9E6] bg-white p-5 sm:p-6 sticky top-28">
            <h2 className="font-display text-lg font-extrabold text-[#202020] mb-4">Order Summary</h2>
            <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1 mb-4">
              {cart.map(({ product, quantity }) => (
                <div key={product.id} className="flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#202020]">{product.name}</div>
                    <div className="text-[#5C635F]">{quantity} × {formatINR(product.price)}</div>
                  </div>
                  <span className="font-bold text-[#202020] shrink-0">{formatINR(product.price * quantity)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E4E9E6] pt-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#159447]" />
                  <input
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                    placeholder="GHARTAK50 / FRESH10"
                    className="w-full rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] py-2 pl-8 pr-2 text-xs font-bold uppercase outline-none focus:border-[#159447]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="rounded-xl bg-[#FFD600] px-4 py-2 text-xs font-extrabold text-[#202020] hover:bg-[#F2CA00]"
                >
                  Apply
                </button>
              </div>
              {couponMsg && (
                <p className={`mt-1.5 text-[11px] font-bold ${appliedCoupon ? 'text-[#159447]' : 'text-[#DC2626]'}`}>
                  {couponMsg}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-[#E4E9E6] pt-4 text-xs text-[#5C635F]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold text-[#202020]">{formatINR(cartSubtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#159447] font-bold">
                  <span>Coupon Discount ({appliedCoupon?.code})</span>
                  <span>-{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="font-semibold text-[#087333]">
                  {deliveryCharge === 0 ? 'FREE' : formatINR(deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST (applicable items)</span>
                <span className="font-semibold text-[#202020]">{formatINR(cartGst)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E4E9E6] pt-3 font-display text-base font-extrabold text-[#202020]">
                <span>To Pay</span>
                <span>{formatINR(totalPayable)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || (user !== null && !selectedAddressId)}
              onClick={onPlaceOrderClick}
              className="mt-5 w-full rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#087333] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
            >
              {submitting
                ? 'Placing Order...'
                : !user
                ? 'Sign in & Place Order'
                : paymentMethod === 'online'
                ? `Pay ${formatINR(totalPayable)} Securely`
                : `Place COD Order (${formatINR(totalPayable)})`}
            </button>

            <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#5C635F]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#159447]" /> Freshly bought from local shops & delivered fast
            </div>
          </div>
        </aside>
      </div>

      {razorpayModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="animate-pop w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <img src="/images/logo-mark.png" alt="" className="h-9 w-9 rounded-xl" />
                <div>
                  <div className="font-display text-sm font-extrabold text-[#202020]">GHARTAK Checkout</div>
                  <div className="text-[10px] font-semibold text-[#5C635F]">Razorpay Sandbox Mode</div>
                </div>
              </div>
              <button type="button" onClick={() => setRazorpayModalOpen(false)} className="rounded-full p-1.5 hover:bg-[#F7F9F7]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#EAF6EF] p-4 text-center mb-4">
              <div className="text-xs font-semibold text-[#087333]">Amount Payable</div>
              <div className="font-display text-3xl font-extrabold text-[#087333] mt-0.5">{formatINR(totalPayable)}</div>
            </div>

            <p className="text-xs text-[#5C635F] mb-4 leading-relaxed">
              Test-mode online payment step. Click below to simulate a verified UPI / Card payment without charging your card.
            </p>

            <button
              type="button"
              disabled={submitting}
              onClick={() => finalizeOrder(`RZP_TEST_${Date.now()}`)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white hover:bg-[#087333]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Confirming Payment...' : 'Confirm Test Payment'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
