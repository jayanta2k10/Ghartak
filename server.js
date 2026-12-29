import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initializeAdminApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  CORRIDOR_ANCHORS,
  CORRIDOR_BOUNDS,
  CORRIDOR_PINCODES,
  DEFAULT_SETTINGS,
  HARMOTI_STORE_LOCATION,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_DELIVERY_EXECUTIVES,
  SEED_PRODUCTS,
  SERVICE_AREAS,
  buildSeedOrders,
} from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(__dirname, '.env'));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || 'ghartak-db';

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeAdminApp({
        projectId: PROJECT_ID,
        credential: applicationDefault(),
      });

const adminAuth = getAdminAuth(adminApp);
const db = getAdminFirestore(adminApp, DATABASE_ID);

const SUPER_ADMIN_EMAIL = 'jayantasaha201084@gmail.com';
const ALL_ADMIN_PERMS = ['overview', 'products', 'orders', 'customers', 'delivery', 'business', 'reports'];
const VALID_PERMS_SET = new Set(ALL_ADMIN_PERMS);

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestAnchor(lat, lng) {
  let best = CORRIDOR_ANCHORS[0];
  let bestDist = Infinity;
  for (const a of CORRIDOR_ANCHORS) {
    const d = haversineKm(lat, lng, a.lat, a.lng);
    if (d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  return { anchor: best, distanceKm: Math.round(bestDist * 10) / 10 };
}

function isInsideCorridor(lat, lng, bounds = CORRIDOR_BOUNDS) {
  return (
    lat >= bounds.minLat &&
    lat <= bounds.maxLat &&
    lng >= bounds.minLng &&
    lng <= bounds.maxLng
  );
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// ---------- Utility helpers ----------
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const nowIso = () => new Date().toISOString();
const generateOtp = () => String(crypto.randomInt(1000, 9999));

const STAGE_LABELS = {
  placed: 'Order Placed',
  confirmed: 'Order Confirmed',
  preparing: 'Preparing Order',
  rider_assigned: 'Rider Assigned',
  picked_up: 'Picked Up',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

const VALID_STATUS_SET = new Set(Object.keys(STAGE_LABELS));

const RIDER_DELIVERY_FEE = 40;

let seedPromise = null;
async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const settingsSnap = await db.collection('storeSettings').doc('default').get();
      if (settingsSnap.exists) {
        if (settingsSnap.data()?.corridorVersion !== 2) {
          const tsMig = nowIso();
          const mb = db.batch();
          mb.set(
            db.collection('storeSettings').doc('default'),
            {
              storeAddress: DEFAULT_SETTINGS.storeAddress,
              storeLocation: HARMOTI_STORE_LOCATION,
              deliveryRadiusKm: DEFAULT_SETTINGS.deliveryRadiusKm,
              serviceAreas: SERVICE_AREAS,
              allowedPincodes: CORRIDOR_PINCODES,
              corridorBounds: CORRIDOR_BOUNDS,
              etaBannerText: DEFAULT_SETTINGS.etaBannerText,
              corridorVersion: 2,
              updatedAt: tsMig,
            },
            { merge: true }
          );
          const prodSnaps = await db.collection('products').get();
          for (const d of prodSnaps.docs) {
            mb.update(d.ref, { serviceAreas: SERVICE_AREAS, updatedAt: tsMig });
          }
          for (const banner of SEED_BANNERS) {
            mb.set(db.collection('banners').doc(banner.id), banner, { merge: true });
          }
          mb.set(db.collection('coupons').doc('c-ghartak50'), { description: SEED_COUPONS[0].description }, { merge: true });
          await mb.commit();
          console.log('Migrated GHARTAK live settings to Pathali Pahar – Harmoti corridor (v2).');
        }
        return;
      }

      const batch = db.batch();
      const ts = nowIso();

      batch.set(db.collection('storeSettings').doc('default'), {
        ...DEFAULT_SETTINGS,
        updatedAt: ts,
      });

      for (const cat of SEED_CATEGORIES) {
        batch.set(db.collection('categories').doc(cat.id), cat);
      }
      for (const prod of SEED_PRODUCTS) {
        const discountPercent = prod.mrp > prod.price ? Math.round(((prod.mrp - prod.price) / prod.mrp) * 100) : 0;
        batch.set(db.collection('products').doc(prod.id), {
          ...prod,
          discountPercent,
          isAvailable: true,
          serviceAreas: SERVICE_AREAS,
          tags: [prod.categoryName, prod.name.split(' ')[0]],
          createdAt: ts,
          updatedAt: ts,
        });
      }
      for (const banner of SEED_BANNERS) {
        batch.set(db.collection('banners').doc(banner.id), banner);
      }
      for (const coupon of SEED_COUPONS) {
        batch.set(db.collection('coupons').doc(coupon.id), coupon);
      }
      for (const exec of SEED_DELIVERY_EXECUTIVES) {
        batch.set(db.collection('deliveryExecutives').doc(exec.id), {
          ...exec,
          createdAt: ts,
          updatedAt: ts,
        });
      }
      const demoOrders = buildSeedOrders(ts);
      for (const ord of demoOrders) {
        batch.set(db.collection('orders').doc(ord.id), ord);
        for (let i = 0; i < ord.items.length; i += 1) {
          const item = ord.items[i];
          batch.set(db.collection('orderItems').doc(`${ord.id}-${i}`), {
            orderId: ord.id,
            ownerId: ord.ownerId,
            productId: item.productId,
            productName: item.productName,
            categoryId: item.categoryId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            gstAmount: item.gstAmount,
            createdAt: ord.createdAt,
          });
        }
        batch.set(db.collection('payments').doc(`pay-${ord.id}`), {
          orderId: ord.id,
          ownerId: ord.ownerId,
          method: ord.paymentMethod,
          amount: ord.totalAmount,
          status: ord.paymentStatus,
          transactionRef: ord.paymentRef,
          provider: ord.paymentMethod === 'online' ? 'razorpay_sandbox' : 'cod',
          createdAt: ord.createdAt,
          updatedAt: ord.updatedAt,
        });
        batch.set(db.collection('deliveryTracking').doc(ord.id), {
          orderId: ord.id,
          ownerId: ord.ownerId,
          deliveryExecutiveId: ord.deliveryExecutiveId,
          pickupLocation: { ...HARMOTI_STORE_LOCATION, address: DEFAULT_SETTINGS.storeAddress },
          dropoffLocation: {
            lat: ord.addressSnapshot.lat,
            lng: ord.addressSnapshot.lng,
            address: `${ord.addressSnapshot.addressLine}, ${ord.addressSnapshot.area}`,
          },
          currentLocation: ord.status === 'out_for_delivery' ? { lat: 27.1392, lng: 93.8409 } : { ...HARMOTI_STORE_LOCATION },
          encodedPolyline: '',
          etaMinutes: ord.status === 'out_for_delivery' ? 8 : ord.status === 'delivered' ? 0 : 12,
          distanceMeters: 2100,
          status: ord.status,
          updatedAt: ord.updatedAt,
        });
      }

      // Seed demo customer profiles (read-only historical records)
      const demoCustomers = [
        { uid: 'demo-customer-ananya', email: 'ananya.saikia@example.com', displayName: 'Ananya Saikia', phone: '+91 94350 11223' },
        { uid: 'demo-customer-dipankar', email: 'dipankar.h@example.com', displayName: 'Dipankar Hazarika', phone: '+91 94350 44556' },
        { uid: 'demo-customer-mousumi', email: 'mousumi.d@example.com', displayName: 'Mousumi Dutta', phone: '+91 94350 77889' },
      ];
      for (const c of demoCustomers) {
        batch.set(db.collection('users').doc(c.uid), {
          ...c,
          photoURL: '',
          role: 'customer',
          status: 'active',
          wishlist: [],
          createdAt: ts,
          updatedAt: ts,
        });
      }

      await batch.commit();
      console.log('Seeded GHARTAK Harmoti catalog and initial operations data.');
    } catch (err) {
      seedPromise = null;
      console.error('Seed failed (will retry on next request):', err?.message || err);
      throw err;
    }
  })();
  return seedPromise;
}

async function getStoreSettings() {
  const snap = await db.collection('storeSettings').doc('default').get();
  return snap.exists ? snap.data() : DEFAULT_SETTINGS;
}

// ---------- Auth Middleware ----------
async function syncUserProfile(decoded) {
  const uid = decoded.uid;
  const email = String(decoded.email || '').toLowerCase();
  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  const ts = nowIso();

  const emailVerified = decoded.email_verified === true;
  let targetRole = 'customer';
  let isSuperAdmin = false;
  let adminPermissions = [];

  if (email && emailVerified && email === SUPER_ADMIN_EMAIL) {
    targetRole = 'admin';
    isSuperAdmin = true;
    adminPermissions = [...ALL_ADMIN_PERMS, 'admins'];
  } else if (email && emailVerified) {
    const subAdminSnap = await db.collection('admins').where('email', '==', email).limit(1).get();
    if (!subAdminSnap.empty) {
      const sa = subAdminSnap.docs[0].data();
      if (sa.status === 'active') {
        targetRole = 'admin';
        isSuperAdmin = false;
        adminPermissions = Array.isArray(sa.permissions)
          ? sa.permissions.filter((perm) => VALID_PERMS_SET.has(perm))
          : [];
      }
    }
  }

  let linkedExec = null;
  if (email && emailVerified) {
    const execSnap = await db.collection('deliveryExecutives').where('email', '==', email).limit(1).get();
    if (!execSnap.empty) {
      const execDoc = execSnap.docs[0];
      const execData = execDoc.data();
      if ((!execData.uid || execData.uid === uid) && execData.status === 'active') {
        linkedExec = { id: execDoc.id, ...execData };
        if (!execData.uid) {
          await execDoc.ref.update({ uid, updatedAt: ts });
          linkedExec.uid = uid;
        }
        if (targetRole === 'customer') {
          targetRole = 'delivery';
        }
      }
    }
  }

  if (!snap.exists) {
    const profile = {
      uid,
      email,
      displayName: decoded.name || email.split('@')[0] || 'GHARTAK User',
      phone: '',
      photoURL: decoded.picture || '',
      role: targetRole,
      status: 'active',
      wishlist: [],
      createdAt: ts,
      updatedAt: ts,
    };
    await userRef.set(profile);
    return {
      profile: { ...profile, isSuperAdmin, permissions: adminPermissions },
      deliveryExecutive: linkedExec,
      isSuperAdmin,
      adminPermissions,
    };
  }

  const existing = snap.data();
  const updates = {};
  if (existing.role !== targetRole) {
    updates.role = targetRole;
  }
  if (!existing.photoURL && decoded.picture) updates.photoURL = decoded.picture;
  if (Object.keys(updates).length > 0) {
    updates.updatedAt = ts;
    await userRef.update(updates);
  }
  return {
    profile: { ...existing, ...updates, isSuperAdmin, permissions: adminPermissions },
    deliveryExecutive: linkedExec,
    isSuperAdmin,
    adminPermissions,
  };
}

