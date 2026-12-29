import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  CheckSquare,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  Power,
  ShoppingBag,
  Square,
  Store,
  Truck,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { TrackingMap } from '../../components/TrackingMap';
import { useStore } from '../../context/StoreContext';
import { apiFetch, fileToCompactDataUrl } from '../../lib/api';
import { STATUS_BADGE, formatDateTime, formatINR } from '../../lib/constants';
import type { DeliveryExecutive, Order } from '../../types';

interface DeliveryPayload {
  executive: DeliveryExecutive;
  incomingRequests: Order[];
  activeDeliveries: Order[];
  completedDeliveries: Order[];
  storeLocation: { lat: number; lng: number };
  storeAddress: string;
}

export function DeliveryDashboard() {
  const { user, profile, authLoading, openAuthModal, toast } = useStore();
  const [data, setData] = useState<DeliveryPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'requests' | 'active' | 'history'>('requests');
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [proofNoteMap, setProofNoteMap] = useState<Record<string, string>>({});
  const [proofImgMap, setProofImgMap] = useState<Record<string, string>>({});
  const [polylines, setPolylines] = useState<Record<string, string>>({});

  const allowed = profile?.role === 'delivery' || profile?.role === 'admin';

  const loadDashboard = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const res = await apiFetch<DeliveryPayload>('/api/delivery/dashboard', {}, true);
      setData(res);
      if (res.activeDeliveries.length > 0 && res.incomingRequests.length === 0) {
        setTab('active');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load delivery dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [allowed, toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!data?.activeDeliveries?.length) return;
    for (const ord of data.activeDeliveries) {
      if (polylines[ord.id]) continue;
      fetch('/api/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: data.storeLocation,
          destination: { lat: ord.addressSnapshot.lat, lng: ord.addressSnapshot.lng },
          travelMode: 'TWO_WHEELER',
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const enc = d?.routes?.[0]?.polyline?.encodedPolyline;
          if (enc) setPolylines((p) => ({ ...p, [ord.id]: enc }));
        })
        .catch(() => undefined);
    }
  }, [data, polylines]);

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="skeleton h-20 w-64 rounded-2xl" /></div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-lg border border-[#E4E9E6] text-center">
          <div className="flex justify-center mb-4"><BrandLogo size="lg" /></div>
          <h1 className="font-display text-xl font-extrabold text-[#202020]">Delivery Partner App</h1>
          <p className="mt-2 text-xs text-[#5C635F]">Buy from local shops & deliver across Pathali Pahar to Harmoti.</p>
          <button onClick={openAuthModal} className="mt-5 w-full rounded-2xl bg-[#159447] py-3 text-sm font-extrabold text-white">
            Sign in with Google
          </button>
          <Link to="/" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#5C635F]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Store
          </Link>
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-lg border border-[#E4E9E6] text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#D97706] mb-3" />
          <h1 className="font-display text-lg font-extrabold">Partner Access Only</h1>
          <p className="mt-2 text-xs text-[#5C635F]">
            Ask the GHARTAK admin to add <span className="font-bold">{profile?.email}</span> in Delivery Fleet.
          </p>
          <Link to="/" className="mt-5 inline-block rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-bold text-white">
            Return to Store
          </Link>
        </div>
      </div>
    );
  }

  const toggleOnline = async () => {
    if (!data) return;
    const next = !data.executive.isOnline;
    await apiFetch('/api/delivery/status', { method: 'PATCH', body: JSON.stringify({ isOnline: next }) }, true);
    toast(next ? 'You are now ONLINE for Pathali Pahar – Harmoti deliveries!' : 'You are now OFFLINE.', 'info');
    loadDashboard();
  };

  const respond = async (orderId: string, action: 'accept' | 'reject') => {
    try {
      await apiFetch(`/api/delivery/orders/${orderId}/respond`, { method: 'POST', body: JSON.stringify({ action }) }, true);
      toast(action === 'accept' ? 'Accepted! Buy items from the nearest grocery shop & deliver.' : 'Request declined.');
      if (action === 'accept') setTab('active');
      loadDashboard();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const togglePurchased = async (orderId: string, productId: string) => {
    try {
      const res = await apiFetch<{ purchasedProductIds: string[] }>(
        `/api/delivery/orders/${orderId}/shop-check`,
        { method: 'POST', body: JSON.stringify({ productId }) },
        true
      );
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          incomingRequests: prev.incomingRequests.map((o) =>
            o.id === orderId ? { ...o, purchasedProductIds: res.purchasedProductIds } : o
          ),
          activeDeliveries: prev.activeDeliveries.map((o) =>
            o.id === orderId ? { ...o, purchasedProductIds: res.purchasedProductIds } : o
          ),
        };
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update shopping list.', 'error');
    }
  };

  const advancePickup = async (orderId: string, stage: 'picked_up' | 'out_for_delivery') => {
    try {
      await apiFetch(`/api/delivery/orders/${orderId}/pickup`, { method: 'POST', body: JSON.stringify({ stage }) }, true);
      toast(stage === 'picked_up' ? 'Marked bought from shop!' : 'Out for delivery!');
      loadDashboard();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const pingLiveGps = async (ord: Order) => {
    const pushLoc = async (lat: number, lng: number) => {
      await apiFetch(`/api/delivery/orders/${ord.id}/location`, { method: 'POST', body: JSON.stringify({ lat, lng, etaMinutes: 5 }) }, true);
      toast('Live GPS updated for customer tracking!');
      loadDashboard();
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => pushLoc(pos.coords.latitude, pos.coords.longitude),
        () => {
          const midLat = ((data?.storeLocation.lat || 27.105) + ord.addressSnapshot.lat) / 2;
          const midLng = ((data?.storeLocation.lng || 93.838) + ord.addressSnapshot.lng) / 2;
          pushLoc(midLat, midLng);
        }
      );
    } else {
      const midLat = ((data?.storeLocation.lat || 27.105) + ord.addressSnapshot.lat) / 2;
      const midLng = ((data?.storeLocation.lng || 93.838) + ord.addressSnapshot.lng) / 2;
      pushLoc(midLat, midLng);
    }
  };

  const markDelivered = async (orderId: string) => {
    try {
      const res = await apiFetch<{ earned: number }>(
        `/api/delivery/orders/${orderId}/deliver`,
        {
          method: 'POST',
          body: JSON.stringify({
            otp: otpMap[orderId] || '',
            proofNote: proofNoteMap[orderId] || '',
            proofImage: proofImgMap[orderId] || '',
          }),
        },
        true
      );
      toast(`Delivered! Earned ${formatINR(res.earned)}.`);
      setTab('history');
      loadDashboard();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const renderShoppingList = (ord: Order, interactive: boolean) => {
    const bought = new Set(ord.purchasedProductIds || []);
    const boughtCount = ord.items.filter((i) => bought.has(i.productId)).length;
    return (
      <div className="rounded-2xl border border-[#D4E7DA] bg-[#F5FBF7] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#087333]">
            <ShoppingBag className="h-4 w-4" /> Shop Shopping List ({ord.items.length} items)
          </div>
          {interactive && (
            <span className="rounded-full bg-[#159447] px-2 py-0.5 text-[10px] font-bold text-white">
              {boughtCount}/{ord.items.length} Bought
            </span>
          )}
        </div>
        <div className="space-y-2">
          {ord.items.map((it) => {
            const isChecked = bought.has(it.productId);
            return (
              <div
                key={it.productId}
                onClick={() => interactive && togglePurchased(ord.id, it.productId)}
                className={`flex items-center gap-2.5 rounded-xl bg-white border p-2 transition ${
                  interactive ? 'cursor-pointer hover:border-[#159447]' : ''
                } ${isChecked ? 'border-[#159447]/60 bg-[#EAF6EF]/50 opacity-80' : 'border-[#E4E9E6]'}`}
              >
                {interactive &&
                  (isChecked ? (
                    <CheckSquare className="h-4.5 w-4.5 text-[#159447] shrink-0" />
                  ) : (
                    <Square className="h-4.5 w-4.5 text-[#9CA3AF] shrink-0" />
                  ))}
                <img src={it.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover bg-[#F7F9F7] shrink-0" />
                <div className="min-w-0 flex-1 text-xs">
                  <div className={`font-bold text-[#202020] truncate ${isChecked ? 'line-through' : ''}`}>
                    {it.productName}
                  </div>
                  <div className="text-[11px] text-[#5C635F]">
                    Qty: <span className="font-extrabold text-[#087333]">{it.quantity}</span> × {it.unit}
                  </div>
                </div>
                <div className="text-right text-xs shrink-0">
                  <div className="font-extrabold text-[#202020]">{formatINR(it.lineTotal)}</div>
                  <div className="text-[10px] text-[#5C635F]">{formatINR(it.unitPrice)} ea</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4E7DA] pt-2 text-[11px] font-bold text-[#202020]">
          <span>Items Total: {formatINR(ord.subtotal)}</span>
          <span className={ord.paymentMethod === 'cod' ? 'text-[#92400E]' : 'text-[#087333]'}>
            {ord.paymentMethod === 'cod' ? `Collect Cash: ${formatINR(ord.totalAmount)}` : `PREPAID (${formatINR(ord.totalAmount)})`}
          </span>
        </div>
      </div>
    );
  };

  const renderDeliveryDetails = (ord: Order) => (
    <div className="rounded-2xl bg-[#F7F9F7] border border-[#E4E9E6] p-3.5 text-xs space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="font-extrabold text-[#202020] flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#159447]" /> {ord.addressSnapshot.recipientName || ord.customerName}
            <span className="rounded bg-[#FFD600] px-1.5 py-0.5 text-[9px] font-extrabold text-[#202020]">
              {ord.addressSnapshot.label}
            </span>
          </div>
          <div className="text-[#464D49] leading-snug">
            {ord.addressSnapshot.addressLine}
            {ord.addressSnapshot.landmark ? `, Near ${ord.addressSnapshot.landmark}` : ''}
          </div>
          <div className="text-[#5C635F] font-semibold">
            {ord.addressSnapshot.area}, {ord.addressSnapshot.city}, {ord.addressSnapshot.state} - {ord.addressSnapshot.pincode}
          </div>
          <div className="text-[#087333] font-bold">Ph: {ord.addressSnapshot.phone || ord.customerPhone}</div>
        </div>
        {(ord.addressSnapshot.phone || ord.customerPhone) && (
          <a
            href={`tel:${ord.addressSnapshot.phone || ord.customerPhone}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#159447] text-white shrink-0"
            aria-label="Call customer"
          >
            <Phone className="h-4 w-4" />
          </a>
        )}
      </div>
      {ord.notes && (
        <div className="rounded-xl bg-[#FFF6BF] px-2.5 py-1.5 text-[11px] font-bold text-[#6A5200]">
          Customer Note: {ord.notes}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-20">
      <header className="sticky top-0 z-30 bg-[#087333] text-white shadow-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5 gap-3">
          <BrandLogo size="sm" dark to="/delivery" />
          <div className="flex items-center gap-2">
            {data && (
              <button
                type="button"
                onClick={toggleOnline}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  data.executive.isOnline
                    ? 'bg-[#FFD600] text-[#202020]'
                    : 'bg-white/15 text-white border border-white/25'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {data.executive.isOnline ? 'ONLINE' : 'OFFLINE'}
              </button>
            )}
            <Link to="/" className="rounded-xl bg-white/10 p-2 hover:bg-white/20" aria-label="Storefront">
              <Store className="h-4 w-4 text-[#FFD600]" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 space-y-5">
        {loading && !data && <div className="skeleton h-40 rounded-3xl" />}

        {data && (
          <>
            <section className="rounded-3xl bg-white border border-[#E4E9E6] p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h1 className="font-display text-lg font-extrabold text-[#202020]">{data.executive.name}</h1>
                  <p className="text-xs text-[#5C635F]">Shop & Deliver Partner · {data.executive.vehicleType} ({data.executive.vehicleNumber})</p>
                </div>
                <span className="rounded-xl bg-[#FFF6BF] px-3 py-1 text-xs font-extrabold text-[#6A5200]">
                  ★ {data.executive.rating}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-[#EAF6EF] p-3">
                  <div className="font-display text-lg font-extrabold text-[#087333]">{formatINR(data.executive.todayEarnings)}</div>
                  <div className="text-[10px] font-bold text-[#087333]/80 uppercase">Today</div>
                </div>
                <div className="rounded-2xl bg-[#F7F9F7] p-3">
                  <div className="font-display text-lg font-extrabold text-[#202020]">{data.executive.completedDeliveries}</div>
                  <div className="text-[10px] font-bold text-[#5C635F] uppercase">Completed</div>
                </div>
                <div className="rounded-2xl bg-[#FFFCE6] p-3">
                  <div className="font-display text-lg font-extrabold text-[#6A5200]">{formatINR(data.executive.totalEarnings)}</div>
                  <div className="text-[10px] font-bold text-[#6A5200]/80 uppercase">Total Earned</div>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 border border-[#E4E9E6]">
              {[
                { id: 'requests', label: `Requests (${data.incomingRequests.length})` },
                { id: 'active', label: `Active (${data.activeDeliveries.length})` },
                { id: 'history', label: `History (${data.completedDeliveries.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
                    tab === t.id ? 'bg-[#159447] text-white shadow-xs' : 'text-[#5C635F]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Incoming Requests — FULL shopping list & delivery details visible before accepting! */}
            {tab === 'requests' && (
              <div className="space-y-4">
                {data.incomingRequests.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-dashed border-[#CBD5CF] p-10 text-center text-xs text-[#5C635F]">
                    <Truck className="mx-auto h-8 w-8 text-[#9CA3AF] mb-2" />
                    No new shop-pickup orders right now. Stay online to receive orders from Pathali Pahar to Harmoti.
                  </div>
                ) : (
                  data.incomingRequests.map((ord) => {
                    const isAssignedToMe = ord.deliveryExecutiveId === data.executive.id;
                    return (
                      <div key={ord.id} className="rounded-3xl bg-white border border-[#E4E9E6] p-5 space-y-3.5 shadow-xs">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-display text-base font-extrabold text-[#202020]">{ord.orderNumber}</span>
                              <span className="rounded-full bg-[#FFD600] px-2.5 py-0.5 text-[10px] font-extrabold text-[#202020]">
                                {isAssignedToMe ? 'ASSIGNED' : 'NEW ORDER'}
                              </span>
                            </div>
                            <div className="text-xs text-[#5C635F] mt-0.5">
                              Buy from nearest grocery shop & deliver · Payout ₹40
                            </div>
                          </div>
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE[ord.status].bg} ${STATUS_BADGE[ord.status].text}`}>
                            {STATUS_BADGE[ord.status].label}
                          </span>
                        </div>

                        {renderDeliveryDetails(ord)}
                        {renderShoppingList(ord, isAssignedToMe)}

                        {isAssignedToMe && ord.status === 'rider_assigned' && (
                          <button
                            type="button"
                            onClick={() => advancePickup(ord.id, 'picked_up')}
                            className="w-full rounded-xl bg-[#087333] py-2.5 text-xs font-extrabold text-white"
                          >
                            Bought All Items from Shop → Mark Picked Up
                          </button>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <button onClick={() => respond(ord.id, 'reject')} className="rounded-xl border border-[#FCA5A5] py-2.5 text-xs font-extrabold text-[#991B1B]">
                            Decline
                          </button>
                          <button onClick={() => respond(ord.id, 'accept')} className="rounded-xl bg-[#159447] py-2.5 text-xs font-extrabold text-white hover:bg-[#087333]">
                            {isAssignedToMe ? 'Open Active Trip' : 'Accept & Go Buy'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Active Deliveries */}
            {tab === 'active' && (
              <div className="space-y-5">
                {data.activeDeliveries.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-dashed border-[#CBD5CF] p-10 text-center text-xs text-[#5C635F]">
                    Accept an order to start buying items & navigating.
                  </div>
                ) : (
                  data.activeDeliveries.map((ord) => (
                    <div key={ord.id} className="rounded-3xl bg-white border border-[#E4E9E6] p-5 space-y-4 shadow-xs">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-extrabold">{ord.orderNumber}</span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE[ord.status].bg} ${STATUS_BADGE[ord.status].text}`}>
                              {STATUS_BADGE[ord.status].label}
                            </span>
                          </div>
                          <div className="text-xs text-[#5C635F] mt-0.5">Placed {formatDateTime(ord.createdAt)}</div>
                        </div>
                      </div>

                      {renderDeliveryDetails(ord)}
                      {renderShoppingList(ord, true)}

                      <TrackingMap
                        pickup={{ ...data.storeLocation, address: 'Local Grocery Shop Pickup' }}
                        dropoff={{ lat: ord.addressSnapshot.lat, lng: ord.addressSnapshot.lng, address: ord.addressSnapshot.addressLine }}
                        rider={{ lat: data.executive.location.lat, lng: data.executive.location.lng, name: data.executive.name }}
                        encodedPolyline={polylines[ord.id]}
                        height="250px"
                      />

                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${ord.addressSnapshot.lat},${ord.addressSnapshot.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF6EF] px-3.5 py-2 text-xs font-extrabold text-[#087333]"
                        >
                          <Navigation className="h-3.5 w-3.5" /> Navigate to Customer
                        </a>
                        <button
                          type="button"
                          onClick={() => pingLiveGps(ord)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF6BF] px-3.5 py-2 text-xs font-extrabold text-[#6A5200]"
                        >
                          Share Live GPS Ping
                        </button>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {ord.status !== 'picked_up' && ord.status !== 'out_for_delivery' && (
                          <button onClick={() => advancePickup(ord.id, 'picked_up')} className="rounded-xl bg-[#159447] py-2.5 text-xs font-extrabold text-white">
                            1. Bought from Shop
                          </button>
                        )}
                        {ord.status !== 'out_for_delivery' && (
                          <button onClick={() => advancePickup(ord.id, 'out_for_delivery')} className="rounded-xl bg-[#087333] py-2.5 text-xs font-extrabold text-white">
                            2. Out for Delivery
                          </button>
                        )}
                      </div>

                      <div className="rounded-2xl border border-[#E4E9E6] bg-[#F7F9F7] p-4 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#202020]">
                          <KeyRound className="h-4 w-4 text-[#159447]" /> Handover Verification (Ask Customer OTP)
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <input
                            value={otpMap[ord.id] || ''}
                            onChange={(e) => setOtpMap((m) => ({ ...m, [ord.id]: e.target.value }))}
                            placeholder="4-digit Customer OTP"
                            className="rounded-xl border border-[#E4E9E6] bg-white px-3 py-2 text-xs font-bold tracking-widest outline-none"
                          />
                          <input
                            value={proofNoteMap[ord.id] || ''}
                            onChange={(e) => setProofNoteMap((m) => ({ ...m, [ord.id]: e.target.value }))}
                            placeholder="Optional handover note"
                            className="rounded-xl border border-[#E4E9E6] bg-white px-3 py-2 text-xs outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-3">
                          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#E4E9E6] bg-white px-3 py-1.5 text-[11px] font-bold">
                            <Camera className="h-3.5 w-3.5 text-[#159447]" /> Upload Proof Photo
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const dataUrl = await fileToCompactDataUrl(file, 360, 0.72);
                                setProofImgMap((m) => ({ ...m, [ord.id]: dataUrl }));
                                toast('Proof photo attached');
                              }}
                            />
                          </label>
                          {proofImgMap[ord.id] && <span className="text-[11px] font-bold text-[#159447]">Photo ready</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => markDelivered(ord.id)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#159447] py-3 text-xs font-extrabold text-white hover:bg-[#087333]"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Complete Delivery (+₹40)
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Completed History */}
            {tab === 'history' && (
              <div className="space-y-3">
                {data.completedDeliveries.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-dashed border-[#CBD5CF] p-10 text-center text-xs text-[#5C635F]">
                    No completed deliveries yet.
                  </div>
                ) : (
                  data.completedDeliveries.map((ord) => (
                    <div key={ord.id} className="flex items-center justify-between rounded-2xl bg-white border border-[#E4E9E6] p-4 text-xs">
                      <div>
                        <div className="font-extrabold text-[#202020]">{ord.orderNumber}</div>
                        <div className="text-[#5C635F]">
                          {ord.items.length} items · {ord.addressSnapshot.area} · {formatDateTime(ord.deliveredAt || ord.updatedAt)}
                        </div>
                      </div>
                      <span className="rounded-xl bg-[#EAF6EF] px-3 py-1 font-extrabold text-[#087333]">+₹40</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
