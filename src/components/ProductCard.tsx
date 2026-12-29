import { Link } from 'react-router-dom';
import { Clock, Heart, Minus, Plus, Star } from 'lucide-react';
import type { Product } from '../types';
import { formatINR } from '../lib/constants';
import { useStore } from '../context/StoreContext';

export function ProductCard({ product }: { product: Product }) {
  const { getCartQty, addToCart, updateCartQty, wishlist, toggleWishlist } = useStore();
  const qty = getCartQty(product.id);
  const wished = wishlist.includes(product.id);
  const outOfStock = !product.isAvailable || product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= (product.lowStockThreshold || 10);

  return (
    <article className="group relative flex flex-col rounded-2xl border border-[#E4E9E6] bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#159447]/40 hover:shadow-[0_10px_28px_-14px_rgba(8,115,51,0.28)]">
      {product.discountPercent > 0 && (
        <span className="absolute left-2.5 top-2.5 z-10 rounded-lg bg-[#FFD600] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#202020] shadow-xs">
          {product.discountPercent}% OFF
        </span>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          toggleWishlist(product.id);
        }}
        aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
        className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#5C635F] shadow-xs backdrop-blur transition hover:scale-105 hover:text-[#159447]"
      >
        <Heart className={`h-4 w-4 ${wished ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
      </button>

      <Link
        to={`/product/${product.id}`}
        className="relative mb-2.5 flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-[#F7F9F7]"
      >
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
            outOfStock ? 'opacity-45 grayscale' : ''
          }`}
        />
        {outOfStock && (
          <span className="absolute inset-x-3 bottom-3 rounded-lg bg-[#202020]/85 py-1 text-center text-[11px] font-bold text-white">
            Out of Stock
          </span>
        )}
      </Link>

      <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold text-[#5C635F]">
        <span className="inline-flex items-center gap-0.5 rounded bg-[#EAF6EF] px-1.5 py-0.5 text-[#087333]">
          <Clock className="h-2.5 w-2.5" /> 12 MINS
        </span>
        <span className="inline-flex items-center gap-0.5 ml-auto text-[#202020]">
          <Star className="h-2.5 w-2.5 fill-[#FFD600] text-[#FFD600]" />
          {product.rating.toFixed(1)}
        </span>
      </div>

      <Link
        to={`/product/${product.id}`}
        className="font-display text-sm font-bold text-[#202020] leading-snug line-clamp-2 min-h-[2.4rem] hover:text-[#159447]"
      >
        {product.name}
      </Link>

      <div className="mt-1 flex items-center justify-between text-xs text-[#5C635F]">
        <span>{product.unit}</span>
        {lowStock && <span className="text-[10px] font-semibold text-[#B45309]">Only {product.stock} left</span>}
      </div>

      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
        <div className="leading-tight">
          <div className="font-display text-base font-extrabold text-[#202020]">{formatINR(product.price)}</div>
          {product.mrp > product.price && (
            <div className="text-[11px] text-[#7A837D] line-through">{formatINR(product.mrp)}</div>
          )}
        </div>

        {outOfStock ? (
          <button
            type="button"
            disabled
            className="rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3 py-1.5 text-xs font-bold text-[#9CA3AF] cursor-not-allowed"
          >
            SOLD
          </button>
        ) : qty === 0 ? (
          <button
            type="button"
            onClick={() => addToCart(product, 1)}
            className="rounded-xl border border-[#159447] bg-[#EAF6EF] px-4 py-1.5 text-xs font-extrabold text-[#087333] transition hover:bg-[#159447] hover:text-white active:scale-95"
          >
            ADD
          </button>
        ) : (
          <div className="inline-flex items-center rounded-xl bg-[#159447] text-white shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => updateCartQty(product.id, qty - 1)}
              aria-label="Decrease quantity"
              className="px-2 py-1.5 hover:bg-[#087333] transition"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[22px] text-center text-xs font-extrabold">{qty}</span>
            <button
              type="button"
              onClick={() => updateCartQty(product.id, qty + 1)}
              aria-label="Increase quantity"
              className="px-2 py-1.5 hover:bg-[#087333] transition"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
