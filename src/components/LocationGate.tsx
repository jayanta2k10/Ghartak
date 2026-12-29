import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, LayoutDashboard, Loader2, LocateFixed, MapPin, MapPinOff, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function LocationGate({ children }: { children: React.ReactNode }) {
  const {
    locationGateStatus,
    locationMessage,
    detectedLocation,
    requestLocationAccess,
    checkPincodeAccess,
    resetLocationGate,
  } = useStore();
  const [pinInput, setPinInput] = useState('');
  const [showPinForm, setShowPinForm] = useState(false);

  if (locationGateStatus === 'allowed') {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#087333] via-[#159447] to-[#0B6A32] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-2xl animate-pop text-center">
        <img src="/images/logo-mark.png" alt="GHARTAK" className="mx-auto h-16 w-16 rounded-2xl shadow-md mb-4" />
        <div className="font-display text-2xl font-extrabold text-[#087333]">
          GHAR<span className="text-[#159447]">TAK</span>
        </div>
        <div className="text-[11px] font-bold uppercase tracking-widest text-[#5C635F] mt-0.5">
          Anything in Minutes
        </div>

        {/* Pending / Initial Gate */}
        {locationGateStatus === 'pending' && (
          <div className="mt-6 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF6BF] text-[#087333]">
              <MapPin className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#202020]">
                Allow your location to shop
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#5C635F] leading-relaxed">
                GHARTAK buys fresh groceries from local shops and delivers strictly along{' '}
                <span className="font-bold text-[#087333]">Pathali Pahar to Harmoti</span> (including{' '}
                <span className="font-bold text-[#087333]">Bandardewa</span>).
              </p>
            </div>

            <button
              type="button"
              onClick={requestLocationAccess}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#159447] py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#087333] active:scale-[0.99]"
            >
              <LocateFixed className="h-4.5 w-4.5" />
              Share My Location & Continue
            </button>

            <button
              type="button"
              onClick={() => setShowPinForm((v) => !v)}
              className="text-xs font-bold text-[#159447] hover:underline"
            >
              {showPinForm ? 'Hide Pincode Check' : 'Check with 6-digit Pincode instead'}
            </button>
          </div>
        )}

        {/* Checking Spinner */}
        {locationGateStatus === 'checking' && (
          <div className="mt-8 mb-4 flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-[#159447]" />
            <p className="text-sm font-bold text-[#202020]">{locationMessage || 'Verifying your location...'}</p>
          </div>
        )}

        {/* Outside Service Corridor */}
        {locationGateStatus === 'outside' && (
          <div className="mt-6 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#991B1B]">
              <MapPinOff className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#991B1B]">
                Sorry, we are not available here
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#5C635F] leading-relaxed">
                {locationMessage ||
                  'We currently deliver only from Pathali Pahar to Harmoti (including Bandardewa).'}
              </p>
              {detectedLocation && (detectedLocation.locality || detectedLocation.city || detectedLocation.pincode) && (
                <div className="mt-3 rounded-xl bg-[#F7F9F7] border border-[#E4E9E6] px-3 py-2 text-[11px] font-semibold text-[#5C635F]">
                  Detected:{' '}
                  {[detectedLocation.locality, detectedLocation.city, detectedLocation.state, detectedLocation.pincode]
                    .filter(Boolean)
                    .join(', ')}
                  {typeof detectedLocation.distanceKm === 'number'
                    ? ` (~${detectedLocation.distanceKm} km from corridor)`
                    : ''}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#FFFCE6] border border-[#F3DC7A] px-3.5 py-2.5 text-[11px] font-bold text-[#6A5200]">
              Active Delivery Corridor: Pathali Pahar · Bandardewa · Harmoti
              <div className="font-semibold mt-0.5">PINs: 784163 · 791123 · 791109 · 784160</div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetLocationGate();
                setShowPinForm(false);
              }}
              className="w-full rounded-2xl bg-[#159447] py-3 text-xs font-extrabold text-white hover:bg-[#087333]"
            >
              Try Checking Location Again
            </button>
          </div>
        )}

        {/* Permission Denied */}
        {locationGateStatus === 'denied' && (
          <div className="mt-6 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#92400E]">
              <AlertCircle className="h-7 w-7" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-[#202020]">Location permission needed</h1>
              <p className="mt-1.5 text-xs text-[#5C635F] leading-relaxed">{locationMessage}</p>
            </div>
            <button
              type="button"
              onClick={requestLocationAccess}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#159447] py-3 text-sm font-extrabold text-white hover:bg-[#087333]"
            >
              <LocateFixed className="h-4 w-4" /> Retry GPS Location
            </button>
          </div>
        )}

        {/* Optional Pincode Check Input */}
        {(showPinForm || locationGateStatus === 'denied' || locationGateStatus === 'outside') &&
          locationGateStatus !== 'checking' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                checkPincodeAccess(pinInput);
              }}
              className="mt-4 pt-4 border-t border-[#E4E9E6] flex gap-2"
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit PIN (e.g. 784160)"
                className="flex-1 rounded-xl border border-[#E4E9E6] bg-[#F7F9F7] px-3 py-2.5 text-xs font-bold outline-none focus:border-[#159447]"
              />
              <button
                type="submit"
                disabled={pinInput.length !== 6}
                className="rounded-xl bg-[#FFD600] px-4 py-2.5 text-xs font-extrabold text-[#202020] disabled:opacity-45"
              >
                Check
              </button>
            </form>
          )}

        {/* Subtle staff links so home-based Admins / Riders aren't blocked by customer geofence */}
        <div className="mt-6 pt-4 border-t border-[#E4E9E6] flex items-center justify-center gap-4 text-[11px] font-bold text-[#5C635F]">
          <Link to="/admin" className="inline-flex items-center gap-1 hover:text-[#159447]">
            <LayoutDashboard className="h-3.5 w-3.5" /> Admin Panel
          </Link>
          <span>·</span>
          <Link to="/delivery" className="inline-flex items-center gap-1 hover:text-[#159447]">
            <Truck className="h-3.5 w-3.5" /> Delivery App
          </Link>
        </div>
      </div>
    </div>
  );
}
