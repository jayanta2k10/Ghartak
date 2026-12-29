import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, ShieldCheck, Sparkles, Tag, Truck, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { formatINR } from '../lib/constants';

export function HomePage() {
  const { categories, products, banners, coupons, catalogLoading, catalogError, refreshCatalog, toast, storeSettings } =
    useStore();
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const id = setInterval(() => setSlideIdx((i) => (i + 1) % banners.length), 5500);
    return () => clearInterval(id);
  }, [banners.length]);

  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 10);
  const specialOffers = products.filter((p) => p.isSpecialOffer).slice(0, 10);
  const recommended = products.filter((p) => p.isRecommended).slice(0, 10);
  const recent = products.filter((p) => p.isRecentlyAdded).slice(0, 10);

  const activeBanner = banners[slideIdx % Math.max(1, banners.length)];

  const copyCoupon = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    toast(`Copied coupon ${code}! Apply at checkout.`);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 pb-10 pt-5 space-y-10">
      {storeSettings && !storeSettings.serviceAvailable && (
        <div role="alert" className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-bold text-[#991B1B]">
          Our Harmoti store is temporarily paused for new orders. You can browse items and check back soon.
        </div>
      )}

      {catalogError && (
        <div role="alert" className="flex items-center justify-between rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          <span>{catalogError}</span>
          <button type="button" onClick={refreshCatalog} className="rounded-lg bg-[#991B1B] px-3 py-1 text-xs font-bold text-white">
            Retry
          </button>
        </div>
      )}

      {/* Hero Promotional Banner Carousel */}
      <section aria-label="Featured promotions">
        {catalogLoading ? (
          <div className="skeleton h-[260px] sm:h-[340px] w-full rounded-3xl" />
        ) : activeBanner ? (
          <div
            className="relative overflow-hidden rounded-3xl min-h-[260px] sm:min-h-[340px] flex items-center shadow-[0_18px_40px_-24px_rgba(8,115,51,0.45)] transition-colors duration-500"
            style={{ backgroundColor: activeBanner.bgColor || '#087333' }}
          >
            <img
              src={activeBanner.imageUrl}
              alt={activeBanner.title}
              className="absolute inset-0 h-full w-full object-cover object-right opacity-95"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  activeBanner.textColor === '#FFFFFF'
                    ? 'linear-gradient(90deg, rgba(8,115,51,0.95) 0%, rgba(8,115,51,0.72) 48%, rgba(8,115,51,0.08) 100%)'
                    : 'linear-gradient(90deg, rgba(255,214,0,0.96) 0%, rgba(255,214,0,0.78) 45%, rgba(255,214,0,0.06) 100%)',
              }}
            />

            <div className="relative z-10 max-w-xl px-6 py-10 sm:px-12">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mb-3"
                style={{
                  backgroundColor: activeBanner.textColor === '#FFFFFF' ? '#FFD600' : '#087333',
                  color: activeBanner.textColor === '#FFFFFF' ? '#202020' : '#FFFFFF',
                }}
              >
                <Zap className="h-3.5 w-3.5" /> {activeBanner.badge}
              </span>
              <h1
                className="font-display text-2xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.12] tracking-tight"
                style={{ color: activeBanner.textColor }}
              >
                {activeBanner.title}
              </h1>
              <p
                className="mt-3 text-sm sm:text-base font-medium leading-relaxed opacity-95 max-w-md"
                style={{ color: activeBanner.textColor }}
              >
                {activeBanner.subtitle}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={activeBanner.ctaLink || '/category/all'}
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold shadow-md transition hover:scale-[1.02] active:scale-95"
                  style={{
                    backgroundColor: activeBanner.textColor === '#FFFFFF' ? '#FFD600' : '#159447',
                    color: activeBanner.textColor === '#FFFFFF' ? '#202020' : '#FFFFFF',
                  }}
                >
                  {activeBanner.ctaText}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/category/all"
                  className="inline-flex items-center gap-1.5 rounded-2xl border px-4 py-3 text-xs font-bold backdrop-blur-xs transition hover:opacity-90"
                  style={{
                    borderColor: activeBanner.textColor === '#FFFFFF' ? 'rgba(255,255,255,0.4)' : 'rgba(32,32,32,0.25)',
                    color: activeBanner.textColor,
                  }}
                >
                  Browse all {products.length} items
                </Link>
              </div>
            </div>

            {banners.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => (i - 1 + banners.length) % banners.length)}
                  aria-label="Previous banner"
                  className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#202020] shadow hover:bg-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => (i + 1) % banners.length)}
                  aria-label="Next banner"
                  className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#202020] shadow hover:bg-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <div className="absolute bottom-4 left-6 sm:left-12 z-10 flex gap-2">
                  {banners.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      aria-label={`Banner ${i + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        i === slideIdx ? 'w-7 bg-[#FFD600]' : 'w-2 bg-white/55'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* Trust strip */}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Clock, title: 'Shop-to-Door Delivery', desc: 'Pathali Pahar ↔ Bandardewa ↔ Harmoti' },
            { icon: Sparkles, title: 'Picked Fresh from Shops', desc: 'Bought handpicked after you order' },
            { icon: Truck, title: `Free Delivery ≥ ${formatINR(storeSettings?.freeDeliveryAbove ?? 299)}`, desc: 'Zero hidden handling fees' },
            { icon: ShieldCheck, title: 'Verified Quality & GST', desc: 'Easy refunds & OTP handover' },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-3 rounded-2xl border border-[#E4E9E6] bg-[#F7F9F7] px-3.5 py-3"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EF] text-[#159447]">
                <item.icon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-xs font-extrabold text-[#202020]">{item.title}</div>
                <div className="truncate text-[11px] text-[#5C635F]">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Zepto-style 12 Categories Grid */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#202020]">Shop by Category</h2>
            <p className="text-xs sm:text-sm text-[#5C635F]">Explore all 12 daily essential aisles</p>
          </div>
          <Link to="/category/all" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#159447] hover:underline">
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {catalogLoading
            ? Array.from({ length: 12 }).map((_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-2xl" />)
            : categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="group flex flex-col items-center rounded-2xl border border-[#E4E9E6] p-2.5 text-center transition hover:-translate-y-0.5 hover:border-[#159447]/50 hover:shadow-md"
                  style={{ backgroundColor: cat.tint || '#F7F9F7' }}
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-white">
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <span className="mt-2 font-display text-[11px] sm:text-xs font-bold text-[#202020] leading-tight line-clamp-2">
                    {cat.name}
                  </span>
                </Link>
              ))}
        </div>
      </section>

      {/* Active Coupon Strip */}
      {coupons.length > 0 && (
        <section>
          <div className="grid gap-3 md:grid-cols-3">
            {coupons.slice(0, 3).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => copyCoupon(c.code)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[#159447] bg-[#FFFCE6] px-4 py-3 text-left transition hover:bg-[#FFF6BF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#159447] text-[#FFD600]">
                    <Tag className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-[#202020] truncate">{c.title}</div>
                    <div className="text-[11px] text-[#5C635F] truncate">{c.description}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-[#087333] px-2.5 py-1 text-[11px] font-extrabold text-[#FFD600]">
                  {c.code}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Product Rails */}
      <ProductSection title="Best-Selling in Harmoti" subtitle="Daily staples loved by your neighbours" products={bestSellers} loading={catalogLoading} link="/category/all?filter=bestseller" />
      <ProductSection title="Special Offers & Discounts" subtitle="Fresh savings across groceries & pantry" products={specialOffers} loading={catalogLoading} link="/category/all?filter=offer" />
      <ProductSection title="Recommended for You" subtitle="Handpicked combinations for everyday cooking" products={recommended} loading={catalogLoading} link="/category/all?filter=recommended" />
      <ProductSection title="Recently Added" subtitle="New arrivals available from local partner shops" products={recent} loading={catalogLoading} link="/category/all?filter=recent" />
    </main>
  );
}

function ProductSection({
  title,
  subtitle,
  products,
  loading,
  link,
}: {
  title: string;
  subtitle: string;
  products: ReturnType<typeof useStore>['products'];
  loading: boolean;
  link: string;
}) {
  if (!loading && products.length === 0) return null;

  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#202020]">{title}</h2>
          <p className="text-xs sm:text-sm text-[#5C635F]">{subtitle}</p>
        </div>
        <Link to={link} className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-[#159447] hover:underline">
          See All <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-[270px] rounded-2xl" />)
          : products.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}
