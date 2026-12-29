import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';

export function CategoryPage() {
  const { slug = 'all' } = useParams();
  const [params] = useSearchParams();
  const filterPreset = params.get('filter') || '';
  const { categories, products, searchQuery, setSearchQuery, catalogLoading } = useStore();
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'discount'>('popular');
  const [inStockOnly, setInStockOnly] = useState(false);

  const activeCategory = categories.find((c) => c.slug === slug);

  const filtered = useMemo(() => {
    let list = [...products];
    if (slug && slug !== 'all') {
      list = list.filter((p) => p.categoryId === slug);
    }
    if (filterPreset === 'bestseller') list = list.filter((p) => p.isBestSeller);
    if (filterPreset === 'offer') list = list.filter((p) => p.isSpecialOffer);
    if (filterPreset === 'recommended') list = list.filter((p) => p.isRecommended);
    if (filterPreset === 'recent') list = list.filter((p) => p.isRecentlyAdded);

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    if (inStockOnly) list = list.filter((p) => p.isAvailable && p.stock > 0);

    if (sortBy === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'discount') list.sort((a, b) => b.discountPercent - a.discountPercent);
    else list.sort((a, b) => (b.isBestSeller ? 1 : 0) - (a.isBestSeller ? 1 : 0));

    return list;
  }, [products, slug, filterPreset, searchQuery, inStockOnly, sortBy]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      {/* Category Pills Rail */}
      <div className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
        <Link
          to="/category/all"
          className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${
            slug === 'all'
              ? 'border-[#159447] bg-[#159447] text-white'
              : 'border-[#E4E9E6] bg-white text-[#202020] hover:border-[#159447]'
          }`}
        >
          All Aisles
        </Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            to={`/category/${c.slug}`}
            className={`shrink-0 flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
              slug === c.slug
                ? 'border-[#159447] bg-[#159447] text-white'
                : 'border-[#E4E9E6] bg-white text-[#202020] hover:border-[#159447]'
            }`}
          >
            <img src={c.imageUrl} alt="" className="h-5 w-5 rounded-full object-cover bg-white" />
            <span>{c.name}</span>
          </Link>
        ))}
      </div>

      {/* Heading + Filters */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E9E6] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#202020]">
            {activeCategory
              ? activeCategory.name
              : filterPreset === 'offer'
              ? 'Special Offers & Discounts'
              : filterPreset === 'bestseller'
              ? 'Best-Selling Products'
              : filterPreset === 'recommended'
              ? 'Recommended for You'
              : filterPreset === 'recent'
              ? 'Recently Added'
              : searchQuery
              ? `Search: "${searchQuery}"`
              : 'All Groceries & Essentials'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5C635F]">
            {activeCategory?.description || `${filtered.length} products ready for 12-minute delivery in Harmoti`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E4E9E6] px-3 py-2 text-xs font-semibold text-[#202020]">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#159447]"
            />
            In stock only
          </label>
          <div className="flex items-center gap-1.5 rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3 py-2 text-xs font-semibold">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#159447]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="bg-transparent outline-none font-bold text-[#202020]"
            >
              <option value="popular">Popular</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Biggest Discount</option>
            </select>
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="rounded-xl bg-[#FFF6BF] px-3 py-2 text-xs font-bold text-[#6A5200]"
            >
              Clear search
            </button>
          )}
        </div>
      </div>

      {catalogLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton h-[270px] rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#CBD5CF] bg-[#F7F9F7] px-6 py-16 text-center">
          <h3 className="font-display text-lg font-extrabold text-[#202020]">No matching products found</h3>
          <p className="mt-1 text-sm text-[#5C635F]">Try another search term or explore all Harmoti aisles.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setInStockOnly(false);
            }}
            className="mt-4 rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-bold text-white"
          >
            Show All Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
          {filtered.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </main>
  );
}
