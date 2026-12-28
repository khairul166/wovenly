/**
 * Wovenly — Application state, localStorage persistence (wv: prefix), and custom events.
 * Cart stores only productId/size/color/qty; prices are always looked up from products.js.
 */

import { FREE_SHIPPING_CENTS, PROMO_CODES, SHIPPING_METHODS, TAX_RATE } from './config.js';
import { getProduct } from './data/products.js';
import { computeCartDiscounts } from './discounts.js';

export const STORAGE_KEYS = {
  CART: 'wv:cart',
  WISHLIST: 'wv:wishlist',
  USER: 'wv:user',
  ORDERS: 'wv:orders',
  CONSENT: 'wv:consent',
  RECENT: 'wv:recent',
  ANNOUNCEMENT: 'wv:announcement-dismissed',
  NOTE: 'wv:note',
};

const memoryFallback = new Map();

function readStorage(key, defaultValue) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch {
    return memoryFallback.has(key) ? memoryFallback.get(key) : defaultValue;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    memoryFallback.set(key, value);
  }
}

export function cartLineKey(item) {
  return `${item.productId}|${item.size}|${item.color}`;
}

function getMaxQty(product, size, color = '') {
  const inv = product?.inventory;
  const vars = Array.isArray(product?.variations) ? product.variations : [];
  const pType = String(product?.productType || product?.type || 'simple').toLowerCase();
  const isVar = pType === 'variable' || vars.length > 0;

  if (inv?.soldIndividually) return 1;

  if (isVar && vars.length) {
    if (inv?.backorders === 'yes' || inv?.backorders === 'notify') return 99;
    const colorObj = (product.colors || []).find((c) => c.key === color);
    const colorName = String(colorObj?.name || color || '').trim().toLowerCase();
    const sizeName = String(size || '').trim().toLowerCase();
    const matched =
      vars.find((v) => {
        const parts = String(v.label || '').split('/').map((s) => s.trim().toLowerCase());
        return parts.length >= 2
          ? parts[0] === colorName && parts[1] === sizeName
          : String(v.label || '').trim().toLowerCase() === sizeName;
      }) ||
      vars.find((v) => {
        const lbl = String(v.label || '').toLowerCase();
        return colorName && sizeName && lbl.includes(colorName) && lbl.includes(sizeName);
      });
    if (matched && matched.stock !== '' && matched.stock != null) {
      return Math.max(0, Math.min(Number(matched.stock), 99));
    }
  }

  if (inv && typeof inv === 'object') {
    if (!inv.manageStock) {
      return inv.status === 'outofstock' ? 0 : 10;
    }
    if (inv.backorders === 'yes' || inv.backorders === 'notify') {
      return 99;
    }
    if (typeof inv.quantity === 'number') {
      return Math.max(0, Math.min(inv.quantity, 99));
    }
  }
  const stockQty = product?.stock?.[size];
  return typeof stockQty === 'number' ? Math.max(0, Math.min(stockQty, 99)) : 10;
}

export function getCart() {
  const raw = readStorage(STORAGE_KEYS.CART, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && getProduct(item.productId) && item.qty > 0);
}

function saveCart(items) {
  writeStorage(STORAGE_KEYS.CART, items);
  document.dispatchEvent(new CustomEvent('cart:change', { detail: { items } }));
}

export function addToCart({ productId, size, color, qty = 1 }) {
  const product = getProduct(productId);
  if (!product) return null;

  const chosenSize = size || product.sizes[0];
  const chosenColor = color || product.colors[0]?.key || 'default';
  const items = getCart();
  const key = cartLineKey({ productId, size: chosenSize, color: chosenColor });
  const maxQty = getMaxQty(product, chosenSize, chosenColor);

  const existing = items.find((i) => cartLineKey(i) === key);
  if (existing) {
    existing.qty = Math.min(existing.qty + qty, maxQty);
  } else {
    items.push({ productId, size: chosenSize, color: chosenColor, qty: Math.min(Math.max(qty, 1), maxQty) });
  }

  saveCart(items);
  return { product, size: chosenSize, color: chosenColor };
}

export function updateQty(key, qty) {
  const items = getCart();
  const idx = items.findIndex((i) => cartLineKey(i) === key);
  if (idx === -1) return;

  if (qty <= 0) {
    items.splice(idx, 1);
  } else {
    const product = getProduct(items[idx].productId);
    const maxQty = getMaxQty(product, items[idx].size, items[idx].color);
    items[idx].qty = Math.min(qty, maxQty);
  }
  saveCart(items);
}