async function verifyAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    const token = header.slice(7).trim();
    if (!token) return res.status(401).json({ error: 'Missing ID token.' });
    const decoded = await adminAuth.verifyIdToken(token);
    const { profile, deliveryExecutive, isSuperAdmin, adminPermissions } = await syncUserProfile(decoded);
    if (profile.status === 'blocked' && !isSuperAdmin) {
      return res.status(403).json({ error: 'Your account has been temporarily blocked. Please contact GHARTAK support.' });
    }
    req.user = decoded;
    req.userProfile = profile;
    req.deliveryExecutive = deliveryExecutive;
    req.isSuperAdmin = isSuperAdmin;
    req.adminPermissions = adminPermissions;
    return next();
  } catch (err) {
    console.error('Auth error:', err?.message || err);
    return res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.userProfile?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin permission required.' });
  }
  return next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.isSuperAdmin) {
    return res.status(403).json({ error: 'Super Admin permission required.' });
  }
  return next();
}

function requirePermission(perm) {
  return (req, res, next) => {
    if (req.userProfile?.role !== 'admin') {
      return res.status(403).json({ error: 'Admin permission required.' });
    }
    if (req.isSuperAdmin || (Array.isArray(req.adminPermissions) && req.adminPermissions.includes(perm))) {
      return next();
    }
    return res.status(403).json({ error: `Missing "${perm}" admin permission.` });
  };
}

function hasAdminPerm(req, perm) {
  if (req.isSuperAdmin) return true;
  return req.userProfile?.role === 'admin' && Array.isArray(req.adminPermissions) && req.adminPermissions.includes(perm);
}

function canManageDeliveries(req) {
  return hasAdminPerm(req, 'delivery') || hasAdminPerm(req, 'orders');
}

function requireDeliveryOrAdmin(req, res, next) {
  if (canManageDeliveries(req)) return next();
  if (req.userProfile?.role !== 'delivery' || req.deliveryExecutive?.status !== 'active') {
    return res.status(403).json({ error: 'Active delivery executive permission required.' });
  }
  return next();
}

function redactOrderForRider(order, { includeContact = false } = {}) {
  const { deliveryOtp, customerEmail, paymentRef, ...rest } = order;
  if (!includeContact) {
    return {
      ...rest,
      customerPhone: '',
      addressSnapshot: {
        label: order.addressSnapshot?.label || 'Home',
        area: order.addressSnapshot?.area || '',
        city: order.addressSnapshot?.city || '',
        state: order.addressSnapshot?.state || '',
        pincode: order.addressSnapshot?.pincode || '',
        lat: order.addressSnapshot?.lat,
        lng: order.addressSnapshot?.lng,
      },
    };
  }
  return rest;
}

const mapsHits = new Map();
function mapsRateLimit(req, res, next) {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'local';
  const key = String(ip).split(',')[0].trim();
  const now = Date.now();
  const win = mapsHits.get(key) || { count: 0, resetAt: now + 60000 };
  if (now > win.resetAt) {
    win.count = 0;
    win.resetAt = now + 60000;
  }
  win.count += 1;
  mapsHits.set(key, win);
  if (mapsHits.size > 500) {
    for (const [k, v] of mapsHits.entries()) {
      if (now > v.resetAt) mapsHits.delete(k);
    }
  }
  if (win.count > 30) {
    return res.status(429).json({ error: 'Too many location requests. Please wait a moment.' });
  }
  return next();
}

// ---------- Health & Public Catalog ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ghartak', project: PROJECT_ID, database: DATABASE_ID });
});

app.get('/api/catalog', async (req, res) => {
  try {
    await ensureSeeded();
    const area = typeof req.query.area === 'string' ? req.query.area.trim() : '';
    const [catsSnap, prodsSnap, bannersSnap, couponsSnap, settings] = await Promise.all([
      db.collection('categories').orderBy('sortOrder', 'asc').get(),
      db.collection('products').get(),
      db.collection('banners').orderBy('sortOrder', 'asc').get(),
      db.collection('coupons').where('isActive', '==', true).get(),
      getStoreSettings(),
    ]);

    const categories = catsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.isActive !== false);
    const products = prodsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => {
        if (!area) return true;
        if (!Array.isArray(p.serviceAreas) || p.serviceAreas.length === 0) return true;
        return p.serviceAreas.includes(area);
      });
    const banners = bannersSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => b.isActive !== false);
    const coupons = couponsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        code: data.code,
        title: data.title,
        description: data.description,
        discountType: data.discountType,
        discountValue: data.discountValue,
        minOrderValue: data.minOrderValue,
        maxDiscount: data.maxDiscount,
      };
    });

    res.json({ categories, products, banners, storeSettings: settings, coupons });
  } catch (err) {
    console.error('Catalog error:', err);
    res.status(500).json({ error: 'Unable to load store catalog right now.' });
  }
});

// ---------- Google Maps Platform Backend Proxy (Server Key ONLY) ----------
const TRAVEL_MODES = new Set(['DRIVE', 'WALK', 'BICYCLE', 'TRANSIT', 'TWO_WHEELER']);
const MODE_ALIAS = { DRIVING: 'DRIVE', WALKING: 'WALK', BICYCLING: 'BICYCLE' };
const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,256}$/;
const LEGACY_STATUS = {
  INVALID_REQUEST: 400,
  REQUEST_DENIED: 403,
  NOT_FOUND: 404,
  DATA_NOT_AVAILABLE: 404,
  OVER_DAILY_LIMIT: 429,
  OVER_QUERY_LIMIT: 429,
};

const toLatLng = (c) => {
  const latitude = c?.latitude ?? c?.lat;
  const longitude = c?.longitude ?? c?.lng;
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 && Number.isFinite(longitude) && Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : null;
};

const toWaypoint = (w) => {
  if (typeof w === 'string' && w.trim() && w.length <= 300) return { address: w.trim() };
  const placeId = typeof w?.placeId === 'string' ? w.placeId.replace(/^places\//, '') : '';
  if (PLACE_ID_RE.test(placeId)) return { placeId };
  const latLng = toLatLng(w);
  return latLng ? { location: { latLng } } : null;
};

async function forwardMaps(res, { url, fieldMask, body }) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Missing GOOGLE_MAPS_API_KEY on server.' });
  try {
    const u = new URL(url);
    const isLegacy = u.hostname === 'maps.googleapis.com' && u.pathname.startsWith('/maps/api/');
    if (isLegacy) u.searchParams.set('key', apiKey);
    const resp = await fetch(u, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(!isLegacy ? { 'X-Goog-Api-Key': apiKey } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({ error: data?.error?.message ?? data?.error_message ?? 'Maps API error.' });
    }
    if (isLegacy && typeof data?.status === 'string' && data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      return res.status(LEGACY_STATUS[data.status] ?? 502).json({ error: data.error_message || `Maps API error (${data.status}).` });
    }
    return res.status(200).json(data);
  } catch {
    return res.status(502).json({ error: 'Failed to reach Google Maps API.' });
  }
}

app.get('/api/geocode', mapsRateLimit, (req, res) => {
  const address = typeof req.query?.address === 'string' ? req.query.address.trim() : '';
  if (!address || address.length > 300) return res.status(400).json({ error: 'address (1-300 chars) required.' });
  const u = new URL('https://geocode.googleapis.com/v4/geocode/address');
  u.searchParams.set('address.addressLines', address);
  return forwardMaps(res, { url: u.toString(), fieldMask: 'results.placeId,results.formattedAddress,results.location,results.viewport' });
});

app.post('/api/places/search', mapsRateLimit, (req, res) => {
  const textQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!textQuery || textQuery.length > 200) return res.status(400).json({ error: 'query (1-200 chars) required.' });
  const radius = Math.min(Math.max(Number(req.body?.radiusMeters) || 8000, 1), 50000);
  const center = toLatLng(req.body?.center) || { latitude: HARMOTI_STORE_LOCATION.lat, longitude: HARMOTI_STORE_LOCATION.lng };
  return forwardMaps(res, {
    url: 'https://places.googleapis.com/v1/places:searchText',
    fieldMask: 'places.id,places.displayName,places.formattedAddress,places.location',
    body: { textQuery, pageSize: 8, locationBias: { circle: { center, radius } } },
  });
});

app.post('/api/places/autocomplete', mapsRateLimit, (req, res) => {
  const input = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
  if (input.length < 2 || input.length > 200) return res.status(400).json({ error: 'input (2-200 chars) required.' });
  const sessionToken = typeof req.body?.sessionToken === 'string' && req.body.sessionToken.length <= 128 ? req.body.sessionToken : undefined;
  return forwardMaps(res, {
    url: 'https://places.googleapis.com/v1/places:autocomplete',
    fieldMask: 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
    body: {
      input,
      locationBias: { circle: { center: { latitude: HARMOTI_STORE_LOCATION.lat, longitude: HARMOTI_STORE_LOCATION.lng }, radius: 20000 } },
      ...(sessionToken ? { sessionToken } : {}),
    },
  });
});

