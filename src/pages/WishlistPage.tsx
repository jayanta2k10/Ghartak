import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { user, openAuthModal, products, wishlist } = useStore();
  const saved = products.filter((p) => wishlist.includes(p.id));

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Heart className="mx-auto h-12 w-12 text-[#159447] mb-3" />
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Sign in to see your wishlist</h1>
        <button onClick={openAuthModal} className="mt-5 rounded-xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
          Sign in with Google
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#202020] mb-1">My Wishlist</h1>
      <p className="text-sm text-[#5C635F] mb-6">{saved.length} saved essentials</p>
      {saved.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#CBD5CF] bg-[#F7F9F7] px-6 py-16 text-center">
          <p className="text-sm font-semibold text-[#5C635F]">Tap the heart icon on any product to save it here.</p>
          <Link to="/" className="mt-4 inline-block rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-bold text-white">
            Explore Groceries
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {saved.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </main>
  );
}