export function removeFromCart(key) {
  const items = getCart().filter((i) => cartLineKey(i) !== key);
  saveCart(items);
}

export function clearCart() {
  saveCart([]);
}

export function cartCount() {
  return getCart().reduce((sum, item) => sum + item.qty, 0);
}

export function cartTotals({ promo = '', shippingMethod = 'standard' } = {}) {
  const items = getCart();
  const subtotal = items.reduce((sum, item) => {
    const product = getProduct(item.productId);
    return sum + (product ? product.price * item.qty : 0);
  }, 0);

  const productsMap = new Map();
  items.forEach((item) => {
    const product = getProduct(item.productId);
    if (product) productsMap.set(item.productId, product);
  });
  const dyn = computeCartDiscounts(items, productsMap, subtotal);
  const autoDiscount = dyn.totalDiscountCents;

  const code = promo.trim().toUpperCase();
  const promoRule = PROMO_CODES[code];
  let promoDiscount = 0;
  const remainingAfterAuto = Math.max(0, subtotal - autoDiscount);
  if (promoRule && remainingAfterAuto > 0) {
    promoDiscount =
      promoRule.type === 'percent'
        ? Math.round(remainingAfterAuto * (promoRule.value / 100))
        : Math.min(remainingAfterAuto, promoRule.value);
  }
  const discount = autoDiscount + promoDiscount;

  const discountedSubtotal = Math.max(0, subtotal - discount);
  const method = SHIPPING_METHODS.find((m) => m.id === shippingMethod) || SHIPPING_METHODS[0];
  let shipping = 0;
  if (discountedSubtotal > 0) {
    const qualifiesFree = method.freeOverThreshold && discountedSubtotal >= FREE_SHIPPING_CENTS;
    shipping = qualifiesFree ? 0 : method.priceCents;
  }

  const tax = Math.round(discountedSubtotal * TAX_RATE);
  const total = discountedSubtotal + shipping + tax;
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_CENTS - discountedSubtotal);
  const freeShippingProgress = Math.min(1, discountedSubtotal / FREE_SHIPPING_CENTS);

  return {
    subtotal,
    discount,
    autoDiscount,
    promoDiscount,
    appliedRules: dyn.appliedRules,
    shipping,
    tax,
    total,
    remainingForFreeShipping,
    freeShippingProgress,
  };
}

export function getWishlist() {
  const raw = readStorage(STORAGE_KEYS.WISHLIST, []);
  return Array.isArray(raw) ? raw.filter((id) => Boolean(getProduct(id))) : [];
}

export function isWished(productId) {
  return getWishlist().includes(productId);
}

export function wishlistCount() {
  return getWishlist().length;
}

export function toggleWishlist(productId) {
  if (!getProduct(productId)) return false;
  const list = getWishlist();
  const exists = list.includes(productId);
  const next = exists ? list.filter((id) => id !== productId) : [...list, productId];
  writeStorage(STORAGE_KEYS.WISHLIST, next);
  document.dispatchEvent(new CustomEvent('wishlist:change', { detail: { list: next, productId, wished: !exists } }));

  const csrf = typeof document !== 'undefined'
    ? document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
    : '';
  if (csrf && getUser()) {
    fetch('/api/v1/my-wishlist/toggle', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': csrf,
      },
      body: JSON.stringify({ productId }),
    }).catch(() => {});
  }

  return !exists;
}

// DEMO ONLY – replace with real API
export function getUser() {
  return readStorage(STORAGE_KEYS.USER, null);
}

// DEMO ONLY – replace with real API
export function login(user) {
  const existing = getUser();
  const next = {
    id: user.id || existing?.id || `usr_${Date.now()}`,
    name: user.name || existing?.name || 'Alex Rivera',
    email: user.email,
    phone: user.phone ?? existing?.phone ?? '',
    birthday: user.birthday ?? existing?.birthday ?? '',
    addresses: user.addresses || existing?.addresses || [
      {
        id: 'addr_default',
        label: 'Home',
        name: user.name || 'Alex Rivera',
        line1: 'House 14, Road 9/A',
        division: 'Dhaka',
        city: 'Dhanmondi',
        area: 'Dhaka',
        postal: '1209',
        country: 'Bangladesh',
        isDefault: true,
      },
    ],
  };
  writeStorage(STORAGE_KEYS.USER, next);
  return next;
}