app.get('/api/places/:placeId', mapsRateLimit, (req, res) => {
  const placeId = String(req.params.placeId).replace(/^places\//, '');
  if (!PLACE_ID_RE.test(placeId)) return res.status(400).json({ error: 'Invalid placeId.' });
  const u = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  if (typeof req.query.sessionToken === 'string' && req.query.sessionToken.length <= 128) {
    u.searchParams.set('sessionToken', req.query.sessionToken);
  }
  return forwardMaps(res, { url: u.toString(), fieldMask: 'id,displayName,formattedAddress,location,viewport' });
});

// Free public Indian Pincode lookup (no API key needed) + corridor check
app.get('/api/pincode/:pin', mapsRateLimit, async (req, res) => {
  const pin = String(req.params.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    return res.status(400).json({ error: 'Enter a valid 6-digit Indian pincode.' });
  }
  try {
    const settings = await getStoreSettings();
    const allowedPins = Array.isArray(settings.allowedPincodes) && settings.allowedPincodes.length > 0
      ? settings.allowedPincodes
      : CORRIDOR_PINCODES;
    const resp = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
    const payload = await resp.json().catch(() => null);
    const first = Array.isArray(payload) ? payload[0] : null;
    if (!first || first.Status !== 'Success' || !Array.isArray(first.PostOffice) || first.PostOffice.length === 0) {
      return res.status(404).json({ error: `Pincode ${pin} not found in India Post directory.` });
    }
    const pos = first.PostOffice;
    const areas = pos.map((po) => ({
      name: po.Name,
      block: po.Block || po.Taluk || '',
      branchType: po.BranchType || '',
      district: po.District || '',
      state: po.State || '',
    }));
    const inServiceArea = allowedPins.includes(pin);
    return res.json({
      pincode: pin,
      city: pos[0].District || pos[0].Division || '',
      district: pos[0].District || '',
      state: pos[0].State || '',
      country: pos[0].Country || 'India',
      areas,
      inServiceArea,
      serviceAreas: settings.serviceAreas || SERVICE_AREAS,
    });
  } catch {
    return res.status(502).json({ error: 'Unable to verify pincode right now. Please try again.' });
  }
});

// Live GPS Location Gate & Reverse Geocode (Pathali Pahar <-> Bandardewa <-> Harmoti)
app.get('/api/location/check', mapsRateLimit, async (req, res) => {
  const rawLat = typeof req.query.lat === 'string' ? req.query.lat.trim() : '';
  const rawLng = typeof req.query.lng === 'string' ? req.query.lng.trim() : '';
  if (!rawLat || !rawLng) {
    return res.status(400).json({ error: 'Valid numeric lat and lng are required.' });
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Valid numeric lat and lng are required.' });
  }
  let settings = DEFAULT_SETTINGS;
  try {
    settings = await getStoreSettings();
  } catch {
    return res.status(500).json({ error: 'Unable to load service area settings.' });
  }
  const bounds = settings.corridorBounds || CORRIDOR_BOUNDS;
  const inServiceArea = isInsideCorridor(lat, lng, bounds);
  const { anchor, distanceKm } = findNearestAnchor(lat, lng);

  let city = inServiceArea ? anchor.city : '';
  let state = inServiceArea ? anchor.state : '';
  let locality = inServiceArea ? anchor.name : '';
  let addressLine = '';
  let detectedPincode = inServiceArea ? anchor.pincode : '';

  // Try free reverse geocoding API for authentic locality/city/state display
  try {
    const revResp = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`
    );
    if (revResp.ok) {
      const rev = await revResp.json().catch(() => null);
      if (rev) {
        city = rev.city || rev.locality || rev.principalSubdivision || city;
        state = rev.principalSubdivision || state;
        locality = rev.locality || rev.city || locality;
        if (rev.postcode && /^\d{6}$/.test(String(rev.postcode))) {
          detectedPincode = String(rev.postcode);
        }
        addressLine = [rev.locality, rev.city].filter(Boolean).join(', ');
      }
    }
  } catch {
    // Non-fatal; corridor math still authoritative
  }

  return res.json({
    inServiceArea,
    nearestArea: inServiceArea ? anchor.name : null,
    distanceKm,
    lat,
    lng,
    city,
    state,
    locality: locality || anchor.name,
    addressLine,
    suggestedPincode: detectedPincode,
    serviceAreas: settings.serviceAreas || SERVICE_AREAS,
    allowedPincodes: settings.allowedPincodes || CORRIDOR_PINCODES,
    message: inServiceArea
      ? `Great! We deliver to ${anchor.name} and nearby along Pathali Pahar – Harmoti.`
      : 'Sorry, GHARTAK is not available in your area yet. We currently deliver only from Pathali Pahar to Harmoti (including Bandardewa).',
  });
});

app.post('/api/routes', mapsRateLimit, (req, res) => {
  const origin = toWaypoint(req.body?.origin);
  const destination = toWaypoint(req.body?.destination);
  const raw = req.body?.travelMode === undefined ? 'TWO_WHEELER' : typeof req.body.travelMode === 'string' ? req.body.travelMode.toUpperCase() : '';
  const travelMode = MODE_ALIAS[raw] ?? raw;
  if (!origin || !destination || !TRAVEL_MODES.has(travelMode)) {
    return res.status(400).json({ error: 'Valid origin, destination, and travelMode required.' });
  }
  return forwardMaps(res, {
    url: 'https://routes.googleapis.com/directions/v2:computeRoutes',
    fieldMask: 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    body: { origin, destination, travelMode },
  });
});

// ---------- Auth & Account Routes ----------
app.post('/api/auth/sync', verifyAuth, async (req, res) => {
  await ensureSeeded();
  res.json({
    profile: req.userProfile,
    deliveryExecutive: req.deliveryExecutive,
    isSuperAdmin: req.isSuperAdmin,
    permissions: req.adminPermissions,
  });
});

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().default(''),
});

app.patch('/api/account/profile', verifyAuth, async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid profile details.' });
  const ts = nowIso();
  await db.collection('users').doc(req.user.uid).update({
    displayName: parsed.data.displayName,
    phone: parsed.data.phone,
    updatedAt: ts,
  });
  res.json({ ...req.userProfile, ...parsed.data, updatedAt: ts });
});

app.post('/api/account/wishlist', verifyAuth, async (req, res) => {
  const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
  if (!productId || productId.length > 80) return res.status(400).json({ error: 'Invalid productId.' });
  const userRef = db.collection('users').doc(req.user.uid);
  const snap = await userRef.get();
  const current = Array.isArray(snap.data()?.wishlist) ? [...new Set(snap.data().wishlist)] : [];
  const adding = !current.includes(productId);
  if (adding && current.length >= 200) {
    return res.status(400).json({ error: 'Wishlist limit (200 items) reached.' });
  }
  const next = adding ? [...current, productId] : current.filter((id) => id !== productId);
  await userRef.update({ wishlist: next, updatedAt: nowIso() });
  res.json({ wishlist: next });
});

// ---------- Saved Addresses (Max 4 per customer) ----------
const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(20),
  addressLine: z.string().trim().min(4).max(300),
  landmark: z.string().trim().max(150).optional().default(''),
  area: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80).optional().default('Lakhimpur'),
  state: z.string().trim().min(2).max(80).optional().default('Assam'),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  lat: z.number().min(-90).max(90).optional().default(27.1365),
  lng: z.number().min(-180).max(180).optional().default(93.837),
  isDefault: z.boolean().optional().default(false),
});

app.get('/api/addresses', verifyAuth, async (req, res) => {
  const snap = await db.collection('addresses').where('ownerId', '==', req.user.uid).get();
  const addresses = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  res.json({ addresses });
});

app.post('/api/addresses', verifyAuth, async (req, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
  const existing = await db.collection('addresses').where('ownerId', '==', req.user.uid).get();
  if (existing.size >= 4) {
    return res.status(400).json({ error: 'Maximum 4 saved addresses allowed. Please delete one to add a new address.' });
  }
  const ts = nowIso();
  const batch = db.batch();
  const shouldDefault = existing.empty || parsed.data.isDefault;
  if (shouldDefault) {
    for (const docSnap of existing.docs) {
      if (docSnap.data().isDefault) batch.update(docSnap.ref, { isDefault: false });
    }
  }
  const ref = db.collection('addresses').doc();
  const data = { ownerId: req.user.uid, ...parsed.data, isDefault: shouldDefault, createdAt: ts };
  batch.set(ref, data);
  await batch.commit();
  res.status(201).json({ address: { id: ref.id, ...data } });
});

app.patch('/api/addresses/:id', verifyAuth, async (req, res) => {
  const ref = db.collection('addresses').doc(req.params.id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().ownerId !== req.user.uid) {
    return res.status(404).json({ error: 'Address not found.' });
  }
  const parsed = addressSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid address update.' });
  const batch = db.batch();
  if (parsed.data.isDefault) {
    const all = await db.collection('addresses').where('ownerId', '==', req.user.uid).get();
    for (const d of all.docs) {
      if (d.id !== ref.id && d.data().isDefault) batch.update(d.ref, { isDefault: false });
    }
  }
  batch.update(ref, parsed.data);
  await batch.commit();
  res.json({ address: { id: ref.id, ...snap.data(), ...parsed.data } });
});

app.delete('/api/addresses/:id', verifyAuth, async (req, res) => {
  const ref = db.collection('addresses').doc(req.params.id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().ownerId !== req.user.uid) {
    return res.status(404).json({ error: 'Address not found.' });
  }
  await ref.delete();
  res.json({ ok: true });
});

// ---------- Coupons Validation ----------
app.post('/api/coupons/validate', verifyAuth, async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const subtotal = Number(req.body?.subtotal ?? 0);
  if (!code) return res.status(400).json({ error: 'Enter a coupon code.' });
  if (!Number.isFinite(subtotal) || subtotal < 0) return res.status(400).json({ error: 'Invalid subtotal.' });
  const snap = await db.collection('coupons').where('code', '==', code).limit(1).get();
  if (snap.empty) return res.status(404).json({ error: 'Invalid coupon code.' });
  const coupon = { id: snap.docs[0].id, ...snap.docs[0].data() };
  if (!coupon.isActive) return res.status(400).json({ error: 'This coupon is currently inactive.' });
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This coupon has expired.' });
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return res.status(400).json({ error: 'Coupon usage limit reached.' });
  }
  if (subtotal < coupon.minOrderValue) {
    return res.status(400).json({ error: `Minimum order value for ${code} is ₹${coupon.minOrderValue}.` });
  }
  const raw = coupon.discountType === 'percent' ? (subtotal * coupon.discountValue) / 100 : coupon.discountValue;
  const discountAmount = round2(Math.min(raw, coupon.maxDiscount || raw, subtotal));
  res.json({
    coupon: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderValue: coupon.minOrderValue,
      maxDiscount: coupon.maxDiscount,
    },
    discountAmount,
  });
});

// ---------- Atomic Order Creation & Customer Orders ----------
const createOrderSchema = z.object({
  addressId: z.string().trim().min(1).max(100),
  items: z.array(z.object({ productId: z.string().min(1).max(80), quantity: z.number().int().min(1).max(50) })).min(1).max(50),
  couponCode: z.string().trim().max(30).nullable().optional(),
  paymentMethod: z.enum(['online', 'cod']),
  paymentRef: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(300).optional().default(''),
});

app.post('/api/orders', verifyAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order data.' });
  const { addressId, items, couponCode, paymentMethod, paymentRef, notes } = parsed.data;

  try {
    const settings = await getStoreSettings();
    if (!settings.serviceAvailable) {
      return res.status(503).json({ error: 'GHARTAK store is temporarily paused for new orders. Please check back shortly.' });
    }
    if (paymentMethod === 'cod' && !settings.codEnabled) {
      return res.status(400).json({ error: 'Cash on Delivery is currently disabled. Please pay online.' });
    }

    const addrSnap = await db.collection('addresses').doc(addressId).get();
    if (!addrSnap.exists || addrSnap.data().ownerId !== req.user.uid) {
      return res.status(400).json({ error: 'Selected delivery address was not found.' });
    }
    const addr = addrSnap.data();
    const allowedPins = Array.isArray(settings.allowedPincodes) && settings.allowedPincodes.length > 0
      ? settings.allowedPincodes
      : CORRIDOR_PINCODES;
    const areaAllowed = Array.isArray(settings.serviceAreas) && settings.serviceAreas.includes(addr.area);
    const pinAllowed = allowedPins.includes(String(addr.pincode || '').trim());
    if (!areaAllowed && !pinAllowed) {
      return res.status(400).json({ error: `Sorry, we deliver only between Pathali Pahar and Harmoti (including Bandardewa).` });
    }

    const couponQuery = couponCode
      ? await db.collection('coupons').where('code', '==', couponCode.toUpperCase()).limit(1).get()
      : null;

    const ts = nowIso();
    const orderNumber = `GHT-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;
    const deliveryOtp = generateOtp();

    const aggMap = new Map();
    for (const item of items) {
      aggMap.set(item.productId, (aggMap.get(item.productId) || 0) + item.quantity);
    }
    const aggregatedItems = Array.from(aggMap.entries()).map(([productId, quantity]) => ({ productId, quantity }));

    const createdOrder = await db.runTransaction(async (tx) => {
      const productRefs = aggregatedItems.map((i) => db.collection('products').doc(i.productId));
      const productSnaps = await tx.getAll(...productRefs);

      let subtotal = 0;
      let gstAmount = 0;
      const itemSnapshots = [];
      const stockUpdates = [];

      for (let i = 0; i < aggregatedItems.length; i += 1) {
        const snap = productSnaps[i];
        if (!snap.exists) throw Object.assign(new Error('One of the items in your cart no longer exists.'), { status: 400 });
        const prod = snap.data();
        const qty = aggregatedItems[i].quantity;
        if (!prod.isAvailable) {
          throw Object.assign(new Error(`"${prod.name}" is currently unavailable.`), { status: 400 });
        }
        if (Array.isArray(prod.serviceAreas) && prod.serviceAreas.length > 0 && !prod.serviceAreas.includes(addr.area) && !pinAllowed) {
          throw Object.assign(new Error(`"${prod.name}" is not available in ${addr.area}.`), { status: 400 });
        }
        if ((prod.stock || 0) < qty) {
          throw Object.assign(new Error(`Only ${prod.stock || 0} left in stock for "${prod.name}".`), { status: 409 });
        }
        const unitPrice = Number(prod.price);
        const lineTotal = round2(unitPrice * qty);
        const itemGst = round2((lineTotal * (Number(prod.gstPercent) || 0)) / 100);
        subtotal += lineTotal;
        gstAmount += itemGst;
        itemSnapshots.push({
          productId: snap.id,
          productName: prod.name,
          categoryId: prod.categoryId,
          unit: prod.unit,
          imageUrl: prod.imageUrl,
          quantity: qty,
          mrp: Number(prod.mrp),
          unitPrice,
          gstPercent: Number(prod.gstPercent) || 0,
          gstAmount: itemGst,
          lineTotal,
        });
        stockUpdates.push({
          ref: snap.ref,
          productId: snap.id,
          productName: prod.name,
          previousStock: Number(prod.stock || 0),
          newStock: Number(prod.stock || 0) - qty,
          delta: -qty,
        });
      }

      subtotal = round2(subtotal);
      gstAmount = round2(gstAmount);
      if (subtotal < (settings.minOrderValue || 0)) {
        throw Object.assign(new Error(`Minimum order value is ₹${settings.minOrderValue}.`), { status: 400 });
      }

      let discountAmount = 0;
      let appliedCoupon = null;
      let couponRef = null;
      if (couponQuery && !couponQuery.empty) {
        couponRef = couponQuery.docs[0].ref;
        const cSnap = await tx.get(couponRef);
        const c = cSnap.data();
        const notExpired = !c?.expiresAt || new Date(c.expiresAt).getTime() >= Date.now();
        if (c && c.isActive && notExpired && (!c.usageLimit || (c.usedCount || 0) < c.usageLimit) && subtotal >= (c.minOrderValue || 0)) {
          const raw = c.discountType === 'percent' ? (subtotal * c.discountValue) / 100 : c.discountValue;
          discountAmount = round2(Math.min(raw, c.maxDiscount || raw, subtotal));
          appliedCoupon = c.code;
          tx.update(couponRef, { usedCount: (c.usedCount || 0) + 1 });
        }
      }

      const deliveryCharge = subtotal >= (settings.freeDeliveryAbove || 0) ? 0 : Number(settings.deliveryCharge || 0);
      const totalAmount = round2(Math.max(0, subtotal - discountAmount + deliveryCharge + gstAmount));

      for (const su of stockUpdates) {
        tx.update(su.ref, {
          stock: su.newStock,
          isAvailable: su.newStock > 0,
          updatedAt: ts,
        });
        const logRef = db.collection('inventoryLogs').doc();
        tx.set(logRef, {
          productId: su.productId,
          productName: su.productName,
          delta: su.delta,
          previousStock: su.previousStock,
          newStock: su.newStock,
          reason: 'order',
          orderId: orderNumber,
          actorId: req.user.uid,
          createdAt: ts,
        });
      }

      const orderRef = db.collection('orders').doc();
      const orderData = {
        orderNumber,
        ownerId: req.user.uid,
        customerName: req.userProfile.displayName || addr.recipientName,
        customerEmail: req.userProfile.email,
        customerPhone: addr.phone || req.userProfile.phone || '',
        addressSnapshot: {
          label: addr.label,
          recipientName: addr.recipientName,
          phone: addr.phone,
          addressLine: addr.addressLine,
          landmark: addr.landmark || '',
          area: addr.area,
          city: addr.city || 'Lakhimpur',
          state: addr.state || 'Assam',
          pincode: addr.pincode,
          lat: addr.lat || 27.1365,
          lng: addr.lng || 93.837,
        },
        items: itemSnapshots,
        subtotal,
        discountAmount,
        couponCode: appliedCoupon,
        deliveryCharge,
        gstAmount,
        totalAmount,
        paymentMethod,
        paymentStatus: paymentMethod === 'online' ? 'paid' : 'pending',
        paymentRef: paymentMethod === 'online' ? paymentRef || `RZP_DEMO_${orderNumber}` : `COD_${orderNumber}`,
        status: 'placed',
        statusHistory: [{ status: 'placed', label: 'Order Placed', at: ts, note: 'Queued for local grocery shop pickup' }],
        deliveryExecutiveId: null,
        deliveryExecutiveName: null,
        deliveryExecutivePhone: null,
        deliveryOtp,
        notes,
        createdAt: ts,
        updatedAt: ts,
        deliveredAt: null,
      };
      tx.set(orderRef, orderData);

      for (let i = 0; i < itemSnapshots.length; i += 1) {
        const it = itemSnapshots[i];
        tx.set(db.collection('orderItems').doc(`${orderRef.id}-${i}`), {
          orderId: orderRef.id,
          ownerId: req.user.uid,
          productId: it.productId,
          productName: it.productName,
          categoryId: it.categoryId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          lineTotal: it.lineTotal,
          gstAmount: it.gstAmount,
          createdAt: ts,
        });
      }

      tx.set(db.collection('payments').doc(`pay-${orderRef.id}`), {
        orderId: orderRef.id,
        ownerId: req.user.uid,
        method: paymentMethod,
        amount: totalAmount,
        status: orderData.paymentStatus,
        transactionRef: orderData.paymentRef,
        provider: paymentMethod === 'online' ? 'razorpay_sandbox' : 'cod',
        createdAt: ts,
        updatedAt: ts,
      });

      tx.set(db.collection('deliveryTracking').doc(orderRef.id), {
        orderId: orderRef.id,
        ownerId: req.user.uid,
        deliveryExecutiveId: null,
        pickupLocation: { ...(settings.storeLocation || HARMOTI_STORE_LOCATION), address: settings.storeAddress },
        dropoffLocation: {
          lat: orderData.addressSnapshot.lat,
          lng: orderData.addressSnapshot.lng,
          address: `${addr.addressLine}, ${addr.area}`,
        },
        currentLocation: settings.storeLocation || HARMOTI_STORE_LOCATION,
        encodedPolyline: '',
        etaMinutes: 14,
        distanceMeters: 2200,
        status: 'placed',
        updatedAt: ts,
      });

      return { id: orderRef.id, ...orderData };
    });

    res.status(201).json({ order: createdOrder });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Could not place order.' });
  }
});

app.get('/api/orders/mine', verifyAuth, async (req, res) => {
  const snap = await db.collection('orders').where('ownerId', '==', req.user.uid).get();
  const orders = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ orders });
});

