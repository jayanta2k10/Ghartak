import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function AuthModal() {
  const { showAuthModal, closeAuthModal, signInWithGoogle, authError, showPopupFallback } = useStore();
  if (!showAuthModal) return null;

  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') standaloneUrl.hostname = 'localhost';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
      <div className="animate-pop relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in"
          className="absolute right-4 top-4 rounded-full p-2 text-[#5C635F] hover:bg-[#F7F9F7]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <img
            src="/images/logo-mark.png"
            alt="GHARTAK"
            className="h-14 w-14 rounded-2xl shadow-md mb-3"
          />
          <h2 className="font-display text-2xl font-extrabold text-[#202020]">Sign in to GHARTAK</h2>
          <p className="mt-1.5 text-sm text-[#5C635F] max-w-xs">
            Save addresses, wishlist favourites, place instant orders, and track deliveries live across Harmoti.
          </p>

          {authError && (
            <div role="alert" className="mt-4 w-full rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-2xl border border-[#D4DCD7] bg-white px-5 py-3.5 text-sm font-bold text-[#202020] shadow-xs transition hover:border-[#159447] hover:bg-[#F7F9F7] active:scale-[0.99]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Sign in with Google
          </button>

          {showPopupFallback && (
            <a
              href={standaloneUrl.toString()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#159447] underline"
            >
              Open in Browser to Sign In <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#EAF6EF] px-3 py-2 text-[11px] font-medium text-[#087333]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Protected role-based sessions for Customers, Admins & Delivery Partners.
          </div>
        </div>
      </div>
    </div>
  );
}