// DEMO ONLY – replace with real API
export function updateUser(patch) {
  const current = getUser();
  if (!current) return null;
  const next = { ...current, ...patch };
  writeStorage(STORAGE_KEYS.USER, next);
  return next;
}

// DEMO ONLY – replace with real API
export function logout() {
  writeStorage(STORAGE_KEYS.USER, null);
}

// DEMO ONLY – replace with real API
export function getOrders() {
  const raw = readStorage(STORAGE_KEYS.ORDERS, []);
  return Array.isArray(raw) ? raw : [];
}

// DEMO ONLY – replace with real API
export function getOrderNote() {
  const val = readStorage(STORAGE_KEYS.NOTE, '');
  return typeof val === 'string' ? val : '';
}

export function setOrderNote(note) {
  writeStorage(STORAGE_KEYS.NOTE, String(note || '').slice(0, 250));
}

export function placeOrder(orderPayload) {
  const { createAccount, ...safePayload } = orderPayload || {};
  const orders = getOrders();
  const order = {
    id: `WV-${Math.floor(100000 + Math.random() * 900000)}`,
    createdAt: new Date().toISOString(),
    status: 'processing',
    ...safePayload,
  };
  writeStorage(STORAGE_KEYS.ORDERS, [order, ...orders]);

  // Automatically decrement product inventory (supports negative backorder stock)
  try {
    const rawProds = window.localStorage.getItem('wv:admin:products');
    if (rawProds && Array.isArray(order.items) && order.items.length) {
      const prods = JSON.parse(rawProds);
      if (Array.isArray(prods)) {
        let changed = false;
        for (const item of order.items) {
          const qty = Math.max(1, Number(item.qty) || 1);
          const idx = prods.findIndex((p) => p.id === item.productId || p.slug === item.productId);
          if (idx === -1) continue;
          const p = { ...prods[idx] };
          if (p.inventory && p.inventory.manageStock) {
            const curQty = Number(p.inventory.quantity ?? 0);
            const allowBack = p.inventory.backorders === 'yes' || p.inventory.backorders === 'notify';
            const nextQty = allowBack ? curQty - qty : Math.max(0, curQty - qty);
            p.inventory = { ...p.inventory, quantity: nextQty };
            changed = true;
          }
          if (p.stock && typeof p.stock === 'object' && item.size && p.stock[item.size] !== undefined) {
            const curSz = Number(p.stock[item.size]) || 0;
            const allowBack = p.inventory?.backorders === 'yes' || p.inventory?.backorders === 'notify';
            p.stock = { ...p.stock, [item.size]: allowBack ? curSz - qty : Math.max(0, curSz - qty) };
            changed = true;
          }
          prods[idx] = p;
        }
        if (changed) {
          window.localStorage.setItem('wv:admin:products', JSON.stringify(prods));
        }
      }
    }
  } catch (err) {
    console.warn('[Wovenly] Stock deduction skipped:', err);
  }

  clearCart();
  setOrderNote('');
  try { window.localStorage.setItem('wv:promo', JSON.stringify('')); } catch {}

  // Persist order straight to Laravel DB & deduct stock server-side
  try {
    fetch('/api/v1/orders', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(createAccount ? { ...order, createAccount } : order),
    }).catch((err) => console.warn('[Wovenly] Laravel order API skipped:', err));
  } catch {}

  return order;
}

export function addRecentProduct(productId) {
  if (!getProduct(productId)) return;
  const list = readStorage(STORAGE_KEYS.RECENT, []);
  const next = [productId, ...(Array.isArray(list) ? list.filter((id) => id !== productId) : [])].slice(0, 8);
  writeStorage(STORAGE_KEYS.RECENT, next);
}

export function getRecentProducts() {
  const list = readStorage(STORAGE_KEYS.RECENT, []);
  return Array.isArray(list) ? list.filter((id) => Boolean(getProduct(id))) : [];
}

export function getConsent() {
  return readStorage(STORAGE_KEYS.CONSENT, null);
}

export function setConsent(choice) {
  writeStorage(STORAGE_KEYS.CONSENT, choice);
}

export function isAnnouncementDismissed() {
  return Boolean(readStorage(STORAGE_KEYS.ANNOUNCEMENT, false));
}

export function dismissAnnouncement() {
  writeStorage(STORAGE_KEYS.ANNOUNCEMENT, true);
}