app.get('/api/orders/:id', verifyAuth, async (req, res) => {
  const orderSnap = await db.collection('orders').doc(req.params.id).get();
  if (!orderSnap.exists) return res.status(404).json({ error: 'Order not found.' });
  const order = { id: orderSnap.id, ...orderSnap.data() };
  const isOwner = order.ownerId === req.user.uid;
  const isAdmin = hasAdminPerm(req, 'orders');
  const inFlight = ['rider_assigned', 'picked_up', 'out_for_delivery'].includes(order.status);
  const isAssignedRider =
    req.deliveryExecutive?.status === 'active' &&
    order.deliveryExecutiveId === req.deliveryExecutive.id &&
    inFlight;
  if (!isOwner && !isAdmin && !isAssignedRider) {
    return res.status(403).json({ error: 'You do not have access to this order.' });
  }
  const trackSnap = await db.collection('deliveryTracking').doc(order.id).get();
  if (!isOwner && !isAdmin) {
    return res.json({
      order: redactOrderForRider(order, { includeContact: true }),
      tracking: trackSnap.exists ? trackSnap.data() : null,
    });
  }
  res.json({ order, tracking: trackSnap.exists ? trackSnap.data() : null });
});

async function restoreOrderStock(orderId, orderData, actorId, reason = 'cancel') {
  const ts = nowIso();
  await db.runTransaction(async (tx) => {
    const prodRefs = (orderData.items || []).map((i) => db.collection('products').doc(i.productId));
    const snaps = prodRefs.length ? await tx.getAll(...prodRefs) : [];
    for (let i = 0; i < snaps.length; i += 1) {
      if (!snaps[i].exists) continue;
      const qty = orderData.items[i].quantity || 0;
      const prev = Number(snaps[i].data().stock || 0);
      const next = prev + qty;
      tx.update(snaps[i].ref, { stock: next, isAvailable: next > 0, updatedAt: ts });
      tx.set(db.collection('inventoryLogs').doc(), {
        productId: snaps[i].id,
        productName: snaps[i].data().name,
        delta: qty,
        previousStock: prev,
        newStock: next,
        reason,
        orderId: orderData.orderNumber || orderId,
        actorId,
        createdAt: ts,
      });
    }
  });
}

app.post('/api/orders/:id/cancel', verifyAuth, async (req, res) => {
  const ref = db.collection('orders').doc(req.params.id);
  const reason = String(req.body?.reason || 'Cancelled by customer').slice(0, 200);
  const ts = nowIso();
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('Order not found.'), { status: 404 });
      const ord = snap.data();
      const canAdminCancel = hasAdminPerm(req, 'orders');
      if (ord.ownerId !== req.user.uid && !canAdminCancel) {
        throw Object.assign(new Error('Forbidden.'), { status: 403 });
      }
      if (['cancelled', 'rejected', 'delivered'].includes(ord.status)) {
        throw Object.assign(new Error(`Order in status "${ord.status}" cannot be cancelled.`), { status: 400 });
      }
      if (!['placed', 'confirmed'].includes(ord.status) && !canAdminCancel) {
        throw Object.assign(new Error('Order is already being prepared and cannot be self-cancelled.'), { status: 400 });
      }
      const nextPayStatus = ord.paymentStatus === 'paid' ? 'refunded' : ord.paymentStatus;
      const prodRefs = (ord.items || []).map((i) => db.collection('products').doc(i.productId));
      const prodSnaps = prodRefs.length ? await tx.getAll(...prodRefs) : [];
      const execRef = ord.deliveryExecutiveId ? db.collection('deliveryExecutives').doc(ord.deliveryExecutiveId) : null;
      const execSnap = execRef ? await tx.get(execRef) : null;
      for (let i = 0; i < prodSnaps.length; i += 1) {
        if (!prodSnaps[i].exists) continue;
        const qty = ord.items[i].quantity || 0;
        const prev = Number(prodSnaps[i].data().stock || 0);
        const next = prev + qty;
        tx.update(prodSnaps[i].ref, { stock: next, isAvailable: next > 0, updatedAt: ts });
        tx.set(db.collection('inventoryLogs').doc(), {
          productId: prodSnaps[i].id,
          productName: prodSnaps[i].data().name,
          delta: qty,
          previousStock: prev,
          newStock: next,
          reason: 'cancel',
          orderId: ord.orderNumber || req.params.id,
          actorId: req.user.uid,
          createdAt: ts,
        });
      }
      tx.update(ref, {
        status: 'cancelled',
        paymentStatus: nextPayStatus,
        refundReason: reason,
        statusHistory: [...(ord.statusHistory || []), { status: 'cancelled', label: 'Cancelled', at: ts, note: reason }],
        updatedAt: ts,
      });
      if (execRef && execSnap && execSnap.exists && execSnap.data().currentOrderId === req.params.id) {
        tx.update(execRef, {
          currentOrderId: null,
          isAvailable: true,
          updatedAt: ts,
        });
      }
      tx.set(db.collection('payments').doc(`pay-${req.params.id}`), { status: nextPayStatus, updatedAt: ts }, { merge: true });
      tx.set(db.collection('deliveryTracking').doc(req.params.id), { status: 'cancelled', updatedAt: ts }, { merge: true });
      return nextPayStatus;
    });
    res.json({ ok: true, paymentStatus: result });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not cancel order.' });
  }
});

