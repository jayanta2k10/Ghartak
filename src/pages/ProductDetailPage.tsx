import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Heart, Minus, Plus, ShieldCheck, Star, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { formatINR } from '../lib/constants';

export function ProductDetailPage() {
  const { id } = useParams();
  const { products, catalogLoading, getCartQty, addToCart, updateCartQty, wishlist, toggleWishlist, selectedArea } =
    useStore();

  const product = products.find((p) => p.id === id);

  if (catalogLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="skeleton h-[420px] rounded-3xl" />
      </main>
    );
  }

  if (!product) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Product not found</h1>
        <p className="mt-2 text-sm text-[#5C635F]">It may be out of stock or unavailable in {selectedArea}.</p>
        <Link to="/" className="mt-5 inline-block rounded-xl bg-[#159447] px-5 py-2.5 text-sm font-bold text-white">
          Back to Store
        </Link>
      </main>
    );
  }

  const qty = getCartQty(product.id);
  const wished = wishlist.includes(product.id);
  const outOfStock = !product.isAvailable || product.stock <= 0;
  const related = products.filter((p) => p.categoryId === product.categoryId && p.id !== product.id).slice(0, 5);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 space-y-12">
      <div>
        <Link
          to={`/category/${product.categoryId}`}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#5C635F] hover:text-[#159447]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to {product.categoryName}
        </Link>

        <div className="grid gap-8 md:grid-cols-2 rounded-3xl border border-[#E4E9E6] bg-white p-5 sm:p-8 shadow-xs">
          <div className="relative overflow-hidden rounded-2xl bg-[#F7F9F7] aspect-square">
            {product.discountPercent > 0 && (
              <span className="absolute left-4 top-4 rounded-xl bg-[#FFD600] px-3 py-1 text-xs font-extrabold text-[#202020] shadow-xs">
                {product.discountPercent}% OFF
              </span>
            )}
            <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
          </div>

          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-[#EAF6EF] px-3 py-1 text-[#087333] inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> 12 Mins in {selectedArea}
              </span>
              <span className="rounded-full bg-[#FFF6BF] px-3 py-1 text-[#6A5200] inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-[#FFD600] text-[#D97706]" /> {product.rating.toFixed(1)} ({product.reviewCount})
              </span>
              {product.gstPercent > 0 && (
                <span className="rounded-full bg-[#F7F9F7] border border-[#E4E9E6] px-2.5 py-1 text-[#5C635F]">
                  +{product.gstPercent}% GST
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-[#202020]">{product.name}</h1>
            <p className="mt-1 text-sm font-semibold text-[#5C635F]">Pack size: {product.unit} · SKU: {product.sku}</p>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="font-display text-3xl font-extrabold text-[#087333]">{formatINR(product.price)}</span>
              {product.mrp > product.price && (
                <>
                  <span className="text-lg text-[#7A837D] line-through">{formatINR(product.mrp)}</span>
                  <span className="rounded-lg bg-[#EAF6EF] px-2 py-0.5 text-xs font-bold text-[#159447]">
                    Save {formatINR(product.mrp - product.price)}
                  </span>
                </>
              )}
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#464D49]">{product.description}</p>

            <div className="mt-5 flex items-center gap-2 text-xs font-bold">
              {outOfStock ? (
                <span className="text-[#DC2626]">Currently out of stock</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#159447]">
                  <CheckCircle2 className="h-4 w-4" /> Available ({product.stock} ready via local shops)
                </span>
              )}
            </div>

            <div className="mt-6 flex items-center gap-3">
              {outOfStock ? (
                <button disabled className="flex-1 rounded-2xl bg-[#E5E7EB] py-3.5 text-sm font-bold text-[#6B7280]">
                  Out of Stock
                </button>
              ) : qty === 0 ? (
                <button
                  type="button"
                  onClick={() => addToCart(product, 1)}
                  className="flex-1 rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#087333]"
                >
                  Add to Cart — {formatINR(product.price)}
                </button>
              ) : (
                <div className="flex flex-1 items-center justify-between rounded-2xl bg-[#159447] px-4 py-2 text-white shadow-md">
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, qty - 1)}
                    className="rounded-xl bg-white/15 p-2 hover:bg-white/25"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-extrabold">{qty} in cart</span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, qty + 1)}
                    className="rounded-xl bg-white/15 p-2 hover:bg-white/25"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E4E9E6] text-[#202020] hover:border-[#E11D48] transition"
              >
                <Heart className={`h-5 w-5 ${wished ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 border-t border-[#E4E9E6] pt-5 text-xs">
              <div className="flex items-start gap-2.5">
                <Truck className="h-4.5 w-4.5 text-[#159447] shrink-0" />
                <div>
                  <div className="font-bold text-[#202020]">Fast Doorstep Drop</div>
                  <div className="text-[#5C635F]">Pathali Pahar, Bandardewa &amp; Harmoti</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4.5 w-4.5 text-[#159447] shrink-0" />
                <div>
                  <div className="font-bold text-[#202020]">Freshness Guaranteed</div>
                  <div className="text-[#5C635F]">Instant refund on damaged items</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-extrabold text-[#202020] mb-4">Related Products</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
            {related.map((r) => <ProductCard key={r.id} product={r} />)}
          </div>
        </section>
      )}
    </main>
  );
}
