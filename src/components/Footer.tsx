import { Link } from 'react-router-dom';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useStore } from '../context/StoreContext';

export function Footer() {
  const { storeSettings, categories } = useStore();

  return (
    <footer className="mt-16 border-t border-[#E4E9E6] bg-[#087333] text-white no-print">
      <div className="mx-auto max-w-7xl px-4 py-12 grid gap-10 md:grid-cols-4">
        <div className="md:col-span-1">
          <BrandLogo size="md" dark />
          <p className="mt-3 text-xs leading-relaxed text-[#D7F0E0]">
            Your Daily Needs, Delivered Fast. Our delivery partners buy fresh from local grocery shops and deliver
            straight across Pathali Pahar, Bandardewa &amp; Harmoti.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(storeSettings?.serviceAreas || ['Pathali Pahar', 'Bandardewa', 'Banderdewa Gate', 'Harmoti']).map((area) => (
              <span key={area} className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-[#FFD600]">
                {area}
              </span>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold text-[#FFD600] mb-3">Popular Categories</h3>
          <ul className="space-y-2 text-xs text-[#D7F0E0]">
            {categories.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link to={`/category/${c.slug}`} className="hover:text-white transition">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold text-[#FFD600] mb-3">Quick Links</h3>
          <ul className="space-y-2 text-xs text-[#D7F0E0]">
            <li><Link to="/" className="hover:text-white">Home Store</Link></li>
            <li><Link to="/category/all" className="hover:text-white">All Products</Link></li>
            <li><Link to="/orders" className="hover:text-white">Track Your Order</Link></li>
            <li><Link to="/wishlist" className="hover:text-white">Wishlist</Link></li>
            <li><Link to="/account" className="hover:text-white">Account & Addresses</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold text-[#FFD600] mb-3">Service Corridor</h3>
          <ul className="space-y-2.5 text-xs text-[#D7F0E0]">
            <li className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-[#FFD600] shrink-0 mt-0.5" />
              <span>{storeSettings?.storeAddress || 'Partner Grocery Shops, Pathali Pahar – Bandardewa – Harmoti (NH-15)'}</span>
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#FFD600] shrink-0" />
              <span>{storeSettings?.operatingHours || '6:30 AM – 11:00 PM Daily'}</span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#FFD600] shrink-0" />
              <span>{storeSettings?.supportPhone || '+91 98640 12345'}</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#FFD600] shrink-0" />
              <span>{storeSettings?.supportEmail || 'help@ghartak.in'}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 py-4 text-[11px] text-[#BFE6CE]">
          <span>© {new Date().getFullYear()} GHARTAK — Anything in Minutes. All rights reserved.</span>
          <span>Pathali Pahar · Bandardewa · Harmoti · PINs: 784163, 791123, 784160</span>
        </div>
      </div>
    </footer>
  );
}