// ---------- Admin Endpoints ----------
app.get('/api/admin/overview', verifyAuth, requirePermission('overview'), async (_req, res) => {
  await ensureSeeded();
  const [ordersSnap, usersSnap, prodsSnap, execsSnap] = await Promise.all([
    db.collection('orders').get(),
    db.collection('users').get(),
    db.collection('products').get(),
    db.collection('deliveryExecutives').get(),
  ]);
  const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const users = usersSnap.docs.map((d) => d.data());
  const products = prodsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const execs = execsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const todayStr = new Date().toISOString().slice(0, 10);
  const nonCancelled = orders.filter((o) => !['cancelled', 'rejected'].includes(o.status));
  const totalRevenue = round2(nonCancelled.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
  const todaysOrders = orders.filter((o) => String(o.createdAt || '').startsWith(todayStr)).length;
  const pendingOrders = orders.filter((o) => ['placed', 'confirmed', 'preparing', 'rider_assigned', 'picked_up', 'out_for_delivery'].includes(o.status)).length;
  const cancelledOrders = orders.filter((o) => ['cancelled', 'rejected'].includes(o.status)).length;
  const activeRiders = execs.filter((e) => e.isOnline && e.status === 'active').length;
  const lowStockProducts = products.filter((p) => Number(p.stock || 0) <= Number(p.lowStockThreshold || 10));

  // Best-selling products
  const prodStats = new Map();
  for (const o of nonCancelled) {
    for (const it of o.items || []) {
      const prev = prodStats.get(it.productId) || { productId: it.productId, name: it.productName, units: 0, revenue: 0, imageUrl: it.imageUrl };
      prev.units += Number(it.quantity || 0);
      prev.revenue = round2(prev.revenue + Number(it.lineTotal || 0));
      prodStats.set(it.productId, prev);
    }
  }
  const bestSellers = Array.from(prodStats.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

  // 7-day sales chart
  const dailyMap = new Map();
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(Date.now() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    dailyMap.set(key, { date: label, revenue: 0, orders: 0 });
  }
  for (const o of nonCancelled) {
    const key = String(o.createdAt || '').slice(0, 10);
    if (dailyMap.has(key)) {
      const entry = dailyMap.get(key);
      entry.revenue = round2(entry.revenue + Number(o.totalAmount || 0));
      entry.orders += 1;
    }
  }

  // Category revenue split
  const catMap = new Map();
  for (const o of nonCancelled) {
    for (const it of o.items || []) {
      const key = it.categoryId || 'other';
      catMap.set(key, round2((catMap.get(key) || 0) + Number(it.lineTotal || 0)));
    }
  }
  const categoryBreakdown = Array.from(catMap.entries()).map(([category, revenue]) => ({
    category: category.replace(/-/g, ' '),
    revenue,
  })).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

  res.json({
    kpis: {
      totalRevenue,
      totalOrders: orders.length,
      todaysOrders,
      totalCustomers: users.filter((u) => u.role === 'customer').length,
      activeRiders,
      totalRiders: execs.length,
      pendingOrders,
      cancelledOrders,
      lowStockCount: lowStockProducts.length,
    },
    salesChart: Array.from(dailyMap.values()),
    categoryBreakdown,
    bestSellers,
    lowStockProducts,
    recentOrders: orders.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 8),
  });
});

app.get('/api/admin/orders', verifyAuth, requirePermission('orders'), async (_req, res) => {
  const snap = await db.collection('orders').get();
  const orders = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ orders });
});

app.patch('/api/admin/orders/:id', verifyAuth, requirePermission('orders'), async (req, res) => {
  const ref = db.collection('orders').doc(req.params.id);
  const ts = nowIso();
  try {
    const updatedOrder = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('Order not found.'), { status: 404 });
      const ord = snap.data();
      const updates = { updatedAt: ts };
      const history = [...(ord.statusHistory || [])];
      const cancellingNow =
        typeof req.body?.status === 'string' &&
        (req.body.status === 'cancelled' || req.body.status === 'rejected') &&
        !['cancelled', 'rejected'].includes(ord.status);
      const assigningRider =
        !cancellingNow &&
        !['cancelled', 'rejected', 'delivered'].includes(ord.status) &&
        typeof req.body?.deliveryExecutiveId === 'string' &&
        Boolean(req.body.deliveryExecutiveId);
      const execRef = assigningRider ? db.collection('deliveryExecutives').doc(req.body.deliveryExecutiveId) : null;
      const execSnap = execRef ? await tx.get(execRef) : null;
      if (assigningRider && (!execSnap || !execSnap.exists)) {
        throw Object.assign(new Error('Delivery executive not found.'), { status: 404 });
      }
      if (assigningRider && execSnap.data().status !== 'active') {
        throw Object.assign(new Error('Cannot assign an inactive delivery partner.'), { status: 400 });
      }
      const prevExecRef =
        ord.deliveryExecutiveId && (cancellingNow || req.body?.status === 'delivered' || (assigningRider && ord.deliveryExecutiveId !== req.body.deliveryExecutiveId))
          ? db.collection('deliveryExecutives').doc(ord.deliveryExecutiveId)
          : null;
      const prevExecSnap = prevExecRef ? await tx.get(prevExecRef) : null;
      const prodRefs = cancellingNow ? (ord.items || []).map((i) => db.collection('products').doc(i.productId)) : [];
      const prodSnaps = prodRefs.length ? await tx.getAll(...prodRefs) : [];

      if (typeof req.body?.status === 'string') {
        if (!VALID_STATUS_SET.has(req.body.status)) throw Object.assign(new Error('Invalid status.'), { status: 400 });
        if (['cancelled', 'rejected'].includes(ord.status) && req.body.status !== ord.status) {
          throw Object.assign(new Error(`Order is already ${ord.status} and cannot be reopened.`), { status: 400 });
        }
        if (cancellingNow && ord.status === 'delivered') {
          throw Object.assign(new Error('Delivered orders cannot be cancelled or rejected.'), { status: 400 });
        }
        updates.status = req.body.status;
        history.push({ status: req.body.status, label: STAGE_LABELS[req.body.status], at: ts, note: String(req.body?.note || 'Updated by Admin').slice(0, 200) });
        if (req.body.status === 'delivered') {
          updates.deliveredAt = ts;
          if (ord.paymentMethod === 'cod') updates.paymentStatus = 'paid';
          if (prevExecRef && prevExecSnap && prevExecSnap.exists && prevExecSnap.data().currentOrderId === req.params.id) {
            tx.update(prevExecRef, { currentOrderId: null, isAvailable: true, updatedAt: ts });
          }
        }
        if (cancellingNow) {
          if (ord.paymentStatus === 'paid') updates.paymentStatus = 'refunded';
          updates.refundReason = String(req.body?.note || 'Cancelled by store admin').slice(0, 200);
          for (let i = 0; i < prodSnaps.length; i += 1) {
            if (!prodSnaps[i].exists) continue;
            const qty = ord.items[i].quantity || 0;
            const prev = Number(prodSnaps[i].data().stock || 0);
            const next = prev + qty;
            tx.update(prodSnaps[i].ref, { stock: next, isAvailable: next > 0, updatedAt: ts });
            tx.set(db.collection('inventoryLogs').doc(), {
              productId: prodSnaps[i].id,
              productName: prodSnaps[i].data().name,
              delta: qty,
              previousStock: prev,
              newStock: next,
              reason: 'cancel',
              orderId: ord.orderNumber || req.params.id,
              actorId: req.user.uid,
              createdAt: ts,
            });
          }
          if (prevExecRef && prevExecSnap && prevExecSnap.exists && prevExecSnap.data().currentOrderId === req.params.id) {
            tx.update(prevExecRef, {
              currentOrderId: null,
              isAvailable: true,
              updatedAt: ts,
            });
          }
        }
      }

      if (typeof req.body?.paymentStatus === 'string' && ['paid', 'pending', 'refunded'].includes(req.body.paymentStatus)) {
        updates.paymentStatus = req.body.paymentStatus;
      }
      if (updates.paymentStatus) {
        tx.set(db.collection('payments').doc(`pay-${req.params.id}`), { status: updates.paymentStatus, updatedAt: ts }, { merge: true });
      }

      if (assigningRider && execSnap && execRef) {
        const exec = execSnap.data();
        updates.deliveryExecutiveId = execSnap.id;
        updates.deliveryExecutiveName = exec.name;
        updates.deliveryExecutivePhone = exec.phone;
        if (!updates.status && ['placed', 'confirmed', 'preparing'].includes(ord.status)) {
          updates.status = 'rider_assigned';
          history.push({ status: 'rider_assigned', label: 'Rider Assigned', at: ts, note: `Assigned to ${exec.name}` });
        }
        if (prevExecRef && prevExecSnap && prevExecSnap.exists && prevExecRef.id !== execRef.id && prevExecSnap.data().currentOrderId === req.params.id) {
          tx.update(prevExecRef, { currentOrderId: null, isAvailable: true, updatedAt: ts });
        }
        tx.update(execRef, { currentOrderId: req.params.id, isAvailable: false, updatedAt: ts });
        tx.set(
          db.collection('deliveryTracking').doc(req.params.id),
          { orderId: req.params.id, ownerId: ord.ownerId, deliveryExecutiveId: execSnap.id, status: updates.status || ord.status, updatedAt: ts },
          { merge: true }
        );
      } else if (updates.status) {
        tx.set(
          db.collection('deliveryTracking').doc(req.params.id),
          { orderId: req.params.id, ownerId: ord.ownerId, deliveryExecutiveId: ord.deliveryExecutiveId || null, status: updates.status, updatedAt: ts },
          { merge: true }
        );
      }

      updates.statusHistory = history;
      tx.update(ref, updates);
      return { id: req.params.id, ...ord, ...updates };
    });
    res.json({ order: updatedOrder });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not update order.' });
  }
});

app.get('/api/admin/customers', verifyAuth, requirePermission('customers'), async (_req, res) => {
  const [usersSnap, ordersSnap] = await Promise.all([db.collection('users').get(), db.collection('orders').get()]);
  const orders = ordersSnap.docs.map((d) => d.data());
  const orderStats = new Map();
  for (const o of orders) {
    const prev = orderStats.get(o.ownerId) || { count: 0, spent: 0 };
    prev.count += 1;
    if (!['cancelled', 'rejected'].includes(o.status)) prev.spent = round2(prev.spent + Number(o.totalAmount || 0));
    orderStats.set(o.ownerId, prev);
  }
  const customers = usersSnap.docs.map((d) => {
    const u = d.data();
    const st = orderStats.get(d.id) || { count: 0, spent: 0 };
    return { ...u, orderCount: st.count, totalSpent: st.spent };
  });
  res.json({ customers });
});

