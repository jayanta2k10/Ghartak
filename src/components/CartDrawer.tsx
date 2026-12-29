import { useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/constants';

export function CartDrawer() {
  const navigate = useNavigate();
  const {
    cart,
    cartOpen,
    setCartOpen,
    cartCount,
    cartSubtotal,
    cartMrpTotal,
    cartGst,
    storeSettings,
    updateCartQty,
    removeFromCart,
    selectedArea,
  } = useStore();

  if (!cartOpen) return null;

  const freeAbove = storeSettings?.freeDeliveryAbove ?? 299;
  const baseDeliveryFee = storeSettings?.deliveryCharge ?? 25;
  const deliveryCharge = cartSubtotal >= freeAbove || cartSubtotal === 0 ? 0 : baseDeliveryFee;
  const remainingForFree = Math.max(0, freeAbove - cartSubtotal);
  const savings = Math.max(0, cartMrpTotal - cartSubtotal);
  const total = cartSubtotal + deliveryCharge + cartGst;
  const minOrder = storeSettings?.minOrderValue ?? 99;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="flex-1" onClick={() => setCartOpen(false)} />
      <aside className="animate-drawer flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E9E6] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFD600] text-[#202020]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#202020]">Your Basket</h2>
              <p className="text-xs text-[#5C635F]">
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · Delivering to {selectedArea}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="rounded-full p-2 text-[#5C635F] hover:bg-[#F7F9F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#EAF6EF] text-[#159447]">
              <ShoppingBag className="h-10 w-10" />
            </div>
            <h3 className="font-display text-lg font-extrabold text-[#202020]">Your cart is empty</h3>
            <p className="mt-1 text-sm text-[#5C635F] max-w-xs">
              Add farm-fresh veggies, Purabi milk, or Assam staples to get them delivered in minutes.
            </p>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="mt-5 rounded-xl bg-[#159447] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#087333]"
            >
              Start Shopping
            </button>
          </div>
        ) : (
          <>
            <div className="border-b border-[#E4E9E6] bg-[#EAF6EF] px-5 py-3">
              {remainingForFree > 0 ? (
                <>
                  <p className="text-xs font-semibold text-[#087333]">
                    Add <span className="font-extrabold">{formatINR(remainingForFree)}</span> more for FREE delivery!
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-[#159447] transition-all duration-300"
                      style={{ width: `${Math.min(100, (cartSubtotal / freeAbove) * 100)}%` }}
                    />
                  </div>
                </>
              ) : (
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#087333]">
                  <Sparkles className="h-3.5 w-3.5 text-[#159447]" /> You unlocked FREE delivery across {selectedArea}!
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {cart.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#E4E9E6] p-2.5"
                >
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="h-16 w-16 shrink-0 rounded-xl bg-[#F7F9F7] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="truncate font-display text-sm font-bold text-[#202020]">{product.name}</h4>
                    <p className="text-[11px] text-[#5C635F]">{product.unit}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#202020]">{formatINR(product.price * quantity)}</span>
                      {product.mrp > product.price && (
                        <span className="text-[11px] text-[#7A837D] line-through">
                          {formatINR(product.mrp * quantity)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      aria-label={`Remove ${product.name}`}
                      className="text-[#9CA3AF] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="inline-flex items-center rounded-xl bg-[#159447] text-white">
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, quantity - 1)}
                        className="px-2 py-1 hover:bg-[#087333] rounded-l-xl"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-bold">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, quantity + 1)}
                        className="px-2 py-1 hover:bg-[#087333] rounded-r-xl"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E4E9E6] bg-[#F7F9F7] p-5 space-y-2.5">
              {savings > 0 && (
                <div className="rounded-xl bg-[#FFF6BF] px-3 py-1.5 text-center text-xs font-bold text-[#6A5200]">
                  You save {formatINR(savings)} on this order
                </div>
              )}
              <div className="space-y-1 text-xs text-[#5C635F]">
                <div className="flex justify-between">
                  <span>Item Subtotal</span>
                  <span className="font-semibold text-[#202020]">{formatINR(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery Charge</span>
                  <span className="font-semibold text-[#087333]">
                    {deliveryCharge === 0 ? 'FREE' : formatINR(deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Estimated GST</span>
                  <span className="font-semibold text-[#202020]">{formatINR(cartGst)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E4E9E6] pt-2 text-sm font-extrabold text-[#202020]">
                  <span>Total Payable</span>
                  <span>{formatINR(total)}</span>
                </div>
              </div>

              {cartSubtotal < minOrder && (
                <p className="text-[11px] font-semibold text-[#B45309]">
                  Add {formatINR(minOrder - cartSubtotal)} more to meet the minimum order of {formatINR(minOrder)}.
                </p>
              )}

              <button
                type="button"
                disabled={cartSubtotal < minOrder}
                onClick={() => {
                  setCartOpen(false);
                  navigate('/checkout');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#087333] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
              >
                Proceed to Checkout ({formatINR(total)})
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
