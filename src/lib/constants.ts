import { OrderStatus } from '../types';

export const HARMOTI_CENTER = { lat: 27.105, lng: 93.838 };

export const CORRIDOR_AREAS = [
  'Pathali Pahar',
  'Bandardewa',
  'Banderdewa Gate',
  'Harmoti',
  'Harmoti Tiniali',
  'Harmoti Gaon',
];

export const CORRIDOR_PINCODES = ['784160', '784163', '791123', '791109'];

export const ORDER_STAGES: { status: OrderStatus; label: string; short: string; desc: string }[] = [
  { status: 'placed', label: 'Order Placed', short: 'Placed', desc: 'Order received and visible to our team.' },
  { status: 'confirmed', label: 'Order Confirmed', short: 'Confirmed', desc: 'Order approved for local shop pickup.' },
  { status: 'preparing', label: 'Shop List Ready', short: 'Shop List', desc: 'Preparing shopping list for partner rider.' },
  { status: 'rider_assigned', label: 'Rider Assigned', short: 'Assigned', desc: 'Delivery partner is buying your items from local shops.' },
  { status: 'picked_up', label: 'Bought from Shop', short: 'Bought', desc: 'All items purchased & checked at the grocery shop.' },
  { status: 'out_for_delivery', label: 'Out for Delivery', short: 'On the Way', desc: 'Speeding straight to your doorstep!' },
  { status: 'delivered', label: 'Delivered', short: 'Delivered', desc: 'Handed over safely. Enjoy your order!' },
];

export const STATUS_BADGE: Record<OrderStatus, { bg: string; text: string; label: string }> = {
  placed: { bg: 'bg-[#FFF6BF]', text: 'text-[#6A5200]', label: 'Order Placed' },
  confirmed: { bg: 'bg-[#E5F2FF]', text: 'text-[#0B4F9A]', label: 'Confirmed' },
  preparing: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]', label: 'Shop List Ready' },
  rider_assigned: { bg: 'bg-[#EDE9FE]', text: 'text-[#5B21B6]', label: 'Rider Shopping' },
  picked_up: { bg: 'bg-[#E0F2FE]', text: 'text-[#0369A1]', label: 'Bought from Shop' },
  out_for_delivery: { bg: 'bg-[#EAF6EF]', text: 'text-[#087333]', label: 'Out for Delivery' },
  delivered: { bg: 'bg-[#159447]', text: 'text-white', label: 'Delivered' },
  cancelled: { bg: 'bg-[#FEE2E2]', text: 'text-[#991B1B]', label: 'Cancelled' },
  rejected: { bg: 'bg-[#F3F4F6]', text: 'text-[#4B5563]', label: 'Rejected' },
};

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function stageIndex(status: OrderStatus): number {
  return ORDER_STAGES.findIndex((s) => s.status === status);
}
