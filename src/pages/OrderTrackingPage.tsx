import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, KeyRound, Phone, Printer, Truck, XCircle } from 'lucide-react';
import { db } from '../lib/firebase';
import { apiFetch } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { ORDER_STAGES, STATUS_BADGE, formatDateTime, formatINR, stageIndex } from '../lib/constants';
import { TrackingMap } from '../components/TrackingMap';
import type { DeliveryTracking, Order } from '../types';

export function OrderTrackingPage() {
  const { id } = useParams();
  const { user, openAuthModal, storeSettings, toast } = useStore();
  const [order, setOrder] = useState<Order | null>(null);
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [polyline, setPolyline] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!user || !id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    apiFetch<{ order: Order; tracking: DeliveryTracking | null }>(`/api/orders/${id}`, {}, true)
      .then((res) => {
        if (cancelled) return;
        setOrder(res.order);
        setTracking(res.tracking);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load order.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Real-time Firestore tracking updates gated inside authenticated session
    const unsubOrder = onSnapshot(
      doc(db, 'orders', id),
      (snap) => {
        if (snap.exists()) setOrder({ id: snap.id, ...(snap.data() as Omit<Order, 'id'>) });
      },
      () => undefined
    );
    const unsubTrack = onSnapshot(
      doc(db, 'deliveryTracking', id),
      (snap) => {
        if (snap.exists()) setTracking(snap.data() as DeliveryTracking);
      },
      () => undefined
    );

    return () => {
      cancelled = true;
      unsubOrder();
      unsubTrack();
    };
  }, [user, id]);

  // Fetch route polyline via server proxy when pickup + dropoff coordinates exist
  useEffect(() => {
    if (!tracking?.pickupLocation || !tracking?.dropoffLocation) return;
    fetch('/api/routes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: tracking.pickupLocation,
        destination: tracking.dropoffLocation,
        travelMode: 'TWO_WHEELER',
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const enc = d?.routes?.[0]?.polyline?.encodedPolyline;
        if (enc) setPolyline(enc);
      })
      .catch(() => undefined);
  }, [tracking?.pickupLocation?.lat, tracking?.dropoffLocation?.lat]);

  const handleCancel = async () => {
    if (!order || !window.confirm('Cancel this order and refund/restore stock?')) return;
    setCancelling(true);
    try {
      await apiFetch(`/api/orders/${order.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'Cancelled by customer' }) }, true);
      toast('Order cancelled and stock restored.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not cancel order.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Sign in to track your order</h1>
        <button onClick={openAuthModal} className="mt-5 rounded-xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
          Sign in with Google
        </button>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 space-y-4">
        <div className="skeleton h-40 rounded-3xl" />
        <div className="skeleton h-72 rounded-3xl" />
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p role="alert" className="text-sm font-bold text-[#991B1B]">{error || 'Order not found.'}</p>
        <Link to="/orders" className="mt-4 inline-block rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-bold text-white">
          Back to Orders
        </Link>
      </main>
    );
  }

  const badge = STATUS_BADGE[order.status] || STATUS_BADGE.placed;
  const activeStage = stageIndex(order.status);
  const canCancel = ['placed', 'confirmed'].includes(order.status);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Link to="/orders" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C635F] hover:text-[#159447]">
          <ArrowLeft className="h-4 w-4" /> All Orders
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E9E6] bg-white px-3.5 py-2 text-xs font-bold text-[#202020] hover:border-[#159447]"
          >
            <Printer className="h-3.5 w-3.5" /> Print Invoice
          </button>
          {canCancel && (
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2]"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel Order
            </button>
          )}
        </div>
      </div>

      {/* Header Card */}
      <section className="rounded-3xl border border-[#E4E9E6] bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold text-[#202020]">Order {order.orderNumber}</h1>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${badge.bg} ${badge.text}`}>
                {badge.label}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5C635F]">
              Placed {formatDateTime(order.createdAt)} · {order.addressSnapshot.area}, Assam
            </p>
          </div>

          {order.deliveryOtp && order.status !== 'delivered' && order.status !== 'cancelled' && (
            <div className="rounded-2xl border-2 border-dashed border-[#159447] bg-[#FFFCE6] px-4 py-2.5 flex items-center gap-3">
              <KeyRound className="h-5 w-5 text-[#087333]" />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C635F]">Share Delivery OTP</div>
                <div className="font-display text-xl font-extrabold tracking-widest text-[#087333]">
                  {order.deliveryOtp}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 7-Stage Progress Timeline */}
        {order.status !== 'cancelled' && order.status !== 'rejected' ? (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {ORDER_STAGES.map((st, idx) => {
              const done = activeStage >= idx;
              const current = activeStage === idx;
              return (
                <div
                  key={st.status}
                  className={`rounded-2xl border p-3 transition ${
                    current
                      ? 'border-[#159447] bg-[#EAF6EF] ring-2 ring-[#159447]/20'
                      : done
                      ? 'border-[#159447]/40 bg-[#F4FBF6]'
                      : 'border-[#E4E9E6] bg-[#F9FBFA] opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-extrabold text-[#5C635F]">0{idx + 1}</span>
                    <CheckCircle2 className={`h-4 w-4 ${done ? 'text-[#159447]' : 'text-[#CBD5CF]'}`} />
                  </div>
                  <div className="font-display text-xs font-extrabold text-[#202020] leading-tight">{st.short}</div>
                  <div className="text-[10px] text-[#5C635F] mt-1 leading-snug">{st.desc}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl bg-[#FEF2F2] p-4 text-sm font-semibold text-[#991B1B]">
            This order was {order.status}. {order.refundReason ? `Reason: ${order.refundReason}` : ''}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Live Map */}
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-3xl border border-[#E4E9E6] bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#202020] flex items-center gap-2">
                  <Truck className="h-4.5 w-4.5 text-[#159447]" /> Live Delivery Map
                </h2>
                <p className="text-xs text-[#5C635F]">
                  {tracking?.etaMinutes ? `Estimated arrival: ~${tracking.etaMinutes} mins` : 'Tracking shop-to-door route'}
                </p>
              </div>
              {order.deliveryExecutiveName && (
                <div className="flex items-center gap-3 rounded-2xl bg-[#F7F9F7] px-3.5 py-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#202020]">{order.deliveryExecutiveName}</div>
                    <div className="text-[10px] text-[#5C635F]">GHARTAK Partner</div>
                  </div>
                  {order.deliveryExecutivePhone && (
                    <a
                      href={`tel:${order.deliveryExecutivePhone}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#159447] text-white"
                      aria-label="Call rider"
                    >
                      <Phone className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <TrackingMap
              pickup={tracking?.pickupLocation}
              dropoff={tracking?.dropoffLocation}
              rider={
                order.deliveryExecutiveId && tracking?.currentLocation
                  ? { ...tracking.currentLocation, name: order.deliveryExecutiveName || 'Delivery Partner' }
                  : null
              }
              encodedPolyline={polyline || tracking?.encodedPolyline}
              height="360px"
            />
          </section>
        </div>

        {/* Invoice & Summary */}
        <aside className="rounded-3xl border border-[#E4E9E6] bg-white p-5 space-y-4">
          <div className="border-b border-[#E4E9E6] pb-3">
            <h2 className="font-display text-base font-extrabold text-[#202020]">Tax Invoice Summary</h2>
            <p className="text-[11px] text-[#5C635F]">GSTIN: {storeSettings?.gstin || '18AABCG1234K1Z5'}</p>
          </div>

          <div className="text-xs text-[#5C635F] space-y-0.5">
            <div className="font-bold text-[#202020]">{order.addressSnapshot.recipientName}</div>
            <div>{order.addressSnapshot.addressLine}</div>
            <div>{order.addressSnapshot.area}, {order.addressSnapshot.city} - {order.addressSnapshot.pincode}</div>
            <div>{order.addressSnapshot.phone}</div>
          </div>

          <div className="space-y-2 border-t border-[#E4E9E6] pt-3">
            {order.items.map((it) => (
              <div key={it.productId} className="flex justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#202020] truncate">{it.productName}</div>
                  <div className="text-[#5C635F]">{it.quantity} × {formatINR(it.unitPrice)} {it.gstPercent > 0 ? `(GST ${it.gstPercent}%)` : ''}</div>
                </div>
                <span className="font-bold text-[#202020] shrink-0">{formatINR(it.lineTotal)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-[#E4E9E6] pt-3 text-xs text-[#5C635F]">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(order.subtotal)}</span></div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-[#159447] font-bold"><span>Discount</span><span>-{formatINR(order.discountAmount)}</span></div>
            )}
            <div className="flex justify-between"><span>Delivery</span><span>{order.deliveryCharge === 0 ? 'FREE' : formatINR(order.deliveryCharge)}</span></div>
            <div className="flex justify-between"><span>GST</span><span>{formatINR(order.gstAmount)}</span></div>
            <div className="flex justify-between border-t border-[#E4E9E6] pt-2 font-display text-base font-extrabold text-[#202020]">
              <span>Grand Total</span><span>{formatINR(order.totalAmount)}</span>
            </div>
            <div className="pt-1 text-[11px]">
              Payment: <span className="font-bold uppercase text-[#202020]">{order.paymentMethod}</span> · Status:{' '}
              <span className="font-bold uppercase text-[#087333]">{order.paymentStatus}</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
