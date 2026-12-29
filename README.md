# GHARTAK — Anything in Minutes

Quick-commerce grocery delivery platform serving the **Pathali Pahar – Bandardewa – Harmoti** corridor (NH-15, Assam / Arunachal border).

GHARTAK operates on a **local grocery shop pickup model** (no dark store): customers order online, admins manage operations from anywhere, and delivery partners see the full shopping list, buy fresh items from local partner grocery shops, check items off as purchased, and deliver directly to the customer's door with OTP verification.

## Platforms

- **Customer Storefront (`/`)** — Mandatory location gate (GPS + 6-digit Indian pincode verification), Blinkit/Zepto-inspired catalog across 12 categories, product search & filters, wishlist, cart drawer, checkout with GPS auto-detect & live India Post pincode autofill (max 4 saved addresses), coupons (`GHARTAK50`, `FRESH10`, `ASSAM25`), GST calculation, COD / online demo payment, and live 7-stage order tracking with Google Maps.
- **Admin Console (`/admin`)** — Protected Super Admin (`jayantasaha201084@gmail.com`) and delegated **Sub-Admins** with granular per-section permissions (`overview`, `products`, `orders`, `customers`, `delivery`, `business`, `reports`). Includes KPIs & charts, product/category CRUD with image compression, order management & rider assignment, printable GST invoices, customer blocking, delivery fleet add/pause/remove controls, **Admins & Roles** management, coupons/banners/corridor settings, and CSV inventory reports.
- **Delivery Partner App (`/delivery`)** — Mobile-first shop-and-deliver dashboard with Online/Offline toggle, full shopping list & delivery details on incoming/active orders, interactive **"Bought" checklist**, Google Maps route navigation, live GPS ping, delivery proof photo upload, 4-digit customer OTP handover verification (with attempt lockout), and earnings history.

## Service Corridor

- **Areas:** Pathali Pahar, Bandardewa, Banderdewa Gate, Harmoti, Harmoti Tiniali, Harmoti Gaon
- **PIN Codes:** `784160`, `784163`, `791123`, `791109`
- Customers outside the corridor are politely blocked at the Location Gate.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide Icons, `@vis.gl/react-google-maps`
- **Backend:** Node.js (ESM) + Express (`server.js`), Zod validation, Firebase Admin SDK
- **Database & Auth:** Cloud Firestore Enterprise (`ghartak-db`) + Firebase Auth (Google Sign-In) + hardened `firestore.rules`
- **Hosting:** Google Cloud Run (`asia-east1`)

## Local Development

```bash
npm install
npm run build
npm run server   # API server on http://localhost:3001
npm run dev      # Vite dev server with /api proxy on http://localhost:5173
```

Create a local `.env` (gitignored — never commit secrets):

```env
VITE_GOOGLE_MAPS_API_KEY=<client-key>
VITE_GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID
GOOGLE_MAPS_API_KEY=<server-key>
ADMIN_EMAILS=jayantasaha201084@gmail.com
```