app.patch('/api/admin/customers/:uid', verifyAuth, requirePermission('customers'), async (req, res) => {
  const status = req.body?.status;
  if (!['active', 'blocked'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const targetRef = db.collection('users').doc(req.params.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) return res.status(404).json({ error: 'Customer not found.' });
  const target = targetSnap.data();
  if (!req.isSuperAdmin && (target.role !== 'customer' || String(target.email || '').toLowerCase() === SUPER_ADMIN_EMAIL)) {
    return res.status(403).json({ error: 'Only Super Admin can change staff or admin account status.' });
  }
  if (String(target.email || '').toLowerCase() === SUPER_ADMIN_EMAIL && status === 'blocked') {
    return res.status(400).json({ error: 'Cannot block the Super Admin account.' });
  }
  await targetRef.update({ status, updatedAt: nowIso() });
  res.json({ ok: true });
});

// Products CRUD
const productSchema = z.object({
  name: z.string().trim().min(2).max(140),
  categoryId: z.string().trim().min(1).max(80),
  categoryName: z.string().trim().min(1).max(80),
  unit: z.string().trim().min(1).max(40),
  description: z.string().trim().max(1000).optional().default(''),
  mrp: z.number().positive(),
  price: z.number().positive(),
  gstPercent: z.number().min(0).max(28).optional().default(0),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).optional().default(10),
  imageUrl: z.string().trim().max(150000).optional().default('/images/cat-fruits-veg.jpg'),
  isAvailable: z.boolean().optional().default(true),
  isBestSeller: z.boolean().optional().default(false),
  isRecommended: z.boolean().optional().default(false),
  isRecentlyAdded: z.boolean().optional().default(true),
  isSpecialOffer: z.boolean().optional().default(false),
  serviceAreas: z.array(z.string()).optional().default(SERVICE_AREAS),
  sku: z.string().trim().max(60).optional().default(''),
});

app.get('/api/admin/products', verifyAuth, requirePermission('products'), async (_req, res) => {
  const snap = await db.collection('products').get();
  res.json({ products: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
});

app.post('/api/admin/products', verifyAuth, requirePermission('products'), async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product.' });
  const ts = nowIso();
  const discountPercent = parsed.data.mrp > parsed.data.price ? Math.round(((parsed.data.mrp - parsed.data.price) / parsed.data.mrp) * 100) : 0;
  const ref = db.collection('products').doc();
  const data = { ...parsed.data, discountPercent, rating: 4.7, reviewCount: 1, sku: parsed.data.sku || `SKU-${Date.now().toString().slice(-5)}`, createdAt: ts, updatedAt: ts };
  await ref.set(data);
  res.status(201).json({ product: { id: ref.id, ...data } });
});

app.patch('/api/admin/products/:id', verifyAuth, requirePermission('products'), async (req, res) => {
  const ref = db.collection('products').doc(req.params.id);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: 'Product not found.' });
  const parsed = productSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid product update.' });
  const merged = { ...snap.data(), ...parsed.data };
  const discountPercent = merged.mrp > merged.price ? Math.round(((merged.mrp - merged.price) / merged.mrp) * 100) : 0;
  const updates = { ...parsed.data, discountPercent, updatedAt: nowIso() };
  await ref.update(updates);
  if (typeof parsed.data.stock === 'number' && parsed.data.stock !== snap.data().stock) {
    await db.collection('inventoryLogs').doc().set({
      productId: ref.id,
      productName: merged.name,
      delta: parsed.data.stock - Number(snap.data().stock || 0),
      previousStock: Number(snap.data().stock || 0),
      newStock: parsed.data.stock,
      reason: parsed.data.stock > Number(snap.data().stock || 0) ? 'restock' : 'manual',
      orderId: null,
      actorId: req.user.uid,
      createdAt: nowIso(),
    });
  }
  res.json({ product: { id: ref.id, ...merged, discountPercent } });
});

app.delete('/api/admin/products/:id', verifyAuth, requirePermission('products'), async (req, res) => {
  await db.collection('products').doc(req.params.id).delete();
  res.json({ ok: true });
});

// Categories CRUD
app.post('/api/admin/categories', verifyAuth, requirePermission('products'), async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Category name required.' });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const data = {
    id: slug,
    name,
    slug,
    description: String(req.body?.description || '').slice(0, 300),
    imageUrl: String(req.body?.imageUrl || '/images/cat-fruits-veg.jpg').slice(0, 500),
    sortOrder: Number(req.body?.sortOrder || 20),
    isActive: true,
    tint: String(req.body?.tint || '#EAF6EF'),
  };
  await db.collection('categories').doc(slug).set(data);
  res.status(201).json({ category: data });
});

app.patch('/api/admin/categories/:id', verifyAuth, requirePermission('products'), async (req, res) => {
  const allowed = {};
  if (typeof req.body?.name === 'string') allowed.name = req.body.name.trim();
  if (typeof req.body?.isActive === 'boolean') allowed.isActive = req.body.isActive;
  if (typeof req.body?.description === 'string') allowed.description = req.body.description.slice(0, 300);
  await db.collection('categories').doc(req.params.id).update(allowed);
  res.json({ ok: true });
});

// Delivery Executives Admin CRUD
app.get('/api/admin/delivery-executives', verifyAuth, (req, res, next) => (req.isSuperAdmin || req.adminPermissions?.includes('delivery') || req.adminPermissions?.includes('orders')) ? next() : res.status(403).json({ error: 'Missing delivery/orders permission.' }), async (_req, res) => {
  const snap = await db.collection('deliveryExecutives').get();
  res.json({ executives: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
});

app.post('/api/admin/delivery-executives', verifyAuth, requirePermission('delivery'), async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  if (!name || !email || !phone) return res.status(400).json({ error: 'Name, email, and phone are required.' });
  const ts = nowIso();
  const ref = db.collection('deliveryExecutives').doc();
  const data = {
    uid: null,
    email,
    name,
    phone,
    photoURL: '',
    vehicleType: String(req.body?.vehicleType || 'Electric Scooter'),
    vehicleNumber: String(req.body?.vehicleNumber || 'AS-07-NEW'),
    isOnline: false,
    isAvailable: true,
    currentOrderId: null,
    location: { ...HARMOTI_STORE_LOCATION, updatedAt: ts },
    totalDeliveries: 0,
    completedDeliveries: 0,
    todayEarnings: 0,
    totalEarnings: 0,
    rating: 5.0,
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
  };
  await ref.set(data);
  res.status(201).json({ executive: { id: ref.id, ...data } });
});

app.patch('/api/admin/delivery-executives/:id', verifyAuth, requirePermission('delivery'), async (req, res) => {
  const updates = { updatedAt: nowIso() };
  if (typeof req.body?.status === 'string' && ['active', 'inactive'].includes(req.body.status)) updates.status = req.body.status;
  if (typeof req.body?.isOnline === 'boolean') updates.isOnline = req.body.isOnline;
  if (typeof req.body?.isAvailable === 'boolean') updates.isAvailable = req.body.isAvailable;
  if (typeof req.body?.phone === 'string') updates.phone = req.body.phone.trim();
  await db.collection('deliveryExecutives').doc(req.params.id).update(updates);
  res.json({ ok: true });
});

app.delete('/api/admin/delivery-executives/:id', verifyAuth, requirePermission('delivery'), async (req, res) => {
  const execRef = db.collection('deliveryExecutives').doc(req.params.id);
  const ts = nowIso();
  try {
    await db.runTransaction(async (tx) => {
      // ALL reads first (tx.get on query & userRef) before any tx.update/tx.set/tx.delete!
      const execSnap = await tx.get(execRef);
      if (!execSnap.exists) throw Object.assign(new Error('Delivery partner not found.'), { status: 404 });
      const execData = execSnap.data();
      const assignedQuery = db.collection('orders').where('deliveryExecutiveId', '==', execSnap.id);
      const assignedSnap = await tx.get(assignedQuery);
      const inFlight = assignedSnap.docs.filter((d) => ['picked_up', 'out_for_delivery'].includes(d.data().status));
      if (inFlight.length > 0) {
        throw Object.assign(new Error('Cannot remove partner while they have orders out for delivery. Complete or reassign those first.'), { status: 409 });
      }
      const userRef = execData.uid ? db.collection('users').doc(execData.uid) : null;
      const userSnap = userRef ? await tx.get(userRef) : null;

      // ALL writes after reads complete
      for (const ordDoc of assignedSnap.docs) {
        if (ordDoc.data().status === 'rider_assigned') {
          tx.update(ordDoc.ref, {
            deliveryExecutiveId: null,
            deliveryExecutiveName: null,
            deliveryExecutivePhone: null,
            status: 'preparing',
            statusHistory: [...(ordDoc.data().statusHistory || []), { status: 'preparing', label: 'Reassigning Partner', at: ts, note: `${execData.name} removed from fleet` }],
            updatedAt: ts,
          });
          tx.set(db.collection('deliveryTracking').doc(ordDoc.id), { deliveryExecutiveId: null, status: 'preparing', updatedAt: ts }, { merge: true });
        }
      }
      if (userRef && userSnap && userSnap.exists && userSnap.data().role === 'delivery') {
        tx.update(userRef, { role: 'customer', updatedAt: ts });
      }
      tx.delete(execRef);
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not remove delivery partner.' });
  }
});

// Sub-Admin Team Management (Super Admin ONLY)
app.get('/api/admin/admins', verifyAuth, requireSuperAdmin, async (_req, res) => {
  const snap = await db.collection('admins').get();
  const subAdmins = snap.docs
    .map((d) => ({ id: d.id, ...d.data(), isSuperAdmin: false }))
    .sort((a, b) => String(a.email).localeCompare(String(b.email)));
  res.json({
    superAdmin: {
      id: 'super-admin',
      email: SUPER_ADMIN_EMAIL,
      name: 'Jayanta Saha (Super Admin)',
      permissions: [...ALL_ADMIN_PERMS, 'admins'],
      status: 'active',
      isSuperAdmin: true,
    },
    subAdmins,
  });
});

app.post('/api/admin/admins', verifyAuth, requireSuperAdmin, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim().slice(0, 100);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid Google email address.' });
  }
  if (!name) return res.status(400).json({ error: 'Admin name is required.' });
  if (email === SUPER_ADMIN_EMAIL) {
    return res.status(400).json({ error: `${SUPER_ADMIN_EMAIL} is already the Super Admin.` });
  }
  const permissions = Array.isArray(req.body?.permissions)
    ? [...new Set(req.body.permissions.filter((p) => VALID_PERMS_SET.has(p)))]
    : ['overview', 'orders'];
  if (permissions.length === 0) {
    return res.status(400).json({ error: 'Select at least one permission.' });
  }
  const docId = crypto.createHash('sha256').update(email).digest('hex').slice(0, 32);
  const ts = nowIso();
  const data = {
    email,
    name,
    permissions,
    status: 'active',
    addedBy: req.userProfile.email,
    createdAt: ts,
    updatedAt: ts,
  };
  await db.collection('admins').doc(docId).set(data);
  res.status(201).json({ admin: { id: docId, ...data, isSuperAdmin: false } });
});

app.patch('/api/admin/admins/:id', verifyAuth, requireSuperAdmin, async (req, res) => {
  const ref = db.collection('admins').doc(req.params.id);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: 'Sub-admin not found.' });
  const updates = { updatedAt: nowIso() };
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    updates.name = req.body.name.trim().slice(0, 100);
  }
  if (Array.isArray(req.body?.permissions)) {
    const perms = [...new Set(req.body.permissions.filter((p) => VALID_PERMS_SET.has(p)))];
    if (perms.length === 0) return res.status(400).json({ error: 'Select at least one permission.' });
    updates.permissions = perms;
  }
  if (typeof req.body?.status === 'string' && ['active', 'inactive'].includes(req.body.status)) {
    updates.status = req.body.status;
  }
  await ref.update(updates);
  res.json({ admin: { id: ref.id, ...snap.data(), ...updates, isSuperAdmin: false } });
});

