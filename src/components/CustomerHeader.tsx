import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Search,
  ShoppingCart,
  Truck,
  User,
  Zap,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/constants';

export function CustomerHeader() {
  const navigate = useNavigate();
  const {
    selectedArea,
    setSelectedArea,
    resetLocationGate,
    storeSettings,
    searchQuery,
    setSearchQuery,
    cartCount,
    cartSubtotal,
    setCartOpen,
    wishlist,
    user,
    profile,
    openAuthModal,
    logout,
  } = useStore();

  const [areaOpen, setAreaOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const areas = storeSettings?.serviceAreas || [
    'Pathali Pahar',
    'Bandardewa',
    'Banderdewa Gate',
    'Harmoti',
    'Harmoti Tiniali',
    'Harmoti Gaon',
  ];

  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('/category/all');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E9E6] bg-white/95 backdrop-blur-md no-print">
      <div className="bg-[#087333] text-white text-[11px] font-semibold">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 gap-2">
          <div className="flex items-center gap-1.5 truncate">
            <Zap className="h-3.5 w-3.5 fill-[#FFD600] text-[#FFD600] shrink-0" />
            <span className="truncate">
              {storeSettings?.etaBannerText || 'Shop-to-door delivery: Pathali Pahar to Harmoti'}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-4 shrink-0">
            <span>Free delivery above {formatINR(storeSettings?.freeDeliveryAbove ?? 299)}</span>
            {profile?.role === 'admin' && (
              <Link to="/admin" className="text-[#FFD600] hover:underline flex items-center gap-1">
                <LayoutDashboard className="h-3 w-3" /> Admin Panel
              </Link>
            )}
            {(profile?.role === 'delivery' || profile?.role === 'admin') && (
              <Link to="/delivery" className="text-[#FFD600] hover:underline flex items-center gap-1">
                <Truck className="h-3 w-3" /> Delivery App
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 md:flex-nowrap md:gap-5">
        <BrandLogo size="md" />

        <div className="relative">
          <button
            type="button"
            onClick={() => setAreaOpen((v) => !v)}
            className="flex items-center gap-2 rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3 py-2 text-left transition hover:border-[#159447]"
          >
            <MapPin className="h-4 w-4 text-[#159447] shrink-0" />
            <div className="leading-tight">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#087333]">
                Local Shop Pickup
              </div>
              <div className="flex items-center gap-1 text-xs font-extrabold text-[#202020]">
                <span className="max-w-[125px] truncate">{selectedArea}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#5C635F]" />
              </div>
            </div>
          </button>

          {areaOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setAreaOpen(false)} />
              <div className="absolute left-0 top-full z-20 mt-2 w-64 rounded-2xl border border-[#E4E9E6] bg-white p-2 shadow-xl animate-pop">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5C635F]">
                  Pathali Pahar ↔ Harmoti
                </div>
                {areas.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => {
                      setSelectedArea(a);
                      setAreaOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      selectedArea === a
                        ? 'bg-[#EAF6EF] text-[#087333]'
                        : 'text-[#202020] hover:bg-[#F7F9F7]'
                    }`}
                  >
                    <span>{a}</span>
                    {selectedArea === a && <span className="h-2 w-2 rounded-full bg-[#159447]" />}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setAreaOpen(false);
                    resetLocationGate();
                  }}
                  className="mt-1 w-full rounded-xl border-t border-[#E4E9E6] px-3 py-2 text-left text-[11px] font-bold text-[#159447] hover:bg-[#EAF6EF]"
                >
                  Re-check GPS location
                </button>
              </div>
            </>
          )}
        </div>

        {/* Search Input */}
        <form onSubmit={onSearchSubmit} className="relative order-3 w-full md:order-none md:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C635F]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='Search "Joha rice", "milk", "tomatoes", "Assam tea"...'
            className="w-full rounded-2xl border border-[#E4E9E6] bg-[#F7F9F7] py-2.5 pl-10 pr-4 text-sm text-[#202020] placeholder-[#7A837D] outline-none transition focus:border-[#159447] focus:bg-white focus:ring-2 focus:ring-[#159447]/15"
          />
        </form>

        {/* Actions */}
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className="relative hidden sm:flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E9E6] text-[#202020] hover:border-[#159447] hover:text-[#159447] transition"
          >
            <Heart className="h-4.5 w-4.5" />
            {wishlist.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#FFD600] px-1 text-[10px] font-extrabold text-[#202020]">
                {wishlist.length}
              </span>
            )}
          </Link>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-10 items-center gap-2 rounded-xl border border-[#E4E9E6] px-2.5 text-xs font-bold text-[#202020] hover:border-[#159447] transition"
              >
                {profile?.photoURL ? (
                  <img src={profile.photoURL} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EAF6EF] text-[#087333]">
                    <User className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="hidden lg:inline max-w-[90px] truncate">
                  {profile?.displayName?.split(' ')[0] || 'Account'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#5C635F]" />
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-2xl border border-[#E4E9E6] bg-white p-2 shadow-xl animate-pop">
                    <div className="border-b border-[#E4E9E6] px-3 py-2 mb-1">
                      <div className="truncate text-xs font-extrabold text-[#202020]">{profile?.displayName}</div>
                      <div className="truncate text-[11px] text-[#5C635F]">{profile?.email}</div>
                      <span className="mt-1 inline-block rounded-full bg-[#EAF6EF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#087333]">
                        {profile?.role || 'customer'}
                      </span>
                    </div>
                    <Link
                      to="/orders"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#202020] hover:bg-[#F7F9F7]"
                    >
                      <Package className="h-4 w-4 text-[#159447]" /> My Orders & Tracking
                    </Link>
                    <Link
                      to="/account"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#202020] hover:bg-[#F7F9F7]"
                    >
                      <User className="h-4 w-4 text-[#159447]" /> Profile & Addresses
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#202020] hover:bg-[#F7F9F7]"
                    >
                      <Heart className="h-4 w-4 text-[#159447]" /> Wishlist ({wishlist.length})
                    </Link>
                    {profile?.role === 'admin' && (
                      <Link
                        to="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#087333] bg-[#EAF6EF]/60 hover:bg-[#EAF6EF] mt-1"
                      >
                        <LayoutDashboard className="h-4 w-4" /> Admin Dashboard
                      </Link>
                    )}
                    {(profile?.role === 'delivery' || profile?.role === 'admin') && (
                      <Link
                        to="/delivery"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#6A5200] bg-[#FFF6BF]/60 hover:bg-[#FFF6BF] mt-1"
                      >
                        <Truck className="h-4 w-4" /> Delivery Dashboard
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="h-10 rounded-xl border border-[#E4E9E6] bg-white px-4 text-xs font-extrabold text-[#202020] hover:border-[#159447] hover:text-[#159447] transition"
            >
              Login
            </button>
          )}

          {/* Blinkit-style Cart Pill */}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex h-10 items-center gap-2 rounded-xl bg-[#159447] px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#087333] active:scale-95"
          >
            <ShoppingCart className="h-4 w-4" />
            {cartCount > 0 ? (
              <span className="flex items-center gap-1.5">
                <span className="rounded bg-[#FFD600] px-1.5 py-0.5 text-[10px] font-black text-[#202020]">
                  {cartCount}
                </span>
                <span>{formatINR(cartSubtotal)}</span>
              </span>
            ) : (
              <span className="hidden sm:inline">My Cart</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
