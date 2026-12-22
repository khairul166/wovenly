/**
 * Wovenly — Global store configuration & brand metadata.
 * Single place to rebrand name, currency, shipping thresholds, and promo codes.
 */

export const ADMIN_KEYS = {
  PRODUCTS: 'wv:admin:products',
  PROMOS: 'wv:admin:promos',
  SETTINGS: 'wv:admin:settings',
  DEMO_ORDERS: 'wv:admin:orders',
  MEDIA: 'wv:admin:media',
  MEDIA_META: 'wv:admin:media_meta',
  MEDIA_DELETED: 'wv:admin:media_deleted',
  CATEGORIES: 'wv:admin:categories',
  BRANDS: 'wv:admin:brands',
  TAGS: 'wv:admin:tags',
  ATTRIBUTES: 'wv:admin:attributes',
  REVIEWS: 'wv:admin:reviews',
  USERS: 'wv:admin:users',
  ROLES: 'wv:admin:roles',
  DISCOUNTS: 'wv:admin:discounts',
};

export const DEFAULT_BRAND = {
  name: 'Wovenly',
  wordmark: 'wovenly',
  tagline: 'Everyday pieces, made to last.',
  blurb: 'Small-batch clothing made from European linen, organic cotton, and recycled fibres. Designed for calm, everyday wear.',
  email: 'hello@wovenly.example',
  phone: '+1 (555) 234-8910',
  address: '42 Mercer Walk, Portland, OR 97209',
  hours: 'Daily, 9:00 AM – 7:00 PM EST',
  social: {
    instagram: 'https://instagram.com/wovenly',
    facebook: 'https://facebook.com/wovenly',
    youtube: 'https://youtube.com/@wovenly',
    tiktok: 'https://tiktok.com/@wovenly',
  },
};

export const DEFAULT_SETTINGS = {
  announcementMessage: 'Free shipping on orders over $75 · 30-day easy returns',
  freeShippingCents: 7500,
  taxRate: 0.08,
  email: DEFAULT_BRAND.email,
  phone: DEFAULT_BRAND.phone,
  address: DEFAULT_BRAND.address,
  autoOpenBag: false,
};

export const STORE_SETTINGS = (() => {
  try {
    const raw = window.localStorage.getItem(ADMIN_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
})();

export const BRAND = {
  ...DEFAULT_BRAND,
  email: STORE_SETTINGS.email,
  phone: STORE_SETTINGS.phone,
  address: STORE_SETTINGS.address,
};

export const CURRENCY = {
  code: 'USD',
  locale: 'en-US',
};

export const FREE_SHIPPING_CENTS = Number(STORE_SETTINGS.freeShippingCents) || 0;
export const TAX_RATE = typeof STORE_SETTINGS.taxRate === 'number' ? STORE_SETTINGS.taxRate : 0.08;
export const AUTO_OPEN_BAG = Boolean(STORE_SETTINGS.autoOpenBag);

export const ANNOUNCEMENT_MESSAGE = STORE_SETTINGS.announcementMessage;

export const SHIPPING_METHODS = [
  { id: 'standard', label: 'Standard shipping', eta: '3–5 business days', priceCents: 800, freeOverThreshold: true },
  { id: 'express', label: 'Express shipping', eta: '1–2 business days', priceCents: 1800, freeOverThreshold: false },
  { id: 'pickup', label: 'Studio pickup', eta: 'Ready in 24 hours', priceCents: 0, freeOverThreshold: false },
];

export const DEFAULT_PROMOS = {
  WELCOME10: { type: 'percent', value: 10, label: '10% off your order', active: true },
  LINEN15: { type: 'percent', value: 15, label: '15% off seasonal linen', active: true },
};

export const PROMO_CODES = (() => {
  try {
    const raw = window.localStorage.getItem(ADMIN_KEYS.PROMOS);
    if (!raw) return { ...DEFAULT_PROMOS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...DEFAULT_PROMOS };
    const activeOnly = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && v.active !== false) activeOnly[k] = v;
    }
    return activeOnly;
  } catch {
    return { ...DEFAULT_PROMOS };
  }
})();

export const POPULAR_SEARCHES = ['Linen shirt', 'Pleated trousers', 'Chore jacket', 'Canvas tote', 'Merino'];