app.delete('/api/admin/admins/:id', verifyAuth, requireSuperAdmin, async (req, res) => {
  const ref = db.collection('admins').doc(req.params.id);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: 'Sub-admin not found.' });
  const email = snap.data().email;
  await ref.delete();
  // Demote user profile immediately if they exist
  const uSnap = await db.collection('users').where('email', '==', email).limit(1).get();
  if (!uSnap.empty && uSnap.docs[0].data().role === 'admin') {
    await uSnap.docs[0].ref.update({ role: 'customer', updatedAt: nowIso() });
  }
  res.json({ ok: true });
});

// Coupons Admin CRUD
app.get('/api/admin/coupons', verifyAuth, requirePermission('business'), async (_req, res) => {
  const snap = await db.collection('coupons').get();
  res.json({ coupons: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
});

app.post('/api/admin/coupons', verifyAuth, requirePermission('business'), async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'Coupon code required.' });
  const ref = db.collection('coupons').doc(`c-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
  const data = {
    code,
    title: String(req.body?.title || code).trim(),
    description: String(req.body?.description || '').trim(),
    discountType: req.body?.discountType === 'percent' ? 'percent' : 'flat',
    discountValue: Number(req.body?.discountValue || 0),
    minOrderValue: Number(req.body?.minOrderValue || 0),
    maxDiscount: Number(req.body?.maxDiscount || 100),
    usageLimit: Number(req.body?.usageLimit || 500),
    usedCount: 0,
    isActive: true,
    expiresAt: req.body?.expiresAt || '2027-12-31T23:59:59.000Z',
  };
  await ref.set(data);
  res.status(201).json({ coupon: { id: ref.id, ...data } });
});

app.patch('/api/admin/coupons/:id', verifyAuth, requirePermission('business'), async (req, res) => {
  const updates = {};
  if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
  await db.collection('coupons').doc(req.params.id).update(updates);
  res.json({ ok: true });
});

app.delete('/api/admin/coupons/:id', verifyAuth, requirePermission('business'), async (req, res) => {
  await db.collection('coupons').doc(req.params.id).delete();
  res.json({ ok: true });
});

// Banners Admin CRUD
app.get('/api/admin/banners', verifyAuth, requirePermission('business'), async (_req, res) => {
  const snap = await db.collection('banners').orderBy('sortOrder', 'asc').get();
  res.json({ banners: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
});

app.post('/api/admin/banners', verifyAuth, requirePermission('business'), async (req, res) => {
  const ref = db.collection('banners').doc();
  const data = {
    title: String(req.body?.title || 'Special Offer').slice(0, 120),
    subtitle: String(req.body?.subtitle || '').slice(0, 240),
    ctaText: String(req.body?.ctaText || 'Shop Now').slice(0, 40),
    ctaLink: String(req.body?.ctaLink || '/').slice(0, 200),
    imageUrl: String(req.body?.imageUrl || '/images/banner-fresh-veg.jpg').slice(0, 150000),
    bgColor: String(req.body?.bgColor || '#159447'),
    textColor: String(req.body?.textColor || '#FFFFFF'),
    badge: String(req.body?.badge || 'OFFER').slice(0, 30),
    sortOrder: Number(req.body?.sortOrder || 10),
    isActive: true,
  };
  await ref.set(data);
  res.status(201).json({ banner: { id: ref.id, ...data } });
});

app.patch('/api/admin/banners/:id', verifyAuth, requirePermission('business'), async (req, res) => {
  const updates = {};
  if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
  if (typeof req.body?.title === 'string') updates.title = req.body.title.slice(0, 120);
  await db.collection('banners').doc(req.params.id).update(updates);
  res.json({ ok: true });
});

app.delete('/api/admin/banners/:id', verifyAuth, requirePermission('business'), async (req, res) => {
  await db.collection('banners').doc(req.params.id).delete();
  res.json({ ok: true });
});

// Store Settings
app.patch('/api/admin/settings', verifyAuth, requirePermission('business'), async (req, res) => {
  const updates = { updatedAt: nowIso() };
  const numericFields = ['deliveryCharge', 'freeDeliveryAbove', 'minOrderValue', 'deliveryRadiusKm'];
  for (const k of numericFields) {
    if (req.body?.[k] !== undefined) updates[k] = Math.max(0, Number(req.body[k]));
  }
  const boolFields = ['codEnabled', 'serviceAvailable'];
  for (const k of boolFields) {
    if (typeof req.body?.[k] === 'boolean') updates[k] = req.body[k];
  }
  const strFields = ['storeName', 'slogan', 'storeAddress', 'operatingHours', 'supportPhone', 'supportEmail', 'etaBannerText', 'gstin'];
  for (const k of strFields) {
    if (typeof req.body?.[k] === 'string') updates[k] = req.body[k].trim().slice(0, 200);
  }
  if (Array.isArray(req.body?.serviceAreas)) {
    updates.serviceAreas = req.body.serviceAreas.map((s) => String(s).trim()).filter(Boolean).slice(0, 20);
  }
  if (Array.isArray(req.body?.allowedPincodes)) {
    updates.allowedPincodes = req.body.allowedPincodes
      .map((s) => String(s).trim())
      .filter((s) => /^\d{6}$/.test(s))
      .slice(0, 30);
  }
  await db.collection('storeSettings').doc('default').set(updates, { merge: true });
  const fresh = await getStoreSettings();
  res.json({ storeSettings: fresh });
});

// Reports
app.get('/api/admin/reports', verifyAuth, requirePermission('reports'), async (_req, res) => {
  const [ordersSnap, prodsSnap, execsSnap, paySnap, logsSnap] = await Promise.all([
    db.collection('orders').get(),
    db.collection('products').get(),
    db.collection('deliveryExecutives').get(),
    db.collection('payments').get(),
    db.collection('inventoryLogs').orderBy('createdAt', 'desc').limit(30).get(),
  ]);
  const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const valid = orders.filter((o) => !['cancelled', 'rejected'].includes(o.status));
  const now = Date.now();
  const sumRange = (days) =>
    round2(valid.filter((o) => now - new Date(o.createdAt).getTime() <= days * 86400000).reduce((s, o) => s + Number(o.totalAmount || 0), 0));

  res.json({
    summary: {
      dailySales: sumRange(1),
      weeklySales: sumRange(7),
      monthlySales: sumRange(30),
      totalGstCollected: round2(valid.reduce((s, o) => s + Number(o.gstAmount || 0), 0)),
      totalDiscounts: round2(valid.reduce((s, o) => s + Number(o.discountAmount || 0), 0)),
      onlineRevenue: round2(valid.filter((o) => o.paymentMethod === 'online').reduce((s, o) => s + Number(o.totalAmount || 0), 0)),
      codRevenue: round2(valid.filter((o) => o.paymentMethod === 'cod').reduce((s, o) => s + Number(o.totalAmount || 0), 0)),
    },
    inventoryReport: prodsSnap.docs.map((d) => {
      const p = d.data();
      return { id: d.id, name: p.name, sku: p.sku, categoryName: p.categoryName, stock: p.stock, lowStockThreshold: p.lowStockThreshold, price: p.price, value: round2((p.stock || 0) * (p.price || 0)) };
    }),
    deliveryReport: execsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    payments: paySnap.docs.map((d) => ({ id: d.id, ...d.data() })).slice(0, 40),
    inventoryLogs: logsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
});

// ---------- Delivery Executive Endpoints ----------
async function resolveRider(req) {
  if (req.deliveryExecutive) return req.deliveryExecutive;
  // Admins testing the Delivery Partner dashboard seamlessly inspect/operate rider-bikash if not individually linked
  if (canManageDeliveries(req)) {
    const snap = await db.collection('deliveryExecutives').doc('rider-bikash').get();
    if (snap.exists) return { id: snap.id, ...snap.data() };
  }
  return null;
}

app.get('/api/delivery/dashboard', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  await ensureSeeded();
  const rider = await resolveRider(req);
  if (!rider) {
    return res.status(404).json({ error: 'No delivery executive profile is linked to your email yet. Ask an admin to register your email.' });
  }
  const ordersSnap = await db.collection('orders').get();
  const allOrders = ordersSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const incomingRequests = allOrders.filter(
    (o) =>
      (o.deliveryExecutiveId === rider.id && o.status === 'rider_assigned') ||
      (!o.deliveryExecutiveId && ['placed', 'confirmed', 'preparing'].includes(o.status))
  );
  const activeDeliveries = allOrders.filter(
    (o) => o.deliveryExecutiveId === rider.id && ['picked_up', 'out_for_delivery'].includes(o.status)
  );
  const completedDeliveries = allOrders.filter(
    (o) => o.deliveryExecutiveId === rider.id && o.status === 'delivered'
  );

  res.json({
    executive: rider,
    // Shop-pickup model: riders need full shopping list & delivery details on incoming + active orders
    // (deliveryOtp, customerEmail, and paymentRef stay strictly redacted!)
    incomingRequests: incomingRequests.map((o) => redactOrderForRider(o, { includeContact: true })),
    activeDeliveries: activeDeliveries.map((o) => redactOrderForRider(o, { includeContact: true })),
    completedDeliveries: completedDeliveries.map((o) => redactOrderForRider(o, { includeContact: false })),
    storeLocation: HARMOTI_STORE_LOCATION,
    storeAddress: DEFAULT_SETTINGS.storeAddress,
  });
});

app.patch('/api/delivery/status', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const isOnline = Boolean(req.body?.isOnline);
  await db.collection('deliveryExecutives').doc(rider.id).update({
    isOnline,
    isAvailable: isOnline,
    updatedAt: nowIso(),
  });
  res.json({ isOnline });
});

app.post('/api/delivery/orders/:id/respond', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const action = req.body?.action;
  if (!['accept', 'reject'].includes(action)) return res.status(400).json({ error: 'action must be accept or reject.' });
  const ref = db.collection('orders').doc(req.params.id);
  const execRef = db.collection('deliveryExecutives').doc(rider.id);
  const ts = nowIso();

  try {
    const status = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('Order not found.'), { status: 404 });
      const ord = snap.data();
      if (['delivered', 'cancelled', 'rejected'].includes(ord.status)) {
        throw Object.assign(new Error('Order is no longer open for delivery.'), { status: 400 });
      }
      if (action === 'accept') {
        if (!['placed', 'confirmed', 'preparing', 'rider_assigned'].includes(ord.status)) {
          throw Object.assign(new Error('Order cannot be accepted in its current state.'), { status: 400 });
        }
        if (ord.deliveryExecutiveId && ord.deliveryExecutiveId !== rider.id) {
          throw Object.assign(new Error('This delivery was already accepted by another partner.'), { status: 409 });
        }
        if (ord.deliveryExecutiveId === rider.id && ord.status === 'rider_assigned') {
          return 'rider_assigned';
        }
        tx.update(ref, {
          deliveryExecutiveId: rider.id,
          deliveryExecutiveName: rider.name,
          deliveryExecutivePhone: rider.phone,
          status: 'rider_assigned',
          statusHistory: [...(ord.statusHistory || []), { status: 'rider_assigned', label: 'Rider Assigned', at: ts, note: `${rider.name} accepted delivery` }],
          updatedAt: ts,
        });
        tx.update(execRef, { currentOrderId: ref.id, isAvailable: false, updatedAt: ts });
        tx.set(db.collection('deliveryTracking').doc(ref.id), { orderId: ref.id, ownerId: ord.ownerId, deliveryExecutiveId: rider.id, status: 'rider_assigned', updatedAt: ts }, { merge: true });
        return 'rider_assigned';
      }

      if (ord.deliveryExecutiveId === rider.id && ord.status === 'rider_assigned') {
        tx.update(ref, {
          deliveryExecutiveId: null,
          deliveryExecutiveName: null,
          deliveryExecutivePhone: null,
          status: 'preparing',
          statusHistory: [...(ord.statusHistory || []), { status: 'preparing', label: 'Reassigning Partner', at: ts, note: `${rider.name} declined request` }],
          updatedAt: ts,
        });
        tx.update(execRef, { currentOrderId: null, isAvailable: true, updatedAt: ts });
        tx.set(db.collection('deliveryTracking').doc(ref.id), { orderId: ref.id, ownerId: ord.ownerId, deliveryExecutiveId: null, status: 'preparing', updatedAt: ts }, { merge: true });
        return 'preparing';
      }
      throw Object.assign(new Error('Order is not currently assigned to you for rejection.'), { status: 409 });
    });
    return res.json({ ok: true, status });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not respond to order.' });
  }
});

// Toggle purchased item checkbox while shopping at the local grocery shop
app.post('/api/delivery/orders/:id/shop-check', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const productId = String(req.body?.productId || '').trim();
  if (!productId) return res.status(400).json({ error: 'productId required.' });
  const ref = db.collection('orders').doc(req.params.id);
  try {
    const purchasedProductIds = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('Order not found.'), { status: 404 });
      const ord = snap.data();
      if (ord.deliveryExecutiveId !== rider.id && !canManageDeliveries(req)) {
        throw Object.assign(new Error('Not assigned to you.'), { status: 403 });
      }
      if (!['rider_assigned', 'picked_up', 'out_for_delivery'].includes(ord.status)) {
        throw Object.assign(new Error('Shopping checklist is only editable on active orders.'), { status: 400 });
      }
      const validIds = new Set((ord.items || []).map((i) => i.productId));
      if (!validIds.has(productId)) throw Object.assign(new Error('Item not found in this order.'), { status: 400 });
      const current = Array.isArray(ord.purchasedProductIds) ? ord.purchasedProductIds : [];
      const next = current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId];
      tx.update(ref, { purchasedProductIds: next, updatedAt: nowIso() });
      return next;
    });
    res.json({ purchasedProductIds });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not update checklist.' });
  }
});

app.post('/api/delivery/orders/:id/pickup', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const ref = db.collection('orders').doc(req.params.id);
  const nextStatus = req.body?.stage === 'out_for_delivery' ? 'out_for_delivery' : 'picked_up';
  const ts = nowIso();

  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw Object.assign(new Error('Order not found.'), { status: 404 });
      const ord = snap.data();
      if (ord.deliveryExecutiveId !== rider.id && !canManageDeliveries(req)) {
        throw Object.assign(new Error('Not assigned to you.'), { status: 403 });
      }
      const allowedFrom = nextStatus === 'picked_up' ? ['rider_assigned'] : ['rider_assigned', 'picked_up'];
      if (!allowedFrom.includes(ord.status)) {
        throw Object.assign(new Error(`Cannot move order from "${ord.status}" to "${nextStatus}".`), { status: 400 });
      }
      tx.update(ref, {
        status: nextStatus,
        statusHistory: [...(ord.statusHistory || []), { status: nextStatus, label: STAGE_LABELS[nextStatus], at: ts, note: `Updated by ${rider.name}` }],
        updatedAt: ts,
      });
      tx.set(
        db.collection('deliveryTracking').doc(ref.id),
        { orderId: ref.id, ownerId: ord.ownerId, deliveryExecutiveId: ord.deliveryExecutiveId, status: nextStatus, etaMinutes: nextStatus === 'out_for_delivery' ? 7 : 11, updatedAt: ts },
        { merge: true }
      );
    });
    res.json({ ok: true, status: nextStatus });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not update delivery stage.' });
  }
});

app.post('/api/delivery/orders/:id/location', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const orderSnap = await db.collection('orders').doc(req.params.id).get();
  if (!orderSnap.exists) return res.status(404).json({ error: 'Order not found.' });
  const ord = orderSnap.data();
  if (ord.deliveryExecutiveId !== rider.id && !canManageDeliveries(req)) {
    return res.status(403).json({ error: 'Not assigned to you.' });
  }
  if (!['rider_assigned', 'picked_up', 'out_for_delivery'].includes(ord.status)) {
    return res.status(400).json({ error: 'Live location updates are only allowed for in-flight deliveries.' });
  }
  const lat = req.body?.lat;
  const lng = req.body?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Valid numeric lat/lng required.' });
  }
  const rawEta = req.body?.etaMinutes;
  const etaMinutes = typeof rawEta === 'number' && Number.isFinite(rawEta) ? Math.min(120, Math.max(1, Math.round(rawEta))) : 5;
  const targetRiderId = req.userProfile.role === 'admin' && ord.deliveryExecutiveId ? ord.deliveryExecutiveId : rider.id;
  const ts = nowIso();
  await Promise.all([
    db.collection('deliveryTracking').doc(req.params.id).set(
      { orderId: req.params.id, ownerId: ord.ownerId, deliveryExecutiveId: ord.deliveryExecutiveId, currentLocation: { lat, lng }, etaMinutes, updatedAt: ts },
      { merge: true }
    ),
    db.collection('deliveryExecutives').doc(targetRiderId).update({ location: { lat, lng, updatedAt: ts }, updatedAt: ts }),
  ]);
  res.json({ ok: true });
});

app.post('/api/delivery/orders/:id/deliver', verifyAuth, requireDeliveryOrAdmin, async (req, res) => {
  const rider = await resolveRider(req);
  if (!rider) return res.status(404).json({ error: 'Rider profile not found.' });
  const ref = db.collection('orders').doc(req.params.id);
  const execRef = db.collection('deliveryExecutives').doc(rider.id);
  const otp = String(req.body?.otp || '').trim();
  const proofNote = String(req.body?.proofNote || '').trim().slice(0, 200);
  const proofImage = String(req.body?.proofImage || '').slice(0, 120000);
  const isAdmin = canManageDeliveries(req);
  const ts = nowIso();

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { failed: true, status: 404, error: 'Order not found.' };
      const ord = snap.data();
      if (ord.deliveryExecutiveId !== rider.id && !isAdmin) {
        return { failed: true, status: 403, error: 'Not assigned to you.' };
      }
      if (!['rider_assigned', 'picked_up', 'out_for_delivery'].includes(ord.status)) {
        return { failed: true, status: 400, error: `Order cannot be marked delivered from status "${ord.status}".` };
      }

      const lockedUntil = Number(ord.otpLockedUntil || 0);
      if (!isAdmin && lockedUntil > Date.now()) {
        return { failed: true, status: 429, error: 'Too many wrong OTP attempts. Please try again in a few minutes or contact Admin.' };
      }

      if (!isAdmin) {
        if (!ord.deliveryOtp || otp !== String(ord.deliveryOtp)) {
          const attempts = Number(ord.otpFailedAttempts || 0) + 1;
          tx.update(ref, {
            otpFailedAttempts: attempts,
            ...(attempts >= 5 ? { otpLockedUntil: Date.now() + 10 * 60 * 1000 } : {}),
            updatedAt: ts,
          });
          // Return sentinel so transaction COMMITS the incremented attempt counter / lockout!
          return {
            failed: true,
            status: attempts >= 5 ? 429 : 400,
            error: attempts >= 5 ? 'OTP locked for 10 minutes after too many wrong attempts.' : 'Valid 4-digit customer delivery OTP is required.',
          };
        }
      } else if (otp && ord.deliveryOtp && otp !== String(ord.deliveryOtp)) {
        return { failed: true, status: 400, error: 'Incorrect delivery OTP.' };
      } else if (!otp && !proofNote && !proofImage) {
        return { failed: true, status: 400, error: 'Enter the customer OTP or provide a delivery proof note/photo.' };
      }

      const targetExecRef =
        isAdmin && ord.deliveryExecutiveId
          ? db.collection('deliveryExecutives').doc(ord.deliveryExecutiveId)
          : execRef;
      const targetExecSnap = await tx.get(targetExecRef);
      const execData = targetExecSnap.exists ? targetExecSnap.data() : rider;
      const actorName = execData.name || rider.name;

      tx.update(ref, {
        status: 'delivered',
        paymentStatus: ord.paymentMethod === 'cod' ? 'paid' : ord.paymentStatus,
        deliveryProofNote: proofNote || (otp ? 'Verified with OTP' : 'Admin completed delivery'),
        deliveryProofImage: proofImage || '',
        otpFailedAttempts: 0,
        otpLockedUntil: 0,
        deliveredAt: ts,
        statusHistory: [...(ord.statusHistory || []), { status: 'delivered', label: 'Delivered', at: ts, note: `Completed by ${actorName}` }],
        updatedAt: ts,
      });
      tx.set(db.collection('payments').doc(`pay-${ref.id}`), { status: ord.paymentMethod === 'cod' ? 'paid' : ord.paymentStatus, updatedAt: ts }, { merge: true });
      tx.set(db.collection('deliveryTracking').doc(ref.id), { orderId: ref.id, ownerId: ord.ownerId, deliveryExecutiveId: ord.deliveryExecutiveId, status: 'delivered', etaMinutes: 0, updatedAt: ts }, { merge: true });
      if (targetExecSnap.exists) {
        tx.update(targetExecRef, {
          currentOrderId: null,
          isAvailable: true,
          totalDeliveries: (execData.totalDeliveries || 0) + 1,
          completedDeliveries: (execData.completedDeliveries || 0) + 1,
          todayEarnings: round2((execData.todayEarnings || 0) + RIDER_DELIVERY_FEE),
          totalEarnings: round2((execData.totalEarnings || 0) + RIDER_DELIVERY_FEE),
          updatedAt: ts,
        });
      }
      return { failed: false };
    });

    if (result.failed) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({ ok: true, earned: RIDER_DELIVERY_FEE });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not mark order delivered.' });
  }
});

// Serve static Vite build
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.use((req, res, next) =>
  req.method !== 'GET' || req.path.startsWith('/api/')
    ? next()
    : res.sendFile(path.join(distDir, 'index.html'), (err) => err && next())
);

const portArg = process.argv.find((a) => a.startsWith('--port='))?.split('=')[1];
const port = Number(process.env.PORT || portArg) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`GHARTAK server listening on http://localhost:${port}`);
});
