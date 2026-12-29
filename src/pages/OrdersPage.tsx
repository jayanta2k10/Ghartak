import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import { STATUS_BADGE, formatDateTime, formatINR } from '../lib/constants';
import type { Order } from '../types';

export function OrdersPage() {
  const { user, openAuthModal } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<{ orders: Order[] }>('/api/orders/mine', {}, true)
      .then((res) => setOrders(res.orders))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load orders.'))
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Package className="mx-auto h-12 w-12 text-[#159447] mb-3" />
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Sign in to view your orders</h1>
        <p className="mt-2 text-sm text-[#5C635F]">Track active deliveries live and download GST invoices.</p>
        <button onClick={openAuthModal} className="mt-5 rounded-xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
          Sign in with Google
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#202020]">My Orders</h1>
        <p className="text-sm text-[#5C635F]">Click any order to track it live on the Harmoti map or view its invoice.</p>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#CBD5CF] bg-[#F7F9F7] px-6 py-16 text-center">
          <Package className="mx-auto h-10 w-10 text-[#9CA3AF] mb-2" />
          <h3 className="font-display text-lg font-extrabold text-[#202020]">No orders yet</h3>
          <p className="mt-1 text-sm text-[#5C635F]">Your first 12-minute Harmoti delivery is just a click away!</p>
          <Link to="/" className="mt-4 inline-block rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-bold text-white">
            Shop Now
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const badge = STATUS_BADGE[ord.status] || STATUS_BADGE.placed;
            return (
              <Link
                key={ord.id}
                to={`/orders/${ord.id}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E4E9E6] bg-white p-5 transition hover:border-[#159447]/60 hover:shadow-md"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold text-[#202020]">{ord.orderNumber}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="text-xs text-[#5C635F]">
                    {formatDateTime(ord.createdAt)} · {ord.items.length} item(s) · {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus})
                  </div>
                  <div className="flex -space-x-2 pt-1">
                    {ord.items.slice(0, 4).map((it) => (
                      <img key={it.productId} src={it.imageUrl} alt={it.productName} className="h-9 w-9 rounded-lg border-2 border-white bg-[#F7F9F7] object-cover" />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2">
                  <span className="font-display text-lg font-extrabold text-[#087333]">{formatINR(ord.totalAmount)}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#159447]">
                    Track & Details <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
