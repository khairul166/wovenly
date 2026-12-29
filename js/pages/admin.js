/**
 * Wovenly — Admin Dashboard controller (admin.html).
 * Manages live storefront products (incl. videos & stock), orders, customers,
 * promo codes, and store settings persisted in localStorage (wv:admin:*).
 */

import { initPhoneInputs } from '../phone-input.js';
import {
  ADMIN_KEYS,
  DEFAULT_PROMOS,
  DEFAULT_SETTINGS,
  FREE_SHIPPING_CENTS,
  PROMO_CODES,
  SHIPPING_METHODS,
  STORE_SETTINGS,
  TAX_RATE,
} from '../config.js';
import { initBangladeshAddressSelector } from '../data/bd-locations.js';
import { CATEGORIES, DEFAULT_PRODUCTS, PRODUCTS } from '../data/products.js';
import { STORAGE_KEYS, getOrders, getUser } from '../store.js';
import { DEFAULT_MSGR_TEMPLATE, DEFAULT_WA_TEMPLATE, buildWhatsAppInvoiceUrl } from '../channels.js';
import { SUPPORTED_CURRENCIES, escapeHtml, formatMoneyCustom, formatPrice, iconSvg, qs, qsa, showToast } from '../ui.js';

const ROOT_BASE = /\/admin(\/|$)/.test(window.location.pathname) || document.body?.dataset?.adminPage ? '../' : '';

const ADMIN_THEME_KEY = 'wovenly.admin.theme';
function applyAdminTheme(mode) {
  const isDark = mode === 'dark';
  if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  const btn = document.querySelector('[data-js="admin-theme-toggle"]');
  if (btn) {
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  }
}
try {
  const savedTheme = window.localStorage.getItem(ADMIN_THEME_KEY);
  if (savedTheme === 'dark') applyAdminTheme('dark');
} catch {}

function initAdminThemeToggle() {
  const right = document.querySelector('.admin-topbar__right');
  if (!right || right.querySelector('[data-js="admin-theme-toggle"]')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'admin-theme-btn';
  btn.setAttribute('data-js', 'admin-theme-toggle');
  btn.innerHTML = `
    <svg class="icon-moon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
    <svg class="icon-sun" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
  `;
  right.appendChild(btn);
  applyAdminTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  btn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { window.localStorage.setItem(ADMIN_THEME_KEY, next); } catch {}
    applyAdminTheme(next);
  });
}

function assetUrl(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|\.\.\/|\/)/i.test(s)) return s;
  return `${ROOT_BASE}${s}`;
}

function productImgSrc(val, size = 480) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|\/|\.\.\/|assets\/)/i.test(s)) return assetUrl(s);
  return `${ROOT_BASE}assets/img/products/${s}-${size}.webp`;
}

function mediaItemProductValue(m) {
  if (!m) return '';
  if (String(m.id || '').startsWith('pi-') && m.copyValue) return m.copyValue;
  return m.src || m.mediaUrl || '';
}

const ALL_IMAGE_STEMS = [
  'linen-shirt-sage-front',
  'linen-shirt-sage-detail',
  'oxford-shirt-ivory-front',
  'oxford-shirt-ivory-detail',
  'chore-jacket-fern-front',
  'chore-jacket-fern-detail',
  'pleated-trouser-ink-front',
  'pleated-trouser-ink-detail',
  'canvas-tote-oat-front',
  'canvas-tote-oat-detail',
  'merino-polo-stone-front',
  'merino-polo-stone-detail',
  'camp-shirt-sand-front',
  'camp-shirt-sand-detail',
  'wide-trouser-olive-front',
  'wide-trouser-olive-detail',
  'merino-scarf-oat-front',
  'merino-scarf-oat-detail',
  'linen-overshirt-fern-front',
  'linen-overshirt-fern-detail',
  'poplin-shirt-ecru-front',
  'poplin-shirt-ecru-detail',
  'weekend-set-sage-front',
  'weekend-set-sage-detail',
  'resort-shirt-sage-front',
  'resort-shirt-sage-detail',
  'linen-shirt-ink-front',
  'linen-shirt-ink-detail',
  'chore-jacket-sand-front',
  'chore-jacket-sand-detail',
  'wide-trouser-stone-front',
  'wide-trouser-stone-detail',
];

const ORDER_STATUSES = ['processing', 'packed', 'shipped', 'delivered', 'cancelled'];
const DEFAULT_SIZES = ['XS', 'S', 'M', 'L', 'XL'];

const SEEDED_DEMO_ORDERS = [
  {
    id: 'WV-100245',
    createdAt: '2026-12-17T11:20:00Z',
    status: 'shipped',
    payment: 'card',
    shippingMethod: 'standard',
    customer: { name: 'Nadia Rahman', email: 'nadia.rahman@example.com', phone: '+880 1711-223344' },
    address: { name: 'Nadia Rahman', line1: 'House 22, Road 11, Banani', division: 'Dhaka', area: 'Dhaka', city: 'Banani', postal: '1213', country: 'Bangladesh' },
    items: [
      { productId: 'relaxed-linen-shirt', size: 'M', color: 'sage', qty: 1, price: 6800 },
      { productId: 'double-pleated-trouser', size: 'M', color: 'ink', qty: 1, price: 9600 },
    ],
    totals: { subtotal: 16400, discount: 0, shipping: 0, tax: 1312, total: 17712 },
    note: 'Please call before delivery.',
    _demo: true,
  },
  {
    id: 'WV-100244',
    createdAt: '2026-12-16T08:45:00Z',
    status: 'delivered',
    payment: 'cod',
    shippingMethod: 'express',
    customer: { name: 'Tariq Hasan', email: 'tariq.hasan@example.com', phone: '+880 1819-445566' },
    address: { name: 'Tariq Hasan', line1: 'Flat 4B, Nasirabad Housing', division: 'Chattogram', area: 'Chattogram', city: 'Panchlaish', postal: '4203', country: 'Bangladesh' },
    items: [{ productId: 'fern-twill-chore-jacket', size: 'L', color: 'fern', qty: 1, price: 12800 }],
    totals: { subtotal: 12800, discount: 1280, shipping: 1800, tax: 922, total: 14242 },
    promo: 'WELCOME10',
    note: '',
    _demo: true,
  },
  {
    id: 'WV-100243',
    createdAt: '2026-12-15T15:10:00Z',
    status: 'processing',
    payment: 'cod',
    shippingMethod: 'standard',
    customer: { name: 'Hannah Lindqvist', email: 'hannah.l@example.com', phone: '+1 555-391-4022' },
    address: { name: 'Hannah Lindqvist', line1: '814 Pine St, Apt 6', division: '', area: 'WA', city: 'Seattle', postal: '98101', country: 'United States' },
    items: [
      { productId: 'heavy-canvas-everyday-tote', size: 'One size', color: 'oat', qty: 1, price: 5400 },
      { productId: 'organic-oxford-shirt', size: 'S', color: 'ivory', qty: 1, price: 6200 },
    ],
    totals: { subtotal: 11600, discount: 0, shipping: 0, tax: 928, total: 12528 },
    note: 'Gift wrap if available.',
    _demo: true,
  },
  {
    id: 'WV-100242',
    createdAt: '2026-12-13T19:02:00Z',
    status: 'packed',
    payment: 'card',
    shippingMethod: 'standard',
    customer: { name: 'Farhana Karim', email: 'farhana.k@example.com', phone: '+880 1912-778899' },
    address: { name: 'Farhana Karim', line1: 'House 7, Road 4, Uttara Sector 7', division: 'Dhaka', area: 'Dhaka', city: 'Uttara', postal: '1230', country: 'Bangladesh' },
    items: [{ productId: 'fine-merino-knit-polo', size: 'M', color: 'stone', qty: 2, price: 7800 }],
    totals: { subtotal: 15600, discount: 0, shipping: 0, tax: 1248, total: 16848 },
    note: '',
    _demo: true,
  },
  {
    id: 'WV-100241',
    createdAt: '2026-12-11T10:30:00Z',
    status: 'delivered',
    payment: 'card',
    shippingMethod: 'pickup',
    customer: { name: 'Marcus Delgado', email: 'marcus.d@example.com', phone: '+1 555-782-1190' },
    address: { name: 'Marcus Delgado', line1: '209 Congress Ave', division: '', area: 'TX', city: 'Austin', postal: '78701', country: 'United States' },
    items: [{ productId: 'sand-linen-camp-shirt', size: 'L', color: 'sand', qty: 1, price: 5800 }],
    totals: { subtotal: 5800, discount: 0, shipping: 0, tax: 464, total: 6264 },
    note: '',
    _demo: true,
  },
];

const TAB_META = {
  overview: { title: 'Overview', subtitle: 'Store performance, orders, and inventory at a glance.' },
  products: { title: 'All Products', subtitle: 'Add, edit, price, restock, and attach videos to storefront products.' },
  'add-product': { title: 'Add product', subtitle: 'Create a new product with photos, videos, variants, and inventory.' },
  'edit-product': { title: 'Edit product', subtitle: 'Update pricing, photos, videos, variants, and size inventory.' },
  categories: { title: 'Categories', subtitle: 'Organize Wovenly storefront categories, descriptions, and imagery.' },
  'add-category': { title: 'Add category', subtitle: 'Create a storefront category with details, images, and SEO metadata.' },
  'edit-category': { title: 'Edit category', subtitle: 'Update category details, parent hierarchy, images, and SEO metadata.' },
  brands: { title: 'Brands', subtitle: 'Manage partner mills, labels, and house brands across the catalog.' },
  'add-brand': { title: 'Add brand', subtitle: 'Create a brand with details, website, parent hierarchy, thumbnail, and country.' },
  'edit-brand': { title: 'Edit brand', subtitle: 'Update brand details, website, parent brand, thumbnail, and country.' },
  tags: { title: 'Tags', subtitle: 'Manage merchandising tags such as New, Bestseller, and Sale.' },
  'add-tag': { title: 'Add tag', subtitle: 'Create a merchandising tag with details, status, and SEO metadata.' },
  'edit-tag': { title: 'Edit tag', subtitle: 'Update tag details, status, and SEO metadata.' },
  attributes: { title: 'Attributes', subtitle: 'Manage reusable product attributes including color swatches, sizes, fabrics, and fit.' },
  reviews: { title: 'Reviews', subtitle: 'Moderate customer ratings, feedback, and product reviews.' },
  orders: { title: 'Orders', subtitle: 'Review live customer orders, update fulfillment status, and print invoices.' },
  'create-order': { title: 'Create order', subtitle: 'Manually add a phone, chat, or walk-in customer order.' },
  'order-details': { title: 'Order details', subtitle: 'Order items, payment summary, shipping address, and fulfillment status.' },
  customers: { title: 'Users', subtitle: 'Manage customers, staff accounts, roles, and order history.' },
  roles: { title: 'Roles', subtitle: 'Manage user roles, badge styles, and dashboard permissions.' },
  'view-user': { title: 'User details', subtitle: 'View profile, assigned role, permissions, and order history.' },
  'add-user': { title: 'Add user', subtitle: 'Create a new user account with role-based permissions.' },
  gallery: { title: 'Gallery', subtitle: 'All storefront photos, banners, lookbook imagery, and product videos in one place.' },
  promos: { title: 'Coupons', subtitle: 'Create and toggle promo codes synced to Bag and Checkout.' },
  'add-coupon': { title: 'Create coupon', subtitle: 'Create a promo code synced immediately to Bag and Checkout.' },
  'edit-coupon': { title: 'Edit coupon', subtitle: 'Update coupon discount value, restrictions, and active status.' },
  discounts: { title: 'Discount rules', subtitle: 'Create dynamic Product, Bulk/Tiered, Cart, BOGO, and Bundle discounts.' },
  'add-discount': { title: 'Create discount rule', subtitle: 'Configure a dynamic Product, Bulk/Tiered, Cart, BOGO, or Bundle discount rule.' },
  'edit-discount': { title: 'Edit discount rule', subtitle: 'Update rule filters, discount values, tiers, schedule, and priority.' },
  analytics: { title: 'Analytics overview', subtitle: 'Revenue, orders, and store performance with previous period comparison.' },
  'analytics-products': { title: 'Products analytics', subtitle: 'Track units sold, product revenue, and category performance.' },
  'analytics-orders': { title: 'Orders analytics', subtitle: 'Monitor order volume, average order value, and fulfillment trends.' },
  'analytics-revenue': { title: 'Revenue analytics', subtitle: 'Gross sales, discounts, shipping, taxes, and net revenue over time.' },
  'analytics-coupons': { title: 'Coupons analytics', subtitle: 'Measure promo code usage, discounted orders, and total savings.' },
  'analytics-stock': { title: 'Stock analytics', subtitle: 'Inventory levels, stock value, low-stock alerts, and out-of-stock SKUs.' },
  'analytics-taxes': { title: 'Tax analytics', subtitle: 'Taxable sales, estimated tax collected, and order-level tax breakdown.' },
  settings: { title: 'General settings', subtitle: 'Store details, announcement bar, currency, and tax configuration.' },
  'settings-products': { title: 'Products settings', subtitle: 'Configure catalog display, stock thresholds, units, and review rules.' },
  'settings-shipping': { title: 'Shipping settings', subtitle: 'Manage delivery methods, free shipping threshold, and tracking prefix.' },
  'settings-tax': { title: 'Tax settings', subtitle: 'Configure zone-wise tax rates, shipping tax, and inclusive/exclusive pricing.' },
  'settings-payments': { title: 'Payments settings', subtitle: 'Enable and configure COD, Card, bKash, Nagad, and Bank Transfer.' },
  'settings-accounts': { title: 'Accounts & Privacy', subtitle: 'Control guest checkout, account creation, and privacy policy rules.' },
  'settings-emails': { title: 'Email settings', subtitle: 'Configure sender identity, email footer, and order notification alerts.' },
  'settings-integration': { title: 'Integration settings', subtitle: 'Connect Analytics, Meta Pixel, WhatsApp Business, webhooks, and API keys.' },
  'settings-visibility': { title: 'Site visibility', subtitle: 'Switch between Live, Coming soon, and Password protected storefront modes.' },
  'settings-advanced': { title: 'Advanced settings', subtitle: 'Manage page endpoints, data exports, cache tools, and factory reset.' },
};

const TAB_PAGES = {
  overview: 'index.html',
  products: 'products.html',
  'add-product': 'add-product.html',
  'edit-product': 'edit-product.html',
  categories: 'categories.html',
  'add-category': 'add-category.html',
  'edit-category': 'edit-category.html',
  brands: 'brands.html',
  'add-brand': 'add-brand.html',
  'edit-brand': 'edit-brand.html',
  tags: 'tags.html',
  'add-tag': 'add-tag.html',
  'edit-tag': 'edit-tag.html',
  attributes: 'attributes.html',
  reviews: 'reviews.html',
  orders: 'orders.html',
  'create-order': 'create-order.html',
  'order-details': 'order-details.html',
  customers: 'users.html',
  roles: 'roles.html',
  'view-user': 'view-user.html',
  'add-user': 'add-user.html',
  gallery: 'gallery.html',
  promos: 'promos.html',
  'add-coupon': 'add-coupon.html',
  'edit-coupon': 'edit-coupon.html',
  discounts: 'discounts.html',
  'add-discount': 'add-discount.html',
  'edit-discount': 'edit-discount.html',
  analytics: 'analytics.html',
  'analytics-products': 'analytics-products.html',
  'analytics-orders': 'analytics-orders.html',
  'analytics-revenue': 'analytics-revenue.html',
  'analytics-coupons': 'analytics-coupons.html',
  'analytics-stock': 'analytics-stock.html',
  'analytics-taxes': 'analytics-taxes.html',
  settings: 'settings.html',
  'settings-products': 'settings-products.html',
  'settings-shipping': 'settings-shipping.html',
  'settings-tax': 'settings-tax.html',
  'settings-payments': 'settings-payments.html',
  'settings-accounts': 'settings-accounts.html',
  'settings-emails': 'settings-emails.html',
  'settings-integration': 'settings-integration.html',
  'settings-visibility': 'settings-visibility.html',
  'settings-advanced': 'settings-advanced.html',
};

const initialPage = document.body?.dataset?.adminPage;
const initialSearch = new URLSearchParams(window.location.search).get('q') || '';

const state = {
  tab: initialPage && TAB_META[initialPage] ? initialPage : 'overview',
  chartRange: '30d',
  analyticsPreset: '30d',
  analyticsCompare: 'previous_period',
  discountTypeFilter: 'all',
  analyticsFrom: '',
  analyticsTo: '',
  analyticsChart: null,
  search: initialSearch,
  productCategory: 'all',
  productStockFilter: 'all',
  productSort: 'newest',
  productSortKey: 'newest',
  productSortDir: 'desc',
  productPage: 1,
  productPageSize: 10,
  categoryPage: 1,
  categoryPageSize: 10,
  brandPage: 1,
  brandPageSize: 10,
  tagPage: 1,
  tagPageSize: 10,
  attributePage: 1,
  attributePageSize: 10,
  reviewPage: 1,
  reviewPageSize: 5,
  orderStatusFilter: 'all',
  orderSortKey: 'date',
  orderSortDir: 'desc',
  orderPage: 1,
  orderPageSize: 5,
  orderSelected: new Set(),
  customerSortKey: 'totalSpent',
  customerSortDir: 'desc',
  customerRoleFilter: 'all',
  customerPage: 1,
  customerPageSize: 10,
  userSelected: new Set(),
  galleryFilter: 'all',
  galleryMonth: 'all',
  galleryAssign: 'all',
  galleryLimit: 15,
  gallerySelectMode: false,
  gallerySelected: new Set(),
  productSelected: new Set(),
  categorySelected: new Set(),
  brandSelected: new Set(),
  tagSelected: new Set(),
  reviewStatusFilter: 'all',
  revenueChart: null,
  categoryChart: null,
};

function renderSortTh(table, key, label, activeKey, activeDir) {
  const isCurrent = activeKey === key;
  const ariaSort = isCurrent ? (activeDir === 'asc' ? 'ascending' : 'descending') : 'none';
  return `
    <th aria-sort="${ariaSort}">
      <button type="button" class="sort-th-btn" data-js="sort-col" data-table="${table}" data-key="${key}">
        <span>${escapeHtml(label)}</span>
        <span class="sort-th-arrows" aria-hidden="true">
          <svg class="sort-arrow--up"><use href="${ROOT_BASE}assets/icons/sprite.svg#chevron-up"/></svg>
          <svg class="sort-arrow--down"><use href="${ROOT_BASE}assets/icons/sprite.svg#chevron-down"/></svg>
        </span>
      </button>
    </th>
  `;
}

function compareValues(a, b, dir = 'asc') {
  const mult = dir === 'asc' ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * mult;
  return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' }) * mult;
}

/* ---------- Storage helpers ---------- */
function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  window.localStorage.setItem(key, JSON.stringify(val));
}

function getProductsList() {
  const stored = readJson(ADMIN_KEYS.PRODUCTS, null);
  if (Array.isArray(stored) && stored.length) return stored;
  return PRODUCTS.map((p) => ({
    ...p,
    colors: p.colors.map((c) => ({ ...c })),
    sizes: [...p.sizes],
    stock: { ...p.stock },
    images: [...p.images],
    tags: [...p.tags],
    details: [...p.details],
    ...(p.videos ? { videos: p.videos.map((v) => (typeof v === 'string' ? v : { ...v })) } : {}),
  }));
}

function saveProductsList(list) {
  writeJson(ADMIN_KEYS.PRODUCTS, list);
  PRODUCTS.splice(0, PRODUCTS.length, ...list);
  syncSidebarCounts();
}

function getAllOrders() {
  const realOrders = getOrders();
  // In Laravel mode (real DB), NEVER inject fake SEEDED_DEMO_ORDERS / demo users
  if (document.querySelector('meta[name="csrf-token"]')) {
    return realOrders.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  const demoOrders = readJson(ADMIN_KEYS.DEMO_ORDERS, null);
  const seeded = Array.isArray(demoOrders) ? demoOrders : SEEDED_DEMO_ORDERS;
  const byId = new Map();
  [...realOrders, ...seeded].forEach((o) => {
    if (o?.id && !byId.has(o.id)) byId.set(o.id, o);
  });
  return Array.from(byId.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

function patchOrder(orderId, patch) {
  const realOrders = getOrders();
  const realIdx = realOrders.findIndex((o) => o.id === orderId);
  if (realIdx !== -1) {
    realOrders[realIdx] = { ...realOrders[realIdx], ...patch };
    writeJson(STORAGE_KEYS.ORDERS, realOrders);
    return realOrders[realIdx];
  }
  const storedDemo = readJson(ADMIN_KEYS.DEMO_ORDERS, SEEDED_DEMO_ORDERS.map((o) => ({ ...o })));
  const demoIdx = storedDemo.findIndex((o) => o.id === orderId);
  if (demoIdx !== -1) {
    storedDemo[demoIdx] = { ...storedDemo[demoIdx], ...patch };
    writeJson(ADMIN_KEYS.DEMO_ORDERS, storedDemo);
    return storedDemo[demoIdx];
  }
  return null;
}

function updateOrderStatus(orderId, nextStatus) {
  patchOrder(orderId, { status: nextStatus });
}

function deleteOrdersByIds(idSet) {
  const realOrders = getOrders();
  const nextReal = realOrders.filter((o) => !idSet.has(o.id));
  if (nextReal.length !== realOrders.length) {
    writeJson(STORAGE_KEYS.ORDERS, nextReal);
  }
  const storedDemo = readJson(ADMIN_KEYS.DEMO_ORDERS, SEEDED_DEMO_ORDERS.map((o) => ({ ...o })));
  const nextDemo = storedDemo.filter((o) => !idSet.has(o.id));
  if (nextDemo.length !== storedDemo.length) {
    writeJson(ADMIN_KEYS.DEMO_ORDERS, nextDemo);
  }
  syncSidebarCounts();
}

function getPromosMap() {
  const stored = readJson(ADMIN_KEYS.PROMOS, null);
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) return stored;
  return { ...DEFAULT_PROMOS };
}

function savePromosMap(map) {
  writeJson(ADMIN_KEYS.PROMOS, map);
}

function getSettings() {
  return { ...DEFAULT_SETTINGS, ...STORE_SETTINGS, ...(readJson(ADMIN_KEYS.SETTINGS, {}) || {}) };
}

function saveSettings(next) {
  writeJson(ADMIN_KEYS.SETTINGS, next);
}

function totalStock(product) {
  return Object.values(product.stock || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

function stockBadge(product) {
  const qty = totalStock(product);
  if (qty <= 0) return { cls: 'status-pill--out', label: 'Out of stock', qty };
  if (qty <= 12) return { cls: 'status-pill--low', label: `Low (${qty})`, qty };
  return { cls: 'status-pill--instock', label: `${qty} in stock`, qty };
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatDateTime(iso) {
  const date = formatDate(iso);
  const time = formatTime(iso);
  return time ? `${date} at ${time}` : date;
}

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function generateOrderNumber() {
  return `WV-${Math.floor(100000 + Math.random() * 900000)}`;
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const USER_ROLES = [
  { id: 'customer', label: 'Customer', pill: 'shipped' },
  { id: 'administrator', label: 'Administrator', pill: 'active' },
  { id: 'shop_manager', label: 'Shop Manager', pill: 'instock' },
  { id: 'editor', label: 'Editor', pill: 'pending' },
  { id: 'support', label: 'Support', pill: 'low' },
];

const USER_ROLE_PERMS = {
  customer: [
    'Place orders and track deliveries',
    'Save shipping addresses and wishlist items',
    'Submit product reviews and ratings',
  ],
  administrator: [
    'Full access to all dashboard sections',
    'Manage users, roles, and site settings',
    'Configure payments, shipping, and integrations',
    'Create, edit, and delete products and orders',
  ],
  shop_manager: [
    'Manage products, categories, brands, and tags',
    'Process orders, refunds, and user accounts',
    'Create promotions and view analytics',
  ],
  editor: [
    'Create, edit, and publish catalog content',
    'Manage gallery photos, videos, and reviews',
    'Update SEO metadata across categories and tags',
  ],
  support: [
    'View orders and update fulfillment notes',
    'View user profiles and order history',
    'Respond to and moderate product reviews',
  ],
};

const SEEDED_STAFF_USERS = [
  {
    id: 'usr-admin',
    name: 'Store Admin',
    username: 'admin',
    email: 'admin@wovenly.example',
    phone: '+880 1711-000101',
    location: 'Dhaka, Bangladesh',
    role: 'administrator',
    status: 'active',
    bio: 'Primary store administrator account.',
    isCustom: true,
    createdAt: '2026-09-01',
  },
  {
    id: 'usr-farhana',
    name: 'Farhana Islam',
    username: 'farhana.i',
    email: 'farhana.islam@wovenly.example',
    phone: '+880 1911-778899',
    location: 'Dhaka, Bangladesh',
    role: 'support',
    status: 'active',
    bio: 'Customer care and order tracking specialist.',
    isCustom: true,
    createdAt: '2026-10-18',
  },
];

function getStoredUsers() {
  const raw = readJson(ADMIN_KEYS.USERS, null);
  if (Array.isArray(raw)) return raw;
  return SEEDED_STAFF_USERS.map((u) => ({ ...u }));
}

function saveStoredUsers(list) {
  writeJson(ADMIN_KEYS.USERS, list);
  syncSidebarCounts();
}

function getUserInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getCustomersList() {
  const orders = getAllOrders();
  const map = new Map();
  const addCustomer = ({ name, email, phone, city, country, address, order, role, status, username, bio, location, isCustom, id, createdAt }) => {
    const key = (email || name || 'guest').toLowerCase();
    const existing = map.get(key) || {
      id: id || `usr-${slugify(key) || 'guest'}`,
      name: name || 'Guest shopper',
      username: username || (email ? email.split('@')[0] : slugify(name || 'guest')),
      email: email || '—',
      phone: phone || '—',
      location: location || [city, country].filter(Boolean).join(', ') || '—',
      role: role || 'customer',
      status: status || 'active',
      bio: bio || '',
      isCustom: Boolean(isCustom),
      createdAt: createdAt || '',
      savedAddress: null,
      orders: [],
      totalSpent: 0,
      lastOrderAt: '',
    };
    if (order) {
      existing.orders.push(order);
      existing.totalSpent += order.totals?.total || 0;
      if (!existing.lastOrderAt || order.createdAt > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
        if (order.address) existing.savedAddress = { ...order.address };
      }
    }
    if (address && !existing.savedAddress) existing.savedAddress = { ...address };
    if (existing.phone === '—' && phone) existing.phone = phone;
    if (existing.location === '—' && (location || city || country)) {
      existing.location = location || [city, country].filter(Boolean).join(', ');
    }
    if (role) existing.role = role;
    if (status) existing.status = status;
    if (username) existing.username = username;
    if (bio) existing.bio = bio;
    if (isCustom) existing.isCustom = true;
    if (id) existing.id = id;
    if (createdAt) existing.createdAt = createdAt;
    map.set(key, existing);
  };

  const _isLaravelMode = Boolean(document.querySelector('meta[name="csrf-token"]'));
  if (!_isLaravelMode) {
    orders.forEach((o) => {
      addCustomer({
        name: o.customer?.name || o.address?.name,
        email: o.customer?.email || o.email,
        phone: o.customer?.phone || o.phone,
        city: o.address?.city,
        country: o.address?.country,
        address: o.address,
        order: o,
      });
    });

    const activeUser = getUser();
    if (activeUser?.email) {
      const def = activeUser.addresses?.find((a) => a.isDefault) || activeUser.addresses?.[0];
      addCustomer({
        name: activeUser.name,
        email: activeUser.email,
        phone: activeUser.phone,
        city: def?.city,
        country: def?.country,
        address: def,
      });
    }
  }

  // Merge saved staff/custom users and any role overrides for order-derived customers
  getStoredUsers().forEach((u) => {
    if (!u || (!u.email && !u.name)) return;
    const key = (u.email || u.name).toLowerCase();
    const prev = map.get(key);
    if (prev) {
      if (u.name) prev.name = u.name;
      if (u.username) prev.username = u.username;
      if (u.phone) prev.phone = u.phone;
      if (u.location) prev.location = u.location;
      if (u.role) prev.role = u.role;
      if (u.status) prev.status = u.status;
      if (u.bio !== undefined) prev.bio = u.bio;
      if (u.id) prev.id = u.id;
      prev.isCustom = Boolean(u.isCustom);
      map.set(key, prev);
    } else {
      addCustomer({ ...u, isCustom: u.isCustom !== false });
    }
  });

  return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

function getCssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const SITE_MEDIA_ASSETS = [
  { id: 'site-hero-main', title: 'Hero Main Banner', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/hero/hero-main-800.webp', createdAt: '2026-09-02', assignedPages: ['Home'] },
  { id: 'site-hero-secondary', title: 'Hero Secondary', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/hero/hero-secondary-800.webp', createdAt: '2026-09-02', assignedPages: ['Home'] },
  { id: 'site-hero-accent', title: 'Hero Accent', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/hero/hero-accent-800.webp', createdAt: '2026-09-02', assignedPages: ['Home'] },
  { id: 'site-cat-shirts', title: 'Category — Shirts', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/categories/shirts-800.webp', createdAt: '2026-09-12', assignedPages: ['Home', 'Shop'] },
  { id: 'site-cat-trousers', title: 'Category — Trousers', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/categories/trousers-800.webp', createdAt: '2026-09-12', assignedPages: ['Home', 'Shop'] },
  { id: 'site-cat-outerwear', title: 'Category — Outerwear', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/categories/outerwear-800.webp', createdAt: '2026-09-12', assignedPages: ['Home', 'Shop'] },
  { id: 'site-cat-accessories', title: 'Category — Accessories', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/categories/accessories-800.webp', createdAt: '2026-09-12', assignedPages: ['Home', 'Shop'] },
  { id: 'site-editorial-linen', title: 'Editorial — Linen Story', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/editorial-linen-800.webp', createdAt: '2026-10-06', assignedPages: ['Home', 'About'] },
  { id: 'site-lookbook-1', title: 'Lookbook 1', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-1-800.webp', createdAt: '2026-11-04', assignedPages: ['Lookbook', 'Home'] },
  { id: 'site-lookbook-2', title: 'Lookbook 2', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-2-800.webp', createdAt: '2026-11-04', assignedPages: ['Lookbook', 'Home'] },
  { id: 'site-lookbook-3', title: 'Lookbook 3', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-3-800.webp', createdAt: '2026-11-05', assignedPages: ['Lookbook', 'Home'] },
  { id: 'site-lookbook-4', title: 'Lookbook 4', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-4-800.webp', createdAt: '2026-11-05', assignedPages: ['Lookbook', 'Home'] },
  { id: 'site-lookbook-5', title: 'Lookbook 5', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-5-800.webp', createdAt: '2026-11-08', assignedPages: ['Lookbook', 'Home'] },
  { id: 'site-lookbook-6', title: 'Lookbook 6', type: 'photo', folder: 'Site & Lookbook', src: 'assets/img/ui/lookbook-6-800.webp', createdAt: '2026-11-08', assignedPages: ['Lookbook', 'Home'] },
];

function getMediaMonthKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const match = String(iso).match(/^(\d{4}-\d{2})/);
    return match ? match[1] : '';
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || 'Unknown date';
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function isMediaAssigned(item) {
  const prodCount = Array.isArray(item.assignedProducts) ? item.assignedProducts.length : 0;
  const pageCount = Array.isArray(item.assignedPages) ? item.assignedPages.length : 0;
  return prodCount + pageCount > 0 || (Number(item.usedBy) || 0) > 0;
}

function getCustomMedia() {
  const raw = readJson(ADMIN_KEYS.MEDIA, []);
  return Array.isArray(raw) ? raw : [];
}

function saveCustomMedia(list) {
  writeJson(ADMIN_KEYS.MEDIA, list);
  syncSidebarCounts();
}

function getMediaMetaMap() {
  const raw = readJson(ADMIN_KEYS.MEDIA_META, {});
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

function saveMediaMetaMap(map) {
  writeJson(ADMIN_KEYS.MEDIA_META, map);
}

function getDeletedMediaIds() {
  const raw = readJson(ADMIN_KEYS.MEDIA_DELETED, []);
  return Array.isArray(raw) ? raw : [];
}

function saveDeletedMediaIds(ids) {
  writeJson(ADMIN_KEYS.MEDIA_DELETED, Array.from(new Set(ids)));
  syncSidebarCounts();
}

function applyMediaMeta(item, metaMap) {
  const override = metaMap[item.id];
  const baseUrl = item.mediaUrl || item.src || '';
  const fallbackName = baseUrl.startsWith('data:')
    ? `${slugify(item.title || item.id) || 'media'}.${item.type === 'video' ? 'mp4' : 'webp'}`
    : (baseUrl.split('?')[0].split('/').pop() || item.id);
  const merged = {
    ...item,
    fileName: item.fileName || fallbackName,
    mediaUrl: item.mediaUrl || item.src || '',
    alt: item.alt ?? (item.type === 'photo' ? item.title : ''),
    description: item.description || '',
    tags: Array.isArray(item.tags) ? item.tags : [],
  };
  if (override && typeof override === 'object') {
    if (override.title) merged.title = override.title;
    if (override.folder) merged.folder = override.folder;
    if (override.alt !== undefined) merged.alt = override.alt;
    if (override.poster !== undefined) merged.poster = override.poster;
    if (override.description !== undefined) merged.description = override.description;
    if (Array.isArray(override.tags)) merged.tags = override.tags;
    if (override.dimensions) merged.dimensions = override.dimensions;
  }
  return merged;
}

function getAllMediaItems() {
  const products = getProductsList();
  const metaMap = getMediaMetaMap();
  const custom = getCustomMedia().map((m) => {
    const matchedProducts = products.filter(
      (p) =>
        (Array.isArray(p.videos) && p.videos.some((v) => (typeof v === 'string' ? v : v.src) === m.src || (m.mediaUrl && (typeof v === 'string' ? v : v.src) === m.mediaUrl))) ||
        p.video === m.src ||
        (m.mediaUrl && p.video === m.mediaUrl) ||
        p.images.includes(m.src)
    );
    return applyMediaMeta(
      {
        ...m,
        folder: m.folder || 'Custom',
        isCustom: true,
        assignedProducts: matchedProducts.map((p) => p.name),
        assignedPages: Array.isArray(m.assignedPages) ? m.assignedPages : [],
        usedBy: matchedProducts.length,
        createdAt: m.createdAt || new Date().toISOString(),
      },
      {}
    );
  });

  if (document.querySelector('meta[name="csrf-token"]')) {
    return custom;
  }

  const prodVideos = [];
  const seenVideoSrc = new Set(custom.filter((m) => m.type === 'video').map((m) => m.src));
  products.forEach((p) => {
    const vids = Array.isArray(p.videos) ? p.videos : p.video ? [p.video] : [];
    vids.forEach((v, i) => {
      const src = typeof v === 'string' ? v : v?.src;
      if (!src || seenVideoSrc.has(src)) return;
      seenVideoSrc.add(src);
      prodVideos.push(
        applyMediaMeta(
          {
            id: `pv-${p.id}-${i}`,
            title: (typeof v === 'object' && v?.label) || `${p.name} video`,
            type: 'video',
            folder: 'Products',
            src,
            mediaUrl: src,
            poster: (typeof v === 'object' && v?.poster) || `assets/img/products/${p.images[0] || ALL_IMAGE_STEMS[0]}-480.webp`,
            isCustom: false,
            assignedProducts: [p.name],
            assignedPages: [],
            usedBy: 1,
            createdAt: p.createdAt || '2026-11-01',
          },
          metaMap
        )
      );
    });
  });

  const prodImages = ALL_IMAGE_STEMS.map((stem) => {
    const matchedProducts = products.filter((p) => p.images.includes(stem));
    const earliestDate = matchedProducts
      .map((p) => p.createdAt)
      .filter(Boolean)
      .sort()[0] || '2026-09-15';
    return applyMediaMeta(
      {
        id: `pi-${stem}`,
        title: stem.replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
        type: 'photo',
        folder: 'Products',
        src: `assets/img/products/${stem}-800.webp`,
        mediaUrl: `assets/img/products/${stem}-800.webp`,
        thumb: `assets/img/products/${stem}-480.webp`,
        copyValue: stem,
        isCustom: false,
        assignedProducts: matchedProducts.map((p) => p.name),
        assignedPages: [],
        usedBy: matchedProducts.length,
        createdAt: earliestDate,
      },
      metaMap
    );
  });

  const sitePhotos = SITE_MEDIA_ASSETS.map((s) =>
    applyMediaMeta(
      {
        ...s,
        mediaUrl: s.src,
        isCustom: false,
        assignedProducts: [],
        assignedPages: Array.isArray(s.assignedPages) ? s.assignedPages : [],
        usedBy: Array.isArray(s.assignedPages) ? s.assignedPages.length : 0,
      },
      metaMap
    )
  );

  const deletedIds = new Set(getDeletedMediaIds());
  return [...custom, ...prodVideos, ...prodImages, ...sitePhotos].filter((item) => !deletedIds.has(item.id));
}

/* ---------- Catalog taxonomy & reviews helpers ---------- */
const SHIPPING_COUNTRIES = [
  'Afghanistan','Albania','Algeria','Andorra','Angola','Argentina','Armenia','Australia','Austria','Azerbaijan',
  'Bahamas','Bahrain','Bangladesh','Barbados','Belarus','Belgium','Belize','Benin','Bhutan','Bolivia',
  'Bosnia and Herzegovina','Botswana','Brazil','Brunei','Bulgaria','Burkina Faso','Burundi','Cambodia','Cameroon','Canada',
  'Cape Verde','Central African Republic','Chad','Chile','China','Colombia','Comoros','Congo','Costa Rica','Croatia',
  'Cuba','Cyprus','Czech Republic','Denmark','Djibouti','Dominica','Dominican Republic','Ecuador','Egypt','El Salvador',
  'Equatorial Guinea','Eritrea','Estonia','Eswatini','Ethiopia','Fiji','Finland','France','Gabon','Gambia',
  'Georgia','Germany','Ghana','Greece','Grenada','Guatemala','Guinea','Guinea-Bissau','Guyana','Haiti',
  'Honduras','Hong Kong','Hungary','Iceland','India','Indonesia','Iran','Iraq','Ireland','Israel',
  'Italy','Jamaica','Japan','Jordan','Kazakhstan','Kenya','Kiribati','Kuwait','Kyrgyzstan','Laos',
  'Latvia','Lebanon','Lesotho','Liberia','Libya','Liechtenstein','Lithuania','Luxembourg','Macau','Madagascar',
  'Malawi','Malaysia','Maldives','Mali','Malta','Marshall Islands','Mauritania','Mauritius','Mexico','Micronesia',
  'Moldova','Monaco','Mongolia','Montenegro','Morocco','Mozambique','Myanmar','Namibia','Nauru','Nepal',
  'Netherlands','New Zealand','Nicaragua','Niger','Nigeria','North Korea','North Macedonia','Norway','Oman','Pakistan',
  'Palau','Palestine','Panama','Papua New Guinea','Paraguay','Peru','Philippines','Poland','Portugal','Qatar',
  'Romania','Russia','Rwanda','Saint Kitts and Nevis','Saint Lucia','Saint Vincent and the Grenadines','Samoa','San Marino','Saudi Arabia','Senegal',
  'Serbia','Seychelles','Sierra Leone','Singapore','Slovakia','Slovenia','Solomon Islands','Somalia','South Africa','South Korea',
  'South Sudan','Spain','Sri Lanka','Sudan','Suriname','Sweden','Switzerland','Syria','Taiwan','Tajikistan',
  'Tanzania','Thailand','Timor-Leste','Togo','Tonga','Trinidad and Tobago','Tunisia','Turkey','Turkmenistan','Tuvalu',
  'Uganda','Ukraine','United Arab Emirates','United Kingdom','United States','Uruguay','Uzbekistan','Vanuatu','Vatican City','Venezuela',
  'Vietnam','Yemen','Zambia','Zimbabwe',
];

const BRAND_COUNTRIES = [
  'Bangladesh',
  'France',
  'Italy',
  'Portugal',
  'United States',
  'United Kingdom',
  'Japan',
  'India',
  'Turkey',
  'Germany',
  'Spain',
  'Sweden',
  'Denmark',
  'Vietnam',
  'Canada',
  'Australia',
];

const DEFAULT_BRANDS = [
  { id: 'wovenly-studio', name: 'Wovenly Studio', country: 'United States', origin: 'Portland, USA', website: 'https://wovenly.example', parentId: '', thumbnail: '', description: 'In-house seasonal staples and core essentials.', active: true },
  { id: 'normandy-loom', name: 'Normandy Loom', country: 'France', origin: 'Normandy, France', website: 'https://normandyloom.example', parentId: 'wovenly-studio', thumbnail: '', description: 'Garment-washed European flax linen shirting.', active: true },
  { id: 'atelier-cotton', name: 'Atelier Cotton', country: 'Portugal', origin: 'Porto, Portugal', website: 'https://ateliercotton.example', parentId: '', thumbnail: '', description: 'GOTS-certified organic cotton oxford and poplin.', active: true },
  { id: 'nordic-knit', name: 'Nordic Knit', country: 'Italy', origin: 'Biella, Italy', website: 'https://nordicknit.example', parentId: '', thumbnail: '', description: 'Extra-fine merino wool knits and winter scarves.', active: true },
];

const DEFAULT_REVIEWS = [
  { id: 'rev-101', productId: 'relaxed-linen-shirt', author: 'Nadia Rahman', rating: 5, title: 'Effortless summer drape', comment: 'Soft right out of the wash and breathes beautifully in humid weather.', status: 'approved', createdAt: '2026-12-14' },
  { id: 'rev-102', productId: 'fern-twill-chore-jacket', author: 'Tariq Hasan', rating: 5, title: 'Great structured weight', comment: 'Deep pockets, crisp fern color, and layers smoothly over a knit polo.', status: 'approved', createdAt: '2026-12-12' },
  { id: 'rev-103', productId: 'double-pleated-trouser', author: 'Hannah Lindqvist', rating: 4, title: 'Tailored yet relaxed', comment: 'True to size at the waist. Length needed a slight hem for me.', status: 'pending', createdAt: '2026-12-18' },
  { id: 'rev-104', productId: 'heavy-canvas-everyday-tote', author: 'Farhana Karim', rating: 5, title: 'Fits my 15" laptop easily', comment: 'Heavy canvas stands upright on its own. Stitching looks built to last.', status: 'approved', createdAt: '2026-12-10' },
  { id: 'rev-105', productId: 'organic-oxford-shirt', author: 'Marcus Delgado', rating: 4, title: 'Nice everyday collar', comment: 'Slightly heavier than expected, very durable fabric.', status: 'pending', createdAt: '2026-12-19' },
  { id: 'rev-106', productId: 'fine-merino-knit-polo', author: 'Sadia Ahmed', rating: 3, title: 'Runs slightly slim', comment: 'Great wool feel, would recommend sizing up if between sizes.', status: 'hidden', createdAt: '2026-12-08' },
];

function getCategoriesList() {
  const stored = readJson(ADMIN_KEYS.CATEGORIES, null);
  if (Array.isArray(stored) && stored.length) return stored;
  return CATEGORIES.map((c) => ({ ...c }));
}

function saveCategoriesList(list) {
  writeJson(ADMIN_KEYS.CATEGORIES, list);
  syncSidebarCounts();
}

function getBrandsList() {
  const stored = readJson(ADMIN_KEYS.BRANDS, null);
  if (Array.isArray(stored) && stored.length) return stored;
  return DEFAULT_BRANDS.map((b) => ({ ...b }));
}

function saveBrandsList(list) {
  writeJson(ADMIN_KEYS.BRANDS, list);
  syncSidebarCounts();
}

function getTagsList() {
  const stored = readJson(ADMIN_KEYS.TAGS, null);
  if (Array.isArray(stored) && stored.length) return stored;
  const tagSet = new Set(['new', 'bestseller', 'sale']);
  getProductsList().forEach((p) => (p.tags || []).forEach((t) => tagSet.add(String(t).toLowerCase())));
  const descMap = {
    new: 'Fresh seasonal arrivals featured in New In.',
    bestseller: 'Top-performing pieces loved by repeat shoppers.',
    sale: 'Limited-time markdowns and archive offers.',
  };
  return Array.from(tagSet).map((id) => ({
    id,
    name: id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    description: descMap[id] || 'Custom merchandising tag.',
  }));
}

function saveTagsList(list) {
  writeJson(ADMIN_KEYS.TAGS, list);
  syncSidebarCounts();
}

function getAttributesList() {
  const stored = readJson(ADMIN_KEYS.ATTRIBUTES, null);
  if (Array.isArray(stored) && stored.length) return stored;
  const colorMap = new Map();
  const sizeSet = new Set();
  getProductsList().forEach((p) => {
    (p.colors || []).forEach((c) => {
      if (c?.name && !colorMap.has(c.key || slugify(c.name))) {
        colorMap.set(c.key || slugify(c.name), { label: c.name, hex: c.hex || '' });
      }
    });
    (p.sizes || []).forEach((s) => sizeSet.add(s));
  });
  return [
    { id: 'color', name: 'Color', type: 'swatch', values: Array.from(colorMap.values()) },
    { id: 'size', name: 'Size', type: 'text', values: Array.from(sizeSet).map((label) => ({ label })) },
    {
      id: 'material',
      name: 'Material',
      type: 'text',
      values: ['European Linen', 'Organic Cotton', 'Cotton Twill', 'Merino Wool', 'Heavy Canvas'].map((label) => ({ label })),
    },
    {
      id: 'fit',
      name: 'Fit',
      type: 'text',
      values: ['Relaxed', 'Tailored', 'Regular', 'Boxy'].map((label) => ({ label })),
    },
  ];
}

function saveAttributesList(list) {
  writeJson(ADMIN_KEYS.ATTRIBUTES, list);
  syncSidebarCounts();
}

function getReviewsList() {
  const stored = readJson(ADMIN_KEYS.REVIEWS, null);
  if (Array.isArray(stored)) return stored;
  return DEFAULT_REVIEWS.map((r) => ({ ...r }));
}

function saveReviewsList(list) {
  writeJson(ADMIN_KEYS.REVIEWS, list);
  syncSidebarCounts();
}

function syncSidebarCounts() {
  const products = getProductsList();
  const orders = getAllOrders();
  const customers = getCustomersList();
  const media = getAllMediaItems();
  const categories = getCategoriesList();
  const brands = getBrandsList();
  const tags = getTagsList();
  const attributes = getAttributesList();
  const reviews = getReviewsList();

  qsa('[data-js="nav-count-products"]').forEach((el) => { el.textContent = String(products.length); });
  qsa('[data-js="nav-count-categories"]').forEach((el) => { el.textContent = String(categories.length); });
  qsa('[data-js="nav-count-brands"]').forEach((el) => { el.textContent = String(brands.length); });
  qsa('[data-js="nav-count-tags"]').forEach((el) => { el.textContent = String(tags.length); });
  qsa('[data-js="nav-count-attributes"]').forEach((el) => { el.textContent = String(attributes.length); });
  qsa('[data-js="nav-count-reviews"]').forEach((el) => { el.textContent = String(reviews.length); });
  qsa('[data-js="nav-count-roles"]').forEach((el) => { el.textContent = String(getRolesList().length); });
  qsa('[data-js="nav-count-discounts"]').forEach((el) => { el.textContent = String(getDiscountRules().length); });
  qsa('[data-js="nav-count-customers"]').forEach((el) => { el.textContent = String(customers.length); });
  const oEl = qs('[data-js="nav-count-orders"]');
  const gEl = qs('[data-js="nav-count-gallery"]');
  if (oEl) oEl.textContent = String(orders.length);
  if (gEl) gEl.textContent = String(media.length);
}

/* ---------- Drawer helpers ---------- */
function openDrawer(name) {
  qsa('.admin-drawer').forEach((d) => {
    const open = d.dataset.js === name;
    d.classList.toggle('is-open', open);
    d.setAttribute('aria-hidden', String(!open));
  });
  document.body.classList.add('is-scroll-locked');
}

function closeDrawers() {
  qsa('.admin-drawer').forEach((d) => {
    d.classList.remove('is-open');
    d.setAttribute('aria-hidden', 'true');
  });
  document.body.classList.remove('is-scroll-locked');
}

function toggleMobileSidebar(open) {
  qs('[data-js="admin-sidebar"]')?.classList.toggle('is-open', open);
  qs('[data-js="admin-backdrop"]')?.classList.toggle('is-open', open);
}

/* ---------- Charts (Chart.js with clean SVG fallback) ---------- */
function destroyCharts() {
  if (state.analyticsChart) {
    state.analyticsChart.destroy();
    state.analyticsChart = null;
  }
  if (state.revenueChart) {
    state.revenueChart.destroy();
    state.revenueChart = null;
  }
  if (state.categoryChart) {
    state.categoryChart.destroy();
    state.categoryChart = null;
  }
}

function getSeriesData(range) {
  if (range === '7d') {
    return {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      revenue: [680, 920, 840, 1290, 1580, 1840, 1410],
      orders: [8, 11, 9, 14, 18, 22, 16],
    };
  }
  if (range === '90d') {
    return {
      labels: ['Oct W1', 'Oct W3', 'Nov W1', 'Nov W3', 'Dec W1', 'Dec W2', 'Dec W3'],
      revenue: [6200, 7450, 8120, 9400, 10850, 11920, 12640],
      orders: [68, 79, 86, 102, 118, 129, 138],
    };
  }
  return {
    labels: ['Nov 20', 'Nov 25', 'Nov 30', 'Dec 5', 'Dec 10', 'Dec 14', 'Dec 18'],
    revenue: [1850, 2240, 2090, 2780, 3120, 2940, 3680],
    orders: [19, 24, 21, 30, 34, 31, 39],
  };
}

function renderSvgAreaFallback(wrap, labels, values) {
  const max = Math.max(...values, 1);
  const w = 520;
  const h = 210;
  const pad = 28;
  const pts = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
    const y = h - pad - (v / max) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `${pad},${h - pad} ${pts.join(' ')} ${w - pad},${h - pad}`;
  wrap.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:100%;" aria-label="Revenue trend chart">
      <polygon points="${area}" fill="${getCssVar('--color-fern-tint')}" opacity="0.85"></polygon>
      <polyline points="${pts.join(' ')}" fill="none" stroke="${getCssVar('--color-fern')}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
      ${labels
        .map((l, i) => {
          const x = pad + (i / Math.max(1, labels.length - 1)) * (w - pad * 2);
          return `<text x="${x.toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="11" fill="${getCssVar('--color-muted')}">${escapeHtml(l)}</text>`;
        })
        .join('')}
    </svg>
  `;
}

function mountOverviewCharts(products) {
  destroyCharts();
  const revWrap = qs('[data-js="chart-revenue-wrap"]');
  const catWrap = qs('[data-js="chart-category-wrap"]');
  const series = getSeriesData(state.chartRange);

  const catCounts = CATEGORIES.map((c) => products.filter((p) => p.category === c.id).length);
  const catLabels = CATEGORIES.map((c) => c.name);
  const fern = getCssVar('--color-fern');
  const ink = getCssVar('--color-ink');
  const marigold = getCssVar('--color-marigold');
  const muted = getCssVar('--color-muted');
  const stone = getCssVar('--color-stone');
  const fernTint = getCssVar('--color-fern-tint');

  if (typeof window.Chart === 'undefined') {
    if (revWrap) renderSvgAreaFallback(revWrap, series.labels, series.revenue);
    if (catWrap) {
      catWrap.innerHTML = `
        <div class="status-bars" style="width:100%;">
          ${CATEGORIES.map((c, i) => {
            const pct = products.length ? Math.round((catCounts[i] / products.length) * 100) : 0;
            return `
              <div class="status-bar-row">
                <div class="status-bar-row__meta"><span>${escapeHtml(c.name)}</span><strong>${catCounts[i]} (${pct}%)</strong></div>
                <div class="status-bar-track"><div class="status-bar-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
    return;
  }

  const revCanvas = qs('[data-js="chart-revenue"]');
  if (revCanvas) {
    state.revenueChart = new window.Chart(revCanvas, {
      type: 'line',
      data: {
        labels: series.labels,
        datasets: [
          {
            label: 'Revenue ($)',
            data: series.revenue,
            borderColor: fern,
            backgroundColor: fernTint,
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: fern,
          },
          {
            label: 'Orders',
            data: series.orders,
            borderColor: marigold,
            backgroundColor: marigold,
            borderWidth: 2,
            borderDash: [4, 4],
            tension: 0.35,
            yAxisID: 'y1',
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { color: ink, boxWidth: 12, usePointStyle: true } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: muted } },
          y: {
            beginAtZero: true,
            grid: { color: stone },
            ticks: { color: muted, callback: (v) => `$${v}` },
          },
          y1: {
            beginAtZero: true,
            position: 'right',
            grid: { display: false },
            ticks: { color: muted },
          },
        },
      },
    });
  }

  const catCanvas = qs('[data-js="chart-category"]');
  if (catCanvas) {
    state.categoryChart = new window.Chart(catCanvas, {
      type: 'doughnut',
      data: {
        labels: catLabels,
        datasets: [
          {
            data: catCounts,
            backgroundColor: [fern, ink, marigold, muted],
            borderWidth: 2,
            borderColor: getCssVar('--color-surface'),
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: { position: 'bottom', labels: { color: ink, boxWidth: 10, usePointStyle: true } },
        },
      },
    });
  }
}

/* ---------- Views ---------- */
function renderOverview(root) {
  const products = getProductsList();
  const orders = getAllOrders();
  const customers = getCustomersList();
  const totalRevenue = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (o.totals?.total || 0), 0);
  const lowStockProducts = products.filter((p) => totalStock(p) <= 18).sort((a, b) => totalStock(a) - totalStock(b));
  const videosCount = products.filter((p) => (Array.isArray(p.videos) && p.videos.length) || p.video).length;

  const statusCounts = ORDER_STATUSES.reduce((acc, st) => {
    acc[st] = orders.filter((o) => o.status === st).length;
    return acc;
  }, {});

  root.innerHTML = `
    <div class="kpi-grid">
      <article class="kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Gross revenue</span>
          <span class="kpi-card__icon">${iconSvg('dollar', 'icon--sm')}</span>
        </div>
        <div class="kpi-card__value">${escapeHtml(formatPrice(totalRevenue))}</div>
        <div class="kpi-card__foot">
          <span class="trend-pill">${iconSvg('trending-up', 'icon--sm')} +14.2%</span>
          <span>from ${orders.length} active orders</span>
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Total orders</span>
          <span class="kpi-card__icon kpi-card__icon--amber">${iconSvg('bag', 'icon--sm')}</span>
        </div>
        <div class="kpi-card__value">${orders.length}</div>
        <div class="kpi-card__foot">
          <span class="trend-pill">${statusCounts.processing} pending</span>
          <span>${statusCounts.delivered} delivered</span>
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Catalog products</span>
          <span class="kpi-card__icon">${iconSvg('package', 'icon--sm')}</span>
        </div>
        <div class="kpi-card__value">${products.length}</div>
        <div class="kpi-card__foot">
          <span class="trend-pill">${videosCount} with video</span>
          <span>across ${CATEGORIES.length} categories</span>
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Customers</span>
          <span class="kpi-card__icon ${lowStockProducts.length ? 'kpi-card__icon--warn' : ''}">${iconSvg('users', 'icon--sm')}</span>
        </div>
        <div class="kpi-card__value">${customers.length}</div>
        <div class="kpi-card__foot">
          ${
            lowStockProducts.length
              ? `<span class="trend-pill trend-pill--warn">${lowStockProducts.length} low stock</span>`
              : `<span class="trend-pill">All stocked</span>`
          }
          <span>synced with storefront</span>
        </div>
      </article>
    </div>

    <div class="admin-grid-2 admin-grid-2--charts">
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Revenue &amp; orders</h2>
            <p class="admin-card__sub">Sample store trajectory combined with live local orders</p>
          </div>
          <div class="segmented" role="group" aria-label="Chart date range">
            ${['7d', '30d', '90d']
              .map(
                (r) =>
                  `<button type="button" class="segmented__btn ${state.chartRange === r ? 'is-active' : ''}" data-js="chart-range" data-range="${r}">${r.toUpperCase()}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="chart-wrap" data-js="chart-revenue-wrap">
          <canvas data-js="chart-revenue"></canvas>
        </div>
      </section>

      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Catalog by category</h2>
            <p class="admin-card__sub">Distribution of active products</p>
          </div>
        </div>
        <div class="chart-wrap chart-wrap--donut" data-js="chart-category-wrap">
          <canvas data-js="chart-category"></canvas>
        </div>
      </section>
    </div>

    <div class="admin-grid-2 admin-grid-2--equal">
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Recent orders</h2>
            <p class="admin-card__sub">Latest customer orders across checkout and demo data</p>
          </div>
          <a class="btn btn--ghost btn--sm" href="orders.html">View all</a>
        </div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Status</th><th>Total</th></tr>
            </thead>
            <tbody>
              ${orders
                .slice(0, 5)
                .map(
                  (o) => `
                  <tr>
                    <td class="num-col"><a class="product-cell__title" href="order-details.html?order=${encodeURIComponent(o.id)}">${escapeHtml(o.id)}</a></td>
                    <td>${escapeHtml(o.customer?.name || o.address?.name || 'Guest')}</td>
                    <td><span class="status-pill status-pill--${escapeHtml(o.status)}">${escapeHtml(o.status)}</span></td>
                    <td class="num-col"><strong>${escapeHtml(formatPrice(o.totals?.total || 0))}</strong></td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Inventory alerts</h2>
            <p class="admin-card__sub">Lowest-stock items ready for restock or editing</p>
          </div>
          <a class="btn btn--ghost btn--sm" href="products.html">Manage</a>
        </div>
        <div class="alert-list">
          ${lowStockProducts
            .slice(0, 4)
            .map((p) => {
              const b = stockBadge(p);
              return `
                <div class="alert-row">
                  <div class="alert-row__left">
                    <img class="alert-row__thumb" src="${escapeHtml(productImgSrc(p.images[0] || ALL_IMAGE_STEMS[0], 480))}" alt="" width="40" height="50">
                    <div>
                      <p class="product-cell__title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>${escapeHtml(p.name)}</span>${p.status === 'draft' || p.active === false ? '<span class="status-pill status-pill--low" style="font-size:11px;padding:1px 8px;">Draft</span>' : ''}</p>
                      <p class="product-cell__meta">${b.qty} total units across ${Object.keys(p.stock || {}).length} sizes</p>
                    </div>
                  </div>
                  <a class="btn btn--secondary btn--sm" href="edit-product.html?id=${encodeURIComponent(p.dbId ?? p.id)}">Edit</a>
                </div>
              `;
            })
            .join('') || '<p class="text-muted">All products are comfortably stocked.</p>'}
        </div>
      </section>
    </div>

    <section class="admin-card">
      <div class="admin-card__head">
        <div>
          <h2 class="admin-card__title">Fulfillment breakdown</h2>
          <p class="admin-card__sub">Current order pipeline status distribution</p>
        </div>
      </div>
      <div class="status-bars">
        ${ORDER_STATUSES.map((st) => {
          const count = statusCounts[st];
          const pct = orders.length ? Math.round((count / orders.length) * 100) : 0;
          const fillMod =
            st === 'processing'
              ? 'status-bar-fill--amber'
              : st === 'cancelled'
                ? 'status-bar-fill--error'
                : st === 'shipped' || st === 'packed'
                  ? 'status-bar-fill--ink'
                  : '';
          return `
            <div class="status-bar-row">
              <div class="status-bar-row__meta">
                <span style="text-transform:capitalize;font-weight:500;">${escapeHtml(st)}</span>
                <span><strong>${count}</strong> (${pct}%)</span>
              </div>
              <div class="status-bar-track"><div class="status-bar-fill ${fillMod}" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;

  mountOverviewCharts(products);
}

function renderProductsView(root) {
  let list = getProductsList();
  const term = state.search.trim().toLowerCase();

  if (state.productCategory !== 'all') {
    list = list.filter((p) => p.category === state.productCategory);
  }
  if (state.productStockFilter === 'low') {
    list = list.filter((p) => totalStock(p) > 0 && totalStock(p) <= 12);
  } else if (state.productStockFilter === 'out') {
    list = list.filter((p) => totalStock(p) <= 0);
  } else if (state.productStockFilter === 'video') {
    list = list.filter((p) => (Array.isArray(p.videos) && p.videos.length) || p.video);
  }
  if (term) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.id.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term)
    );
  }

  list.sort((a, b) => {
    const k = state.productSortKey;
    const d = state.productSortDir;
    const payLabel = (p) => String(p.paymentVia || 'Card · COD');
    if (k === 'name') return compareValues(a.name, b.name, d);
    if (k === 'category') return compareValues(a.category, b.category, d);
    if (k === 'price') return compareValues(a.price, b.price, d);
    if (k === 'stock') return compareValues(totalStock(a), totalStock(b), d);
    if (k === 'payment') return compareValues(payLabel(a), payLabel(b), d);
    return compareValues(a.createdAt || '', b.createdAt || '', d);
  });

  const pg = paginateTable(list, 'product', 'product', 'products', 'Products pagination');
  list = pg.slice;

  const allProducts = getProductsList();
  const validProdIds = new Set(allProducts.map((p) => p.id));
  state.productSelected.forEach((id) => {
    if (!validProdIds.has(id)) state.productSelected.delete(id);
  });
  const selectedProdCount = state.productSelected.size;
  const visibleProdIds = list.map((p) => p.id);
  const allProdChecked = visibleProdIds.length > 0 && visibleProdIds.every((id) => state.productSelected.has(id));
  const someProdChecked = visibleProdIds.some((id) => state.productSelected.has(id));
  const allCats = getCategoriesList();

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <select class="admin-select" data-js="filter-prod-cat" aria-label="Filter by category">
          <option value="all" ${state.productCategory === 'all' ? 'selected' : ''}>All categories</option>
          ${allCats.map((c) => `<option value="${escapeHtml(c.id)}" ${state.productCategory === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
        <select class="admin-select" data-js="filter-prod-stock" aria-label="Filter by stock or media">
          <option value="all" ${state.productStockFilter === 'all' ? 'selected' : ''}>All statuses</option>
          <option value="low" ${state.productStockFilter === 'low' ? 'selected' : ''}>Low stock (&le; 12)</option>
          <option value="out" ${state.productStockFilter === 'out' ? 'selected' : ''}>Out of stock</option>
          <option value="video" ${state.productStockFilter === 'video' ? 'selected' : ''}>Has video</option>
        </select>
        <select class="admin-select" data-js="sort-prod" aria-label="Sort products">
          <option value="newest" ${state.productSort === 'newest' ? 'selected' : ''}>Newest first</option>
          <option value="stock-asc" ${state.productSort === 'stock-asc' ? 'selected' : ''}>Lowest stock</option>
          <option value="price-asc" ${state.productSort === 'price-asc' ? 'selected' : ''}>Price: Low to high</option>
          <option value="price-desc" ${state.productSort === 'price-desc' ? 'selected' : ''}>Price: High to low</option>
        </select>
      </div>
      <div class="admin-toolbar__actions">
        <button type="button" class="btn btn--secondary btn--sm" data-js="import-products-csv">
          <svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><span>Import</span>
        </button>
        <input type="file" accept=".csv,text/csv" data-js="import-products-input" hidden>
        <button type="button" class="btn btn--secondary btn--sm" data-js="export-products">
          ${iconSvg('download', 'icon--sm')}<span>Export</span>
        </button>
      </div>
    </div>

    ${
      selectedProdCount > 0
        ? `
      <div class="prod-bulk-bar" role="region" aria-label="Product bulk actions">
        <div class="prod-bulk-bar__meta">
          <span class="prod-bulk-bar__pill">${selectedProdCount} selected</span>
          <button type="button" class="prod-bulk-bar__clear" data-js="prod-bulk-clear" aria-label="Clear selection">Clear</button>
        </div>
        <div class="prod-bulk-bar__actions">
          <div class="prod-bulk-bar__group prod-bulk-bar__cat">
            <select class="admin-select prod-bulk-bar__select" data-js="prod-bulk-cat-select" aria-label="Move selected products to category">
              <option value="">Move to category...</option>
              ${allCats.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
            <button type="button" class="prod-bulk-bar__btn prod-bulk-bar__btn--accent" data-js="prod-bulk-cat-apply">Apply</button>
          </div>
          <span class="prod-bulk-bar__sep" aria-hidden="true"></span>
          <div class="prod-bulk-bar__group">
            <button type="button" class="prod-bulk-bar__btn" data-js="prod-bulk-status" data-status="active">Publish</button>
            <button type="button" class="prod-bulk-bar__btn" data-js="prod-bulk-status" data-status="draft">Set draft</button>
          </div>
          <span class="prod-bulk-bar__sep" aria-hidden="true"></span>
          <div class="prod-bulk-bar__group">
            <button type="button" class="prod-bulk-bar__btn" data-js="prod-bulk-stock" data-mode="restock">Restock +10</button>
            <button type="button" class="prod-bulk-bar__btn" data-js="prod-bulk-stock" data-mode="out">Out of stock</button>
          </div>
          ${state.productSelected.size === 1 ? '<span class="prod-bulk-bar__sep" aria-hidden="true"></span><button type="button" class="prod-bulk-bar__btn" data-js="prod-bulk-duplicate">Duplicate</button>' : ''}
        </div>
        <button type="button" class="prod-bulk-bar__btn prod-bulk-bar__btn--danger" data-js="prod-bulk-delete">
          ${iconSvg('trash', 'icon--sm')}<span>Delete (${selectedProdCount})</span>
        </button>
      </div>
    `
        : ''
    }

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th class="table-check-col">
              <input type="checkbox" class="table-check" data-js="prod-select-all" aria-label="Select all products" ${allProdChecked ? 'checked' : ''} ${list.length ? '' : 'disabled'}>
            </th>
            ${renderSortTh('products', 'name', 'Product', state.productSortKey, state.productSortDir)}
            ${renderSortTh('products', 'category', 'Category', state.productSortKey, state.productSortDir)}
            ${renderSortTh('products', 'price', 'Price', state.productSortKey, state.productSortDir)}
            ${renderSortTh('products', 'stock', 'Stock', state.productSortKey, state.productSortDir)}
            ${renderSortTh('products', 'payment', 'Payment via', state.productSortKey, state.productSortDir)}
            <th style="text-align:end;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${
            list.length
              ? list
                  .map((p) => {
                    const b = stockBadge(p);
                    const payVia = String(p.paymentVia || 'Card · COD');
                    const isChecked = state.productSelected.has(p.id);
                    return `
                      <tr class="${isChecked ? 'cat-row--selected' : ''}">
                        <td class="table-check-col">
                          <input type="checkbox" class="table-check" data-js="prod-select-row" value="${escapeHtml(p.id)}" aria-label="Select ${escapeHtml(p.name)}" ${isChecked ? 'checked' : ''}>
                        </td>
                        <td>
                          <div class="product-cell">
                            <img class="product-cell__thumb" src="${escapeHtml(productImgSrc(p.images[0] || ALL_IMAGE_STEMS[0], 480))}" alt="" width="44" height="55" loading="lazy">
                            <div>
                              <p class="product-cell__title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>${escapeHtml(p.name)}</span>${p.status === 'draft' || p.active === false ? '<span class="status-pill status-pill--low" style="font-size:11px;padding:1px 8px;">Draft</span>' : ''}</p>
                              <p class="product-cell__meta">${escapeHtml(p.id)}</p>
                            </div>
                          </div>
                        </td>
                        <td style="text-transform:capitalize;">${escapeHtml(p.category)}</td>
                        <td class="num-col">
                          <strong>${escapeHtml(formatPrice(p.price))}</strong>
                          ${p.comparePrice ? `<span class="product-cell__meta" style="display:block;text-decoration:line-through;">${escapeHtml(formatPrice(p.comparePrice))}</span>` : ''}
                        </td>
                        <td><span class="status-pill ${b.cls}">${escapeHtml(b.label)}</span></td>
                        <td>
                          <span class="status-pill status-pill--shipped">${escapeHtml(payVia)}</span>
                        </td>
                        <td style="text-align:end;">
                          <div class="row-actions">
                            <a class="icon-action" href="${ROOT_BASE}product.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener" title="View on storefront" aria-label="View ${escapeHtml(p.name)} on storefront">${iconSvg('external-link', 'icon--sm')}</a>
                            <a class="icon-action" href="edit-product.html?id=${encodeURIComponent(p.dbId ?? p.id)}" title="Edit product" aria-label="Edit ${escapeHtml(p.name)}">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action" data-js="duplicate-product" data-product-id="${escapeHtml(p.id)}" title="Duplicate" aria-label="Duplicate ${escapeHtml(p.name)}">${iconSvg('copy', 'icon--sm')}</button>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-product" data-product-id="${escapeHtml(p.id)}" title="Delete" aria-label="Delete ${escapeHtml(p.name)}">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
              : `<tr><td colspan="7" style="text-align:center;padding:var(--space-6);" class="text-muted">No products match your filters.</td></tr>`
          }
        </tbody>
      </table>
    </div>
    ${pg.barHtml}
  `;

  const prodSelectAllEl = qs('[data-js="prod-select-all"]', root);
  if (prodSelectAllEl) prodSelectAllEl.indeterminate = someProdChecked && !allProdChecked;
}

function paginateTable(list, tableKey, singular, plural, ariaLabel) {
  const pageKey = `${tableKey}Page`;
  const sizeKey = `${tableKey}PageSize`;
  const total = list.length;
  const pageSize = Number(state[sizeKey]) || 10;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (!state[pageKey] || state[pageKey] < 1) state[pageKey] = 1;
  if (state[pageKey] > totalPages) state[pageKey] = totalPages;
  const current = state[pageKey];
  const startIdx = (current - 1) * pageSize;
  const slice = list.slice(startIdx, startIdx + pageSize);
  const rangeStart = total ? startIdx + 1 : 0;
  const rangeEnd = Math.min(startIdx + pageSize, total);
  const pageItems = getPaginationItems(current, totalPages);

  const barHtml = `
    <div class="admin-pagination" aria-label="${escapeHtml(ariaLabel)}">
      <p class="admin-pagination__info">
        ${total ? `Showing <strong>${rangeStart}&ndash;${rangeEnd}</strong> of <strong>${total}</strong> ${total === 1 ? singular : plural}` : `Showing 0 ${plural}`}
      </p>
      <div class="admin-pagination__controls">
        <label class="admin-pagination__size">
          <span>Rows</span>
          <select class="admin-select" data-js="table-page-size" data-table="${escapeHtml(tableKey)}" aria-label="${escapeHtml(plural)} per page">
            ${[5, 10, 20, 50].map((n) => `<option value="${n}" ${pageSize === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        <div class="admin-pagination__pages" role="navigation" aria-label="${escapeHtml(plural)} pages">
          <button type="button" class="page-btn" data-js="table-page" data-table="${escapeHtml(tableKey)}" data-page="${current - 1}" ${current <= 1 ? 'disabled' : ''} aria-label="Previous page">
            ${iconSvg('chevron-left', 'icon--sm')}
          </button>
          ${pageItems
            .map((p) =>
              p === '...'
                ? '<span class="page-ellipsis" aria-hidden="true">&hellip;</span>'
                : `<button type="button" class="page-btn ${p === current ? 'is-active' : ''}" data-js="table-page" data-table="${escapeHtml(tableKey)}" data-page="${p}" ${p === current ? 'aria-current="page"' : ''} aria-label="Page ${p}">${p}</button>`
            )
            .join('')}
          <button type="button" class="page-btn" data-js="table-page" data-table="${escapeHtml(tableKey)}" data-page="${current + 1}" ${current >= totalPages ? 'disabled' : ''} aria-label="Next page">
            ${iconSvg('chevron-right', 'icon--sm')}
          </button>
        </div>
      </div>
    </div>
  `;
  return { slice, barHtml };
}

function getPaginationItems(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const items = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push('...');
  for (let i = start; i <= end; i += 1) items.push(i);
  if (end < total - 1) items.push('...');
  items.push(total);
  return items;
}

function renderOrdersView(root) {
  let baseOrders = getAllOrders();
  const term = state.search.trim().toLowerCase();
  if (term) {
    baseOrders = baseOrders.filter(
      (o) =>
        o.id.toLowerCase().includes(term) ||
        (o.customer?.name || o.address?.name || '').toLowerCase().includes(term) ||
        (o.customer?.email || o.email || '').toLowerCase().includes(term)
    );
  }

  const statusCounts = { all: baseOrders.length };
  ORDER_STATUSES.forEach((st) => {
    statusCounts[st] = baseOrders.filter((o) => o.status === st).length;
  });

  const orders = (
    state.orderStatusFilter === 'all'
      ? [...baseOrders]
      : baseOrders.filter((o) => o.status === state.orderStatusFilter)
  ).sort((a, b) => {
    const k = state.orderSortKey;
    const d = state.orderSortDir;
    const itemsA = (a.items || []).reduce((s, i) => s + (i.qty || 1), 0);
    const itemsB = (b.items || []).reduce((s, i) => s + (i.qty || 1), 0);
    if (k === 'id') return compareValues(a.id, b.id, d);
    if (k === 'customer') return compareValues(a.customer?.name || a.address?.name || '', b.customer?.name || b.address?.name || '', d);
    if (k === 'items') return compareValues(itemsA, itemsB, d);
    if (k === 'payment') return compareValues(a.payment || 'cod', b.payment || 'cod', d);
    if (k === 'status') return compareValues(ORDER_STATUSES.indexOf(a.status), ORDER_STATUSES.indexOf(b.status), d);
    if (k === 'total') return compareValues(a.totals?.total || 0, b.totals?.total || 0, d);
    return compareValues(a.createdAt || '', b.createdAt || '', d);
  });

  const totalOrders = orders.length;
  const pageSize = state.orderPageSize || 5;
  const totalPages = Math.max(1, Math.ceil(totalOrders / pageSize));
  state.orderPage = Math.max(1, Math.min(state.orderPage || 1, totalPages));
  const startIdx = (state.orderPage - 1) * pageSize;
  const pagedOrders = orders.slice(startIdx, startIdx + pageSize);
  const rangeStart = totalOrders ? startIdx + 1 : 0;
  const rangeEnd = totalOrders ? Math.min(startIdx + pageSize, totalOrders) : 0;
  const pageItems = getPaginationItems(state.orderPage, totalPages);

  const validIds = new Set(getAllOrders().map((o) => o.id));
  state.orderSelected.forEach((id) => {
    if (!validIds.has(id)) state.orderSelected.delete(id);
  });
  const selectedCount = state.orderSelected.size;
  const allPageChecked = pagedOrders.length > 0 && pagedOrders.every((o) => state.orderSelected.has(o.id));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <div class="segmented" role="group" aria-label="Filter orders by status">
          ${['all', ...ORDER_STATUSES]
            .map(
              (st) => `
                <button type="button" class="segmented__btn ${state.orderStatusFilter === st ? 'is-active' : ''}" data-js="filter-order-status" data-status="${st}" style="text-transform:capitalize;">
                  <span>${escapeHtml(st)}</span>
                  <span class="segmented__count">${statusCounts[st]}</span>
                </button>
              `
            )
            .join('')}
        </div>
      </div>
      <div class="admin-toolbar__actions">
        <button type="button" class="btn btn--secondary btn--sm" data-js="export-orders-csv">
          ${iconSvg('download', 'icon--sm')}<span>Export CSV</span>
        </button>
      </div>
    </div>

    ${
      selectedCount
        ? `
          <div class="gallery-bulk-bar" role="region" aria-label="Order bulk actions">
            <div class="gallery-bulk-bar__left">
              <span class="gallery-bulk-bar__count">${selectedCount} selected</span>
              <select class="admin-select" data-js="order-bulk-status-select" aria-label="Change status for selected orders" style="height:36px;">
                <option value="">Change status...</option>
                ${ORDER_STATUSES.map((st) => `<option value="${st}">${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
              </select>
              <button type="button" class="btn btn--secondary btn--sm" data-js="order-bulk-status-apply">Apply</button>
              <button type="button" class="btn btn--secondary btn--sm" data-js="order-bulk-export">
                ${iconSvg('download', 'icon--sm')}<span>Export selected</span>
              </button>
            </div>
            <div class="gallery-bulk-bar__right">
              <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="order-bulk-delete">
                ${iconSvg('trash', 'icon--sm')}<span>Delete selected (${selectedCount})</span>
              </button>
              <button type="button" class="btn btn--ghost btn--sm" data-js="order-bulk-clear">Clear</button>
            </div>
          </div>
        `
        : ''
    }

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th class="table-check-col">
              <input type="checkbox" class="table-check" data-js="order-select-all" aria-label="Select all visible orders" ${allPageChecked ? 'checked' : ''}>
            </th>
            ${renderSortTh('orders', 'id', 'Order', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'date', 'Date', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'customer', 'Customer', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'items', 'Items', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'payment', 'Payment', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'status', 'Status', state.orderSortKey, state.orderSortDir)}
            ${renderSortTh('orders', 'total', 'Total', state.orderSortKey, state.orderSortDir)}
            <th style="text-align:end;">Action</th>
          </tr>
        </thead>
        <tbody>
          ${
            pagedOrders.length
              ? pagedOrders
                  .map((o) => {
                    const isChecked = state.orderSelected.has(o.id);
                    return `
                  <tr class="${isChecked ? 'cat-row--selected' : ''}">
                    <td class="table-check-col">
                      <input type="checkbox" class="table-check" data-js="order-select-row" value="${escapeHtml(o.id)}" aria-label="Select order ${escapeHtml(o.id)}" ${isChecked ? 'checked' : ''}>
                    </td>
                    <td class="num-col">
                      <strong>${escapeHtml(o.id)}</strong>
                      ${o.channel && o.channel !== 'Website' ? `<span class="product-cell__meta" style="display:block;">${escapeHtml(o.channel)}</span>` : ''}
                    </td>
                    <td class="num-col">
                      <span>${escapeHtml(formatDate(o.createdAt))}</span>
                      <span class="product-cell__meta" style="display:block;">${escapeHtml(formatTime(o.createdAt))}</span>
                    </td>
                    <td>
                      <p class="product-cell__title">${escapeHtml(o.customer?.name || o.address?.name || 'Guest')}</p>
                      <p class="product-cell__meta">${escapeHtml(o.customer?.email || o.email || '—')}</p>
                    </td>
                    <td class="num-col">${(o.items || []).reduce((s, i) => s + (i.qty || 1), 0)}</td>
                    <td style="text-transform:uppercase;font-size:var(--text-xs);font-weight:600;">${escapeHtml(o.payment || 'cod')}</td>
                    <td>
                      <select class="status-select" data-js="order-status-select" data-order-id="${escapeHtml(o.id)}" aria-label="Status for ${escapeHtml(o.id)}">
                        ${ORDER_STATUSES.map((st) => `<option value="${st}" ${o.status === st ? 'selected' : ''} style="text-transform:capitalize;">${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
                      </select>
                    </td>
                    <td class="num-col"><strong>${escapeHtml(formatPrice(o.totals?.total || 0))}</strong></td>
                    <td style="text-align:end;">
                      <div class="row-actions">
                        <a class="icon-action" href="${ROOT_BASE}track-order.html?order=${encodeURIComponent(o.id)}" target="_blank" rel="noopener" title="Track order">${iconSvg('external-link', 'icon--sm')}</a>
                        <a class="btn btn--secondary btn--sm" href="order-details.html?order=${encodeURIComponent(o.id)}">Details</a>
                      </div>
                    </td>
                  </tr>
                `;
                  })
                  .join('')
              : `<tr><td colspan="9" style="text-align:center;padding:var(--space-6);" class="text-muted">No orders found.</td></tr>`
          }
        </tbody>
      </table>
    </div>

    <div class="admin-pagination" aria-label="Orders pagination">
      <p class="admin-pagination__info">
        ${totalOrders ? `Showing <strong>${rangeStart}&ndash;${rangeEnd}</strong> of <strong>${totalOrders}</strong> ${totalOrders === 1 ? 'order' : 'orders'}` : 'Showing 0 orders'}
      </p>
      <div class="admin-pagination__controls">
        <label class="admin-pagination__size">
          <span>Rows</span>
          <select class="admin-select" data-js="order-page-size" aria-label="Orders per page">
            ${[5, 10, 20, 50].map((n) => `<option value="${n}" ${pageSize === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        <div class="admin-pagination__pages" role="navigation" aria-label="Order pages">
          <button type="button" class="page-btn" data-js="order-page" data-page="${state.orderPage - 1}" ${state.orderPage <= 1 ? 'disabled' : ''} aria-label="Previous page">
            ${iconSvg('chevron-left', 'icon--sm')}
          </button>
          ${pageItems
            .map((p) =>
              p === '...'
                ? '<span class="page-ellipsis" aria-hidden="true">&hellip;</span>'
                : `<button type="button" class="page-btn ${p === state.orderPage ? 'is-active' : ''}" data-js="order-page" data-page="${p}" ${p === state.orderPage ? 'aria-current="page"' : ''} aria-label="Page ${p}">${p}</button>`
            )
            .join('')}
          <button type="button" class="page-btn" data-js="order-page" data-page="${state.orderPage + 1}" ${state.orderPage >= totalPages ? 'disabled' : ''} aria-label="Next page">
            ${iconSvg('chevron-right', 'icon--sm')}
          </button>
        </div>
      </div>
    </div>
  `;

  const exportCsv = (rows, filename) => {
    const header = ['Order ID', 'Date', 'Customer', 'Email', 'Items', 'Payment', 'Status', 'Total'];
    const csvRows = [header.join(',')];
    rows.forEach((o) => {
      const itemsCount = (o.items || []).reduce((s, i) => s + (i.qty || 1), 0);
      const total = ((o.totals?.total || 0) / 100).toFixed(2);
      const vals = [
        o.id,
        formatDate(o.createdAt),
        o.customer?.name || o.address?.name || 'Guest',
        o.customer?.email || o.email || '',
        String(itemsCount),
        (o.payment || 'cod').toUpperCase(),
        o.status || 'processing',
        total,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      csvRows.push(vals.join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  qs('[data-js="export-orders-csv"]', root)?.addEventListener('click', () => {
    exportCsv(orders, 'wovenly-orders.csv');
    showToast(`Exported ${orders.length} orders to CSV.`);
  });

  qs('[data-js="order-select-all"]', root)?.addEventListener('change', (e) => {
    if (e.target.checked) pagedOrders.forEach((o) => state.orderSelected.add(o.id));
    else pagedOrders.forEach((o) => state.orderSelected.delete(o.id));
    renderActiveTab();
  });

  qsa('[data-js="order-select-row"]', root).forEach((cb) => {
    cb.addEventListener('change', () => {
      if (cb.checked) state.orderSelected.add(cb.value);
      else state.orderSelected.delete(cb.value);
      renderActiveTab();
    });
  });

  qs('[data-js="order-bulk-clear"]', root)?.addEventListener('click', () => {
    state.orderSelected.clear();
    renderActiveTab();
  });

  qs('[data-js="order-bulk-status-apply"]', root)?.addEventListener('click', () => {
    const nextStatus = qs('[data-js="order-bulk-status-select"]', root)?.value || '';
    if (!nextStatus) {
      showToast('Choose a status first.');
      return;
    }
    const ids = Array.from(state.orderSelected);
    ids.forEach((id) => updateOrderStatus(id, nextStatus));
    state.orderSelected.clear();
    showToast(`Updated ${ids.length} ${ids.length === 1 ? 'order' : 'orders'} to ${nextStatus}.`);
    renderActiveTab();
  });

  qs('[data-js="order-bulk-export"]', root)?.addEventListener('click', () => {
    const selectedOrders = getAllOrders().filter((o) => state.orderSelected.has(o.id));
    exportCsv(selectedOrders, 'wovenly-orders-selected.csv');
    showToast(`Exported ${selectedOrders.length} selected orders.`);
  });

  qs('[data-js="order-bulk-delete"]', root)?.addEventListener('click', () => {
    const idSet = new Set(state.orderSelected);
    if (!idSet.size) return;
    openConfirmModal({
      title: `Delete ${idSet.size} ${idSet.size === 1 ? 'order' : 'orders'}?`,
      message: 'Selected orders will be permanently removed from your dashboard.',
      confirmLabel: 'Delete selected',
      danger: true,
      onConfirm: () => {
        deleteOrdersByIds(idSet);
        state.orderSelected.clear();
        showToast(`Deleted ${idSet.size} ${idSet.size === 1 ? 'order' : 'orders'}.`);
        renderActiveTab();
      },
    });
  });

  qsa('[data-js="order-status-select"]', root).forEach((sel) => {
    sel.addEventListener('change', () => {
      updateOrderStatus(sel.dataset.orderId, sel.value);
      showToast(`Order ${sel.dataset.orderId} marked ${sel.value}.`);
      renderActiveTab();
    });
  });

  qsa('[data-js="order-page"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.page || 1);
      if (next >= 1 && next <= totalPages && next !== state.orderPage) {
        state.orderPage = next;
        renderActiveTab();
      }
    });
  });

  qs('[data-js="order-page-size"]', root)?.addEventListener('change', (e) => {
    state.orderPageSize = Number(e.target.value || 5);
    state.orderPage = 1;
    renderActiveTab();
  });
}

function renderCustomersView(root) {
  const allUsers = getCustomersList();
  const roleCounts = { all: allUsers.length };
  getRolesList().forEach((r) => {
    roleCounts[r.id] = allUsers.filter((u) => (u.role || 'customer') === r.id).length;
  });

  let list = allUsers;
  if (state.customerRoleFilter && state.customerRoleFilter !== 'all') {
    list = list.filter((u) => (u.role || 'customer') === state.customerRoleFilter);
  }
  const term = state.search.trim().toLowerCase();
  if (term) {
    list = list.filter((c) => {
      const roleLabel = getRolesList().find((r) => r.id === (c.role || 'customer'))?.label || c.role || '';
      return (
        c.name.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        c.location.toLowerCase().includes(term) ||
        roleLabel.toLowerCase().includes(term)
      );
    });
  }

  list.sort((a, b) => {
    const k = state.customerSortKey;
    const d = state.customerSortDir;
    if (k === 'name') return compareValues(a.name, b.name, d);
    if (k === 'role') return compareValues(a.role || 'customer', b.role || 'customer', d);
    if (k === 'location') return compareValues(a.location, b.location, d);
    if (k === 'orders') return compareValues(a.orders.length, b.orders.length, d);
    if (k === 'lastOrder') return compareValues(a.lastOrderAt || '', b.lastOrderAt || '', d);
    return compareValues(a.totalSpent, b.totalSpent, d);
  });

  const pg = paginateTable(list, 'customer', 'user', 'users', 'Users pagination');
  const pageList = pg.slice;
  const userKey = (u) => (u.email || u.name || '').toLowerCase();
  const validKeys = new Set(allUsers.map(userKey));
  state.userSelected.forEach((k) => {
    if (!validKeys.has(k)) state.userSelected.delete(k);
  });
  const selectedCount = state.userSelected.size;
  const allPageChecked = pageList.length > 0 && pageList.every((u) => state.userSelected.has(userKey(u)));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <div class="segmented" role="group" aria-label="Filter users by role">
          <button type="button" class="segmented__btn ${state.customerRoleFilter === 'all' ? 'is-active' : ''}" data-js="user-role-filter" data-role="all">
            <span>All</span>
            <span class="segmented__count">${roleCounts.all}</span>
          </button>
          ${getRolesList().map(
            (r) => `
              <button type="button" class="segmented__btn ${state.customerRoleFilter === r.id ? 'is-active' : ''}" data-js="user-role-filter" data-role="${r.id}">
                <span>${escapeHtml(r.label)}</span>
                <span class="segmented__count">${roleCounts[r.id] || 0}</span>
              </button>
            `
          ).join('')}
        </div>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    ${
      selectedCount
        ? `
          <div class="gallery-bulk-bar" role="region" aria-label="User bulk actions">
            <div class="gallery-bulk-bar__left">
              <span class="gallery-bulk-bar__count">${selectedCount} selected</span>
              <select class="admin-select" data-js="user-bulk-role-select" aria-label="Change role for selected users" style="height:36px;">
                <option value="">Change role...</option>
                ${getRolesList().map((r) => `<option value="${r.id}">${escapeHtml(r.label)}</option>`).join('')}
              </select>
              <button type="button" class="btn btn--secondary btn--sm" data-js="user-bulk-role-apply">Apply</button>
              <button type="button" class="btn btn--secondary btn--sm" data-js="user-bulk-status" data-status="active">Set Active</button>
              <button type="button" class="btn btn--secondary btn--sm" data-js="user-bulk-status" data-status="suspended">Suspend</button>
            </div>
            <div class="gallery-bulk-bar__right">
              <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="user-bulk-delete">
                ${iconSvg('trash', 'icon--sm')}<span>Delete selected (${selectedCount})</span>
              </button>
              <button type="button" class="btn btn--ghost btn--sm" data-js="user-bulk-clear">Clear</button>
            </div>
          </div>
        `
        : ''
    }

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th class="table-check-col">
              <input type="checkbox" class="table-check" data-js="user-select-all" aria-label="Select all visible users" ${allPageChecked ? 'checked' : ''}>
            </th>
            ${renderSortTh('customers', 'name', 'User', state.customerSortKey, state.customerSortDir)}
            ${renderSortTh('customers', 'role', 'Role', state.customerSortKey, state.customerSortDir)}
            <th>Phone</th>
            ${renderSortTh('customers', 'location', 'Location', state.customerSortKey, state.customerSortDir)}
            ${renderSortTh('customers', 'totalSpent', 'Total spent', state.customerSortKey, state.customerSortDir)}
            ${renderSortTh('customers', 'lastOrder', 'Last order', state.customerSortKey, state.customerSortDir)}
            <th style="text-align:end;">Action</th>
          </tr>
        </thead>
        <tbody>
          ${
            pageList.length
              ? pageList
                  .map((c) => {
                    const key = userKey(c);
                    const isChecked = state.userSelected.has(key);
                    const roleDef = getRolesList().find((r) => r.id === (c.role || 'customer')) || getRolesList()[0];
                    const viewHref = `view-user.html?email=${encodeURIComponent(c.email)}`;
                    return `
                      <tr class="${isChecked ? 'cat-row--selected' : ''}">
                        <td class="table-check-col">
                          <input type="checkbox" class="table-check" data-js="user-select-row" value="${escapeHtml(key)}" aria-label="Select ${escapeHtml(c.name)}" ${isChecked ? 'checked' : ''}>
                        </td>
                        <td>
                          <div class="product-cell">
                            <span class="admin-user-chip__avatar" style="flex-shrink:0;" aria-hidden="true">${escapeHtml(getUserInitials(c.name))}</span>
                            <div>
                              <p class="product-cell__title">${escapeHtml(c.name)}</p>
                              <p class="product-cell__meta">${escapeHtml(c.email)}</p>
                            </div>
                          </div>
                        </td>
                        <td><span class="status-pill status-pill--${escapeHtml(roleDef.pill)}">${escapeHtml(roleDef.label)}</span></td>
                        <td class="num-col">${escapeHtml(c.phone)}</td>
                        <td>${escapeHtml(c.location)}</td>
                        <td class="num-col"><strong>${escapeHtml(formatPrice(c.totalSpent))}</strong></td>
                        <td class="num-col">${escapeHtml(c.lastOrderAt ? formatDate(c.lastOrderAt) : '—')}</td>
                        <td style="text-align:end;">
                          <a class="btn btn--secondary btn--sm" href="${viewHref}">View</a>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
              : `<tr><td colspan="8" style="text-align:center;padding:var(--space-6);" class="text-muted">No users match your filter.</td></tr>`
          }
        </tbody>
      </table>
    </div>
    ${pg.barHtml}
  `;

  qsa('[data-js="user-role-filter"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customerRoleFilter = btn.dataset.role || 'all';
      state.customerPage = 1;
      renderActiveTab();
    });
  });

  qs('[data-js="user-select-all"]', root)?.addEventListener('change', (e) => {
    if (e.target.checked) pageList.forEach((u) => state.userSelected.add(userKey(u)));
    else pageList.forEach((u) => state.userSelected.delete(userKey(u)));
    renderActiveTab();
  });

  qsa('[data-js="user-select-row"]', root).forEach((cb) => {
    cb.addEventListener('change', () => {
      if (cb.checked) state.userSelected.add(cb.value);
      else state.userSelected.delete(cb.value);
      renderActiveTab();
    });
  });

  qs('[data-js="user-bulk-clear"]', root)?.addEventListener('click', () => {
    state.userSelected.clear();
    renderActiveTab();
  });

  const applyBulkOverride = (keys, patch) => {
    const stored = getStoredUsers();
    const byKey = new Map(stored.map((u) => [(u.email || u.name || '').toLowerCase(), u]));
    keys.forEach((k) => {
      const existingStored = byKey.get(k);
      if (existingStored) {
        Object.assign(existingStored, patch);
      } else {
        const srcUser = allUsers.find((u) => userKey(u) === k);
        if (srcUser) {
          const rec = {
            id: srcUser.id,
            name: srcUser.name,
            username: srcUser.username,
            email: srcUser.email,
            phone: srcUser.phone === '—' ? '' : srcUser.phone,
            location: srcUser.location === '—' ? '' : srcUser.location,
            role: srcUser.role || 'customer',
            status: srcUser.status || 'active',
            bio: srcUser.bio || '',
            isCustom: Boolean(srcUser.isCustom),
            ...patch,
          };
          stored.push(rec);
          byKey.set(k, rec);
        }
      }
    });
    saveStoredUsers(stored);
  };

  qs('[data-js="user-bulk-role-apply"]', root)?.addEventListener('click', () => {
    const nextRole = qs('[data-js="user-bulk-role-select"]', root)?.value || '';
    if (!nextRole) {
      showToast('Choose a role first.');
      return;
    }
    const keys = Array.from(state.userSelected);
    applyBulkOverride(keys, { role: nextRole });
    const roleLabel = getRolesList().find((r) => r.id === nextRole)?.label || nextRole;
    state.userSelected.clear();
    showToast(`Updated ${keys.length} ${keys.length === 1 ? 'user' : 'users'} to ${roleLabel}.`);
    renderActiveTab();
  });

  qsa('[data-js="user-bulk-status"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextStatus = btn.dataset.status || 'active';
      const keys = Array.from(state.userSelected);
      applyBulkOverride(keys, { status: nextStatus });
      state.userSelected.clear();
      showToast(`Updated ${keys.length} ${keys.length === 1 ? 'user' : 'users'} to ${nextStatus}.`);
      renderActiveTab();
    });
  });

  qs('[data-js="user-bulk-delete"]', root)?.addEventListener('click', () => {
    const keys = new Set(state.userSelected);
    if (!keys.size) return;
    openConfirmModal({
      title: `Delete ${keys.size} ${keys.size === 1 ? 'user' : 'users'}?`,
      message: 'Custom user accounts will be removed. Order-derived customer records keep their order history.',
      confirmLabel: 'Delete selected',
      danger: true,
      onConfirm: () => {
        const stored = getStoredUsers().filter((u) => !keys.has((u.email || u.name || '').toLowerCase()));
        saveStoredUsers(stored);
        state.userSelected.clear();
        showToast(`Removed ${keys.size} ${keys.size === 1 ? 'user' : 'users'}.`);
        renderActiveTab();
      },
    });
  });
}

function renderViewUserView(root) {
  const emailParam = (new URLSearchParams(window.location.search).get('email') || '').trim().toLowerCase();
  const allUsers = getCustomersList();
  const user = allUsers.find((u) => (u.email || '').toLowerCase() === emailParam);

  if (!user) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>User not found</h2>
        <p class="text-muted">Return to Users to select a valid account.</p>
        <a class="btn btn--primary btn--sm" href="users.html">Back to users</a>
      </div>
    `;
    return;
  }

  const roleDef = getRolesList().find((r) => r.id === (user.role || 'customer')) || getRolesList()[0];
  const titleEl = qs('[data-js="admin-page-title"]');
  const subEl = qs('[data-js="admin-page-subtitle"]');
  if (titleEl) titleEl.textContent = user.name;
  if (subEl) subEl.textContent = `${user.email} · ${roleDef.label}`;

  const renderPermList = (roleKey) =>
    (USER_ROLE_PERMS[roleKey] || USER_ROLE_PERMS.customer)
      .map((line) => `<li style="display:flex;align-items:flex-start;gap:6px;font-size:var(--text-xs);color:var(--color-muted);">${iconSvg('check', 'icon--sm')}<span>${escapeHtml(line)}</span></li>`)
      .join('');

  root.innerHTML = `
    <div class="product-form-layout">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <section class="admin-card">
          <div style="display:flex;align-items:center;gap:var(--space-4);flex-wrap:wrap;">
            <span class="admin-user-chip__avatar" style="width:60px;height:60px;font-size:var(--text-xl);flex-shrink:0;" aria-hidden="true">${escapeHtml(getUserInitials(user.name))}</span>
            <div style="flex:1;min-width:180px;">
              <div style="display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap;">
                <h2 class="admin-card__title" style="margin:0;">${escapeHtml(user.name)}</h2>
                <span class="status-pill status-pill--${escapeHtml(roleDef.pill)}" data-js="vu-role-pill">${escapeHtml(roleDef.label)}</span>
                <span class="status-pill ${user.status === 'suspended' ? 'status-pill--out' : user.status === 'invited' ? 'status-pill--low' : 'status-pill--instock'}" style="text-transform:capitalize;">${escapeHtml(user.status || 'active')}</span>
              </div>
              <p class="admin-card__sub">${escapeHtml(user.email)}${user.username ? ` · @${escapeHtml(user.username)}` : ''}</p>
            </div>
            <a class="btn btn--secondary btn--sm" href="users.html">Back to users</a>
          </div>
          <div class="editor-grid-3" style="padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
            <div>
              <p class="admin-card__sub">Phone</p>
              <p style="font-weight:500;">${escapeHtml(user.phone || '—')}</p>
            </div>
            <div>
              <p class="admin-card__sub">Location</p>
              <p style="font-weight:500;">${escapeHtml(user.location || '—')}</p>
            </div>
            <div>
              <p class="admin-card__sub">Default address</p>
              <p style="font-weight:500;">${user.savedAddress ? escapeHtml([user.savedAddress.line1, user.savedAddress.city, user.savedAddress.country].filter(Boolean).join(', ')) : '—'}</p>
            </div>
          </div>
          ${user.bio ? `<p class="admin-card__sub" style="padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">${escapeHtml(user.bio)}</p>` : ''}
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Role &amp; status</h2>
          </div>
          <form class="editor-grid-3" style="align-items:end;" data-js="vu-role-form">
            <div class="field">
              <label class="field__label" for="vu-role">Assigned role</label>
              <select id="vu-role" class="field__input field__select" name="role">
                ${getRolesList().map((r) => `<option value="${r.id}" ${(user.role || 'customer') === r.id ? 'selected' : ''}>${escapeHtml(r.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="vu-status">Account status</label>
              <select id="vu-status" class="field__input field__select" name="status">
                <option value="active" ${(user.status || 'active') === 'active' ? 'selected' : ''}>Active</option>
                <option value="invited" ${user.status === 'invited' ? 'selected' : ''}>Invited</option>
                <option value="suspended" ${user.status === 'suspended' ? 'selected' : ''}>Suspended</option>
              </select>
            </div>
            <button type="submit" class="btn btn--primary">Save role</button>
          </form>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Order history</h2>
            <span class="admin-card__sub">${user.orders.length} ${user.orders.length === 1 ? 'order' : 'orders'}</span>
          </div>
          <div class="table-scroll">
            <table class="admin-table">
              <thead>
                <tr><th>Order</th><th>Date</th><th>Status</th><th class="num-col">Total</th><th style="text-align:end;">Action</th></tr>
              </thead>
              <tbody>
                ${
                  user.orders.length
                    ? user.orders
                        .map(
                          (o) => `
                          <tr>
                            <td><strong>${escapeHtml(o.id)}</strong></td>
                            <td class="num-col">${escapeHtml(formatDate(o.createdAt))}</td>
                            <td><span class="status-pill status-pill--${escapeHtml(o.status || 'processing')}" style="text-transform:capitalize;">${escapeHtml(o.status || 'processing')}</span></td>
                            <td class="num-col"><strong>${escapeHtml(formatPrice(o.totals?.total || 0))}</strong></td>
                            <td style="text-align:end;"><a class="btn btn--secondary btn--sm" href="order-details.html?id=${encodeURIComponent(o.id)}">View order</a></td>
                          </tr>
                        `
                        )
                        .join('')
                    : `<tr><td colspan="5" style="text-align:center;padding:var(--space-6);" class="text-muted">No orders placed by this user yet.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside class="product-form-side">
        <section class="admin-card">
          <h2 class="admin-card__title">Summary</h2>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Total orders</span><strong>${user.orders.length}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Total spent</span><strong>${escapeHtml(formatPrice(user.totalSpent))}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Last order</span><strong>${escapeHtml(user.lastOrderAt ? formatDate(user.lastOrderAt) : '—')}</strong></div>
          </div>
        </section>

        <section class="admin-card">
          <h2 class="admin-card__title">Role permissions</h2>
          <ul style="display:flex;flex-direction:column;gap:var(--space-2);list-style:none;padding:0;margin:0;" data-js="vu-perm-list">
            ${renderPermList(user.role || 'customer')}
          </ul>
        </section>

        ${
          user.isCustom
            ? `
              <section class="admin-card form-actions">
                <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="vu-delete-user">${iconSvg('trash', 'icon--sm')}<span>Delete user</span></button>
              </section>
            `
            : ''
        }
      </aside>
    </div>
  `;

  const roleSel = qs('#vu-role', root);
  roleSel?.addEventListener('change', () => {
    const pList = qs('[data-js="vu-perm-list"]', root);
    if (pList) pList.innerHTML = renderPermList(roleSel.value);
  });

  qs('[data-js="vu-role-form"]', root)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nextRole = String(fd.get('role') || 'customer');
    const nextStatus = String(fd.get('status') || 'active');
    const stored = getStoredUsers();
    const idx = stored.findIndex((u) => (u.email || '').toLowerCase() === emailParam);
    if (idx !== -1) {
      stored[idx] = { ...stored[idx], role: nextRole, status: nextStatus };
    } else {
      stored.push({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        phone: user.phone === '—' ? '' : user.phone,
        location: user.location === '—' ? '' : user.location,
        role: nextRole,
        status: nextStatus,
        bio: user.bio || '',
        isCustom: false,
      });
    }
    saveStoredUsers(stored);
    const nextDef = getRolesList().find((r) => r.id === nextRole) || getRolesList()[0];
    const pill = qs('[data-js="vu-role-pill"]', root);
    if (pill) {
      pill.textContent = nextDef.label;
      pill.className = `status-pill status-pill--${nextDef.pill}`;
    }
    showToast(`Updated "${user.name}" to ${nextDef.label}.`);
    renderViewUserView(root);
  });

  qs('[data-js="vu-delete-user"]', root)?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Delete user?',
      message: `Remove "${user.name}" (${user.email}) from Users?`,
      confirmLabel: 'Delete user',
      danger: true,
      onConfirm: () => {
        const stored = getStoredUsers().filter((u) => (u.email || '').toLowerCase() !== emailParam);
        saveStoredUsers(stored);
        showToast(`Deleted "${user.name}".`);
        setTimeout(() => { window.location.href = 'users.html'; }, 240);
      },
    });
  });
}

function renderAddUserView(root) {
  const renderPermList = (roleKey) =>
    (USER_ROLE_PERMS[roleKey] || USER_ROLE_PERMS.customer)
      .map((line) => `<li style="display:flex;align-items:flex-start;gap:6px;font-size:var(--text-xs);color:var(--color-muted);">${iconSvg('check', 'icon--sm')}<span>${escapeHtml(line)}</span></li>`)
      .join('');

  root.innerHTML = `
    <form class="product-form-layout" data-js="au-form">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <section class="admin-card">
          <h2 class="admin-card__title">1. Account details</h2>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="au-name">Full name</label>
              <input id="au-name" class="field__input" type="text" name="name" placeholder="e.g. Ayesha Karim" required>
            </div>
            <div class="field">
              <label class="field__label" for="au-username">Username</label>
              <input id="au-username" class="field__input" type="text" name="username" placeholder="e.g. ayesha.k" required>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="au-email">Email address</label>
              <input id="au-email" class="field__input" type="email" name="email" placeholder="ayesha@wovenly.example" required>
            </div>
            <div class="field">
              <label class="field__label" for="au-phone">Phone (optional)</label>
              <input id="au-phone" class="field__input" type="tel" name="phone" placeholder="+880 17XX-XXXXXX">
            </div>
          </div>
          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="au-role">Role</label>
              <select id="au-role" class="field__input field__select" name="role">
                ${getRolesList().map((r) => `<option value="${r.id}">${escapeHtml(r.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="au-status">Status</label>
              <select id="au-status" class="field__input field__select" name="status">
                <option value="active">Active</option>
                <option value="invited">Invited</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="au-location">Location</label>
              <input id="au-location" class="field__input" type="text" name="location" placeholder="Dhaka, Bangladesh">
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="au-bio">Bio / internal notes</label>
            <textarea id="au-bio" class="field__input field__input--textarea" style="min-height:88px;" name="bio" placeholder="Optional notes about this user..."></textarea>
          </div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">2. Password &amp; access</h2>
              <p class="admin-card__sub">Set an initial password or generate a strong one.</p>
            </div>
            <button type="button" class="btn btn--secondary btn--sm" data-js="au-gen-pw">Generate password</button>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="au-pw">Password</label>
              <input id="au-pw" class="field__input" type="password" name="password" placeholder="Min. 8 characters">
            </div>
            <div class="field">
              <label class="field__label" for="au-pw2">Confirm password</label>
              <input id="au-pw2" class="field__input" type="password" name="passwordConfirm" placeholder="Repeat password">
            </div>
          </div>
        </section>
      </div>

      <aside class="product-form-side">
        <section class="admin-card" style="align-items:center;text-align:center;">
          <span class="admin-user-chip__avatar" style="width:64px;height:64px;font-size:var(--text-xl);" data-js="au-prev-avatar">NU</span>
          <div>
            <p class="product-cell__title" style="font-size:var(--text-base);" data-js="au-prev-name">New user</p>
            <p class="admin-card__sub" data-js="au-prev-email">email@wovenly.example</p>
          </div>
        </section>

        <section class="admin-card">
          <h2 class="admin-card__title">Role permissions</h2>
          <ul style="display:flex;flex-direction:column;gap:var(--space-2);list-style:none;padding:0;margin:0;" data-js="au-perm-list">
            ${renderPermList('customer')}
          </ul>
        </section>

        <section class="admin-card form-actions">
          <div class="form-actions__row">
            <button type="submit" class="form-actions__btn form-actions__btn--primary">Create user</button>
            <a class="form-actions__btn form-actions__btn--secondary" href="users.html">Cancel</a>
          </div>
        </section>
      </aside>
    </form>
  `;

  const form = qs('[data-js="au-form"]', root);
  const nameInp = qs('#au-name', root);
  const userInp = qs('#au-username', root);
  const emailInp = qs('#au-email', root);
  const roleSel = qs('#au-role', root);
  const pwInp = qs('#au-pw', root);
  const pwConf = qs('#au-pw2', root);

  const syncPrev = () => {
    const n = nameInp?.value.trim() || 'New user';
    const em = emailInp?.value.trim() || 'email@wovenly.example';
    const av = qs('[data-js="au-prev-avatar"]', root);
    if (av) av.textContent = getUserInitials(n);
    const ne = qs('[data-js="au-prev-name"]', root);
    if (ne) ne.textContent = n;
    const ee = qs('[data-js="au-prev-email"]', root);
    if (ee) ee.textContent = em;
  };

  nameInp?.addEventListener('input', () => {
    if (userInp && !userInp.dataset.manual) userInp.value = slugify(nameInp.value).replace(/-/g, '.');
    syncPrev();
  });
  userInp?.addEventListener('input', () => {
    if (userInp) userInp.dataset.manual = userInp.value.trim() ? '1' : '';
  });
  emailInp?.addEventListener('input', syncPrev);
  roleSel?.addEventListener('change', () => {
    const pList = qs('[data-js="au-perm-list"]', root);
    if (pList) pList.innerHTML = renderPermList(roleSel.value);
  });

  qs('[data-js="au-gen-pw"]', root)?.addEventListener('click', () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let pw = '';
    for (let i = 0; i < 14; i++) pw += chars[Math.floor(Math.random() * chars.length)];
    if (pwInp) { pwInp.type = 'text'; pwInp.value = pw; }
    if (pwConf) { pwConf.type = 'text'; pwConf.value = pw; }
    showToast('Generated a strong password.');
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const username = String(fd.get('username') || '').trim() || slugify(name).replace(/-/g, '.');
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const pw = String(fd.get('password') || '');
    const pw2 = String(fd.get('passwordConfirm') || '');

    if (!name || !email) {
      showToast('Enter a valid name and email address.');
      return;
    }
    if (pw && pw !== pw2) {
      showToast('Passwords do not match.');
      pwConf?.focus();
      return;
    }
    const existingAll = getCustomersList();
    if (existingAll.some((u) => (u.email || '').toLowerCase() === email)) {
      showToast(`A user with "${email}" already exists.`);
      emailInp?.focus();
      return;
    }

    const stored = getStoredUsers();
    stored.push({
      id: `usr-${Date.now()}`,
      name,
      username,
      email,
      phone: String(fd.get('phone') || '').trim(),
      location: String(fd.get('location') || '').trim(),
      role: String(fd.get('role') || 'customer'),
      status: String(fd.get('status') || 'active'),
      bio: String(fd.get('bio') || '').trim(),
      isCustom: true,
      createdAt: new Date().toISOString().slice(0, 10),
    });
    saveStoredUsers(stored);
    showToast(`Created user "${name}".`);
    setTimeout(() => { window.location.href = 'users.html'; }, 260);
  });
}

function renderPromosView(root) {
  if (!state.selectedPromoCodes) state.selectedPromoCodes = new Set();
  const promos = getPromosMap();
  const entries = Object.entries(promos);
  const allCodes = entries.map(([c]) => c);

  // Prune stale selections
  for (const c of Array.from(state.selectedPromoCodes)) {
    if (!promos[c]) state.selectedPromoCodes.delete(c);
  }
  const selCount = state.selectedPromoCodes.size;
  const allChecked = entries.length > 0 && selCount === entries.length;

  root.innerHTML = `
    <div class="admin-toolbar">
      <p class="text-muted" style="font-size:var(--text-sm);">Active promo codes work immediately on <strong>cart.html</strong> and <strong>checkout.html</strong>.</p>
    </div>

    ${
      selCount > 0
        ? `<div class="gallery-bulk-bar" role="region" aria-label="Bulk coupon actions">
            <span class="gallery-bulk-bar__count"><strong>${selCount}</strong> selected</span>
            <div class="gallery-bulk-bar__actions">
              <button type="button" class="btn btn--secondary btn--sm" data-js="promo-bulk-activate">Activate</button>
              <button type="button" class="btn btn--secondary btn--sm" data-js="promo-bulk-pause">Pause</button>
              <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="promo-bulk-delete">${iconSvg('trash', 'icon--sm')}<span>Delete selected</span></button>
              <button type="button" class="btn btn--ghost btn--sm" data-js="promo-bulk-clear">Clear</button>
            </div>
          </div>`
        : ''
    }

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th style="width:40px;"><input type="checkbox" class="checkbox__input" data-js="promo-select-all" aria-label="Select all coupons" ${allChecked ? 'checked' : ''}></th>
            <th>Code</th>
            <th>Discount</th>
            <th>Description</th>
            <th>Status</th>
            <th style="text-align:end;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${
            entries.length
              ? entries
                  .map(([code, rule]) => {
                    const active = rule.active !== false;
                    const valueText =
                      rule.type === 'percent' ? `${rule.value}% off` : `${formatPrice(rule.value)} off`;
                    const checked = state.selectedPromoCodes.has(code);
                    const metaParts = [];
                    if (Number(rule.minSubtotal) > 0) metaParts.push(`Min ${formatPrice(rule.minSubtotal)}`);
                    if (rule.expiryDate) metaParts.push(`Exp ${rule.expiryDate}`);
                    if (Number(rule.usageLimit) > 0) metaParts.push(`Limit ${rule.usageLimit}`);
                    return `
                      <tr class="${checked ? 'is-selected' : ''}">
                        <td><input type="checkbox" class="checkbox__input" data-js="promo-select-row" data-code="${escapeHtml(code)}" aria-label="Select ${escapeHtml(code)}" ${checked ? 'checked' : ''}></td>
                        <td><strong>${escapeHtml(code)}</strong></td>
                        <td class="num-col">${escapeHtml(valueText)}</td>
                        <td>
                          <div>${escapeHtml(rule.label || valueText)}</div>
                          ${metaParts.length ? `<div class="product-cell__meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
                        </td>
                        <td><span class="status-pill ${active ? 'status-pill--active' : 'status-pill--paused'}">${active ? 'Active' : 'Paused'}</span></td>
                        <td style="text-align:end;">
                          <div class="row-actions" style="justify-content:flex-end;">
                            <button type="button" class="btn btn--secondary btn--sm" data-js="toggle-promo" data-code="${escapeHtml(code)}">${active ? 'Pause' : 'Activate'}</button>
                            <a class="icon-action" href="edit-coupon.html?code=${encodeURIComponent(code)}" aria-label="Edit ${escapeHtml(code)}" title="Edit">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-promo" data-code="${escapeHtml(code)}" aria-label="Delete ${escapeHtml(code)}" title="Delete">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
              : `<tr><td colspan="6" style="text-align:center;padding:var(--space-6);" class="text-muted">No promo codes configured. Click <strong>Create coupon</strong> to add one.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;

  qs('[data-js="promo-select-all"]', root)?.addEventListener('change', (ev) => {
    if (ev.target.checked) allCodes.forEach((c) => state.selectedPromoCodes.add(c));
    else state.selectedPromoCodes.clear();
    renderPromosView(root);
  });

  qsa('[data-js="promo-select-row"]', root).forEach((cb) => {
    cb.addEventListener('change', () => {
      const code = cb.dataset.code;
      if (cb.checked) state.selectedPromoCodes.add(code);
      else state.selectedPromoCodes.delete(code);
      renderPromosView(root);
    });
  });

  qs('[data-js="promo-bulk-clear"]', root)?.addEventListener('click', () => {
    state.selectedPromoCodes.clear();
    renderPromosView(root);
  });

  qs('[data-js="promo-bulk-activate"]', root)?.addEventListener('click', () => {
    const map = getPromosMap();
    const count = state.selectedPromoCodes.size;
    for (const c of state.selectedPromoCodes) {
      if (map[c]) map[c] = { ...map[c], active: true };
    }
    savePromosMap(map);
    state.selectedPromoCodes.clear();
    showToast(`Activated ${count} coupon${count === 1 ? '' : 's'}.`);
    renderPromosView(root);
  });

  qs('[data-js="promo-bulk-pause"]', root)?.addEventListener('click', () => {
    const map = getPromosMap();
    const count = state.selectedPromoCodes.size;
    for (const c of state.selectedPromoCodes) {
      if (map[c]) map[c] = { ...map[c], active: false };
    }
    savePromosMap(map);
    state.selectedPromoCodes.clear();
    showToast(`Paused ${count} coupon${count === 1 ? '' : 's'}.`);
    renderPromosView(root);
  });

  qs('[data-js="promo-bulk-delete"]', root)?.addEventListener('click', () => {
    const targets = Array.from(state.selectedPromoCodes);
    if (!targets.length) return;
    openConfirmModal({
      title: `Delete ${targets.length} coupon${targets.length === 1 ? '' : 's'}?`,
      message: `Remove ${targets.map((c) => '"' + c + '"').join(', ')}? Shoppers won't be able to apply them.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: () => {
        const map = getPromosMap();
        for (const c of targets) delete map[c];
        savePromosMap(map);
        state.selectedPromoCodes.clear();
        showToast(`Deleted ${targets.length} coupon${targets.length === 1 ? '' : 's'}.`);
        renderPromosView(root);
      },
    });
  });
}

function renderCouponFormView(root, { isEdit = false } = {}) {
  const promos = getPromosMap();
  const editCode = isEdit ? (new URLSearchParams(window.location.search).get('code') || '').trim().toUpperCase() : '';
  const existing = isEdit && editCode ? promos[editCode] : null;

  if (isEdit && !existing) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>Coupon not found</h2>
        <p class="text-muted">Return to Coupons to pick a coupon code to edit.</p>
        <a class="btn btn--primary btn--sm" href="promos.html">Back to coupons</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    document.title = `Edit ${editCode} – Wovenly Admin`;
    const titleEl = qs('[data-js="admin-page-title"]');
    const subEl = qs('[data-js="admin-page-subtitle"]');
    if (titleEl) titleEl.textContent = `Edit ${editCode}`;
    if (subEl) subEl.textContent = existing.label || 'Update coupon value, limits, and active status.';
  }

  const initType = existing?.type || 'percent';
  const initActive = existing ? existing.active !== false : true;

  root.innerHTML = `
    <form class="product-form-layout" data-js="coupon-page-form">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Coupon details -->
        <section class="admin-card">
          <h2 class="admin-card__title">1. Coupon details</h2>
          <div class="field">
            <label class="field__label" for="cp-code">Coupon code</label>
            <div style="display:flex;gap:var(--space-2);align-items:center;">
              <input id="cp-code" class="field__input" type="text" name="code" value="${escapeHtml(editCode)}" placeholder="e.g. SPRING20" style="text-transform:uppercase;flex:1;" ${isEdit ? 'readonly' : 'required'}>
              ${!isEdit ? '<button type="button" class="btn btn--secondary btn--sm" data-js="cp-generate-code">Generate code</button>' : ''}
            </div>
            ${isEdit ? '<p class="admin-card__sub" style="margin-block-start:var(--space-1);">Coupon codes are immutable once created. Duplicate or create a new coupon for a different code.</p>' : ''}
          </div>
          <div class="field">
            <label class="field__label" for="cp-label">Description (optional)</label>
            <input id="cp-label" class="field__input" type="text" name="label" value="${escapeHtml(existing?.label || '')}" placeholder="e.g. 20% off your spring order">
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="cp-type">Discount type</label>
              <select id="cp-type" class="field__input field__select" name="type">
                <option value="percent" ${initType === 'percent' ? 'selected' : ''}>Percentage discount (%)</option>
                <option value="fixed" ${initType === 'fixed' ? 'selected' : ''}>Fixed amount off ($)</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="cp-value">Discount value</label>
              <input id="cp-value" class="field__input" type="number" step="0.01" min="0.01" name="value" value="${escapeHtml(existing?.value ?? 10)}" required>
            </div>
          </div>
        </section>

        <!-- 2. Restrictions & limits -->
        <section class="admin-card">
          <div>
            <h2 class="admin-card__title">2. Usage restrictions &amp; limits</h2>
            <p class="admin-card__sub">Optional conditions for this coupon code.</p>
          </div>
          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="cp-min-sub">Minimum spend ($)</label>
              <input id="cp-min-sub" class="field__input" type="number" step="0.01" min="0" name="minSubtotal" value="${escapeHtml(existing?.minSubtotal ?? '')}" placeholder="No minimum">
            </div>
            <div class="field">
              <label class="field__label" for="cp-expiry">Expiry date</label>
              <input id="cp-expiry" class="field__input" type="date" name="expiryDate" value="${escapeHtml(existing?.expiryDate || '')}">
            </div>
            <div class="field">
              <label class="field__label" for="cp-limit">Usage limit</label>
              <input id="cp-limit" class="field__input" type="number" min="1" name="usageLimit" value="${escapeHtml(existing?.usageLimit ?? '')}" placeholder="Unlimited">
            </div>
          </div>
        </section>

        <!-- 3. Status -->
        <section class="admin-card">
          <h2 class="admin-card__title">3. Status</h2>
          <label class="checkbox">
            <input type="checkbox" class="checkbox__input" name="active" ${initActive ? 'checked' : ''}>
            <span>Coupon is active immediately on Bag &amp; Checkout</span>
          </label>
        </section>
      </div>

      <!-- Sticky Right Sidebar -->
      <aside class="product-form-side">
        <section class="admin-card">
          <h2 class="admin-card__title">Coupon summary</h2>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);" data-js="cp-live-summary"></div>
        </section>

        <section class="admin-card form-actions">
          <div class="form-actions__row">
            <button type="submit" class="form-actions__btn form-actions__btn--primary">${isEdit ? 'Save changes' : 'Create coupon'}</button>
            <a class="form-actions__btn form-actions__btn--secondary" href="promos.html">Cancel</a>
          </div>
          ${
            isEdit && existing
              ? `<div class="form-actions__divider"></div>
                 <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="cp-delete-btn">${iconSvg('trash', 'icon--sm')}<span>Delete coupon</span></button>`
              : ''
          }
        </section>
      </aside>
    </form>
  `;

  const form = qs('[data-js="coupon-page-form"]', root);
  const codeInput = qs('#cp-code', root);

  const syncSummary = () => {
    const box = qs('[data-js="cp-live-summary"]', root);
    if (!box || !form) return;
    const fd = new FormData(form);
    const code = String(fd.get('code') || '').trim().toUpperCase() || 'COUPON';
    const type = String(fd.get('type') || 'percent');
    const val = Number(fd.get('value') || 0);
    const label = String(fd.get('label') || '').trim() || (type === 'percent' ? `${val}% off your order` : `${formatPrice(val)} off your order`);
    const minSub = fd.get('minSubtotal') !== '' ? Number(fd.get('minSubtotal')) : 0;
    const expiry = String(fd.get('expiryDate') || '').trim();
    const limit = fd.get('usageLimit') !== '' ? Number(fd.get('usageLimit')) : 0;
    const active = Boolean(fd.get('active'));
    const valText = type === 'percent' ? `${val}% off` : `${formatPrice(val)} off`;

    box.innerHTML = `
      <div>
        <span class="status-pill ${active ? 'status-pill--active' : 'status-pill--paused'}">${active ? 'Active' : 'Paused'}</span>
        <p class="product-cell__title" style="margin-block-start:var(--space-2);font-size:var(--text-lg);letter-spacing:0.04em;">${escapeHtml(code)}</p>
        <p class="admin-card__sub">${escapeHtml(label)}</p>
      </div>
      <div style="display:flex;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
        <span class="admin-card__sub">Discount</span>
        <strong>${escapeHtml(valText)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Min spend</span>
        <span>${minSub > 0 ? escapeHtml(formatPrice(minSub)) : 'None'}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Expiry</span>
        <span>${expiry ? escapeHtml(expiry) : 'No expiry'}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Usage limit</span>
        <span>${limit > 0 ? escapeHtml(String(limit)) : 'Unlimited'}</span>
      </div>
    `;
  };

  form?.addEventListener('input', syncSummary);
  form?.addEventListener('change', syncSummary);
  syncSummary();

  qs('[data-js="cp-generate-code"]', root)?.addEventListener('click', () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'WVN';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    if (codeInput) codeInput.value = out;
    syncSummary();
  });

  qs('[data-js="cp-delete-btn"]', root)?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Delete coupon?',
      message: `Remove "${editCode}"? Shoppers won't be able to apply it on Bag & Checkout.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: () => {
        const next = getPromosMap();
        delete next[editCode];
        savePromosMap(next);
        showToast(`Deleted "${editCode}".`);
        setTimeout(() => { window.location.href = 'promos.html'; }, 240);
      },
    });
  });

  form?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const code = (isEdit ? editCode : String(fd.get('code') || '')).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const type = String(fd.get('type') || 'percent');
    const value = Number(fd.get('value') || 0);
    if (!code) { showToast('Enter a valid coupon code.'); codeInput?.focus(); return; }
    if (!value || value <= 0) { showToast('Discount value must be greater than 0.'); qs('#cp-value', root)?.focus(); return; }
    if (type === 'percent' && value > 100) { showToast('Percentage discount cannot exceed 100%.'); qs('#cp-value', root)?.focus(); return; }

    const map = getPromosMap();
    if (!isEdit && map[code]) {
      showToast(`Coupon "${code}" already exists.`);
      codeInput?.focus();
      return;
    }

    const label = String(fd.get('label') || '').trim() || (type === 'percent' ? `${value}% off your order` : `${formatPrice(value)} off your order`);
    const minSubtotal = fd.get('minSubtotal') !== '' ? Number(fd.get('minSubtotal')) : '';
    const expiryDate = String(fd.get('expiryDate') || '').trim();
    const usageLimit = fd.get('usageLimit') !== '' ? Number(fd.get('usageLimit')) : '';
    const active = Boolean(fd.get('active'));

    map[code] = { type, value, label, minSubtotal, expiryDate, usageLimit, active };
    savePromosMap(map);
    showToast(isEdit ? `Saved "${code}".` : `Created coupon "${code}".`);
    setTimeout(() => { window.location.href = 'promos.html'; }, 260);
  });
}

const PAYMENT_METHOD_CATALOG = [
  {
    key: 'bkash',
    name: 'bKash',
    badge: 'bK',
    sub: 'Merchant wallet & tokenized checkout API.',
    requiresApi: true,
    sandboxUrl: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
    liveUrl: 'https://tokenized.pay.bka.sh/v1.2.0-beta',
    credFields: [
      { key: 'appKey', label: 'App Key', placeholder: 'e.g. 4f6o0cjiki2rfm34kfdadl1eqq', required: true },
      { key: 'appSecret', label: 'App Secret', placeholder: 'Enter App Secret', secret: true, required: true },
      { key: 'username', label: 'Username', placeholder: 'e.g. sandboxTokenizedUser02', required: true },
      { key: 'password', label: 'Password', placeholder: 'Enter API password', secret: true, required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta', required: true, isUrl: true },
    ],
  },
  {
    key: 'nagad',
    name: 'Nagad',
    badge: 'NG',
    sub: 'Mobile financial service gateway API.',
    requiresApi: true,
    sandboxUrl: 'https://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs',
    liveUrl: 'https://api.mynagad.com/api/dfs',
    credFields: [
      { key: 'merchantId', label: 'Merchant ID', placeholder: 'Enter Nagad Merchant ID', required: true },
      { key: 'publicKey', label: 'Public Key', placeholder: 'PG Public Key', required: true },
      { key: 'privateKey', label: 'Private Key', placeholder: 'Merchant Private Key', secret: true, required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://sandbox.mynagad.com:10080/...', required: true, isUrl: true },
    ],
  },
  {
    key: 'sslcommerz',
    name: 'SSLCommerz',
    badge: 'SSL',
    sub: 'Bangladesh multi-gateway (cards, MFS, banking).',
    requiresApi: true,
    sandboxUrl: 'https://sandbox.sslcommerz.com',
    liveUrl: 'https://securepay.sslcommerz.com',
    credFields: [
      { key: 'storeId', label: 'Store ID', placeholder: 'Enter SSLCommerz Store ID', required: true },
      { key: 'storePassword', label: 'Store Password', placeholder: 'Enter Store Password', secret: true, required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://sandbox.sslcommerz.com', required: true, isUrl: true },
    ],
  },
  {
    key: 'card',
    name: 'Credit / Debit Card',
    badge: 'CD',
    sub: 'Visa, Mastercard & Amex online card checkout.',
    requiresApi: true,
    sandboxUrl: 'https://api.stripe.com/v1',
    liveUrl: 'https://api.stripe.com/v1',
    credFields: [
      { key: 'publishableKey', label: 'Publishable Key', placeholder: 'pk_test_...', required: true },
      { key: 'secretKey', label: 'Secret Key', placeholder: 'sk_test_...', secret: true, required: true },
      { key: 'webhookSecret', label: 'Webhook Secret (optional)', placeholder: 'whsec_...', secret: true, required: false },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://api.stripe.com/v1', required: true, isUrl: true },
    ],
  },
  {
    key: 'cod',
    name: 'Cash on Delivery (COD)',
    badge: 'COD',
    sub: 'Shoppers pay in cash upon parcel arrival.',
    requiresApi: false,
    credFields: [],
  },
  {
    key: 'bank',
    name: 'Direct Bank Transfer',
    badge: 'BNK',
    sub: 'Manual bank deposit verified before dispatch.',
    requiresApi: false,
    credFields: [],
  },
];

const SHIPPING_METHOD_CATALOG = [
  {
    key: 'standard',
    name: 'Standard Shipping',
    badge: 'STD',
    sub: 'Regular flat-rate parcel delivery.',
    defaultEta: '3–5 business days',
    defaultRate: '8.00',
    requiresApi: false,
    credFields: [],
  },
  {
    key: 'express',
    name: 'Express Shipping',
    badge: 'EXP',
    sub: 'Priority 1–2 day courier delivery.',
    defaultEta: '1–2 business days',
    defaultRate: '18.00',
    requiresApi: false,
    credFields: [],
  },
  {
    key: 'pathao',
    name: 'Pathao Courier',
    badge: 'PTH',
    sub: 'Automated Bangladesh parcel pickup API.',
    defaultEta: '1–3 business days',
    defaultRate: '6.00',
    requiresApi: true,
    sandboxUrl: 'https://courier-api-sandbox.pathao.com',
    liveUrl: 'https://api-hermes.pathao.com',
    credFields: [
      { key: 'clientId', label: 'Client ID', placeholder: 'Enter Pathao Client ID', required: true },
      { key: 'clientSecret', label: 'Client Secret', placeholder: 'Enter Client Secret', secret: true, required: true },
      { key: 'username', label: 'Username / Email', placeholder: 'merchant@domain.com', required: true },
      { key: 'password', label: 'Password', placeholder: 'Enter API password', secret: true, required: true },
      { key: 'storeId', label: 'Store ID', placeholder: 'e.g. 14256', required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://courier-api-sandbox.pathao.com', required: true, isUrl: true },
    ],
  },
  {
    key: 'steadfast',
    name: 'Steadfast Courier',
    badge: 'SF',
    sub: 'Fast nationwide COD courier API.',
    defaultEta: '1–3 business days',
    defaultRate: '5.50',
    requiresApi: true,
    sandboxUrl: 'https://portal.packzy.com/api/v1',
    liveUrl: 'https://portal.packzy.com/api/v1',
    credFields: [
      { key: 'apiKey', label: 'API Key', placeholder: 'Enter Steadfast API Key', required: true },
      { key: 'secretKey', label: 'Secret Key', placeholder: 'Enter Secret Key', secret: true, required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://portal.packzy.com/api/v1', required: true, isUrl: true },
    ],
  },
  {
    key: 'redx',
    name: 'RedX Logistics',
    badge: 'RDX',
    sub: 'API booking & live parcel tracking.',
    defaultEta: '2–4 business days',
    defaultRate: '6.00',
    requiresApi: true,
    sandboxUrl: 'https://sandbox.redx.com.bd/v1.0.0-beta',
    liveUrl: 'https://openapi.redx.com.bd/v1.0.0-beta',
    credFields: [
      { key: 'accessToken', label: 'Access Token', placeholder: 'Enter JWT Access Token', secret: true, required: true },
      { key: 'pickupStoreId', label: 'Pickup Store ID', placeholder: 'e.g. 8810', required: true },
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://sandbox.redx.com.bd/v1.0.0-beta', required: true, isUrl: true },
    ],
  },
  {
    key: 'pickup',
    name: 'Studio Pickup',
    badge: 'PKP',
    sub: 'Free in-store pickup at our studio.',
    defaultEta: 'Ready in 24 hours',
    defaultRate: '0.00',
    requiresApi: false,
    credFields: [],
  },
];

function getConfiguredShippingMethods() {
  const s = getSettings();
  return Array.isArray(s.shippingMethods) ? s.shippingMethods : [];
}

function openAddShippingWizard(editingId = null) {
  const existing = editingId ? getConfiguredShippingMethods().find((m) => m.id === editingId) : null;
  let modal = qs('#admin-shipping-wizard-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'admin-shipping-wizard-modal';
    modal.className = 'admin-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'ship-wiz-title');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="admin-modal__backdrop" data-js="close-ship-wiz"></div>
      <div class="admin-modal__dialog admin-modal__dialog--wizard">
        <div class="admin-drawer__head">
          <div>
            <h2 id="ship-wiz-title" data-js="ship-wiz-title">Add shipping method</h2>
            <p class="admin-card__sub" data-js="ship-wiz-sub">Select a delivery method or courier to configure.</p>
          </div>
          <button type="button" class="btn--icon" data-js="close-ship-wiz" aria-label="Close shipping wizard">
            ${iconSvg('close')}
          </button>
        </div>
        <div class="admin-modal__body" data-js="ship-wiz-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-js="close-ship-wiz"]')) closeShippingWizard();
    });
  }

  const titleEl = qs('[data-js="ship-wiz-title"]', modal);
  const subEl = qs('[data-js="ship-wiz-sub"]', modal);
  const body = qs('[data-js="ship-wiz-body"]', modal);
  if (!body) return;

  const draft = {
    step: existing ? 2 : 1,
    methodKey: existing?.methodKey || '',
    config: existing?.config
      ? { ...existing.config }
      : {
          label: '',
          zone: 'Nationwide',
          eta: '',
          rate: '0.00',
          freeOverThreshold: true,
          environment: 'sandbox',
          instructions: '',
        },
    credentials: existing?.credentials ? { ...existing.credentials } : {},
    enabled: existing ? existing.enabled !== false : true,
  };

  const getCatalog = () => SHIPPING_METHOD_CATALOG.find((m) => m.key === draft.methodKey) || null;

  const ensureDefaultBaseUrl = () => {
    const cat = getCatalog();
    if (!cat?.requiresApi) return;
    const targetUrl = draft.config.environment === 'live' ? cat.liveUrl : cat.sandboxUrl;
    if (!draft.credentials.baseUrl || draft.credentials.baseUrl === cat.sandboxUrl || draft.credentials.baseUrl === cat.liveUrl) {
      draft.credentials.baseUrl = targetUrl;
    }
  };

  const renderStepper = () => {
    const steps = ['Method', 'Zone & Rate', 'API / Details', 'Confirm'];
    return `
      <div class="wiz-stepper" aria-label="Setup steps">
        ${steps
          .map((lbl, idx) => {
            const num = idx + 1;
            const cls = draft.step === num ? 'is-active' : draft.step > num ? 'is-done' : '';
            return `
              <div class="wiz-step ${cls}">
                <span class="wiz-step__dot">${draft.step > num ? iconSvg('check', 'icon--sm') : num}</span>
                <span>${lbl}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderStep = () => {
    const cat = getCatalog();
    if (titleEl) {
      titleEl.textContent = existing
        ? `Configure ${cat?.name || existing.label}`
        : draft.step === 1
          ? 'Add shipping method'
          : draft.step === 2
            ? `${cat?.name || ''} — Zone & rate`
            : draft.step === 3
              ? `${cat?.name || ''} — ${cat?.requiresApi ? 'API credentials' : 'Delivery details'}`
              : `Confirm ${cat?.name || ''}`;
    }
    if (subEl) {
      subEl.textContent =
        draft.step === 1
          ? 'Step 1 of 4 · Choose a shipping method or courier.'
          : draft.step === 2
            ? 'Step 2 of 4 · Set delivery zone, ETA, and flat rate.'
            : draft.step === 3
              ? cat?.requiresApi
                ? 'Step 3 of 4 · Enter courier API credentials and endpoint URL.'
                : 'Step 3 of 4 · Add optional pickup or delivery instructions.'
              : 'Step 4 of 4 · Review details and add to Shipping methods.';
    }

    let contentHtml = '';
    if (draft.step === 1) {
      contentHtml = `
        <div class="wiz-step-panel">
          <div class="pay-method-grid" role="radiogroup" aria-label="Select shipping method">
            ${SHIPPING_METHOD_CATALOG.map((m) => `
              <button type="button" class="pay-method-option ${draft.methodKey === m.key ? 'is-selected' : ''}" data-js="swiz-pick" data-key="${escapeHtml(m.key)}" role="radio" aria-checked="${draft.methodKey === m.key ? 'true' : 'false'}">
                <span class="pay-item-card__badge" aria-hidden="true">${escapeHtml(m.badge)}</span>
                <span>
                  <span class="seo-vis-card__title">${escapeHtml(m.name)}</span>
                  <span class="seo-vis-card__sub">${escapeHtml(m.sub)}</span>
                </span>
              </button>
            `).join('')}
          </div>
          <div class="drawer-sticky-actions" style="margin-block-start:var(--space-5);">
            <button type="button" class="btn btn--secondary" data-js="close-ship-wiz">Cancel</button>
            <button type="button" class="btn btn--primary" data-js="swiz-next" ${draft.methodKey ? '' : 'disabled'}>Next</button>
          </div>
        </div>
      `;
    } else if (draft.step === 2 && cat) {
      contentHtml = `
        <form class="wiz-step-panel" data-js="swiz-form-step2" style="display:flex;flex-direction:column;gap:var(--space-4);">
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="swz-label">Display name</label>
              <input id="swz-label" class="field__input" type="text" name="label" value="${escapeHtml(draft.config.label || cat.name)}" required>
            </div>
            <div class="field">
              <label class="field__label" for="swz-zone">Shipping zone</label>
              <select id="swz-zone" class="field__input field__select" name="zone">
                ${['Nationwide', 'Inside Dhaka', 'Outside Dhaka', 'International', 'Local studio'].map((z) => `<option value="${escapeHtml(z)}" ${draft.config.zone === z ? 'selected' : ''}>${escapeHtml(z)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="swz-eta">Estimated delivery (ETA)</label>
              <input id="swz-eta" class="field__input" type="text" name="eta" value="${escapeHtml(draft.config.eta || cat.defaultEta)}" placeholder="e.g. 2–4 business days" required>
            </div>
            <div class="field">
              <label class="field__label" for="swz-rate">Flat shipping rate ($)</label>
              <input id="swz-rate" class="field__input" type="number" step="0.01" min="0" name="rate" value="${escapeHtml(draft.config.rate ?? cat.defaultRate)}" required>
            </div>
          </div>

          ${
            cat.requiresApi
              ? `<div class="field" style="max-width:260px;">
                  <label class="field__label" for="swz-env">Environment</label>
                  <select id="swz-env" class="field__input field__select" name="environment">
                    <option value="sandbox" ${draft.config.environment !== 'live' ? 'selected' : ''}>Sandbox (Test mode)</option>
                    <option value="live" ${draft.config.environment === 'live' ? 'selected' : ''}>Live (Production)</option>
                  </select>
                </div>`
              : ''
          }

          <label class="checkbox">
            <input type="checkbox" class="checkbox__input" name="freeOverThreshold" ${draft.config.freeOverThreshold ? 'checked' : ''}>
            <span>Qualifies for free shipping threshold</span>
          </label>

          <div class="drawer-sticky-actions">
            ${existing ? `<button type="button" class="btn btn--secondary" data-js="close-ship-wiz">Cancel</button>` : `<button type="button" class="btn btn--secondary" data-js="swiz-back">Back</button>`}
            <button type="submit" class="btn btn--primary">Next</button>
          </div>
        </form>
      `;
    } else if (draft.step === 3 && cat) {
      if (cat.requiresApi) {
        ensureDefaultBaseUrl();
        contentHtml = `
          <form class="wiz-step-panel" data-js="swiz-form-step3" style="display:flex;flex-direction:column;gap:var(--space-4);">
            ${cat.credFields
              .map((cf) => {
                const val = draft.credentials[cf.key] || '';
                const inputId = `swz-cred-${cf.key}`;
                if (cf.secret) {
                  return `
                    <div class="field">
                      <label class="field__label" for="${inputId}">${escapeHtml(cf.label)}</label>
                      <div class="pay-secret-wrap">
                        <input id="${inputId}" class="field__input" type="password" name="${escapeHtml(cf.key)}" value="${escapeHtml(val)}" placeholder="${escapeHtml(cf.placeholder)}" ${cf.required ? 'required' : ''} autocomplete="off">
                        <button type="button" class="pay-secret-toggle" data-js="swiz-toggle-secret" data-target="${inputId}">Show</button>
                      </div>
                    </div>
                  `;
                }
                return `
                  <div class="field">
                    <label class="field__label" for="${inputId}">${escapeHtml(cf.label)}</label>
                    <input id="${inputId}" class="field__input" type="${cf.isUrl ? 'url' : 'text'}" name="${escapeHtml(cf.key)}" value="${escapeHtml(val)}" placeholder="${escapeHtml(cf.placeholder)}" ${cf.required ? 'required' : ''} autocomplete="off">
                  </div>
                `;
              })
              .join('')}
            <div class="drawer-sticky-actions">
              <button type="button" class="btn btn--secondary" data-js="swiz-back">Back</button>
              <button type="submit" class="btn btn--primary">Next</button>
            </div>
          </form>
        `;
      } else {
        contentHtml = `
          <form class="wiz-step-panel" data-js="swiz-form-step3" style="display:flex;flex-direction:column;gap:var(--space-4);">
            <div class="pay-confirm-hero" style="margin-block-end:0;">
              <span class="pay-confirm-hero__icon" aria-hidden="true">${iconSvg('check')}</span>
              <strong>No API credentials required</strong>
              <p class="admin-card__sub">${escapeHtml(cat.name)} works directly without courier API keys.</p>
            </div>
            <div class="field">
              <label class="field__label" for="swz-note">${cat.key === 'pickup' ? 'Pickup location & hours (optional)' : 'Delivery instructions (optional)'}</label>
              <textarea id="swz-note" class="field__input field__input--textarea" style="min-height:84px;" name="instructions" placeholder="${cat.key === 'pickup' ? 'e.g. 42 Mercer Walk · Daily 9 AM – 7 PM' : 'Optional note shown at checkout...'}">${escapeHtml(draft.config.instructions)}</textarea>
            </div>
            <div class="drawer-sticky-actions">
              <button type="button" class="btn btn--secondary" data-js="swiz-back">Back</button>
              <button type="submit" class="btn btn--primary">Next</button>
            </div>
          </form>
        `;
      }
    } else if (draft.step === 4 && cat) {
      const rateNum = Number(draft.config.rate || 0);
      contentHtml = `
        <div class="wiz-step-panel" style="display:flex;flex-direction:column;gap:var(--space-4);">
          <div class="pay-confirm-hero">
            <span class="pay-confirm-hero__icon" aria-hidden="true">${iconSvg('check')}</span>
            <h3 style="font-size:var(--text-lg);">${existing ? `Update ${escapeHtml(draft.config.label || cat.name)}` : `Ready to add ${escapeHtml(draft.config.label || cat.name)}`}</h3>
            <p class="admin-card__sub">Verify your setup below before saving to Shipping methods.</p>
          </div>

          <div class="pay-summary-box">
            <div class="pay-summary-row"><span class="text-muted">Method / Courier</span><span class="pay-summary-row__val">${escapeHtml(cat.name)}</span></div>
            <div class="pay-summary-row"><span class="text-muted">Display name</span><span class="pay-summary-row__val">${escapeHtml(draft.config.label || cat.name)}</span></div>
            <div class="pay-summary-row"><span class="text-muted">Shipping zone</span><span class="pay-summary-row__val">${escapeHtml(draft.config.zone)}</span></div>
            <div class="pay-summary-row"><span class="text-muted">ETA</span><span class="pay-summary-row__val">${escapeHtml(draft.config.eta || cat.defaultEta)}</span></div>
            <div class="pay-summary-row"><span class="text-muted">Flat rate</span><span class="pay-summary-row__val">${rateNum <= 0 ? 'Free' : `$${rateNum.toFixed(2)}`}</span></div>
            ${
              cat.requiresApi
                ? `<div class="pay-summary-row"><span class="text-muted">Environment</span><span class="pay-summary-row__val"><span class="status-pill ${draft.config.environment === 'live' ? 'status-pill--instock' : 'status-pill--low'}">${draft.config.environment === 'live' ? 'Live' : 'Sandbox'}</span></span></div>`
                : ''
            }
            ${
              cat.requiresApi
                ? cat.credFields
                    .filter((cf) => draft.credentials[cf.key])
                    .map((cf) => `<div class="pay-summary-row"><span class="text-muted">${escapeHtml(cf.label)}</span><span class="pay-summary-row__val">${escapeHtml(cf.secret ? maskSecret(draft.credentials[cf.key]) : draft.credentials[cf.key])}</span></div>`)
                    .join('')
                : ''
            }
          </div>

          <label class="checkbox">
            <input type="checkbox" class="checkbox__input" data-js="swiz-enabled" ${draft.enabled ? 'checked' : ''}>
            <span>Enable immediately at checkout</span>
          </label>

          <div class="drawer-sticky-actions">
            <button type="button" class="btn btn--secondary" data-js="swiz-back">Back</button>
            <button type="button" class="btn btn--primary" data-js="swiz-confirm">${existing ? 'Save changes' : `Add ${escapeHtml(cat.name)}`}</button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `${renderStepper()}${contentHtml}`;

    qsa('[data-js="swiz-pick"]', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.methodKey = btn.dataset.key || '';
        const selectedCat = SHIPPING_METHOD_CATALOG.find((m) => m.key === draft.methodKey);
        if (selectedCat) {
          if (!existing) {
            draft.config.label = selectedCat.name;
            draft.config.eta = selectedCat.defaultEta;
            draft.config.rate = selectedCat.defaultRate;
            draft.config.freeOverThreshold = selectedCat.key !== 'express' && selectedCat.key !== 'pickup';
          }
        }
        renderStep();
      });
    });

    qs('[data-js="swiz-next"]', body)?.addEventListener('click', () => {
      if (draft.step === 1 && !draft.methodKey) return showToast('Select a shipping method first.');
      draft.step += 1;
      renderStep();
    });

    qs('[data-js="swiz-back"]', body)?.addEventListener('click', () => {
      if (draft.step > (existing ? 2 : 1)) {
        draft.step -= 1;
        renderStep();
      }
    });

    qs('[data-js="swiz-form-step2"]', body)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      draft.config.label = String(fd.get('label') || cat?.name || '').trim();
      draft.config.zone = String(fd.get('zone') || 'Nationwide');
      draft.config.eta = String(fd.get('eta') || cat?.defaultEta || '').trim();
      draft.config.rate = String(Math.max(0, Number(fd.get('rate') || 0)).toFixed(2));
      draft.config.freeOverThreshold = Boolean(fd.get('freeOverThreshold'));
      if (fd.has('environment')) draft.config.environment = String(fd.get('environment') || 'sandbox');
      ensureDefaultBaseUrl();
      draft.step = 3;
      renderStep();
    });

    qs('[data-js="swiz-form-step3"]', body)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      if (cat?.requiresApi) {
        cat.credFields.forEach((cf) => {
          draft.credentials[cf.key] = String(fd.get(cf.key) || '').trim();
        });
      } else if (fd.has('instructions')) {
        draft.config.instructions = String(fd.get('instructions') || '').trim();
      }
      draft.step = 4;
      renderStep();
    });

    qsa('[data-js="swiz-toggle-secret"]', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = qs(`#${btn.dataset.target}`, body);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Hide' : 'Show';
      });
    });

    qs('[data-js="swiz-enabled"]', body)?.addEventListener('change', (e) => {
      draft.enabled = Boolean(e.target.checked);
    });

    qs('[data-js="swiz-confirm"]', body)?.addEventListener('click', () => {
      const list = getConfiguredShippingMethods().map((item) => ({ ...item }));
      const rateCents = Math.max(0, Math.round(Number(draft.config.rate || 0) * 100));
      const record = {
        id: existing ? existing.id : `sm-${draft.methodKey}-${Date.now()}`,
        methodKey: draft.methodKey,
        name: cat?.name || draft.config.label,
        badge: cat?.badge || 'SHP',
        label: draft.config.label || cat?.name || 'Shipping',
        config: { ...draft.config },
        priceCents: rateCents,
        eta: draft.config.eta || cat?.defaultEta || '',
        freeOverThreshold: Boolean(draft.config.freeOverThreshold),
        credentials: { ...draft.credentials },
        enabled: draft.enabled,
        requiresApi: Boolean(cat?.requiresApi),
        updatedAt: new Date().toISOString(),
      };
      if (existing) {
        const idx = list.findIndex((m) => m.id === existing.id);
        if (idx !== -1) list[idx] = record;
      } else {
        list.push(record);
      }
      patchSettings({ shippingMethods: list });
      closeShippingWizard();
      showToast(existing ? `Updated ${record.label}.` : `${record.label} added to Shipping methods.`);
      renderActiveTab();
    });
  };

  renderStep();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
}

function closeShippingWizard() {
  const modal = qs('#admin-shipping-wizard-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  const anyOtherOpen = qs('.admin-modal.is-open, .admin-drawer.is-open');
  if (!anyOtherOpen) document.body.classList.remove('is-scroll-locked');
}

function getConfiguredPaymentMethods() {
  const s = getSettings();
  return Array.isArray(s.paymentMethods) ? s.paymentMethods : [];
}

function maskSecret(val, keep = 4) {
  const s = String(val || '');
  if (!s) return '—';
  if (s.length <= keep) return '••••';
  return `${'•'.repeat(Math.min(8, s.length - keep))}${s.slice(-keep)}`;
}

function openAddPaymentWizard(editingId = null) {
  const existing = editingId ? getConfiguredPaymentMethods().find((m) => m.id === editingId) : null;
  let modal = qs('#admin-payment-wizard-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'admin-payment-wizard-modal';
    modal.className = 'admin-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'pay-wiz-title');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="admin-modal__backdrop" data-js="close-pay-wiz"></div>
      <div class="admin-modal__dialog admin-modal__dialog--wizard">
        <div class="admin-drawer__head">
          <div>
            <h2 id="pay-wiz-title" data-js="pay-wiz-title">Add payment method</h2>
            <p class="admin-card__sub" data-js="pay-wiz-sub">Select a provider and configure your merchant setup.</p>
          </div>
          <button type="button" class="btn--icon" data-js="close-pay-wiz" aria-label="Close payment wizard">
            ${iconSvg('close')}
          </button>
        </div>
        <div class="admin-modal__body" data-js="pay-wiz-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-js="close-pay-wiz"]')) closePaymentWizard();
    });
  }

  const titleEl = qs('[data-js="pay-wiz-title"]', modal);
  const subEl = qs('[data-js="pay-wiz-sub"]', modal);
  const body = qs('[data-js="pay-wiz-body"]', modal);
  if (!body) return;

  const draft = {
    step: existing ? 2 : 1,
    methodKey: existing?.methodKey || '',
    account: existing?.account
      ? { ...existing.account }
      : {
          label: '',
          merchantAccount: '',
          accountType: 'merchant',
          environment: 'sandbox',
          callbackUrl: '',
          bankName: '',
          branchRouting: '',
          extraFee: '0.00',
          instructions: '',
        },
    credentials: existing?.credentials ? { ...existing.credentials } : {},
    enabled: existing ? existing.enabled !== false : true,
  };

  const getCatalog = () => PAYMENT_METHOD_CATALOG.find((m) => m.key === draft.methodKey) || null;

  const ensureDefaultBaseUrl = () => {
    const cat = getCatalog();
    if (!cat?.requiresApi) return;
    const targetUrl = draft.account.environment === 'live' ? cat.liveUrl : cat.sandboxUrl;
    if (!draft.credentials.baseUrl || draft.credentials.baseUrl === cat.sandboxUrl || draft.credentials.baseUrl === cat.liveUrl) {
      draft.credentials.baseUrl = targetUrl;
    }
  };

  const renderStepper = () => {
    const steps = ['Method', 'Account', 'Credentials', 'Confirm'];
    return `
      <div class="wiz-stepper" aria-label="Setup steps">
        ${steps
          .map((lbl, idx) => {
            const num = idx + 1;
            const cls = draft.step === num ? 'is-active' : draft.step > num ? 'is-done' : '';
            return `
              <div class="wiz-step ${cls}">
                <span class="wiz-step__dot">${draft.step > num ? iconSvg('check', 'icon--sm') : num}</span>
                <span>${lbl}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderStep = () => {
    const cat = getCatalog();
    if (titleEl) {
      titleEl.textContent = existing
        ? `Configure ${cat?.name || existing.label}`
        : draft.step === 1
          ? 'Add payment method'
          : draft.step === 2
            ? `${cat?.name || ''} — Merchant account`
            : draft.step === 3
              ? `${cat?.name || ''} — API credentials`
              : `Confirm ${cat?.name || ''}`;
    }
    if (subEl) {
      subEl.textContent =
        draft.step === 1
          ? 'Step 1 of 4 · Choose the payment provider to connect.'
          : draft.step === 2
            ? 'Step 2 of 4 · Enter your merchant account details.'
            : draft.step === 3
              ? cat?.requiresApi
                ? 'Step 3 of 4 · Enter your API keys and endpoint URL.'
                : 'Step 3 of 4 · Review checkout instructions.'
              : 'Step 4 of 4 · Review details and add to Payment methods.';
    }

    let contentHtml = '';
    if (draft.step === 1) {
      contentHtml = `
        <div class="wiz-step-panel">
          <div class="pay-method-grid" role="radiogroup" aria-label="Select payment method">
            ${PAYMENT_METHOD_CATALOG.map((m) => `
              <button type="button" class="pay-method-option ${draft.methodKey === m.key ? 'is-selected' : ''}" data-js="wiz-pick-method" data-key="${escapeHtml(m.key)}" role="radio" aria-checked="${draft.methodKey === m.key ? 'true' : 'false'}">
                <span class="pay-item-card__badge" aria-hidden="true">${escapeHtml(m.badge)}</span>
                <span>
                  <span class="seo-vis-card__title">${escapeHtml(m.name)}</span>
                  <span class="seo-vis-card__sub">${escapeHtml(m.sub)}</span>
                </span>
              </button>
            `).join('')}
          </div>
          <div class="drawer-sticky-actions" style="margin-block-start:var(--space-5);">
            <button type="button" class="btn btn--secondary" data-js="close-pay-wiz">Cancel</button>
            <button type="button" class="btn btn--primary" data-js="wiz-next" ${draft.methodKey ? '' : 'disabled'}>Next</button>
          </div>
        </div>
      `;
    } else if (draft.step === 2 && cat) {
      const isMobileWallet = cat.key === 'bkash' || cat.key === 'nagad';
      const isBank = cat.key === 'bank';
      const isCod = cat.key === 'cod';
      contentHtml = `
        <form class="wiz-step-panel" data-js="wiz-form-step2" style="display:flex;flex-direction:column;gap:var(--space-4);">
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="wz-label">Display name</label>
              <input id="wz-label" class="field__input" type="text" name="label" value="${escapeHtml(draft.account.label || cat.name)}" required>
            </div>
            ${
              cat.requiresApi
                ? `<div class="field">
                    <label class="field__label" for="wz-env">Environment</label>
                    <select id="wz-env" class="field__input field__select" name="environment">
                      <option value="sandbox" ${draft.account.environment !== 'live' ? 'selected' : ''}>Sandbox (Test mode)</option>
                      <option value="live" ${draft.account.environment === 'live' ? 'selected' : ''}>Live (Production)</option>
                    </select>
                  </div>`
                : `<div class="field">
                    <label class="field__label" for="wz-fee">Extra handling fee ($)</label>
                    <input id="wz-fee" class="field__input" type="number" step="0.01" min="0" name="extraFee" value="${escapeHtml(draft.account.extraFee || '0.00')}">
                  </div>`
            }
          </div>

          ${
            isMobileWallet
              ? `<div class="editor-grid-2">
                  <div class="field">
                    <label class="field__label" for="wz-acct">${escapeHtml(cat.name)} merchant account number</label>
                    <input id="wz-acct" class="field__input" type="text" name="merchantAccount" value="${escapeHtml(draft.account.merchantAccount)}" placeholder="e.g. 01711-000000" required>
                  </div>
                  <div class="field">
                    <label class="field__label" for="wz-atype">Account type</label>
                    <select id="wz-atype" class="field__input field__select" name="accountType">
                      <option value="merchant" ${draft.account.accountType === 'merchant' ? 'selected' : ''}>Merchant account</option>
                      <option value="agent" ${draft.account.accountType === 'agent' ? 'selected' : ''}>Agent account</option>
                      <option value="personal" ${draft.account.accountType === 'personal' ? 'selected' : ''}>Personal account</option>
                    </select>
                  </div>
                </div>`
              : isBank
                ? `<div class="editor-grid-2">
                    <div class="field">
                      <label class="field__label" for="wz-bank">Bank name</label>
                      <input id="wz-bank" class="field__input" type="text" name="bankName" value="${escapeHtml(draft.account.bankName)}" placeholder="e.g. Dutch-Bangla Bank" required>
                    </div>
                    <div class="field">
                      <label class="field__label" for="wz-acct">Account number</label>
                      <input id="wz-acct" class="field__input" type="text" name="merchantAccount" value="${escapeHtml(draft.account.merchantAccount)}" placeholder="e.g. 123.105.004567" required>
                    </div>
                  </div>
                  <div class="field">
                    <label class="field__label" for="wz-branch">Branch &amp; routing number</label>
                    <input id="wz-branch" class="field__input" type="text" name="branchRouting" value="${escapeHtml(draft.account.branchRouting)}" placeholder="e.g. Gulshan Branch · Routing 090261726">
                  </div>`
                : isCod
                  ? `<div class="field">
                      <label class="field__label" for="wz-acct">Account / reference note (optional)</label>
                      <input id="wz-acct" class="field__input" type="text" name="merchantAccount" value="${escapeHtml(draft.account.merchantAccount)}" placeholder="e.g. Cash collected by courier">
                    </div>`
                  : `<div class="field">
                      <label class="field__label" for="wz-acct">Merchant account ID / email</label>
                      <input id="wz-acct" class="field__input" type="text" name="merchantAccount" value="${escapeHtml(draft.account.merchantAccount)}" placeholder="e.g. acct_123456 or merchant@domain.com" required>
                    </div>`
          }

          ${
            cat.requiresApi
              ? `<div class="field">
                  <label class="field__label" for="wz-cb">Callback URL (optional)</label>
                  <input id="wz-cb" class="field__input" type="url" name="callbackUrl" value="${escapeHtml(draft.account.callbackUrl)}" placeholder="https://yourstore.com/api/payment/callback">
                </div>`
              : `<div class="field">
                  <label class="field__label" for="wz-inst">Customer checkout instructions</label>
                  <textarea id="wz-inst" class="field__input field__input--textarea" style="min-height:80px;" name="instructions" placeholder="Shown on checkout and order confirmation...">${escapeHtml(draft.account.instructions)}</textarea>
                </div>`
          }

          <div class="drawer-sticky-actions">
            ${existing ? `<button type="button" class="btn btn--secondary" data-js="close-pay-wiz">Cancel</button>` : `<button type="button" class="btn btn--secondary" data-js="wiz-back">Back</button>`}
            <button type="submit" class="btn btn--primary">Next</button>
          </div>
        </form>
      `;
    } else if (draft.step === 3 && cat) {
      if (cat.requiresApi) {
        ensureDefaultBaseUrl();
        contentHtml = `
          <form class="wiz-step-panel" data-js="wiz-form-step3" style="display:flex;flex-direction:column;gap:var(--space-4);">
            ${cat.credFields
              .map((cf) => {
                const val = draft.credentials[cf.key] || '';
                const inputId = `wz-cred-${cf.key}`;
                if (cf.secret) {
                  return `
                    <div class="field">
                      <label class="field__label" for="${inputId}">${escapeHtml(cf.label)}</label>
                      <div class="pay-secret-wrap">
                        <input id="${inputId}" class="field__input" type="password" name="${escapeHtml(cf.key)}" value="${escapeHtml(val)}" placeholder="${escapeHtml(cf.placeholder)}" ${cf.required ? 'required' : ''} autocomplete="off">
                        <button type="button" class="pay-secret-toggle" data-js="wiz-toggle-secret" data-target="${inputId}">Show</button>
                      </div>
                    </div>
                  `;
                }
                return `
                  <div class="field">
                    <label class="field__label" for="${inputId}">${escapeHtml(cf.label)}</label>
                    <input id="${inputId}" class="field__input" type="${cf.isUrl ? 'url' : 'text'}" name="${escapeHtml(cf.key)}" value="${escapeHtml(val)}" placeholder="${escapeHtml(cf.placeholder)}" ${cf.required ? 'required' : ''} autocomplete="off">
                  </div>
                `;
              })
              .join('')}
            <div class="drawer-sticky-actions">
              <button type="button" class="btn btn--secondary" data-js="wiz-back">Back</button>
              <button type="submit" class="btn btn--primary">Next</button>
            </div>
          </form>
        `;
      } else {
        contentHtml = `
          <form class="wiz-step-panel" data-js="wiz-form-step3" style="display:flex;flex-direction:column;gap:var(--space-4);">
            <div class="pay-confirm-hero" style="margin-block-end:0;">
              <span class="pay-confirm-hero__icon" aria-hidden="true">${iconSvg('check')}</span>
              <strong>No API credentials required</strong>
              <p class="admin-card__sub">${escapeHtml(cat.name)} works manually without gateway API keys.</p>
            </div>
            <div class="field">
              <label class="field__label" for="wz-extra-note">Internal verification note (optional)</label>
              <textarea id="wz-extra-note" class="field__input field__input--textarea" style="min-height:80px;" name="instructions" placeholder="Optional note for staff handling orders...">${escapeHtml(draft.account.instructions)}</textarea>
            </div>
            <div class="drawer-sticky-actions">
              <button type="button" class="btn btn--secondary" data-js="wiz-back">Back</button>
              <button type="submit" class="btn btn--primary">Next</button>
            </div>
          </form>
        `;
      }
    } else if (draft.step === 4 && cat) {
      contentHtml = `
        <div class="wiz-step-panel" style="display:flex;flex-direction:column;gap:var(--space-4);">
          <div class="pay-confirm-hero">
            <span class="pay-confirm-hero__icon" aria-hidden="true">${iconSvg('check')}</span>
            <h3 style="font-size:var(--text-lg);">${existing ? `Update ${escapeHtml(draft.account.label || cat.name)}` : `Ready to add ${escapeHtml(draft.account.label || cat.name)}`}</h3>
            <p class="admin-card__sub">Verify your setup below before saving to Payment methods.</p>
          </div>

          <div class="pay-summary-box">
            <div class="pay-summary-row">
              <span class="text-muted">Payment method</span>
              <span class="pay-summary-row__val">${escapeHtml(cat.name)}</span>
            </div>
            <div class="pay-summary-row">
              <span class="text-muted">Display name</span>
              <span class="pay-summary-row__val">${escapeHtml(draft.account.label || cat.name)}</span>
            </div>
            ${
              cat.requiresApi
                ? `<div class="pay-summary-row">
                    <span class="text-muted">Environment</span>
                    <span class="pay-summary-row__val"><span class="status-pill ${draft.account.environment === 'live' ? 'status-pill--instock' : 'status-pill--low'}">${draft.account.environment === 'live' ? 'Live' : 'Sandbox'}</span></span>
                  </div>`
                : ''
            }
            ${
              draft.account.merchantAccount
                ? `<div class="pay-summary-row">
                    <span class="text-muted">Merchant account</span>
                    <span class="pay-summary-row__val">${escapeHtml(draft.account.merchantAccount)}</span>
                  </div>`
                : ''
            }
            ${
              cat.requiresApi
                ? cat.credFields
                    .filter((cf) => draft.credentials[cf.key])
                    .map((cf) => `
                      <div class="pay-summary-row">
                        <span class="text-muted">${escapeHtml(cf.label)}</span>
                        <span class="pay-summary-row__val">${escapeHtml(cf.secret ? maskSecret(draft.credentials[cf.key]) : draft.credentials[cf.key])}</span>
                      </div>
                    `)
                    .join('')
                : `<div class="pay-summary-row">
                    <span class="text-muted">Extra fee</span>
                    <span class="pay-summary-row__val">$${escapeHtml(Number(draft.account.extraFee || 0).toFixed(2))}</span>
                  </div>`
            }
          </div>

          <label class="checkbox">
            <input type="checkbox" class="checkbox__input" data-js="wiz-enabled" ${draft.enabled ? 'checked' : ''}>
            <span>Enable immediately in Payment methods list</span>
          </label>

          <div class="drawer-sticky-actions">
            <button type="button" class="btn btn--secondary" data-js="wiz-back">Back</button>
            <button type="button" class="btn btn--primary" data-js="wiz-confirm">${existing ? 'Save changes' : `Add ${escapeHtml(cat.name)}`}</button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `${renderStepper()}${contentHtml}`;

    // Bind current step events
    qsa('[data-js="wiz-pick-method"]', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.methodKey = btn.dataset.key || '';
        const selectedCat = PAYMENT_METHOD_CATALOG.find((m) => m.key === draft.methodKey);
        if (selectedCat && !draft.account.label) draft.account.label = selectedCat.name;
        renderStep();
      });
    });

    qs('[data-js="wiz-next"]', body)?.addEventListener('click', () => {
      if (draft.step === 1 && !draft.methodKey) return showToast('Select a payment method first.');
      const selectedCat = getCatalog();
      if (selectedCat && !draft.account.label) draft.account.label = selectedCat.name;
      draft.step += 1;
      renderStep();
    });

    qs('[data-js="wiz-back"]', body)?.addEventListener('click', () => {
      if (draft.step > (existing ? 2 : 1)) {
        draft.step -= 1;
        renderStep();
      }
    });

    qs('[data-js="wiz-form-step2"]', body)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      draft.account.label = String(fd.get('label') || cat?.name || '').trim();
      if (fd.has('environment')) draft.account.environment = String(fd.get('environment') || 'sandbox');
      if (fd.has('merchantAccount')) draft.account.merchantAccount = String(fd.get('merchantAccount') || '').trim();
      if (fd.has('accountType')) draft.account.accountType = String(fd.get('accountType') || 'merchant');
      if (fd.has('callbackUrl')) draft.account.callbackUrl = String(fd.get('callbackUrl') || '').trim();
      if (fd.has('bankName')) draft.account.bankName = String(fd.get('bankName') || '').trim();
      if (fd.has('branchRouting')) draft.account.branchRouting = String(fd.get('branchRouting') || '').trim();
      if (fd.has('extraFee')) draft.account.extraFee = String(fd.get('extraFee') || '0.00');
      if (fd.has('instructions')) draft.account.instructions = String(fd.get('instructions') || '').trim();
      ensureDefaultBaseUrl();
      draft.step = 3;
      renderStep();
    });

    qs('[data-js="wiz-form-step3"]', body)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      if (cat?.requiresApi) {
        cat.credFields.forEach((cf) => {
          draft.credentials[cf.key] = String(fd.get(cf.key) || '').trim();
        });
      } else if (fd.has('instructions')) {
        draft.account.instructions = String(fd.get('instructions') || '').trim();
      }
      draft.step = 4;
      renderStep();
    });

    qsa('[data-js="wiz-toggle-secret"]', body).forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = qs(`#${btn.dataset.target}`, body);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Hide' : 'Show';
      });
    });

    qs('[data-js="wiz-enabled"]', body)?.addEventListener('change', (e) => {
      draft.enabled = Boolean(e.target.checked);
    });

    qs('[data-js="wiz-confirm"]', body)?.addEventListener('click', () => {
      const list = getConfiguredPaymentMethods().map((item) => ({ ...item }));
      const record = {
        id: existing ? existing.id : `pm-${draft.methodKey}-${Date.now()}`,
        methodKey: draft.methodKey,
        name: cat?.name || draft.account.label,
        badge: cat?.badge || 'PAY',
        label: draft.account.label || cat?.name || 'Payment',
        account: { ...draft.account },
        credentials: { ...draft.credentials },
        enabled: draft.enabled,
        requiresApi: Boolean(cat?.requiresApi),
        updatedAt: new Date().toISOString(),
      };
      if (existing) {
        const idx = list.findIndex((m) => m.id === existing.id);
        if (idx !== -1) list[idx] = record;
      } else {
        list.push(record);
      }
      patchSettings({ paymentMethods: list });
      closePaymentWizard();
      showToast(existing ? `Updated ${record.label}.` : `${record.label} added to Payment methods.`);
      renderActiveTab();
    });
  };

  renderStep();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
}

function closePaymentWizard() {
  const modal = qs('#admin-payment-wizard-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  const anyOtherOpen = qs('.admin-modal.is-open, .admin-drawer.is-open');
  if (!anyOtherOpen) document.body.classList.remove('is-scroll-locked');
}

const AUDIENCE_ROLE_OPTIONS = [
  { value: 'anyone', label: 'Anyone (Guests & Customers)' },
  { value: 'registered', label: 'Registered customers' },
  { value: 'verified-owners', label: 'Verified owners (bought this product)' },
  { value: 'verified-buyers', label: 'Verified buyers (any order)' },
  { value: 'repeat-customers', label: 'Repeat / VIP customers' },
  { value: 'admin', label: 'Admin / Staff' },
];

const STOREFRONT_PAGE_OPTIONS = [
  { value: 'index.html', label: 'Home' },
  { value: 'shop.html', label: 'Shop' },
  { value: 'product.html', label: 'Product Detail' },
  { value: 'cart.html', label: 'Cart / Bag' },
  { value: 'checkout.html', label: 'Checkout' },
  { value: 'order-confirmation.html', label: 'Order Confirmation' },
  { value: 'order-failed.html', label: 'Payment Unsuccessful' },
  { value: 'payment-gateway.html', label: 'Payment Gateway' },
  { value: 'track-order.html', label: 'Order Tracking' },
  { value: 'wishlist.html', label: 'Wishlist' },
  { value: 'account.html', label: 'Account' },
  { value: 'login.html', label: 'Login' },
  { value: 'register.html', label: 'Register' },
  { value: 'forgot-password.html', label: 'Forgot Password' },
  { value: 'about.html', label: 'About Us' },
  { value: 'contact.html', label: 'Contact' },
  { value: 'faq.html', label: 'FAQ' },
  { value: 'shipping-returns.html', label: 'Shipping & Returns' },
  { value: 'privacy.html', label: 'Privacy Policy' },
  { value: 'terms.html', label: 'Terms of Service' },
];

function initSearchableSelect(wrapEl, { name, options = [], value = '', placeholder = 'Select a page...' } = {}) {
  if (!wrapEl) return;
  let current = value || '';
  let search = '';

  const render = () => {
    const selectedOpt = options.find((o) => o.value === current);
    const term = search.trim().toLowerCase();
    const filtered = options.filter(
      (o) => !term || o.label.toLowerCase().includes(term) || o.value.toLowerCase().includes(term)
    );
    const wasOpen = wrapEl.classList.contains('is-open');
    const prevFocusSearch =
      document.activeElement?.matches('.ms-search-input') && wrapEl.contains(document.activeElement);

    wrapEl.innerHTML = `
      <input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(current)}">
      <div class="ms-trigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="${wasOpen ? 'true' : 'false'}" data-js="ss-trigger">
        ${
          selectedOpt
            ? `<span style="font-size:var(--text-sm);color:var(--color-ink);font-weight:500;">${escapeHtml(selectedOpt.label)} <span class="text-muted" style="font-weight:400;font-size:var(--text-xs);">(${escapeHtml(selectedOpt.value)})</span></span>`
            : `<span class="ms-trigger__placeholder">${escapeHtml(placeholder)}</span>`
        }
        <span class="ms-trigger__chevron" aria-hidden="true">${iconSvg('chevron-down', 'icon--sm')}</span>
      </div>
      <div class="ms-panel" role="listbox">
        <div class="ms-search-wrap">
          <input type="search" class="ms-search-input" data-js="ss-search" value="${escapeHtml(search)}" placeholder="Search pages..." aria-label="Search pages">
        </div>
        <div class="ms-list">
          ${
            filtered.length
              ? filtered
                  .map(
                    (o) => `
                  <button type="button" class="ms-option ${o.value === current ? 'is-checked' : ''}" data-js="ss-pick" data-val="${escapeHtml(o.value)}" role="option" aria-selected="${o.value === current ? 'true' : 'false'}" style="justify-content:space-between;text-align:start;">
                    <span>${escapeHtml(o.label)} <span class="text-muted" style="font-size:var(--text-xs);">(${escapeHtml(o.value)})</span></span>
                    ${o.value === current ? `<span style="color:var(--color-fern);display:inline-flex;">${iconSvg('check', 'icon--sm')}</span>` : ''}
                  </button>`
                  )
                  .join('')
              : `<p class="ms-empty">No matching pages found.</p>`
          }
        </div>
      </div>
    `;

    if (prevFocusSearch) {
      const inp = qs('[data-js="ss-search"]', wrapEl);
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  };

  render();

  wrapEl.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-js="ss-pick"]');
    if (pick) {
      current = pick.dataset.val || '';
      search = '';
      wrapEl.classList.remove('is-open');
      render();
      return;
    }
    if (e.target.closest('[data-js="ss-trigger"]')) {
      const nextOpen = !wrapEl.classList.contains('is-open');
      qsa('.ms-wrap.is-open').forEach((other) => {
        if (other !== wrapEl) other.classList.remove('is-open');
      });
      wrapEl.classList.toggle('is-open', nextOpen);
      qs('[data-js="ss-trigger"]', wrapEl)?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      if (nextOpen) {
        setTimeout(() => qs('[data-js="ss-search"]', wrapEl)?.focus(), 20);
      }
    }
  });

  wrapEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      wrapEl.classList.remove('is-open');
      qs('[data-js="ss-trigger"]', wrapEl)?.setAttribute('aria-expanded', 'false');
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-js="ss-trigger"]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  wrapEl.addEventListener('input', (e) => {
    if (e.target.matches('[data-js="ss-search"]')) {
      search = e.target.value;
      render();
    }
  });
}

function initSearchableMultiSelect(wrapEl, { options = [], initial = [], placeholder = 'Select options...', onChange = null } = {}) {
  if (!wrapEl) return { getValues: () => [] };
  const selected = new Set(Array.isArray(initial) ? initial.filter((v) => options.some((o) => o.value === v)) : []);
  let search = '';

  const render = () => {
    const chosen = options.filter((o) => selected.has(o.value));
    const term = search.trim().toLowerCase();
    const filtered = options.filter((o) => !term || o.label.toLowerCase().includes(term) || o.value.toLowerCase().includes(term));
    const wasOpen = wrapEl.classList.contains('is-open');
    const prevFocusSearch = document.activeElement?.matches('.ms-search-input') && wrapEl.contains(document.activeElement);

    wrapEl.innerHTML = `
      <div class="ms-trigger" tabindex="0" role="button" aria-haspopup="listbox" aria-expanded="${wasOpen ? 'true' : 'false'}" data-js="ms-trigger">
        ${
          chosen.length
            ? chosen
                .map(
                  (o) => `
                <span class="ms-chip">
                  <span>${escapeHtml(o.label)}</span>
                  <button type="button" class="ms-chip__x" data-js="ms-remove" data-val="${escapeHtml(o.value)}" aria-label="Remove ${escapeHtml(o.label)}">&times;</button>
                </span>`
                )
                .join('')
            : `<span class="ms-trigger__placeholder">${escapeHtml(placeholder)}</span>`
        }
        <span class="ms-trigger__chevron" aria-hidden="true">${iconSvg('chevron-down', 'icon--sm')}</span>
      </div>
      <div class="ms-panel" role="listbox" aria-multiselectable="true">
        <div class="ms-search-wrap">
          <input type="search" class="ms-search-input" data-js="ms-search" value="${escapeHtml(search)}" placeholder="Search..." aria-label="Search options">
        </div>
        <div class="ms-panel__bar">
          <span>${selected.size} selected</span>
          <span class="ms-panel__actions">
            <button type="button" class="ms-panel__link" data-js="ms-select-all">Select all</button>
            <button type="button" class="ms-panel__link" data-js="ms-clear-all">Clear</button>
          </span>
        </div>
        <div class="ms-list">
          ${
            filtered.length
              ? filtered
                  .map(
                    (o) => `
                  <label class="ms-option ${selected.has(o.value) ? 'is-checked' : ''}">
                    <input type="checkbox" value="${escapeHtml(o.value)}" ${selected.has(o.value) ? 'checked' : ''} data-js="ms-check">
                    <span>${escapeHtml(o.label)}</span>
                  </label>`
                  )
                  .join('')
              : `<p class="ms-empty">No matching options found.</p>`
          }
        </div>
      </div>
    `;

    if (prevFocusSearch) {
      const inp = qs('[data-js="ms-search"]', wrapEl);
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  };

  render();

  wrapEl.addEventListener('click', (e) => {
    const remBtn = e.target.closest('[data-js="ms-remove"]');
    if (remBtn) {
      e.stopPropagation();
      selected.delete(remBtn.dataset.val);
      render();
      if (typeof onChange === 'function') onChange(Array.from(selected));
      return;
    }
    if (e.target.closest('[data-js="ms-select-all"]')) {
      options.forEach((o) => selected.add(o.value));
      render();
      if (typeof onChange === 'function') onChange(Array.from(selected));
      return;
    }
    if (e.target.closest('[data-js="ms-clear-all"]')) {
      selected.clear();
      render();
      if (typeof onChange === 'function') onChange(Array.from(selected));
      return;
    }
    if (e.target.closest('[data-js="ms-trigger"]')) {
      const nextOpen = !wrapEl.classList.contains('is-open');
      qsa('.ms-wrap.is-open').forEach((other) => {
        if (other !== wrapEl) other.classList.remove('is-open');
      });
      wrapEl.classList.toggle('is-open', nextOpen);
      qs('[data-js="ms-trigger"]', wrapEl)?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      if (nextOpen) {
        setTimeout(() => qs('[data-js="ms-search"]', wrapEl)?.focus(), 20);
      }
    }
  });

  wrapEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      wrapEl.classList.remove('is-open');
      qs('[data-js="ms-trigger"]', wrapEl)?.setAttribute('aria-expanded', 'false');
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-js="ms-trigger"]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  wrapEl.addEventListener('input', (e) => {
    if (e.target.matches('[data-js="ms-search"]')) {
      search = e.target.value;
      render();
    }
  });

  wrapEl.addEventListener('change', (e) => {
    if (e.target.matches('[data-js="ms-check"]')) {
      if (e.target.checked) selected.add(e.target.value);
      else selected.delete(e.target.value);
      render();
      if (typeof onChange === 'function') onChange(Array.from(selected));
    }
  });

  return {
    getValues: () => Array.from(selected),
  };
}

function renderSwitchRow({ name, label, sub, checked }) {
  const isOn = Boolean(checked);
  return `
    <div class="setting-switch-row">
      <div class="setting-switch-row__text">
        <span class="setting-switch-row__title">${escapeHtml(label)}</span>
        ${sub ? `<span class="setting-switch-row__sub">${escapeHtml(sub)}</span>` : ''}
      </div>
      <span class="pay-switch-wrap ${isOn ? 'is-on' : ''}">
        <span class="pay-switch-label">${isOn ? 'Enabled' : 'Disabled'}</span>
        <input type="checkbox" class="visually-hidden" name="${escapeHtml(name)}" ${isOn ? 'checked' : ''} data-js="switch-input">
        <button type="button" class="pay-switch ${isOn ? 'is-on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${escapeHtml(label)}" data-js="switch-btn"></button>
      </span>
    </div>
  `;
}

function patchSettings(partial) {
  const merged = { ...getSettings(), ...partial };
  saveSettings(merged);
  return merged;
}

function renderSettingsView(root, section = 'general') {
  const s = getSettings();

  if (section === 'products') {
    const p = s.products || {};
    const placeholderImg = p.placeholderImage || '';
    const whoReview = Array.isArray(p.whoCanReview) ? p.whoCanReview : ['registered', 'verified-owners'];
    const whoRate = Array.isArray(p.whoCanRate) ? p.whoCanRate : ['verified-owners'];
    const enableReviews = p.enableReviews !== false;
    const enableRatings = p.enableStarRatings !== false;

    root.innerHTML = `
      <form class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);" data-js="settings-products-form">
        <!-- 1. Catalog & Placeholder Image -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Catalog &amp; placeholder image</h2>
              <p class="admin-card__sub">Control product listing defaults, stock alerts, and fallback product imagery.</p>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="sp-placeholder-input">Placeholder image</label>
            <div class="placeholder-picker">
              <div class="placeholder-picker__thumb" data-js="sp-ph-stage">
                ${
                  placeholderImg
                    ? `<img src="${escapeHtml(assetUrl(placeholderImg))}" alt="Placeholder preview">`
                    : iconSvg('image', 'icon--lg')
                }
              </div>
              <div class="placeholder-picker__controls">
                <input id="sp-placeholder-input" class="field__input" type="text" name="placeholderImage" data-js="sp-ph-input" value="${escapeHtml(placeholderImg)}" placeholder="assets/img/products/... or https://...">
                <div class="cat-media-slot__actions">
                  <button type="button" class="btn btn--secondary btn--sm" data-js="sp-ph-gallery">Choose from gallery</button>
                  <label class="btn btn--secondary btn--sm" style="cursor:pointer;">
                    Upload
                    <input type="file" accept="image/*" class="visually-hidden" data-js="sp-ph-upload">
                  </label>
                  <button type="button" class="btn btn--ghost btn--sm" data-js="sp-ph-clear" ${placeholderImg ? '' : 'hidden'}>Remove</button>
                </div>
              </div>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="sp-per-page">Products per page (Shop)</label>
              <input id="sp-per-page" class="field__input" type="number" min="4" max="60" name="itemsPerPage" value="${escapeHtml(p.itemsPerPage ?? 12)}">
            </div>
            <div class="field">
              <label class="field__label" for="sp-sort">Default sorting</label>
              <select id="sp-sort" class="field__input field__select" name="defaultSort">
                <option value="featured" ${p.defaultSort === 'featured' ? 'selected' : ''}>Featured</option>
                <option value="newest" ${p.defaultSort === 'newest' ? 'selected' : ''}>Newest arrivals</option>
                <option value="price-asc" ${p.defaultSort === 'price-asc' ? 'selected' : ''}>Price: Low to high</option>
                <option value="price-desc" ${p.defaultSort === 'price-desc' ? 'selected' : ''}>Price: High to low</option>
              </select>
            </div>
          </div>

          <div class="field" style="max-width:260px;">
            <label class="field__label" for="sp-low-stock">Low stock threshold</label>
            <input id="sp-low-stock" class="field__input" type="number" min="1" max="100" name="lowStockThreshold" value="${escapeHtml(p.lowStockThreshold ?? 12)}">
          </div>

          ${renderSwitchRow({
            name: 'hideOutOfStock',
            label: 'Hide out-of-stock products',
            sub: 'Temporarily hide items with zero stock across storefront listings.',
            checked: Boolean(p.hideOutOfStock),
          })}
        </section>

        <!-- 2. Measurements -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Measurements</h2>
              <p class="admin-card__sub">Units used for product specifications and shipping weight calculations.</p>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="sp-weight">Weight unit</label>
              <select id="sp-weight" class="field__input field__select" name="weightUnit">
                <option value="kg" ${p.weightUnit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option>
                <option value="g" ${(p.weightUnit || 'g') === 'g' ? 'selected' : ''}>Grams (g)</option>
                <option value="lbs" ${p.weightUnit === 'lbs' ? 'selected' : ''}>Pounds (lbs)</option>
                <option value="oz" ${p.weightUnit === 'oz' ? 'selected' : ''}>Ounces (oz)</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="sp-dim">Dimensions unit</label>
              <select id="sp-dim" class="field__input field__select" name="dimensionsUnit">
                <option value="cm" ${(p.dimensionsUnit || 'cm') === 'cm' ? 'selected' : ''}>Centimeters (cm)</option>
                <option value="m" ${p.dimensionsUnit === 'm' ? 'selected' : ''}>Meters (m)</option>
                <option value="mm" ${p.dimensionsUnit === 'mm' ? 'selected' : ''}>Millimeters (mm)</option>
                <option value="in" ${p.dimensionsUnit === 'in' ? 'selected' : ''}>Inches (in)</option>
                <option value="yd" ${p.dimensionsUnit === 'yd' ? 'selected' : ''}>Yards (yd)</option>
              </select>
            </div>
          </div>
        </section>

        <!-- 3. Reviews -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Reviews</h2>
              <p class="admin-card__sub">Control whether shoppers can post written product reviews and who is eligible.</p>
            </div>
          </div>

          ${renderSwitchRow({
            name: 'enableReviews',
            label: 'Enable product reviews',
            sub: 'Allow customers to submit written reviews on product pages.',
            checked: enableReviews,
          })}

          <div class="field">
            <label class="field__label">Who can leave a review</label>
            <div class="ms-wrap" data-js="ms-who-review"></div>
          </div>

          ${renderSwitchRow({
            name: 'verifiedBadge',
            label: 'Show "Verified buyer" badge',
            sub: 'Highlight approved reviews submitted by verified customers.',
            checked: p.verifiedBadge !== false,
          })}
        </section>

        <!-- 4. Product Ratings -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Product ratings</h2>
              <p class="admin-card__sub">Configure star ratings on reviews and restrict who can rate products.</p>
            </div>
          </div>

          ${renderSwitchRow({
            name: 'enableStarRatings',
            label: 'Enable star rating on reviews',
            sub: 'Display a 1–5 star rating input alongside product review forms.',
            checked: enableRatings,
          })}

          <div class="field">
            <label class="field__label">Who can leave a rating</label>
            <div class="ms-wrap" data-js="ms-who-rate"></div>
          </div>

        </section>

        <!-- Size Guide (Dynamic per store) -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Size guide</h2>
              <p class="admin-card__sub">Configure your own size chart table and/or chart image shown on product pages.</p>
            </div>
          </div>
          <label class="checkbox">
            <input class="checkbox__input" type="checkbox" name="sgEnabled" ${p.sizeGuide?.enabled ? 'checked' : ''}>
            <span>Show size guide button on product pages</span>
          </label>
          <div class="field">
            <label class="field__label">Display type</label>
            <div class="segmented" role="group" aria-label="Size guide type" style="width:fit-content;">
              <button type="button" class="segmented__btn" data-js="sg-mode-btn" data-mode="table" aria-pressed="true">Size chart table</button>
              <button type="button" class="segmented__btn" data-js="sg-mode-btn" data-mode="image" aria-pressed="false">Chart image</button>
            </div>
          </div>
          <div data-js="sg-image-wrap" hidden>
            <div class="field">
              <label class="field__label">Chart image</label>
              <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <div data-js="sg-img-preview" style="width:68px;height:68px;border-radius:12px;border:1px solid var(--color-stone);background:var(--color-paper);display:grid;place-items:center;overflow:hidden;flex-shrink:0;">
                  ${p.sizeGuide?.imageUrl ? `<img src="${escapeHtml(p.sizeGuide.imageUrl)}" alt="Size chart" style="width:100%;height:100%;object-fit:cover;">` : iconSvg('image', 'icon--sm')}
                </div>
                <input id="sg-image" type="hidden" name="sgImageUrl" value="${escapeHtml(p.sizeGuide?.imageUrl || '')}">
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn--secondary btn--sm" data-js="sg-img-pick">Choose from gallery</button>
                  <button type="button" class="btn btn--ghost btn--sm" data-js="sg-img-clear" ${p.sizeGuide?.imageUrl ? '' : 'hidden'}>Remove</button>
                </div>
              </div>
            </div>
          </div>
          <div data-js="sg-table-wrap" style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <label class="field__label" for="sg-note">Description / fit note</label>
              <input id="sg-note" class="field__input" type="text" name="sgNote" value="${escapeHtml(p.sizeGuide?.note || '')}" placeholder="e.g. Body measurements in inches. Relaxed, true-to-size cut.">
            </div>
            <div data-js="settings-sg-builder"></div>
          </div>

          <div class="drawer-sticky-actions">
            <button type="submit" class="btn btn--primary">Save product settings</button>
          </div>
        </section>
      </form>
    `;

    const form = qs('[data-js="settings-products-form"]', root);
    const sgBuilder = mountVisualSizeGuideBuilder(qs('[data-js="settings-sg-builder"]', form), p.sizeGuide || {}, { prefix: 'sg' });
    bindGalleryImageField(
      qs('#sg-image', form),
      qs('[data-js="sg-img-preview"]', form),
      qs('[data-js="sg-img-pick"]', form),
      qs('[data-js="sg-img-clear"]', form),
      'Choose size chart image'
    );
    bindSizeGuideModeSwitch(form, {
      prefix: 'sg',
      initialImage: p.sizeGuide?.imageUrl || '',
      builder: sgBuilder,
      imgInput: qs('#sg-image', form),
      imgPreview: qs('[data-js="sg-img-preview"]', form),
      imgClear: qs('[data-js="sg-img-clear"]', form),
    });
    const phInput = qs('[data-js="sp-ph-input"]', form);
    const phStage = qs('[data-js="sp-ph-stage"]', form);
    const phClear = qs('[data-js="sp-ph-clear"]', form);

    const updatePhStage = (val) => {
      const clean = String(val || '').trim();
      if (phClear) phClear.hidden = !clean;
      if (phStage) {
        phStage.innerHTML = clean
          ? `<img src="${escapeHtml(assetUrl(clean))}" alt="Placeholder preview" onerror="this.style.opacity='0.3'">`
          : iconSvg('image', 'icon--lg');
      }
    };

    phInput?.addEventListener('input', () => updatePhStage(phInput.value));
    phClear?.addEventListener('click', () => {
      if (phInput) phInput.value = '';
      updatePhStage('');
    });

    qs('[data-js="sp-ph-gallery"]', form)?.addEventListener('click', () => {
      const photos = getAllMediaItems().filter((m) => m.type === 'photo');
      openCatalogModal({
        title: 'Choose placeholder image',
        subtitle: 'Select a fallback image from your Gallery.',
        bodyHtml: photos.length
          ? `<div class="cat-gallery-picker">
              ${photos
                .map(
                  (m) => `
                  <button type="button" class="cat-gallery-picker__item" data-js="sp-pick-ph" data-src="${escapeHtml(m.src)}" title="${escapeHtml(m.title)}">
                    <img src="${escapeHtml(assetUrl(m.thumb || m.src))}" alt="${escapeHtml(m.title)}" loading="lazy">
                  </button>`
                )
                .join('')}
            </div>`
          : `<p class="text-muted">No photos available in your Gallery yet.</p>`,
        onMount: (body) => {
          body.addEventListener('click', (ev) => {
            const tile = ev.target.closest('[data-js="sp-pick-ph"]');
            if (!tile) return;
            const val = tile.dataset.src || '';
            if (phInput) phInput.value = val;
            updatePhStage(val);
            closeCatalogModal();
          });
        },
      });
    });

    qs('[data-js="sp-ph-upload"]', form)?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) return showToast('Please select an image file.');
      if (file.size > 1.5 * 1024 * 1024) return showToast('Choose an image under 1.5 MB for local storage persistence.');
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (phInput) phInput.value = dataUrl;
        updatePhStage(dataUrl);
        showToast('Placeholder image loaded.');
      };
      reader.readAsDataURL(file);
    });

    const msReview = initSearchableMultiSelect(qs('[data-js="ms-who-review"]', form), {
      options: AUDIENCE_ROLE_OPTIONS,
      initial: whoReview,
      placeholder: 'Select who can leave a review...',
    });

    const msRate = initSearchableMultiSelect(qs('[data-js="ms-who-rate"]', form), {
      options: AUDIENCE_ROLE_OPTIONS,
      initial: whoRate,
      placeholder: 'Select who can leave a rating...',
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      patchSettings({
        products: {
          placeholderImage: String(fd.get('placeholderImage') || '').trim(),
          itemsPerPage: Math.max(4, Number(fd.get('itemsPerPage')) || 12),
          defaultSort: String(fd.get('defaultSort') || 'featured'),
          lowStockThreshold: Math.max(1, Number(fd.get('lowStockThreshold')) || 12),
          hideOutOfStock: Boolean(fd.get('hideOutOfStock')),
          weightUnit: String(fd.get('weightUnit') || 'g'),
          dimensionsUnit: String(fd.get('dimensionsUnit') || 'cm'),
          enableReviews: Boolean(fd.get('enableReviews')),
          whoCanReview: msReview.getValues(),
          verifiedBadge: Boolean(fd.get('verifiedBadge')),
          enableStarRatings: Boolean(fd.get('enableStarRatings')),
          sizeGuide: {
            enabled: Boolean(fd.get('sgEnabled')),
            title: String(fd.get('sgTitle') || 'Size guide').trim(),
            note: String(fd.get('sgNote') || '').trim(),
            imageUrl: String(fd.get('sgImageUrl') || '').trim(),
            columns: String(fd.get('sgColumns') || '').split(',').map((s) => s.trim()).filter(Boolean),
            rows: String(fd.get('sgRows') || '')
              .split(/\r?\n/)
              .map((line) => line.split(',').map((c) => c.trim()))
              .filter((r) => r.some(Boolean)),
          },
          whoCanRate: msRate.getValues(),
        },
      });
      showToast('Saved product settings.');
    });
    return;
  }

  if (section === 'shipping') {
    const sh = s.shipping || {};
    const configured = getConfiguredShippingMethods();
    root.innerHTML = `
      <div class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);">
        <div class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Shipping methods</h2>
              <p class="admin-card__sub">Connect delivery couriers and flat-rate options available at checkout.</p>
            </div>
            ${
              configured.length
                ? `<button type="button" class="btn btn--primary btn--sm" data-js="open-add-shipping">
                    ${iconSvg('plus', 'icon--sm')}<span>Add shipping method</span>
                  </button>`
                : ''
            }
          </div>

          ${
            configured.length
              ? `<div class="pay-list">
                  ${configured
                    .map((m) => {
                      const isOn = m.enabled !== false;
                      const isLive = m.config?.environment === 'live';
                      const rateText = (Number(m.priceCents) || 0) <= 0 ? 'Free' : `$${((Number(m.priceCents) || 0) / 100).toFixed(2)}`;
                      const subtitle = [m.config?.zone || 'Nationwide', m.eta || m.config?.eta || '', rateText].filter(Boolean).join(' · ');
                      return `
                        <article class="pay-item-card ${isOn ? '' : 'is-disabled'}" data-ship-card-id="${escapeHtml(m.id)}">
                          <div class="pay-item-card__left">
                            <span class="pay-item-card__badge" aria-hidden="true">${escapeHtml(m.badge || 'SHP')}</span>
                            <div class="pay-item-card__meta">
                              <div class="pay-item-card__title-row">
                                <strong>${escapeHtml(m.label || m.name)}</strong>
                                ${
                                  m.requiresApi
                                    ? `<span class="status-pill ${isLive ? 'status-pill--instock' : 'status-pill--low'}">${isLive ? 'Live' : 'Sandbox'}</span>`
                                    : `<span class="status-pill status-pill--shipped">Manual</span>`
                                }
                              </div>
                              <span class="admin-card__sub">${escapeHtml(subtitle)}</span>
                            </div>
                          </div>
                          <div class="pay-item-card__actions">
                            <span class="pay-switch-wrap ${isOn ? 'is-on' : ''}">
                              <span class="pay-switch-label">${isOn ? 'Active' : 'Disabled'}</span>
                              <button type="button" class="pay-switch ${isOn ? 'is-on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${isOn ? 'Disable' : 'Enable'} ${escapeHtml(m.label || m.name)}" data-js="toggle-shipping-method" data-id="${escapeHtml(m.id)}"></button>
                            </span>
                            <button type="button" class="icon-action" data-js="edit-shipping-method" data-id="${escapeHtml(m.id)}" aria-label="Configure ${escapeHtml(m.label || m.name)}">${iconSvg('edit', 'icon--sm')}</button>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-shipping-method" data-id="${escapeHtml(m.id)}" aria-label="Remove ${escapeHtml(m.label || m.name)}">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </article>
                      `;
                    })
                    .join('')}
                </div>`
              : `<div class="pay-empty-state">
                  <span class="pay-empty-state__icon" aria-hidden="true">${iconSvg('package')}</span>
                  <strong style="font-size:var(--text-lg);">No shipping methods added yet</strong>
                  <p class="admin-card__sub" style="max-width:42ch;">Add Standard Shipping, Express, Pathao, Steadfast, RedX, or Studio Pickup to offer delivery options at checkout.</p>
                  <button type="button" class="btn btn--primary" data-js="open-add-shipping" style="margin-block-start:var(--space-1);">
                    ${iconSvg('plus', 'icon--sm')}<span>Add shipping method</span>
                  </button>
                </div>`
          }
        </div>

        <form class="admin-card" data-js="settings-section-form" data-section="shipping">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Global shipping defaults</h2>
              <p class="admin-card__sub">Shared threshold, tracking prefix, and default country.</p>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="ss-free">Free shipping threshold ($)</label>
              <input id="ss-free" class="field__input" type="number" step="0.01" min="0" name="freeShippingDollars" value="${escapeHtml(((s.freeShippingCents ?? 7500) / 100).toFixed(2))}">
            </div>
            <div class="field">
              <label class="field__label" for="ss-prefix">Tracking reference prefix</label>
              <input id="ss-prefix" class="field__input" type="text" name="trackingPrefix" value="${escapeHtml(sh.trackingPrefix || 'WV-')}">
            </div>
          </div>
          <div class="field" style="max-width:340px;">
            <label class="field__label">Default shipping country</label>
            <div class="ms-wrap" data-js="ss-country-select"></div>
          </div>
          <label class="checkbox">
            <input class="checkbox__input" type="checkbox" name="freeShippingBarEnabled" ${sh.freeShippingBarEnabled !== false ? 'checked' : ''}>
            <span>Enable free shipping progress bar on Cart &amp; Mini-bag</span>
          </label>
          <label class="checkbox">
            <input class="checkbox__input" type="checkbox" name="pdpDeliveryBoxEnabled" ${sh.pdpDeliveryBoxEnabled !== false ? 'checked' : ''}>
            <span>Show delivery &amp; returns box on product pages</span>
          </label>
          <div class="field">
            <label class="field__label">Product page delivery &amp; returns box content</label>
            <div class="rte" data-js="ss-pdp-rte"></div>
            <span class="admin-card__sub">Write any delivery, shipping, or returns text. Use the <strong>Icon</strong> toolbar button to insert icons (e.g. <code>{icon:truck}</code>) and <code>{threshold}</code> for the live free shipping threshold.</span>
          </div>
          <div class="drawer-sticky-actions">
            <button type="submit" class="btn btn--primary">Save defaults</button>
          </div>
        </form>
      </div>
    `;
    initRichTextEditor(qs('[data-js="ss-pdp-rte"]', root), {
      name: 'pdpDeliveryHtml',
      value: sh.pdpDeliveryHtml || '',
      placeholder: 'e.g. Free standard shipping on orders over {threshold} · 30-day easy returns',
      enableIcons: true,
    });
    const savedCountry = sh.defaultCountry || 'Bangladesh';
    const countrySet = SHIPPING_COUNTRIES.includes(savedCountry) ? SHIPPING_COUNTRIES : [savedCountry, ...SHIPPING_COUNTRIES];
    initSearchableSelect(qs('[data-js="ss-country-select"]', root), {
      name: 'defaultCountry',
      value: savedCountry,
      placeholder: 'Select a country...',
      options: countrySet.map((c) => ({ value: c, label: c })),
    });
    return;
  }

  if (section === 'payments') {
    const configured = getConfiguredPaymentMethods();
    root.innerHTML = `
      <div class="admin-card settings-card-max">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Payment methods</h2>
            <p class="admin-card__sub">Connect and manage payment gateways available at checkout.</p>
          </div>
          ${
            configured.length
              ? `<button type="button" class="btn btn--primary btn--sm" data-js="open-add-payment">
                  ${iconSvg('plus', 'icon--sm')}<span>Add payment method</span>
                </button>`
              : ''
          }
        </div>

        ${
          configured.length
            ? `<div class="pay-list">
                ${configured
                  .map((m) => {
                    const isLive = m.account?.environment === 'live';
                    const subtitle = m.account?.merchantAccount
                      ? `${m.name} · ${m.account.merchantAccount}`
                      : m.name;
                    const isOn = m.enabled !== false;
                    return `
                      <article class="pay-item-card ${isOn ? '' : 'is-disabled'}" data-pay-card-id="${escapeHtml(m.id)}">
                        <div class="pay-item-card__left">
                          <span class="pay-item-card__badge" aria-hidden="true">${escapeHtml(m.badge || 'PAY')}</span>
                          <div class="pay-item-card__meta">
                            <div class="pay-item-card__title-row">
                              <strong>${escapeHtml(m.label || m.name)}</strong>
                              ${
                                m.requiresApi
                                  ? `<span class="status-pill ${isLive ? 'status-pill--instock' : 'status-pill--low'}">${isLive ? 'Live' : 'Sandbox'}</span>`
                                  : `<span class="status-pill status-pill--shipped">Manual</span>`
                              }
                            </div>
                            <span class="admin-card__sub">${escapeHtml(subtitle)}</span>
                          </div>
                        </div>
                        <div class="pay-item-card__actions">
                          <span class="pay-switch-wrap ${isOn ? 'is-on' : ''}">
                            <span class="pay-switch-label">${isOn ? 'Active' : 'Disabled'}</span>
                            <button type="button" class="pay-switch ${isOn ? 'is-on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${isOn ? 'Disable' : 'Enable'} ${escapeHtml(m.label || m.name)}" data-js="toggle-payment-method" data-id="${escapeHtml(m.id)}"></button>
                          </span>
                          <button type="button" class="icon-action" data-js="edit-payment-method" data-id="${escapeHtml(m.id)}" aria-label="Configure ${escapeHtml(m.label || m.name)}">${iconSvg('edit', 'icon--sm')}</button>
                          <button type="button" class="icon-action icon-action--danger" data-js="delete-payment-method" data-id="${escapeHtml(m.id)}" aria-label="Remove ${escapeHtml(m.label || m.name)}">${iconSvg('trash', 'icon--sm')}</button>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
            : `<div class="pay-empty-state">
                <span class="pay-empty-state__icon" aria-hidden="true">${iconSvg('dollar')}</span>
                <strong style="font-size:var(--text-lg);">No payment methods added yet</strong>
                <p class="admin-card__sub" style="max-width:40ch;">Connect bKash, Nagad, SSLCommerz, Credit / Debit Card, Cash on Delivery, or Bank Transfer to start accepting payments.</p>
                <button type="button" class="btn btn--primary" data-js="open-add-payment" style="margin-block-start:var(--space-1);">
                  ${iconSvg('plus', 'icon--sm')}<span>Add payment method</span>
                </button>
              </div>`
        }
      </div>
    `;
    return;
  }

  if (section === 'accounts') {
    const ac = s.accounts || {};
    root.innerHTML = `
      <form class="admin-card settings-card-max" data-js="settings-section-form" data-section="accounts">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Accounts &amp; privacy</h2>
            <p class="admin-card__sub">Manage guest checkout, registration rules, and data retention.</p>
          </div>
        </div>
        <label class="checkbox">
          <input class="checkbox__input" type="checkbox" name="guestCheckout" ${ac.guestCheckout !== false ? 'checked' : ''}>
          <span>Allow customers to place orders without an account (Guest checkout)</span>
        </label>
        <label class="checkbox">
          <input class="checkbox__input" type="checkbox" name="createAtCheckout" ${ac.createAtCheckout !== false ? 'checked' : ''}>
          <span>Offer &ldquo;Create account&rdquo; option during guest checkout</span>
        </label>
        <label class="checkbox">
          <input class="checkbox__input" type="checkbox" name="loginForReviews" ${ac.loginForReviews ? 'checked' : ''}>
          <span>Require signed-in account to submit product reviews</span>
        </label>
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label">Privacy policy page</label>
            <div class="ms-wrap" data-js="ss-privacy-page"></div>
          </div>
          <div class="field">
            <label class="field__label" for="sa-retention">Retain inactive accounts (days)</label>
            <input id="sa-retention" class="field__input" type="number" min="30" max="3650" name="retentionDays" value="${escapeHtml(ac.retentionDays ?? 365)}">
          </div>
        </div>
        <div class="drawer-sticky-actions">
          <button type="submit" class="btn btn--primary">Save account settings</button>
        </div>
      </form>
    `;
    initSearchableSelect(qs('[data-js="ss-privacy-page"]', root), {
      name: 'privacyPage',
      options: STOREFRONT_PAGE_OPTIONS,
      value: ac.privacyPage || 'privacy.html',
      placeholder: 'Select privacy policy page...',
    });
    return;
  }

  if (section === 'emails') {
    const em = s.emails || {};
    const driver = em.smtpDriver || 'smtp';
    const enc = em.smtpEncryption || 'tls';
    root.innerHTML = `
      <form class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);" data-js="settings-emails-smtp-form">
        <!-- 1. Sender & Notifications -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Email sender &amp; notifications</h2>
              <p class="admin-card__sub">Configure transactional email sender identity and automated alerts.</p>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="se-name">From name</label>
              <input id="se-name" class="field__input" type="text" name="fromName" value="${escapeHtml(em.fromName || 'Wovenly')}">
            </div>
            <div class="field">
              <label class="field__label" for="se-addr">From email</label>
              <input id="se-addr" class="field__input" type="email" name="fromEmail" value="${escapeHtml(em.fromEmail || s.email || 'hello@wovenly.test')}">
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="se-footer">Email footer text</label>
            <textarea id="se-footer" class="field__input field__input--textarea" style="min-height:80px;" name="footerText">${escapeHtml(em.footerText || 'Wovenly — Everyday pieces, made to last.')}</textarea>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-2);">
            <label class="checkbox">
              <input class="checkbox__input" type="checkbox" name="requireEmailVerify" ${em.requireEmailVerify !== false ? 'checked' : ''}>
              <span>Require email verification before customers can access their account</span>
            </label>
            <label class="checkbox">
              <input class="checkbox__input" type="checkbox" name="orderConfirmEmail" ${em.orderConfirmEmail !== false ? 'checked' : ''}>
              <span>Send order confirmation email to customer</span>
            </label>
            <label class="checkbox">
              <input class="checkbox__input" type="checkbox" name="adminAlertEmail" ${em.adminAlertEmail !== false ? 'checked' : ''}>
              <span>Notify store admin on new orders</span>
            </label>
          </div>
        </section>

        <!-- 2. SMTP Server Configuration -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">SMTP mail server</h2>
              <p class="admin-card__sub">Used live by Laravel to send email verification links, order confirmations, and alerts.</p>
            </div>
          </div>
          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="se-driver">Mail driver</label>
              <select id="se-driver" class="field__input field__select" name="smtpDriver">
                <option value="smtp" ${driver === 'smtp' ? 'selected' : ''}>SMTP (live mail)</option>
                <option value="log" ${driver === 'log' ? 'selected' : ''}>Log (local testing)</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="se-port">SMTP port</label>
              <input id="se-port" class="field__input" type="number" name="smtpPort" value="${escapeHtml(String(em.smtpPort ?? 587))}" placeholder="587">
            </div>
            <div class="field">
              <label class="field__label" for="se-enc">Encryption</label>
              <select id="se-enc" class="field__input field__select" name="smtpEncryption">
                <option value="tls" ${enc === 'tls' ? 'selected' : ''}>TLS</option>
                <option value="ssl" ${enc === 'ssl' ? 'selected' : ''}>SSL</option>
                <option value="none" ${enc === 'none' ? 'selected' : ''}>None</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="se-host">SMTP host</label>
            <input id="se-host" class="field__input" type="text" name="smtpHost" value="${escapeHtml(em.smtpHost || '')}" placeholder="e.g. smtp.gmail.com or sandbox.smtp.mailtrap.io">
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="se-user">SMTP username</label>
              <input id="se-user" class="field__input" type="text" name="smtpUsername" value="${escapeHtml(em.smtpUsername || '')}" placeholder="your@email.com or Mailtrap user" autocomplete="off">
            </div>
            <div class="field">
              <label class="field__label" for="se-pass">SMTP password / App password</label>
              <input id="se-pass" class="field__input" type="password" name="smtpPassword" value="${escapeHtml(em.smtpPassword || '')}" placeholder="Enter SMTP or App Password" autocomplete="new-password">
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:var(--space-2);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
            <div class="field" style="flex:1;min-width:220px;margin:0;">
              <label class="field__label" for="se-test-to">Send test email to</label>
              <input id="se-test-to" class="field__input" type="email" placeholder="you@example.com" value="${escapeHtml(s.email || '')}">
            </div>
            <button type="button" class="btn btn--secondary" data-js="se-send-test" style="height:40px;">Send test email</button>
          </div>

          <div class="drawer-sticky-actions">
            <button type="submit" class="btn btn--primary">Save email &amp; SMTP settings</button>
          </div>
        </section>
      </form>
    `;

    qs('[data-js="settings-emails-smtp-form"]', root)?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      patchSettings({
        emails: {
          fromName: String(fd.get('fromName') || 'Wovenly').trim(),
          fromEmail: String(fd.get('fromEmail') || '').trim(),
          footerText: String(fd.get('footerText') || '').trim(),
          requireEmailVerify: Boolean(fd.get('requireEmailVerify')),
          orderConfirmEmail: Boolean(fd.get('orderConfirmEmail')),
          adminAlertEmail: Boolean(fd.get('adminAlertEmail')),
          smtpDriver: String(fd.get('smtpDriver') || 'smtp'),
          smtpHost: String(fd.get('smtpHost') || '').trim(),
          smtpPort: Number(fd.get('smtpPort') || 587),
          smtpEncryption: String(fd.get('smtpEncryption') || 'tls'),
          smtpUsername: String(fd.get('smtpUsername') || '').trim(),
          smtpPassword: String(fd.get('smtpPassword') || ''),
        },
      });
      showToast('Email & SMTP settings saved.');
    });

    qs('[data-js="se-send-test"]', root)?.addEventListener('click', async () => {
      const btn = qs('[data-js="se-send-test"]', root);
      const to = qs('#se-test-to', root)?.value?.trim();
      if (!to) { showToast('Enter a recipient email address first.'); return; }
      const orig = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span>Sending...</span>';
      try {
        const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
        const f = qs('[data-js="settings-emails-smtp-form"]', root);
        const fd = f ? new FormData(f) : null;
        const smtp = fd ? {
          fromName: String(fd.get('fromName') || 'Wovenly').trim(),
          fromEmail: String(fd.get('fromEmail') || '').trim(),
          smtpDriver: String(fd.get('smtpDriver') || 'smtp'),
          smtpHost: String(fd.get('smtpHost') || '').trim(),
          smtpPort: Number(fd.get('smtpPort') || 587),
          smtpEncryption: String(fd.get('smtpEncryption') || 'tls'),
          smtpUsername: String(fd.get('smtpUsername') || '').trim(),
          smtpPassword: String(fd.get('smtpPassword') || ''),
        } : undefined;
        const res = await fetch('/api/v1/emails/test', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
          body: JSON.stringify({ to, smtp }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) showToast(data.message || `Test email sent to ${to}.`);
        else showToast(data.error || 'Could not send test email. Check SMTP credentials.');
      } catch (err) {
        showToast('Network error while sending test email.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
    return;
  }

  if (section === 'integration') {
    const ig = s.integration || {};
    const waOn = ig.whatsappEnabled ?? Boolean(ig.whatsappNumber);
    const msgrOn = ig.messengerEnabled ?? Boolean(ig.messengerUsername);
    root.innerHTML = `
      <form style="display:flex;flex-direction:column;gap:var(--space-5);max-width:780px;" data-js="settings-section-form" data-section="integration">
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">WhatsApp Business ordering</h2>
              <p class="admin-card__sub">Let shoppers send pre-filled product, Bag &amp; Checkout orders directly to your WhatsApp.</p>
            </div>
            <label class="checkbox" style="margin:0;">
              <input class="checkbox__input" type="checkbox" name="whatsappEnabled" ${waOn ? 'checked' : ''}>
              <span>Enabled</span>
            </label>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="si-wa">WhatsApp Business number</label>
              <input id="si-wa" class="field__input" type="text" name="whatsappNumber" value="${escapeHtml(ig.whatsappNumber || '')}" placeholder="e.g. +880 1711-000000">
              <p class="admin-card__sub" style="margin-block-start:var(--space-1);">Include country code. Used by <code>wa.me</code> order &amp; invoice links.</p>
            </div>
            <div class="field">
              <label class="field__label" for="si-wa-pid">Meta Phone Number ID (Laravel API)</label>
              <input id="si-wa-pid" class="field__input" type="text" name="waPhoneNumberId" value="${escapeHtml(ig.waPhoneNumberId || '')}" placeholder="Optional — for Cloud API webhooks">
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="si-wa-tpl">Order message template</label>
            <textarea id="si-wa-tpl" class="field__input" rows="4" name="whatsappTemplate" style="resize:vertical;">${escapeHtml(ig.whatsappTemplate || DEFAULT_WA_TEMPLATE)}</textarea>
            <p class="admin-card__sub" style="margin-block-start:var(--space-1);">Placeholders: <code>{store}</code>, <code>{items}</code>, <code>{subtotal}</code>, <code>{discount}</code>, <code>{total}</code></p>
          </div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Facebook Messenger ordering</h2>
              <p class="admin-card__sub">Route shoppers straight to your Page inbox via <code>m.me</code> with their order summary.</p>
            </div>
            <label class="checkbox" style="margin:0;">
              <input class="checkbox__input" type="checkbox" name="messengerEnabled" ${msgrOn ? 'checked' : ''}>
              <span>Enabled</span>
            </label>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="si-msgr">Facebook Page username</label>
              <input id="si-msgr" class="field__input" type="text" name="messengerUsername" value="${escapeHtml(ig.messengerUsername || '')}" placeholder="e.g. wovenlystudio">
              <p class="admin-card__sub" style="margin-block-start:var(--space-1);">Creates <code>https://m.me/&lt;username&gt;</code> links.</p>
            </div>
            <div class="field">
              <label class="field__label" for="si-msgr-pid">Facebook Page ID (Laravel API)</label>
              <input id="si-msgr-pid" class="field__input" type="text" name="messengerPageId" value="${escapeHtml(ig.messengerPageId || '')}" placeholder="Optional — for Messenger Send API">
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="si-msgr-tpl">Order message template</label>
            <textarea id="si-msgr-tpl" class="field__input" rows="3" name="messengerTemplate" style="resize:vertical;">${escapeHtml(ig.messengerTemplate || DEFAULT_MSGR_TEMPLATE)}</textarea>
          </div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Analytics, webhooks &amp; API</h2>
              <p class="admin-card__sub">Prepared for Laravel dynamic backend integration (Meta Cloud API &amp; order webhooks).</p>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="si-ga">Google Analytics (GA4) ID</label>
              <input id="si-ga" class="field__input" type="text" name="gaId" value="${escapeHtml(ig.gaId || '')}" placeholder="G-XXXXXXXXXX">
            </div>
            <div class="field">
              <label class="field__label" for="si-pixel">Meta / Facebook Pixel ID</label>
              <input id="si-pixel" class="field__input" type="text" name="metaPixelId" value="${escapeHtml(ig.metaPixelId || '')}" placeholder="e.g. 123456789012345">
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="si-webhook">Order webhook URL</label>
              <input id="si-webhook" class="field__input" type="url" name="webhookUrl" value="${escapeHtml(ig.webhookUrl || '')}" placeholder="https://your-laravel-app.com/api/webhooks/orders">
            </div>
            <div class="field">
              <label class="field__label" for="si-vtoken">Meta Webhook verify token</label>
              <input id="si-vtoken" class="field__input" type="text" name="webhookVerifyToken" value="${escapeHtml(ig.webhookVerifyToken || '')}" placeholder="Optional — Meta callback verification">
            </div>
          </div>
          <label class="checkbox">
            <input class="checkbox__input" type="checkbox" name="enableApi" ${ig.enableApi ? 'checked' : ''}>
            <span>Enable REST API access (connect Laravel / ERP / courier apps)</span>
          </label>
          <div class="drawer-sticky-actions">
            <button type="submit" class="btn btn--primary">Save integrations</button>
          </div>
        </section>
      </form>
    `;
    return;
  }

  if (section === 'visibility') {
    const vis = s.visibility || {};
    const mode = vis.mode || 'live';
    root.innerHTML = `
      <form class="admin-card settings-card-max" data-js="settings-section-form" data-section="visibility">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Storefront visibility</h2>
            <p class="admin-card__sub">Control whether shoppers and search engines can access your store.</p>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:var(--space-2);">
          <label class="seo-vis-card ${mode === 'live' ? 'is-selected' : ''}">
            <input type="radio" name="mode" value="live" ${mode === 'live' ? 'checked' : ''}>
            <span>
              <span class="seo-vis-card__title">Live</span>
              <span class="seo-vis-card__sub">Your store is open and visible to all visitors.</span>
            </span>
          </label>
          <label class="seo-vis-card ${mode === 'coming-soon' ? 'is-selected' : ''}">
            <input type="radio" name="mode" value="coming-soon" ${mode === 'coming-soon' ? 'checked' : ''}>
            <span>
              <span class="seo-vis-card__title">Coming soon / Maintenance</span>
              <span class="seo-vis-card__sub">Show a launch notice while updating collections.</span>
            </span>
          </label>
          <label class="seo-vis-card ${mode === 'password' ? 'is-selected' : ''}">
            <input type="radio" name="mode" value="password" ${mode === 'password' ? 'checked' : ''}>
            <span>
              <span class="seo-vis-card__title">Password protected</span>
              <span class="seo-vis-card__sub">Restrict storefront preview to visitors with a passcode.</span>
            </span>
          </label>
        </div>
        <div class="field">
          <label class="field__label" for="sv-msg">Coming soon message</label>
          <input id="sv-msg" class="field__input" type="text" name="noticeMessage" value="${escapeHtml(vis.noticeMessage || 'We are preparing a fresh seasonal drop. Check back soon!')}">
        </div>
        <div class="field">
          <label class="field__label" for="sv-pass">Preview password (optional)</label>
          <input id="sv-pass" class="field__input" type="text" name="previewPassword" value="${escapeHtml(vis.previewPassword || '')}" placeholder="Set passcode for private review">
        </div>
        <label class="checkbox">
          <input class="checkbox__input" type="checkbox" name="allowIndexing" ${vis.allowIndexing !== false ? 'checked' : ''}>
          <span>Allow search engines (Google, Bing) to index storefront pages</span>
        </label>
        <div class="drawer-sticky-actions">
          <button type="submit" class="btn btn--primary">Save visibility</button>
        </div>
      </form>
    `;
    return;
  }

  if (section === 'advanced') {
    const ad = s.advanced || {};
    root.innerHTML = `
      <div class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);">
        <form class="admin-card" data-js="settings-section-form" data-section="advanced">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Page endpoints</h2>
              <p class="admin-card__sub">Configure core storefront route targets for links and redirects.</p>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label">Cart / Bag page</label>
              <div class="ms-wrap" data-js="ss-cart-page"></div>
            </div>
            <div class="field">
              <label class="field__label">Checkout page</label>
              <div class="ms-wrap" data-js="ss-checkout-page"></div>
            </div>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label">Order tracking page</label>
              <div class="ms-wrap" data-js="ss-track-page"></div>
            </div>
            <div class="field">
              <label class="field__label">Terms page</label>
              <div class="ms-wrap" data-js="ss-terms-page"></div>
            </div>
          </div>
          <div class="drawer-sticky-actions">
            <button type="submit" class="btn btn--primary">Save endpoints</button>
          </div>
        </form>

        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Backup &amp; export</h2>
              <p class="admin-card__sub">Download a full JSON snapshot of products, categories, brands, tags, orders, and settings.</p>
            </div>
            <button type="button" class="btn btn--secondary btn--sm" data-js="export-products">${iconSvg('download', 'icon--sm')}<span>Export catalog CSV</span></button>
          </div>
        </section>

        <section class="admin-card danger-zone">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Reset demo data</h2>
              <p class="admin-card__sub">Restore factory catalog products, categories, brands, gallery, promo codes, orders, and all settings.</p>
            </div>
            <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="reset-all-admin">Reset to defaults</button>
          </div>
        </section>
      </div>
    `;
    initSearchableSelect(qs('[data-js="ss-cart-page"]', root), { name: 'cartPage', options: STOREFRONT_PAGE_OPTIONS, value: ad.cartPage || 'cart.html' });
    initSearchableSelect(qs('[data-js="ss-checkout-page"]', root), { name: 'checkoutPage', options: STOREFRONT_PAGE_OPTIONS, value: ad.checkoutPage || 'checkout.html' });
    initSearchableSelect(qs('[data-js="ss-track-page"]', root), { name: 'trackPage', options: STOREFRONT_PAGE_OPTIONS, value: ad.trackPage || 'track-order.html' });
    initSearchableSelect(qs('[data-js="ss-terms-page"]', root), { name: 'termsPage', options: STOREFRONT_PAGE_OPTIONS, value: ad.termsPage || 'terms.html' });
    return;
  }

  if (section === 'tax') {
    const taxCfg = s.tax || {};
    const taxEnabled = taxCfg.enabled !== false;
    const pricesIncTax = Boolean(taxCfg.pricesIncludeTax);
    const rates = Array.isArray(taxCfg.rates) ? taxCfg.rates : [];

    const saveTaxCfg = (nextCfg) => {
      patchSettings({ tax: nextCfg });
      renderSettingsView(root, 'tax');
    };

    const openTaxRateModal = (editId = '') => {
      const existing = editId ? rates.find((r) => r.id === editId) : null;
      openCatalogModal({
        title: existing ? `Edit tax rate` : 'Add tax rate zone',
        subtitle: 'Define a country, division/state, or city-specific tax rate.',
        bodyHtml: `
          <form data-js="tax-rate-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <label class="field__label" for="tx-name">Tax zone name</label>
              <input id="tx-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Bangladesh VAT / Dhaka Local" required>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="tx-country">Country (code or name, * = all)</label>
                <input id="tx-country" class="field__input" type="text" name="country" value="${escapeHtml(existing?.country || 'BD')}" placeholder="BD, US, GB, or *">
              </div>
              <div class="field">
                <label class="field__label" for="tx-state">State / Division (optional)</label>
                <input id="tx-state" class="field__input" type="text" name="state" value="${escapeHtml(existing?.state || '')}" placeholder="e.g. Dhaka, CA">
              </div>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="tx-city">City / Postcode (optional)</label>
                <input id="tx-city" class="field__input" type="text" name="city" value="${escapeHtml(existing?.city || '')}" placeholder="e.g. 1212 or Gulshan">
              </div>
              <div class="editor-grid-2">
                <div class="field">
                  <label class="field__label" for="tx-rate">Rate (%)</label>
                  <input id="tx-rate" class="field__input" type="number" step="0.01" min="0" max="100" name="rate" value="${escapeHtml(String(existing?.rate ?? 7.5))}" required>
                </div>
                <div class="field">
                  <label class="field__label" for="tx-prio">Priority</label>
                  <input id="tx-prio" class="field__input" type="number" min="1" name="priority" value="${escapeHtml(String(existing?.priority ?? 1))}">
                </div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-2);">
              <label class="checkbox">
                <input type="checkbox" class="checkbox__input" name="shipping" ${existing?.shipping !== false ? 'checked' : ''}>
                <span>Apply tax to shipping charges</span>
              </label>
              <label class="checkbox">
                <input type="checkbox" class="checkbox__input" name="compound" ${existing?.compound ? 'checked' : ''}>
                <span>Compound tax (calculated on top of prior taxes)</span>
              </label>
              <label class="checkbox">
                <input type="checkbox" class="checkbox__input" name="enabled" ${existing?.enabled !== false ? 'checked' : ''}>
                <span>Active immediately at Checkout</span>
              </label>
            </div>
            <div class="drawer-sticky-actions">
              <button type="button" class="btn btn--secondary" data-js="close-catalog-modal">Cancel</button>
              <button type="submit" class="btn btn--primary">${existing ? 'Save changes' : 'Add tax rate'}</button>
            </div>
          </form>
        `,
      });

      qs('[data-js="tax-rate-form"]')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const rec = {
          id: existing?.id || `tax-${Date.now()}`,
          name: String(fd.get('name') || '').trim(),
          country: (String(fd.get('country') || '*').trim() || '*').toUpperCase(),
          state: String(fd.get('state') || '').trim(),
          city: String(fd.get('city') || '').trim(),
          rate: Math.max(0, Math.min(100, parseFloat(fd.get('rate')) || 0)),
          priority: Math.max(1, parseInt(fd.get('priority'), 10) || 1),
          shipping: Boolean(fd.get('shipping')),
          compound: Boolean(fd.get('compound')),
          enabled: Boolean(fd.get('enabled')),
        };
        const nextRates = [...rates];
        if (existing) {
          const i = nextRates.findIndex((r) => r.id === existing.id);
          if (i !== -1) nextRates[i] = rec;
        } else {
          nextRates.push(rec);
        }
        nextRates.sort((a, b) => (a.priority || 1) - (b.priority || 1));
        closeCatalogModal();
        showToast(existing ? `Updated "${rec.name}".` : `Added tax rate "${rec.name}".`);
        saveTaxCfg({ ...taxCfg, enabled: taxEnabled, pricesIncludeTax: pricesIncTax, rates: nextRates });
      });
    };

    root.innerHTML = `
      <div class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);">
        <!-- 1. Global Tax Options -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Tax options</h2>
              <p class="admin-card__sub">Enable multi-zone tax calculation and choose whether product prices include tax.</p>
            </div>
            <span class="pay-switch-wrap ${taxEnabled ? 'is-on' : ''}">
              <span class="pay-switch-label">${taxEnabled ? 'Enabled' : 'Disabled'}</span>
              <button type="button" class="pay-switch ${taxEnabled ? 'is-on' : ''}" role="switch" aria-checked="${taxEnabled ? 'true' : 'false'}" aria-label="Enable taxes" data-js="tax-global-toggle"></button>
            </span>
          </div>
          <div class="field" style="max-width:360px;">
            <label class="field__label" for="tx-inc-mode">Prices entered with tax</label>
            <select id="tx-inc-mode" class="field__input field__select" data-js="tax-inc-select">
              <option value="exclusive" ${!pricesIncTax ? 'selected' : ''}>No, I will enter prices exclusive of tax</option>
              <option value="inclusive" ${pricesIncTax ? 'selected' : ''}>Yes, I will enter prices inclusive of tax</option>
            </select>
          </div>
        </section>

        <!-- 2. Zone-wise Tax Rates (same UI as Payment / Shipping methods) -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Tax rate zones</h2>
              <p class="admin-card__sub">Add multiple country, division/state, or city tax rates applied by priority order.</p>
            </div>
            ${rates.length ? `<button type="button" class="btn btn--primary btn--sm" data-js="open-add-tax">${iconSvg('plus', 'icon--sm')}<span>Add tax rate</span></button>` : ''}
          </div>

          ${
            rates.length
              ? `<div class="pay-list">
                  ${rates.map((r) => {
                    const isOn = r.enabled !== false;
                    const badge = r.country === '*' ? 'ALL' : String(r.country || 'TX').slice(0, 3).toUpperCase();
                    const loc = [r.country === '*' ? 'All countries' : r.country, r.state, r.city].filter(Boolean).join(' · ');
                    const meta = [loc, `Priority #${r.priority || 1}`, r.shipping !== false ? 'Shipping taxed' : 'Goods only', r.compound ? 'Compound' : ''].filter(Boolean).join(' · ');
                    return `
                      <article class="pay-item-card ${isOn ? '' : 'is-disabled'}">
                        <div class="pay-item-card__left">
                          <span class="pay-item-card__badge" aria-hidden="true">${escapeHtml(badge)}</span>
                          <div class="pay-item-card__meta">
                            <div class="pay-item-card__title-row">
                              <strong>${escapeHtml(r.name)}</strong>
                              <span class="status-pill status-pill--instock">${escapeHtml(String(r.rate))}%</span>
                            </div>
                            <span class="admin-card__sub">${escapeHtml(meta)}</span>
                          </div>
                        </div>
                        <div class="pay-item-card__actions">
                          <span class="pay-switch-wrap ${isOn ? 'is-on' : ''}">
                            <span class="pay-switch-label">${isOn ? 'Active' : 'Disabled'}</span>
                            <button type="button" class="pay-switch ${isOn ? 'is-on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${isOn ? 'Disable' : 'Enable'} ${escapeHtml(r.name)}" data-js="toggle-tax-rate" data-id="${escapeHtml(r.id)}"></button>
                          </span>
                          <button type="button" class="icon-action" data-js="edit-tax-rate" data-id="${escapeHtml(r.id)}" aria-label="Edit ${escapeHtml(r.name)}">${iconSvg('edit', 'icon--sm')}</button>
                          <button type="button" class="icon-action icon-action--danger" data-js="delete-tax-rate" data-id="${escapeHtml(r.id)}" aria-label="Delete ${escapeHtml(r.name)}">${iconSvg('trash', 'icon--sm')}</button>
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>`
              : `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:var(--space-3);padding:var(--space-6) var(--space-4);border:1px dashed var(--color-stone);border-radius:var(--radius-md);background-color:var(--color-paper);">
                  <p class="admin-card__sub" style="max-width:420px;">No tax rate zones configured yet. Add your first zone (for example, Bangladesh VAT 7.5% or Dhaka Local Tax) to enable automatic zone-wise calculation.</p>
                  <button type="button" class="btn btn--primary btn--sm" data-js="open-add-tax">${iconSvg('plus', 'icon--sm')}<span>Add tax rate</span></button>
                </div>`
          }
        </section>
      </div>
    `;

    qs('[data-js="tax-global-toggle"]', root)?.addEventListener('click', () => {
      showToast(!taxEnabled ? 'Tax calculations enabled.' : 'Tax calculations disabled.');
      saveTaxCfg({ ...taxCfg, enabled: !taxEnabled, pricesIncludeTax: pricesIncTax, rates });
    });

    qs('[data-js="tax-inc-select"]', root)?.addEventListener('change', (ev) => {
      const nextInc = ev.target.value === 'inclusive';
      showToast(nextInc ? 'Prices set to tax-inclusive.' : 'Prices set to tax-exclusive.');
      saveTaxCfg({ ...taxCfg, enabled: taxEnabled, pricesIncludeTax: nextInc, rates });
    });

    qsa('[data-js="open-add-tax"]', root).forEach((btn) => {
      btn.addEventListener('click', () => openTaxRateModal());
    });

    qsa('[data-js="toggle-tax-rate"]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const nextRates = rates.map((r) => (r.id === id ? { ...r, enabled: r.enabled === false } : r));
        saveTaxCfg({ ...taxCfg, enabled: taxEnabled, pricesIncludeTax: pricesIncTax, rates: nextRates });
      });
    });

    qsa('[data-js="edit-tax-rate"]', root).forEach((btn) => {
      btn.addEventListener('click', () => openTaxRateModal(btn.dataset.id));
    });

    qsa('[data-js="delete-tax-rate"]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = rates.find((r) => r.id === btn.dataset.id);
        if (!target) return;
        openConfirmModal({
          title: 'Delete tax rate?',
          message: `Remove "${target.name}" (${target.rate}%)?`,
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: () => {
            showToast(`Removed "${target.name}".`);
            saveTaxCfg({ ...taxCfg, enabled: taxEnabled, pricesIncludeTax: pricesIncTax, rates: rates.filter((r) => r.id !== target.id) });
          },
        });
      });
    });
    return;
  }

  // Default: General settings (Store address, Selling countries, Currency formatting)
  const addrObj = s.addressDetails || {};
  const curObj = s.currency || {};
  const curCode = curObj.code || 'USD';
  const curPos = curObj.position || 'left';
  const curThou = curObj.thousandSep ?? ',';
  const curDec = curObj.decimalSep ?? '.';
  const curDecimals = Number.isInteger(curObj.decimals) ? curObj.decimals : 2;
  const sellMode = s.sellingLocation || 'all';
  const sellCountries = Array.isArray(s.sellingCountries) ? s.sellingCountries.join(', ') : String(s.sellingCountries || '');
  const curMeta = SUPPORTED_CURRENCIES.find((c) => c.code === curCode) || SUPPORTED_CURRENCIES[0];

  const COUNTRY_OPTS = [
    'Bangladesh', 'United States', 'United Kingdom', 'Canada', 'Australia',
    'India', 'Pakistan', 'United Arab Emirates', 'Saudi Arabia', 'Germany',
    'France', 'Netherlands', 'Singapore', 'Malaysia', 'Japan',
  ];

  root.innerHTML = `
    <form class="settings-card-max" style="display:flex;flex-direction:column;gap:var(--space-5);" data-js="settings-form">
      <!-- 1. Store details & contact -->
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">General store settings</h2>
            <p class="admin-card__sub">Changes persist locally and update the live storefront header, footer, bag, and checkout.</p>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="set-announcement">Announcement bar message</label>
          <input id="set-announcement" class="field__input" type="text" name="announcementMessage" value="${escapeHtml(s.announcementMessage)}" required>
        </div>
        <div class="field">
          <label class="field__label" for="set-freeship">Free shipping threshold</label>
          <input id="set-freeship" class="field__input" type="number" step="0.01" min="0" name="freeShippingDollars" value="${escapeHtml((s.freeShippingCents / 100).toFixed(2))}" required>
        </div>
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="set-email">Support email</label>
            <input id="set-email" class="field__input" type="email" name="email" value="${escapeHtml(s.email)}" required>
          </div>
          <div class="field">
            <label class="field__label" for="set-phone">Support phone</label>
            <input id="set-phone" class="field__input" type="text" name="phone" value="${escapeHtml(s.phone)}" required>
          </div>
        </div>
        <label class="checkbox">
          <input class="checkbox__input" type="checkbox" name="autoOpenBag" ${s.autoOpenBag ? 'checked' : ''}>
          <span>Automatically open mini-bag drawer when adding an item</span>
        </label>
      </section>

      <!-- 2. Store address -->
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Store address</h2>
            <p class="admin-card__sub">Used on invoices, order receipts, and shipping origins.</p>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="set-addr1">Address line 1</label>
          <input id="set-addr1" class="field__input" type="text" name="addrLine1" value="${escapeHtml(addrObj.line1 || s.address || '')}" placeholder="Street address, building, house">
        </div>
        <div class="field">
          <label class="field__label" for="set-addr2">Address line 2 (optional)</label>
          <input id="set-addr2" class="field__input" type="text" name="addrLine2" value="${escapeHtml(addrObj.line2 || '')}" placeholder="Apartment, suite, floor">
        </div>
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="set-city">City</label>
            <input id="set-city" class="field__input" type="text" name="addrCity" value="${escapeHtml(addrObj.city || '')}" placeholder="e.g. Dhaka">
          </div>
          <div class="field">
            <label class="field__label" for="set-state">State / Division</label>
            <input id="set-state" class="field__input" type="text" name="addrState" value="${escapeHtml(addrObj.state || '')}" placeholder="e.g. Dhaka Division">
          </div>
        </div>
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="set-postcode">Postcode / ZIP</label>
            <input id="set-postcode" class="field__input" type="text" name="addrPostcode" value="${escapeHtml(addrObj.postcode || '')}" placeholder="e.g. 1212">
          </div>
          <div class="field">
            <label class="field__label" for="set-country">Country / Region</label>
            <select id="set-country" class="field__input field__select" name="addrCountry">
              ${COUNTRY_OPTS.map((c) => `<option value="${escapeHtml(c)}" ${(addrObj.country || 'Bangladesh') === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <!-- 3. Selling location(s) -->
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Selling location(s)</h2>
            <p class="admin-card__sub">Choose which countries shoppers are allowed to buy from.</p>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="set-sell-mode">Selling country mode</label>
          <select id="set-sell-mode" class="field__input field__select" name="sellingLocation" data-js="set-sell-mode">
            <option value="all" ${sellMode === 'all' ? 'selected' : ''}>Sell to all countries</option>
            <option value="specific" ${sellMode === 'specific' ? 'selected' : ''}>Sell to specific countries</option>
          </select>
        </div>
        <div class="field" data-js="set-sell-countries-wrap" ${sellMode === 'specific' ? '' : 'hidden'}>
          <label class="field__label" for="set-sell-countries">Allowed selling countries (comma-separated)</label>
          <input id="set-sell-countries" class="field__input" type="text" name="sellingCountries" value="${escapeHtml(sellCountries)}" placeholder="e.g. Bangladesh, India, United Kingdom">
        </div>
      </section>

      <!-- 4. Currency options -->
      <section class="admin-card">
        <div class="admin-card__head">
          <div>
            <h2 class="admin-card__title">Currency options</h2>
            <p class="admin-card__sub">Controls how prices are formatted across the Storefront, Admin, and Analytics.</p>
          </div>
          <span class="status-pill status-pill--instock" data-js="set-currency-preview">${escapeHtml(formatMoneyCustom(1234.5, { symbol: curMeta.symbol, position: curPos, thousandSep: curThou, decimalSep: curDec, decimals: curDecimals }))}</span>
        </div>
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="set-currency">Currency</label>
            <select id="set-currency" class="field__input field__select" name="currencyCode" data-js="set-currency">
              ${SUPPORTED_CURRENCIES.map((c) => `<option value="${c.code}" ${curCode === c.code ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="set-cur-pos">Currency position</label>
            <select id="set-cur-pos" class="field__input field__select" name="currencyPosition" data-js="set-cur-pos">
              <option value="left" ${curPos === 'left' ? 'selected' : ''}>Left (${escapeHtml(curMeta.symbol)}99.99)</option>
              <option value="right" ${curPos === 'right' ? 'selected' : ''}>Right (99.99${escapeHtml(curMeta.symbol)})</option>
              <option value="left_space" ${curPos === 'left_space' ? 'selected' : ''}>Left with space (${escapeHtml(curMeta.symbol)} 99.99)</option>
              <option value="right_space" ${curPos === 'right_space' ? 'selected' : ''}>Right with space (99.99 ${escapeHtml(curMeta.symbol)})</option>
            </select>
          </div>
        </div>
        <div class="editor-grid-3">
          <div class="field">
            <label class="field__label" for="set-cur-thou">Thousand separator</label>
            <input id="set-cur-thou" class="field__input" type="text" maxlength="2" name="thousandSep" data-js="set-cur-thou" value="${escapeHtml(curThou)}" placeholder=",">
          </div>
          <div class="field">
            <label class="field__label" for="set-cur-dec">Decimal separator</label>
            <input id="set-cur-dec" class="field__input" type="text" maxlength="2" name="decimalSep" data-js="set-cur-dec" value="${escapeHtml(curDec)}" placeholder=".">
          </div>
          <div class="field">
            <label class="field__label" for="set-cur-decimals">Number of decimals</label>
            <input id="set-cur-decimals" class="field__input" type="number" min="0" max="4" step="1" name="currencyDecimals" data-js="set-cur-decimals" value="${escapeHtml(String(curDecimals))}">
          </div>
        </div>
        <div class="drawer-sticky-actions">
          <button type="submit" class="btn btn--primary">Save settings</button>
        </div>
      </section>
    </form>
  `;

  const sellModeSel = qs('[data-js="set-sell-mode"]', root);
  const sellWrap = qs('[data-js="set-sell-countries-wrap"]', root);
  sellModeSel?.addEventListener('change', () => {
    if (sellWrap) sellWrap.hidden = sellModeSel.value !== 'specific';
  });

  const curSel = qs('[data-js="set-currency"]', root);
  const posSel = qs('[data-js="set-cur-pos"]', root);
  const thouInp = qs('[data-js="set-cur-thou"]', root);
  const decInp = qs('[data-js="set-cur-dec"]', root);
  const decNumInp = qs('[data-js="set-cur-decimals"]', root);
  const curPrev = qs('[data-js="set-currency-preview"]', root);

  const syncCurrencyPreview = () => {
    const picked = SUPPORTED_CURRENCIES.find((c) => c.code === curSel?.value) || SUPPORTED_CURRENCIES[0];
    const sample = formatMoneyCustom(1234.5, {
      symbol: picked.symbol,
      position: posSel?.value || 'left',
      thousandSep: thouInp?.value ?? ',',
      decimalSep: decInp?.value ?? '.',
      decimals: Math.max(0, Math.min(4, parseInt(decNumInp?.value, 10) || 0)),
    });
    if (curPrev) curPrev.textContent = sample;
    if (posSel) {
      const sym = picked.symbol;
      const sampleNum = '99.99';
      Array.from(posSel.options).forEach((opt) => {
        if (opt.value === 'left') opt.textContent = `Left (${sym}${sampleNum})`;
        else if (opt.value === 'right') opt.textContent = `Right (${sampleNum}${sym})`;
        else if (opt.value === 'left_space') opt.textContent = `Left with space (${sym} ${sampleNum})`;
        else if (opt.value === 'right_space') opt.textContent = `Right with space (${sampleNum} ${sym})`;
      });
    }
  };
  [curSel, posSel, thouInp, decInp, decNumInp].forEach((el) => {
    el?.addEventListener('input', syncCurrencyPreview);
    el?.addEventListener('change', syncCurrencyPreview);
  });

  qs('[data-js="settings-form"]', root)?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const code = String(fd.get('currencyCode') || 'USD');
    const picked = SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
    const line1 = String(fd.get('addrLine1') || '').trim();
    const line2 = String(fd.get('addrLine2') || '').trim();
    const city = String(fd.get('addrCity') || '').trim();
    const stateVal = String(fd.get('addrState') || '').trim();
    const postcode = String(fd.get('addrPostcode') || '').trim();
    const country = String(fd.get('addrCountry') || 'Bangladesh');
    const composedAddress = [line1, line2, city, stateVal, postcode, country].filter(Boolean).join(', ');

    const sellingLocation = String(fd.get('sellingLocation') || 'all');
    const sellingCountries = String(fd.get('sellingCountries') || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

    const decimalsRaw = parseInt(String(fd.get('currencyDecimals') ?? '2'), 10);
    const decimals = Number.isNaN(decimalsRaw) ? 2 : Math.max(0, Math.min(4, decimalsRaw));

    patchSettings({
      announcementMessage: String(fd.get('announcementMessage') || '').trim(),
      address: composedAddress || s.address,
      addressDetails: { line1, line2, city, state: stateVal, postcode, country },
      sellingLocation,
      sellingCountries,
      currency: {
        code: picked.code,
        symbol: picked.symbol,
        locale: picked.locale,
        position: String(fd.get('currencyPosition') || 'left'),
        thousandSep: String(fd.get('thousandSep') ?? ','),
        decimalSep: String(fd.get('decimalSep') ?? '.'),
        decimals,
      },
      freeShippingCents: Math.max(0, Math.round((parseFloat(fd.get('freeShippingDollars')) || 0) * 100)),
      taxRate: s.taxRate ?? 0.08,
      email: String(fd.get('email') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      autoOpenBag: Boolean(fd.get('autoOpenBag')),
    });
    showToast(`General settings saved (${picked.code}).`);
    renderActiveTab();
  });
}

function renderCreateOrderView(root) {
  const products = getProductsList();
  if (!products.length) {
    root.innerHTML = `<div class="admin-card"><p class="text-muted">Add at least one product before creating an order.</p><a class="btn btn--primary btn--sm" href="products.html">Go to products</a></div>`;
    return;
  }

  let lines = [];
  let shippingMethod = 'standard';
  let appliedPromo = '';
  const defaultOrderId = generateOrderNumber();
  const defaultOrderTime = toLocalDateTimeInput();

  const getProd = (id) => products.find((p) => p.id === id) || products[0];

  const computeTotals = () => {
    const subtotal = lines.reduce((sum, ln) => sum + getProd(ln.productId).price * Math.max(1, ln.qty), 0);
    const promos = getPromosMap();
    const rule = appliedPromo ? promos[appliedPromo] || PROMO_CODES[appliedPromo] : null;
    let discount = 0;
    if (rule && rule.active !== false && subtotal > 0) {
      discount = rule.type === 'percent' ? Math.round(subtotal * (rule.value / 100)) : rule.value;
    }
    const discounted = Math.max(0, subtotal - discount);
    const shipObj = SHIPPING_METHODS.find((m) => m.id === shippingMethod) || SHIPPING_METHODS[0];
    const shipping =
      discounted > 0 ? (shipObj.freeOverThreshold && discounted >= FREE_SHIPPING_CENTS ? 0 : shipObj.priceCents) : 0;
    const tax = Math.round(discounted * TAX_RATE);
    return { subtotal, discount, shipping, tax, total: discounted + shipping + tax };
  };

  const renderLineRows = () => {
    if (!lines.length) {
      return `
        <div class="order-items-empty">
          <p>No items added yet. Search by product name or SKU to add items to this order.</p>
          <button type="button" class="btn btn--secondary btn--sm" data-js="co-add-item">
            ${iconSvg('search', 'icon--sm')}<span>Search &amp; add product</span>
          </button>
        </div>
      `;
    }

    return lines
      .map((ln) => {
        const p = getProd(ln.productId);
        const lineTotal = p.price * Math.max(1, ln.qty);
        return `
          <div class="order-builder-item" data-line-uid="${escapeHtml(ln.uid)}">
            <div class="order-builder-item__product">
              <img class="order-builder-item__thumb" src="${ROOT_BASE}assets/img/products/${escapeHtml(p.images[0] || ALL_IMAGE_STEMS[0])}-480.webp" alt="" width="48" height="60">
              <div class="order-builder-item__info">
                <p class="order-builder-item__name">${escapeHtml(p.name)}</p>
                <p class="order-builder-item__sku">SKU: ${escapeHtml(p.id)}</p>
              </div>
            </div>
            <div class="field">
              <label class="field__label">Color</label>
              <select class="admin-select" data-co-color aria-label="Color for ${escapeHtml(p.name)}">
                ${p.colors.map((c) => `<option value="${escapeHtml(c.key)}" ${c.key === ln.color ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label">Size</label>
              <select class="admin-select" data-co-size aria-label="Size for ${escapeHtml(p.name)}">
                ${p.sizes.map((s) => `<option value="${escapeHtml(s)}" ${s === ln.size ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label">Qty</label>
              <input class="admin-input" type="number" min="1" max="20" value="${ln.qty}" data-co-qty aria-label="Quantity for ${escapeHtml(p.name)}">
            </div>
            <button type="button" class="icon-action icon-action--danger" data-co-remove aria-label="Remove ${escapeHtml(p.name)}">
              ${iconSvg('trash', 'icon--sm')}
            </button>
            <div class="order-builder-item__meta">
              <span>Unit: ${escapeHtml(formatPrice(p.price))}</span>
              <span>Line total: <strong>${escapeHtml(formatPrice(lineTotal))}</strong></span>
            </div>
          </div>
        `;
      })
      .join('');
  };

  let coSummaryTimer = null;

  const renderCoTotalsMarkup = (totals, itemCount, { loading = false } = {}) => {
    const skelSm = '<span class="skeleton skeleton--price" aria-hidden="true"></span>';
    const skelLg = '<span class="skeleton skeleton--price skeleton--price-lg" aria-hidden="true"></span>';
    return `
      <div class="summary-card__row">
        <span class="text-muted">Subtotal (${itemCount} ${itemCount === 1 ? 'item' : 'items'})</span>
        <span class="summary-card__value">${loading ? skelSm : escapeHtml(formatPrice(totals.subtotal))}</span>
      </div>
      ${
        totals.discount > 0
          ? `<div class="summary-card__row">
              <span class="text-muted">Discount (${escapeHtml(appliedPromo)})</span>
              <span class="summary-card__value">${loading ? skelSm : `&minus;${escapeHtml(formatPrice(totals.discount))}`}</span>
            </div>`
          : ''
      }
      <div class="summary-card__row">
        <span class="text-muted">Shipping</span>
        <span class="summary-card__value">${loading ? skelSm : totals.shipping === 0 ? 'Free' : escapeHtml(formatPrice(totals.shipping))}</span>
      </div>
      <div class="summary-card__row">
        <span class="text-muted">Tax</span>
        <span class="summary-card__value">${loading ? skelSm : escapeHtml(formatPrice(totals.tax))}</span>
      </div>
      <div class="summary-card__row summary-card__row--total">
        <span>Total</span>
        <span class="summary-card__value">${loading ? skelLg : escapeHtml(formatPrice(totals.total))}</span>
      </div>
    `;
  };

  const updateSummary = ({ animate = false } = {}) => {
    const card = qs('[data-js="co-summary-card"]', root);
    const wrap = qs('[data-js="co-summary-rows"]', root);
    const submitBtn = qs('[data-js="co-submit-btn"]', root);
    if (!wrap) return;

    const totals = computeTotals();
    const itemCount = lines.reduce((s, l) => s + l.qty, 0);
    clearTimeout(coSummaryTimer);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) {
      card?.classList.remove('is-updating');
      card?.removeAttribute('aria-busy');
      if (submitBtn) submitBtn.disabled = false;
      wrap.innerHTML = renderCoTotalsMarkup(totals, itemCount);
      return;
    }

    card?.classList.add('is-updating');
    card?.setAttribute('aria-busy', 'true');
    if (submitBtn) submitBtn.disabled = true;
    wrap.innerHTML = renderCoTotalsMarkup(totals, itemCount, { loading: true });

    coSummaryTimer = setTimeout(() => {
      const fresh = computeTotals();
      const freshCount = lines.reduce((s, l) => s + l.qty, 0);
      card?.classList.remove('is-updating');
      card?.removeAttribute('aria-busy');
      if (submitBtn) submitBtn.disabled = false;
      wrap.innerHTML = renderCoTotalsMarkup(fresh, freshCount);
    }, 420);
  };

  root.innerHTML = `
    <form class="create-order-layout" data-js="create-order-form">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Customer & Shipping Address -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">1. Customer &amp; shipping address</h2>
              <p class="admin-card__sub">Choose a guest shopper or look up a registered customer to auto-fill their details</p>
            </div>
            <div class="segmented" role="group" aria-label="Customer type">
              <button type="button" class="segmented__btn is-active" data-js="co-cust-mode" data-mode="guest">Guest</button>
              <button type="button" class="segmented__btn" data-js="co-cust-mode" data-mode="registered">Registered customer</button>
            </div>
          </div>

          <div class="customer-lookup-wrap" data-js="co-cust-lookup" hidden>
            <div class="item-picker-search">
              <svg class="icon icon--sm item-picker-search__icon" aria-hidden="true"><use href="${ROOT_BASE}assets/icons/sprite.svg#search"/></svg>
              <input type="search" class="field__input item-picker-search__input" data-js="co-cust-search" placeholder="Search registered customer by name, email, or phone..." autocomplete="off" aria-label="Search registered customer">
              <span class="item-picker-search__spinner" data-js="co-cust-spinner" aria-hidden="true" hidden></span>
            </div>
            <ul class="customer-lookup-results" data-js="co-cust-results"></ul>
          </div>

          <div class="customer-selected-card" data-js="co-cust-selected" hidden></div>

          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="co-name">Full name</label>
              <input id="co-name" class="field__input" type="text" name="name" required placeholder="Nadia Rahman">
            </div>
            <div class="field">
              <label class="field__label" for="co-email">Email</label>
              <input id="co-email" class="field__input" type="email" name="email" required placeholder="customer@example.com">
            </div>
            <div class="field">
              <label class="field__label" for="co-phone">Phone</label>
              <input id="co-phone" class="field__input" type="tel" name="phone" required placeholder="+880 17XX-XXXXXX">
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="co-street">Street address / House &amp; Road</label>
            <input id="co-street" class="field__input" type="text" name="street" required placeholder="House 14, Road 9/A">
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="co-country">Country</label>
              <select id="co-country" class="field__input field__select" name="country" required></select>
            </div>
            <div class="field" data-js="co-division-wrap">
              <label class="field__label" for="co-division">Division</label>
              <select id="co-division" class="field__input field__select" name="division" required></select>
            </div>
          </div>

          <div class="co-address-group" data-js="co-bd-fields">
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="co-district">District</label>
                <select id="co-district" class="field__input field__select" name="area" required></select>
              </div>
              <div class="field">
                <label class="field__label" for="co-city">City / Area (Upazila / Thana)</label>
                <select id="co-city" class="field__input field__select" name="city" required></select>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="co-postal">Postal code</label>
              <select id="co-postal" class="field__input field__select" name="postal" required></select>
            </div>
          </div>

          <div class="co-address-group" data-js="co-intl-fields" hidden>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="co-intl-city">City</label>
                <input id="co-intl-city" class="field__input" type="text" name="city" disabled required>
              </div>
              <div class="field">
                <label class="field__label" for="co-intl-area">State / Province</label>
                <input id="co-intl-area" class="field__input" type="text" name="area" disabled required>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="co-intl-postal">Postal code</label>
              <input id="co-intl-postal" class="field__input" type="text" name="postal" disabled required>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="co-note">Order note (optional)</label>
            <textarea id="co-note" class="field__input field__input--textarea" style="min-height:80px;" name="note" maxlength="250" placeholder="Delivery instructions, landmark, or gift note..."></textarea>
          </div>
        </section>

        <!-- 2. Items -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">2. Order items</h2>
              <p class="admin-card__sub">Select products, variants, and quantities for this order</p>
            </div>
            <button type="button" class="btn btn--secondary btn--sm" data-js="co-add-item">
              ${iconSvg('plus', 'icon--sm')}<span>Add item</span>
            </button>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);" data-js="co-items-wrap">
            ${renderLineRows()}
          </div>
        </section>

        <!-- 3. Order Info, Fulfillment & Payment -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">3. Order details, shipping &amp; payment</h2>
              <p class="admin-card__sub">Customize order number, timestamp, channel, courier tracking, and payment status</p>
            </div>
          </div>

          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="co-order-id">Order number</label>
              <div class="locked-field">
                <input id="co-order-id" class="field__input locked-field__input" type="text" name="orderId" value="${escapeHtml(defaultOrderId)}" readonly aria-readonly="true">
                <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="co-order-time">Order date &amp; time</label>
              <input id="co-order-time" class="field__input" type="datetime-local" name="orderTime" value="${escapeHtml(defaultOrderTime)}" required>
            </div>
            <div class="field">
              <label class="field__label" for="co-channel">Order source</label>
              <select id="co-channel" class="field__input field__select" name="channel">
                <option value="Phone">Phone</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Facebook / Messenger">Facebook / Messenger</option>
                <option value="Instagram">Instagram</option>
                <option value="Walk-in studio">Walk-in studio</option>
                <option value="Website">Website</option>
              </select>
            </div>
          </div>

          <div class="editor-grid-3">
            <div class="field">
              <label class="field__label" for="co-shipping">Shipping method</label>
              <select id="co-shipping" class="field__input field__select" name="shippingMethod">
                ${SHIPPING_METHODS.map((m) => `<option value="${m.id}">${escapeHtml(m.label)} (${m.priceCents ? formatPrice(m.priceCents) : 'Free'})</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="co-payment">Payment method</label>
              <select id="co-payment" class="field__input field__select" name="payment">
                <option value="cod">Cash on delivery</option>
                <option value="card">Credit or debit card</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="co-pay-status">Payment status</label>
              <select id="co-pay-status" class="field__input field__select" name="paymentStatus">
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="co-status">Fulfillment status</label>
              <select id="co-status" class="field__input field__select" name="status">
                ${ORDER_STATUSES.map((st) => `<option value="${st}">${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="co-tracking">Courier / tracking ref (optional)</label>
              <input id="co-tracking" class="field__input" type="text" name="trackingRef" placeholder="e.g. STDF-88412 or Pathao ID">
            </div>
          </div>
        </section>
      </div>

      <!-- Sticky Summary -->
      <aside class="create-order-summary-wrap" aria-label="Order summary">
        <div class="admin-card summary-card" data-js="co-summary-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">Order summary</h2>
              <p class="admin-card__sub" style="font-variant-numeric:tabular-nums;" data-js="co-summary-meta">${escapeHtml(defaultOrderId)} &middot; ${escapeHtml(formatDateTime(new Date().toISOString()))}</p>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="co-promo">Promo code (optional)</label>
            <div class="promo-inline">
              <input id="co-promo" class="field__input" type="text" placeholder="e.g. WELCOME10" style="text-transform:uppercase;">
              <button type="button" class="btn btn--secondary btn--sm" data-js="co-apply-promo">Apply</button>
            </div>
            <p class="admin-card__sub" data-js="co-promo-msg" aria-live="polite"></p>
          </div>

          <div class="summary-card__rows" data-js="co-summary-rows" aria-live="polite"></div>

          <div class="form-actions__row" style="margin-block-start:var(--space-2);">
            <button type="submit" class="form-actions__btn form-actions__btn--primary" data-js="co-submit-btn">Create order</button>
            <a class="form-actions__btn form-actions__btn--secondary" href="orders.html">Cancel</a>
          </div>
        </div>
      </aside>
    </form>
  `;

  updateSummary();

  const applyAddressSelector = (initial = { country: 'Bangladesh' }) => {
    initBangladeshAddressSelector({
      countryEl: qs('#co-country', root),
      divisionWrap: qs('[data-js="co-division-wrap"]', root),
      divisionEl: qs('#co-division', root),
      districtEl: qs('#co-district', root),
      cityEl: qs('#co-city', root),
      postalEl: qs('#co-postal', root),
      intlCityEl: qs('#co-intl-city', root),
      intlDistrictEl: qs('#co-intl-area', root),
      intlPostalEl: qs('#co-intl-postal', root),
      bdFieldsWrap: qs('[data-js="co-bd-fields"]', root),
      intlFieldsWrap: qs('[data-js="co-intl-fields"]', root),
      initial,
    });
  };

  applyAddressSelector({ country: 'Bangladesh' });

  // Guest / Registered customer toggle & AJAX lookup
  const allCustomers = getCustomersList().filter((c) => c.email && c.email !== '—');
  let customerMode = 'guest';
  let selectedRegistered = null;
  let custSearchTimer = null;

  const lookupWrap = qs('[data-js="co-cust-lookup"]', root);
  const custSearchInput = qs('[data-js="co-cust-search"]', root);
  const custSpinner = qs('[data-js="co-cust-spinner"]', root);
  const custResults = qs('[data-js="co-cust-results"]', root);
  const custSelectedCard = qs('[data-js="co-cust-selected"]', root);

  const renderCustomerResults = (term = '') => {
    if (!custResults) return;
    const q = term.trim().toLowerCase();
    const matches = q
      ? allCustomers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        )
      : allCustomers.slice(0, 6);

    if (!matches.length) {
      custResults.innerHTML = `<li class="admin-card__sub" style="padding:var(--space-2);">No registered customer found for "${escapeHtml(term.trim())}".</li>`;
      return;
    }

    custResults.innerHTML = matches
      .map(
        (c) => `
          <li>
            <button type="button" class="customer-lookup-item" data-js="co-pick-customer" data-email="${escapeHtml(c.email)}">
              <div class="customer-lookup-item__main">
                <p class="customer-lookup-item__name">${escapeHtml(c.name)}</p>
                <p class="customer-lookup-item__meta">${escapeHtml(c.email)} &middot; ${escapeHtml(c.phone !== '—' ? c.phone : c.location)}</p>
              </div>
              <span class="status-pill status-pill--active">${c.orders.length} order${c.orders.length === 1 ? '' : 's'}</span>
            </button>
          </li>
        `
      )
      .join('');
  };

  const setCustomerMode = (mode) => {
    customerMode = mode;
    qsa('[data-js="co-cust-mode"]', root).forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
    if (mode === 'registered') {
      if (lookupWrap) lookupWrap.hidden = Boolean(selectedRegistered);
      if (custSelectedCard) custSelectedCard.hidden = !selectedRegistered;
      if (!selectedRegistered) {
        renderCustomerResults(custSearchInput?.value || '');
        requestAnimationFrame(() => custSearchInput?.focus());
      }
    } else {
      selectedRegistered = null;
      if (lookupWrap) lookupWrap.hidden = true;
      if (custSelectedCard) custSelectedCard.hidden = true;
    }
  };

  const selectRegisteredCustomer = (c) => {
    selectedRegistered = c;
    const addr = c.savedAddress || {};
    const nameEl = qs('#co-name', root);
    const emailEl = qs('#co-email', root);
    const phoneEl = qs('#co-phone', root);
    const streetEl = qs('#co-street', root);
    if (nameEl) nameEl.value = c.name || '';
    if (emailEl) emailEl.value = c.email !== '—' ? c.email : '';
    if (phoneEl) phoneEl.value = c.phone !== '—' ? c.phone : '';
    if (streetEl) streetEl.value = addr.line1 || '';

    const country = addr.country || 'Bangladesh';
    const intlCity = qs('#co-intl-city', root);
    const intlArea = qs('#co-intl-area', root);
    const intlPostal = qs('#co-intl-postal', root);
    if (country !== 'Bangladesh') {
      if (intlCity) intlCity.value = addr.city || '';
      if (intlArea) intlArea.value = addr.area || '';
      if (intlPostal) intlPostal.value = addr.postal || '';
    }
    applyAddressSelector({
      country,
      division: addr.division || '',
      area: addr.area || '',
      city: addr.city || '',
      postal: addr.postal || '',
    });

    if (custSelectedCard) {
      custSelectedCard.innerHTML = `
        <div class="customer-selected-card__info">
          <div class="customer-selected-card__head">
            <span class="status-pill status-pill--active">Registered customer</span>
            <strong>${escapeHtml(c.name)}</strong>
          </div>
          <span>${escapeHtml(c.email)} &middot; ${c.orders.length} order${c.orders.length === 1 ? '' : 's'} &middot; ${escapeHtml(formatPrice(c.totalSpent))} spent</span>
        </div>
        <button type="button" class="btn btn--secondary btn--sm" data-js="co-change-customer">Change</button>
      `;
      custSelectedCard.hidden = false;
    }
    if (lookupWrap) lookupWrap.hidden = true;
    showToast(`Loaded "${c.name}" and auto-filled saved address.`);
  };

  root.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-js="co-cust-mode"]');
    if (modeBtn) {
      setCustomerMode(modeBtn.dataset.mode);
      return;
    }
    const pickCust = e.target.closest('[data-js="co-pick-customer"]');
    if (pickCust) {
      const match = allCustomers.find((c) => c.email === pickCust.dataset.email);
      if (match) selectRegisteredCustomer(match);
      return;
    }
    if (e.target.closest('[data-js="co-change-customer"]')) {
      selectedRegistered = null;
      if (custSelectedCard) custSelectedCard.hidden = true;
      if (lookupWrap) lookupWrap.hidden = false;
      renderCustomerResults(custSearchInput?.value || '');
      requestAnimationFrame(() => custSearchInput?.focus());
    }
  });

  if (custSearchInput) {
    custSearchInput.addEventListener('input', (e) => {
      const val = e.target.value;
      clearTimeout(custSearchTimer);
      if (custSpinner) custSpinner.hidden = false;
      custSearchTimer = setTimeout(() => {
        renderCustomerResults(val);
        if (custSpinner) custSpinner.hidden = true;
      }, 180);
    });
  }

  const itemsWrap = qs('[data-js="co-items-wrap"]', root);

  const refreshItems = () => {
    if (itemsWrap) itemsWrap.innerHTML = renderLineRows();
    updateSummary({ animate: true });
  };

  const pickerModal = qs('[data-js="item-picker-modal"]');
  const pickerInput = qs('[data-js="item-picker-input"]');
  const pickerResults = qs('[data-js="item-picker-results"]');
  const pickerCount = qs('[data-js="item-picker-count"]');
  const pickerSpinner = qs('[data-js="item-picker-spinner"]');
  let searchTimer = null;

  const renderPickerResults = (term = '') => {
    if (!pickerResults) return;
    const clean = term.trim().toLowerCase();
    const matches = clean
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(clean) ||
            p.id.toLowerCase().includes(clean) ||
            p.category.toLowerCase().includes(clean)
        )
      : products.slice(0, 12);

    if (pickerCount) {
      pickerCount.textContent = clean
        ? `${matches.length} ${matches.length === 1 ? 'product' : 'products'} found for "${term.trim()}"`
        : `Showing ${matches.length} of ${products.length} catalog products`;
    }

    if (!matches.length) {
      pickerResults.innerHTML = `<li class="item-picker-empty">No products match "${escapeHtml(term.trim())}". Try a different name or SKU.</li>`;
      return;
    }

    pickerResults.innerHTML = matches
      .map(
        (p) => `
          <li class="item-picker-row">
            <img class="item-picker-row__thumb" src="${ROOT_BASE}assets/img/products/${escapeHtml(p.images[0] || ALL_IMAGE_STEMS[0])}-480.webp" alt="" width="48" height="60" loading="lazy">
            <div class="item-picker-row__info">
              <p class="item-picker-row__title">${escapeHtml(p.name)}</p>
              <p class="item-picker-row__meta">SKU: ${escapeHtml(p.id)} &middot; <strong>${escapeHtml(formatPrice(p.price))}</strong></p>
            </div>
            <button type="button" class="btn btn--secondary btn--sm" data-js="picker-add-product" data-product-id="${escapeHtml(p.id)}">
              ${iconSvg('plus', 'icon--sm')}<span>Add</span>
            </button>
          </li>
        `
      )
      .join('');
  };

  const openItemPicker = () => {
    if (!pickerModal) return;
    if (pickerInput) pickerInput.value = '';
    renderPickerResults('');
    pickerModal.classList.add('is-open');
    pickerModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-scroll-locked');
    requestAnimationFrame(() => pickerInput?.focus());
  };

  const closeItemPicker = () => {
    if (!pickerModal) return;
    pickerModal.classList.remove('is-open');
    pickerModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-scroll-locked');
  };

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="co-add-item"]')) {
      openItemPicker();
    }
  });

  if (pickerModal) {
    pickerModal.onclick = (e) => {
      if (e.target.closest('[data-js="close-item-picker"]')) {
        closeItemPicker();
        return;
      }
      const addBtn = e.target.closest('[data-js="picker-add-product"]');
      if (!addBtn) return;
      const p = getProd(addBtn.dataset.productId);
      if (!p) return;
      lines.push({
        uid: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: p.id,
        color: p.colors[0]?.key || 'default',
        size: p.sizes[0] || 'One size',
        qty: 1,
      });
      refreshItems();
      addBtn.classList.remove('btn--secondary');
      addBtn.classList.add('btn--primary');
      addBtn.innerHTML = `${iconSvg('check', 'icon--sm')}<span>Added</span>`;
      showToast(`Added "${p.name}". Select color, size & qty below.`);
      setTimeout(() => {
        addBtn.classList.remove('btn--primary');
        addBtn.classList.add('btn--secondary');
        addBtn.innerHTML = `${iconSvg('plus', 'icon--sm')}<span>Add</span>`;
      }, 900);
    };
  }

  if (pickerInput) {
    pickerInput.addEventListener('input', (e) => {
      const q = e.target.value;
      clearTimeout(searchTimer);
      if (pickerSpinner) pickerSpinner.hidden = false;
      searchTimer = setTimeout(() => {
        renderPickerResults(q);
        if (pickerSpinner) pickerSpinner.hidden = true;
      }, 180);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pickerModal?.classList.contains('is-open')) {
      closeItemPicker();
    }
  });

  itemsWrap?.addEventListener('change', (e) => {
    const row = e.target.closest('[data-line-uid]');
    if (!row) return;
    const ln = lines.find((x) => x.uid === row.dataset.lineUid);
    if (!ln) return;
    if (e.target.matches('[data-co-color]')) {
      ln.color = e.target.value;
    } else if (e.target.matches('[data-co-size]')) {
      ln.size = e.target.value;
    } else if (e.target.matches('[data-co-qty]')) {
      ln.qty = Math.max(1, Math.min(20, Number(e.target.value) || 1));
      refreshItems();
    }
  });

  itemsWrap?.addEventListener('click', (e) => {
    const rem = e.target.closest('[data-co-remove]');
    if (!rem) return;
    const row = rem.closest('[data-line-uid]');
    lines = lines.filter((x) => x.uid !== row?.dataset.lineUid);
    refreshItems();
  });

  qs('#co-shipping', root)?.addEventListener('change', (e) => {
    shippingMethod = e.target.value;
    updateSummary({ animate: true });
  });

  qs('[data-js="co-apply-promo"]', root)?.addEventListener('click', () => {
    const input = qs('#co-promo', root);
    const msg = qs('[data-js="co-promo-msg"]', root);
    const code = (input?.value || '').trim().toUpperCase();
    if (!code) {
      appliedPromo = '';
      if (msg) msg.textContent = '';
      updateSummary({ animate: true });
      return;
    }
    const promos = getPromosMap();
    const rule = promos[code] || PROMO_CODES[code];
    if (!rule || rule.active === false) {
      appliedPromo = '';
      if (msg) msg.textContent = `Code "${code}" is not active or does not exist.`;
      updateSummary({ animate: true });
      return;
    }
    appliedPromo = code;
    if (msg) msg.textContent = `${rule.label || code} applied.`;
    updateSummary({ animate: true });
  });

  const syncOrderMetaPreview = () => {
    const metaEl = qs('[data-js="co-summary-meta"]', root);
    if (!metaEl) return;
    const idVal = qs('#co-order-id', root)?.value.trim() || defaultOrderId;
    const timeVal = qs('#co-order-time', root)?.value;
    const parsedTime = timeVal ? new Date(timeVal) : new Date();
    const label = Number.isNaN(parsedTime.getTime()) ? '' : formatDateTime(parsedTime.toISOString());
    metaEl.textContent = label ? `${idVal} · ${label}` : idVal;
  };

  qs('#co-order-time', root)?.addEventListener('change', syncOrderMetaPreview);

  qs('[data-js="create-order-form"]', root)?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!lines.length) {
      showToast('Add at least one product to create this order.');
      openItemPicker();
      return;
    }
    const fd = new FormData(e.target);
    const country = String(fd.get('country') || 'Bangladesh');
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const phone = String(fd.get('phone') || '').trim();
    const line1 = String(fd.get('street') || '').trim();
    const orderId = String(fd.get('orderId') || '').trim().toUpperCase() || generateOrderNumber();
    const rawTime = String(fd.get('orderTime') || '');
    const parsedDate = rawTime ? new Date(rawTime) : new Date();
    const createdAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
    const trackingRef = String(fd.get('trackingRef') || '').trim();
    const totals = computeTotals();

    if (getAllOrders().some((o) => o.id === orderId)) {
      showToast(`Order number "${orderId}" already exists. Generate or enter a unique number.`);
      return;
    }

    const newOrder = {
      id: orderId,
      createdAt,
      status: String(fd.get('status') || 'processing'),
      payment: String(fd.get('payment') || 'cod'),
      paymentStatus: String(fd.get('paymentStatus') || 'unpaid'),
      channel: String(fd.get('channel') || 'Phone'),
      ...(trackingRef ? { trackingRef } : {}),
      shippingMethod,
      ...(appliedPromo ? { promo: appliedPromo } : {}),
      customerType: selectedRegistered || customerMode === 'registered' ? 'registered' : 'guest',
      customer: { name, email, phone },
      address: {
        name,
        line1,
        division: country === 'Bangladesh' ? String(fd.get('division') || '') : '',
        area: String(fd.get('area') || ''),
        city: String(fd.get('city') || ''),
        postal: String(fd.get('postal') || ''),
        country,
      },
      items: lines.map((ln) => ({
        productId: ln.productId,
        color: ln.color,
        size: ln.size,
        qty: ln.qty,
        price: getProd(ln.productId).price,
      })),
      totals,
      note: String(fd.get('note') || '').trim(),
    };

    const existing = getOrders();
    writeJson(STORAGE_KEYS.ORDERS, [newOrder, ...existing]);
    showToast(`Order ${newOrder.id} created.`);
    setTimeout(() => {
      window.location.href = 'orders.html';
    }, 350);
  });
}

let odEditMode = false;

function renderOrderDetailsView(root) {
  const orderId = new URLSearchParams(window.location.search).get('order') || '';
  const order = getAllOrders().find((o) => o.id === orderId);
  const titleEl = qs('[data-js="admin-page-title"]');
  const subEl = qs('[data-js="admin-page-subtitle"]');

  if (!order) {
    if (titleEl) titleEl.textContent = 'Order not found';
    if (subEl) subEl.textContent = orderId ? `No order matched "${orderId}".` : 'No order ID specified.';
    root.innerHTML = `
      <div class="admin-card" style="align-items:flex-start;">
        <h2 class="admin-card__title">Order not found</h2>
        <p class="text-muted">Check the order number or return to the Orders list to select an order.</p>
        <a class="btn btn--primary btn--sm" href="orders.html">Back to orders</a>
      </div>
    `;
    return;
  }

  const products = getProductsList();
  const isProcessing = order.status === 'processing';
  if (!isProcessing) odEditMode = false;

  document.title = `Order ${order.id} – Wovenly Admin`;
  if (titleEl) titleEl.textContent = `Order ${order.id}`;
  if (subEl) subEl.textContent = `Placed ${formatDateTime(order.createdAt)} · ${order.channel || 'Website'}`;

  const printBtn = qs('[data-js="order-details-print"]');
  if (printBtn) printBtn.onclick = () => window.print();

  const addr = order.address || {};
  const bill = order.billingAddress;
  const shipObj = SHIPPING_METHODS.find((m) => m.id === order.shippingMethod);
  const steps = ['processing', 'packed', 'shipped', 'delivered'];
  const currentStepIdx = steps.indexOf(order.status);
  const getProd = (id) => products.find((x) => x.id === id) || null;

  const renderTimeline = () => {
    if (order.status === 'cancelled') {
      return `
        <div class="od-banner od-banner--locked" style="border-color:var(--color-error);background-color:var(--color-error-tint);color:var(--color-error);">
          <span class="od-banner__text">${iconSvg('alert-circle', 'icon--sm')} This order was cancelled. Switch status back to Processing if you need to reopen or edit it.</span>
        </div>
      `;
    }
    return `
      <div class="od-timeline" aria-label="Fulfillment progress">
        ${steps
          .map((st, idx) => {
            const cls = idx < currentStepIdx ? 'is-done' : idx === currentStepIdx ? 'is-current' : '';
            const label = st.charAt(0).toUpperCase() + st.slice(1);
            return `
              <div class="od-step ${cls}">
                <span class="od-step__dot" aria-hidden="true">${idx < currentStepIdx ? iconSvg('check', 'icon--sm') : idx + 1}</span>
                <span class="od-step__label">${label}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  /* ---------- VIEW MODE ---------- */
  if (!odEditMode) {
    root.innerHTML = `
      <!-- Hero Banner & Timeline -->
      <section class="od-hero">
        <div class="od-hero__top">
          <div>
            <div class="od-hero__title-row">
              <span class="od-hero__id">${escapeHtml(order.id)}</span>
              <span class="status-pill status-pill--${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
              <span class="status-pill ${(order.paymentStatus || 'unpaid') === 'paid' ? 'status-pill--active' : 'status-pill--shipped'}" style="text-transform:capitalize;">${escapeHtml(order.paymentStatus || 'unpaid')}</span>
              <span class="status-pill ${order.customerType === 'registered' ? 'status-pill--active' : 'status-pill--shipped'}">${order.customerType === 'registered' ? 'Registered' : 'Guest'}</span>
            </div>
            <p class="od-hero__meta">Placed ${escapeHtml(formatDateTime(order.createdAt))} &middot; ${escapeHtml(order.channel || 'Website')} &middot; ${(order.items || []).reduce((s, i) => s + (i.qty || 1), 0)} items &middot; <strong>${escapeHtml(formatPrice(order.totals?.total || 0))}</strong></p>
          </div>
          <div class="od-hero__actions no-print">
            <a class="btn btn--secondary btn--sm" href="${escapeHtml(buildWhatsAppInvoiceUrl(order))}" target="_blank" rel="noopener" title="Send order update on WhatsApp">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>WhatsApp invoice</span>
            </a>
            <a class="btn btn--secondary btn--sm" href="${ROOT_BASE}track-order.html?order=${encodeURIComponent(order.id)}" target="_blank" rel="noopener">
              ${iconSvg('external-link', 'icon--sm')}<span>Track order</span>
            </a>
            ${
              isProcessing
                ? `<button type="button" class="btn btn--primary btn--sm" data-js="od-enter-edit">${iconSvg('edit', 'icon--sm')}<span>Edit order</span></button>`
                : ''
            }
          </div>
        </div>
        ${renderTimeline()}
      </section>

      <!-- Edit / Lock Notice Banner -->
      <div class="od-banner ${isProcessing ? 'od-banner--editable' : 'od-banner--locked'} no-print">
        <span class="od-banner__text">
          ${iconSvg(isProcessing ? 'edit' : 'lock', 'icon--sm')}
          ${
            isProcessing
              ? 'This order is in Processing status — you can edit products, customer details, address, shipping method, and promo codes.'
              : `Order details are locked because status is "${order.status}". Change status back to Processing to edit items or customer info.`
          }
        </span>
        ${isProcessing ? '<button type="button" class="btn btn--secondary btn--sm" data-js="od-enter-edit">Edit details</button>' : ''}
      </div>

      <div class="order-details-layout">
        <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
          <!-- Order Items -->
          <section class="admin-card">
            <div class="admin-card__head">
              <h2 class="admin-card__title">Order items (${(order.items || []).reduce((s, i) => s + (i.qty || 1), 0)})</h2>
            </div>
            <div class="table-scroll">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Variant</th>
                    <th>Unit price</th>
                    <th>Qty</th>
                    <th style="text-align:end;">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  ${(order.items || [])
                    .map((item) => {
                      const p = getProd(item.productId);
                      const unit = item.price ?? p?.price ?? 0;
                      const qty = item.qty || 1;
                      const thumb = p?.images?.[0] || ALL_IMAGE_STEMS[0];
                      return `
                        <tr>
                          <td>
                            <div class="product-cell">
                              <img class="product-cell__thumb" src="${ROOT_BASE}assets/img/products/${escapeHtml(thumb)}-480.webp" alt="" width="44" height="55">
                              <div>
                                <p class="product-cell__title">${escapeHtml(p?.name || item.productId)}</p>
                                <p class="product-cell__meta">SKU: ${escapeHtml(item.productId)}</p>
                              </div>
                            </div>
                          </td>
                          <td style="text-transform:capitalize;">${escapeHtml(item.color || '—')} &middot; ${escapeHtml(item.size || '—')}</td>
                          <td class="num-col">${escapeHtml(formatPrice(unit))}</td>
                          <td class="num-col">&times; ${qty}</td>
                          <td class="num-col" style="text-align:end;"><strong>${escapeHtml(formatPrice(unit * qty))}</strong></td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <!-- Payment Summary -->
          <section class="admin-card">
            <h2 class="admin-card__title">Payment summary</h2>
            <div class="summary-mini-rows">
              <div class="summary-mini-row"><span class="text-muted">Subtotal</span><span>${escapeHtml(formatPrice(order.totals?.subtotal || 0))}</span></div>
              ${
                order.totals?.discount
                  ? `<div class="summary-mini-row"><span class="text-muted">Discount${order.promo ? ` (${escapeHtml(order.promo)})` : ''}</span><span>&minus;${escapeHtml(formatPrice(order.totals.discount))}</span></div>`
                  : ''
              }
              <div class="summary-mini-row">
                <span class="text-muted">Shipping${shipObj ? ` (${escapeHtml(shipObj.label)})` : ''}</span>
                <span>${order.totals?.shipping ? escapeHtml(formatPrice(order.totals.shipping)) : 'Free'}</span>
              </div>
              <div class="summary-mini-row"><span class="text-muted">Tax</span><span>${escapeHtml(formatPrice(order.totals?.tax || 0))}</span></div>
              <div class="summary-mini-row summary-mini-row--total">
                <span>Total</span>
                <span>${escapeHtml(formatPrice(order.totals?.total || 0))}</span>
              </div>
            </div>
          </section>

          <!-- Order Note -->
          <section class="admin-card">
            <h2 class="admin-card__title">Order note</h2>
            <p class="${order.note ? '' : 'text-muted'}" style="font-size:var(--text-sm);">${order.note ? escapeHtml(order.note) : 'No order note provided.'}</p>
          </section>
        </div>

        <!-- Sticky Right Sidebar -->
        <aside class="order-details-side">
          <section class="admin-card">
            <h2 class="admin-card__title">Fulfillment &amp; status</h2>
            <div class="editor-grid-2 no-print">
              <div class="field">
                <label class="field__label" for="od-fulfill-status">Order status</label>
                <select id="od-fulfill-status" class="admin-select" data-js="od-status-select">
                  ${ORDER_STATUSES.map((st) => `<option value="${st}" ${order.status === st ? 'selected' : ''}>${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="od-pay-status">Payment status</label>
                <select id="od-pay-status" class="admin-select" data-js="od-payment-status-select">
                  ${['unpaid', 'paid', 'partial', 'refunded'].map((st) => `<option value="${st}" ${(order.paymentStatus || 'unpaid') === st ? 'selected' : ''}>${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="od-meta-list">
              <div class="od-meta-row"><span class="od-meta-row__label">Order #</span><span class="od-meta-row__value">${escapeHtml(order.id)}</span></div>
              <div class="od-meta-row"><span class="od-meta-row__label">Date &amp; time</span><span class="od-meta-row__value">${escapeHtml(formatDateTime(order.createdAt))}</span></div>
              <div class="od-meta-row"><span class="od-meta-row__label">Source</span><span class="od-meta-row__value">${escapeHtml(order.channel || 'Website')}</span></div>
              <div class="od-meta-row"><span class="od-meta-row__label">Shipping</span><span class="od-meta-row__value">${escapeHtml(shipObj?.label || order.shippingMethod || 'Standard')}</span></div>
              <div class="od-meta-row"><span class="od-meta-row__label">Payment method</span><span class="od-meta-row__value">${escapeHtml((order.payment || 'cod').toUpperCase())}</span></div>
              ${order.trackingRef ? `<div class="od-meta-row"><span class="od-meta-row__label">Tracking ref</span><span class="od-meta-row__value">${escapeHtml(order.trackingRef)}</span></div>` : ''}
            </div>
            <form class="stack no-print" style="gap:var(--space-2);" data-js="od-tracking-form">
              <label class="field__label" for="od-tracking-ref">Courier / tracking ref</label>
              <div class="promo-inline">
                <input id="od-tracking-ref" class="field__input" type="text" name="trackingRef" value="${escapeHtml(order.trackingRef || '')}" placeholder="e.g. STDF-88412">
                <button type="submit" class="btn btn--secondary btn--sm">Save</button>
              </div>
            </form>
          </section>

          <section class="admin-card">
            <div class="admin-card__head">
              <h2 class="admin-card__title">Customer</h2>
              <span class="status-pill ${order.customerType === 'registered' ? 'status-pill--active' : 'status-pill--shipped'}">${order.customerType === 'registered' ? 'Registered' : 'Guest'}</span>
            </div>
            <div class="detail-box">
              <strong>${escapeHtml(order.customer?.name || addr.name || 'Guest')}</strong>
              <span>${escapeHtml(order.customer?.email || order.email || '—')}</span>
              <span>${escapeHtml(order.customer?.phone || order.phone || '—')}</span>
            </div>
          </section>

          <section class="admin-card">
            <h2 class="admin-card__title">Shipping address</h2>
            <div class="detail-box">
              <span>${escapeHtml(addr.name || order.customer?.name || '—')}</span>
              <span>${escapeHtml(addr.line1 || '—')}</span>
              <span>${escapeHtml([addr.city, addr.area, addr.postal].filter(Boolean).join(', ') || '—')}</span>
              <span>${escapeHtml([addr.division, addr.country].filter(Boolean).join(', ') || '—')}</span>
            </div>
            ${
              bill
                ? `<div class="detail-box" style="margin-block-start:var(--space-2);">
                    <span class="detail-box__label">Billing address</span>
                    <span>${escapeHtml(bill.line1 || '')}</span>
                    <span>${escapeHtml([bill.city, bill.area, bill.postal, bill.country].filter(Boolean).join(', '))}</span>
                  </div>`
                : ''
            }
          </section>
        </aside>
      </div>
    `;

    qsa('[data-js="od-enter-edit"]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        odEditMode = true;
        renderOrderDetailsView(root);
      });
    });

    qs('[data-js="od-status-select"]', root)?.addEventListener('change', (e) => {
      patchOrder(order.id, { status: e.target.value });
      showToast(`Order ${order.id} marked ${e.target.value}.`);
      renderOrderDetailsView(root);
    });

    qs('[data-js="od-payment-status-select"]', root)?.addEventListener('change', (e) => {
      patchOrder(order.id, { paymentStatus: e.target.value });
      showToast(`Payment status updated to ${e.target.value}.`);
      renderOrderDetailsView(root);
    });

    qs('[data-js="od-tracking-form"]', root)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const ref = (qs('#od-tracking-ref', root)?.value || '').trim();
      patchOrder(order.id, { trackingRef: ref });
      showToast(ref ? 'Tracking reference saved.' : 'Tracking reference cleared.');
      renderOrderDetailsView(root);
    });
    return;
  }

  /* ---------- PROCESSING EDIT MODE ---------- */
  let lines = (order.items || []).map((item, idx) => {
    const p = getProd(item.productId);
    return {
      uid: `ed-${Date.now()}-${idx}`,
      productId: item.productId,
      color: item.color || p?.colors?.[0]?.key || 'default',
      size: item.size || p?.sizes?.[0] || 'One size',
      qty: Math.max(1, Number(item.qty) || 1),
      price: item.price ?? p?.price ?? 0,
    };
  });
  let editShipping = order.shippingMethod || 'standard';
  let editPromo = order.promo || '';
  let odSummaryTimer = null;

  const computeTotals = () => {
    const subtotal = lines.reduce((sum, ln) => sum + (ln.price ?? getProd(ln.productId)?.price ?? 0) * Math.max(1, ln.qty), 0);
    const promos = getPromosMap();
    const rule = editPromo ? promos[editPromo] || PROMO_CODES[editPromo] : null;
    let discount = 0;
    if (rule && rule.active !== false && subtotal > 0) {
      discount = rule.type === 'percent' ? Math.round(subtotal * (rule.value / 100)) : rule.value;
    }
    const discounted = Math.max(0, subtotal - discount);
    const ship = SHIPPING_METHODS.find((m) => m.id === editShipping) || SHIPPING_METHODS[0];
    const shipping = discounted > 0 ? (ship.freeOverThreshold && discounted >= FREE_SHIPPING_CENTS ? 0 : ship.priceCents) : 0;
    const tax = Math.round(discounted * TAX_RATE);
    return { subtotal, discount, shipping, tax, total: discounted + shipping + tax };
  };

  const renderEditLines = () => {
    if (!lines.length) {
      return `
        <div class="order-items-empty">
          <p>No items in this order. Search and add at least one product.</p>
          <button type="button" class="btn btn--secondary btn--sm" data-js="od-add-item">${iconSvg('search', 'icon--sm')}<span>Search &amp; add product</span></button>
        </div>
      `;
    }
    return lines
      .map((ln) => {
        const p = getProd(ln.productId);
        const unit = ln.price ?? p?.price ?? 0;
        const colors = p?.colors?.length ? p.colors : [{ key: ln.color, name: ln.color }];
        const sizes = p?.sizes?.length ? p.sizes : [ln.size];
        const thumb = p?.images?.[0] || ALL_IMAGE_STEMS[0];
        return `
          <div class="order-builder-item" data-line-uid="${escapeHtml(ln.uid)}">
            <div class="order-builder-item__product">
              <img class="order-builder-item__thumb" src="${ROOT_BASE}assets/img/products/${escapeHtml(thumb)}-480.webp" alt="" width="48" height="60">
              <div class="order-builder-item__info">
                <p class="order-builder-item__name">${escapeHtml(p?.name || ln.productId)}</p>
                <p class="order-builder-item__sku">SKU: ${escapeHtml(ln.productId)}</p>
              </div>
            </div>
            <div class="field">
              <label class="field__label">Color</label>
              <select class="admin-select" data-od-color>
                ${colors.map((c) => `<option value="${escapeHtml(c.key)}" ${c.key === ln.color ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label">Size</label>
              <select class="admin-select" data-od-size>
                ${sizes.map((s) => `<option value="${escapeHtml(s)}" ${s === ln.size ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label">Qty</label>
              <input class="admin-input" type="number" min="1" max="20" value="${ln.qty}" data-od-qty>
            </div>
            <button type="button" class="icon-action icon-action--danger" data-od-remove aria-label="Remove item">${iconSvg('trash', 'icon--sm')}</button>
            <div class="order-builder-item__meta">
              <span>Unit: ${escapeHtml(formatPrice(unit))}</span>
              <span>Line total: <strong>${escapeHtml(formatPrice(unit * ln.qty))}</strong></span>
            </div>
          </div>
        `;
      })
      .join('');
  };

  const renderTotalsMarkup = (totals, { loading = false } = {}) => {
    const skelSm = '<span class="skeleton skeleton--price" aria-hidden="true"></span>';
    const skelLg = '<span class="skeleton skeleton--price skeleton--price-lg" aria-hidden="true"></span>';
    const itemCount = lines.reduce((s, l) => s + l.qty, 0);
    return `
      <div class="summary-card__row"><span class="text-muted">Subtotal (${itemCount} ${itemCount === 1 ? 'item' : 'items'})</span><span class="summary-card__value">${loading ? skelSm : escapeHtml(formatPrice(totals.subtotal))}</span></div>
      ${totals.discount > 0 ? `<div class="summary-card__row"><span class="text-muted">Discount (${escapeHtml(editPromo)})</span><span class="summary-card__value">${loading ? skelSm : `&minus;${escapeHtml(formatPrice(totals.discount))}`}</span></div>` : ''}
      <div class="summary-card__row"><span class="text-muted">Shipping</span><span class="summary-card__value">${loading ? skelSm : totals.shipping === 0 ? 'Free' : escapeHtml(formatPrice(totals.shipping))}</span></div>
      <div class="summary-card__row"><span class="text-muted">Tax</span><span class="summary-card__value">${loading ? skelSm : escapeHtml(formatPrice(totals.tax))}</span></div>
      <div class="summary-card__row summary-card__row--total"><span>Total</span><span class="summary-card__value">${loading ? skelLg : escapeHtml(formatPrice(totals.total))}</span></div>
    `;
  };

  const updateOdSummary = ({ animate = false } = {}) => {
    const card = qs('[data-js="od-edit-summary-card"]', root);
    const wrap = qs('[data-js="od-edit-totals"]', root);
    if (!wrap) return;
    const totals = computeTotals();
    clearTimeout(odSummaryTimer);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) {
      card?.classList.remove('is-updating');
      wrap.innerHTML = renderTotalsMarkup(totals);
      return;
    }
    card?.classList.add('is-updating');
    wrap.innerHTML = renderTotalsMarkup(totals, { loading: true });
    odSummaryTimer = setTimeout(() => {
      card?.classList.remove('is-updating');
      wrap.innerHTML = renderTotalsMarkup(computeTotals());
    }, 380);
  };

  const editTimeValue = order.createdAt ? toLocalDateTimeInput(new Date(order.createdAt)) : toLocalDateTimeInput();

  root.innerHTML = `
    <form data-js="od-edit-form" style="display:flex;flex-direction:column;gap:var(--space-5);">
      <div class="od-banner od-banner--editable no-print">
        <span class="od-banner__text">${iconSvg('edit', 'icon--sm')} Editing Order <strong>${escapeHtml(order.id)}</strong> (Processing status)</span>
        <div style="display:flex;gap:var(--space-2);">
          <button type="button" class="btn btn--secondary btn--sm" data-js="od-cancel-edit">Cancel</button>
          <button type="submit" class="btn btn--primary btn--sm">Save changes</button>
        </div>
      </div>

      <div class="order-details-layout">
        <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
          <!-- 1. Customer & Shipping Address -->
          <section class="admin-card">
            <h2 class="admin-card__title">Customer &amp; shipping address</h2>
            <div class="editor-grid-3">
              <div class="field">
                <label class="field__label" for="ode-name">Full name</label>
                <input id="ode-name" class="field__input" type="text" name="name" value="${escapeHtml(order.customer?.name || addr.name || '')}" required>
              </div>
              <div class="field">
                <label class="field__label" for="ode-email">Email</label>
                <input id="ode-email" class="field__input" type="email" name="email" value="${escapeHtml(order.customer?.email || order.email || '')}" required>
              </div>
              <div class="field">
                <label class="field__label" for="ode-phone">Phone</label>
                <input id="ode-phone" class="field__input" type="tel" name="phone" value="${escapeHtml(order.customer?.phone || order.phone || '')}" required>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="ode-street">Street address / House &amp; Road</label>
              <input id="ode-street" class="field__input" type="text" name="street" value="${escapeHtml(addr.line1 || '')}" required>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="ode-country">Country</label>
                <select id="ode-country" class="field__input field__select" name="country" required></select>
              </div>
              <div class="field" data-js="ode-division-wrap">
                <label class="field__label" for="ode-division">Division</label>
                <select id="ode-division" class="field__input field__select" name="division" required></select>
              </div>
            </div>
            <div class="co-address-group" data-js="ode-bd-fields">
              <div class="editor-grid-2">
                <div class="field">
                  <label class="field__label" for="ode-district">District</label>
                  <select id="ode-district" class="field__input field__select" name="area" required></select>
                </div>
                <div class="field">
                  <label class="field__label" for="ode-city">City / Area</label>
                  <select id="ode-city" class="field__input field__select" name="city" required></select>
                </div>
              </div>
              <div class="field">
                <label class="field__label" for="ode-postal">Postal code</label>
                <select id="ode-postal" class="field__input field__select" name="postal" required></select>
              </div>
            </div>
            <div class="co-address-group" data-js="ode-intl-fields" hidden>
              <div class="editor-grid-2">
                <div class="field">
                  <label class="field__label" for="ode-intl-city">City</label>
                  <input id="ode-intl-city" class="field__input" type="text" name="city" value="${escapeHtml(addr.country !== 'Bangladesh' ? addr.city || '' : '')}" disabled required>
                </div>
                <div class="field">
                  <label class="field__label" for="ode-intl-area">State / Province</label>
                  <input id="ode-intl-area" class="field__input" type="text" name="area" value="${escapeHtml(addr.country !== 'Bangladesh' ? addr.area || '' : '')}" disabled required>
                </div>
              </div>
              <div class="field">
                <label class="field__label" for="ode-intl-postal">Postal code</label>
                <input id="ode-intl-postal" class="field__input" type="text" name="postal" value="${escapeHtml(addr.country !== 'Bangladesh' ? addr.postal || '' : '')}" disabled required>
              </div>
            </div>
          </section>

          <!-- 2. Editable Order Items -->
          <section class="admin-card">
            <div class="admin-card__head">
              <h2 class="admin-card__title">Order items</h2>
              <button type="button" class="btn btn--secondary btn--sm" data-js="od-add-item">${iconSvg('plus', 'icon--sm')}<span>Add item</span></button>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-3);" data-js="od-edit-items">
              ${renderEditLines()}
            </div>
          </section>

          <!-- 3. Order Note -->
          <section class="admin-card">
            <h2 class="admin-card__title">Order note</h2>
            <textarea class="field__input field__input--textarea" style="min-height:84px;" name="note" maxlength="250" placeholder="Delivery instructions, landmark, or gift note...">${escapeHtml(order.note || '')}</textarea>
          </section>
        </div>

        <!-- Sticky Right Sidebar -->
        <aside class="order-details-side">
          <section class="admin-card summary-card" data-js="od-edit-summary-card">
            <h2 class="admin-card__title">Order summary</h2>
            <div class="field">
              <label class="field__label" for="ode-promo">Promo code</label>
              <div class="promo-inline">
                <input id="ode-promo" class="field__input" type="text" value="${escapeHtml(editPromo)}" placeholder="e.g. WELCOME10" style="text-transform:uppercase;">
                <button type="button" class="btn btn--secondary btn--sm" data-js="od-apply-promo">Apply</button>
              </div>
              <p class="admin-card__sub" data-js="od-promo-msg"></p>
            </div>
            <div class="summary-card__rows" data-js="od-edit-totals" aria-live="polite"></div>
          </section>

          <section class="admin-card">
            <h2 class="admin-card__title">Order settings</h2>
            <div class="field">
              <label class="field__label">Order number (locked)</label>
              <div class="locked-field">
                <input class="field__input locked-field__input" type="text" value="${escapeHtml(order.id)}" readonly>
                <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="ode-time">Order date &amp; time</label>
              <input id="ode-time" class="field__input" type="datetime-local" name="orderTime" value="${escapeHtml(editTimeValue)}">
            </div>
            <div class="field">
              <label class="field__label" for="ode-cust-type">Customer type</label>
              <select id="ode-cust-type" class="admin-select" name="customerType">
                <option value="guest" ${order.customerType !== 'registered' ? 'selected' : ''}>Guest</option>
                <option value="registered" ${order.customerType === 'registered' ? 'selected' : ''}>Registered customer</option>
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="ode-shipping">Shipping method</label>
              <select id="ode-shipping" class="admin-select" name="shippingMethod">
                ${SHIPPING_METHODS.map((m) => `<option value="${m.id}" ${editShipping === m.id ? 'selected' : ''}>${escapeHtml(m.label)} (${m.priceCents ? formatPrice(m.priceCents) : 'Free'})</option>`).join('')}
              </select>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="ode-pay-method">Payment</label>
                <select id="ode-pay-method" class="admin-select" name="payment">
                  <option value="cod" ${(order.payment || 'cod') === 'cod' ? 'selected' : ''}>COD</option>
                  <option value="card" ${order.payment === 'card' ? 'selected' : ''}>Card</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="ode-pay-status">Pay status</label>
                <select id="ode-pay-status" class="admin-select" name="paymentStatus">
                  ${['unpaid', 'paid', 'partial', 'refunded'].map((st) => `<option value="${st}" ${(order.paymentStatus || 'unpaid') === st ? 'selected' : ''}>${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="ode-status">Order status</label>
                <select id="ode-status" class="admin-select" name="status">
                  ${ORDER_STATUSES.map((st) => `<option value="${st}" ${order.status === st ? 'selected' : ''}>${st.charAt(0).toUpperCase() + st.slice(1)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="ode-channel">Source</label>
                <select id="ode-channel" class="admin-select" name="channel">
                  ${['Phone', 'WhatsApp', 'Facebook / Messenger', 'Instagram', 'Walk-in studio', 'Website']
                    .map((ch) => `<option value="${escapeHtml(ch)}" ${(order.channel || 'Website') === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`)
                    .join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="ode-tracking">Courier / tracking ref</label>
              <input id="ode-tracking" class="field__input" type="text" name="trackingRef" value="${escapeHtml(order.trackingRef || '')}" placeholder="e.g. STDF-88412">
            </div>
          </section>
        </aside>
      </div>

      <!-- Bottom Sticky Save Bar -->
      <div class="od-edit-bar no-print">
        <span class="od-edit-bar__text">Unsaved edits for Order ${escapeHtml(order.id)}</span>
        <div class="od-edit-bar__actions">
          <button type="button" class="btn btn--secondary btn--sm" data-js="od-cancel-edit">Cancel</button>
          <button type="submit" class="btn btn--primary btn--sm">Save changes</button>
        </div>
      </div>
    </form>
  `;

  updateOdSummary();

  initBangladeshAddressSelector({
    countryEl: qs('#ode-country', root),
    divisionWrap: qs('[data-js="ode-division-wrap"]', root),
    divisionEl: qs('#ode-division', root),
    districtEl: qs('#ode-district', root),
    cityEl: qs('#ode-city', root),
    postalEl: qs('#ode-postal', root),
    intlCityEl: qs('#ode-intl-city', root),
    intlDistrictEl: qs('#ode-intl-area', root),
    intlPostalEl: qs('#ode-intl-postal', root),
    bdFieldsWrap: qs('[data-js="ode-bd-fields"]', root),
    intlFieldsWrap: qs('[data-js="ode-intl-fields"]', root),
    initial: {
      country: addr.country || 'Bangladesh',
      division: addr.division || '',
      area: addr.area || '',
      city: addr.city || '',
      postal: addr.postal || '',
    },
  });

  const editItemsWrap = qs('[data-js="od-edit-items"]', root);
  const refreshEditLines = () => {
    if (editItemsWrap) editItemsWrap.innerHTML = renderEditLines();
    updateOdSummary({ animate: true });
  };

  // Wire AJAX item picker modal cleanly without stacking listeners
  const pickerModal = qs('[data-js="item-picker-modal"]');
  const pickerInput = qs('[data-js="item-picker-input"]');
  const pickerResults = qs('[data-js="item-picker-results"]');
  const pickerCount = qs('[data-js="item-picker-count"]');
  const pickerSpinner = qs('[data-js="item-picker-spinner"]');
  let searchTimer = null;

  const renderPicker = (term = '') => {
    if (!pickerResults) return;
    const clean = term.trim().toLowerCase();
    const matches = clean
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(clean) ||
            p.id.toLowerCase().includes(clean) ||
            p.category.toLowerCase().includes(clean)
        )
      : products.slice(0, 12);
    if (pickerCount) {
      pickerCount.textContent = clean ? `${matches.length} found for "${term.trim()}"` : `Showing ${matches.length} of ${products.length} products`;
    }
    pickerResults.innerHTML = matches.length
      ? matches
          .map(
            (p) => `
              <li class="item-picker-row">
                <img class="item-picker-row__thumb" src="${ROOT_BASE}assets/img/products/${escapeHtml(p.images[0] || ALL_IMAGE_STEMS[0])}-480.webp" alt="" width="48" height="60" loading="lazy">
                <div class="item-picker-row__info">
                  <p class="item-picker-row__title">${escapeHtml(p.name)}</p>
                  <p class="item-picker-row__meta">SKU: ${escapeHtml(p.id)} &middot; <strong>${escapeHtml(formatPrice(p.price))}</strong></p>
                </div>
                <button type="button" class="btn btn--secondary btn--sm" data-js="picker-add-product" data-product-id="${escapeHtml(p.id)}">
                  ${iconSvg('plus', 'icon--sm')}<span>Add</span>
                </button>
              </li>
            `
          )
          .join('')
      : `<li class="item-picker-empty">No products match "${escapeHtml(term.trim())}".</li>`;
  };

  const openPicker = () => {
    if (!pickerModal) return;
    if (pickerInput) pickerInput.value = '';
    renderPicker('');
    pickerModal.classList.add('is-open');
    pickerModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-scroll-locked');
    requestAnimationFrame(() => pickerInput?.focus());
  };

  const closePicker = () => {
    if (!pickerModal) return;
    pickerModal.classList.remove('is-open');
    pickerModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-scroll-locked');
  };

  if (pickerModal) {
    pickerModal.onclick = (e) => {
      if (e.target.closest('[data-js="close-item-picker"]')) {
        closePicker();
        return;
      }
      const addBtn = e.target.closest('[data-js="picker-add-product"]');
      if (!addBtn) return;
      const p = getProd(addBtn.dataset.productId);
      if (!p) return;
      lines.push({
        uid: `ed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: p.id,
        color: p.colors[0]?.key || 'default',
        size: p.sizes[0] || 'One size',
        qty: 1,
        price: p.price,
      });
      refreshEditLines();
      addBtn.classList.remove('btn--secondary');
      addBtn.classList.add('btn--primary');
      addBtn.innerHTML = `${iconSvg('check', 'icon--sm')}<span>Added</span>`;
      setTimeout(() => {
        addBtn.classList.remove('btn--primary');
        addBtn.classList.add('btn--secondary');
        addBtn.innerHTML = `${iconSvg('plus', 'icon--sm')}<span>Add</span>`;
      }, 900);
    };
  }

  if (pickerInput) {
    pickerInput.oninput = (e) => {
      const val = e.target.value;
      clearTimeout(searchTimer);
      if (pickerSpinner) pickerSpinner.hidden = false;
      searchTimer = setTimeout(() => {
        renderPicker(val);
        if (pickerSpinner) pickerSpinner.hidden = true;
      }, 180);
    };
  }

  qsa('[data-js="od-cancel-edit"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      odEditMode = false;
      renderOrderDetailsView(root);
    });
  });

  qsa('[data-js="od-add-item"]', root).forEach((btn) => {
    btn.addEventListener('click', openPicker);
  });

  editItemsWrap?.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="od-add-item"]')) {
      openPicker();
      return;
    }
    const rem = e.target.closest('[data-od-remove]');
    if (rem) {
      const uid = rem.closest('[data-line-uid]')?.dataset.lineUid;
      lines = lines.filter((x) => x.uid !== uid);
      refreshEditLines();
    }
  });

  editItemsWrap?.addEventListener('change', (e) => {
    const uid = e.target.closest('[data-line-uid]')?.dataset.lineUid;
    const ln = lines.find((x) => x.uid === uid);
    if (!ln) return;
    if (e.target.matches('[data-od-color]')) ln.color = e.target.value;
    else if (e.target.matches('[data-od-size]')) ln.size = e.target.value;
    else if (e.target.matches('[data-od-qty]')) {
      ln.qty = Math.max(1, Math.min(20, Number(e.target.value) || 1));
      refreshEditLines();
    }
  });

  qs('#ode-shipping', root)?.addEventListener('change', (e) => {
    editShipping = e.target.value;
    updateOdSummary({ animate: true });
  });

  qs('[data-js="od-apply-promo"]', root)?.addEventListener('click', () => {
    const code = (qs('#ode-promo', root)?.value || '').trim().toUpperCase();
    const msg = qs('[data-js="od-promo-msg"]', root);
    if (!code) {
      editPromo = '';
      if (msg) msg.textContent = '';
      updateOdSummary({ animate: true });
      return;
    }
    const rule = getPromosMap()[code] || PROMO_CODES[code];
    if (!rule || rule.active === false) {
      editPromo = '';
      if (msg) msg.textContent = `Code "${code}" is not active or does not exist.`;
      updateOdSummary({ animate: true });
      return;
    }
    editPromo = code;
    if (msg) msg.textContent = `${rule.label || code} applied.`;
    updateOdSummary({ animate: true });
  });

  qs('[data-js="od-edit-form"]', root)?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!lines.length) {
      showToast('Keep at least one product in this order.');
      openPicker();
      return;
    }
    const fd = new FormData(e.target);
    const country = String(fd.get('country') || 'Bangladesh');
    const name = String(fd.get('name') || '').trim();
    const rawTime = String(fd.get('orderTime') || '');
    const parsedTime = rawTime ? new Date(rawTime) : new Date(order.createdAt);
    const nextStatus = String(fd.get('status') || 'processing');

    const patch = {
      status: nextStatus,
      payment: String(fd.get('payment') || 'cod'),
      paymentStatus: String(fd.get('paymentStatus') || 'unpaid'),
      channel: String(fd.get('channel') || 'Website'),
      customerType: String(fd.get('customerType') || 'guest'),
      shippingMethod: editShipping,
      trackingRef: String(fd.get('trackingRef') || '').trim(),
      note: String(fd.get('note') || '').trim(),
      createdAt: Number.isNaN(parsedTime.getTime()) ? order.createdAt : parsedTime.toISOString(),
      promo: editPromo || undefined,
      customer: {
        name,
        email: String(fd.get('email') || '').trim(),
        phone: String(fd.get('phone') || '').trim(),
      },
      address: {
        name,
        line1: String(fd.get('street') || '').trim(),
        division: country === 'Bangladesh' ? String(fd.get('division') || '') : '',
        area: String(fd.get('area') || ''),
        city: String(fd.get('city') || ''),
        postal: String(fd.get('postal') || ''),
        country,
      },
      items: lines.map((ln) => ({
        productId: ln.productId,
        color: ln.color,
        size: ln.size,
        qty: ln.qty,
        price: ln.price,
      })),
      totals: computeTotals(),
    };

    patchOrder(order.id, patch);
    odEditMode = false;
    showToast(`Order ${order.id} updated.`);
    renderOrderDetailsView(root);
  });
}

function sanitizeRichHtml(raw) {
  const input = String(raw || '').trim();
  if (!input) return '';
  const doc = new DOMParser().parseFromString(input, 'text/html');
  const allowedTags = new Set(['P', 'BR', 'H2', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'DIV', 'SPAN']);
  const cleanNode = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 1) {
        if (!allowedTags.has(child.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(child.tagName)) {
            child.remove();
            return;
          }
          const frag = document.createDocumentFragment();
          while (child.firstChild) frag.appendChild(child.firstChild);
          cleanNode(frag);
          child.replaceWith(frag);
          return;
        }
        Array.from(child.attributes).forEach((attr) => {
          const n = attr.name.toLowerCase();
          if (n === 'href' && child.tagName === 'A') {
            const v = attr.value.trim();
            if (/^javascript:/i.test(v) || /^data:/i.test(v)) child.removeAttribute('href');
            else {
              child.setAttribute('rel', 'noopener noreferrer');
              child.setAttribute('target', '_blank');
            }
          } else if (n === 'style') {
            const alignMatch = attr.value.match(/text-align\s*:\s*(left|center|right|justify)/i);
            if (alignMatch) child.setAttribute('style', `text-align:${alignMatch[1].toLowerCase()}`);
            else child.removeAttribute('style');
          } else if (n !== 'rel' && n !== 'target') {
            child.removeAttribute(attr.name);
          }
        });
        cleanNode(child);
      }
    });
  };
  cleanNode(doc.body);
  return doc.body.innerHTML.trim();
}

function initRichTextEditor(containerEl, { name = 'description', value = '', placeholder = 'Write a rich product description...', enableIcons = false } = {}) {
  if (!containerEl) return { getHtml: () => '' };
  let isCodeView = false;
  const hasHtml = /<[a-z][\s\S]*>/i.test(value || '');
  const initialHtml = hasHtml ? sanitizeRichHtml(value) : (value ? `<p>${escapeHtml(value)}</p>` : '');

  containerEl.innerHTML = `
    <textarea class="visually-hidden" name="${escapeHtml(name)}" data-js="rte-value" tabindex="-1" aria-hidden="true">${escapeHtml(initialHtml)}</textarea>
    <div class="rte__toolbar" role="toolbar" aria-label="Description formatting">
      <select class="rte__select" data-js="rte-block" aria-label="Text format">
        <option value="P">Paragraph</option>
        <option value="H2">Heading 2</option>
        <option value="H3">Heading 3</option>
        <option value="BLOCKQUOTE">Quote</option>
      </select>
      <span class="rte__sep" aria-hidden="true"></span>
      <button type="button" class="rte__btn" data-cmd="bold" title="Bold (Ctrl+B)" aria-label="Bold"><strong>B</strong></button>
      <button type="button" class="rte__btn" data-cmd="italic" title="Italic (Ctrl+I)" aria-label="Italic"><em>I</em></button>
      <button type="button" class="rte__btn" data-cmd="underline" title="Underline (Ctrl+U)" aria-label="Underline"><span style="text-decoration:underline;">U</span></button>
      <button type="button" class="rte__btn" data-cmd="strikeThrough" title="Strikethrough" aria-label="Strikethrough"><span style="text-decoration:line-through;">S</span></button>
      <span class="rte__sep" aria-hidden="true"></span>
      <button type="button" class="rte__btn" data-cmd="insertUnorderedList" title="Bullet list" aria-label="Bullet list"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg></button>
      <button type="button" class="rte__btn" data-cmd="insertOrderedList" title="Numbered list" aria-label="Numbered list"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="10" y1="6" x2="21" y2="6"></line><line x1="10" y1="12" x2="21" y2="12"></line><line x1="10" y1="18" x2="21" y2="18"></line><path d="M4 6h1v4"></path><path d="M4 10h2"></path><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"></path></svg></button>
      <span class="rte__sep" aria-hidden="true"></span>
      <button type="button" class="rte__btn" data-cmd="justifyLeft" title="Align left" aria-label="Align left"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" y1="6" x2="3" y2="6"></line><line x1="15" y1="12" x2="3" y2="12"></line><line x1="17" y1="18" x2="3" y2="18"></line></svg></button>
      <button type="button" class="rte__btn" data-cmd="justifyCenter" title="Align center" aria-label="Align center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" y1="6" x2="3" y2="6"></line><line x1="17" y1="12" x2="7" y2="12"></line><line x1="19" y1="18" x2="5" y2="18"></line></svg></button>
      <button type="button" class="rte__btn" data-cmd="justifyRight" title="Align right" aria-label="Align right"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" y1="6" x2="3" y2="6"></line><line x1="21" y1="12" x2="9" y2="12"></line><line x1="21" y1="18" x2="7" y2="18"></line></svg></button>
      <span class="rte__sep" aria-hidden="true"></span>
      <button type="button" class="rte__btn" data-js="rte-link" title="Insert link" aria-label="Insert link"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg></button>
      <button type="button" class="rte__btn" data-cmd="removeFormat" title="Clear formatting" aria-label="Clear formatting">Clear</button>
      ${enableIcons ? `<span style="position:relative;display:inline-flex;">
        <button type="button" class="rte__btn" data-js="rte-icon-toggle" title="Insert icon" aria-label="Insert icon" aria-expanded="false" style="display:inline-flex;align-items:center;gap:4px;">${iconSvg('truck', 'icon--sm')}<span>Icon</span></button>
        <div data-js="rte-icon-popover" hidden style="position:absolute;top:calc(100% + 6px);right:0;z-index:100;width:248px;padding:8px;background:var(--color-surface);border:1px solid var(--color-stone);border-radius:12px;box-shadow:0 12px 28px rgba(0,0,0,0.12);display:grid;grid-template-columns:repeat(5,1fr);gap:4px;">
          <button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="truck" title="Truck / Shipping ({icon:truck})" aria-label="Insert Truck / Shipping icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('truck', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="refresh" title="Returns / Exchange ({icon:refresh})" aria-label="Insert Returns / Exchange icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('refresh', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="shield-check" title="Warranty / Verified ({icon:shield-check})" aria-label="Insert Warranty / Verified icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('shield-check', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="package" title="Package / Parcel ({icon:package})" aria-label="Insert Package / Parcel icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('package', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="lock" title="Secure ({icon:lock})" aria-label="Insert Secure icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('lock', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="check" title="Checkmark ({icon:check})" aria-label="Insert Checkmark icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('check', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="credit-card" title="Card / Payment ({icon:credit-card})" aria-label="Insert Card / Payment icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('credit-card', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="tag" title="Tag / Offer ({icon:tag})" aria-label="Insert Tag / Offer icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('tag', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="leaf" title="Eco / Organic ({icon:leaf})" aria-label="Insert Eco / Organic icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('leaf', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="heart" title="Care / Love ({icon:heart})" aria-label="Insert Care / Love icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('heart', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="star" title="Quality / Star ({icon:star})" aria-label="Insert Quality / Star icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('star', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="map-pin" title="Location / Store ({icon:map-pin})" aria-label="Insert Location / Store icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('map-pin', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="phone" title="Phone / Call ({icon:phone})" aria-label="Insert Phone / Call icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('phone', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="mail" title="Email ({icon:mail})" aria-label="Insert Email icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('mail', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="message-circle" title="Chat / Support ({icon:message-circle})" aria-label="Insert Chat / Support icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('message-circle', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="bag" title="Shopping bag ({icon:bag})" aria-label="Insert Shopping bag icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('bag', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="dollar" title="Price / Value ({icon:dollar})" aria-label="Insert Price / Value icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('dollar', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="alert-circle" title="Notice / Info ({icon:alert-circle})" aria-label="Insert Notice / Info icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('alert-circle', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="external-link" title="External link ({icon:external-link})" aria-label="Insert External link icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('external-link', 'icon--sm')}</button><button type="button" class="rte__btn" data-js="rte-insert-icon" data-icon="scissors" title="Care / Tailoring ({icon:scissors})" aria-label="Insert Care / Tailoring icon" style="height:36px;padding:0;display:grid;place-items:center;">${iconSvg('scissors', 'icon--sm')}</button>
        </div>
      </span>` : ''}
      <button type="button" class="rte__btn rte__btn--code" data-js="rte-code-toggle" title="Toggle HTML source">&lt;/&gt;</button>
    </div>
    <div class="rte__body" contenteditable="true" data-js="rte-editor" data-placeholder="${escapeHtml(placeholder)}" role="textbox" aria-multiline="true" aria-label="Product description editor">${initialHtml}</div>
    <textarea class="rte__source" data-js="rte-source" hidden aria-label="HTML source editor"></textarea>
    <div class="rte__footer">
      <span data-js="rte-mode">Visual editor</span>
      <span data-js="rte-stats">0 words &middot; 0 chars</span>
    </div>
  `;

  const hidden = qs('[data-js="rte-value"]', containerEl);
  const editor = qs('[data-js="rte-editor"]', containerEl);
  const source = qs('[data-js="rte-source"]', containerEl);
  const stats = qs('[data-js="rte-stats"]', containerEl);
  const modeLabel = qs('[data-js="rte-mode"]', containerEl);
  const codeBtn = qs('[data-js="rte-code-toggle"]', containerEl);
  const blockSel = qs('[data-js="rte-block"]', containerEl);
  const iconToggleBtn = qs('[data-js="rte-icon-toggle"]', containerEl);
  const iconPopover = qs('[data-js="rte-icon-popover"]', containerEl);
  if (iconPopover) iconPopover.style.display = 'none';
  let savedIconRange = null;
  const closeIconPopover = () => {
    if (!iconPopover) return;
    iconPopover.hidden = true;
    iconPopover.style.display = 'none';
    iconToggleBtn?.setAttribute('aria-expanded', 'false');
  };
  const saveIconSelection = () => {
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0 && editor?.contains(sel.anchorNode)) {
      savedIconRange = sel.getRangeAt(0).cloneRange();
    }
  };

  const sync = () => {
    const rawHtml = isCodeView ? source.value : editor.innerHTML;
    const clean = sanitizeRichHtml(rawHtml);
    hidden.value = clean;
    const tmp = document.createElement('div');
    tmp.innerHTML = clean;
    const text = (tmp.textContent || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    if (stats) stats.textContent = `${words} ${words === 1 ? 'word' : 'words'} · ${text.length} chars`;
    return clean;
  };

  const updateToolbarState = () => {
    if (isCodeView) return;
    ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach((cmd) => {
      const btn = qs(`[data-cmd="${cmd}"]`, containerEl);
      try {
        btn?.classList.toggle('is-active', document.queryCommandState(cmd));
      } catch { /* ignore */ }
    });
  };

  containerEl.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-js="rte-icon-toggle"], [data-js="rte-insert-icon"]')) {
      if (!isCodeView) saveIconSelection();
      e.preventDefault();
      return;
    }
    const btn = e.target.closest('[data-cmd], [data-js="rte-link"]');
    if (btn && !isCodeView) e.preventDefault();
  });

  containerEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="rte-icon-toggle"]')) {
      if (!iconPopover) return;
      const willOpen = iconPopover.hidden;
      iconPopover.hidden = !willOpen;
      iconPopover.style.display = willOpen ? 'grid' : 'none';
      iconToggleBtn?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      return;
    }
    const insertIconBtn = e.target.closest('[data-js="rte-insert-icon"]');
    if (insertIconBtn) {
      const token = `{icon:${insertIconBtn.dataset.icon}} `;
      closeIconPopover();
      if (isCodeView && source) {
        const start = source.selectionStart ?? source.value.length;
        const end = source.selectionEnd ?? start;
        source.value = source.value.slice(0, start) + token + source.value.slice(end);
        source.selectionStart = source.selectionEnd = start + token.length;
        source.focus();
      } else if (editor) {
        editor.focus();
        if (savedIconRange) {
          const sel = window.getSelection?.();
          sel?.removeAllRanges();
          sel?.addRange(savedIconRange);
          savedIconRange = null;
        }
        document.execCommand('insertText', false, token);
      }
      sync();
      return;
    }
    if (e.target.closest('[data-js="rte-code-toggle"]')) {
      isCodeView = !isCodeView;
      codeBtn?.classList.toggle('is-active', isCodeView);
      if (isCodeView) {
        source.value = sanitizeRichHtml(editor.innerHTML);
        editor.hidden = true;
        source.hidden = false;
        if (modeLabel) modeLabel.textContent = 'HTML source';
        source.focus();
      } else {
        editor.innerHTML = sanitizeRichHtml(source.value);
        source.hidden = true;
        editor.hidden = false;
        if (modeLabel) modeLabel.textContent = 'Visual editor';
        editor.focus();
      }
      qsa('[data-cmd], [data-js="rte-link"], [data-js="rte-block"]', containerEl).forEach((el) => {
        el.disabled = isCodeView;
      });
      sync();
      return;
    }

    if (isCodeView) return;

    const cmdBtn = e.target.closest('[data-cmd]');
    if (cmdBtn) {
      editor.focus();
      document.execCommand(cmdBtn.dataset.cmd, false, null);
      sync();
      updateToolbarState();
      return;
    }

    if (e.target.closest('[data-js="rte-link"]')) {
      editor.focus();
      const url = window.prompt('Enter link URL (https://...):', 'https://');
      if (url && /^https?:\/\//i.test(url.trim())) {
        document.execCommand('createLink', false, url.trim());
        sync();
      }
    }
  });

  blockSel?.addEventListener('change', () => {
    if (isCodeView) return;
    editor.focus();
    document.execCommand('formatBlock', false, blockSel.value);
    sync();
  });

  editor?.addEventListener('input', () => {
    sync();
    updateToolbarState();
  });
  editor?.addEventListener('keyup', updateToolbarState);
  editor?.addEventListener('mouseup', updateToolbarState);
  source?.addEventListener('input', sync);

  sync();

  return { getHtml: sync };
}

function openProductMediaPicker({ mode = 'single', allowVideo = false, title = '', subtitle = '', selected = [], onConfirm }) {
  const isMulti = mode === 'multi';
  const PAGE_SIZE = 24;
  const picked = new Map();
  const getItems = () => {
    const all = getAllMediaItems();
    return allowVideo ? all : all.filter((m) => m.type === 'photo');
  };
  const initialAll = getItems();
  (Array.isArray(selected) ? selected : []).forEach((entry) => {
    if (!entry) return;
    if (typeof entry === 'string') {
      const found = initialAll.find((m) => mediaItemProductValue(m) === entry || m.src === entry);
      picked.set(entry, {
        value: entry,
        type: found?.type || 'photo',
        src: found?.src || entry,
        poster: found?.poster || '',
        label: found?.title || '',
      });
    } else if (entry.value || entry.src) {
      const val = entry.value || entry.src;
      picked.set(val, {
        value: val,
        type: entry.type || 'photo',
        src: entry.src || val,
        poster: entry.poster || '',
        label: entry.label || entry.title || '',
      });
    }
  });

  let activeTab = 'gallery';
  let typeFilter = 'all';
  let query = '';
  let visibleCount = PAGE_SIZE;

  const modalTitle = title || (isMulti ? (allowVideo ? 'Select gallery media' : 'Select gallery images') : 'Select product image');
  const modalSub =
    subtitle ||
    (isMulti
      ? (allowVideo
          ? 'Choose photos and videos from your Gallery or upload new ones.'
          : 'Choose multiple photos from your Gallery or upload new ones.')
      : 'Choose a thumbnail photo from your Gallery or upload a new one.');

  openCatalogModal({
    title: modalTitle,
    subtitle: modalSub,
    bodyHtml: `<div class="gmp" data-js="gmp-root"></div>`,
    onMount: (body) => {
      const dialog = body.closest('.admin-modal__dialog');
      dialog?.classList.add('admin-modal__dialog--picker');
      const modalRoot = qs('[data-js="gmp-root"]', body);
      if (!modalRoot) return;

      const updateFooter = () => {
        const countEl = qs('[data-js="gmp-count"]', modalRoot);
        const confirmBtn = qs('[data-js="gmp-confirm"]', modalRoot);
        const n = picked.size;
        const unit = allowVideo ? (n === 1 ? 'item' : 'items') : (n === 1 ? 'image' : 'images');
        if (countEl) {
          countEl.textContent = n === 0 ? 'None selected' : `${n} ${unit} selected`;
        }
        if (confirmBtn) {
          confirmBtn.disabled = n === 0;
          confirmBtn.textContent = isMulti
            ? (n > 0 ? `Add ${n} ${unit}` : (allowVideo ? 'Add media' : 'Add images'))
            : 'Set product image';
        }
      };

      const renderGrid = () => {
        const gridEl = qs('[data-js="gmp-grid"]', modalRoot);
        const moreEl = qs('[data-js="gmp-load-more-wrap"]', modalRoot);
        if (!gridEl) return;
        const q = query.trim().toLowerCase();
        const items = getItems().filter((m) => {
          if (allowVideo && typeFilter !== 'all' && m.type !== typeFilter) return false;
          if (!q) return true;
          const hay = `${m.title || ''} ${m.fileName || ''} ${(m.tags || []).join(' ')} ${m.folder || ''} ${m.type || ''}`.toLowerCase();
          return hay.includes(q);
        });
        if (!items.length) {
          gridEl.innerHTML = `<div class="gmp-empty">${iconSvg(typeFilter === 'video' ? 'video' : 'image', 'icon--lg')}<p>No matching ${allowVideo ? (typeFilter === 'all' ? 'media' : `${typeFilter}s`) : 'photos'} found.</p></div>`;
          if (moreEl) moreEl.innerHTML = '';
          return;
        }
        const slice = items.slice(0, visibleCount);
        gridEl.innerHTML = slice
          .map((m) => {
            const val = mediaItemProductValue(m);
            const isSel = picked.has(val);
            const isVid = m.type === 'video';
            const mediaHtml = isVid
              ? (m.poster
                  ? `<img src="${escapeHtml(assetUrl(m.poster))}" alt="${escapeHtml(m.title || 'Video')}" loading="lazy">`
                  : `<video src="${escapeHtml(assetUrl(m.src))}" muted playsinline preload="metadata" aria-hidden="true"></video>`)
              : `<img src="${escapeHtml(assetUrl(m.thumb || m.src))}" alt="${escapeHtml(m.alt || m.title || '')}" loading="lazy">`;
            return `
              <button
                type="button"
                class="gmp-tile ${isVid ? 'gmp-tile--video' : ''} ${isSel ? 'is-selected' : ''}"
                data-js="gmp-tile"
                data-val="${escapeHtml(val)}"
                data-type="${escapeHtml(m.type || 'photo')}"
                data-src="${escapeHtml(m.src || val)}"
                data-poster="${escapeHtml(m.poster || '')}"
                data-label="${escapeHtml(m.title || '')}"
                title="${escapeHtml(m.title || m.fileName || (isVid ? 'Video' : 'Photo'))}"
                aria-pressed="${isSel}"
              >
                ${mediaHtml}
                ${isVid ? `<span class="gmp-play" aria-hidden="true">${iconSvg('play', 'icon--sm')}</span>` : ''}
                <span class="gmp-check" aria-hidden="true">${iconSvg('check', 'icon--sm')}</span>
              </button>
            `;
          })
          .join('');
        if (moreEl) {
          const remaining = items.length - slice.length;
          const noun = allowVideo ? (items.length === 1 ? 'item' : 'items') : (items.length === 1 ? 'photo' : 'photos');
          moreEl.innerHTML = `
            <span class="admin-card__sub">Showing ${slice.length} of ${items.length} ${noun}</span>
            ${
              remaining > 0
                ? `<button type="button" class="btn btn--secondary btn--sm" data-js="gmp-load-more">Load more (${Math.min(remaining, PAGE_SIZE)} more)</button>`
                : ''
            }
          `;
        }
      };

      const readFileAsDataUrl = (file) =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });

      const handleUploads = async (fileList) => {
        const files = Array.from(fileList || []).filter((f) => {
          const isImg = f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/i.test(f.name);
          const isVid = allowVideo && (f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(f.name));
          return isImg || isVid;
        });
        if (!files.length) {
          showToast(
            allowVideo
              ? 'Select valid photo or video files (JPG, PNG, WebP, GIF, SVG, MP4, WebM, MOV).'
              : 'Select valid image files (JPG, PNG, WebP, GIF, SVG).'
          );
          return;
        }
        const statusEl = qs('[data-js="gmp-upload-status"]', modalRoot);
        if (statusEl) statusEl.textContent = `Uploading ${files.length} ${files.length === 1 ? 'file' : 'files'}...`;

        const customList = getCustomMedia();
        const uploadedEntries = [];
        const toProcess = isMulti ? files : [files[0]];
        let usedSessionVideo = false;

        for (const file of toProcess) {
          try {
            const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name);
            const mediaType = isVid ? 'video' : 'photo';
            let mediaSrc = '';
            let serverUrl = '';
            const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            if (csrf) {
              const fd = new FormData();
              fd.append('file', file);
              const upRes = await fetch('/api/v1/media/upload', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
                body: fd,
              });
              const upData = await upRes.json().catch(() => ({}));
              if (!upRes.ok || !upData.ok || !upData.media?.url) {
                throw new Error(upData.message || upData.error || 'Upload failed');
              }
              mediaSrc = upData.media.url;
              serverUrl = upData.media.url;
            } else if (isVid && file.size > 4 * 1024 * 1024) {
              mediaSrc = URL.createObjectURL(file);
              usedSessionVideo = true;
            } else {
              mediaSrc = await readFileAsDataUrl(file);
            }
            const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || `Uploaded ${mediaType}`;
            const prettyTitle = baseName.replace(/\b\w/g, (ch) => ch.toUpperCase());
            const ext = (file.name.split('.').pop() || (isVid ? 'mp4' : 'webp')).toLowerCase();
            const slug = slugify(baseName) || mediaType;
            const mediaId = `MED-${Math.floor(100000 + Math.random() * 900000)}`;
            const generatedUrl = isVid ? `assets/video/${slug}.${ext}` : `assets/img/uploads/${slug}.${ext}`;

            let dims = '';
            if (!isVid) {
              dims = await new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve(img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight} px` : '');
                img.onerror = () => resolve('');
                img.src = mediaSrc;
              });
            }

            customList.unshift({
              id: mediaId,
              title: prettyTitle,
              type: mediaType,
              folder: 'Products',
              src: mediaSrc,
              copyValue: generatedUrl,
              mediaUrl: generatedUrl,
              fileName: file.name,
              fileSize: file.size,
              dimensions: dims,
              alt: isVid ? '' : prettyTitle,
              poster: '',
              description: '',
              tags: ['product'],
              createdAt: new Date().toISOString(),
            });
            uploadedEntries.push({
              value: mediaSrc,
              type: mediaType,
              src: mediaSrc,
              poster: '',
              label: prettyTitle,
            });
          } catch {
            showToast(`Could not upload "${file.name}".`);
          }
        }

        if (!uploadedEntries.length) {
          if (statusEl) statusEl.textContent = '';
          return;
        }

        saveCustomMedia(customList);
        if (!isMulti) picked.clear();
        uploadedEntries.forEach((entry) => picked.set(entry.value, entry));
        showToast(
          usedSessionVideo
            ? `Uploaded ${uploadedEntries.length} file(s). Large video stays active for this session.`
            : `Uploaded ${uploadedEntries.length} ${uploadedEntries.length === 1 ? 'file' : 'files'} to Gallery.`
        );
        activeTab = 'gallery';
        typeFilter = 'all';
        query = '';
        visibleCount = PAGE_SIZE;
        renderShell();
      };

      const renderShell = () => {
        modalRoot.innerHTML = `
          <div class="gmp-tabs" role="tablist" aria-label="Media source">
            <button type="button" role="tab" class="gmp-tab ${activeTab === 'gallery' ? 'is-active' : ''}" aria-selected="${activeTab === 'gallery'}" data-js="gmp-tab" data-tab="gallery">
              ${iconSvg('grid', 'icon--sm')}<span>Gallery</span>
            </button>
            <button type="button" role="tab" class="gmp-tab ${activeTab === 'upload' ? 'is-active' : ''}" aria-selected="${activeTab === 'upload'}" data-js="gmp-tab" data-tab="upload">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
              <span>Upload new</span>
            </button>
          </div>

          ${
            activeTab === 'gallery'
              ? `
                <div class="gmp-controls">
                  <div class="gmp-search">
                    ${iconSvg('search', 'icon--sm')}
                    <input type="search" class="gmp-search__input" data-js="gmp-search" value="${escapeHtml(query)}" placeholder="Search gallery ${allowVideo ? 'photos & videos' : 'photos'} by title or tag..." aria-label="Search gallery media">
                  </div>
                  ${
                    allowVideo
                      ? `
                        <div class="gmp-filter-pills" role="group" aria-label="Filter media type">
                          ${['all', 'photo', 'video']
                            .map(
                              (t) => `<button type="button" class="gmp-filter-pill ${typeFilter === t ? 'is-active' : ''}" data-js="gmp-type-filter" data-filter="${t}">${t === 'all' ? 'All' : t === 'photo' ? 'Photos' : 'Videos'}</button>`
                            )
                            .join('')}
                        </div>
                      `
                      : ''
                  }
                </div>
                <div class="gmp-scroll">
                  <div class="gmp-grid" data-js="gmp-grid"></div>
                  <div class="gmp-load-more" data-js="gmp-load-more-wrap"></div>
                </div>
              `
              : `
                <div class="gmp-scroll gmp-scroll--center">
                  <div class="gmp-upload-zone" data-js="gmp-dropzone" tabindex="0" role="button" aria-label="Upload ${allowVideo ? 'photo or video' : 'image'} files">
                    <input type="file" class="visually-hidden" data-js="gmp-file-input" accept="${allowVideo ? 'image/*,video/*' : 'image/*'}" ${isMulti ? 'multiple' : ''}>
                    <span class="gmp-upload-zone__icon" aria-hidden="true">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                    </span>
                    <p class="gmp-upload-zone__title">Drop ${allowVideo ? 'photos or videos' : (isMulti ? 'photos' : 'a photo')} here, or click to browse</p>
                    <p class="admin-card__sub">${allowVideo ? 'JPG, PNG, WebP, GIF, SVG, MP4, WebM, or MOV' : 'JPG, PNG, WebP, GIF, or SVG'} &middot; Automatically saved to Gallery</p>
                    <button type="button" class="btn btn--secondary btn--sm" data-js="gmp-browse-btn">Choose ${isMulti ? 'files' : 'file'}</button>
                    <p class="admin-card__sub gmp-upload-status" data-js="gmp-upload-status"></p>
                  </div>
                </div>
              `
          }

          <div class="gmp-footer">
            <span class="admin-card__sub" data-js="gmp-count"></span>
            <div class="gmp-footer__actions">
              <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
              <button type="button" class="btn btn--primary btn--sm" data-js="gmp-confirm"></button>
            </div>
          </div>
        `;

        if (activeTab === 'gallery') {
          renderGrid();
          qs('[data-js="gmp-search"]', modalRoot)?.addEventListener('input', (ev) => {
            query = ev.target.value;
            visibleCount = PAGE_SIZE;
            renderGrid();
          });
        } else {
          const dropzone = qs('[data-js="gmp-dropzone"]', modalRoot);
          const fileInput = qs('[data-js="gmp-file-input"]', modalRoot);
          fileInput?.addEventListener('change', (ev) => handleUploads(ev.target.files));
          dropzone?.addEventListener('click', (ev) => {
            if (ev.target.closest('input')) return;
            fileInput?.click();
          });
          dropzone?.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              fileInput?.click();
            }
          });
          ['dragenter', 'dragover'].forEach((evt) => {
            dropzone?.addEventListener(evt, (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              dropzone.classList.add('is-dragover');
            });
          });
          ['dragleave', 'drop'].forEach((evt) => {
            dropzone?.addEventListener(evt, (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (evt === 'drop' || !dropzone.contains(ev.relatedTarget)) {
                dropzone.classList.remove('is-dragover');
              }
            });
          });
          dropzone?.addEventListener('drop', (ev) => handleUploads(ev.dataTransfer?.files));
        }

        updateFooter();
      };

      const entryFromTile = (tile) => ({
        value: tile.dataset.val || '',
        type: tile.dataset.type || 'photo',
        src: tile.dataset.src || tile.dataset.val || '',
        poster: tile.dataset.poster || '',
        label: tile.dataset.label || '',
      });

      modalRoot.onclick = (ev) => {
        const tabBtn = ev.target.closest('[data-js="gmp-tab"]');
        if (tabBtn) {
          activeTab = tabBtn.dataset.tab || 'gallery';
          renderShell();
          return;
        }
        const filterBtn = ev.target.closest('[data-js="gmp-type-filter"]');
        if (filterBtn) {
          typeFilter = filterBtn.dataset.filter || 'all';
          visibleCount = PAGE_SIZE;
          qsa('[data-js="gmp-type-filter"]', modalRoot).forEach((el) => {
            el.classList.toggle('is-active', el === filterBtn);
          });
          renderGrid();
          return;
        }
        if (ev.target.closest('[data-js="gmp-load-more"]')) {
          visibleCount += PAGE_SIZE;
          renderGrid();
          return;
        }
        const tile = ev.target.closest('[data-js="gmp-tile"]');
        if (tile) {
          const entry = entryFromTile(tile);
          if (!entry.value) return;
          if (isMulti) {
            if (picked.has(entry.value)) picked.delete(entry.value);
            else picked.set(entry.value, entry);
            tile.classList.toggle('is-selected', picked.has(entry.value));
            tile.setAttribute('aria-pressed', String(picked.has(entry.value)));
          } else {
            picked.clear();
            picked.set(entry.value, entry);
            qsa('[data-js="gmp-tile"]', modalRoot).forEach((el) => {
              const active = el === tile;
              el.classList.toggle('is-selected', active);
              el.setAttribute('aria-pressed', String(active));
            });
          }
          updateFooter();
          return;
        }
        if (ev.target.closest('[data-js="gmp-confirm"]')) {
          if (picked.size === 0) return;
          if (typeof onConfirm === 'function') onConfirm(Array.from(picked.values()));
          closeCatalogModal();
        }
      };

      modalRoot.ondblclick = (ev) => {
        if (isMulti) return;
        const tile = ev.target.closest('[data-js="gmp-tile"]');
        if (!tile) return;
        const entry = entryFromTile(tile);
        if (!entry.value) return;
        if (typeof onConfirm === 'function') onConfirm([entry]);
        closeCatalogModal();
      };

      renderShell();
    },
  });
}

function renderProductFormView(root, { isEdit = false } = {}) {
  const products = getProductsList();
  const productId = isEdit ? new URLSearchParams(window.location.search).get('id') || '' : '';
  const existing = isEdit ? products.find((p) => (p.dbId != null && String(p.dbId) === productId) || p.id === productId || p.slug === productId) : null;
  const titleEl = qs('[data-js="admin-page-title"]');
  const subEl = qs('[data-js="admin-page-subtitle"]');

  if (isEdit && !existing) {
    if (titleEl) titleEl.textContent = 'Product not found';
    if (subEl) subEl.textContent = productId ? `No product matched "${productId}".` : 'No product ID specified.';
    root.innerHTML = `
      <div class="admin-card" style="align-items:flex-start;">
        <h2 class="admin-card__title">Product not found</h2>
        <p class="text-muted">Return to the Products catalog to select an existing product to edit.</p>
        <a class="btn btn--primary btn--sm" href="products.html">Back to products</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    document.title = `Edit ${existing.name} – Wovenly Admin`;
    if (titleEl) titleEl.textContent = `Edit ${existing.name}`;
    if (subEl) subEl.textContent = `Slug: ${existing.id} · ${existing.category}`;
  }

  let thumbnailImage = existing?.images?.[0] || '';
  const existingGalleryPhotos = (existing?.images?.length ? existing.images.slice(1) : []).map((img) => ({
    type: 'photo',
    value: img,
    src: img,
    poster: '',
    label: '',
  }));
  const existingVideos = Array.isArray(existing?.videos)
    ? existing.videos
        .map((v) =>
          typeof v === 'string'
            ? { type: 'video', value: v, src: v, poster: '', label: '' }
            : (v?.src ? { type: 'video', value: v.src, src: v.src, poster: v.poster || '', label: v.label || '' } : null)
        )
        .filter(Boolean)
    : existing?.video
      ? [{ type: 'video', value: existing.video, src: existing.video, poster: '', label: 'Product video' }]
      : [];
  let galleryItems = [...existingGalleryPhotos, ...existingVideos];
  const initialColors = existing?.colors?.length
    ? existing.colors.map((c) => ({ ...c }))
    : [{ name: 'Sage', key: 'sage', hex: '#9DB5A5' }];
  // Keep section "2. Product videos" available for additional manual video URLs
  const initialVideos = [];
  let allCategoryRows = buildCategoryTreeRows(getCategoriesList());
  const initialSelectedCats = new Set(
    Array.isArray(existing?.categories) && existing.categories.length
      ? existing.categories
      : existing?.category
        ? [existing.category]
        : []
  );
  const initialTagsStr = Array.isArray(existing?.tags) ? existing.tags.join(', ') : '';
  let allBrandRows = buildCategoryTreeRows(getBrandsList());
  const initialSelectedBrands = new Set(
    Array.isArray(existing?.brands) && existing.brands.length
      ? existing.brands
      : existing?.brand
        ? [existing.brand]
        : []
  );
  const initialStock = existing?.stock || { XS: 5, S: 10, M: 12, L: 8, XL: 5 };
  const isOneSize = existing?.sizes?.length === 1 && existing.sizes[0] === 'One size';
  const prodSettings = getSettings().productSettings || getSettings().products || {};
  const weightUnit = prodSettings.weightUnit || 'g';
  const dimUnit = prodSettings.dimensionsUnit || 'cm';
  const initialProductType = ['simple', 'variable', 'grouped', 'affiliate'].includes(existing?.productType)
    ? existing.productType
    : 'simple';
  const initialInv = existing?.inventory || {};
  const initialShip = existing?.shipping || {};
  const initialLinked = existing?.linkedProducts || {};
  const initialExt = existing?.external || {};
  const initialAdv = existing?.advanced || {};
  const initialSaleSchedule = existing?.saleSchedule || {};
  const hasSaleSchedule = Boolean(initialSaleSchedule.from || initialSaleSchedule.to);
  const initialVariations = Array.isArray(existing?.variations) ? existing.variations : [];
  const otherProducts = products.filter((p) => !existing || p.id !== existing.id);
  const catalogAttributes = getAttributesList();

  // Build initial selected attribute state from saved attributes (or legacy colors/sizes)
  const selectedAttrs = [];
  const seedAttrIds = new Set();
  if (Array.isArray(existing?.attributes) && existing.attributes.length) {
    existing.attributes.forEach((a) => {
      const def = catalogAttributes.find(
        (d) => d.id === a.id || (a.name && d.name.toLowerCase() === String(a.name).toLowerCase())
      );
      if (!def || seedAttrIds.has(def.id)) return;
      seedAttrIds.add(def.id);
      selectedAttrs.push({
        id: def.id,
        values: Array.isArray(a.values) ? [...a.values] : [],
        variation: a.variation !== false,
      });
    });
  }
  if (!seedAttrIds.has('color') && Array.isArray(existing?.colors) && existing.colors.length) {
    const colorDef = catalogAttributes.find((d) => d.id === 'color');
    if (colorDef) {
      const vals = existing.colors.map((c) => c.name).filter(Boolean);
      if (vals.length) {
        seedAttrIds.add('color');
        selectedAttrs.push({ id: 'color', values: vals, variation: true });
      }
    }
  }
  if (!seedAttrIds.has('size') && Array.isArray(existing?.sizes) && existing.sizes.length) {
    const sizeDef = catalogAttributes.find((d) => d.id === 'size');
    if (sizeDef) {
      seedAttrIds.add('size');
      selectedAttrs.push({ id: 'size', values: [...existing.sizes], variation: true });
    }
  }

  const renderAttrPickerHtml = () => {
    const usedIds = new Set(selectedAttrs.map((a) => a.id));
    const available = catalogAttributes.filter((a) => !usedIds.has(a.id));
    return `
      <div class="pi-attr-toolbar">
        <select class="field__input field__select pi-attr-select" data-js="pi-attr-select" aria-label="Select attribute">
          <option value="">${available.length ? 'Select an attribute...' : 'All attributes added'}</option>
          ${available
            .map(
              (a) =>
                `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (${(a.values || []).length} terms)</option>`
            )
            .join('')}
        </select>
        <button type="button" class="btn btn--secondary btn--sm" data-js="pi-add-selected-attr" ${available.length ? '' : 'disabled'}>
          ${iconSvg('plus', 'icon--sm')}<span>Add</span>
        </button>
        <a class="btn btn--ghost btn--sm pi-attr-manage" href="attributes.html" target="_blank" rel="noopener">Manage attributes</a>
      </div>
      ${
        selectedAttrs.length
          ? `<div class="pi-attr-cards">
              ${selectedAttrs
                .map((sel) => {
                  const def = catalogAttributes.find((d) => d.id === sel.id);
                  if (!def) return '';
                  const chosen = new Set(sel.values.map((v) => String(v).toLowerCase()));
                  const terms = Array.isArray(def.values) ? def.values : [];
                  return `
                    <div class="pi-attr-card" data-attr-id="${escapeHtml(def.id)}">
                      <div class="pi-attr-card__head">
                        <div class="pi-attr-card__title-row">
                          <strong class="pi-attr-card__name">${escapeHtml(def.name)}</strong>
                          <span class="status-pill status-pill--shipped">${def.type === 'swatch' ? 'Swatch' : 'Text'}</span>
                        </div>
                        <div class="pi-attr-card__controls">
                          <label class="checkbox pi-attr-var">
                            <input type="checkbox" class="checkbox__input" data-js="pi-attr-var-toggle" data-attr-id="${escapeHtml(def.id)}" ${sel.variation ? 'checked' : ''}>
                            <span>Used for variations</span>
                          </label>
                          <button type="button" class="icon-action icon-action--danger" data-js="pi-remove-attr-card" data-attr-id="${escapeHtml(def.id)}" aria-label="Remove ${escapeHtml(def.name)}">
                            ${iconSvg('trash', 'icon--sm')}
                          </button>
                        </div>
                      </div>
                      <div class="pi-attr-values">
                        ${
                          terms.length
                            ? terms
                                .map((t) => {
                                  const label = t.label || '';
                                  const isOn = chosen.has(label.toLowerCase());
                                  const dot =
                                    def.type === 'swatch' && t.hex
                                      ? `<span class="pi-attr-swatch" style="background-color:${escapeHtml(t.hex)};" aria-hidden="true"></span>`
                                      : '';
                                  return `
                                    <button type="button" class="pi-attr-pill ${isOn ? 'is-selected' : ''}" data-js="pi-toggle-attr-val" data-attr-id="${escapeHtml(def.id)}" data-val="${escapeHtml(label)}" aria-pressed="${isOn}">
                                      ${dot}<span>${escapeHtml(label)}</span>
                                    </button>
                                  `;
                                })
                                .join('')
                            : `<span class="admin-card__sub">No terms defined yet in Attributes.</span>`
                        }
                      </div>
                      ${
                        terms.length
                          ? `<div class="pi-attr-card__foot">
                              <button type="button" class="btn btn--ghost btn--sm" data-js="pi-attr-select-all" data-attr-id="${escapeHtml(def.id)}">Select all</button>
                              <button type="button" class="btn btn--ghost btn--sm" data-js="pi-attr-clear" data-attr-id="${escapeHtml(def.id)}">Clear</button>
                              <span class="admin-card__sub" style="margin-inline-start:auto;">${sel.values.length} selected</span>
                            </div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<div class="pi-attr-empty"><p class="admin-card__sub">Choose an attribute above to assign its values from your <strong>Attributes</strong> submenu.</p></div>`
      }
    `;
  };

  const renderVariationRow = (v) => `
    <div class="repeat-row pi-var-row" data-var-row>
      <div class="pi-var-fields">
        <input class="admin-input" type="text" data-var-label value="${escapeHtml(v.label || '')}" placeholder="Variation (e.g. Sage / M)">
        <input class="admin-input" type="text" data-var-sku value="${escapeHtml(v.sku || '')}" placeholder="SKU">
        <input class="admin-input" type="number" step="0.01" min="0" data-var-price value="${escapeHtml(v.price != null && v.price !== '' ? (Number(v.price) / 100).toFixed(2) : '')}" placeholder="Price ($)">
        <input class="admin-input" type="number" min="0" data-var-stock value="${escapeHtml(v.stock ?? 0)}" placeholder="Qty">
      </div>
      <button type="button" class="icon-action icon-action--danger" data-js="remove-repeat-row" aria-label="Remove variation">${iconSvg('trash', 'icon--sm')}</button>
    </div>
  `;

  const linkedState = {
    grouped: Array.isArray(initialLinked.grouped) ? [...initialLinked.grouped] : [],
    upsells: Array.isArray(initialLinked.upsells) ? [...initialLinked.upsells] : [],
    crossSells: Array.isArray(initialLinked.crossSells) ? [...initialLinked.crossSells] : [],
  };

  const renderLinkedRowsHtml = (kind) => {
    const ids = linkedState[kind] || [];
    if (!ids.length) {
      const label = kind === 'upsells' ? 'upsells' : kind === 'crossSells' ? 'cross-sells' : 'grouped products';
      return `<p class="admin-card__sub">No ${label} added yet.</p>`;
    }
    return `
      <ul class="item-picker-results">
        ${ids
          .map((pid) => {
            const p = otherProducts.find((item) => item.id === pid);
            if (!p) return '';
            return `
              <li class="item-picker-row">
                <img class="item-picker-row__thumb" src="${escapeHtml(productImgSrc(p.images?.[0] || ALL_IMAGE_STEMS[0], 480))}" alt="" width="48" height="60" loading="lazy">
                <div class="item-picker-row__info">
                  <p class="item-picker-row__title">${escapeHtml(p.name)}</p>
                  <p class="item-picker-row__meta">SKU: ${escapeHtml(p.id)} &middot; <strong>${escapeHtml(formatPrice(p.price))}</strong></p>
                </div>
                <button type="button" class="icon-action icon-action--danger" data-js="pi-remove-linked" data-link-kind="${kind}" data-product-id="${escapeHtml(p.id)}" aria-label="Remove ${escapeHtml(p.name)}">
                  ${iconSvg('trash', 'icon--sm')}
                </button>
              </li>
            `;
          })
          .join('')}
      </ul>
    `;
  };

  root.innerHTML = `
    <form class="product-form-layout" data-js="pf-form">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Basic info -->
        <section class="admin-card">
          <h2 class="admin-card__title">1. Basic information</h2>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="pf-name">Product name</label>
              <input id="pf-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Relaxed linen shirt" required>
            </div>
            <div class="field">
              <label class="field__label" for="pf-id">Slug</label>
              ${
                isEdit
                  ? `<div class="locked-field"><input id="pf-id" class="field__input locked-field__input" type="text" name="id" value="${escapeHtml(existing.id)}" readonly><button type="button" class="locked-field__icon" data-js="pf-slug-edit" aria-label="Edit slug" title="Edit slug" style="background:none;border:0;padding:4px;cursor:pointer;pointer-events:auto;color:var(--color-muted);display:inline-flex;align-items:center;border-radius:6px;">${iconSvg('edit', 'icon--sm')}</button></div>`
                  : `<input id="pf-id" class="field__input" type="text" name="id" value="" placeholder="auto-from-name">`
              }
            </div>
          </div>

          <div class="field">
            <label class="field__label">Description</label>
            <div class="rte" data-js="pf-rte"></div>
          </div>

          <div class="field">
            <label class="field__label">Product short description</label>
            <div class="rte rte--compact" data-js="pf-short-rte"></div>
          </div>
        </section>

        <!-- 2. Product information -->
        <section class="admin-card pi-card" data-js="pi-card">
          <div class="admin-card__head pi-card__head">
            <div>
              <h2 class="admin-card__title">2. Product information</h2>
              <p class="admin-card__sub">Configure type-specific pricing, inventory, shipping, attributes, and variations.</p>
            </div>
            <div class="pi-type-wrap">
              <label class="field__label pi-type-label" for="pf-product-type">Product type</label>
              <select id="pf-product-type" class="field__input field__select pi-type-select" name="productType" data-js="pf-product-type">
                <option value="simple" ${initialProductType === 'simple' ? 'selected' : ''}>Simple</option>
                <option value="variable" ${initialProductType === 'variable' ? 'selected' : ''}>Variable</option>
                <option value="grouped" ${initialProductType === 'grouped' ? 'selected' : ''}>Group</option>
                <option value="affiliate" ${initialProductType === 'affiliate' ? 'selected' : ''}>Affiliate</option>
              </select>
            </div>
          </div>

          <div class="pi-layout">
            <nav class="pi-tabs" role="tablist" aria-label="Product information sections">
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="general" data-types="simple,affiliate">General</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="inventory" data-types="simple,variable,grouped,affiliate">Inventory</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="shipping" data-types="simple,variable">Shipping</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="linked" data-types="simple,variable,grouped,affiliate">Linked products</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="attributes" data-types="simple,variable,grouped">Attributes</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="variations" data-types="variable">Variations</button>
              <button type="button" role="tab" class="pi-tab" data-js="pi-tab" data-tab="advanced" data-types="simple,variable,grouped,affiliate">Advanced</button>
            </nav>

            <div class="pi-panels">
              <!-- General -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="general">
                <div class="pi-affiliate-fields" data-js="pi-affiliate-fields" hidden>
                  <div class="editor-grid-2">
                    <div class="field">
                      <label class="field__label" for="pf-ext-url">Product URL</label>
                      <input id="pf-ext-url" class="field__input" type="url" name="externalUrl" value="${escapeHtml(initialExt.url || '')}" placeholder="https://partner.example/product">
                    </div>
                    <div class="field">
                      <label class="field__label" for="pf-ext-btn">Button text</label>
                      <input id="pf-ext-btn" class="field__input" type="text" name="externalButtonText" value="${escapeHtml(initialExt.buttonText || '')}" placeholder="Buy product">
                    </div>
                  </div>
                </div>
                <div class="editor-grid-2">
                  <div class="field">
                    <label class="field__label" for="pf-price">Regular price ($)</label>
                    <input id="pf-price" class="field__input" type="number" step="0.01" min="0" name="price" value="${escapeHtml(existing ? ((existing.comparePrice && existing.comparePrice > existing.price ? existing.comparePrice : existing.price) / 100).toFixed(2) : '')}" placeholder="68.00">
                  </div>
                  <div class="field">
                    <div class="pi-label-row">
                      <label class="field__label" for="pf-compare" style="margin:0;">Sale price ($)</label>
                      <button type="button" class="pi-schedule-btn" data-js="pf-sale-schedule-toggle" aria-expanded="${hasSaleSchedule ? 'true' : 'false'}">${hasSaleSchedule ? 'Cancel schedule' : 'Schedule'}</button>
                    </div>
                    <input id="pf-compare" class="field__input" type="number" step="0.01" min="0" name="salePrice" value="${escapeHtml(existing?.comparePrice && existing.comparePrice > existing.price ? (existing.price / 100).toFixed(2) : '')}" placeholder="Optional">
                  </div>
                </div>
                <div class="pi-sale-schedule" data-js="pf-sale-schedule" ${hasSaleSchedule ? '' : 'hidden'}>
                  <div class="editor-grid-2">
                    <div class="field">
                      <label class="field__label" for="pf-sale-from">Sale start date &amp; time</label>
                      <input id="pf-sale-from" class="field__input" type="datetime-local" name="saleFrom" value="${escapeHtml(initialSaleSchedule.from ? (initialSaleSchedule.from.length === 10 ? initialSaleSchedule.from + 'T00:00' : initialSaleSchedule.from.slice(0, 16)) : '')}">
                    </div>
                    <div class="field">
                      <label class="field__label" for="pf-sale-to">Sale end date &amp; time</label>
                      <input id="pf-sale-to" class="field__input" type="datetime-local" name="saleTo" value="${escapeHtml(initialSaleSchedule.to ? (initialSaleSchedule.to.length === 10 ? initialSaleSchedule.to + 'T23:59' : initialSaleSchedule.to.slice(0, 16)) : '')}">
                    </div>
                  </div>
                  <p class="admin-card__sub">Choose the exact date and time for flash sales. Leave blank for no limit.</p>
                </div>
                <p class="admin-card__sub">If a sale price is entered, regular price displays crossed out on the storefront.</p>
              </div>

              <!-- Inventory -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="inventory" hidden>
                <div class="field">
                  <label class="field__label" for="pf-sku">SKU</label>
                  <input id="pf-sku" class="field__input" type="text" name="sku" value="${escapeHtml(initialInv.sku || existing?.sku || '')}" placeholder="e.g. WV-LN-001">
                </div>
                <label class="checkbox" data-js="pi-manage-stock-wrap">
                  <input type="checkbox" class="checkbox__input" name="manageStock" data-js="pf-manage-stock" ${initialInv.manageStock ? 'checked' : ''}>
                  <span>Track stock quantity for this product</span>
                </label>
                <div class="editor-grid-3" data-js="pi-stock-managed" ${initialInv.manageStock ? '' : 'hidden'}>
                  <div class="field">
                    <label class="field__label" for="pf-stock-qty">Quantity</label>
                    <input id="pf-stock-qty" class="field__input" type="number" name="stockQty" value="${escapeHtml(initialInv.quantity ?? '')}" placeholder="0">
                  </div>
                  <div class="field">
                    <label class="field__label" for="pf-low-stock">Low stock threshold</label>
                    <input id="pf-low-stock" class="field__input" type="number" min="0" name="lowStockThreshold" value="${escapeHtml(initialInv.lowStockThreshold ?? 5)}" placeholder="5">
                  </div>
                  <div class="field">
                    <label class="field__label" for="pf-backorders">Allow backorders?</label>
                    <select id="pf-backorders" class="field__input field__select" name="backorders">
                      <option value="no" ${(initialInv.backorders || 'no') === 'no' ? 'selected' : ''}>Do not allow</option>
                      <option value="notify" ${initialInv.backorders === 'notify' ? 'selected' : ''}>Allow, but notify</option>
                      <option value="yes" ${initialInv.backorders === 'yes' ? 'selected' : ''}>Allow</option>
                    </select>
                  </div>
                </div>
                <div class="field" data-js="pi-stock-status-wrap" ${initialInv.manageStock ? 'hidden' : ''}>
                  <label class="field__label" for="pf-stock-status">Stock status</label>
                  <select id="pf-stock-status" class="field__input field__select" name="stockStatus">
                    <option value="instock" ${(initialInv.status || 'instock') === 'instock' ? 'selected' : ''}>In stock</option>
                    <option value="outofstock" ${initialInv.status === 'outofstock' ? 'selected' : ''}>Out of stock</option>
                    <option value="onbackorder" ${initialInv.status === 'onbackorder' ? 'selected' : ''}>On backorder</option>
                  </select>
                </div>
                <label class="checkbox" data-js="pi-sold-indiv-wrap">
                  <input type="checkbox" class="checkbox__input" name="soldIndividually" ${initialInv.soldIndividually ? 'checked' : ''}>
                  <span>Limit purchases to 1 item per order</span>
                </label>
              </div>

              <!-- Shipping -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="shipping" hidden>
                <div class="field" style="max-width:260px;">
                  <label class="field__label" for="pf-weight">Weight (${escapeHtml(weightUnit)})</label>
                  <input id="pf-weight" class="field__input" type="number" step="0.01" min="0" name="weight" value="${escapeHtml(initialShip.weight ?? '')}" placeholder="0.00">
                </div>
                <div class="field">
                  <span class="field__label">Dimensions (${escapeHtml(dimUnit)})</span>
                  <div class="editor-grid-3">
                    <input class="field__input" type="number" step="0.01" min="0" name="dimLength" value="${escapeHtml(initialShip.length ?? '')}" placeholder="Length" aria-label="Length">
                    <input class="field__input" type="number" step="0.01" min="0" name="dimWidth" value="${escapeHtml(initialShip.width ?? '')}" placeholder="Width" aria-label="Width">
                    <input class="field__input" type="number" step="0.01" min="0" name="dimHeight" value="${escapeHtml(initialShip.height ?? '')}" placeholder="Height" aria-label="Height">
                  </div>
                </div>
                <div class="field" style="max-width:300px;">
                  <label class="field__label" for="pf-ship-class">Shipping class</label>
                  <select id="pf-ship-class" class="field__input field__select" name="shippingClass">
                    <option value="" ${!initialShip.shippingClass ? 'selected' : ''}>No shipping class</option>
                    <option value="standard" ${initialShip.shippingClass === 'standard' ? 'selected' : ''}>Standard parcel</option>
                    <option value="heavy" ${initialShip.shippingClass === 'heavy' ? 'selected' : ''}>Heavy / bulky</option>
                    <option value="express" ${initialShip.shippingClass === 'express' ? 'selected' : ''}>Express only</option>
                  </select>
                </div>
              </div>

              <!-- Linked products -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="linked" hidden>
                <div class="pi-subblock" data-js="pi-grouped-wrap" hidden>
                  <div class="admin-card__head">
                    <span class="field__label" style="margin:0;">Grouped products</span>
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pi-open-link-picker" data-link-kind="grouped">
                      ${iconSvg('plus', 'icon--sm')}<span>Add product</span>
                    </button>
                  </div>
                  <div data-js="pi-linked-list-grouped">${renderLinkedRowsHtml('grouped')}</div>
                </div>
                <div class="pi-subblock">
                  <div class="admin-card__head">
                    <span class="field__label" style="margin:0;">Upsells</span>
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pi-open-link-picker" data-link-kind="upsells">
                      ${iconSvg('plus', 'icon--sm')}<span>Add product</span>
                    </button>
                  </div>
                  <div data-js="pi-linked-list-upsells">${renderLinkedRowsHtml('upsells')}</div>
                </div>
                <div class="pi-subblock">
                  <div class="admin-card__head">
                    <span class="field__label" style="margin:0;">Cross-sells</span>
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pi-open-link-picker" data-link-kind="crossSells">
                      ${iconSvg('plus', 'icon--sm')}<span>Add product</span>
                    </button>
                  </div>
                  <div data-js="pi-linked-list-crossSells">${renderLinkedRowsHtml('crossSells')}</div>
                </div>
              </div>

              <!-- Attributes -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="attributes" hidden>
                <div data-js="pi-attr-picker">${renderAttrPickerHtml()}</div>
              </div>

              <!-- Variations -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="variations" hidden>
                <div class="admin-card__head" style="flex-wrap:wrap;">
                  <p class="admin-card__sub">Manage pricing and stock for each variation combination.</p>
                  <div style="display:flex;gap:var(--space-2);">
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pf-generate-vars">Generate variations</button>
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pf-add-var">${iconSvg('plus', 'icon--sm')}<span>Add variation</span></button>
                  </div>
                </div>
                <div class="pi-var-head">
                  <span>Variation</span>
                  <span>SKU</span>
                  <span>Price ($)</span>
                  <span>Qty</span>
                  <span></span>
                </div>
                <div style="display:flex;flex-direction:column;gap:var(--space-2);" data-js="pf-var-rows">
                  ${initialVariations.map((v) => renderVariationRow(v)).join('')}
                </div>
              </div>

              <!-- Advanced -->
              <div class="pi-panel" role="tabpanel" data-js="pi-panel" data-panel="advanced" hidden>
                <div class="field">
                  <label class="field__label" for="pf-purchase-note">Purchase note</label>
                  <textarea id="pf-purchase-note" class="field__input field__input--textarea" style="min-height:84px;" name="purchaseNote" placeholder="Optional note sent to the customer after checkout...">${escapeHtml(initialAdv.purchaseNote || '')}</textarea>
                </div>
                <div class="field" style="max-width:200px;">
                  <label class="field__label" for="pf-menu-order">Menu order</label>
                  <input id="pf-menu-order" class="field__input" type="number" name="menuOrder" value="${escapeHtml(initialAdv.menuOrder ?? 0)}">
                </div>
                <div class="field">
                  <label class="field__label" for="pf-details-care">Details &amp; care</label>
                  <textarea id="pf-details-care" class="field__input field__input--textarea" style="min-height:84px;" name="detailsCare" placeholder="Fabric care instructions, garment details, fit notes...">${escapeHtml(initialAdv.detailsCare || '')}</textarea>
                </div>
                <div class="field">
                  <label class="field__label" for="pf-materials-origin">Materials &amp; origin</label>
                  <textarea id="pf-materials-origin" class="field__input field__input--textarea" style="min-height:84px;" name="materialsOrigin" placeholder="Fabric composition, sourcing, and manufacturing origin...">${escapeHtml(initialAdv.materialsOrigin || '')}</textarea>
                </div>
                <div class="field">
                  <label class="field__label" for="pf-shipping-returns">Shipping &amp; returns</label>
                  <textarea id="pf-shipping-returns" class="field__input field__input--textarea" style="min-height:84px;" name="shippingReturns" placeholder="Shipping dispatch times, packaging, and return policy for this product...">${escapeHtml(initialAdv.shippingReturns || '')}</textarea>
                </div>
                <label class="checkbox">
                  <input type="checkbox" class="checkbox__input" name="enableReviews" ${initialAdv.enableReviews !== false ? 'checked' : ''}>
                  <span>Enable product reviews</span>
                </label>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. SEO & Meta Data -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">3. SEO &amp; meta data</h2>
              <p class="admin-card__sub">Optimize how this product appears in Google and social search results.</p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <label class="field__label" for="pf-meta-title" style="margin:0;">Meta title</label>
                <span class="admin-card__sub" data-js="pf-meta-title-count">${String(existing?.seo?.metaTitle || '').length} / 60</span>
              </div>
              <input id="pf-meta-title" class="field__input" type="text" name="metaTitle" maxlength="120" value="${escapeHtml(existing?.seo?.metaTitle || '')}" placeholder="${escapeHtml(existing?.name ? existing.name + ' — Wovenly' : 'Product title — Wovenly')}">
            </div>
            <div class="field">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <label class="field__label" for="pf-meta-desc" style="margin:0;">Meta description</label>
                <span class="admin-card__sub" data-js="pf-meta-desc-count">${String(existing?.seo?.metaDescription || '').length} / 160</span>
              </div>
              <textarea id="pf-meta-desc" class="field__input field__input--textarea" name="metaDescription" rows="3" maxlength="320" placeholder="Short, compelling summary shown in search engine results..."></textarea>
            </div>
            <div class="field">
              <label class="field__label" for="pf-meta-keywords">Focus keywords <span class="text-muted" style="font-weight:400;">(comma separated)</span></label>
              <input id="pf-meta-keywords" class="field__input" type="text" name="metaKeywords" value="${escapeHtml(existing?.seo?.metaKeywords || '')}" placeholder="e.g. linen shirt, everyday jacket, wovenly">
            </div>
            <div style="border:1px solid var(--color-stone);border-radius:12px;padding:12px 14px;background:var(--color-paper);">
              <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:var(--color-muted);margin-bottom:4px;">Search preview</div>
              <div data-js="pf-seo-preview-title" style="font-size:15px;font-weight:600;color:var(--color-info);line-height:1.3;">${escapeHtml(existing?.seo?.metaTitle || (existing?.name ? existing.name + ' — Wovenly' : 'Product title — Wovenly'))}</div>
              <div data-js="pf-seo-preview-url" style="font-size:12px;color:var(--color-fern-dark);margin:2px 0;">${escapeHtml(window.location.origin)}/product.html?id=${escapeHtml(existing?.slug || existing?.id || 'product-slug')}</div>
              <div data-js="pf-seo-preview-desc" style="font-size:12.5px;color:var(--color-muted);line-height:1.45;">${escapeHtml(existing?.seo?.metaDescription || 'Meta description will appear here as you type.')}</div>
            </div>
          </div>
        </section>

        <!-- 4. Per-Product Size Guide Override -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2 class="admin-card__title">4. Size guide <span class="text-muted" style="font-weight:400;font-size:var(--text-xs);">(optional override)</span></h2>
              <p class="admin-card__sub">Leave blank to use the global default size guide from Settings &rarr; Products.</p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <label class="field__label">Display type</label>
              <div class="segmented" role="group" aria-label="Size guide type" style="width:fit-content;">
                <button type="button" class="segmented__btn" data-js="pfSg-mode-btn" data-mode="table" aria-pressed="true">Size chart table</button>
                <button type="button" class="segmented__btn" data-js="pfSg-mode-btn" data-mode="image" aria-pressed="false">Chart image</button>
              </div>
            </div>
            <div data-js="pfSg-image-wrap" hidden>
              <div class="field">
                <label class="field__label">Chart image</label>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <div data-js="pf-sg-img-preview" style="width:68px;height:68px;border-radius:12px;border:1px solid var(--color-stone);background:var(--color-paper);display:grid;place-items:center;overflow:hidden;flex-shrink:0;">
                    ${existing?.sizeGuide?.imageUrl ? `<img src="${escapeHtml(existing.sizeGuide.imageUrl)}" alt="Size chart" style="width:100%;height:100%;object-fit:cover;">` : iconSvg('image', 'icon--sm')}
                  </div>
                  <input id="pf-sg-img" type="hidden" name="pfSgImageUrl" value="${escapeHtml(existing?.sizeGuide?.imageUrl || '')}">
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn--secondary btn--sm" data-js="pf-sg-img-pick">Choose from gallery</button>
                    <button type="button" class="btn btn--ghost btn--sm" data-js="pf-sg-img-clear" ${existing?.sizeGuide?.imageUrl ? '' : 'hidden'}>Remove</button>
                  </div>
                </div>
              </div>
            </div>
            <div data-js="pfSg-table-wrap" style="display:flex;flex-direction:column;gap:var(--space-3);">
              <div class="field">
                <label class="field__label" for="pf-sg-note">Fit note / description</label>
                <input id="pf-sg-note" class="field__input" type="text" name="pfSgNote" value="${escapeHtml(existing?.sizeGuide?.note || '')}" placeholder="e.g. Measurements in inches. Relaxed fit.">
              </div>
              <div data-js="pf-sg-builder"></div>
            </div>
          </div>
        </section>
      </div>

      <!-- Sticky Right Sidebar: Product Image + Product Gallery + Category + Tags + Actions -->
      <aside class="product-form-side">
        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Product image</h2>
          </div>
          <div class="pf-thumb-wrap" data-js="pf-thumb-wrap"></div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Product gallery</h2>
            <span class="admin-card__sub" data-js="pf-gallery-count"></span>
          </div>
          <div class="pf-gallery-wrap" data-js="pf-gallery-wrap"></div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Category</h2>
            <span class="admin-card__sub" data-js="pf-cat-count"></span>
          </div>
          <div class="pf-cat-list" data-js="pf-cat-list" role="group" aria-label="Product categories"></div>
          <button type="button" class="btn btn--secondary btn--sm btn--full" data-js="pf-quick-add-cat">
            ${iconSvg('plus', 'icon--sm')}<span>Add category</span>
          </button>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Tags</h2>
          </div>
          <div class="field">
            <input id="pf-tags-input" class="field__input" type="text" name="tagsInput" data-js="pf-tags-input" value="${escapeHtml(initialTagsStr)}" placeholder="new, linen, summer, bestseller" aria-label="Product tags separated by commas">
            <span class="admin-card__sub">Separate tags with commas.</span>
          </div>
          <div class="pf-tag-chips" data-js="pf-tag-chips"></div>
        </section>

        <section class="admin-card">
          <div class="admin-card__head">
            <h2 class="admin-card__title">Brand</h2>
            <span class="admin-card__sub" data-js="pf-brand-count"></span>
          </div>
          <div class="pf-cat-list" data-js="pf-brand-list" role="group" aria-label="Product brands"></div>
          <button type="button" class="btn btn--secondary btn--sm btn--full" data-js="pf-quick-add-brand">
            ${iconSvg('plus', 'icon--sm')}<span>Add brand</span>
          </button>
        </section>

        <section class="admin-card form-actions">
          ${(() => {
            const isDraftProd = Boolean(isEdit && existing && (existing.status === 'draft' || existing.active === false));
            if (!isEdit || isDraftProd) {
              return `<div class="form-actions__row" data-js="pf-action-row" style="flex-wrap:wrap;">
                <button type="submit" class="form-actions__btn form-actions__btn--primary" data-action="publish">Publish</button>
                <button type="submit" class="form-actions__btn form-actions__btn--secondary" data-action="draft">Save draft</button>
              </div>
              <a class="form-actions__btn form-actions__btn--secondary" href="products.html">Cancel</a>`;
            }
            return `<div class="form-actions__row" data-js="pf-action-row">
              <button type="submit" class="form-actions__btn form-actions__btn--primary" data-action="save">Save changes</button>
              <button type="submit" class="form-actions__btn form-actions__btn--secondary" data-action="draft">Save draft</button>
            </div>`;
          })()}
          ${
            isEdit
              ? `<a class="form-actions__btn form-actions__btn--secondary" href="${ROOT_BASE}product.html?id=${encodeURIComponent(existing.id)}" target="_blank" rel="noopener">${iconSvg('external-link', 'icon--sm')}<span>View on storefront</span></a>
                 <div class="form-actions__divider"></div>
                 <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="pf-delete-product">${iconSvg('trash', 'icon--sm')}<span>Delete product</span></button>`
              : ''
          }
        </section>
      </aside>
    </form>
  `;

  const renderThumbCard = () => {
    const wrap = qs('[data-js="pf-thumb-wrap"]', root);
    if (!wrap) return;
    if (thumbnailImage) {
      wrap.innerHTML = `
        <div class="pf-thumb-box has-image" data-js="pf-select-thumb" role="button" tabindex="0" aria-label="Change product image">
          <img src="${escapeHtml(productImgSrc(thumbnailImage, 480))}" alt="Product thumbnail">
        </div>
        <div class="pf-thumb-actions">
          <button type="button" class="btn btn--secondary btn--sm" data-js="pf-select-thumb">${iconSvg('image', 'icon--sm')}<span>Change image</span></button>
          <button type="button" class="btn btn--ghost btn--sm" style="color:var(--color-error);" data-js="pf-remove-thumb">Remove</button>
        </div>
      `;
    } else {
      wrap.innerHTML = `
        <button type="button" class="pf-thumb-box is-empty" data-js="pf-select-thumb" aria-label="Select product image">
          ${iconSvg('image', 'icon--md')}
        </button>
        <div class="pf-thumb-actions">
          <span class="pf-thumb-box__hint">No thumbnail selected</span>
          <button type="button" class="btn btn--secondary btn--sm" data-js="pf-select-thumb">${iconSvg('image', 'icon--sm')}<span>Select image</span></button>
        </div>
      `;
    }
  };

  const renderGalleryCard = () => {
    const wrap = qs('[data-js="pf-gallery-wrap"]', root);
    const countEl = qs('[data-js="pf-gallery-count"]', root);
    if (!wrap) return;
    if (countEl) {
      const pCount = galleryItems.filter((it) => it.type !== 'video').length;
      const vCount = galleryItems.filter((it) => it.type === 'video').length;
      const parts = [];
      if (pCount) parts.push(`${pCount} ${pCount === 1 ? 'photo' : 'photos'}`);
      if (vCount) parts.push(`${vCount} ${vCount === 1 ? 'video' : 'videos'}`);
      countEl.textContent = parts.join(' · ');
    }
    wrap.innerHTML = `
      ${
        galleryItems.length
          ? `<div class="pf-gallery-grid">
              ${galleryItems
                .map((item, idx) => {
                  const isVid = item.type === 'video';
                  const preview = isVid
                    ? (item.poster
                        ? `<img src="${escapeHtml(assetUrl(item.poster))}" alt="${escapeHtml(item.label || `Gallery video ${idx + 1}`)}" loading="lazy">`
                        : `<video src="${escapeHtml(assetUrl(item.src || item.value))}" muted playsinline preload="metadata" aria-hidden="true"></video>`)
                    : `<img src="${escapeHtml(productImgSrc(item.value, 480))}" alt="Gallery image ${idx + 1}" loading="lazy">`;
                  return `
                    <div class="pf-gallery-item ${isVid ? 'pf-gallery-item--video' : ''}">
                      ${preview}
                      ${isVid ? `<span class="pf-gallery-item__play" aria-hidden="true">${iconSvg('play', 'icon--sm')}</span>` : ''}
                      <button type="button" class="pf-gallery-item__remove" data-js="pf-remove-gallery-img" data-idx="${idx}" aria-label="Remove gallery ${isVid ? 'video' : 'image'} ${idx + 1}">
                        ${iconSvg('close', 'icon--sm')}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<p class="admin-card__sub">Add additional product photos or videos for the gallery slider.</p>`
      }
      <button type="button" class="btn btn--secondary btn--sm btn--full" data-js="pf-select-gallery">
        ${iconSvg('plus', 'icon--sm')}<span>${galleryItems.length ? 'Add / edit gallery media' : 'Add gallery photos / videos'}</span>
      </button>
    `;
  };

  renderThumbCard();
  renderGalleryCard();

  const updateCatCount = () => {
    const cntEl = qs('[data-js="pf-cat-count"]', root);
    if (!cntEl) return;
    const n = root.querySelectorAll('input[name="categories"]:checked').length;
    cntEl.textContent = n ? `${n} selected` : '';
  };

  const parseCommaTags = (raw) => {
    const seen = new Set();
    return String(raw || '')
      .split(',')
      .map((t) => t.trim())
      .filter((t) => {
        if (!t) return false;
        const key = t.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  };

  const tagsInputEl = qs('[data-js="pf-tags-input"]', root);
  const tagChipsEl = qs('[data-js="pf-tag-chips"]', root);

  const renderTagChips = () => {
    if (!tagChipsEl) return;
    const list = parseCommaTags(tagsInputEl?.value || '');
    tagChipsEl.innerHTML = list.length
      ? list
          .map(
            (t) => `
            <span class="pf-tag-chip">
              <span>${escapeHtml(t)}</span>
              <button type="button" class="pf-tag-chip__remove" data-js="pf-remove-tag" data-tag="${escapeHtml(t)}" aria-label="Remove tag ${escapeHtml(t)}">&times;</button>
            </span>
          `
          )
          .join('')
      : '';
  };

  const catListEl = qs('[data-js="pf-cat-list"]', root);

  const renderCategoryChecklist = (selectedSet) => {
    if (!catListEl) return;
    allCategoryRows = buildCategoryTreeRows(getCategoriesList());
    catListEl.innerHTML = allCategoryRows.length
      ? allCategoryRows
          .map(({ cat, depth }) => {
            const isChecked = selectedSet.has(cat.id);
            const padLeft = Math.min(depth, 4) * 16;
            return `
              <label class="pf-cat-item" style="padding-inline-start:${padLeft}px;">
                <input type="checkbox" class="checkbox__input" name="categories" value="${escapeHtml(cat.id)}" ${isChecked ? 'checked' : ''}>
                <span class="pf-cat-item__name">${depth > 0 ? '<span class="pf-cat-item__branch" aria-hidden="true">└</span> ' : ''}${escapeHtml(cat.name)}</span>
              </label>
            `;
          })
          .join('')
      : `<p class="admin-card__sub">No categories yet. Click Add category below.</p>`;
    updateCatCount();
  };

  renderCategoryChecklist(initialSelectedCats);
  renderTagChips();

  const brandListEl = qs('[data-js="pf-brand-list"]', root);

  const updateBrandCount = () => {
    const cntEl = qs('[data-js="pf-brand-count"]', root);
    if (!cntEl) return;
    const n = root.querySelectorAll('input[name="brands"]:checked').length;
    cntEl.textContent = n ? `${n} selected` : '';
  };

  const renderBrandChecklist = (selectedSet) => {
    if (!brandListEl) return;
    allBrandRows = buildCategoryTreeRows(getBrandsList());
    brandListEl.innerHTML = allBrandRows.length
      ? allBrandRows
          .map(({ cat: b, depth }) => {
            const isChecked = selectedSet.has(b.id);
            const padLeft = Math.min(depth, 4) * 16;
            return `
              <label class="pf-cat-item" style="padding-inline-start:${padLeft}px;">
                <input type="checkbox" class="checkbox__input" name="brands" value="${escapeHtml(b.id)}" ${isChecked ? 'checked' : ''}>
                <span class="pf-cat-item__name">${depth > 0 ? '<span class="pf-cat-item__branch" aria-hidden="true">└</span> ' : ''}${escapeHtml(b.name)}</span>
              </label>
            `;
          })
          .join('')
      : `<p class="admin-card__sub">No brands yet. Click Add brand below.</p>`;
    updateBrandCount();
  };

  renderBrandChecklist(initialSelectedBrands);

  catListEl?.addEventListener('change', updateCatCount);
  brandListEl?.addEventListener('change', updateBrandCount);
  tagsInputEl?.addEventListener('input', renderTagChips);
  tagChipsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-js="pf-remove-tag"]');
    if (!btn || !tagsInputEl) return;
    const target = (btn.dataset.tag || '').toLowerCase();
    const next = parseCommaTags(tagsInputEl.value).filter((t) => t.toLowerCase() !== target);
    tagsInputEl.value = next.join(', ');
    renderTagChips();
  });

  const formEl = qs('[data-js="pf-form"]', root);
  const typeSelect = qs('[data-js="pf-product-type"]', root);
  const piTabs = qsa('[data-js="pi-tab"]', root);
  const piPanels = qsa('[data-js="pi-panel"]', root);
  let activePiTab = 'general';

  const setActivePiTab = (tabName) => {
    activePiTab = tabName;
    piTabs.forEach((btn) => {
      const isAct = btn.dataset.tab === tabName && !btn.hidden;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    piPanels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  };

  const syncProductTypeUI = () => {
    const pType = typeSelect?.value || 'simple';
    const affWrap = qs('[data-js="pi-affiliate-fields"]', root);
    const grpWrap = qs('[data-js="pi-grouped-wrap"]', root);
    const manageWrap = qs('[data-js="pi-manage-stock-wrap"]', root);
    if (affWrap) affWrap.hidden = pType !== 'affiliate';
    if (grpWrap) grpWrap.hidden = pType !== 'grouped';
    const isAff = pType === 'affiliate';
    const managedBox = qs('[data-js="pi-stock-managed"]', root);
    const statusBox = qs('[data-js="pi-stock-status-wrap"]', root);
    const soldIndivWrap = qs('[data-js="pi-sold-indiv-wrap"]', root);
    const isManaging = Boolean(qs('[data-js="pf-manage-stock"]', root)?.checked);
    if (manageWrap) manageWrap.hidden = pType === 'grouped' || isAff;
    if (managedBox) managedBox.hidden = isAff || !isManaging;
    if (statusBox) statusBox.hidden = isAff || isManaging;
    if (soldIndivWrap) soldIndivWrap.hidden = isAff;
    if (pType !== 'variable') {
      const varRowsWrap = qs('[data-js="pf-var-rows"]', root);
      if (varRowsWrap) varRowsWrap.innerHTML = '';
    }
    let firstVisible = '';
    let activeStillVisible = false;
    piTabs.forEach((btn) => {
      const allowed = (btn.dataset.types || '').split(',').map((s) => s.trim());
      const show = allowed.includes(pType);
      btn.hidden = !show;
      if (show && !firstVisible) firstVisible = btn.dataset.tab;
      if (show && btn.dataset.tab === activePiTab) activeStillVisible = true;
    });
    setActivePiTab(activeStillVisible ? activePiTab : (firstVisible || 'inventory'));
  };

  typeSelect?.addEventListener('change', syncProductTypeUI);
  syncProductTypeUI();

  // SEO live preview & character counters
  const seoTitleEl = qs('#pf-meta-title', root);
  const seoDescEl = qs('#pf-meta-desc', root);
  if (seoDescEl && existing?.seo?.metaDescription) {
    seoDescEl.value = existing.seo.metaDescription;
  }
  const updateSeoPreview = () => {
    const tVal = String(seoTitleEl?.value || '').trim();
    const dVal = String(seoDescEl?.value || '').trim();
    const tCount = qs('[data-js="pf-meta-title-count"]', root);
    const dCount = qs('[data-js="pf-meta-desc-count"]', root);
    const pTitle = qs('[data-js="pf-seo-preview-title"]', root);
    const pDesc = qs('[data-js="pf-seo-preview-desc"]', root);
    if (tCount) tCount.textContent = `${tVal.length} / 60`;
    if (dCount) dCount.textContent = `${dVal.length} / 160`;
    const prodName = String(qs('#pf-name', root)?.value || existing?.name || 'Product title').trim();
    if (pTitle) pTitle.textContent = tVal || `${prodName} — Wovenly`;
    if (pDesc) pDesc.textContent = dVal || 'Meta description will appear here as you type.';
  };
  seoTitleEl?.addEventListener('input', updateSeoPreview);
  seoDescEl?.addEventListener('input', updateSeoPreview);
  qs('#pf-name', root)?.addEventListener('input', updateSeoPreview);
  updateSeoPreview();
  const pfSgBuilder = mountVisualSizeGuideBuilder(qs('[data-js="pf-sg-builder"]', root), existing?.sizeGuide || {}, { prefix: 'pfSg' });
  bindGalleryImageField(
    qs('#pf-sg-img', root),
    qs('[data-js="pf-sg-img-preview"]', root),
    qs('[data-js="pf-sg-img-pick"]', root),
    qs('[data-js="pf-sg-img-clear"]', root),
    'Choose size chart image'
  );
  bindSizeGuideModeSwitch(root, {
    prefix: 'pfSg',
    initialImage: existing?.sizeGuide?.imageUrl || '',
    builder: pfSgBuilder,
    imgInput: qs('#pf-sg-img', root),
    imgPreview: qs('[data-js="pf-sg-img-preview"]', root),
    imgClear: qs('[data-js="pf-sg-img-clear"]', root),
  });

  qs('[data-js="pf-manage-stock"]', root)?.addEventListener('change', (ev) => {
    const isChecked = Boolean(ev.target.checked);
    const managed = qs('[data-js="pi-stock-managed"]', root);
    const statusWrap = qs('[data-js="pi-stock-status-wrap"]', root);
    if (managed) managed.hidden = !isChecked;
    if (statusWrap) statusWrap.hidden = isChecked;
    if (!isChecked) {
      const q = qs('#pf-stock-qty', root);
      const l = qs('#pf-low-stock', root);
      const b = qs('#pf-backorders', root);
      if (q) q.value = '';
      if (l) l.value = '5';
      if (b) b.value = 'no';
    }
  });
  const pfRte = initRichTextEditor(qs('[data-js="pf-rte"]', root), {
    name: 'description',
    value: existing?.description || '',
    placeholder: 'Full description of fabric, fit, construction, and finish...',
  });
  const pfShortRte = initRichTextEditor(qs('[data-js="pf-short-rte"]', root), {
    name: 'shortDescription',
    value: existing?.shortDescription || '',
    placeholder: 'Brief summary shown near the price and Add to Bag button...',
  });
  qs('#pf-id', root)?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.currentTarget.hasAttribute('readonly')) {
      ev.preventDefault();
      qs('[data-js="pf-slug-edit"]', root)?.click();
    }
  });

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="pf-slug-edit"]')) {
      const btn = e.target.closest('[data-js="pf-slug-edit"]');
      const slugInp = qs('#pf-id', root);
      if (!slugInp) return;
      const isLocked = slugInp.hasAttribute('readonly');
      if (isLocked) {
        slugInp.removeAttribute('readonly');
        slugInp.classList.remove('locked-field__input');
        btn.setAttribute('aria-label', 'Save slug');
        btn.setAttribute('title', 'Save slug');
        btn.innerHTML = iconSvg('check', 'icon--sm');
        slugInp.focus();
        slugInp.select();
        return;
      }
      const requestedSlug = slugify(slugInp.value) || existing?.id || '';
      const lockBack = (savedSlug) => {
        slugInp.value = savedSlug;
        slugInp.setAttribute('readonly', '');
        slugInp.classList.add('locked-field__input');
        btn.disabled = false;
        btn.setAttribute('aria-label', 'Edit slug');
        btn.setAttribute('title', 'Edit slug');
        btn.innerHTML = iconSvg('edit', 'icon--sm');
      };
      const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
      if (csrf && existing?.dbId != null) {
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>';
        fetch(`/api/v1/admin/products/${encodeURIComponent(existing.dbId)}/slug`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': csrf,
          },
          body: JSON.stringify({ slug: requestedSlug }),
        })
          .then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.slug) throw new Error(data?.error || 'Could not save slug.');
            const saved = data.slug;
            existing.id = saved;
            existing.slug = saved;
            const listNow = getProductsList();
            const idx = listNow.findIndex((p) => p.dbId != null && String(p.dbId) === String(existing.dbId));
            if (idx !== -1) {
              listNow[idx] = { ...listNow[idx], id: saved, slug: saved };
              try { window.localStorage.setItem(ADMIN_KEYS.PRODUCTS, JSON.stringify(listNow)); } catch {}
              PRODUCTS.splice(0, PRODUCTS.length, ...listNow);
            }
            const subEl = qs('[data-js="admin-page-subtitle"]');
            if (subEl) subEl.textContent = `Slug: ${saved} · ${existing.category}`;
            lockBack(saved);
          })
          .catch((err) => {
            lockBack(existing.slug || existing.id);
            showToast(err?.message || 'Failed to save slug.', 'error');
          });
      } else {
        // Static / offline mode fallback
        const listNow = getProductsList();
        const taken = new Set(listNow.filter((p) => p !== existing && p.id !== existing?.id).map((p) => String(p.id || '').toLowerCase()));
        let saved = requestedSlug;
        let n = 2;
        while (taken.has(String(saved).toLowerCase())) { saved = `${requestedSlug}-${n}`; n++; }
        if (existing) { existing.id = saved; existing.slug = saved; }
        lockBack(saved);
      }
      return;
    }
    if (e.target.closest('[data-js="pf-quick-add-brand"]')) {
      const brandRowsNow = buildCategoryTreeRows(getBrandsList());
      openCatalogModal({
        title: 'Add brand',
        subtitle: 'Quickly add brand details. Website, origin, and thumbnail can be edited later in Brands.',
        bodyHtml: `
          <form class="quick-cat-form" data-js="qbrand-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <label class="field__label" for="qbrand-name">Brand name</label>
              <input id="qbrand-name" class="field__input" type="text" name="name" placeholder="e.g. Normandy Loom" required>
            </div>
            <div class="field">
              <label class="field__label" for="qbrand-slug">Slug</label>
              <input id="qbrand-slug" class="field__input" type="text" name="id" placeholder="auto-generated-slug">
            </div>
            <div class="field">
              <label class="field__label" for="qbrand-parent">Parent brand</label>
              <select id="qbrand-parent" class="field__input field__select" name="parentId">
                <option value="">None (Top-level brand)</option>
                ${brandRowsNow
                  .map(
                    ({ cat: b, depth }) =>
                      `<option value="${escapeHtml(b.id)}">${'— '.repeat(Math.min(depth, 4))}${escapeHtml(b.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="qbrand-desc">Description</label>
              <textarea id="qbrand-desc" class="field__input field__input--textarea" style="min-height:92px;" name="description" placeholder="Optional brand description..."></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
              <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
              <button type="submit" class="btn btn--primary btn--sm">Add brand</button>
            </div>
          </form>
        `,
        onMount: (body) => {
          const form = qs('[data-js="qbrand-form"]', body);
          const nameInp = qs('#qbrand-name', body);
          const slugInp = qs('#qbrand-slug', body);
          let slugManual = false;
          setTimeout(() => nameInp?.focus(), 60);
          nameInp?.addEventListener('input', () => {
            if (!slugManual && slugInp) slugInp.value = slugify(nameInp.value);
          });
          slugInp?.addEventListener('input', () => {
            slugManual = Boolean(slugInp.value.trim());
          });
          form?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const fd = new FormData(form);
            const name = String(fd.get('name') || '').trim();
            if (!name) {
              showToast('Enter a brand name.');
              nameInp?.focus();
              return;
            }
            const rawId = String(fd.get('id') || '').trim() || slugify(name);
            const id = slugify(rawId) || `brand-${Date.now()}`;
            const list = getBrandsList();
            if (list.some((b) => b.id === id)) {
              showToast(`Brand slug "${id}" already exists.`);
              slugInp?.focus();
              return;
            }
            const newBrand = {
              id,
              name,
              parentId: String(fd.get('parentId') || ''),
              description: String(fd.get('description') || '').trim(),
              website: '',
              country: '',
              origin: '',
              thumbnail: '',
              active: true,
            };
            list.push(newBrand);
            saveBrandsList(list);
            const currentlyChecked = new Set(
              Array.from(root.querySelectorAll('input[name="brands"]:checked')).map((el) => el.value)
            );
            currentlyChecked.add(newBrand.id);
            renderBrandChecklist(currentlyChecked);
            closeCatalogModal();
            showToast(`Added brand "${newBrand.name}".`);
          });
        },
      });
      return;
    }

    if (e.target.closest('[data-js="pf-quick-add-cat"]')) {
      const catRowsNow = buildCategoryTreeRows(getCategoriesList());
      openCatalogModal({
        title: 'Add category',
        subtitle: 'Quickly add category details. Images and SEO can be edited later in Categories.',
        bodyHtml: `
          <form class="quick-cat-form" data-js="qcat-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="field">
              <label class="field__label" for="qcat-name">Category name</label>
              <input id="qcat-name" class="field__input" type="text" name="name" placeholder="e.g. Knitwear" required>
            </div>
            <div class="field">
              <label class="field__label" for="qcat-slug">Slug</label>
              <input id="qcat-slug" class="field__input" type="text" name="id" placeholder="auto-generated-slug">
            </div>
            <div class="field">
              <label class="field__label" for="qcat-parent">Parent category</label>
              <select id="qcat-parent" class="field__input field__select" name="parentId">
                <option value="">None (Top-level category)</option>
                ${catRowsNow
                  .map(
                    ({ cat, depth }) =>
                      `<option value="${escapeHtml(cat.id)}">${'— '.repeat(Math.min(depth, 4))}${escapeHtml(cat.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="qcat-desc">Description</label>
              <textarea id="qcat-desc" class="field__input field__input--textarea" style="min-height:92px;" name="description" placeholder="Optional category description..."></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
              <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
              <button type="submit" class="btn btn--primary btn--sm">Add category</button>
            </div>
          </form>
        `,
        onMount: (body) => {
          const form = qs('[data-js="qcat-form"]', body);
          const nameInp = qs('#qcat-name', body);
          const slugInp = qs('#qcat-slug', body);
          let slugManual = false;
          setTimeout(() => nameInp?.focus(), 60);
          nameInp?.addEventListener('input', () => {
            if (!slugManual && slugInp) slugInp.value = slugify(nameInp.value);
          });
          slugInp?.addEventListener('input', () => {
            slugManual = Boolean(slugInp.value.trim());
          });
          form?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const fd = new FormData(form);
            const name = String(fd.get('name') || '').trim();
            if (!name) {
              showToast('Enter a category name.');
              nameInp?.focus();
              return;
            }
            const rawId = String(fd.get('id') || '').trim() || slugify(name);
            const id = slugify(rawId) || `cat-${Date.now()}`;
            const list = getCategoriesList();
            if (list.some((c) => c.id === id)) {
              showToast(`Category slug "${id}" already exists.`);
              slugInp?.focus();
              return;
            }
            const newCat = {
              id,
              name,
              parentId: String(fd.get('parentId') || ''),
              description: String(fd.get('description') || '').trim(),
              image: '',
              banner: '',
              seo: { title: '', description: '', visibility: 'allow' },
            };
            list.push(newCat);
            saveCategoriesList(list);
            const currentlyChecked = new Set(
              Array.from(root.querySelectorAll('input[name="categories"]:checked')).map((el) => el.value)
            );
            currentlyChecked.add(newCat.id);
            renderCategoryChecklist(currentlyChecked);
            closeCatalogModal();
            showToast(`Added category "${newCat.name}".`);
          });
        },
      });
      return;
    }

    if (e.target.closest('[data-js="pf-select-thumb"]')) {
      openProductMediaPicker({
        mode: 'single',
        allowVideo: false,
        title: 'Select product image',
        subtitle: 'Choose a thumbnail from your Gallery or upload a new photo.',
        selected: thumbnailImage ? [thumbnailImage] : [],
        onConfirm: (items) => {
          thumbnailImage = items[0]?.value || '';
          galleryItems = galleryItems.filter((it) => it.type === 'video' || it.value !== thumbnailImage);
          renderThumbCard();
          renderGalleryCard();
        },
      });
      return;
    }

    if (e.target.closest('[data-js="pf-remove-thumb"]')) {
      thumbnailImage = '';
      renderThumbCard();
      return;
    }

    if (e.target.closest('[data-js="pf-select-gallery"]')) {
      openProductMediaPicker({
        mode: 'multi',
        allowVideo: true,
        title: 'Product gallery media',
        subtitle: 'Select multiple photos and videos from your Gallery or upload new ones.',
        selected: galleryItems,
        onConfirm: (items) => {
          galleryItems = items.filter((it) => it.value && (it.type === 'video' || it.value !== thumbnailImage));
          renderGalleryCard();
        },
      });
      return;
    }

    const remGal = e.target.closest('[data-js="pf-remove-gallery-img"]');
    if (remGal) {
      const idx = Number(remGal.dataset.idx);
      if (!Number.isNaN(idx)) {
        galleryItems.splice(idx, 1);
        renderGalleryCard();
      }
      return;
    }

    const schedToggle = e.target.closest('[data-js="pf-sale-schedule-toggle"]');
    if (schedToggle) {
      const box = qs('[data-js="pf-sale-schedule"]', root);
      if (!box) return;
      const isNowHidden = !box.hidden;
      box.hidden = isNowHidden;
      schedToggle.textContent = isNowHidden ? 'Schedule' : 'Cancel schedule';
      schedToggle.setAttribute('aria-expanded', String(!isNowHidden));
      if (isNowHidden) {
        const fromInp = qs('#pf-sale-from', root);
        const toInp = qs('#pf-sale-to', root);
        if (fromInp) fromInp.value = '';
        if (toInp) toInp.value = '';
        // Immediately erase schedule from product record & DB on edit page
        if (isEdit && existing) {
          delete existing.saleSchedule;
          delete existing.saleFrom;
          delete existing.saleTo;
          const list = getProductsList();
          const idx = list.findIndex((p) => p.id === existing.id);
          if (idx !== -1) {
            const updated = { ...list[idx] };
            delete updated.saleSchedule;
            delete updated.saleFrom;
            delete updated.saleTo;
            list[idx] = updated;
            saveProductsList(list);
          }
          showToast('Sale schedule removed.');
        }
      }
      return;
    }

    const piTabBtn = e.target.closest('[data-js="pi-tab"]');
    if (piTabBtn && !piTabBtn.hidden) {
      setActivePiTab(piTabBtn.dataset.tab);
      return;
    }

    const openLinkBtn = e.target.closest('[data-js="pi-open-link-picker"]');
    if (openLinkBtn) {
      const kind = openLinkBtn.dataset.linkKind || 'upsells';
      const titleMap = {
        grouped: 'Add grouped products',
        upsells: 'Add upsell products',
        crossSells: 'Add cross-sell products',
      };
      const subMap = {
        grouped: 'Search by product name or SKU to add items to this group.',
        upsells: 'Search by product name or SKU to recommend higher-value alternatives.',
        crossSells: 'Search by product name or SKU to recommend complementary items in Bag.',
      };
      openCatalogModal({
        title: titleMap[kind] || 'Add product',
        subtitle: subMap[kind] || 'Search by product name or SKU.',
        bodyHtml: `
          <div style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="item-picker-search">
              <span class="item-picker-search__icon" aria-hidden="true">${iconSvg('search', 'icon--sm')}</span>
              <input type="search" class="field__input item-picker-search__input" data-js="lp-search" placeholder="Search by product name or SKU..." aria-label="Search products">
            </div>
            <ul class="item-picker-results" data-js="lp-results" style="max-height:360px;overflow-y:auto;"></ul>
            <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
              <button type="button" class="btn btn--primary btn--sm" data-js="close-catalog-modal">Done</button>
            </div>
          </div>
        `,
        onMount: (body) => {
          const searchInp = qs('[data-js="lp-search"]', body);
          const resultsEl = qs('[data-js="lp-results"]', body);
          const renderList = (term = '') => {
            if (!resultsEl) return;
            const q = term.trim().toLowerCase();
            const matches = otherProducts.filter((p) => {
              if (!q) return true;
              return `${p.name || ''} ${p.id || ''} ${p.sku || ''} ${p.category || ''}`.toLowerCase().includes(q);
            });
            if (!matches.length) {
              resultsEl.innerHTML = `<li class="item-picker-empty">No products match "${escapeHtml(term.trim())}".</li>`;
              return;
            }
            const selectedSet = new Set(linkedState[kind] || []);
            resultsEl.innerHTML = matches
              .map((p) => {
                const isAdded = selectedSet.has(p.id);
                return `
                  <li class="item-picker-row">
                    <img class="item-picker-row__thumb" src="${escapeHtml(productImgSrc(p.images?.[0] || ALL_IMAGE_STEMS[0], 480))}" alt="" width="48" height="60" loading="lazy">
                    <div class="item-picker-row__info">
                      <p class="item-picker-row__title">${escapeHtml(p.name)}</p>
                      <p class="item-picker-row__meta">SKU: ${escapeHtml(p.id)} &middot; <strong>${escapeHtml(formatPrice(p.price))}</strong></p>
                    </div>
                    <button type="button" class="btn ${isAdded ? 'btn--primary' : 'btn--secondary'} btn--sm" data-js="lp-toggle-product" data-product-id="${escapeHtml(p.id)}" aria-pressed="${isAdded}">
                      ${isAdded ? `${iconSvg('check', 'icon--sm')}<span>Added</span>` : `${iconSvg('plus', 'icon--sm')}<span>Add</span>`}
                    </button>
                  </li>
                `;
              })
              .join('');
          };

          renderList('');
          setTimeout(() => searchInp?.focus(), 60);
          searchInp?.addEventListener('input', (ev) => renderList(ev.target.value));
          resultsEl?.addEventListener('click', (ev) => {
            const btn = ev.target.closest('[data-js="lp-toggle-product"]');
            if (!btn) return;
            const pid = btn.dataset.productId;
            if (!pid) return;
            const idx = linkedState[kind].indexOf(pid);
            if (idx === -1) linkedState[kind].push(pid);
            else linkedState[kind].splice(idx, 1);
            const listHost = qs(`[data-js="pi-linked-list-${kind}"]`, root);
            if (listHost) listHost.innerHTML = renderLinkedRowsHtml(kind);
            renderList(searchInp?.value || '');
          });
        },
      });
      return;
    }

    const remLinkedBtn = e.target.closest('[data-js="pi-remove-linked"]');
    if (remLinkedBtn) {
      const kind = remLinkedBtn.dataset.linkKind || '';
      const pid = remLinkedBtn.dataset.productId || '';
      if (kind && linkedState[kind]) {
        linkedState[kind] = linkedState[kind].filter((id) => id !== pid);
        const listHost = qs(`[data-js="pi-linked-list-${kind}"]`, root);
        if (listHost) listHost.innerHTML = renderLinkedRowsHtml(kind);
      }
      return;
    }

    const attrHost = () => qs('[data-js="pi-attr-picker"]', root);

    if (e.target.closest('[data-js="pi-add-selected-attr"]')) {
      const selEl = qs('[data-js="pi-attr-select"]', root);
      const attrId = selEl?.value || '';
      if (!attrId) {
        showToast('Select an attribute first.');
        return;
      }
      if (!selectedAttrs.some((a) => a.id === attrId)) {
        selectedAttrs.push({ id: attrId, values: [], variation: true });
      }
      const host = attrHost();
      if (host) host.innerHTML = renderAttrPickerHtml();
      return;
    }

    const remAttrCard = e.target.closest('[data-js="pi-remove-attr-card"]');
    if (remAttrCard) {
      const attrId = remAttrCard.dataset.attrId || '';
      const idx = selectedAttrs.findIndex((a) => a.id === attrId);
      if (idx !== -1) selectedAttrs.splice(idx, 1);
      const host = attrHost();
      if (host) host.innerHTML = renderAttrPickerHtml();
      return;
    }

    const toggleValBtn = e.target.closest('[data-js="pi-toggle-attr-val"]');
    if (toggleValBtn) {
      const attrId = toggleValBtn.dataset.attrId || '';
      const val = toggleValBtn.dataset.val || '';
      const entry = selectedAttrs.find((a) => a.id === attrId);
      if (!entry || !val) return;
      const idx = entry.values.findIndex((v) => String(v).toLowerCase() === val.toLowerCase());
      if (idx === -1) entry.values.push(val);
      else entry.values.splice(idx, 1);
      const host = attrHost();
      if (host) host.innerHTML = renderAttrPickerHtml();
      return;
    }

    const selAllBtn = e.target.closest('[data-js="pi-attr-select-all"]');
    if (selAllBtn) {
      const attrId = selAllBtn.dataset.attrId || '';
      const entry = selectedAttrs.find((a) => a.id === attrId);
      const def = catalogAttributes.find((d) => d.id === attrId);
      if (entry && def) {
        entry.values = (def.values || []).map((t) => t.label).filter(Boolean);
        const host = attrHost();
        if (host) host.innerHTML = renderAttrPickerHtml();
      }
      return;
    }

    const clearAttrBtn = e.target.closest('[data-js="pi-attr-clear"]');
    if (clearAttrBtn) {
      const attrId = clearAttrBtn.dataset.attrId || '';
      const entry = selectedAttrs.find((a) => a.id === attrId);
      if (entry) {
        entry.values = [];
        const host = attrHost();
        if (host) host.innerHTML = renderAttrPickerHtml();
      }
      return;
    }

    if (e.target.closest('[data-js="pf-add-var"]')) {
      qs('[data-js="pf-var-rows"]', root)?.insertAdjacentHTML('beforeend', renderVariationRow({ label: '', sku: '', price: '', stock: 0 }));
      return;
    }

    if (e.target.closest('[data-js="pf-generate-vars"]')) {
      const varGroups = selectedAttrs
        .filter((a) => a.variation && a.values.length)
        .map((a) => a.values);
      if (!varGroups.length) {
        showToast('Select attributes & values marked "Used for variations" first.');
        return;
      }
      const combos = varGroups.reduce(
        (acc, group) => acc.flatMap((prefix) => group.map((val) => (prefix ? `${prefix} / ${val}` : val))),
        ['']
      );
      const basePriceRaw = qs('#pf-price', root)?.value || '';
      const basePriceCents = basePriceRaw ? Math.round(Number(basePriceRaw) * 100) : '';
      const baseSku = (qs('#pf-sku', root)?.value || qs('#pf-id', root)?.value || 'WV').trim();
      const wrap = qs('[data-js="pf-var-rows"]', root);
      if (!wrap) return;
      const existingLabels = new Set(Array.from(wrap.querySelectorAll('[data-var-label]')).map((el) => el.value.trim().toLowerCase()));
      let added = 0;
      combos.forEach((label) => {
        if (existingLabels.has(label.toLowerCase())) return;
        const skuPart = slugify(label).toUpperCase().slice(0, 14);
        wrap.insertAdjacentHTML('beforeend', renderVariationRow({ label, sku: `${baseSku}-${skuPart}`, price: basePriceCents, stock: 5 }));
        added += 1;
      });
      showToast(added ? `Generated ${added} ${added === 1 ? 'variation' : 'variations'}.` : 'All variation combinations already exist.');
      return;
    }

    const remBtn = e.target.closest('[data-js="remove-repeat-row"]');
    if (remBtn) {
      remBtn.closest('.repeat-row')?.remove();
      return;
    }

    if (e.target.closest('[data-js="pf-delete-product"]') && isEdit && existing) {
      openConfirmModal({
        title: 'Delete product?',
        message: `Remove "${existing.name}" from the storefront catalog?`,
        confirmLabel: 'Delete product',
        danger: true,
        onConfirm: () => {
          saveProductsList(products.filter((p) => p.id !== existing.id));
          showToast(`Deleted "${existing.name}".`);
          setTimeout(() => {
            window.location.href = 'products.html';
          }, 300);
        },
      });
    }
  });

  root.addEventListener('change', (e) => {
    const varToggle = e.target.closest('[data-js="pi-attr-var-toggle"]');
    if (!varToggle) return;
    const entry = selectedAttrs.find((a) => a.id === varToggle.dataset.attrId);
    if (entry) entry.variation = Boolean(varToggle.checked);
  });

  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(formEl);
    const name = String(fd.get('name') || '').trim();
    const rawId = String(fd.get('id') || '').trim() || slugify(name);
    const id = isEdit && existing ? (slugify(rawId) || existing.id) : (slugify(rawId) || `product-${Date.now()}`);
    const productType = String(fd.get('productType') || 'simple');
    const regPriceCents = Math.round(Number(fd.get('price') || 0) * 100);
    const saleRaw = String(fd.get('salePrice') || '').trim();
    const salePriceCents = saleRaw ? Math.round(Number(saleRaw) * 100) : 0;
    const variations = Array.from(formEl.querySelectorAll('[data-var-row]'))
      .map((row) => {
        const label = row.querySelector('[data-var-label]').value.trim();
        const sku = row.querySelector('[data-var-sku]').value.trim();
        const rawP = row.querySelector('[data-var-price]').value;
        const pCents = rawP !== '' ? Math.round(Number(rawP) * 100) : regPriceCents;
        const qty = Math.max(0, Number(row.querySelector('[data-var-stock]').value) || 0);
        return label ? { label, sku, price: pCents, stock: qty } : null;
      })
      .filter(Boolean);

    const varPrices = variations.map((v) => v.price).filter((p) => p > 0);
    const effectivePrice =
      salePriceCents > 0 && (regPriceCents === 0 || salePriceCents < regPriceCents)
        ? salePriceCents
        : regPriceCents > 0
          ? regPriceCents
          : (varPrices.length ? Math.min(...varPrices) : (existing?.price || 0));
    const compareCents = salePriceCents > 0 && regPriceCents > salePriceCents ? regPriceCents : 0;

    if (!name) {
      showToast('Enter a product name.');
      return;
    }

    if ((productType === 'simple' || productType === 'affiliate') && effectivePrice <= 0) {
      setActivePiTab('general');
      showToast('Enter a valid regular price.');
      qs('#pf-price', root)?.focus();
      return;
    }

    if (!thumbnailImage) {
      showToast('Please select a product image.');
      qs('[data-js="pf-select-thumb"]', root)?.focus();
      return;
    }

    const galleryPhotos = galleryItems
      .filter((it) => it.type !== 'video')
      .map((it) => it.value)
      .filter((x) => x && x !== thumbnailImage);
    const images = [thumbnailImage, ...galleryPhotos];

    const selectedCategories = Array.from(formEl.querySelectorAll('input[name="categories"]:checked')).map((el) => el.value);
    const primaryCategory = selectedCategories[0] || allCategoryRows[0]?.cat.id || 'shirts';
    const tags = parseCommaTags(tagsInputEl?.value || '');
    const details = Array.isArray(existing?.details) ? existing.details : [];

    const attributes = selectedAttrs
      .map((sel) => {
        const def = catalogAttributes.find((d) => d.id === sel.id);
        if (!def || !sel.values.length) return null;
        return { id: def.id, name: def.name, type: def.type || 'text', values: [...sel.values], variation: Boolean(sel.variation) };
      })
      .filter(Boolean);

    const colorDef = catalogAttributes.find((d) => d.id === 'color');
    const colorHexMap = {
      red: '#DC2626', brown: '#7C4A2D', navy: '#1A2238', blue: '#2563EB',
      black: '#1A1A1A', white: '#FFFFFF', ivory: '#EFECE6', natural: '#E4E0D8',
      stone: '#C9C5BC', charcoal: '#3A3F4B', gray: '#6B7280', grey: '#6B7280',
      green: '#16A34A', fern: '#2E6B58', sage: '#9DB5A5', olive: '#5C6B52',
      sand: '#D8C7AE', beige: '#E8DCC8', yellow: '#EAB308', orange: '#EA580C',
      pink: '#EC4899', purple: '#9333EA', maroon: '#7F1D1D', teal: '#0D9488',
    };
    const colorSel = selectedAttrs.find((a) => a.id === 'color');
    if (colorSel && colorDef && Array.isArray(colorDef.values) && colorDef.values.length) {
      const validLabels = new Set(colorDef.values.map((t) => String(t.label || t.name || '').trim().toLowerCase()));
      colorSel.values = colorSel.values.filter((label) => validLabels.has(String(label).trim().toLowerCase()));
    }
    const colors = colorSel && colorSel.values.length
      ? colorSel.values.map((label) => {
          const low = String(label).trim().toLowerCase();
          const term = (colorDef?.values || []).find((t) => String(t.label || t.name || '').trim().toLowerCase() === low);
          const hex = term?.hex || colorHexMap[low] || '#2E6B58';
          return { name: label, key: slugify(label) || 'default', hex };
        })
      : (Array.isArray(existing?.colors) && existing.colors.length ? existing.colors : [{ name: 'Default', key: 'default', hex: '#2E6B58' }]);

    const videos = galleryItems
      .filter((it) => it.type === 'video')
      .map((it) => ({
        src: it.src || it.value,
        ...(it.label ? { label: it.label } : {}),
        ...(it.poster ? { poster: it.poster } : {}),
      }))
      .filter((v) => v.src);

    const sizeSel = selectedAttrs.find((a) => a.id === 'size');
    const sizes = sizeSel && sizeSel.values.length
      ? [...sizeSel.values]
      : (Array.isArray(existing?.sizes) && existing.sizes.length ? existing.sizes : ['One size']);
    const stock = {};
    sizes.forEach((sz) => {
      stock[sz] = existing?.stock?.[sz] != null ? existing.stock[sz] : 10;
    });

    const inventory = {
      sku: String(fd.get('sku') || '').trim(),
      manageStock: Boolean(fd.get('manageStock')),
      quantity: Number(fd.get('stockQty') || 0),
      lowStockThreshold: Math.max(0, Number(fd.get('lowStockThreshold') || 5)),
      backorders: String(fd.get('backorders') || 'no'),
      status: String(fd.get('stockStatus') || 'instock'),
      soldIndividually: Boolean(fd.get('soldIndividually')),
    };

    const shipping = {
      weight: fd.get('weight') !== '' ? Number(fd.get('weight')) : '',
      length: fd.get('dimLength') !== '' ? Number(fd.get('dimLength')) : '',
      width: fd.get('dimWidth') !== '' ? Number(fd.get('dimWidth')) : '',
      height: fd.get('dimHeight') !== '' ? Number(fd.get('dimHeight')) : '',
      shippingClass: String(fd.get('shippingClass') || ''),
    };

    const linkedProducts = {
      grouped: [...linkedState.grouped],
      upsells: [...linkedState.upsells],
      crossSells: [...linkedState.crossSells],
    };

    const external = {
      url: String(fd.get('externalUrl') || '').trim(),
      buttonText: String(fd.get('externalButtonText') || '').trim(),
    };

    const advanced = {
      purchaseNote: String(fd.get('purchaseNote') || '').trim(),
      detailsCare: String(fd.get('detailsCare') || '').trim(),
      materialsOrigin: String(fd.get('materialsOrigin') || '').trim(),
      shippingReturns: String(fd.get('shippingReturns') || '').trim(),
      menuOrder: Number(fd.get('menuOrder') || 0),
      enableReviews: Boolean(fd.get('enableReviews')),
    };

    const seo = {
      metaTitle: String(fd.get('metaTitle') || '').trim(),
      metaDescription: String(fd.get('metaDescription') || '').trim(),
      metaKeywords: String(fd.get('metaKeywords') || '').trim(),
    };

    const sizeGuide = {
      title: String(fd.get('pfSgTitle') || '').trim(),
      note: String(fd.get('pfSgNote') || '').trim(),
      imageUrl: String(fd.get('pfSgImageUrl') || '').trim(),
      columns: String(fd.get('pfSgColumns') || '').split(',').map((s) => s.trim()).filter(Boolean),
      rows: String(fd.get('pfSgRows') || '')
        .split(/\r?\n/)
        .map((line) => line.split(',').map((c) => c.trim()))
        .filter((r) => r.some(Boolean)),
    };

    const saleFrom = String(fd.get('saleFrom') || '').trim();
    const saleTo = String(fd.get('saleTo') || '').trim();
    if (saleFrom && saleTo && saleTo < saleFrom) {
      setActivePiTab('general');
      const box = qs('[data-js="pf-sale-schedule"]', root);
      if (box) box.hidden = false;
      showToast('Sale end date cannot be earlier than the start date.');
      qs('#pf-sale-to', root)?.focus();
      return;
    }

    const selectedBrands = Array.from(formEl.querySelectorAll('input[name="brands"]:checked')).map((el) => el.value);
    const nextList = getProductsList();
    if (inventory.sku) {
      const targetSku = inventory.sku.toLowerCase();
      const dup = nextList.find((p) => p.id !== id && String(p.sku || p.inventory?.sku || '').trim().toLowerCase() === targetSku);
      if (dup) {
        setActivePiTab('inventory');
        showToast(`SKU "${inventory.sku}" is already used by "${dup.name}". Product SKU must be unique.`, 'error');
        qs('#pf-sku', root)?.focus();
        return;
      }
    }
    const record = {
      ...(existing || {
        rating: 5.0,
        reviewCount: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      }),
      id,
      slug: id,
      name,
      productType,
      sku: inventory.sku,
      category: primaryCategory,
      categories: selectedCategories.length ? selectedCategories : [primaryCategory],
      brand: selectedBrands[0] || '',
      brands: selectedBrands,
      price: effectivePrice,
      ...(compareCents > effectivePrice ? { comparePrice: compareCents } : {}),
      ...(saleFrom || saleTo ? { saleSchedule: { from: saleFrom, to: saleTo } } : {}),
      tags,
      description: pfRte.getHtml(),
      shortDescription: pfShortRte.getHtml(),
      details,
      alt: existing?.alt || name,
      images,
      colors: colors.length ? colors : [{ name: 'Default', key: 'default', hex: '#2E6B58' }],
      sizes,
      stock,
      inventory,
      shipping,
      linkedProducts,
      attributes,
      variations: productType === 'variable' ? variations : [],
      ...(productType === 'affiliate' ? { external } : {}),
      advanced,
      seo,
      sizeGuide,
    };

    if (!(compareCents > effectivePrice)) delete record.comparePrice;
    if (!saleFrom && !saleTo) delete record.saleSchedule;
    if (productType !== 'affiliate') delete record.external;
    if (videos.length) record.videos = videos;
    else {
      delete record.videos;
      delete record.video;
    }

    const uniqueSlugFor = (base, list, excludeItem = null) => {
      const taken = new Set(list.filter((p) => p !== excludeItem).map((p) => String(p.id || '').toLowerCase()));
      if (!taken.has(String(base).toLowerCase())) return base;
      let n = 2;
      while (taken.has(`${base}-${n}`.toLowerCase())) n++;
      return `${base}-${n}`;
    };
    const finalSlug = uniqueSlugFor(id, nextList, isEdit ? existing : null);
    record.id = finalSlug;
    record.slug = finalSlug;
    if (finalSlug !== id) {
      const slugInpEl = qs('#pf-id', root);
      if (slugInpEl) slugInpEl.value = finalSlug;
    }
    if (isEdit && existing) {
      const idx = nextList.findIndex((p) => (existing.dbId != null && p.dbId === existing.dbId) || p.id === existing.id);
      if (idx !== -1) nextList[idx] = record;
    } else {
      nextList.unshift(record);
    }

    const submitBtn = e.submitter || e.target.querySelector('button[type="submit"]');
    const submitAction = submitBtn?.dataset?.action || (isEdit && existing?.status !== 'draft' && existing?.active !== false ? 'save' : 'publish');
    if (submitAction === 'draft') {
      record.status = 'draft';
      record.active = false;
    } else {
      record.status = 'active';
      record.active = true;
    }
    const wasDraft = Boolean(isEdit && existing && (existing.status === 'draft' || existing.active === false));
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span>Saving...</span>';
    }

    saveProductsList(nextList);

    // Update page heading/title in place without navigating away
    const headingEl = qs('[data-js="admin-page-title"]');
    if (headingEl) headingEl.textContent = isEdit ? `Edit ${record.name}` : `Edit ${record.name}`;
    document.title = `Edit ${record.name} – Wovenly Admin`;

    setTimeout(() => {
      if (submitBtn) {
        submitBtn.innerHTML = '<span>Saved &#10003;</span>';
      }
      showToast(submitAction === 'draft' ? `Saved "${record.name}" as draft.` : (submitAction === 'publish' ? `Published "${record.name}".` : `Saved "${record.name}".`));
      setTimeout(() => {
        if (submitBtn) {
          submitBtn.disabled = false;
          if (submitAction === 'draft' && isEdit && !wasDraft) {
          const actionRow = qs('[data-js="pf-action-row"]', root);
          if (actionRow) {
            actionRow.innerHTML = `<button type="submit" class="form-actions__btn form-actions__btn--primary" data-action="publish">Publish</button><button type="submit" class="form-actions__btn form-actions__btn--secondary" data-action="draft">Save draft</button>`;
          }
        } else if (submitAction === 'publish' && (wasDraft || !isEdit)) {
          const actionRow = qs('[data-js="pf-action-row"]', root);
          if (actionRow) {
            actionRow.innerHTML = `<button type="submit" class="form-actions__btn form-actions__btn--primary" data-action="save">Save changes</button><button type="submit" class="form-actions__btn form-actions__btn--secondary" data-action="draft">Save draft</button>`;
          }
        } else {
          submitBtn.innerHTML = origBtnHtml || (submitAction === 'draft' ? 'Save draft' : (isEdit ? 'Save changes' : 'Publish'));
        }
        }
        if (!isEdit) {
          window.history.replaceState(null, '', `edit-product.html?id=${encodeURIComponent(record.dbId ?? record.id)}`);
        }
      }, 650);
    }, 550);
  });
}

function copyText(text, label = 'Copied to clipboard.') {
  const done = () => showToast(label);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    });
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    done();
  }
}

function renderGalleryView(root) {
  const all = getAllMediaItems();
  const assignedCount = all.filter((m) => isMediaAssigned(m)).length;
  const unassignedCount = all.length - assignedCount;

  // Build available upload months (newest first) with asset counts
  const monthCounts = new Map();
  all.forEach((m) => {
    const key = getMediaMonthKey(m.createdAt);
    if (key) monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
  });
  const months = Array.from(monthCounts.entries()).sort((a, b) => b[0].localeCompare(a[0]));

  const term = state.search.trim().toLowerCase();
  const matchesSearch = (m) =>
    !term ||
    (m.title || '').toLowerCase().includes(term) ||
    (m.id || '').toLowerCase().includes(term) ||
    (m.alt || '').toLowerCase().includes(term) ||
    (m.description || '').toLowerCase().includes(term) ||
    (Array.isArray(m.tags) && m.tags.some((t) => t.toLowerCase().includes(term))) ||
    (Array.isArray(m.assignedProducts) && m.assignedProducts.some((n) => n.toLowerCase().includes(term))) ||
    (Array.isArray(m.assignedPages) && m.assignedPages.some((n) => n.toLowerCase().includes(term))) ||
    (m.mediaUrl || m.src || '').toLowerCase().includes(term) ||
    (m.folder || '').toLowerCase().includes(term);

  // Pool matching date + assignment + search (so type tab counts update live)
  const pool = all.filter((m) => {
    if (state.galleryMonth !== 'all' && getMediaMonthKey(m.createdAt) !== state.galleryMonth) return false;
    if (state.galleryAssign === 'assigned' && !isMediaAssigned(m)) return false;
    if (state.galleryAssign === 'unassigned' && isMediaAssigned(m)) return false;
    return matchesSearch(m);
  });

  // Pool matching date + type + search (so usage dropdown counts match active filters)
  const usagePool = all.filter((m) => {
    if (state.galleryMonth !== 'all' && getMediaMonthKey(m.createdAt) !== state.galleryMonth) return false;
    if (state.galleryFilter === 'photo' && m.type !== 'photo') return false;
    if (state.galleryFilter === 'video' && m.type !== 'video') return false;
    return matchesSearch(m);
  });
  const scopedAssignedCount = usagePool.filter((m) => isMediaAssigned(m)).length;
  const scopedUnassignedCount = usagePool.length - scopedAssignedCount;

  // Month counts matching type + assignment + search
  const filteredMonthCounts = new Map();
  all.forEach((m) => {
    if (state.galleryFilter === 'photo' && m.type !== 'photo') return;
    if (state.galleryFilter === 'video' && m.type !== 'video') return;
    if (state.galleryAssign === 'assigned' && !isMediaAssigned(m)) return;
    if (state.galleryAssign === 'unassigned' && isMediaAssigned(m)) return;
    if (!matchesSearch(m)) return;
    const key = getMediaMonthKey(m.createdAt);
    if (key) filteredMonthCounts.set(key, (filteredMonthCounts.get(key) || 0) + 1);
  });

  let list = pool;
  if (state.galleryFilter === 'photo') list = list.filter((m) => m.type === 'photo');
  else if (state.galleryFilter === 'video') list = list.filter((m) => m.type === 'video');

  const tabs = [
    { key: 'all', label: 'All', count: pool.length },
    { key: 'photo', label: 'Photos', count: pool.filter((m) => m.type === 'photo').length },
    { key: 'video', label: 'Videos', count: pool.filter((m) => m.type === 'video').length },
  ];

  const hasActiveFilter =
    state.galleryFilter !== 'all' ||
    state.galleryMonth !== 'all' ||
    state.galleryAssign !== 'all' ||
    Boolean(term);

  const validIds = new Set(all.map((m) => m.id));
  state.gallerySelected.forEach((id) => {
    if (!validIds.has(id)) state.gallerySelected.delete(id);
  });
  const selectedCount = state.gallerySelected.size;
  const visibleCount = Math.min(state.galleryLimit || 15, list.length);
  const visibleList = list.slice(0, visibleCount);
  const allVisibleSelected =
    visibleList.length > 0 && visibleList.every((m) => state.gallerySelected.has(m.id));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <div class="segmented" role="group" aria-label="Filter by media type">
          ${tabs
            .map(
              (t) => `
                <button type="button" class="segmented__btn ${state.galleryFilter === t.key ? 'is-active' : ''}" data-js="gallery-filter" data-filter="${t.key}">
                  <span>${escapeHtml(t.label)}</span>
                  <span class="segmented__count">${t.count}</span>
                </button>
              `
            )
            .join('')}
        </div>
        <select class="admin-select" data-js="gallery-filter-month" aria-label="Filter by upload month">
          <option value="all" ${state.galleryMonth === 'all' ? 'selected' : ''}>All dates</option>
          ${months
            .map(
              ([ym, count]) =>
                `<option value="${escapeHtml(ym)}" ${state.galleryMonth === ym ? 'selected' : ''}>${escapeHtml(formatMonthLabel(ym))} (${filteredMonthCounts.get(ym) || 0})</option>`
            )
            .join('')}
        </select>
        <select class="admin-select" data-js="gallery-filter-assign" aria-label="Filter by assignment">
          <option value="all" ${state.galleryAssign === 'all' ? 'selected' : ''}>All usage (${usagePool.length})</option>
          <option value="assigned" ${state.galleryAssign === 'assigned' ? 'selected' : ''}>Assigned (${scopedAssignedCount})</option>
          <option value="unassigned" ${state.galleryAssign === 'unassigned' ? 'selected' : ''}>Unassigned (${scopedUnassignedCount})</option>
        </select>
        ${
          hasActiveFilter
            ? `<button type="button" class="btn btn--secondary btn--sm" data-js="gallery-reset-filters">Reset</button>`
            : ''
        }
      </div>
      <div class="admin-toolbar__actions">
        ${
          state.gallerySelectMode
            ? `<button type="button" class="btn btn--secondary btn--sm" data-js="gallery-bulk-cancel">Done</button>`
            : `<button type="button" class="btn btn--secondary btn--sm" data-js="gallery-toggle-bulk" ${list.length ? '' : 'disabled'}>${iconSvg('check', 'icon--sm')}<span>Bulk select</span></button>`
        }
      </div>
    </div>

    ${
      state.gallerySelectMode
        ? `
      <div class="gallery-bulk-bar" data-js="gallery-bulk-bar" role="region" aria-label="Bulk selection actions">
        <div class="gallery-bulk-bar__left">
          <span class="gallery-bulk-bar__count" data-js="gallery-bulk-count">${selectedCount} selected</span>
          <button type="button" class="btn btn--secondary btn--sm" data-js="gallery-bulk-select-visible" ${visibleList.length ? '' : 'disabled'}>
            ${allVisibleSelected ? 'Deselect visible' : `Select visible (${visibleList.length})`}
          </button>
          ${
            selectedCount > 0
              ? `<button type="button" class="btn btn--secondary btn--sm" data-js="gallery-bulk-clear">Clear</button>`
              : ''
          }
        </div>
        <div class="gallery-bulk-bar__right">
          <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="gallery-bulk-delete" ${selectedCount ? '' : 'disabled'}>
            ${iconSvg('trash', 'icon--sm')}<span>Delete permanently${selectedCount ? ` (${selectedCount})` : ''}</span>
          </button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="gallery-bulk-cancel">Cancel</button>
        </div>
      </div>
    `
        : ''
    }

    ${
      list.length
        ? (() => {
            const remaining = list.length - visibleCount;
            const nextBatch = Math.min(15, remaining);
            const pct = Math.round((visibleCount / list.length) * 100);
            return `
          <div class="gallery-grid ${state.gallerySelectMode ? 'is-select-mode' : ''}">
            ${visibleList
              .map((m) => {
                const isVideo = m.type === 'video';
                const thumbSrc = m.thumb || m.src;
                const isSelected = state.gallerySelectMode && state.gallerySelected.has(m.id);
                return `
                  <article class="media-card ${isSelected ? 'is-selected' : ''}" data-media-card-id="${escapeHtml(m.id)}">
                    <button type="button" class="media-card__thumb-btn" data-js="preview-media" data-media-id="${escapeHtml(m.id)}" title="${escapeHtml(m.title)}" aria-label="${state.gallerySelectMode ? `Select ${escapeHtml(m.title)}` : `Open ${escapeHtml(m.title)}`}" ${state.gallerySelectMode ? `aria-pressed="${isSelected ? 'true' : 'false'}"` : ''}>
                      ${
                        state.gallerySelectMode
                          ? `<span class="media-card__check" aria-hidden="true">${iconSvg('check', 'icon--sm')}</span>`
                          : ''
                      }
                      ${
                        isVideo
                          ? `<video src="${escapeHtml(assetUrl(m.src))}" ${m.poster ? `poster="${escapeHtml(assetUrl(m.poster))}"` : ''} muted playsinline preload="metadata" aria-hidden="true"></video>
                             <span class="media-card__play" aria-hidden="true"><span class="media-card__play-circle">${iconSvg('play', 'icon--sm')}</span></span>`
                          : `<img src="${escapeHtml(assetUrl(thumbSrc))}" alt="${escapeHtml(m.title)}" width="300" height="300" loading="lazy">`
                      }
                    </button>
                  </article>
                `;
              })
              .join('')}
          </div>

          <div class="gallery-load-more">
            <p class="gallery-load-more__text">Showing <strong>${visibleCount}</strong> of <strong>${list.length}</strong> ${list.length === 1 ? 'item' : 'items'}</p>
            <div class="gallery-load-more__track" aria-hidden="true">
              <div class="gallery-load-more__fill" style="width:${pct}%"></div>
            </div>
            ${
              remaining > 0
                ? `<button type="button" class="btn btn--secondary" data-js="gallery-show-more">Show more (${nextBatch} of ${remaining} left)</button>`
                : `<p class="admin-card__sub">All ${list.length} items loaded</p>`
            }
          </div>
        `;
          })()
        : `<div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);"><p class="text-muted">No photos or videos match this filter.</p><button type="button" class="btn btn--secondary btn--sm" data-js="open-add-media">Add media</button></div>`
    }
  `;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function detectMediaType(file) {
  if (file.type?.startsWith('video/')) return 'video';
  if (file.type?.startsWith('image/')) return 'photo';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['mp4', 'webm', 'mov', 'ogg', 'm4v'].includes(ext)) return 'video';
  return 'photo';
}

function openAddMediaModal() {
  const modal = qs('[data-js="media-modal"]');
  const dialog = qs('[data-js="media-modal-dialog"]');
  const titleEl = qs('[data-js="media-modal-title"]');
  const subEl = qs('[data-js="media-modal-subtitle"]');
  const body = qs('[data-js="media-modal-body"]');
  if (!modal || !body) return;

  let activeObjectUrl = null;
  let uploadInterval = null;

  const setHeader = (title, sub, expanded = false) => {
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;
    dialog?.classList.toggle('is-expanded', expanded);
  };

  const renderDropzone = () => {
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
    setHeader('Add media', 'Select or drop a photo or video to upload.', false);
    body.innerHTML = `
      <input id="gm-picker-input" class="visually-hidden" type="file" accept="image/*,video/*">
      <div class="media-dropzone" data-js="gm-dropzone" role="button" tabindex="0" aria-label="Upload photo or video">
        <span class="media-dropzone__icon" aria-hidden="true">
          ${iconSvg('image', 'icon--lg')}
        </span>
        <p class="media-dropzone__title">Drop a photo or video to upload</p>
        <p class="media-dropzone__hint">Photos (JPG, PNG, WebP, GIF) and Videos (MP4, WebM, MOV) are automatically detected.</p>
        <label class="btn btn--primary btn--sm" for="gm-picker-input" style="cursor:pointer;">Select file</label>
      </div>
    `;

    const fileInput = qs('#gm-picker-input', body);
    const zone = qs('[data-js="gm-dropzone"]', body);

    const onFilePicked = (file) => {
      if (!file) return;
      const isValid =
        file.type.startsWith('image/') ||
        file.type.startsWith('video/') ||
        /\.(jpe?g|png|webp|gif|svg|mp4|webm|mov|m4v|ogg)$/i.test(file.name);
      if (!isValid) {
        showToast('Unsupported file type. Select a photo or video.');
        return;
      }
      startUploadFlow(file);
    };

    fileInput?.addEventListener('change', (e) => {
      onFilePicked(e.target.files?.[0]);
    });

    if (zone) {
      zone.addEventListener('click', (e) => {
        if (e.target.closest('label')) return;
        fileInput?.click();
      });
      zone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput?.click();
        }
      });
      ['dragenter', 'dragover'].forEach((evt) => {
        zone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          zone.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        zone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (evt === 'drop' || !zone.contains(e.relatedTarget)) {
            zone.classList.remove('is-dragover');
          }
        });
      });
      zone.addEventListener('drop', (e) => {
        onFilePicked(e.dataTransfer?.files?.[0]);
      });
    }
  };

  const startUploadFlow = (file) => {
    const mediaType = detectMediaType(file);
    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Untitled media';
    const mediaSlug = slugify(baseName) || 'media';
    const mediaId = `MED-${Math.floor(100000 + Math.random() * 900000)}`;
    const generatedUrl =
      mediaType === 'video'
        ? `assets/video/${mediaSlug}.${(file.name.split('.').pop() || 'mp4').toLowerCase()}`
        : `assets/img/uploads/${mediaSlug}.${(file.name.split('.').pop() || 'webp').toLowerCase()}`;

    setHeader(
      `Uploading ${mediaType}...`,
      file.name,
      false
    );

    body.innerHTML = `
      <div class="media-upload-progress">
        <span class="status-pill ${mediaType === 'video' ? 'status-pill--video' : 'status-pill--active'}">${mediaType === 'video' ? 'Video detected' : 'Photo detected'}</span>
        <p style="font-weight:600;">${escapeHtml(file.name)}</p>
        <div class="media-upload-progress__bar" aria-label="Upload progress">
          <div class="media-upload-progress__fill" data-js="gm-progress-fill"></div>
        </div>
        <p class="admin-card__sub" data-js="gm-progress-text">0% &middot; ${escapeHtml(formatBytes(file.size))}</p>
      </div>
    `;

    let persistedSrc = '';
    let realGeneratedUrl = generatedUrl;
    let realMediaId = mediaId;
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    activeObjectUrl = URL.createObjectURL(file);

    if (csrf) {
      const fill = qs('[data-js="gm-progress-fill"]', body);
      const txt = qs('[data-js="gm-progress-text"]', body);
      if (fill) fill.style.width = '45%';
      if (txt) txt.textContent = `Uploading to server · ${formatBytes(file.size)}`;

      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', baseName);

      fetch('/api/v1/media/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
        body: fd,
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok || !data.media?.url) {
            throw new Error(data.message || data.error || 'Upload failed');
          }
          persistedSrc = data.media.url;
          realGeneratedUrl = data.media.url;
          realMediaId = `MED-${data.media.id}`;
          if (fill) fill.style.width = '100%';
          if (txt) txt.textContent = `100% · Saved to database`;
          setTimeout(() => {
            renderDetailsStep({
              file,
              mediaType,
              mediaId: realMediaId,
              baseName,
              generatedUrl: realGeneratedUrl,
              previewUrl: persistedSrc,
              getPersistedSrc: () => persistedSrc,
              isSessionOnly: false,
            });
          }, 150);
        })
        .catch((err) => {
          if (fill) fill.style.width = '100%';
          if (txt) txt.textContent = `Upload error: ${err.message}`;
          showToast(`Upload failed: ${err.message}`, 'error');
        });
      return;
    }

    const canPersistDataUrl = mediaType === 'photo' && file.size <= 1.5 * 1024 * 1024;
    if (canPersistDataUrl) {
      const reader = new FileReader();
      reader.onload = () => {
        persistedSrc = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    }

    let pct = 12;
    clearInterval(uploadInterval);
    uploadInterval = setInterval(() => {
      pct = Math.min(100, pct + 22);
      const fill = qs('[data-js="gm-progress-fill"]', body);
      const txt = qs('[data-js="gm-progress-text"]', body);
      if (fill) fill.style.width = `${pct}%`;
      if (txt) txt.textContent = `${pct}% · ${formatBytes(file.size)}`;
      if (pct >= 100) {
        clearInterval(uploadInterval);
        setTimeout(() => {
          renderDetailsStep({
            file,
            mediaType,
            mediaId,
            baseName,
            generatedUrl,
            previewUrl: activeObjectUrl,
            getPersistedSrc: () => persistedSrc || activeObjectUrl,
            isSessionOnly: !canPersistDataUrl,
          });
        }, 180);
      }
    }, 90);
  };

  const renderDetailsStep = ({ file, mediaType, mediaId, baseName, generatedUrl, previewUrl, getPersistedSrc, isSessionOnly }) => {
    const isVideo = mediaType === 'video';
    setHeader(
      isVideo ? 'Video details' : 'Photo details',
      `Auto-detected as ${isVideo ? 'Video' : 'Photo'} · Complete metadata and save to Gallery.`,
      true
    );

    const prettyTitle = baseName.replace(/\b\w/g, (c) => c.toUpperCase());

    body.innerHTML = `
      <form data-js="add-media-details-form" style="display:flex;flex-direction:column;gap:var(--space-4);">
        <div class="media-editor-grid">
          <!-- Left: Live Preview & File Metadata -->
          <div class="media-editor-preview">
            <div class="media-editor-stage ${isVideo ? 'media-editor-stage--video' : ''}">
              ${
                isVideo
                  ? `<video data-js="gm-preview-el" src="${escapeHtml(previewUrl)}" controls playsinline preload="metadata"></video>`
                  : `<img data-js="gm-preview-el" src="${escapeHtml(previewUrl)}" alt="${escapeHtml(prettyTitle)}">`
              }
            </div>
            <div class="media-file-meta">
              <div class="media-file-meta__row">
                <span class="text-muted">Detected type</span>
                <span class="status-pill ${isVideo ? 'status-pill--video' : 'status-pill--active'}">${isVideo ? 'Video' : 'Photo'}</span>
              </div>
              <div class="media-file-meta__row">
                <span class="text-muted">File name</span>
                <strong style="max-width:65%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(file.name)}</strong>
              </div>
              <div class="media-file-meta__row">
                <span class="text-muted">File size</span>
                <span>${escapeHtml(formatBytes(file.size))}</span>
              </div>
              <div class="media-file-meta__row">
                <span class="text-muted">${isVideo ? 'Duration / Resolution' : 'Dimensions'}</span>
                <span data-js="gm-dims">Detecting...</span>
              </div>
            </div>
            ${
              isSessionOnly
                ? `<p class="admin-card__sub">${isVideo ? 'Note: Large videos preview in this browser session (connect backend storage for permanent hosting).' : 'Note: Photos over 1.5 MB preview in this session only.'}</p>`
                : ''
            }
            <button type="button" class="btn btn--secondary btn--sm" data-js="gm-replace-file">Replace file</button>
          </div>

          <!-- Right: Type-specific Media Metadata Form -->
          <div class="media-editor-fields">
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label">Media ID</label>
                <div class="locked-field">
                  <input class="field__input locked-field__input" type="text" name="mediaId" value="${escapeHtml(mediaId)}" readonly>
                  <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
                </div>
              </div>
              <div class="field">
                <label class="field__label" for="gmd-folder">Folder</label>
                <select id="gmd-folder" class="field__input field__select" name="folder">
                  <option value="Products">Products</option>
                  <option value="Site & Lookbook">Site &amp; Lookbook</option>
                  <option value="Custom">Custom</option>
                </select>
              </div>
            </div>

            <div class="field">
              <label class="field__label" for="gmd-url">Media URL / path</label>
              <div class="promo-inline">
                <input id="gmd-url" class="field__input" type="text" name="mediaUrl" value="${escapeHtml(generatedUrl)}" readonly style="background-color:var(--color-paper);color:var(--color-muted);font-size:var(--text-xs);">
                <button type="button" class="btn btn--secondary btn--sm" data-js="copy-media-src" data-src="${escapeHtml(generatedUrl)}" aria-label="Copy media URL">${iconSvg('copy', 'icon--sm')}</button>
              </div>
            </div>

            <div class="field">
              <label class="field__label" for="gmd-title">Title</label>
              <input id="gmd-title" class="field__input" type="text" name="title" value="${escapeHtml(prettyTitle)}" required>
            </div>

            ${
              isVideo
                ? `
                  <div class="field">
                    <label class="field__label" for="gmd-poster">Poster / thumbnail URL (optional)</label>
                    <input id="gmd-poster" class="field__input" type="text" name="poster" placeholder="assets/img/products/linen-shirt-sage-front-800.webp">
                  </div>
                `
                : `
                  <div class="field">
                    <label class="field__label" for="gmd-alt">Alt text</label>
                    <input id="gmd-alt" class="field__input" type="text" name="alt" value="${escapeHtml(prettyTitle)}" placeholder="Describe the photo for accessibility & SEO">
                  </div>
                `
            }

            <div class="field">
              <label class="field__label" for="gmd-desc">${isVideo ? 'Video description' : 'Description / caption'}</label>
              <textarea id="gmd-desc" class="field__input field__input--textarea" style="min-height:84px;" name="description" placeholder="Optional notes, fit details, or caption..."></textarea>
            </div>

            <div class="field">
              <label class="field__label" for="gmd-tags">Tags (comma separated)</label>
              <input id="gmd-tags" class="field__input" type="text" name="tags" placeholder="${isVideo ? 'e.g. fit-demo, linen, outerwear' : 'e.g. linen, shirt, sage'}">
            </div>
          </div>
        </div>

        <div class="drawer-sticky-actions">
          <button type="button" class="btn btn--secondary" data-js="close-media-modal">Cancel</button>
          <button type="submit" class="btn btn--primary">Save to gallery</button>
        </div>
      </form>
    `;

    // Detect image dimensions or video duration/resolution
    const dimsEl = qs('[data-js="gm-dims"]', body);
    const prevEl = qs('[data-js="gm-preview-el"]', body);
    if (prevEl && dimsEl) {
      if (isVideo) {
        prevEl.addEventListener('loadedmetadata', () => {
          const dur = formatDuration(prevEl.duration);
          const res = prevEl.videoWidth ? `${prevEl.videoWidth}×${prevEl.videoHeight}` : '';
          dimsEl.textContent = [dur, res].filter(Boolean).join(' · ') || 'Ready';
        });
      } else {
        prevEl.addEventListener('load', () => {
          dimsEl.textContent = prevEl.naturalWidth ? `${prevEl.naturalWidth} × ${prevEl.naturalHeight} px` : 'Ready';
        });
      }
    }

    qs('[data-js="gm-replace-file"]', body)?.addEventListener('click', renderDropzone);

    qs('[data-js="add-media-details-form"]', body)?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const title = String(fd.get('title') || '').trim();
      if (!title) {
        showToast('Enter a title for this media item.');
        return;
      }
      const tags = String(fd.get('tags') || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const record = {
        id: mediaId,
        title,
        type: mediaType,
        folder: String(fd.get('folder') || 'Custom'),
        src: getPersistedSrc(),
        copyValue: generatedUrl,
        mediaUrl: generatedUrl,
        fileName: file.name,
        fileSize: file.size,
        dimensions: dimsEl?.textContent && dimsEl.textContent !== 'Detecting...' ? dimsEl.textContent : '',
        alt: String(fd.get('alt') || '').trim(),
        poster: String(fd.get('poster') || '').trim(),
        description: String(fd.get('description') || '').trim(),
        tags,
        createdAt: new Date().toISOString(),
      };
      const list = getCustomMedia();
      list.unshift(record);
      saveCustomMedia(list);
      activeObjectUrl = null; // keep URL alive for session video preview
      closeMediaModals();
      showToast(`Saved ${mediaType} "${title}" (${mediaId}) to Gallery.`);
      renderActiveTab();
    });
  };

  renderDropzone();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
}

function openMediaPreviewModal(mediaId) {
  const item = getAllMediaItems().find((m) => m.id === mediaId);
  const modal = qs('[data-js="media-preview-modal"]');
  const titleEl = qs('[data-js="media-preview-title"]');
  const metaEl = qs('[data-js="media-preview-meta"]');
  const body = qs('[data-js="media-preview-body"]');
  if (!item || !modal || !body) return;

  const isVideo = item.type === 'video';
  const displayUrl = item.mediaUrl || item.copyValue || item.src || '';
  const folderOptions = ['Products', 'Site & Lookbook', 'Custom'];
  const currentFolder = folderOptions.includes(item.folder) ? item.folder : 'Products';
  const tagsValue = Array.isArray(item.tags) ? item.tags.join(', ') : '';

  if (titleEl) titleEl.textContent = isVideo ? 'Video details' : 'Photo details';
  if (metaEl) {
    metaEl.textContent = [
      isVideo ? 'Video' : 'Photo',
      'Edit attachment metadata and save changes.',
    ].join(' · ');
  }

  body.innerHTML = `
    <form data-js="edit-media-details-form" style="display:flex;flex-direction:column;gap:var(--space-4);">
      <div class="media-editor-grid">
        <!-- Left: Live Preview & File Metadata -->
        <div class="media-editor-preview">
          <div class="media-editor-stage ${isVideo ? 'media-editor-stage--video' : ''}">
            ${
              isVideo
                ? `<video data-js="emd-preview-el" src="${escapeHtml(assetUrl(item.src))}" ${item.poster ? `poster="${escapeHtml(assetUrl(item.poster))}"` : ''} controls playsinline preload="metadata"></video>`
                : `<img data-js="emd-preview-el" src="${escapeHtml(assetUrl(item.src))}" alt="${escapeHtml(item.alt || item.title)}">`
            }
          </div>
          <div class="media-file-meta">
            <div class="media-file-meta__row">
              <span class="text-muted">Type</span>
              <span class="status-pill ${isVideo ? 'status-pill--video' : 'status-pill--active'}">${isVideo ? 'Video' : 'Photo'}</span>
            </div>
            <div class="media-file-meta__row">
              <span class="text-muted">File name</span>
              <strong style="max-width:65%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(item.fileName || '')}">${escapeHtml(item.fileName || '—')}</strong>
            </div>
            ${
              item.fileSize
                ? `<div class="media-file-meta__row">
                    <span class="text-muted">File size</span>
                    <span>${escapeHtml(formatBytes(item.fileSize))}</span>
                  </div>`
                : ''
            }
            <div class="media-file-meta__row">
              <span class="text-muted">${isVideo ? 'Duration / Resolution' : 'Dimensions'}</span>
              <span data-js="emd-dims">${escapeHtml(item.dimensions || 'Detecting...')}</span>
            </div>
            <div class="media-file-meta__row">
              <span class="text-muted">Uploaded</span>
              <span>${escapeHtml(formatDate(item.createdAt))}</span>
            </div>
            <div class="media-file-meta__row">
              <span class="text-muted">Assigned to</span>
              <span style="max-width:65%;text-align:right;">${(() => {
                const prods = Array.isArray(item.assignedProducts) ? item.assignedProducts : [];
                const pages = Array.isArray(item.assignedPages) ? item.assignedPages : [];
                const parts = [
                  ...prods,
                  ...pages.map((p) => `${p} page`),
                ];
                return parts.length ? escapeHtml(parts.join(', ')) : 'Unassigned';
              })()}</span>
            </div>
          </div>
        </div>

        <!-- Right: Editable Attachment Metadata Form -->
        <div class="media-editor-fields">
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label">Media ID</label>
              <div class="locked-field">
                <input class="field__input locked-field__input" type="text" name="mediaId" value="${escapeHtml(item.id)}" readonly>
                <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="emd-folder">Folder</label>
              <select id="emd-folder" class="field__input field__select" name="folder">
                ${folderOptions
                  .map(
                    (f) => `<option value="${escapeHtml(f)}" ${currentFolder === f ? 'selected' : ''}>${escapeHtml(f)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="emd-url">Media URL / path</label>
            <div class="promo-inline">
              <input id="emd-url" class="field__input" type="text" name="mediaUrl" value="${escapeHtml(displayUrl)}" readonly style="background-color:var(--color-paper);color:var(--color-muted);font-size:var(--text-xs);">
              <button type="button" class="btn btn--secondary btn--sm" data-js="copy-media-src" data-src="${escapeHtml(displayUrl)}" aria-label="Copy media URL">${iconSvg('copy', 'icon--sm')}</button>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="emd-title">Title</label>
            <input id="emd-title" class="field__input" type="text" name="title" value="${escapeHtml(item.title)}" required>
          </div>

          ${
            isVideo
              ? `
                <div class="field">
                  <label class="field__label" for="emd-poster">Poster / thumbnail URL (optional)</label>
                  <input id="emd-poster" class="field__input" type="text" name="poster" value="${escapeHtml(item.poster || '')}" placeholder="assets/img/products/linen-shirt-sage-front-800.webp">
                </div>
              `
              : `
                <div class="field">
                  <label class="field__label" for="emd-alt">Alt text</label>
                  <input id="emd-alt" class="field__input" type="text" name="alt" value="${escapeHtml(item.alt || '')}" placeholder="Describe the photo for accessibility & SEO">
                </div>
              `
          }

          <div class="field">
            <label class="field__label" for="emd-desc">${isVideo ? 'Video description' : 'Description / caption'}</label>
            <textarea id="emd-desc" class="field__input field__input--textarea" style="min-height:84px;" name="description" placeholder="Optional notes, fit details, or caption...">${escapeHtml(item.description || '')}</textarea>
          </div>

          <div class="field">
            <label class="field__label" for="emd-tags">Tags (comma separated)</label>
            <input id="emd-tags" class="field__input" type="text" name="tags" value="${escapeHtml(tagsValue)}" placeholder="${isVideo ? 'e.g. fit-demo, linen, outerwear' : 'e.g. linen, shirt, sage'}">
          </div>
        </div>
      </div>

      <div class="drawer-sticky-actions" style="${item.isCustom ? 'justify-content:space-between;' : ''}">
        ${
          item.isCustom
            ? `<button type="button" class="btn btn--secondary btn--sm" style="color:var(--color-error);" data-js="delete-media" data-media-id="${escapeHtml(item.id)}">${iconSvg('trash', 'icon--sm')}<span>Delete</span></button>`
            : ''
        }
        <div style="display:flex;align-items:center;gap:var(--space-2);">
          <button type="button" class="btn btn--secondary" data-js="close-media-preview">Cancel</button>
          <button type="submit" class="btn btn--primary">Save changes</button>
        </div>
      </div>
    </form>
  `;

  // Detect natural image dimensions or video duration/resolution
  const dimsEl = qs('[data-js="emd-dims"]', body);
  const prevEl = qs('[data-js="emd-preview-el"]', body);
  if (prevEl && dimsEl) {
    const updateDims = () => {
      if (isVideo) {
        const dur = formatDuration(prevEl.duration);
        const res = prevEl.videoWidth ? `${prevEl.videoWidth}×${prevEl.videoHeight}` : '';
        const text = [dur, res].filter(Boolean).join(' · ');
        if (text) dimsEl.textContent = text;
        else if (!item.dimensions) dimsEl.textContent = 'Ready';
      } else {
        if (prevEl.naturalWidth) dimsEl.textContent = `${prevEl.naturalWidth} × ${prevEl.naturalHeight} px`;
        else if (!item.dimensions) dimsEl.textContent = 'Ready';
      }
    };
    if (isVideo) {
      if (prevEl.readyState >= 1) updateDims();
      prevEl.addEventListener('loadedmetadata', updateDims);
      prevEl.addEventListener('error', () => {
        if (!item.dimensions) dimsEl.textContent = '—';
      });
    } else {
      if (prevEl.complete && prevEl.naturalWidth) updateDims();
      prevEl.addEventListener('load', updateDims);
      prevEl.addEventListener('error', () => {
        if (!item.dimensions) dimsEl.textContent = '—';
      });
    }
  }

  // Live poster update preview when editing a video's poster URL
  const posterInput = qs('#emd-poster', body);
  if (isVideo && posterInput && prevEl) {
    posterInput.addEventListener('change', () => {
      const nextPoster = posterInput.value.trim();
      if (nextPoster) prevEl.setAttribute('poster', assetUrl(nextPoster));
      else prevEl.removeAttribute('poster');
    });
  }

  qs('[data-js="edit-media-details-form"]', body)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    if (!title) {
      showToast('Enter a title for this media item.');
      return;
    }
    const folder = String(fd.get('folder') || item.folder || 'Custom');
    const alt = isVideo ? '' : String(fd.get('alt') || '').trim();
    const poster = isVideo ? String(fd.get('poster') || '').trim() : '';
    const description = String(fd.get('description') || '').trim();
    const tags = String(fd.get('tags') || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const dimsText = dimsEl?.textContent && dimsEl.textContent !== 'Detecting...' && dimsEl.textContent !== '—'
      ? dimsEl.textContent
      : item.dimensions || '';

    if (item.isCustom) {
      const list = getCustomMedia();
      const idx = list.findIndex((m) => m.id === item.id);
      if (idx !== -1) {
        list[idx] = {
          ...list[idx],
          title,
          folder,
          alt,
          poster,
          description,
          tags,
          dimensions: dimsText,
          updatedAt: new Date().toISOString(),
        };
        saveCustomMedia(list);
      }
    } else {
      const metaMap = getMediaMetaMap();
      metaMap[item.id] = {
        title,
        folder,
        alt,
        poster,
        description,
        tags,
        dimensions: dimsText,
        updatedAt: new Date().toISOString(),
      };
      saveMediaMetaMap(metaMap);
    }

    closeMediaModals();
    showToast(`Saved changes to "${title}".`);
    renderActiveTab();
  });

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
}

let activeConfirmCallback = null;
let confirmCloseTimer = null;

function closeConfirmModal(afterClose = null) {
  const modal = qs('#admin-confirm-modal');
  if (!modal || !modal.classList.contains('is-open')) {
    if (typeof afterClose === 'function') afterClose();
    return;
  }
  clearTimeout(confirmCloseTimer);
  activeConfirmCallback = null;
  modal.classList.add('is-closing');
  confirmCloseTimer = setTimeout(() => {
    modal.classList.remove('is-open', 'is-closing');
    modal.setAttribute('aria-hidden', 'true');
    const anyOtherOpen = qs('.admin-modal.is-open, .admin-drawer.is-open');
    if (!anyOtherOpen) document.body.classList.remove('is-scroll-locked');
    if (typeof afterClose === 'function') afterClose();
  }, 160);
}

function openConfirmModal({
  title = 'Confirm action',
  message = 'Are you sure you want to continue?',
  warning = '',
  thumbs = [],
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm = null,
}) {
  let modal = qs('#admin-confirm-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'admin-confirm-modal';
    modal.className = 'admin-modal admin-modal--confirm';
    modal.setAttribute('role', 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'confirm-modal-title');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="admin-modal__backdrop" data-js="confirm-cancel"></div>
      <div class="admin-modal__dialog admin-modal__dialog--confirm">
        <div class="confirm-modal-body" data-js="confirm-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-js="confirm-cancel"]')) {
        closeConfirmModal();
      } else if (e.target.closest('[data-js="confirm-accept"]')) {
        const cb = activeConfirmCallback;
        closeConfirmModal(cb);
      }
    });
  }

  clearTimeout(confirmCloseTimer);
  modal.classList.remove('is-closing');
  activeConfirmCallback = onConfirm;
  const body = qs('[data-js="confirm-modal-body"]', modal);
  if (!body) return;

  const maxThumbs = 5;
  const extraCount = thumbs.length > maxThumbs ? thumbs.length - (maxThumbs - 1) : 0;
  const shownThumbs = extraCount ? thumbs.slice(0, maxThumbs - 1) : thumbs.slice(0, maxThumbs);
  const isSingleThumb = thumbs.length === 1;

  body.innerHTML = `
    <button type="button" class="btn--icon confirm-modal-close" data-js="confirm-cancel" aria-label="Close confirmation dialog">
      ${iconSvg('close', 'icon--sm')}
    </button>
    <span class="confirm-modal-icon ${danger ? 'confirm-modal-icon--danger' : ''}" aria-hidden="true">
      ${iconSvg(danger ? 'trash' : 'check')}
    </span>
    <div class="confirm-modal-text">
      <h2 id="confirm-modal-title" class="confirm-modal-title">${escapeHtml(title)}</h2>
      <p class="confirm-modal-msg">${escapeHtml(message)}</p>
    </div>
    ${
      shownThumbs.length
        ? `<div class="confirm-modal-thumbs ${isSingleThumb ? 'confirm-modal-thumbs--single' : ''}" aria-hidden="true">
            ${shownThumbs
              .map((t, idx) =>
                t.type === 'video'
                  ? `<span class="confirm-modal-thumb" style="--i:${idx};"><video src="${escapeHtml(assetUrl(t.src))}" ${t.poster ? `poster="${escapeHtml(assetUrl(t.poster))}"` : ''} muted playsinline preload="metadata"></video></span>`
                  : `<span class="confirm-modal-thumb" style="--i:${idx};"><img src="${escapeHtml(assetUrl(t.thumb || t.src))}" alt=""></span>`
              )
              .join('')}
            ${extraCount ? `<span class="confirm-modal-thumb confirm-modal-thumb--more" style="--i:${shownThumbs.length};">+${extraCount}</span>` : ''}
          </div>`
        : ''
    }
    ${warning ? `<div class="confirm-modal-warning">${escapeHtml(warning)}</div>` : ''}
    <div class="confirm-modal-actions">
      <button type="button" class="btn btn--secondary" data-js="confirm-cancel">${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-js="confirm-accept">${escapeHtml(confirmLabel)}</button>
    </div>
  `;

  modal.classList.remove('is-open');
  void modal.offsetWidth;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
  qs('[data-js="confirm-accept"]', modal)?.focus();
}

function closeMediaModals() {
  qsa('[data-js="media-modal"], [data-js="media-preview-modal"]').forEach((m) => {
    m.classList.remove('is-open');
    m.setAttribute('aria-hidden', 'true');
    qsa('video', m).forEach((v) => v.pause());
  });
  document.body.classList.remove('is-scroll-locked');
}

function closeCatalogModal() {
  const modal = qs('#admin-catalog-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  const anyOtherOpen = qs('.admin-modal.is-open, .admin-drawer.is-open');
  if (!anyOtherOpen) document.body.classList.remove('is-scroll-locked');
}

function openCatalogModal({ title, subtitle = '', bodyHtml, onMount = null }) {
  let modal = qs('#admin-catalog-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'admin-catalog-modal';
    modal.className = 'admin-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'catalog-modal-title');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="admin-modal__backdrop" data-js="close-catalog-modal"></div>
      <div class="admin-modal__dialog admin-modal__dialog--catalog">
        <div class="admin-drawer__head">
          <div>
            <h2 id="catalog-modal-title" data-js="catalog-modal-title"></h2>
            <p class="admin-card__sub" data-js="catalog-modal-sub"></p>
          </div>
          <button type="button" class="btn--icon" data-js="close-catalog-modal" aria-label="Close modal">
            ${iconSvg('close')}
          </button>
        </div>
        <div class="admin-modal__body" data-js="catalog-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-js="close-catalog-modal"]')) closeCatalogModal();
    });
  }
  qs('[data-js="catalog-modal-title"]', modal).textContent = title;
  qs('.admin-modal__dialog', modal)?.classList.remove('admin-modal__dialog--picker');
  const subEl = qs('[data-js="catalog-modal-sub"]', modal);
  subEl.textContent = subtitle;
  subEl.hidden = !subtitle;
  const body = qs('[data-js="catalog-modal-body"]', modal);
  body.innerHTML = bodyHtml;
  if (typeof onMount === 'function') onMount(body);
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');
}

function renderStarsHtml(rating) {
  const r = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return `<span class="review-stars" aria-label="${r} out of 5 stars">${Array.from({ length: 5 }, (_, i) =>
    `<span class="${i < r ? '' : 'review-stars__empty'}" aria-hidden="true">★</span>`
  ).join('')}</span>`;
}

function resolveCategoryImgSrc(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|\.\.\/|assets\/)/i.test(s)) return assetUrl(s);
  return assetUrl(`assets/img/categories/${s}-480.webp`);
}

function buildCategoryTreeRows(cats, { excludeId = '' } = {}) {
  const valid = cats.filter((c) => !excludeId || c.id !== excludeId);
  const byId = new Map(valid.map((c) => [c.id, c]));
  const childrenMap = new Map();
  valid.forEach((c) => {
    const pKey = c.parentId && byId.has(c.parentId) && c.parentId !== c.id ? c.parentId : '__root__';
    if (!childrenMap.has(pKey)) childrenMap.set(pKey, []);
    childrenMap.get(pKey).push(c);
  });

  const rows = [];
  const visited = new Set();
  const walk = (parentKey, depth) => {
    const nodes = childrenMap.get(parentKey) || [];
    nodes.forEach((node) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      rows.push({ cat: node, depth });
      walk(node.id, depth + 1);
    });
  };
  walk('__root__', 0);
  // Safety fallback for any cyclic parent references
  valid.forEach((c) => {
    if (!visited.has(c.id)) rows.push({ cat: c, depth: 0 });
  });
  return rows;
}

function renderCategoriesView(root) {
  const products = getProductsList();
  const allCats = getCategoriesList();
  const catNameMap = new Map(allCats.map((c) => [c.id, c.name]));
  const term = state.search.trim().toLowerCase();
  const filtered = allCats.filter(
    (c) =>
      !term ||
      c.name.toLowerCase().includes(term) ||
      c.id.toLowerCase().includes(term) ||
      (c.description || '').toLowerCase().includes(term) ||
      (c.parentId && (catNameMap.get(c.parentId) || '').toLowerCase().includes(term))
  );
  const list = buildCategoryTreeRows(filtered);
  const pg = paginateTable(list, 'category', 'category', 'categories', 'Categories pagination');
  const pageList = pg.slice;
  const validIds = new Set(allCats.map((c) => c.id));
  state.categorySelected.forEach((id) => {
    if (!validIds.has(id)) state.categorySelected.delete(id);
  });
  const selectedCount = state.categorySelected.size;
  const visibleIds = pageList.map((r) => r.cat.id);
  const allVisibleChecked = visibleIds.length > 0 && visibleIds.every((id) => state.categorySelected.has(id));
  const someVisibleChecked = visibleIds.some((id) => state.categorySelected.has(id));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <p class="admin-card__sub">${list.length} ${list.length === 1 ? 'category' : 'categories'} in catalog</p>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    ${
      selectedCount > 0
        ? `
      <div class="gallery-bulk-bar" role="region" aria-label="Category bulk actions">
        <div class="gallery-bulk-bar__left">
          <span class="gallery-bulk-bar__count">${selectedCount} selected</span>
          <button type="button" class="btn btn--secondary btn--sm" data-js="cat-bulk-vis" data-vis="allow">Allow search</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="cat-bulk-vis" data-vis="disallow">Disallow search</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="cat-bulk-clear">Clear</button>
        </div>
        <div class="gallery-bulk-bar__right">
          <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="cat-bulk-delete">
            ${iconSvg('trash', 'icon--sm')}<span>Delete selected (${selectedCount})</span>
          </button>
        </div>
      </div>
    `
        : ''
    }

    <div class="admin-card" style="padding:0;overflow:hidden;">
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th class="table-check-col">
                <input type="checkbox" class="table-check" data-js="cat-select-all" aria-label="Select all categories" ${allVisibleChecked ? 'checked' : ''} ${list.length ? '' : 'disabled'}>
              </th>
              <th>Category</th>
              <th>Description</th>
              <th>Search</th>
              <th>Products</th>
              <th style="text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageList.length
                ? pageList.map(({ cat: c, depth }) => {
                    const count = products.filter((p) => p.category === c.id).length;
                    const imgSrc = resolveCategoryImgSrc(c.image);
                    const allowSearch = (c.seo?.visibility || 'allow') !== 'disallow';
                    const isChecked = state.categorySelected.has(c.id);
                    return `
                      <tr class="${depth > 0 ? 'cat-row--child' : ''} ${isChecked ? 'cat-row--selected' : ''}">
                        <td class="table-check-col">
                          <input type="checkbox" class="table-check" data-js="cat-select-row" value="${escapeHtml(c.id)}" aria-label="Select ${escapeHtml(c.name)}" ${isChecked ? 'checked' : ''}>
                        </td>
                        <td>
                          <div class="cat-cell-wrap" style="--cat-depth:${depth};">
                            ${depth > 0 ? `<span class="cat-tree-branch" aria-hidden="true"></span>` : ''}
                            ${imgSrc ? `<img class="cat-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(c.alt || c.name)}" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="cat-thumb" aria-hidden="true"></span>`}
                            <div>
                              <strong>${escapeHtml(c.name)}</strong>
                              <div class="admin-card__sub">${escapeHtml(c.id)}</div>
                            </div>
                          </div>
                        </td>
                        <td style="max-width:260px;"><span class="text-muted">${escapeHtml(c.description || '—')}</span></td>
                        <td><span class="status-pill ${allowSearch ? 'status-pill--instock' : 'status-pill--out'}">${allowSearch ? 'Allow' : 'Disallow'}</span></td>
                        <td><span class="status-pill status-pill--active">${count}</span></td>
                        <td style="text-align:right;">
                          <div style="display:inline-flex;gap:var(--space-1);">
                            <a class="icon-action" href="edit-category.html?id=${encodeURIComponent(c.id)}" aria-label="Edit ${escapeHtml(c.name)}">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-category" data-id="${escapeHtml(c.id)}" aria-label="Delete ${escapeHtml(c.name)}">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="6" style="text-align:center;padding:var(--space-6);"><span class="text-muted">No categories match your search.</span></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
    ${pg.barHtml}
  `;

  const selectAllEl = qs('[data-js="cat-select-all"]', root);
  if (selectAllEl) selectAllEl.indeterminate = someVisibleChecked && !allVisibleChecked;
}

function renderCategoryFormView(root, { isEdit = false } = {}) {
  const allCats = getCategoriesList();
  const editId = isEdit ? new URLSearchParams(window.location.search).get('id') || '' : '';
  const existing = isEdit ? allCats.find((c) => c.id === editId) : null;

  if (isEdit && !existing) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>Category not found</h2>
        <p class="text-muted">The requested category could not be located.</p>
        <a class="btn btn--primary btn--sm" href="categories.html">Back to categories</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    const titleEl = qs('[data-js="admin-page-title"]');
    if (titleEl) titleEl.textContent = `Edit ${existing.name}`;
  }

  const parentOptions = buildCategoryTreeRows(allCats, { excludeId: existing?.id || '' });
  const initialImg = existing?.image || '';
  const initialBanner = existing?.banner || '';
  const initialAlt = existing?.alt || '';
  const initialMetaTitle = existing?.seo?.metaTitle || '';
  const initialMetaDesc = existing?.seo?.metaDescription || '';
  const initialVis = (existing?.seo?.visibility || 'allow') === 'disallow' ? 'disallow' : 'allow';

  root.innerHTML = `
    <form class="product-form-layout" data-js="category-page-form" novalidate>
      <!-- Left Column: Details, Images, SEO -->
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Category details -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>1. Category details</h2>
              <p class="admin-card__sub">Name, URL slug, hierarchy, and storefront description.</p>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="cf-name">Category name</label>
              <input id="cf-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Knitwear" required>
            </div>
            <div class="field">
              <label class="field__label" for="cf-slug">Slug</label>
              ${
                isEdit
                  ? `<div class="locked-field">
                      <input id="cf-slug" class="field__input locked-field__input" type="text" name="id" value="${escapeHtml(existing?.id || '')}" readonly>
                      <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
                    </div>`
                  : `<input id="cf-slug" class="field__input" type="text" name="id" value="" placeholder="auto-generated-slug">`
              }
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="cf-parent">Parent category</label>
            <select id="cf-parent" class="field__input field__select" name="parentId">
              <option value="" ${!existing?.parentId ? 'selected' : ''}>None (Top-level category)</option>
              ${parentOptions
                .map(
                  ({ cat: p, depth }) => `<option value="${escapeHtml(p.id)}" ${existing?.parentId === p.id ? 'selected' : ''}>${depth > 0 ? `${'— '.repeat(depth)}` : ''}${escapeHtml(p.name)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="field">
            <label class="field__label" for="cf-desc">Description</label>
            <textarea id="cf-desc" class="field__input field__input--textarea" style="min-height:110px;" name="description" placeholder="Describe the fabrics, silhouettes, and seasonal pieces in this category...">${escapeHtml(existing?.description || '')}</textarea>
          </div>
        </section>

        <!-- 2. Category images -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>2. Category images</h2>
              <p class="admin-card__sub">Choose from your Gallery, upload a local photo, or paste an image URL/stem.</p>
            </div>
          </div>

          <div class="cat-media-grid">
            <!-- Thumbnail / Cover Image -->
            <div class="cat-media-slot">
              <strong style="font-size:var(--text-sm);">Thumbnail image</strong>
              <div class="cat-media-slot__stage" data-js="cf-img-stage">
                ${
                  initialImg
                    ? `<img src="${escapeHtml(resolveCategoryImgSrc(initialImg))}" alt="${escapeHtml(initialAlt || existing?.name || 'Category thumbnail')}">`
                    : `${iconSvg('image', 'icon--lg')}<span style="font-size:var(--text-xs);">No thumbnail selected</span>`
                }
              </div>
              <input class="field__input" type="text" name="image" data-js="cf-img-input" value="${escapeHtml(initialImg)}" placeholder="e.g. shirts or assets/img/...">
              <div class="cat-media-slot__actions">
                <button type="button" class="btn btn--secondary btn--sm" data-js="cf-pick-img" data-target="image">Choose from gallery</button>
                <label class="btn btn--secondary btn--sm" style="cursor:pointer;">
                  Upload
                  <input type="file" accept="image/*" class="visually-hidden" data-js="cf-upload-img" data-target="image">
                </label>
                <button type="button" class="btn btn--ghost btn--sm" data-js="cf-clear-img" data-target="image" ${initialImg ? '' : 'hidden'}>Remove</button>
              </div>
            </div>

            <!-- Banner Image -->
            <div class="cat-media-slot">
              <strong style="font-size:var(--text-sm);">Banner image (optional)</strong>
              <div class="cat-media-slot__stage cat-media-slot__stage--banner" data-js="cf-banner-stage">
                ${
                  initialBanner
                    ? `<img src="${escapeHtml(resolveCategoryImgSrc(initialBanner))}" alt="Category banner">`
                    : `${iconSvg('image', 'icon--lg')}<span style="font-size:var(--text-xs);">Wide header banner (16:9 recommended)</span>`
                }
              </div>
              <input class="field__input" type="text" name="banner" data-js="cf-banner-input" value="${escapeHtml(initialBanner)}" placeholder="assets/img/hero/hero-main-800.webp or https://...">
              <div class="cat-media-slot__actions">
                <button type="button" class="btn btn--secondary btn--sm" data-js="cf-pick-img" data-target="banner">Choose from gallery</button>
                <label class="btn btn--secondary btn--sm" style="cursor:pointer;">
                  Upload
                  <input type="file" accept="image/*" class="visually-hidden" data-js="cf-upload-img" data-target="banner">
                </label>
                <button type="button" class="btn btn--ghost btn--sm" data-js="cf-clear-img" data-target="banner" ${initialBanner ? '' : 'hidden'}>Remove</button>
              </div>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="cf-alt">Image alt text</label>
            <input id="cf-alt" class="field__input" type="text" name="alt" value="${escapeHtml(initialAlt)}" placeholder="Describe the category image for accessibility & SEO">
          </div>
        </section>

        <!-- 3. SEO Metadata -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>3. SEO metadata</h2>
              <p class="admin-card__sub">Control how this category appears in search engines and social previews.</p>
            </div>
          </div>

          <div class="field">
            <div class="seo-field-head">
              <label class="field__label" for="cf-meta-title">Meta title</label>
              <span class="seo-counter" data-js="cf-meta-title-count">0 / 60</span>
            </div>
            <input id="cf-meta-title" class="field__input" type="text" name="metaTitle" value="${escapeHtml(initialMetaTitle)}" placeholder="e.g. Linen & Cotton Shirts – Wovenly">
          </div>

          <div class="field">
            <div class="seo-field-head">
              <label class="field__label" for="cf-meta-desc">Meta description</label>
              <span class="seo-counter" data-js="cf-meta-desc-count">0 / 160</span>
            </div>
            <textarea id="cf-meta-desc" class="field__input field__input--textarea" style="min-height:88px;" name="metaDescription" placeholder="Concise summary shown in Google search results...">${escapeHtml(initialMetaDesc)}</textarea>
          </div>

          <div class="field">
            <span class="field__label">Search visibility</span>
            <div class="seo-visibility-grid" data-js="cf-vis-group">
              <label class="seo-vis-card ${initialVis === 'allow' ? 'is-selected' : ''}">
                <input type="radio" name="seoVisibility" value="allow" ${initialVis === 'allow' ? 'checked' : ''}>
                <span>
                  <span class="seo-vis-card__title">Allow indexing</span>
                  <span class="seo-vis-card__sub">Visible to Google &amp; search engines (index, follow)</span>
                </span>
              </label>
              <label class="seo-vis-card ${initialVis === 'disallow' ? 'is-selected' : ''}">
                <input type="radio" name="seoVisibility" value="disallow" ${initialVis === 'disallow' ? 'checked' : ''}>
                <span>
                  <span class="seo-vis-card__title">Disallow indexing</span>
                  <span class="seo-vis-card__sub">Hide this category from search engines (noindex, nofollow)</span>
                </span>
              </label>
            </div>
          </div>

          <div class="seo-preview">
            <div class="seo-preview__label">
              <span>Search engine preview</span>
              <span class="status-pill ${initialVis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}" data-js="cf-seo-badge">${initialVis === 'allow' ? 'Index allowed' : 'Noindex'}</span>
            </div>
            <span class="seo-preview__url" data-js="cf-seo-url">wovenly.example/shop.html?category=${escapeHtml(existing?.id || 'your-category')}</span>
            <span class="seo-preview__title" data-js="cf-seo-title">${escapeHtml(initialMetaTitle || (existing?.name ? `${existing.name} – Wovenly` : 'Category name – Wovenly'))}</span>
            <span class="seo-preview__desc" data-js="cf-seo-desc">${escapeHtml(initialMetaDesc || existing?.description || 'Meta description will appear here for shoppers searching on Google.')}</span>
          </div>
        </section>
      </div>

      <!-- Right Column: Sticky Storefront Preview & Actions -->
      <aside class="product-form-side">
        <div class="admin-card">
          <div class="admin-card__head">
            <h3>Storefront preview</h3>
          </div>
          <div class="cat-preview-card__img" data-js="cf-prev-img">
            ${
              initialImg
                ? `<img src="${escapeHtml(resolveCategoryImgSrc(initialImg))}" alt="">`
                : `${iconSvg('image', 'icon--lg')}`
            }
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-1);">
            <strong style="font-size:var(--text-lg);" data-js="cf-prev-name">${escapeHtml(existing?.name || 'Category name')}</strong>
            <span class="admin-card__sub" data-js="cf-prev-parent">${existing?.parentId ? `Inside ${escapeHtml(allCats.find((c) => c.id === existing.parentId)?.name || existing.parentId)}` : 'Top-level category'}</span>
            <p class="admin-card__sub" style="margin-block-start:var(--space-1);" data-js="cf-prev-desc">${escapeHtml(existing?.description || 'Add a description to preview how this category reads on the storefront.')}</p>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
            <span class="admin-card__sub">Search visibility</span>
            <span class="status-pill ${initialVis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}" data-js="cf-prev-vis">${initialVis === 'allow' ? 'Allow' : 'Disallow'}</span>
          </div>
          <div class="form-actions" style="padding-block-start:var(--space-2);">
            <div class="form-actions__row">
              <button type="submit" class="form-actions__btn form-actions__btn--primary">${isEdit ? 'Save changes' : 'Create category'}</button>
              <a class="form-actions__btn form-actions__btn--secondary" href="categories.html">Cancel</a>
            </div>
            ${
              isEdit && existing
                ? `<div class="form-actions__divider"></div>
                   <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="cf-delete-btn">${iconSvg('trash', 'icon--sm')}<span>Delete category</span></button>`
                : ''
            }
          </div>
        </div>
      </aside>
    </form>
  `;

  const form = qs('[data-js="category-page-form"]', root);
  if (!form) return;

  const nameInput = qs('#cf-name', form);
  const slugInput = qs('#cf-slug', form);
  const parentSelect = qs('#cf-parent', form);
  const descInput = qs('#cf-desc', form);
  const imgInput = qs('[data-js="cf-img-input"]', form);
  const bannerInput = qs('[data-js="cf-banner-input"]', form);
  const metaTitleInput = qs('#cf-meta-title', form);
  const metaDescInput = qs('#cf-meta-desc', form);
  let slugEditedManually = isEdit;

  const updateStage = (target, val) => {
    const src = resolveCategoryImgSrc(val);
    const stage = qs(target === 'banner' ? '[data-js="cf-banner-stage"]' : '[data-js="cf-img-stage"]', form);
    const clearBtn = qs(`[data-js="cf-clear-img"][data-target="${target}"]`, form);
    if (clearBtn) clearBtn.hidden = !String(val || '').trim();
    if (stage) {
      stage.innerHTML = src
        ? `<img src="${escapeHtml(src)}" alt="" onerror="this.parentElement.innerHTML='<span style=font-size:var(--text-xs);>Image not found</span>'">`
        : `${iconSvg('image', 'icon--lg')}<span style="font-size:var(--text-xs);">${target === 'banner' ? 'Wide header banner (16:9 recommended)' : 'No thumbnail selected'}</span>`;
    }
    if (target === 'image') {
      const prevImg = qs('[data-js="cf-prev-img"]', form);
      if (prevImg) {
        prevImg.innerHTML = src ? `<img src="${escapeHtml(src)}" alt="">` : `${iconSvg('image', 'icon--lg')}`;
      }
    }
  };

  const syncLivePreview = () => {
    const name = nameInput?.value.trim() || '';
    const slug = slugInput?.value.trim() || 'your-category';
    const desc = descInput?.value.trim() || '';
    const metaTitle = metaTitleInput?.value.trim() || '';
    const metaDesc = metaDescInput?.value.trim() || '';
    const parentVal = parentSelect?.value || '';
    const parentText = parentVal ? (allCats.find((c) => c.id === parentVal)?.name || parentVal) : '';
    const vis = form.querySelector('input[name="seoVisibility"]:checked')?.value || 'allow';

    qsa('.seo-vis-card', form).forEach((card) => {
      const inp = card.querySelector('input');
      card.classList.toggle('is-selected', Boolean(inp?.checked));
    });

    const tCount = qs('[data-js="cf-meta-title-count"]', form);
    if (tCount) {
      tCount.textContent = `${metaTitle.length} / 60`;
      tCount.classList.toggle('is-over', metaTitle.length > 60);
    }
    const dCount = qs('[data-js="cf-meta-desc-count"]', form);
    if (dCount) {
      dCount.textContent = `${metaDesc.length} / 160`;
      dCount.classList.toggle('is-over', metaDesc.length > 160);
    }

    const seoUrl = qs('[data-js="cf-seo-url"]', form);
    const seoTitle = qs('[data-js="cf-seo-title"]', form);
    const seoDesc = qs('[data-js="cf-seo-desc"]', form);
    const seoBadge = qs('[data-js="cf-seo-badge"]', form);
    if (seoUrl) seoUrl.textContent = `wovenly.example/shop.html?category=${slug}`;
    if (seoTitle) seoTitle.textContent = metaTitle || (name ? `${name} – Wovenly` : 'Category name – Wovenly');
    if (seoDesc) seoDesc.textContent = metaDesc || desc || 'Meta description will appear here for shoppers searching on Google.';
    if (seoBadge) {
      seoBadge.textContent = vis === 'allow' ? 'Index allowed' : 'Noindex';
      seoBadge.className = `status-pill ${vis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}`;
    }

    const prevName = qs('[data-js="cf-prev-name"]', form);
    const prevParent = qs('[data-js="cf-prev-parent"]', form);
    const prevDesc = qs('[data-js="cf-prev-desc"]', form);
    const prevVis = qs('[data-js="cf-prev-vis"]', form);
    if (prevName) prevName.textContent = name || 'Category name';
    if (prevParent) prevParent.textContent = parentText ? `Inside ${parentText}` : 'Top-level category';
    if (prevDesc) prevDesc.textContent = desc || 'Add a description to preview how this category reads on the storefront.';
    if (prevVis) {
      prevVis.textContent = vis === 'allow' ? 'Allow' : 'Disallow';
      prevVis.className = `status-pill ${vis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}`;
    }
  };

  if (!isEdit) {
    nameInput?.addEventListener('input', () => {
      if (!slugEditedManually && slugInput) slugInput.value = slugify(nameInput.value);
      syncLivePreview();
    });
    slugInput?.addEventListener('input', () => {
      slugEditedManually = Boolean(slugInput.value.trim());
      syncLivePreview();
    });
  } else {
    nameInput?.addEventListener('input', syncLivePreview);
  }

  [parentSelect, descInput, metaTitleInput, metaDescInput].forEach((el) => {
    el?.addEventListener('input', syncLivePreview);
    el?.addEventListener('change', syncLivePreview);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'seoVisibility') syncLivePreview();
  });

  imgInput?.addEventListener('input', () => updateStage('image', imgInput.value));
  bannerInput?.addEventListener('input', () => updateStage('banner', bannerInput.value));

  form.addEventListener('click', (e) => {
    const clearBtn = e.target.closest('[data-js="cf-clear-img"]');
    if (clearBtn) {
      const target = clearBtn.dataset.target;
      const inp = target === 'banner' ? bannerInput : imgInput;
      if (inp) inp.value = '';
      updateStage(target, '');
      return;
    }

    const pickBtn = e.target.closest('[data-js="cf-pick-img"]');
    if (pickBtn) {
      const target = pickBtn.dataset.target;
      const photos = getAllMediaItems().filter((m) => m.type === 'photo');
      openCatalogModal({
        title: target === 'banner' ? 'Choose banner image' : 'Choose category thumbnail',
        subtitle: 'Select any photo from your Gallery.',
        bodyHtml: photos.length
          ? `<div class="cat-gallery-picker">
              ${photos
                .map(
                  (m) => `
                  <button type="button" class="cat-gallery-picker__item" data-js="cf-select-media" data-src="${escapeHtml(m.src)}" title="${escapeHtml(m.title)}">
                    <img src="${escapeHtml(assetUrl(m.thumb || m.src))}" alt="${escapeHtml(m.title)}" loading="lazy">
                  </button>`
                )
                .join('')}
            </div>`
          : `<p class="text-muted">No photos available in your Gallery yet.</p>`,
        onMount: (body) => {
          body.addEventListener('click', (ev) => {
            const tile = ev.target.closest('[data-js="cf-select-media"]');
            if (!tile) return;
            const val = tile.dataset.src || '';
            const inp = target === 'banner' ? bannerInput : imgInput;
            if (inp) inp.value = val;
            updateStage(target, val);
            closeCatalogModal();
          });
        },
      });
      return;
    }

    if (e.target.closest('[data-js="cf-delete-btn"]') && isEdit && existing) {
      openConfirmModal({
        title: 'Delete category?',
        message: `Remove "${existing.name}" from categories? Products using it remain in your catalog.`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveCategoriesList(getCategoriesList().filter((c) => c.id !== existing.id));
          showToast(`Deleted category "${existing.name}".`);
          setTimeout(() => { window.location.href = 'categories.html'; }, 240);
        },
      });
    }
  });

  form.addEventListener('change', (e) => {
    const fileInp = e.target.closest('[data-js="cf-upload-img"]');
    if (!fileInp) return;
    const file = fileInp.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return showToast('Please select an image file.');
    if (file.size > 1.5 * 1024 * 1024) return showToast('Choose an image under 1.5 MB for local storage persistence.');
    const target = fileInp.dataset.target;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const inp = target === 'banner' ? bannerInput : imgInput;
      if (inp) inp.value = dataUrl;
      updateStage(target, dataUrl);
      showToast('Image loaded and previewed.');
    };
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const rawSlug = String(fd.get('id') || '').trim();
    const id = isEdit && existing ? existing.id : (slugify(rawSlug || name) || `cat-${Date.now()}`);
    if (!name) {
      showToast('Enter a category name.');
      nameInput?.focus();
      return;
    }
    const next = getCategoriesList();
    if (!isEdit && next.some((c) => c.id === id)) {
      showToast(`Category slug "${id}" already exists. Choose a unique slug.`);
      slugInput?.focus();
      return;
    }
    const record = {
      id,
      name,
      parentId: String(fd.get('parentId') || '').trim(),
      description: String(fd.get('description') || '').trim(),
      image: String(fd.get('image') || '').trim(),
      banner: String(fd.get('banner') || '').trim(),
      alt: String(fd.get('alt') || '').trim() || name,
      seo: {
        metaTitle: String(fd.get('metaTitle') || '').trim(),
        metaDescription: String(fd.get('metaDescription') || '').trim(),
        visibility: String(fd.get('seoVisibility') || 'allow') === 'disallow' ? 'disallow' : 'allow',
      },
    };
    if (isEdit && existing) {
      const idx = next.findIndex((c) => c.id === existing.id);
      if (idx !== -1) next[idx] = record;
    } else {
      next.push(record);
    }
    saveCategoriesList(next);
    showToast(isEdit ? `Saved category "${name}".` : `Created category "${name}".`);
    setTimeout(() => { window.location.href = 'categories.html'; }, 260);
  });

  syncLivePreview();
}

function resolveBrandThumbSrc(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|\.\.\/|assets\/)/i.test(s)) return assetUrl(s);
  return assetUrl(`assets/img/products/${s}-480.webp`);
}

function renderBrandsView(root) {
  const products = getProductsList();
  const allBrands = getBrandsList();
  const term = state.search.trim().toLowerCase();
  const filtered = allBrands.filter(
    (b) =>
      !term ||
      b.name.toLowerCase().includes(term) ||
      b.id.toLowerCase().includes(term) ||
      (b.country || b.origin || '').toLowerCase().includes(term) ||
      (b.website || '').toLowerCase().includes(term) ||
      (b.description || '').toLowerCase().includes(term)
  );
  const list = buildCategoryTreeRows(filtered);
  const pg = paginateTable(list, 'brand', 'brand', 'brands', 'Brands pagination');
  const pageList = pg.slice;
  const validIds = new Set(allBrands.map((b) => b.id));
  state.brandSelected.forEach((id) => {
    if (!validIds.has(id)) state.brandSelected.delete(id);
  });
  const selectedCount = state.brandSelected.size;
  const visibleIds = pageList.map((r) => r.cat.id);
  const allVisibleChecked = visibleIds.length > 0 && visibleIds.every((id) => state.brandSelected.has(id));
  const someVisibleChecked = visibleIds.some((id) => state.brandSelected.has(id));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <p class="admin-card__sub">${list.length} ${list.length === 1 ? 'brand' : 'brands'}</p>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    ${
      selectedCount > 0
        ? `
      <div class="gallery-bulk-bar" role="region" aria-label="Brand bulk actions">
        <div class="gallery-bulk-bar__left">
          <span class="gallery-bulk-bar__count">${selectedCount} selected</span>
          <button type="button" class="btn btn--secondary btn--sm" data-js="brand-bulk-status" data-active="true">Set Active</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="brand-bulk-status" data-active="false">Set Paused</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="brand-bulk-clear">Clear</button>
        </div>
        <div class="gallery-bulk-bar__right">
          <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="brand-bulk-delete">
            ${iconSvg('trash', 'icon--sm')}<span>Delete selected (${selectedCount})</span>
          </button>
        </div>
      </div>
    `
        : ''
    }

    <div class="admin-card" style="padding:0;overflow:hidden;">
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th class="table-check-col">
                <input type="checkbox" class="table-check" data-js="brand-select-all" aria-label="Select all brands" ${allVisibleChecked ? 'checked' : ''} ${list.length ? '' : 'disabled'}>
              </th>
              <th>Brand</th>
              <th>Origin</th>
              <th>Website</th>
              <th>Status</th>
              <th>Products</th>
              <th style="text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageList.length
                ? pageList.map(({ cat: b, depth }) => {
                    const count = products.filter((p) => (p.brand || 'wovenly-studio') === b.id).length;
                    const thumbSrc = resolveBrandThumbSrc(b.thumbnail);
                    const country = b.country || b.origin || '—';
                    const siteLabel = b.website ? b.website.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '';
                    const isChecked = state.brandSelected.has(b.id);
                    return `
                      <tr class="${depth > 0 ? 'cat-row--child' : ''} ${isChecked ? 'cat-row--selected' : ''}">
                        <td class="table-check-col">
                          <input type="checkbox" class="table-check" data-js="brand-select-row" value="${escapeHtml(b.id)}" aria-label="Select ${escapeHtml(b.name)}" ${isChecked ? 'checked' : ''}>
                        </td>
                        <td>
                          <div class="cat-cell-wrap" style="--cat-depth:${depth};">
                            ${depth > 0 ? `<span class="cat-tree-branch" aria-hidden="true"></span>` : ''}
                            ${thumbSrc ? `<img class="cat-thumb" src="${escapeHtml(assetUrl(thumbSrc))}" alt="${escapeHtml(b.name)}" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="cat-thumb" style="display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:var(--color-muted);font-size:var(--text-xs);" aria-hidden="true">${escapeHtml((b.name || 'B').slice(0, 2).toUpperCase())}</span>`}
                            <div>
                              <strong>${escapeHtml(b.name)}</strong>
                              <div class="admin-card__sub">${escapeHtml(b.id)}</div>
                            </div>
                          </div>
                        </td>
                        <td>${escapeHtml(country)}</td>
                        <td>${
                          siteLabel
                            ? `<a href="${escapeHtml(b.website)}" target="_blank" rel="noopener" style="color:var(--color-fern);font-size:var(--text-xs);text-decoration:underline;text-underline-offset:2px;">${escapeHtml(siteLabel)}</a>`
                            : `<span class="text-muted">—</span>`
                        }</td>
                        <td><span class="status-pill ${b.active !== false ? 'status-pill--instock' : 'status-pill--out'}">${b.active !== false ? 'Active' : 'Paused'}</span></td>
                        <td><span class="status-pill status-pill--active">${count}</span></td>
                        <td style="text-align:right;">
                          <div style="display:inline-flex;gap:var(--space-1);">
                            <a class="icon-action" href="edit-brand.html?id=${encodeURIComponent(b.id)}" aria-label="Edit ${escapeHtml(b.name)}">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-brand" data-id="${escapeHtml(b.id)}" aria-label="Delete ${escapeHtml(b.name)}">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="7" style="text-align:center;padding:var(--space-6);"><span class="text-muted">No brands match your search.</span></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
    ${pg.barHtml}
  `;

  const selectAllEl = qs('[data-js="brand-select-all"]', root);
  if (selectAllEl) selectAllEl.indeterminate = someVisibleChecked && !allVisibleChecked;
}

function renderBrandFormView(root, { isEdit = false } = {}) {
  const allBrands = getBrandsList();
  const editId = isEdit ? new URLSearchParams(window.location.search).get('id') || '' : '';
  const existing = isEdit ? allBrands.find((b) => b.id === editId) : null;

  if (isEdit && !existing) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>Brand not found</h2>
        <p class="text-muted">The requested brand could not be located.</p>
        <a class="btn btn--primary btn--sm" href="brands.html">Back to brands</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    const titleEl = qs('[data-js="admin-page-title"]');
    if (titleEl) titleEl.textContent = `Edit ${existing.name}`;
  }

  const parentOptions = buildCategoryTreeRows(allBrands, { excludeId: existing?.id || '' });
  const initialThumb = existing?.thumbnail || '';
  const initialCountry = existing?.country || existing?.origin || '';
  const initialSite = existing?.website || '';
  const isActive = existing?.active !== false;

  root.innerHTML = `
    <form class="product-form-layout" data-js="brand-page-form" novalidate>
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Brand details -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>1. Brand details</h2>
              <p class="admin-card__sub">Name, URL slug, parent brand hierarchy, and brand story.</p>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="bf-name">Brand name</label>
              <input id="bf-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Normandy Loom" required>
            </div>
            <div class="field">
              <label class="field__label" for="bf-slug">Slug</label>
              ${
                isEdit
                  ? `<div class="locked-field">
                      <input id="bf-slug" class="field__input locked-field__input" type="text" name="id" value="${escapeHtml(existing?.id || '')}" readonly>
                      <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
                    </div>`
                  : `<input id="bf-slug" class="field__input" type="text" name="id" value="" placeholder="auto-generated-slug">`
              }
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="bf-parent">Parent brand</label>
            <select id="bf-parent" class="field__input field__select" name="parentId">
              <option value="" ${!existing?.parentId ? 'selected' : ''}>None (Top-level brand)</option>
              ${parentOptions
                .map(
                  ({ cat: p, depth }) => `<option value="${escapeHtml(p.id)}" ${existing?.parentId === p.id ? 'selected' : ''}>${depth > 0 ? `${'— '.repeat(depth)}` : ''}${escapeHtml(p.name)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="field">
            <label class="field__label" for="bf-desc">Description</label>
            <textarea id="bf-desc" class="field__input field__input--textarea" style="min-height:110px;" name="description" placeholder="Describe the brand, mill heritage, or signature materials...">${escapeHtml(existing?.description || '')}</textarea>
          </div>
        </section>

        <!-- 2. Brand Website & Country -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>2. Website &amp; origin</h2>
              <p class="admin-card__sub">Official brand URL, country of origin, and catalog status.</p>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="bf-website">Brand website</label>
            <input id="bf-website" class="field__input" type="url" name="website" value="${escapeHtml(initialSite)}" placeholder="https://example.com">
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="bf-country">Origin</label>
              <input id="bf-country" class="field__input" type="text" name="country" list="bf-country-list" value="${escapeHtml(initialCountry)}" placeholder="Select or type origin">
              <datalist id="bf-country-list">
                ${BRAND_COUNTRIES.map((cn) => `<option value="${escapeHtml(cn)}"></option>`).join('')}
              </datalist>
            </div>
            <div class="field">
              <label class="field__label" for="bf-status">Status</label>
              <select id="bf-status" class="field__input field__select" name="status">
                <option value="active" ${isActive ? 'selected' : ''}>Active</option>
                <option value="paused" ${!isActive ? 'selected' : ''}>Paused</option>
              </select>
            </div>
          </div>
        </section>

        <!-- 3. Brand Thumbnail -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>3. Thumbnail</h2>
              <p class="admin-card__sub">Upload a square logo or pick an image from your Gallery.</p>
            </div>
          </div>

          <div class="cat-media-slot" style="max-width:340px;">
            <div class="cat-media-slot__stage" data-js="bf-thumb-stage">
              ${
                initialThumb
                  ? `<img src="${escapeHtml(resolveBrandThumbSrc(initialThumb))}" alt="${escapeHtml(existing?.name || 'Brand thumbnail')}">`
                  : `${iconSvg('image', 'icon--lg')}<span style="font-size:var(--text-xs);">No thumbnail selected</span>`
              }
            </div>
            <input class="field__input" type="text" name="thumbnail" data-js="bf-thumb-input" value="${escapeHtml(initialThumb)}" placeholder="assets/img/... or https://...">
            <div class="cat-media-slot__actions">
              <button type="button" class="btn btn--secondary btn--sm" data-js="bf-pick-thumb">Choose from gallery</button>
              <label class="btn btn--secondary btn--sm" style="cursor:pointer;">
                Upload
                <input type="file" accept="image/*" class="visually-hidden" data-js="bf-upload-thumb">
              </label>
              <button type="button" class="btn btn--ghost btn--sm" data-js="bf-clear-thumb" ${initialThumb ? '' : 'hidden'}>Remove</button>
            </div>
          </div>
        </section>
      </div>

      <!-- Sticky Right Preview & Actions -->
      <aside class="product-form-side">
        <div class="admin-card">
          <div class="admin-card__head">
            <h3>Brand preview</h3>
          </div>
          <div class="cat-preview-card__img" style="aspect-ratio:1/1;" data-js="bf-prev-img">
            ${
              initialThumb
                ? `<img src="${escapeHtml(resolveBrandThumbSrc(initialThumb))}" alt="">`
                : `<span style="font-size:var(--text-2xl);font-weight:700;color:var(--color-muted);">${escapeHtml((existing?.name || 'BR').slice(0, 2).toUpperCase())}</span>`
            }
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-1);">
            <strong style="font-size:var(--text-lg);" data-js="bf-prev-name">${escapeHtml(existing?.name || 'Brand name')}</strong>
            <span class="admin-card__sub" data-js="bf-prev-meta">${escapeHtml([initialCountry, existing?.parentId ? `Sub-brand of ${allBrands.find((b) => b.id === existing.parentId)?.name || existing.parentId}` : 'Top-level brand'].filter(Boolean).join(' · '))}</span>
            <p class="admin-card__sub" style="margin-block-start:var(--space-1);" data-js="bf-prev-desc">${escapeHtml(existing?.description || 'Add a description to preview how this brand appears.')}</p>
            <span class="admin-card__sub" style="color:var(--color-fern);" data-js="bf-prev-site">${escapeHtml(initialSite || '')}</span>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
            <span class="admin-card__sub">Status</span>
            <span class="status-pill ${isActive ? 'status-pill--instock' : 'status-pill--out'}" data-js="bf-prev-status">${isActive ? 'Active' : 'Paused'}</span>
          </div>
          <div class="form-actions" style="padding-block-start:var(--space-2);">
            <div class="form-actions__row">
              <button type="submit" class="form-actions__btn form-actions__btn--primary">${isEdit ? 'Save changes' : 'Create brand'}</button>
              <a class="form-actions__btn form-actions__btn--secondary" href="brands.html">Cancel</a>
            </div>
            ${
              isEdit && existing
                ? `<div class="form-actions__divider"></div>
                   <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="bf-delete-btn">${iconSvg('trash', 'icon--sm')}<span>Delete brand</span></button>`
                : ''
            }
          </div>
        </div>
      </aside>
    </form>
  `;

  const form = qs('[data-js="brand-page-form"]', root);
  if (!form) return;

  const nameInput = qs('#bf-name', form);
  const slugInput = qs('#bf-slug', form);
  const parentSelect = qs('#bf-parent', form);
  const descInput = qs('#bf-desc', form);
  const siteInput = qs('#bf-website', form);
  const countryInput = qs('#bf-country', form);
  const statusSelect = qs('#bf-status', form);
  const thumbInput = qs('[data-js="bf-thumb-input"]', form);
  let slugEditedManually = isEdit;

  const updateThumbStage = (val) => {
    const src = resolveBrandThumbSrc(val);
    const stage = qs('[data-js="bf-thumb-stage"]', form);
    const clearBtn = qs('[data-js="bf-clear-thumb"]', form);
    const prevImg = qs('[data-js="bf-prev-img"]', form);
    if (clearBtn) clearBtn.hidden = !String(val || '').trim();
    if (stage) {
      stage.innerHTML = src
        ? `<img src="${escapeHtml(src)}" alt="">`
        : `${iconSvg('image', 'icon--lg')}<span style="font-size:var(--text-xs);">No thumbnail selected</span>`;
    }
    if (prevImg) {
      const initials = (nameInput?.value.trim() || 'BR').slice(0, 2).toUpperCase();
      prevImg.innerHTML = src
        ? `<img src="${escapeHtml(src)}" alt="">`
        : `<span style="font-size:var(--text-2xl);font-weight:700;color:var(--color-muted);">${escapeHtml(initials)}</span>`;
    }
  };

  const syncPreview = () => {
    const name = nameInput?.value.trim() || '';
    const country = countryInput?.value.trim() || '';
    const parentVal = parentSelect?.value || '';
    const parentName = parentVal ? (allBrands.find((b) => b.id === parentVal)?.name || parentVal) : '';
    const desc = descInput?.value.trim() || '';
    const site = siteInput?.value.trim() || '';
    const active = (statusSelect?.value || 'active') === 'active';

    qs('[data-js="bf-prev-name"]', form).textContent = name || 'Brand name';
    qs('[data-js="bf-prev-meta"]', form).textContent = [country, parentName ? `Sub-brand of ${parentName}` : 'Top-level brand'].filter(Boolean).join(' · ');
    qs('[data-js="bf-prev-desc"]', form).textContent = desc || 'Add a description to preview how this brand appears.';
    qs('[data-js="bf-prev-site"]', form).textContent = site;
    const statusEl = qs('[data-js="bf-prev-status"]', form);
    if (statusEl) {
      statusEl.textContent = active ? 'Active' : 'Paused';
      statusEl.className = `status-pill ${active ? 'status-pill--instock' : 'status-pill--out'}`;
    }
    if (!thumbInput?.value.trim()) updateThumbStage('');
  };

  if (!isEdit) {
    nameInput?.addEventListener('input', () => {
      if (!slugEditedManually && slugInput) slugInput.value = slugify(nameInput.value);
      syncPreview();
    });
    slugInput?.addEventListener('input', () => {
      slugEditedManually = Boolean(slugInput.value.trim());
    });
  } else {
    nameInput?.addEventListener('input', syncPreview);
  }

  [parentSelect, descInput, siteInput, countryInput, statusSelect].forEach((el) => {
    el?.addEventListener('input', syncPreview);
    el?.addEventListener('change', syncPreview);
  });
  thumbInput?.addEventListener('input', () => updateThumbStage(thumbInput.value));

  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="bf-clear-thumb"]')) {
      if (thumbInput) thumbInput.value = '';
      updateThumbStage('');
      return;
    }

    if (e.target.closest('[data-js="bf-pick-thumb"]')) {
      const photos = getAllMediaItems().filter((m) => m.type === 'photo');
      openCatalogModal({
        title: 'Choose brand thumbnail',
        subtitle: 'Select any photo from your Gallery.',
        bodyHtml: photos.length
          ? `<div class="cat-gallery-picker">
              ${photos
                .map(
                  (m) => `
                  <button type="button" class="cat-gallery-picker__item" data-js="bf-select-media" data-src="${escapeHtml(m.src)}" title="${escapeHtml(m.title)}">
                    <img src="${escapeHtml(assetUrl(m.thumb || m.src))}" alt="${escapeHtml(m.title)}" loading="lazy">
                  </button>`
                )
                .join('')}
            </div>`
          : `<p class="text-muted">No photos available in your Gallery yet.</p>`,
        onMount: (body) => {
          body.addEventListener('click', (ev) => {
            const tile = ev.target.closest('[data-js="bf-select-media"]');
            if (!tile) return;
            const val = tile.dataset.src || '';
            if (thumbInput) thumbInput.value = val;
            updateThumbStage(val);
            closeCatalogModal();
          });
        },
      });
      return;
    }

    if (e.target.closest('[data-js="bf-delete-btn"]') && isEdit && existing) {
      openConfirmModal({
        title: 'Delete brand?',
        message: `Remove "${existing.name}" from brands?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          const next = getBrandsList()
            .filter((b) => b.id !== existing.id)
            .map((b) => (b.parentId === existing.id ? { ...b, parentId: '' } : b));
          saveBrandsList(next);
          showToast(`Deleted brand "${existing.name}".`);
          setTimeout(() => { window.location.href = 'brands.html'; }, 240);
        },
      });
    }
  });

  form.addEventListener('change', (e) => {
    const fileInp = e.target.closest('[data-js="bf-upload-thumb"]');
    if (!fileInp) return;
    const file = fileInp.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return showToast('Please select an image file.');
    if (file.size > 1.5 * 1024 * 1024) return showToast('Choose an image under 1.5 MB for local storage persistence.');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (thumbInput) thumbInput.value = dataUrl;
      updateThumbStage(dataUrl);
      showToast('Thumbnail loaded and previewed.');
    };
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const rawSlug = String(fd.get('id') || '').trim();
    const id = isEdit && existing ? existing.id : (slugify(rawSlug || name) || `brand-${Date.now()}`);
    if (!name) {
      showToast('Enter a brand name.');
      nameInput?.focus();
      return;
    }
    const next = getBrandsList();
    if (!isEdit && next.some((b) => b.id === id)) {
      showToast(`Brand slug "${id}" already exists.`);
      slugInput?.focus();
      return;
    }
    const country = String(fd.get('country') || '').trim();
    const record = {
      id,
      name,
      parentId: String(fd.get('parentId') || '').trim(),
      description: String(fd.get('description') || '').trim(),
      website: String(fd.get('website') || '').trim(),
      country,
      origin: country,
      thumbnail: String(fd.get('thumbnail') || '').trim(),
      active: String(fd.get('status') || 'active') === 'active',
    };
    if (isEdit && existing) {
      const idx = next.findIndex((b) => b.id === existing.id);
      if (idx !== -1) next[idx] = record;
    } else {
      next.push(record);
    }
    saveBrandsList(next);
    showToast(isEdit ? `Saved brand "${name}".` : `Created brand "${name}".`);
    setTimeout(() => { window.location.href = 'brands.html'; }, 260);
  });
}

function renderTagsView(root) {
  const products = getProductsList();
  const allTags = getTagsList();
  const term = state.search.trim().toLowerCase();
  const list = allTags.filter(
    (t) =>
      !term ||
      t.name.toLowerCase().includes(term) ||
      t.id.toLowerCase().includes(term) ||
      (t.description || '').toLowerCase().includes(term)
  );
  const pg = paginateTable(list, 'tag', 'tag', 'tags', 'Tags pagination');
  const pageList = pg.slice;
  const validIds = new Set(allTags.map((t) => t.id));
  state.tagSelected.forEach((id) => {
    if (!validIds.has(id)) state.tagSelected.delete(id);
  });
  const selectedCount = state.tagSelected.size;
  const visibleIds = pageList.map((t) => t.id);
  const allVisibleChecked = visibleIds.length > 0 && visibleIds.every((id) => state.tagSelected.has(id));
  const someVisibleChecked = visibleIds.some((id) => state.tagSelected.has(id));

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <p class="admin-card__sub">${list.length} ${list.length === 1 ? 'tag' : 'tags'}</p>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    ${
      selectedCount > 0
        ? `
      <div class="gallery-bulk-bar" role="region" aria-label="Tag bulk actions">
        <div class="gallery-bulk-bar__left">
          <span class="gallery-bulk-bar__count">${selectedCount} selected</span>
          <button type="button" class="btn btn--secondary btn--sm" data-js="tag-bulk-vis" data-vis="allow">Allow search</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="tag-bulk-vis" data-vis="disallow">Disallow search</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="tag-bulk-clear">Clear</button>
        </div>
        <div class="gallery-bulk-bar__right">
          <button type="button" class="btn btn--secondary btn--sm gallery-bulk-delete" data-js="tag-bulk-delete">
            ${iconSvg('trash', 'icon--sm')}<span>Delete selected (${selectedCount})</span>
          </button>
        </div>
      </div>
    `
        : ''
    }

    <div class="admin-card" style="padding:0;overflow:hidden;">
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th class="table-check-col">
                <input type="checkbox" class="table-check" data-js="tag-select-all" aria-label="Select all tags" ${allVisibleChecked ? 'checked' : ''} ${list.length ? '' : 'disabled'}>
              </th>
              <th>Tag</th>
              <th>Description</th>
              <th>Search</th>
              <th>Products</th>
              <th style="text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageList.length
                ? pageList.map((t) => {
                    const count = products.filter((p) => (p.tags || []).includes(t.id)).length;
                    const allowSearch = (t.seo?.visibility || 'allow') !== 'disallow';
                    const isChecked = state.tagSelected.has(t.id);
                    return `
                      <tr class="${isChecked ? 'cat-row--selected' : ''}">
                        <td class="table-check-col">
                          <input type="checkbox" class="table-check" data-js="tag-select-row" value="${escapeHtml(t.id)}" aria-label="Select ${escapeHtml(t.name)}" ${isChecked ? 'checked' : ''}>
                        </td>
                        <td>
                          <span class="status-pill status-pill--active">${escapeHtml(t.name)}</span>
                          <div class="admin-card__sub" style="margin-block-start:2px;">${escapeHtml(t.id)}</div>
                        </td>
                        <td style="max-width:280px;"><span class="text-muted">${escapeHtml(t.description || '—')}</span></td>
                        <td><span class="status-pill ${allowSearch ? 'status-pill--instock' : 'status-pill--out'}">${allowSearch ? 'Allow' : 'Disallow'}</span></td>
                        <td>${count}</td>
                        <td style="text-align:right;">
                          <div style="display:inline-flex;gap:var(--space-1);">
                            <a class="icon-action" href="edit-tag.html?id=${encodeURIComponent(t.id)}" aria-label="Edit ${escapeHtml(t.name)}">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-tag" data-id="${escapeHtml(t.id)}" aria-label="Delete ${escapeHtml(t.name)}">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="6" style="text-align:center;padding:var(--space-6);"><span class="text-muted">No tags match your search.</span></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
    ${pg.barHtml}
  `;

  const selectAllEl = qs('[data-js="tag-select-all"]', root);
  if (selectAllEl) selectAllEl.indeterminate = someVisibleChecked && !allVisibleChecked;
}

function renderTagFormView(root, { isEdit = false } = {}) {
  const allTags = getTagsList();
  const editId = isEdit ? new URLSearchParams(window.location.search).get('id') || '' : '';
  const existing = isEdit ? allTags.find((t) => t.id === editId) : null;

  if (isEdit && !existing) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>Tag not found</h2>
        <p class="text-muted">The requested tag could not be located.</p>
        <a class="btn btn--primary btn--sm" href="tags.html">Back to tags</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    const titleEl = qs('[data-js="admin-page-title"]');
    if (titleEl) titleEl.textContent = `Edit ${existing.name}`;
  }

  const initialMetaTitle = existing?.seo?.metaTitle || '';
  const initialMetaDesc = existing?.seo?.metaDescription || '';
  const initialVis = (existing?.seo?.visibility || 'allow') === 'disallow' ? 'disallow' : 'allow';

  root.innerHTML = `
    <form class="product-form-layout" data-js="tag-page-form" novalidate>
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Tag details -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>1. Tag details</h2>
              <p class="admin-card__sub">Name, URL slug, and merchandising description.</p>
            </div>
          </div>

          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="tf-name">Tag name</label>
              <input id="tf-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Limited Edition" required>
            </div>
            <div class="field">
              <label class="field__label" for="tf-slug">Slug</label>
              ${
                isEdit
                  ? `<div class="locked-field">
                      <input id="tf-slug" class="field__input locked-field__input" type="text" name="id" value="${escapeHtml(existing?.id || '')}" readonly>
                      <span class="locked-field__icon" aria-hidden="true">${iconSvg('lock', 'icon--sm')}</span>
                    </div>`
                  : `<input id="tf-slug" class="field__input" type="text" name="id" value="" placeholder="auto-generated-slug">`
              }
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="tf-desc">Description</label>
            <textarea id="tf-desc" class="field__input field__input--textarea" style="min-height:110px;" name="description" placeholder="Explain how this tag groups or promotes products...">${escapeHtml(existing?.description || '')}</textarea>
          </div>
        </section>

        <!-- 2. SEO Metadata -->
        <section class="admin-card">
          <div class="admin-card__head">
            <div>
              <h2>2. SEO metadata</h2>
              <p class="admin-card__sub">Control how this tag archive appears in search results.</p>
            </div>
          </div>

          <div class="field">
            <div class="seo-field-head">
              <label class="field__label" for="tf-meta-title">Meta title</label>
              <span class="seo-counter" data-js="tf-meta-title-count">0 / 60</span>
            </div>
            <input id="tf-meta-title" class="field__input" type="text" name="metaTitle" value="${escapeHtml(initialMetaTitle)}" placeholder="e.g. Limited Edition Pieces – Wovenly">
          </div>

          <div class="field">
            <div class="seo-field-head">
              <label class="field__label" for="tf-meta-desc">Meta description</label>
              <span class="seo-counter" data-js="tf-meta-desc-count">0 / 160</span>
            </div>
            <textarea id="tf-meta-desc" class="field__input field__input--textarea" style="min-height:88px;" name="metaDescription" placeholder="Short summary shown in Google search results...">${escapeHtml(initialMetaDesc)}</textarea>
          </div>

          <div class="field">
            <span class="field__label">Search visibility</span>
            <div class="seo-visibility-grid">
              <label class="seo-vis-card ${initialVis === 'allow' ? 'is-selected' : ''}">
                <input type="radio" name="seoVisibility" value="allow" ${initialVis === 'allow' ? 'checked' : ''}>
                <span>
                  <span class="seo-vis-card__title">Allow indexing</span>
                  <span class="seo-vis-card__sub">Visible to Google &amp; search engines (index, follow)</span>
                </span>
              </label>
              <label class="seo-vis-card ${initialVis === 'disallow' ? 'is-selected' : ''}">
                <input type="radio" name="seoVisibility" value="disallow" ${initialVis === 'disallow' ? 'checked' : ''}>
                <span>
                  <span class="seo-vis-card__title">Disallow indexing</span>
                  <span class="seo-vis-card__sub">Hide this tag page from search engines (noindex, nofollow)</span>
                </span>
              </label>
            </div>
          </div>

          <div class="seo-preview">
            <div class="seo-preview__label">
              <span>Search engine preview</span>
              <span class="status-pill ${initialVis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}" data-js="tf-seo-badge">${initialVis === 'allow' ? 'Index allowed' : 'Noindex'}</span>
            </div>
            <span class="seo-preview__url" data-js="tf-seo-url">wovenly.example/shop.html?tag=${escapeHtml(existing?.id || 'your-tag')}</span>
            <span class="seo-preview__title" data-js="tf-seo-title">${escapeHtml(initialMetaTitle || (existing?.name ? `${existing.name} – Wovenly` : 'Tag name – Wovenly'))}</span>
            <span class="seo-preview__desc" data-js="tf-seo-desc">${escapeHtml(initialMetaDesc || existing?.description || 'Meta description will appear here for shoppers searching on Google.')}</span>
          </div>
        </section>
      </div>

      <!-- Sticky Right Preview & Actions -->
      <aside class="product-form-side">
        <div class="admin-card">
          <div class="admin-card__head">
            <h3>Tag preview</h3>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-2);padding:var(--space-4);border-radius:var(--radius-md);background-color:var(--color-paper);border:1px solid var(--color-stone);">
            <span class="status-pill status-pill--active" data-js="tf-prev-badge">${escapeHtml(existing?.name || 'Tag name')}</span>
            <span class="admin-card__sub" data-js="tf-prev-slug">/${escapeHtml(existing?.id || 'tag-slug')}</span>
            <p class="admin-card__sub" data-js="tf-prev-desc">${escapeHtml(existing?.description || 'Add a description to preview how this tag reads.')}</p>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
            <span class="admin-card__sub">Search visibility</span>
            <span class="status-pill ${initialVis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}" data-js="tf-prev-vis">${initialVis === 'allow' ? 'Allow' : 'Disallow'}</span>
          </div>
          <div class="form-actions" style="padding-block-start:var(--space-2);">
            <div class="form-actions__row">
              <button type="submit" class="form-actions__btn form-actions__btn--primary">${isEdit ? 'Save changes' : 'Create tag'}</button>
              <a class="form-actions__btn form-actions__btn--secondary" href="tags.html">Cancel</a>
            </div>
            ${
              isEdit && existing
                ? `<div class="form-actions__divider"></div>
                   <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="tf-delete-btn">${iconSvg('trash', 'icon--sm')}<span>Delete tag</span></button>`
                : ''
            }
          </div>
        </div>
      </aside>
    </form>
  `;

  const form = qs('[data-js="tag-page-form"]', root);
  if (!form) return;

  const nameInput = qs('#tf-name', form);
  const slugInput = qs('#tf-slug', form);
  const descInput = qs('#tf-desc', form);
  const metaTitleInput = qs('#tf-meta-title', form);
  const metaDescInput = qs('#tf-meta-desc', form);
  let slugEditedManually = isEdit;

  const syncPreview = () => {
    const name = nameInput?.value.trim() || '';
    const slug = slugInput?.value.trim() || 'your-tag';
    const desc = descInput?.value.trim() || '';
    const metaTitle = metaTitleInput?.value.trim() || '';
    const metaDesc = metaDescInput?.value.trim() || '';
    const vis = form.querySelector('input[name="seoVisibility"]:checked')?.value || 'allow';

    qsa('.seo-vis-card', form).forEach((card) => {
      card.classList.toggle('is-selected', Boolean(card.querySelector('input')?.checked));
    });

    const tCount = qs('[data-js="tf-meta-title-count"]', form);
    if (tCount) {
      tCount.textContent = `${metaTitle.length} / 60`;
      tCount.classList.toggle('is-over', metaTitle.length > 60);
    }
    const dCount = qs('[data-js="tf-meta-desc-count"]', form);
    if (dCount) {
      dCount.textContent = `${metaDesc.length} / 160`;
      dCount.classList.toggle('is-over', metaDesc.length > 160);
    }

    qs('[data-js="tf-prev-badge"]', form).textContent = name || 'Tag name';
    qs('[data-js="tf-prev-slug"]', form).textContent = `/${slug}`;
    qs('[data-js="tf-prev-desc"]', form).textContent = desc || 'Add a description to preview how this tag reads.';
    const visEl = qs('[data-js="tf-prev-vis"]', form);
    if (visEl) {
      visEl.textContent = vis === 'allow' ? 'Allow' : 'Disallow';
      visEl.className = `status-pill ${vis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}`;
    }
    qs('[data-js="tf-seo-url"]', form).textContent = `wovenly.example/shop.html?tag=${slug}`;
    qs('[data-js="tf-seo-title"]', form).textContent = metaTitle || (name ? `${name} – Wovenly` : 'Tag name – Wovenly');
    qs('[data-js="tf-seo-desc"]', form).textContent = metaDesc || desc || 'Meta description will appear here for shoppers searching on Google.';
    const seoBadge = qs('[data-js="tf-seo-badge"]', form);
    if (seoBadge) {
      seoBadge.textContent = vis === 'allow' ? 'Index allowed' : 'Noindex';
      seoBadge.className = `status-pill ${vis === 'allow' ? 'status-pill--instock' : 'status-pill--out'}`;
    }
  };

  if (!isEdit) {
    nameInput?.addEventListener('input', () => {
      if (!slugEditedManually && slugInput) slugInput.value = slugify(nameInput.value);
      syncPreview();
    });
    slugInput?.addEventListener('input', () => {
      slugEditedManually = Boolean(slugInput.value.trim());
      syncPreview();
    });
  } else {
    nameInput?.addEventListener('input', syncPreview);
  }

  [descInput, metaTitleInput, metaDescInput].forEach((el) => {
    el?.addEventListener('input', syncPreview);
    el?.addEventListener('change', syncPreview);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'seoVisibility') syncPreview();
  });

  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="tf-delete-btn"]') && isEdit && existing) {
      openConfirmModal({
        title: 'Delete tag?',
        message: `Remove tag "${existing.name}"?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveTagsList(getTagsList().filter((t) => t.id !== existing.id));
          showToast(`Deleted tag "${existing.name}".`);
          setTimeout(() => { window.location.href = 'tags.html'; }, 240);
        },
      });
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const rawSlug = String(fd.get('id') || '').trim();
    const id = isEdit && existing ? existing.id : (slugify(rawSlug || name) || `tag-${Date.now()}`);
    if (!name) {
      showToast('Enter a tag name.');
      nameInput?.focus();
      return;
    }
    const next = getTagsList();
    if (!isEdit && next.some((t) => t.id === id)) {
      showToast(`Tag slug "${id}" already exists.`);
      slugInput?.focus();
      return;
    }
    const record = {
      id,
      name,
      description: String(fd.get('description') || '').trim(),
      seo: {
        metaTitle: String(fd.get('metaTitle') || '').trim(),
        metaDescription: String(fd.get('metaDescription') || '').trim(),
        visibility: String(fd.get('seoVisibility') || 'allow') === 'disallow' ? 'disallow' : 'allow',
      },
    };
    if (isEdit && existing) {
      const idx = next.findIndex((t) => t.id === existing.id);
      if (idx !== -1) next[idx] = record;
    } else {
      next.push(record);
    }
    saveTagsList(next);
    showToast(isEdit ? `Saved tag "${name}".` : `Created tag "${name}".`);
    setTimeout(() => { window.location.href = 'tags.html'; }, 260);
  });

  syncPreview();
}

function renderAttributesView(root) {
  const term = state.search.trim().toLowerCase();
  const list = getAttributesList().filter(
    (a) => !term || a.name.toLowerCase().includes(term) || (a.values || []).some((v) => String(v.label || v).toLowerCase().includes(term))
  );
  const pg = paginateTable(list, 'attribute', 'attribute group', 'attribute groups', 'Attributes pagination');
  const pageList = pg.slice;

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <p class="admin-card__sub">${list.length} ${list.length === 1 ? 'attribute group' : 'attribute groups'}</p>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    <div class="admin-card" style="padding:0;overflow:hidden;">
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Attribute</th>
              <th>Type</th>
              <th>Values</th>
              <th style="text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageList.length
                ? pageList.map((a) => `
                  <tr>
                    <td><strong>${escapeHtml(a.name)}</strong><div class="admin-card__sub">${escapeHtml(a.id)}</div></td>
                    <td><span class="status-pill">${a.type === 'swatch' ? 'Color swatch' : 'Text'}</span></td>
                    <td>
                      <div class="attr-values">
                        ${(a.values || []).map((v, i) => {
                          const label = typeof v === 'string' ? v : v.label;
                          const hex = typeof v === 'object' ? v.hex : '';
                          return `
                            <span class="attr-chip">
                              ${a.type === 'swatch' && hex ? `<span class="attr-chip__dot" style="background-color:${escapeHtml(hex)};" aria-hidden="true"></span>` : ''}
                              <span>${escapeHtml(label)}</span>
                              <button type="button" class="attr-chip__del" data-js="remove-attr-value" data-attr-id="${escapeHtml(a.id)}" data-idx="${i}" aria-label="Remove ${escapeHtml(label)}">×</button>
                            </span>
                          `;
                        }).join('')}
                      </div>
                    </td>
                    <td style="text-align:right;">
                      <div style="display:inline-flex;gap:var(--space-1);">
                        <button type="button" class="icon-action" data-js="edit-attribute" data-id="${escapeHtml(a.id)}" aria-label="Edit ${escapeHtml(a.name)}">${iconSvg('edit', 'icon--sm')}</button>
                        <button type="button" class="icon-action icon-action--danger" data-js="delete-attribute" data-id="${escapeHtml(a.id)}" aria-label="Delete ${escapeHtml(a.name)}">${iconSvg('trash', 'icon--sm')}</button>
                      </div>
                    </td>
                  </tr>
                `).join('')
                : `<tr><td colspan="4" style="text-align:center;padding:var(--space-6);"><span class="text-muted">No attributes match your search.</span></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
    ${pg.barHtml}
  `;
}

function openAttributeModal(existingId = null) {
  const list = getAttributesList();
  const existing = existingId ? list.find((a) => a.id === existingId) : null;
  const valuesStr = existing ? (existing.values || []).map((v) => (typeof v === 'string' ? v : v.label)).join(', ') : '';
  openCatalogModal({
    title: existing ? `Edit ${existing.name}` : 'Add attribute',
    subtitle: 'Define reusable product options like Color, Size, Material, or Fit.',
    bodyHtml: `
      <form data-js="attribute-form" style="display:flex;flex-direction:column;gap:var(--space-4);">
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="at-name">Attribute name</label>
            <input id="at-name" class="field__input" type="text" name="name" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Season" required>
          </div>
          <div class="field">
            <label class="field__label" for="at-type">Display type</label>
            <select id="at-type" class="field__input field__select" name="type">
              <option value="text" ${existing?.type === 'swatch' ? '' : 'selected'}>Text / label</option>
              <option value="swatch" ${existing?.type === 'swatch' ? 'selected' : ''}>Color swatch</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="at-vals">Values (comma separated)</label>
          <textarea id="at-vals" class="field__input field__input--textarea" style="min-height:92px;" name="values" placeholder="e.g. Red, Brown, Dusty Rose, Navy" required>${escapeHtml(valuesStr)}</textarea>
        </div>
        <div class="field" data-js="at-swatch-wrap" ${existing?.type === 'swatch' ? '' : 'hidden'}>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <label class="field__label" style="margin:0;">Swatch colors</label>
            <button type="button" class="btn btn--secondary btn--sm" data-js="at-swatch-toggle" aria-expanded="false" style="padding:4px 12px;font-size:var(--text-xs);">
              <span data-js="at-swatch-count">0 colors</span> &#9662;
            </button>
          </div>
          <div data-js="at-swatch-panel" hidden style="margin-top:8px;border:1px solid var(--color-stone);border-radius:14px;background:var(--color-surface);padding:10px;display:flex;flex-direction:column;gap:8px;">
            <input type="search" class="field__input" data-js="at-swatch-search" placeholder="Search colors by name or hex..." style="height:36px;font-size:var(--text-xs);">
            <div data-js="at-swatch-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;max-height:240px;overflow-y:auto;padding-right:2px;"></div>
          </div>
        </div>
        <div class="drawer-sticky-actions">
          <button type="button" class="btn btn--secondary" data-js="close-catalog-modal">Cancel</button>
          <button type="submit" class="btn btn--primary">${existing ? 'Save changes' : 'Create attribute'}</button>
        </div>
      </form>
    `,
    onMount: (body) => {
      const typeSel = qs('#at-type', body);
      const valsEl = qs('#at-vals', body);
      const swatchWrap = qs('[data-js="at-swatch-wrap"]', body);
      const swatchList = qs('[data-js="at-swatch-list"]', body);
      const hexDraft = new Map(
        (existing?.values || [])
          .filter((v) => typeof v === 'object' && v?.label)
          .map((v) => [String(v.label).trim().toLowerCase(), /^#[0-9a-f]{6}$/i.test(v.hex || '') ? v.hex : ''])
      );
      const fallbackHex = (label) => {
        const map = {
          red: '#DC2626', crimson: '#B91C1C', burgundy: '#6D1A2B', maroon: '#7F1D1D',
          coral: '#FB7185', rust: '#B45309', terracotta: '#C26D4A', orange: '#EA580C',
          amber: '#D97706', mustard: '#CA8A04', yellow: '#EAB308', gold: '#C9A227',
          lime: '#65A30D', green: '#16A34A', emerald: '#059669', fern: '#2E6B58',
          forest: '#14532D', olive: '#5C6B52', sage: '#9DB5A5', mint: '#6EE7B7',
          teal: '#0D9488', cyan: '#06B6D4', 'sky blue': '#38BDF8', blue: '#2563EB',
          royal: '#1D4ED8', indigo: '#4F46E5', navy: '#1A2238', lavender: '#A78BFA',
          purple: '#9333EA', violet: '#7C3AED', plum: '#6B21A8', magenta: '#DB2777',
          pink: '#EC4899', rose: '#F43F5E', 'dusty rose': '#C98C8B',
          brown: '#7C4A2D', chocolate: '#4A2C1D', tan: '#D2B48C', camel: '#C19A6B',
          khaki: '#B5A67E', sand: '#D8C7AE', beige: '#E8DCC8', cream: '#F5EFE0',
          ivory: '#EFECE6', natural: '#E4E0D8', stone: '#C9C5BC', taupe: '#8B7D6B',
          silver: '#CBD5E1', gray: '#6B7280', grey: '#6B7280', slate: '#475569',
          charcoal: '#3A3F4B', black: '#1A1A1A', white: '#FFFFFF',
        };
        return map[label.trim().toLowerCase()] || '#2E6B58';
      };

      const swatchToggle = qs('[data-js="at-swatch-toggle"]', body);
      const swatchPanel = qs('[data-js="at-swatch-panel"]', body);
      const swatchSearch = qs('[data-js="at-swatch-search"]', body);
      const swatchCount = qs('[data-js="at-swatch-count"]', body);

      const renderSwatches = () => {
        if (!swatchWrap || !swatchList) return;
        const isSwatch = typeSel?.value === 'swatch';
        swatchWrap.hidden = !isSwatch;
        if (!isSwatch) return;
        const allLabels = String(valsEl?.value || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        allLabels.forEach((label) => {
          const low = label.toLowerCase();
          if (!hexDraft.get(low)) hexDraft.set(low, fallbackHex(label));
        });
        if (swatchCount) swatchCount.textContent = `${allLabels.length} ${allLabels.length === 1 ? 'color' : 'colors'}`;
        const q = String(swatchSearch?.value || '').trim().toLowerCase();
        const labels = q
          ? allLabels.filter((label) => {
              const low = label.toLowerCase();
              const hex = (hexDraft.get(low) || '').toLowerCase();
              return low.includes(q) || hex.includes(q);
            })
          : allLabels;
        swatchList.innerHTML = labels.length
          ? labels.map((label) => {
              const low = label.toLowerCase();
              const hex = hexDraft.get(low) || fallbackHex(label);
              return `
                <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--color-stone);border-radius:12px;background:var(--color-paper);">
                  <input type="color" data-js="at-hex-input" data-label="${escapeHtml(low)}" value="${escapeHtml(hex)}" style="width:28px;height:28px;border:0;background:transparent;padding:0;cursor:pointer;border-radius:6px;">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:var(--text-xs);font-weight:600;color:var(--color-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(label)}</div>
                    <div data-js="at-hex-text" style="font-size:11px;color:var(--color-muted);font-family:monospace;">${escapeHtml(hex.toUpperCase())}</div>
                  </div>
                </div>
              `;
            }).join('')
          : '<div style="grid-column:1/-1;text-align:center;padding:12px;font-size:var(--text-xs);color:var(--color-muted);">No matching colors.</div>';
        swatchList.querySelectorAll('[data-js="at-hex-input"]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const val = inp.value;
            hexDraft.set(inp.dataset.label, val);
            const txt = inp.parentElement?.querySelector('[data-js="at-hex-text"]');
            if (txt) txt.textContent = val.toUpperCase();
          });
        });
      };

      swatchToggle?.addEventListener('click', () => {
        if (!swatchPanel) return;
        const willOpen = swatchPanel.hidden;
        swatchPanel.hidden = !willOpen;
        swatchToggle.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
          renderSwatches();
          swatchSearch?.focus();
        }
      });
      swatchSearch?.addEventListener('input', renderSwatches);
      typeSel?.addEventListener('change', renderSwatches);
      valsEl?.addEventListener('input', renderSwatches);
      renderSwatches();

      qs('[data-js="attribute-form"]', body)?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        const type = String(fd.get('type') || 'text');
        const id = existing ? existing.id : (slugify(name) || `attr-${Date.now()}`);
        const values = String(fd.get('values') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((label) => {
            if (type === 'swatch') {
              const hex = hexDraft.get(label.toLowerCase()) || fallbackHex(label);
              return { label, hex };
            }
            return { label };
          });
        if (!name || !values.length) return showToast('Enter a name and at least one value.');
        const record = { id, name, type, values };
        const next = getAttributesList();
        if (existing) {
          const idx = next.findIndex((a) => a.id === existing.id);
          if (idx !== -1) next[idx] = record;
        } else {
          if (next.some((a) => a.id === id)) return showToast(`Attribute "${name}" already exists.`);
          next.push(record);
        }
        saveAttributesList(next);
        closeCatalogModal();
        showToast(existing ? `Updated attribute "${name}".` : `Created attribute "${name}".`);
        renderActiveTab();
      });
    },
  });
}

function renderReviewsView(root) {
  const products = getProductsList();
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const all = getReviewsList();
  const term = state.search.trim().toLowerCase();
  const matched = all.filter((r) => {
    if (!term) return true;
    const pName = prodMap.get(r.productId)?.name || '';
    return (
      (r.author || '').toLowerCase().includes(term) ||
      (r.title || '').toLowerCase().includes(term) ||
      (r.comment || '').toLowerCase().includes(term) ||
      pName.toLowerCase().includes(term)
    );
  });
  const list = state.reviewStatusFilter === 'all' ? matched : matched.filter((r) => r.status === state.reviewStatusFilter);
  const pg = paginateTable(list, 'review', 'review', 'reviews', 'Reviews pagination');
  const pageList = pg.slice;
  const tabs = [
    { key: 'all', label: 'All', count: matched.length },
    { key: 'approved', label: 'Approved', count: matched.filter((r) => r.status === 'approved').length },
    { key: 'pending', label: 'Pending', count: matched.filter((r) => r.status === 'pending').length },
    { key: 'hidden', label: 'Hidden', count: matched.filter((r) => r.status === 'hidden').length },
  ];

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <div class="segmented" role="group" aria-label="Filter reviews by status">
          ${tabs.map((t) => `
            <button type="button" class="segmented__btn ${state.reviewStatusFilter === t.key ? 'is-active' : ''}" data-js="review-filter" data-filter="${t.key}">
              <span>${escapeHtml(t.label)}</span>
              <span class="segmented__count">${t.count}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    <div class="admin-card" style="padding:0;overflow:hidden;">
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Reviewer</th>
              <th>Rating &amp; Review</th>
              <th>Status</th>
              <th>Date</th>
              <th style="text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              pageList.length
                ? pageList.map((r) => {
                    const p = prodMap.get(r.productId);
                    const thumb = p?.images?.[0] ? assetUrl(`assets/img/products/${p.images[0]}-480.webp`) : '';
                    const pillCls = r.status === 'approved' ? 'status-pill--instock' : r.status === 'pending' ? 'status-pill--low' : 'status-pill--out';
                    return `
                      <tr>
                        <td>
                          <div style="display:flex;align-items:center;gap:var(--space-2);min-width:160px;">
                            ${thumb ? `<img class="cat-thumb" src="${thumb}" alt="${escapeHtml(p?.name || '')}" loading="lazy">` : ''}
                            <strong>${escapeHtml(p?.name || r.productId)}</strong>
                          </div>
                        </td>
                        <td>${escapeHtml(r.author)}</td>
                        <td style="max-width:300px;">
                          <div>${renderStarsHtml(r.rating)} <strong style="font-size:var(--text-xs);">${escapeHtml(r.title || '')}</strong></div>
                          <div class="admin-card__sub">${escapeHtml(r.comment)}</div>
                        </td>
                        <td>
                            <option value="pending" ${r.status === 'pending' ? 'selected' : ''}>Pending</option>
                            <option value="hidden" ${r.status === 'hidden' ? 'selected' : ''}>Hidden</option>
                          </select>
                        </td>
                        <td class="num-col">${escapeHtml(formatDate(r.createdAt || r.date || ''))}</td>
                        <td style="text-align:right;">
                          <button type="button" class="icon-action icon-action--danger" data-js="review-delete" data-id="${escapeHtml(r.id)}" aria-label="Delete review" title="Delete">${iconSvg('trash', 'icon--sm')}</button>
                        </td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="6" style="text-align:center;padding:var(--space-8);color:var(--color-muted);">No reviews match your filter.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
    ${pg.barHtml}
  `;

  qsa('[data-js="review-filter"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reviewStatusFilter = btn.dataset.filter || 'all';
      state.reviewPage = 1;
      renderActiveTab();
    });
  });

  qsa('[data-js="review-status-select"]', root).forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.dataset.id;
      const next = all.map((r) => (r.id === id ? { ...r, status: sel.value } : r));
      saveReviewsList(next);
      showToast(`Review marked ${sel.value}.`);
      renderActiveTab();
    });
  });

  qsa('[data-js="review-delete"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = all.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete review?',
        message: `Remove review by "${target.author}"?`,
        confirmLabel: 'Delete review',
        danger: true,
        onConfirm: () => {
          saveReviewsList(all.filter((r) => r.id !== target.id));
          showToast('Review deleted.');
          renderActiveTab();
        },
      });
    });
  });

  const _topRevBtn = qs('[data-js="open-add-review"]');
  if (_topRevBtn) _topRevBtn.onclick = (() => {
    openCatalogModal({
      title: 'Add review',
      subtitle: 'Create a customer review for any catalog product.',
      bodyHtml: `
        <form data-js="add-review-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
          <div class="field">
            <label class="field__label" for="rev-prod">Product</label>
            <select id="rev-prod" class="field__input field__select" name="productId">
              ${products.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="rev-author">Reviewer name</label>
              <input id="rev-author" class="field__input" type="text" name="author" required placeholder="e.g. Nadia R.">
            </div>
            <div class="field">
              <label class="field__label" for="rev-rating">Rating</label>
              <select id="rev-rating" class="field__input field__select" name="rating">
                <option value="5">5 stars</option>
                <option value="4">4 stars</option>
                <option value="3">3 stars</option>
                <option value="2">2 stars</option>
                <option value="1">1 star</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="rev-title">Title</label>
            <input id="rev-title" class="field__input" type="text" name="title" placeholder="Short summary">
          </div>
          <div class="field">
            <label class="field__label" for="rev-comment">Comment</label>
            <textarea id="rev-comment" class="field__input field__input--textarea" name="comment" required placeholder="Share feedback..."></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
            <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
            <button type="submit" class="btn btn--primary btn--sm">Save review</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        qs('[data-js="add-review-form"]', body)?.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          const listNext = getReviewsList();
          listNext.unshift({
            id: `rev-${Date.now()}`,
            productId: String(fd.get('productId') || ''),
            author: String(fd.get('author') || '').trim(),
            rating: Math.max(1, Math.min(5, Number(fd.get('rating') || 5))),
            title: String(fd.get('title') || '').trim(),
            comment: String(fd.get('comment') || '').trim(),
            status: 'approved',
            createdAt: new Date().toISOString().slice(0, 10),
          });
          saveReviewsList(listNext);
          closeCatalogModal();
          showToast('Review added.');
          renderActiveTab();
        });
      },
    });
  });
}

/* ---------- Roles management (Users → Roles) ---------- */
const ALL_ROLE_PERMISSIONS = [
  'Place orders and track deliveries',
  'Save shipping addresses and wishlist items',
  'Submit product reviews and ratings',
  'Full access to all dashboard sections',
  'Manage users, roles, and site settings',
  'Configure payments, shipping, and integrations',
  'Create, edit, and delete products and orders',
  'Manage products, categories, brands, and tags',
  'Process orders, refunds, and user accounts',
  'Create promotions and view analytics',
  'Create, edit, and publish catalog content',
  'Manage gallery photos, videos, and reviews',
  'Update SEO metadata across categories and tags',
  'View orders and update fulfillment notes',
  'View user profiles and order history',
  'Respond to and moderate product reviews',
];

function getRolesList() {
  const stored = readJson(ADMIN_KEYS.ROLES, null);
  if (Array.isArray(stored) && stored.length) return stored;
  return USER_ROLES.map((r) => ({
    id: r.id,
    label: r.label,
    pill: r.pill,
    builtIn: true,
    permissions: [...(USER_ROLE_PERMS[r.id] || [])],
  }));
}

function saveRolesList(list) {
  writeJson(ADMIN_KEYS.ROLES, list);
  syncSidebarCounts();
}

function openRoleModal(existingId = null) {
  const roles = getRolesList();
  const existing = existingId ? roles.find((r) => r.id === existingId) : null;
  const isEdit = Boolean(existing);
  const selectedPerms = new Set(existing?.permissions || []);

  openCatalogModal({
    title: isEdit ? `Edit role: ${existing.label}` : 'Add role',
    subtitle: 'Configure role name, badge style, and assigned permissions.',
    bodyHtml: `
      <form data-js="role-modal-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
        <div class="editor-grid-2">
          <div class="field">
            <label class="field__label" for="role-label">Role name</label>
            <input id="role-label" class="field__input" type="text" name="label" value="${escapeHtml(existing?.label || '')}" placeholder="e.g. Content Lead" required>
          </div>
          <div class="field">
            <label class="field__label" for="role-id">Slug</label>
            <input id="role-id" class="field__input" type="text" name="id" value="${escapeHtml(existing?.id || '')}" placeholder="auto-generated" ${existing?.builtIn ? 'readonly' : ''}>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="role-pill">Badge style</label>
          <select id="role-pill" class="field__input field__select" name="pill">
            <option value="shipped" ${(existing?.pill || 'shipped') === 'shipped' ? 'selected' : ''}>Blue (Customer)</option>
            <option value="active" ${existing?.pill === 'active' ? 'selected' : ''}>Green (Administrator)</option>
            <option value="instock" ${existing?.pill === 'instock' ? 'selected' : ''}>Teal (Shop Manager)</option>
            <option value="pending" ${existing?.pill === 'pending' ? 'selected' : ''}>Neutral (Editor)</option>
            <option value="low" ${existing?.pill === 'low' ? 'selected' : ''}>Amber (Support)</option>
          </select>
        </div>
        <div class="field">
          <span class="field__label">Permissions</span>
          <div class="pf-cat-list" style="max-height:220px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${ALL_ROLE_PERMISSIONS.map(
              (perm) => `
                <label class="pf-cat-item">
                  <input type="checkbox" class="checkbox__input" name="permissions" value="${escapeHtml(perm)}" ${selectedPerms.has(perm) ? 'checked' : ''}>
                  <span class="pf-cat-item__name" style="white-space:normal;">${escapeHtml(perm)}</span>
                </label>
              `
            ).join('')}
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
          <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
          <button type="submit" class="btn btn--primary btn--sm">${isEdit ? 'Save role' : 'Create role'}</button>
        </div>
      </form>
    `,
    onMount: (body) => {
      const form = qs('[data-js="role-modal-form"]', body);
      const labelInp = qs('#role-label', body);
      const idInp = qs('#role-id', body);
      let idManual = isEdit;
      labelInp?.addEventListener('input', () => {
        if (!idManual && idInp && !existing?.builtIn) idInp.value = slugify(labelInp.value).replace(/-/g, '_');
      });
      idInp?.addEventListener('input', () => {
        idManual = Boolean(idInp.value.trim());
      });
      form?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(form);
        const label = String(fd.get('label') || '').trim();
        const id = existing?.builtIn ? existing.id : (slugify(String(fd.get('id') || label)).replace(/-/g, '_') || `role_${Date.now()}`);
        if (!label) {
          showToast('Enter a role name.');
          return;
        }
        if (!isEdit && roles.some((r) => r.id === id)) {
          showToast(`Role "${id}" already exists.`);
          return;
        }
        const perms = Array.from(form.querySelectorAll('input[name="permissions"]:checked')).map((el) => el.value);
        const record = {
          id,
          label,
          pill: String(fd.get('pill') || 'shipped'),
          builtIn: Boolean(existing?.builtIn),
          permissions: perms,
        };
        const next = [...roles];
        if (isEdit) {
          const idx = next.findIndex((r) => r.id === existing.id);
          if (idx !== -1) next[idx] = record;
        } else {
          next.push(record);
        }
        saveRolesList(next);
        closeCatalogModal();
        showToast(isEdit ? `Saved role "${label}".` : `Created role "${label}".`);
        renderActiveTab();
      });
    },
  });
}

function renderRolesView(root) {
  const roles = getRolesList();
  const users = getCustomersList();
  const term = state.search.trim().toLowerCase();
  const filtered = roles.filter((r) => !term || `${r.label} ${r.id}`.toLowerCase().includes(term));

  root.innerHTML = `
    <div class="admin-toolbar">
      <p class="text-muted" style="font-size:var(--text-sm);">Define access roles and permissions assigned to users in <a href="users.html" style="color:var(--color-fern);font-weight:500;">All Users</a>.</p>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Role</th>
            <th>Slug</th>
            <th class="num-col">Permissions</th>
            <th class="num-col">Users</th>
            <th>Type</th>
            <th style="text-align:end;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${
            filtered.length
              ? filtered
                  .map((r) => {
                    const userCount = users.filter((u) => (u.role || 'customer') === r.id).length;
                    return `
                      <tr>
                        <td><span class="status-pill status-pill--${escapeHtml(r.pill || 'shipped')}">${escapeHtml(r.label)}</span></td>
                        <td class="product-cell__meta">${escapeHtml(r.id)}</td>
                        <td class="num-col">${(r.permissions || []).length}</td>
                        <td class="num-col">${userCount}</td>
                        <td><span class="admin-card__sub">${r.builtIn ? 'Built-in' : 'Custom'}</span></td>
                        <td style="text-align:end;">
                          <div class="row-actions" style="justify-content:flex-end;">
                            <button type="button" class="icon-action" data-js="edit-role" data-role-id="${escapeHtml(r.id)}" aria-label="Edit ${escapeHtml(r.label)}" title="Edit">${iconSvg('edit', 'icon--sm')}</button>
                            ${
                              r.builtIn
                                ? ''
                                : `<button type="button" class="icon-action icon-action--danger" data-js="delete-role" data-role-id="${escapeHtml(r.id)}" aria-label="Delete ${escapeHtml(r.label)}" title="Delete">${iconSvg('trash', 'icon--sm')}</button>`
                            }
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
              : `<tr><td colspan="6" style="text-align:center;padding:var(--space-6);" class="text-muted">No roles match your search.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;

  const _topRoleBtn = qs('[data-js="open-add-role"]'); if (_topRoleBtn) _topRoleBtn.onclick = () => openRoleModal();
  qsa('[data-js="edit-role"]', root).forEach((btn) => {
    btn.addEventListener('click', () => openRoleModal(btn.dataset.roleId));
  });
  qsa('[data-js="delete-role"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = roles.find((r) => r.id === btn.dataset.roleId);
      if (!target || target.builtIn) return;
      openConfirmModal({
        title: 'Delete role?',
        message: `Remove custom role "${target.label}"?`,
        confirmLabel: 'Delete role',
        danger: true,
        onConfirm: () => {
          saveRolesList(roles.filter((r) => r.id !== target.id));
          showToast(`Deleted role "${target.label}".`);
          renderActiveTab();
        },
      });
    });
  });
}

/* ---------- Dynamic Discount Rules (Woo Discount Rules–style Engine) ---------- */
const DISCOUNT_RULE_TYPES = [
  { id: 'product', label: 'Product', full: 'Product adjustment', pill: 'active' },
  { id: 'bulk', label: 'Bulk', full: 'Bulk / Tiered pricing', pill: 'shipped' },
  { id: 'cart', label: 'Cart', full: 'Cart adjustment', pill: 'instock' },
  { id: 'bogo', label: 'BOGO', full: 'Buy X Get Y (BOGO)', pill: 'low' },
  { id: 'bundle', label: 'Bundle', full: 'Bundle / Set discount', pill: 'pending' },
];

function getDiscountRules() {
  const raw = readJson(ADMIN_KEYS.DISCOUNTS, null);
  return Array.isArray(raw) ? raw : [];
}

function saveDiscountRules(list) {
  writeJson(ADMIN_KEYS.DISCOUNTS, list);
  syncSidebarCounts();
}

function summarizeDiscountRule(rule) {
  const t = rule.ruleType || 'product';
  if (t === 'bulk') {
    const tiers = Array.isArray(rule.tiers) ? rule.tiers : [];
    if (!tiers.length) return 'No tiers set';
    return tiers
      .slice(0, 2)
      .map((tr) => `${tr.minQty}${tr.maxQty ? `–${tr.maxQty}` : '+'}: ${tr.type === 'fixed' ? `$${tr.value}` : `${tr.value}%`} off`)
      .join(' · ') + (tiers.length > 2 ? ` +${tiers.length - 2}` : '');
  }
  if (t === 'cart') {
    const disc = rule.type === 'fixed' ? `$${Number(rule.value || 0).toFixed(2)} off cart` : `${rule.value || 0}% off cart`;
    const cond = Number(rule.minSubtotal) > 0 ? ` (min $${rule.minSubtotal})` : '';
    return disc + cond;
  }
  if (t === 'bogo') {
    const pct = Number(rule.discountPercent) || 100;
    return `Buy ${rule.buyQty || 1} Get ${rule.getQty || 1} ${pct >= 100 ? 'Free' : `${pct}% off`}`;
  }
  if (t === 'bundle') {
    return `${rule.bundleQty || 3} for $${Number(rule.bundlePrice || 0).toFixed(2)}`;
  }
  // product adjustment
  if (rule.type === 'fixed') return `$${Number(rule.value || 0).toFixed(2)} off`;
  if (rule.type === 'fixed_price') return `Set price $${Number(rule.value || 0).toFixed(2)}`;
  return `${rule.value || 0}% off`;
}

function summarizeDiscountFilter(rule, cats, brands, products) {
  const fType = rule.filterType || (rule.targetCategory && rule.targetCategory !== 'all' ? 'categories' : 'all');
  if (fType === 'all') return 'All products';
  if (fType === 'categories') {
    const ids = Array.isArray(rule.categories) && rule.categories.length ? rule.categories : (rule.targetCategory ? [rule.targetCategory] : []);
    if (!ids.length) return 'All categories';
    const names = ids.map((id) => cats.find((c) => c.id === id)?.name || id);
    return `Cat: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`;
  }
  if (fType === 'brands') {
    const ids = Array.isArray(rule.brands) ? rule.brands : [];
    if (!ids.length) return 'All brands';
    const names = ids.map((id) => brands.find((b) => b.id === id)?.name || id);
    return `Brand: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`;
  }
  if (fType === 'products') {
    const ids = Array.isArray(rule.products) ? rule.products : [];
    if (!ids.length) return 'No products';
    return `${ids.length} selected product${ids.length === 1 ? '' : 's'}`;
  }
  if (fType === 'tags') {
    const tags = Array.isArray(rule.tags) ? rule.tags : [];
    return tags.length ? `Tags: ${tags.slice(0, 3).join(', ')}` : 'All tags';
  }
  return 'All products';
}

function openDiscountRuleModal(existingId = null) {
  const rules = getDiscountRules();
  const existing = existingId ? rules.find((r) => r.id === existingId) : null;
  const isEdit = Boolean(existing);
  const catRows = buildCategoryTreeRows(getCategoriesList());
  const brands = getBrandsList();
  const products = getProductsList();

  const initRuleType = existing?.ruleType || 'product';
  const initFilterType = existing?.filterType || (existing?.targetCategory && existing.targetCategory !== 'all' ? 'categories' : 'all');
  const initCats = new Set(Array.isArray(existing?.categories) ? existing.categories : (existing?.targetCategory && existing.targetCategory !== 'all' ? [existing.targetCategory] : []));
  const initBrands = new Set(Array.isArray(existing?.brands) ? existing.brands : []);
  const initProds = new Set(Array.isArray(existing?.products) ? existing.products : []);
  const initTags = Array.isArray(existing?.tags) ? existing.tags.join(', ') : '';
  let tierRows = Array.isArray(existing?.tiers) && existing.tiers.length
    ? existing.tiers.map((t) => ({ ...t }))
    : [
        { minQty: 2, maxQty: 4, type: 'percent', value: 10 },
        { minQty: 5, maxQty: '', type: 'percent', value: 20 },
      ];

  const renderTierRowsHtml = () =>
    tierRows
      .map(
        (tr, idx) => `
        <div class="repeat-row" data-tier-row style="grid-template-columns:repeat(4, minmax(0,1fr)) auto;gap:var(--space-2);align-items:center;">
          <input class="admin-input" type="number" min="1" data-tier-min value="${escapeHtml(tr.minQty ?? 1)}" placeholder="Min qty" aria-label="Minimum quantity">
          <input class="admin-input" type="number" min="1" data-tier-max value="${escapeHtml(tr.maxQty ?? '')}" placeholder="Max (blank=∞)" aria-label="Maximum quantity">
          <select class="admin-input" data-tier-type aria-label="Tier discount type">
            <option value="percent" ${(tr.type || 'percent') === 'percent' ? 'selected' : ''}>% off</option>
            <option value="fixed" ${tr.type === 'fixed' ? 'selected' : ''}>$ off</option>
          </select>
          <input class="admin-input" type="number" step="0.01" min="0.01" data-tier-val value="${escapeHtml(tr.value ?? 10)}" placeholder="Value" aria-label="Tier value">
          <button type="button" class="icon-action icon-action--danger" data-js="dr-remove-tier" data-idx="${idx}" aria-label="Remove tier">${iconSvg('trash', 'icon--sm')}</button>
        </div>
      `
      )
      .join('');

  openCatalogModal({
    title: isEdit ? 'Edit discount rule' : 'Create discount rule',
    subtitle: 'Dynamic rules calculate automatically in Bag & Checkout — no manual price edits needed.',
    bodyHtml: `
      <form data-js="discount-rule-form" style="display:flex;flex-direction:column;gap:var(--space-4);">
        <!-- 1. Rule details -->
        <div style="display:flex;flex-direction:column;gap:var(--space-3);">
          <div class="field">
            <label class="field__label" for="dr-title">Rule title</label>
            <input id="dr-title" class="field__input" type="text" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Shirts 30% Off / Buy 2 Get 1 Free" required>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="dr-rule-type">Discount type</label>
              <select id="dr-rule-type" class="field__input field__select" name="ruleType" data-js="dr-rule-type">
                ${DISCOUNT_RULE_TYPES.map((rt) => `<option value="${rt.id}" ${initRuleType === rt.id ? 'selected' : ''}>${escapeHtml(rt.full)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="dr-priority">Priority (lower runs first)</label>
              <input id="dr-priority" class="field__input" type="number" min="1" name="priority" value="${escapeHtml(existing?.priority ?? 10)}">
            </div>
          </div>
        </div>

        <!-- 2. Filter (qualifying products) -->
        <div style="display:flex;flex-direction:column;gap:var(--space-2);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
          <div class="field">
            <label class="field__label" for="dr-filter-type">Applies to</label>
            <select id="dr-filter-type" class="field__input field__select" name="filterType" data-js="dr-filter-type">
              <option value="all" ${initFilterType === 'all' ? 'selected' : ''}>All products</option>
              <option value="categories" ${initFilterType === 'categories' ? 'selected' : ''}>Specific categories</option>
              <option value="brands" ${initFilterType === 'brands' ? 'selected' : ''}>Specific brands</option>
              <option value="products" ${initFilterType === 'products' ? 'selected' : ''}>Specific products</option>
              <option value="tags" ${initFilterType === 'tags' ? 'selected' : ''}>Specific tags</option>
            </select>
          </div>

          <div data-js="dr-filter-cats" ${initFilterType === 'categories' ? '' : 'hidden'} class="pf-cat-list" style="max-height:150px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${catRows.map(({ cat, depth }) => `
              <label class="pf-cat-item" style="padding-inline-start:${Math.min(depth, 4) * 14}px;">
                <input type="checkbox" class="checkbox__input" name="filterCats" value="${escapeHtml(cat.id)}" ${initCats.has(cat.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${escapeHtml(cat.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dr-filter-brands" ${initFilterType === 'brands' ? '' : 'hidden'} class="pf-cat-list" style="max-height:150px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${brands.map((b) => `
              <label class="pf-cat-item">
                <input type="checkbox" class="checkbox__input" name="filterBrands" value="${escapeHtml(b.id)}" ${initBrands.has(b.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${escapeHtml(b.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dr-filter-prods" ${initFilterType === 'products' ? '' : 'hidden'} class="pf-cat-list" style="max-height:150px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${products.map((prod) => `
              <label class="pf-cat-item">
                <input type="checkbox" class="checkbox__input" name="filterProds" value="${escapeHtml(prod.id)}" ${initProds.has(prod.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${escapeHtml(prod.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dr-filter-tags" ${initFilterType === 'tags' ? '' : 'hidden'} class="field">
            <input class="field__input" type="text" name="filterTags" value="${escapeHtml(initTags)}" placeholder="e.g. linen, summer, bestseller">
          </div>
        </div>

        <!-- 3. Discount configuration -->
        <div style="display:flex;flex-direction:column;gap:var(--space-3);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
          <!-- Product adjustment -->
          <div data-js="dr-cfg" data-cfg="product" ${initRuleType === 'product' ? '' : 'hidden'}>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dr-prod-type">Adjustment</label>
                <select id="dr-prod-type" class="field__input field__select" name="prodType">
                  <option value="percent" ${(existing?.type || 'percent') === 'percent' ? 'selected' : ''}>Percentage discount (%)</option>
                  <option value="fixed" ${existing?.type === 'fixed' ? 'selected' : ''}>Fixed discount ($ off)</option>
                  <option value="fixed_price" ${existing?.type === 'fixed_price' ? 'selected' : ''}>Fixed price ($ each)</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="dr-prod-val">Value</label>
                <input id="dr-prod-val" class="field__input" type="number" step="0.01" min="0.01" name="prodValue" value="${escapeHtml(existing?.value ?? 30)}" placeholder="30">
              </div>
            </div>
          </div>

          <!-- Bulk / Tiered pricing -->
          <div data-js="dr-cfg" data-cfg="bulk" ${initRuleType === 'bulk' ? '' : 'hidden'} style="display:flex;flex-direction:column;gap:var(--space-2);">
            <div class="admin-card__head">
              <span class="field__label" style="margin:0;">Quantity tiers</span>
              <button type="button" class="btn btn--secondary btn--sm" data-js="dr-add-tier">${iconSvg('plus', 'icon--sm')}<span>Add tier</span></button>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-2);" data-js="dr-tiers-wrap">${renderTierRowsHtml()}</div>
          </div>

          <!-- Cart adjustment -->
          <div data-js="dr-cfg" data-cfg="cart" ${initRuleType === 'cart' ? '' : 'hidden'} style="display:flex;flex-direction:column;gap:var(--space-2);">
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dr-cart-type">Adjustment</label>
                <select id="dr-cart-type" class="field__input field__select" name="cartType">
                  <option value="percent" ${(existing?.type || 'percent') === 'percent' ? 'selected' : ''}>Percentage off cart (%)</option>
                  <option value="fixed" ${existing?.type === 'fixed' ? 'selected' : ''}>Fixed off cart ($)</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="dr-cart-val">Value</label>
                <input id="dr-cart-val" class="field__input" type="number" step="0.01" min="0.01" name="cartValue" value="${escapeHtml(existing?.value ?? 10)}" placeholder="10">
              </div>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dr-cart-minsub">Min subtotal ($)</label>
                <input id="dr-cart-minsub" class="field__input" type="number" step="0.01" min="0" name="minSubtotal" value="${escapeHtml(existing?.minSubtotal ?? '')}" placeholder="e.g. 100">
              </div>
              <div class="field">
                <label class="field__label" for="dr-cart-minqty">Min total items</label>
                <input id="dr-cart-minqty" class="field__input" type="number" min="0" name="minQty" value="${escapeHtml(existing?.minQty ?? '')}" placeholder="e.g. 2">
              </div>
            </div>
          </div>

          <!-- BOGO -->
          <div data-js="dr-cfg" data-cfg="bogo" ${initRuleType === 'bogo' ? '' : 'hidden'}>
            <div class="editor-grid-3">
              <div class="field">
                <label class="field__label" for="dr-buy">Buy qty</label>
                <input id="dr-buy" class="field__input" type="number" min="1" name="buyQty" value="${escapeHtml(existing?.buyQty ?? 2)}">
              </div>
              <div class="field">
                <label class="field__label" for="dr-get">Get qty</label>
                <input id="dr-get" class="field__input" type="number" min="1" name="getQty" value="${escapeHtml(existing?.getQty ?? 1)}">
              </div>
              <div class="field">
                <label class="field__label" for="dr-bogo-pct">Discount % (100=Free)</label>
                <input id="dr-bogo-pct" class="field__input" type="number" min="1" max="100" name="discountPercent" value="${escapeHtml(existing?.discountPercent ?? 100)}">
              </div>
            </div>
          </div>

          <!-- Bundle -->
          <div data-js="dr-cfg" data-cfg="bundle" ${initRuleType === 'bundle' ? '' : 'hidden'}>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dr-bundle-qty">Set quantity</label>
                <input id="dr-bundle-qty" class="field__input" type="number" min="2" name="bundleQty" value="${escapeHtml(existing?.bundleQty ?? 3)}">
              </div>
              <div class="field">
                <label class="field__label" for="dr-bundle-price">Set price ($)</label>
                <input id="dr-bundle-price" class="field__input" type="number" step="0.01" min="0.01" name="bundlePrice" value="${escapeHtml(existing?.bundlePrice ?? 150)}">
              </div>
            </div>
          </div>
        </div>

        <!-- 4. Schedule & options -->
        <div style="display:flex;flex-direction:column;gap:var(--space-3);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="dr-from">Start date (optional)</label>
              <input id="dr-from" class="field__input" type="date" name="startDate" value="${escapeHtml(existing?.startDate || '')}">
            </div>
            <div class="field">
              <label class="field__label" for="dr-to">End date (optional)</label>
              <input id="dr-to" class="field__input" type="date" name="endDate" value="${escapeHtml(existing?.endDate || '')}">
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:var(--space-4);">
            <label class="checkbox">
              <input type="checkbox" class="checkbox__input" name="exclusive" ${existing?.exclusive ? 'checked' : ''}>
              <span>Exclusive (stop other rules after this matches)</span>
            </label>
            <label class="checkbox">
              <input type="checkbox" class="checkbox__input" name="active" ${existing?.active !== false ? 'checked' : ''}>
              <span>Rule is active</span>
            </label>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
          <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
          <button type="submit" class="btn btn--primary btn--sm">${isEdit ? 'Save rule' : 'Create rule'}</button>
        </div>
      </form>
    `,
    onMount: (body) => {
      const dialog = body.closest('.admin-modal__dialog');
      dialog?.classList.add('admin-modal__dialog--wizard');
      const form = qs('[data-js="discount-rule-form"]', body);
      const rtSel = qs('[data-js="dr-rule-type"]', body);
      const ftSel = qs('[data-js="dr-filter-type"]', body);

      const syncType = () => {
        const val = rtSel?.value || 'product';
        qsa('[data-js="dr-cfg"]', body).forEach((el) => {
          el.hidden = el.dataset.cfg !== val;
        });
      };
      const syncFilter = () => {
        const val = ftSel?.value || 'all';
        qs('[data-js="dr-filter-cats"]', body).hidden = val !== 'categories';
        qs('[data-js="dr-filter-brands"]', body).hidden = val !== 'brands';
        qs('[data-js="dr-filter-prods"]', body).hidden = val !== 'products';
        qs('[data-js="dr-filter-tags"]', body).hidden = val !== 'tags';
      };

      rtSel?.addEventListener('change', syncType);
      ftSel?.addEventListener('change', syncFilter);

      const readCurrentTiers = () =>
        qsa('[data-tier-row]', body).map((row) => ({
          minQty: Math.max(1, Number(row.querySelector('[data-tier-min]').value) || 1),
          maxQty: row.querySelector('[data-tier-max]').value !== '' ? Number(row.querySelector('[data-tier-max]').value) : '',
          type: row.querySelector('[data-tier-type]').value || 'percent',
          value: Number(row.querySelector('[data-tier-val]').value) || 0,
        }));

      body.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-js="dr-add-tier"]')) {
          tierRows = readCurrentTiers();
          const lastMax = tierRows.length ? Number(tierRows[tierRows.length - 1].maxQty || tierRows[tierRows.length - 1].minQty) : 1;
          tierRows.push({ minQty: lastMax + 1, maxQty: '', type: 'percent', value: 15 });
          qs('[data-js="dr-tiers-wrap"]', body).innerHTML = renderTierRowsHtml();
          return;
        }
        const rem = ev.target.closest('[data-js="dr-remove-tier"]');
        if (rem) {
          tierRows = readCurrentTiers();
          tierRows.splice(Number(rem.dataset.idx), 1);
          if (!tierRows.length) tierRows.push({ minQty: 2, maxQty: '', type: 'percent', value: 10 });
          qs('[data-js="dr-tiers-wrap"]', body).innerHTML = renderTierRowsHtml();
        }
      });

      form?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(form);
        const title = String(fd.get('title') || '').trim();
        const ruleType = String(fd.get('ruleType') || 'product');
        const filterType = String(fd.get('filterType') || 'all');
        const startDate = String(fd.get('startDate') || '').trim();
        const endDate = String(fd.get('endDate') || '').trim();

        if (!title) { showToast('Enter a rule title.'); return; }
        if (startDate && endDate && endDate < startDate) { showToast('End date cannot be earlier than start date.'); return; }

        const record = {
          id: existing?.id || `disc-${Date.now()}`,
          title,
          ruleType,
          priority: Math.max(1, Number(fd.get('priority') || 10)),
          filterType,
          categories: Array.from(form.querySelectorAll('input[name="filterCats"]:checked')).map((el) => el.value),
          brands: Array.from(form.querySelectorAll('input[name="filterBrands"]:checked')).map((el) => el.value),
          products: Array.from(form.querySelectorAll('input[name="filterProds"]:checked')).map((el) => el.value),
          tags: String(fd.get('filterTags') || '').split(',').map((t) => t.trim()).filter(Boolean),
          startDate,
          endDate,
          exclusive: Boolean(fd.get('exclusive')),
          active: Boolean(fd.get('active')),
        };

        if (ruleType === 'product') {
          record.type = String(fd.get('prodType') || 'percent');
          record.value = Number(fd.get('prodValue') || 0);
        } else if (ruleType === 'bulk') {
          record.tiers = readCurrentTiers();
        } else if (ruleType === 'cart') {
          record.type = String(fd.get('cartType') || 'percent');
          record.value = Number(fd.get('cartValue') || 0);
          record.minSubtotal = fd.get('minSubtotal') !== '' ? Number(fd.get('minSubtotal')) : '';
          record.minQty = fd.get('minQty') !== '' ? Number(fd.get('minQty')) : '';
        } else if (ruleType === 'bogo') {
          record.buyQty = Math.max(1, Number(fd.get('buyQty') || 2));
          record.getQty = Math.max(1, Number(fd.get('getQty') || 1));
          record.discountPercent = Math.max(1, Math.min(100, Number(fd.get('discountPercent') || 100)));
        } else if (ruleType === 'bundle') {
          record.bundleQty = Math.max(2, Number(fd.get('bundleQty') || 3));
          record.bundlePrice = Number(fd.get('bundlePrice') || 0);
        }

        const next = [...rules];
        if (isEdit) {
          const idx = next.findIndex((r) => r.id === existing.id);
          if (idx !== -1) next[idx] = record;
        } else {
          next.unshift(record);
        }
        saveDiscountRules(next);
        closeCatalogModal();
        showToast(isEdit ? `Saved "${title}".` : `Created rule "${title}".`);
        renderActiveTab();
      });
    },
  });
}

function renderDiscountsView(root) {
  const rules = getDiscountRules().sort((a, b) => (Number(a.priority) || 10) - (Number(b.priority) || 10));
  const cats = getCategoriesList();
  const brands = getBrandsList();
  const products = getProductsList();
  const counts = { all: rules.length };
  DISCOUNT_RULE_TYPES.forEach((rt) => {
    counts[rt.id] = rules.filter((r) => (r.ruleType || 'product') === rt.id).length;
  });

  const term = state.search.trim().toLowerCase();
  const filtered = rules.filter((r) => {
    if (state.discountTypeFilter !== 'all' && (r.ruleType || 'product') !== state.discountTypeFilter) return false;
    if (!term) return true;
    return `${r.title} ${r.ruleType} ${summarizeDiscountRule(r)}`.toLowerCase().includes(term);
  });

  root.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <div class="segmented" role="group" aria-label="Filter discount rules by type">
          <button type="button" class="segmented__btn ${state.discountTypeFilter === 'all' ? 'is-active' : ''}" data-js="dr-type-filter" data-type="all">
            <span>All</span><span class="segmented__count">${counts.all}</span>
          </button>
          ${DISCOUNT_RULE_TYPES.map((rt) => `
            <button type="button" class="segmented__btn ${state.discountTypeFilter === rt.id ? 'is-active' : ''}" data-js="dr-type-filter" data-type="${rt.id}">
              <span>${rt.label}</span><span class="segmented__count">${counts[rt.id] || 0}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="admin-toolbar__actions">
      </div>
    </div>

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th style="width:64px;">Prio</th>
            <th>Rule</th>
            <th>Type</th>
            <th>Applies to</th>
            <th>Discount</th>
            <th>Schedule</th>
            <th>Status</th>
            <th style="text-align:end;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${
            filtered.length
              ? filtered
                  .map((r) => {
                    const rt = DISCOUNT_RULE_TYPES.find((x) => x.id === (r.ruleType || 'product')) || DISCOUNT_RULE_TYPES[0];
                    const isOn = r.active !== false;
                    const schedLabel = r.startDate || r.endDate ? `${r.startDate || 'Now'} → ${r.endDate || '∞'}` : 'Always on';
                    return `
                      <tr>
                        <td class="num-col"><span class="admin-card__sub">#${escapeHtml(r.priority ?? 10)}</span></td>
                        <td>
                          <p class="product-cell__title">${escapeHtml(r.title)}</p>
                          ${r.exclusive ? '<span class="product-cell__meta">Exclusive rule</span>' : ''}
                        </td>
                        <td><span class="status-pill status-pill--${rt.pill}">${escapeHtml(rt.label)}</span></td>
                        <td class="admin-card__sub">${escapeHtml(summarizeDiscountFilter(r, cats, brands, products))}</td>
                        <td><strong>${escapeHtml(summarizeDiscountRule(r))}</strong></td>
                        <td class="admin-card__sub">${escapeHtml(schedLabel)}</td>
                        <td>
                          <span class="pay-switch-wrap">
                            <button type="button" class="pay-switch ${isOn ? 'is-on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${isOn ? 'Disable' : 'Enable'} ${escapeHtml(r.title)}" data-js="toggle-discount-rule" data-id="${escapeHtml(r.id)}"></button>
                          </span>
                        </td>
                        <td style="text-align:end;">
                          <div class="row-actions" style="justify-content:flex-end;">
                            <a class="icon-action" href="edit-discount.html?id=${encodeURIComponent(r.id)}" aria-label="Edit rule" title="Edit">${iconSvg('edit', 'icon--sm')}</a>
                            <button type="button" class="icon-action" data-js="dup-discount-rule" data-id="${escapeHtml(r.id)}" aria-label="Duplicate rule" title="Duplicate">${iconSvg('copy', 'icon--sm')}</button>
                            <button type="button" class="icon-action icon-action--danger" data-js="delete-discount-rule" data-id="${escapeHtml(r.id)}" aria-label="Delete rule" title="Delete">${iconSvg('trash', 'icon--sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
              : `<tr><td colspan="8" style="text-align:center;padding:var(--space-8);" class="text-muted">No discount rules yet. Click <strong>Add new rule</strong> to create Product, Bulk/Tiered, Cart, BOGO, or Bundle discounts synced live to Bag &amp; Checkout.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;

  qsa('[data-js="dr-type-filter"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.discountTypeFilter = btn.dataset.type || 'all';
      renderActiveTab();
    });
  });
  qs('[data-js="open-add-discount"]', root)?.addEventListener('click', () => { window.location.href = 'add-discount.html'; });
  qsa('[data-js="edit-discount-rule"]', root).forEach((btn) => {
    btn.addEventListener('click', () => { window.location.href = `edit-discount.html?id=${encodeURIComponent(btn.dataset.id)}`; });
  });
  qsa('[data-js="dup-discount-rule"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const orig = rules.find((r) => r.id === btn.dataset.id);
      if (!orig) return;
      saveDiscountRules([{ ...orig, id: `disc-${Date.now()}`, title: `${orig.title} (Copy)` }, ...rules]);
      showToast(`Duplicated "${orig.title}".`);
      renderActiveTab();
    });
  });
  qsa('[data-js="toggle-discount-rule"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const next = rules.map((r) => (r.id === id ? { ...r, active: r.active === false } : r));
      const updated = next.find((r) => r.id === id);
      saveDiscountRules(next);
      if (updated) {
        const isOn = updated.active !== false;
        btn.classList.toggle('is-on', isOn);
        btn.setAttribute('aria-checked', isOn ? 'true' : 'false');
        showToast(`"${updated.title}" ${isOn ? 'enabled' : 'paused'}.`);
      }
    });
  });
  qsa('[data-js="delete-discount-rule"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = rules.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete discount rule?',
        message: `Remove "${target.title}"? Bag & Checkout will stop applying it immediately.`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveDiscountRules(rules.filter((r) => r.id !== target.id));
          showToast(`Deleted "${target.title}".`);
          renderActiveTab();
        },
      });
    });
  });
}

function renderDiscountFormView(root, { isEdit = false } = {}) {
  const rules = getDiscountRules();
  const editId = isEdit ? new URLSearchParams(window.location.search).get('id') || '' : '';
  const existing = isEdit ? rules.find((r) => r.id === editId) : null;

  if (isEdit && !existing) {
    root.innerHTML = `
      <div class="admin-card" style="align-items:center;text-align:center;padding:var(--space-8);gap:var(--space-3);">
        <h2>Discount rule not found</h2>
        <p class="text-muted">Return to Discount rules to select a rule to edit.</p>
        <a class="btn btn--primary btn--sm" href="discounts.html">Back to discounts</a>
      </div>
    `;
    return;
  }

  if (isEdit && existing) {
    document.title = `Edit ${existing.title} – Wovenly Admin`;
    const titleEl = qs('[data-js="admin-page-title"]');
    const subEl = qs('[data-js="admin-page-subtitle"]');
    if (titleEl) titleEl.textContent = `Edit ${existing.title}`;
    if (subEl) subEl.textContent = `Priority #${existing.priority ?? 10} · ${summarizeDiscountRule(existing)}`;
  }

  const catRows = buildCategoryTreeRows(getCategoriesList());
  const cats = getCategoriesList();
  const brands = getBrandsList();
  const products = getProductsList();

  const initRuleType = existing?.ruleType || 'product';
  const initFilterType = existing?.filterType || (existing?.targetCategory && existing.targetCategory !== 'all' ? 'categories' : 'all');
  const initCats = new Set(Array.isArray(existing?.categories) ? existing.categories : (existing?.targetCategory && existing.targetCategory !== 'all' ? [existing.targetCategory] : []));
  const initBrands = new Set(Array.isArray(existing?.brands) ? existing.brands : []);
  const initProds = new Set(Array.isArray(existing?.products) ? existing.products : []);
  const initTags = Array.isArray(existing?.tags) ? existing.tags.join(', ') : '';

  let tierRows = Array.isArray(existing?.tiers) && existing.tiers.length
    ? existing.tiers.map((t) => ({ ...t }))
    : [
        { minQty: 2, maxQty: 4, type: 'percent', value: 10 },
        { minQty: 5, maxQty: '', type: 'percent', value: 20 },
      ];

  const renderTierRowsHtml = () =>
    tierRows
      .map(
        (tr, idx) => `
        <div class="repeat-row" data-tier-row style="grid-template-columns:repeat(4, minmax(0,1fr)) auto;gap:var(--space-2);align-items:center;">
          <input class="admin-input" type="number" min="1" data-tier-min value="${escapeHtml(tr.minQty ?? 1)}" placeholder="Min qty" aria-label="Minimum quantity">
          <input class="admin-input" type="number" min="1" data-tier-max value="${escapeHtml(tr.maxQty ?? '')}" placeholder="Max (blank=∞)" aria-label="Maximum quantity">
          <select class="admin-input" data-tier-type aria-label="Tier discount type">
            <option value="percent" ${(tr.type || 'percent') === 'percent' ? 'selected' : ''}>% off</option>
            <option value="fixed" ${tr.type === 'fixed' ? 'selected' : ''}>$ off</option>
          </select>
          <input class="admin-input" type="number" step="0.01" min="0.01" data-tier-val value="${escapeHtml(tr.value ?? 10)}" placeholder="Value" aria-label="Tier value">
          <button type="button" class="icon-action icon-action--danger" data-js="dr-remove-tier" data-idx="${idx}" aria-label="Remove tier">${iconSvg('trash', 'icon--sm')}</button>
        </div>
      `
      )
      .join('');

  root.innerHTML = `
    <form class="product-form-layout" data-js="discount-page-form">
      <div style="display:flex;flex-direction:column;gap:var(--space-5);min-width:0;">
        <!-- 1. Rule details -->
        <section class="admin-card">
          <h2 class="admin-card__title">1. Rule details</h2>
          <div class="field">
            <label class="field__label" for="dp-title">Rule title</label>
            <input id="dp-title" class="field__input" type="text" name="title" value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Shirts 30% Off / Buy 2 Get 1 Free" required>
          </div>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="dp-rule-type">Discount type</label>
              <select id="dp-rule-type" class="field__input field__select" name="ruleType" data-js="dp-rule-type">
                ${DISCOUNT_RULE_TYPES.map((rt) => `<option value="${rt.id}" ${initRuleType === rt.id ? 'selected' : ''}>${escapeHtml(rt.full)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="dp-priority">Priority (lower runs first)</label>
              <input id="dp-priority" class="field__input" type="number" min="1" name="priority" value="${escapeHtml(existing?.priority ?? 10)}">
            </div>
          </div>
        </section>

        <!-- 2. Filter (qualifying products) -->
        <section class="admin-card">
          <div>
            <h2 class="admin-card__title">2. Filter &mdash; applies to</h2>
            <p class="admin-card__sub">Choose which products qualify for this discount rule.</p>
          </div>
          <div class="field">
            <label class="field__label" for="dp-filter-type">Target scope</label>
            <select id="dp-filter-type" class="field__input field__select" name="filterType" data-js="dp-filter-type">
              <option value="all" ${initFilterType === 'all' ? 'selected' : ''}>All products</option>
              <option value="categories" ${initFilterType === 'categories' ? 'selected' : ''}>Specific categories</option>
              <option value="brands" ${initFilterType === 'brands' ? 'selected' : ''}>Specific brands</option>
              <option value="products" ${initFilterType === 'products' ? 'selected' : ''}>Specific products</option>
              <option value="tags" ${initFilterType === 'tags' ? 'selected' : ''}>Specific tags</option>
            </select>
          </div>

          <div data-js="dp-filter-cats" ${initFilterType === 'categories' ? '' : 'hidden'} class="pf-cat-list" style="max-height:220px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${catRows.map(({ cat, depth }) => `
              <label class="pf-cat-item" style="padding-inline-start:${Math.min(depth, 4) * 16}px;">
                <input type="checkbox" class="checkbox__input" name="filterCats" value="${escapeHtml(cat.id)}" ${initCats.has(cat.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${depth > 0 ? '<span class="pf-cat-item__branch" aria-hidden="true">└</span> ' : ''}${escapeHtml(cat.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dp-filter-brands" ${initFilterType === 'brands' ? '' : 'hidden'} class="pf-cat-list" style="max-height:220px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${brands.map((b) => `
              <label class="pf-cat-item">
                <input type="checkbox" class="checkbox__input" name="filterBrands" value="${escapeHtml(b.id)}" ${initBrands.has(b.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${escapeHtml(b.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dp-filter-prods" ${initFilterType === 'products' ? '' : 'hidden'} class="pf-cat-list" style="max-height:240px;border:1px solid var(--color-stone);border-radius:var(--radius-sm);padding:var(--space-2);">
            ${products.map((prod) => `
              <label class="pf-cat-item">
                <input type="checkbox" class="checkbox__input" name="filterProds" value="${escapeHtml(prod.id)}" ${initProds.has(prod.id) ? 'checked' : ''}>
                <span class="pf-cat-item__name">${escapeHtml(prod.name)}</span>
              </label>
            `).join('')}
          </div>

          <div data-js="dp-filter-tags" ${initFilterType === 'tags' ? '' : 'hidden'} class="field">
            <label class="field__label" for="dp-tags-inp">Tags (comma separated)</label>
            <input id="dp-tags-inp" class="field__input" type="text" name="filterTags" value="${escapeHtml(initTags)}" placeholder="e.g. linen, summer, bestseller">
          </div>
        </section>

        <!-- 3. Discount setup -->
        <section class="admin-card">
          <h2 class="admin-card__title">3. Discount configuration</h2>

          <div data-js="dp-cfg" data-cfg="product" ${initRuleType === 'product' ? '' : 'hidden'}>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dp-prod-type">Adjustment</label>
                <select id="dp-prod-type" class="field__input field__select" name="prodType">
                  <option value="percent" ${(existing?.type || 'percent') === 'percent' ? 'selected' : ''}>Percentage discount (%)</option>
                  <option value="fixed" ${existing?.type === 'fixed' ? 'selected' : ''}>Fixed discount ($ off)</option>
                  <option value="fixed_price" ${existing?.type === 'fixed_price' ? 'selected' : ''}>Fixed price ($ each)</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="dp-prod-val">Value</label>
                <input id="dp-prod-val" class="field__input" type="number" step="0.01" min="0.01" name="prodValue" value="${escapeHtml(existing?.value ?? 30)}" placeholder="30">
              </div>
            </div>
          </div>

          <div class="dp-cfg dp-cfg--bulk" data-js="dp-cfg" data-cfg="bulk" ${initRuleType === 'bulk' ? '' : 'hidden'}>
            <div class="admin-card__head">
              <p class="admin-card__sub">Set quantity breaks and corresponding discounts.</p>
              <button type="button" class="btn btn--secondary btn--sm" data-js="dp-add-tier">${iconSvg('plus', 'icon--sm')}<span>Add tier</span></button>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-2);" data-js="dp-tiers-wrap">${renderTierRowsHtml()}</div>
          </div>

          <div class="dp-cfg dp-cfg--cart" data-js="dp-cfg" data-cfg="cart" ${initRuleType === 'cart' ? '' : 'hidden'}>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dp-cart-type">Adjustment</label>
                <select id="dp-cart-type" class="field__input field__select" name="cartType">
                  <option value="percent" ${(existing?.type || 'percent') === 'percent' ? 'selected' : ''}>Percentage off cart (%)</option>
                  <option value="fixed" ${existing?.type === 'fixed' ? 'selected' : ''}>Fixed off cart ($)</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="dp-cart-val">Value</label>
                <input id="dp-cart-val" class="field__input" type="number" step="0.01" min="0.01" name="cartValue" value="${escapeHtml(existing?.value ?? 10)}" placeholder="10">
              </div>
            </div>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dp-cart-minsub">Minimum subtotal ($)</label>
                <input id="dp-cart-minsub" class="field__input" type="number" step="0.01" min="0" name="minSubtotal" value="${escapeHtml(existing?.minSubtotal ?? '')}" placeholder="e.g. 100">
              </div>
              <div class="field">
                <label class="field__label" for="dp-cart-minqty">Minimum total items</label>
                <input id="dp-cart-minqty" class="field__input" type="number" min="0" name="minQty" value="${escapeHtml(existing?.minQty ?? '')}" placeholder="e.g. 2">
              </div>
            </div>
          </div>

          <div data-js="dp-cfg" data-cfg="bogo" ${initRuleType === 'bogo' ? '' : 'hidden'}>
            <div class="editor-grid-3">
              <div class="field">
                <label class="field__label" for="dp-buy">Buy qty</label>
                <input id="dp-buy" class="field__input" type="number" min="1" name="buyQty" value="${escapeHtml(existing?.buyQty ?? 2)}">
              </div>
              <div class="field">
                <label class="field__label" for="dp-get">Get qty</label>
                <input id="dp-get" class="field__input" type="number" min="1" name="getQty" value="${escapeHtml(existing?.getQty ?? 1)}">
              </div>
              <div class="field">
                <label class="field__label" for="dp-bogo-pct">Discount % (100=Free)</label>
                <input id="dp-bogo-pct" class="field__input" type="number" min="1" max="100" name="discountPercent" value="${escapeHtml(existing?.discountPercent ?? 100)}">
              </div>
            </div>
          </div>

          <div data-js="dp-cfg" data-cfg="bundle" ${initRuleType === 'bundle' ? '' : 'hidden'}>
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="dp-bundle-qty">Set quantity</label>
                <input id="dp-bundle-qty" class="field__input" type="number" min="2" name="bundleQty" value="${escapeHtml(existing?.bundleQty ?? 3)}">
              </div>
              <div class="field">
                <label class="field__label" for="dp-bundle-price">Set price ($)</label>
                <input id="dp-bundle-price" class="field__input" type="number" step="0.01" min="0.01" name="bundlePrice" value="${escapeHtml(existing?.bundlePrice ?? 150)}">
              </div>
            </div>
          </div>
        </section>

        <!-- 4. Schedule & options -->
        <section class="admin-card">
          <h2 class="admin-card__title">4. Schedule &amp; conditions</h2>
          <div class="editor-grid-2">
            <div class="field">
              <label class="field__label" for="dp-from">Start date (optional)</label>
              <input id="dp-from" class="field__input" type="date" name="startDate" value="${escapeHtml(existing?.startDate || '')}">
            </div>
            <div class="field">
              <label class="field__label" for="dp-to">End date (optional)</label>
              <input id="dp-to" class="field__input" type="date" name="endDate" value="${escapeHtml(existing?.endDate || '')}">
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-2);">
            <label class="checkbox">
              <input type="checkbox" class="checkbox__input" name="exclusive" ${existing?.exclusive ? 'checked' : ''}>
              <span>Exclusive rule (stop evaluating lower-priority rules if matched)</span>
            </label>
            <label class="checkbox">
              <input type="checkbox" class="checkbox__input" name="active" ${existing?.active !== false ? 'checked' : ''}>
              <span>Rule is active immediately on Bag &amp; Checkout</span>
            </label>
          </div>
        </section>
      </div>

      <!-- Sticky Right Sidebar: Live Summary & Actions -->
      <aside class="product-form-side">
        <section class="admin-card">
          <h2 class="admin-card__title">Rule summary</h2>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);" data-js="dp-live-summary"></div>
        </section>

        <section class="admin-card form-actions">
          <div class="form-actions__row">
            <button type="submit" class="form-actions__btn form-actions__btn--primary">${isEdit ? 'Save changes' : 'Create rule'}</button>
            <a class="form-actions__btn form-actions__btn--secondary" href="discounts.html">Cancel</a>
          </div>
          ${
            isEdit && existing
              ? `<div class="form-actions__divider"></div>
                 <button type="button" class="form-actions__btn form-actions__btn--danger" data-js="dp-delete-rule">${iconSvg('trash', 'icon--sm')}<span>Delete rule</span></button>`
              : ''
          }
        </section>
      </aside>
    </form>
  `;

  const form = qs('[data-js="discount-page-form"]', root);
  const rtSel = qs('[data-js="dp-rule-type"]', root);
  const ftSel = qs('[data-js="dp-filter-type"]', root);

  const readCurrentTiers = () =>
    qsa('[data-tier-row]', root).map((row) => ({
      minQty: Math.max(1, Number(row.querySelector('[data-tier-min]').value) || 1),
      maxQty: row.querySelector('[data-tier-max]').value !== '' ? Number(row.querySelector('[data-tier-max]').value) : '',
      type: row.querySelector('[data-tier-type]').value || 'percent',
      value: Number(row.querySelector('[data-tier-val]').value) || 0,
    }));

  const buildDraft = () => {
    const fd = new FormData(form);
    const ruleType = String(fd.get('ruleType') || 'product');
    const draft = {
      title: String(fd.get('title') || '').trim() || 'Untitled rule',
      ruleType,
      priority: Math.max(1, Number(fd.get('priority') || 10)),
      filterType: String(fd.get('filterType') || 'all'),
      categories: Array.from(form.querySelectorAll('input[name="filterCats"]:checked')).map((el) => el.value),
      brands: Array.from(form.querySelectorAll('input[name="filterBrands"]:checked')).map((el) => el.value),
      products: Array.from(form.querySelectorAll('input[name="filterProds"]:checked')).map((el) => el.value),
      tags: String(fd.get('filterTags') || '').split(',').map((t) => t.trim()).filter(Boolean),
      startDate: String(fd.get('startDate') || '').trim(),
      endDate: String(fd.get('endDate') || '').trim(),
      exclusive: Boolean(fd.get('exclusive')),
      active: Boolean(fd.get('active')),
    };
    if (ruleType === 'product') {
      draft.type = String(fd.get('prodType') || 'percent');
      draft.value = Number(fd.get('prodValue') || 0);
    } else if (ruleType === 'bulk') {
      draft.tiers = readCurrentTiers();
    } else if (ruleType === 'cart') {
      draft.type = String(fd.get('cartType') || 'percent');
      draft.value = Number(fd.get('cartValue') || 0);
      draft.minSubtotal = fd.get('minSubtotal') !== '' ? Number(fd.get('minSubtotal')) : '';
      draft.minQty = fd.get('minQty') !== '' ? Number(fd.get('minQty')) : '';
    } else if (ruleType === 'bogo') {
      draft.buyQty = Math.max(1, Number(fd.get('buyQty') || 2));
      draft.getQty = Math.max(1, Number(fd.get('getQty') || 1));
      draft.discountPercent = Math.max(1, Math.min(100, Number(fd.get('discountPercent') || 100)));
    } else if (ruleType === 'bundle') {
      draft.bundleQty = Math.max(2, Number(fd.get('bundleQty') || 3));
      draft.bundlePrice = Number(fd.get('bundlePrice') || 0);
    }
    return draft;
  };

  const syncSummary = () => {
    const box = qs('[data-js="dp-live-summary"]', root);
    if (!box || !form) return;
    const d = buildDraft();
    const rt = DISCOUNT_RULE_TYPES.find((x) => x.id === d.ruleType) || DISCOUNT_RULE_TYPES[0];
    const sched = d.startDate || d.endDate ? `${d.startDate || 'Now'} → ${d.endDate || '∞'}` : 'Always on';
    box.innerHTML = `
      <div>
        <span class="status-pill status-pill--${rt.pill}">${escapeHtml(rt.full)}</span>
        <p class="product-cell__title" style="margin-block-start:var(--space-2);font-size:var(--text-base);">${escapeHtml(d.title)}</p>
      </div>
      <div style="display:flex;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
        <span class="admin-card__sub">Discount</span>
        <strong>${escapeHtml(summarizeDiscountRule(d))}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Applies to</span>
        <strong>${escapeHtml(summarizeDiscountFilter(d, cats, brands, products))}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Priority</span>
        <strong>#${d.priority}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Schedule</span>
        <span>${escapeHtml(sched)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;">
        <span class="admin-card__sub">Status</span>
        <span class="status-pill ${d.active ? 'status-pill--instock' : 'status-pill--out'}">${d.active ? 'Active' : 'Paused'}</span>
      </div>
    `;
  };

  const syncType = () => {
    const val = rtSel?.value || 'product';
    qsa('[data-js="dp-cfg"]', root).forEach((el) => { el.hidden = el.dataset.cfg !== val; });
    syncSummary();
  };
  const syncFilter = () => {
    const val = ftSel?.value || 'all';
    qs('[data-js="dp-filter-cats"]', root).hidden = val !== 'categories';
    qs('[data-js="dp-filter-brands"]', root).hidden = val !== 'brands';
    qs('[data-js="dp-filter-prods"]', root).hidden = val !== 'products';
    qs('[data-js="dp-filter-tags"]', root).hidden = val !== 'tags';
    syncSummary();
  };

  rtSel?.addEventListener('change', syncType);
  ftSel?.addEventListener('change', syncFilter);
  form?.addEventListener('input', syncSummary);
  form?.addEventListener('change', syncSummary);
  syncSummary();

  root.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-js="dp-add-tier"]')) {
      tierRows = readCurrentTiers();
      const lastMax = tierRows.length ? Number(tierRows[tierRows.length - 1].maxQty || tierRows[tierRows.length - 1].minQty) : 1;
      tierRows.push({ minQty: lastMax + 1, maxQty: '', type: 'percent', value: 15 });
      qs('[data-js="dp-tiers-wrap"]', root).innerHTML = renderTierRowsHtml();
      syncSummary();
      return;
    }
    const rem = ev.target.closest('[data-js="dr-remove-tier"]');
    if (rem) {
      tierRows = readCurrentTiers();
      tierRows.splice(Number(rem.dataset.idx), 1);
      if (!tierRows.length) tierRows.push({ minQty: 2, maxQty: '', type: 'percent', value: 10 });
      qs('[data-js="dp-tiers-wrap"]', root).innerHTML = renderTierRowsHtml();
      syncSummary();
      return;
    }
    if (ev.target.closest('[data-js="dp-delete-rule"]') && isEdit && existing) {
      openConfirmModal({
        title: 'Delete discount rule?',
        message: `Remove "${existing.title}"? Bag & Checkout will stop applying it immediately.`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveDiscountRules(rules.filter((r) => r.id !== existing.id));
          showToast(`Deleted "${existing.title}".`);
          setTimeout(() => { window.location.href = 'discounts.html'; }, 240);
        },
      });
    }
  });

  form?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const draft = buildDraft();
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    if (!title) { showToast('Enter a rule title.'); qs('#dp-title', root)?.focus(); return; }
    if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
      showToast('End date cannot be earlier than start date.');
      qs('#dp-to', root)?.focus();
      return;
    }
    const record = { ...draft, id: existing?.id || `disc-${Date.now()}`, title };
    const next = [...rules];
    if (isEdit && existing) {
      const idx = next.findIndex((r) => r.id === existing.id);
      if (idx !== -1) next[idx] = record;
    } else {
      next.unshift(record);
    }
    saveDiscountRules(next);
    showToast(isEdit ? `Saved "${title}".` : `Created rule "${title}".`);
    setTimeout(() => { window.location.href = 'discounts.html'; }, 260);
  });
}

/* ---------- Analytics module (Overview, Products, Orders, Revenue, Coupons, Stock, Taxes) ---------- */
function getAnalyticsDateRanges() {
  const now = new Date();
  const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };

  let curStart;
  let curEnd = endOfDay(now);
  const preset = state.analyticsPreset || '30d';

  if (preset === 'today') {
    curStart = startOfDay(now);
  } else if (preset === '7d') {
    curStart = startOfDay(addDays(now, -6));
  } else if (preset === '90d') {
    curStart = startOfDay(addDays(now, -89));
  } else if (preset === 'year') {
    curStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (preset === 'custom' && state.analyticsFrom && state.analyticsTo) {
    const s = new Date(`${state.analyticsFrom}T00:00:00`);
    const e = new Date(`${state.analyticsTo}T23:59:59`);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && s <= e) {
      curStart = startOfDay(s);
      curEnd = endOfDay(e);
    } else {
      curStart = startOfDay(addDays(now, -29));
    }
  } else {
    curStart = startOfDay(addDays(now, -29));
  }

  const dayCount = Math.max(1, Math.round((endOfDay(curEnd) - startOfDay(curStart)) / 86400000));
  const compareMode = state.analyticsCompare || 'previous_period';
  let prevStart = null;
  let prevEnd = null;
  if (compareMode === 'previous_period') {
    prevEnd = endOfDay(addDays(curStart, -1));
    prevStart = startOfDay(addDays(prevEnd, -(dayCount - 1)));
  } else if (compareMode === 'previous_year') {
    prevStart = new Date(curStart.getFullYear() - 1, curStart.getMonth(), curStart.getDate(), 0, 0, 0, 0);
    prevEnd = new Date(curEnd.getFullYear() - 1, curEnd.getMonth(), curEnd.getDate(), 23, 59, 59, 999);
  }

  return { curStart, curEnd, prevStart, prevEnd, dayCount, preset, compareMode };
}

function fmtShortDate(d) {
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}

function fmtIsoDateInput(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function calcDeltaHtml(cur, prev, compareMode) {
  if (compareMode === 'none') return '';
  if (!prev && !cur) return '<span class="analytics-delta analytics-delta--flat">&mdash; 0%</span>';
  if (!prev) return '<span class="analytics-delta analytics-delta--up">&uarr; New</span>';
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  if (Math.abs(pct) < 0.05) return '<span class="analytics-delta analytics-delta--flat">&mdash; 0%</span>';
  const cls = pct > 0 ? 'analytics-delta--up' : 'analytics-delta--down';
  const arrow = pct > 0 ? '&uarr;' : '&darr;';
  return `<span class="analytics-delta ${cls}">${arrow} ${pct > 0 ? '+' : ''}${pct.toFixed(1)}%</span>`;
}

function bucketOrdersSeries(orders, start, end, valueFn) {
  const msTotal = Math.max(86400000, end.getTime() - start.getTime());
  const days = Math.max(1, Math.round(msTotal / 86400000));
  const buckets = days <= 14 ? days : Math.min(12, Math.max(7, Math.ceil(days / 7)));
  const bucketMs = msTotal / buckets;
  const labels = [];
  const values = new Array(buckets).fill(0);
  for (let i = 0; i < buckets; i++) {
    const d = new Date(start.getTime() + i * bucketMs);
    labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  }
  orders.forEach((o) => {
    const t = new Date(o.createdAt || '').getTime();
    if (Number.isNaN(t) || t < start.getTime() || t > end.getTime()) return;
    const idx = Math.min(buckets - 1, Math.max(0, Math.floor((t - start.getTime()) / bucketMs)));
    values[idx] += valueFn(o);
  });
  return { labels, values };
}

function renderAnalyticsView(root, section = 'overview') {
  const allOrders = getAllOrders();
  const products = getProductsList();
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const settings = getSettings();
  const taxRate = Number(settings.taxRate ?? settings.tax ?? 0) || 5;
  const promos = getPromosMap();

  const ranges = getAnalyticsDateRanges();
  const { curStart, curEnd, prevStart, prevEnd, preset, compareMode } = ranges;

  const inRange = (o, s, e) => {
    if (!s || !e) return false;
    const t = new Date(o.createdAt || '').getTime();
    return !Number.isNaN(t) && t >= s.getTime() && t <= e.getTime();
  };

  const curOrders = allOrders.filter((o) => inRange(o, curStart, curEnd));
  const prevOrders = prevStart && prevEnd ? allOrders.filter((o) => inRange(o, prevStart, prevEnd)) : [];

  const sumOrders = (arr, fn) => arr.reduce((s, o) => s + fn(o), 0);
  const oTotal = (o) => Number(o.totals?.total || 0);
  const oDiscount = (o) => Number(o.totals?.discount || 0);
  const oShipping = (o) => Number(o.totals?.shipping || 0);
  const oSubtotal = (o) => Number(o.totals?.subtotal || Math.max(0, oTotal(o) - oShipping(o) + oDiscount(o)));
  const oTax = (o) => {
    if (o.totals?.tax != null) return Number(o.totals.tax) || 0;
    return Math.round(oSubtotal(o) * (taxRate / 100));
  };
  const oItems = (o) => (o.items || []).reduce((s, i) => s + (Number(i.qty) || 1), 0);

  const curRev = sumOrders(curOrders, oTotal);
  const prevRev = sumOrders(prevOrders, oTotal);
  const curDisc = sumOrders(curOrders, oDiscount);
  const prevDisc = sumOrders(prevOrders, oDiscount);
  const curShip = sumOrders(curOrders, oShipping);
  const prevShip = sumOrders(prevOrders, oShipping);
  const curTax = sumOrders(curOrders, oTax);
  const prevTax = sumOrders(prevOrders, oTax);
  const curNet = Math.max(0, curRev - curTax - curShip);
  const prevNet = Math.max(0, prevRev - prevTax - prevShip);
  const curItems = sumOrders(curOrders, oItems);
  const prevItems = sumOrders(prevOrders, oItems);
  const curAov = curOrders.length ? Math.round(curRev / curOrders.length) : 0;
  const prevAov = prevOrders.length ? Math.round(prevRev / prevOrders.length) : 0;

  const kpiCard = (label, valText, prevText, deltaHtml, subNote = '') => `
    <article class="kpi-card">
      <div class="kpi-card__top">
        <span class="kpi-card__label">${escapeHtml(label)}</span>
        ${deltaHtml}
      </div>
      <div class="kpi-card__value">${escapeHtml(valText)}</div>
      <div class="kpi-card__foot">
        <span>${compareMode !== 'none' ? `Prev: ${escapeHtml(prevText)}` : escapeHtml(subNote || 'Selected period')}</span>
      </div>
    </article>
  `;

  const fromVal = state.analyticsFrom || fmtIsoDateInput(curStart);
  const toVal = state.analyticsTo || fmtIsoDateInput(curEnd);

  const filterBarHtml = `
    <div class="analytics-bar">
      <div class="analytics-bar__row">
        <h2 class="analytics-summary-heading"><span class="an-live-dot" title="Updates live when orders or catalog change"></span>Summary</h2>
        <div class="analytics-bar__actions">
          <div class="analytics-cal-wrap" data-js="analytics-cal-wrap">
          <button type="button" class="analytics-range-pill" data-js="analytics-cal-toggle" aria-expanded="false" aria-haspopup="dialog" title="Click to choose dates & comparison">
            <svg class="analytics-range-pill__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <strong>${escapeHtml(fmtShortDate(curStart))} &ndash; ${escapeHtml(fmtShortDate(curEnd))}</strong>
            ${prevStart && prevEnd ? `<span class="analytics-range-pill__sep">|</span><span>vs ${escapeHtml(fmtShortDate(prevStart))} &ndash; ${escapeHtml(fmtShortDate(prevEnd))}</span>` : ''}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="opacity:0.6;margin-inline-start:2px;"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div class="analytics-cal-pop" data-js="analytics-cal-pop" role="dialog" aria-label="Select date range" hidden></div>
          <button type="button" class="btn btn--secondary btn--sm" data-js="analytics-export-csv" style="height:38px;">
            ${iconSvg('download', 'icon--sm')}<span>Export CSV</span>
          </button>
        </div>
      </div>
      </div>
    </div>
  `;

  let chartTitle = 'Revenue over time';
  let chartValueFn = (o) => oTotal(o) / 100;
  let isMoneyChart = true;
  let kpisHtml = '';
  let tableHtml = '';

  const renderBreakdownCard = (title, entries, { isMoney = true, emptyText = 'No data in this period.', toneFn = () => '' } = {}) => {
    const total = entries.reduce((s, e) => s + e.value, 0);
    return `
      <section class="admin-card">
        <div class="admin-card__head"><h2 class="admin-card__title">${escapeHtml(title)}</h2></div>
        ${entries.length ? `
          <div class="an-breakdown-list">
            ${entries.map((e) => {
              const pct = total > 0 ? Math.round((e.value / total) * 100) : 0;
              const tone = toneFn(e);
              return `
                <div class="an-breakdown-item">
                  <div class="an-breakdown-item__top">
                    <span class="an-breakdown-item__label">${escapeHtml(e.label)}</span>
                    <span class="an-breakdown-item__meta"><strong>${escapeHtml(isMoney ? formatPrice(e.value) : String(e.value))}</strong> &middot; ${pct}%${e.sub ? ` &middot; ${escapeHtml(e.sub)}` : ''}</span>
                  </div>
                  <div class="an-share-bar"><div class="an-share-bar__fill ${tone}" style="width:${Math.max(e.value > 0 ? 3 : 0, pct)}%;"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(emptyText)}</p>`}
      </section>
    `;
  };

  const groupSum = (orders, keyFn, valFn = oTotal) => {
    const map = new Map();
    orders.forEach((o) => {
      const k = keyFn(o) || 'Other';
      const cur = map.get(k) || { value: 0, count: 0 };
      cur.value += valFn(o);
      cur.count += 1;
      map.set(k, cur);
    });
    return Array.from(map.entries())
      .map(([label, d]) => ({ label, value: d.value, count: d.count, sub: `${d.count} ord` }))
      .sort((a, b) => b.value - a.value);
  };

  let exportCsvData = { filename: `wovenly-analytics-${section}.csv`, headers: [], rows: [] };

  if (section === 'products') {
    chartTitle = 'Items sold over time';
    chartValueFn = oItems;
    isMoneyChart = false;
    const prodStats = new Map();
    const catStats = new Map();
    curOrders.forEach((o) => {
      const seenProdInOrder = new Set();
      (o.items || []).forEach((it) => {
        const pid = it.productId || it.id || 'unknown';
        const qty = Number(it.qty) || 1;
        const rev = (Number(it.price) || 0) * qty;
        const cur = prodStats.get(pid) || { qty: 0, rev: 0, orders: 0 };
        cur.qty += qty;
        cur.rev += rev;
        if (!seenProdInOrder.has(pid)) { cur.orders += 1; seenProdInOrder.add(pid); }
        prodStats.set(pid, cur);
        const cat = prodMap.get(pid)?.category || 'uncategorized';
        const cCur = catStats.get(cat) || { value: 0, qty: 0 };
        cCur.value += rev;
        cCur.qty += qty;
        catStats.set(cat, cCur);
      });
    });
    const rows = Array.from(prodStats.entries()).sort((a, b) => b[1].rev - a[1].rev);
    const totalProdRev = rows.reduce((s, [, st]) => s + st.rev, 0);
    const catEntries = Array.from(catStats.entries())
      .map(([label, d]) => ({ label, value: d.value, sub: `${d.qty} units` }))
      .sort((a, b) => b.value - a.value);

    kpisHtml = `
      ${kpiCard('Items sold', String(curItems), String(prevItems), calcDeltaHtml(curItems, prevItems, compareMode))}
      ${kpiCard('Product revenue', formatPrice(totalProdRev), formatPrice(prevRev), calcDeltaHtml(totalProdRev, prevRev, compareMode))}
      ${kpiCard('Unique SKUs sold', String(rows.length), `of ${products.length}`, '')}
      ${kpiCard('Avg item value', formatPrice(curItems ? Math.round(totalProdRev / curItems) : 0), formatPrice(prevItems ? Math.round(prevRev / prevItems) : 0), calcDeltaHtml(curItems ? totalProdRev / curItems : 0, prevItems ? prevRev / prevItems : 0, compareMode))}
    `;
    tableHtml = `
      <div class="analytics-grid-2">
        <section class="admin-card" style="grid-column:span 2;">
          <div class="admin-card__head"><h2 class="admin-card__title">Product performance</h2><span class="admin-card__sub">${rows.length} products sold</span></div>
          <div class="table-scroll">
            <table class="admin-table">
              <thead><tr><th>Product</th><th>Category</th><th class="num-col">Orders</th><th class="num-col">Qty sold</th><th class="num-col">Revenue</th><th style="width:140px;">Share</th><th class="num-col">Stock</th></tr></thead>
              <tbody>
                ${rows.length ? rows.map(([pid, st]) => {
                  const p = prodMap.get(pid);
                  const stockUnits = p ? Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
                  const share = totalProdRev > 0 ? Math.round((st.rev / totalProdRev) * 100) : 0;
                  const stCls = stockUnits <= 0 ? 'status-pill--out' : stockUnits <= 10 ? 'status-pill--low' : 'status-pill--instock';
                  return `<tr>
                    <td><a href="edit-product.html?id=${encodeURIComponent(getProductsList().find((x) => x.id === pid)?.dbId ?? pid)}" style="color:var(--color-ink);font-weight:600;text-decoration:none;">${escapeHtml(p?.name || pid)}</a></td>
                    <td style="text-transform:capitalize;">${escapeHtml(p?.category || '—')}</td>
                    <td class="num-col">${st.orders}</td>
                    <td class="num-col">${st.qty}</td>
                    <td class="num-col"><strong>${escapeHtml(formatPrice(st.rev))}</strong></td>
                    <td><div style="display:flex;align-items:center;gap:6px;"><div class="an-share-bar"><div class="an-share-bar__fill" style="width:${Math.max(share > 0 ? 4 : 0, share)}%;"></div></div><span class="admin-card__sub">${share}%</span></div></td>
                    <td class="num-col"><span class="status-pill ${stCls}">${stockUnits}</span></td>
                  </tr>`;
                }).join('') : '<tr><td colspan="7" style="text-align:center;padding:var(--space-6);" class="text-muted">No product sales in this date range.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      ${renderBreakdownCard('Revenue by category', catEntries, { emptyText: 'No category sales in this period.' })}
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-products.csv',
      headers: ['Product', 'Category', 'Orders', 'Qty Sold', 'Revenue', 'Stock'],
      rows: rows.map(([pid, st]) => {
        const p = prodMap.get(pid);
        const stockUnits = p ? Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
        return [p?.name || pid, p?.category || '', st.orders, st.qty, (st.rev / 100).toFixed(2), stockUnits];
      }),
    };
  } else if (section === 'orders') {
    chartTitle = 'Orders over time';
    chartValueFn = () => 1;
    isMoneyChart = false;
    const curCancelled = curOrders.filter((o) => o.status === 'cancelled').length;
    const prevCancelled = prevOrders.filter((o) => o.status === 'cancelled').length;
    const statusEntries = groupSum(curOrders, (o) => o.status || 'processing', () => 1);
    const channelEntries = groupSum(curOrders, (o) => o.channel || 'Website', () => 1);
    kpisHtml = `
      ${kpiCard('Orders', String(curOrders.length), String(prevOrders.length), calcDeltaHtml(curOrders.length, prevOrders.length, compareMode))}
      ${kpiCard('Avg order value', formatPrice(curAov), formatPrice(prevAov), calcDeltaHtml(curAov, prevAov, compareMode))}
      ${kpiCard('Items per order', (curOrders.length ? curItems / curOrders.length : 0).toFixed(1), (prevOrders.length ? prevItems / prevOrders.length : 0).toFixed(1), calcDeltaHtml(curOrders.length ? curItems / curOrders.length : 0, prevOrders.length ? prevItems / prevOrders.length : 0, compareMode))}
      ${kpiCard('Cancelled', String(curCancelled), String(prevCancelled), calcDeltaHtml(curCancelled, prevCancelled, compareMode))}
    `;
    tableHtml = `
      <div class="analytics-grid-2">
        ${renderBreakdownCard('Orders by status', statusEntries, {
          isMoney: false,
          toneFn: (e) => (e.label === 'cancelled' ? 'an-share-bar__fill--err' : e.label === 'processing' ? 'an-share-bar__fill--warn' : ''),
        })}
        ${renderBreakdownCard('Orders by channel', channelEntries, { isMoney: false })}
      </div>
      <section class="admin-card">
        <div class="admin-card__head"><h2 class="admin-card__title">Orders in selected period</h2><span class="admin-card__sub">${curOrders.length} orders</span></div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Channel</th><th>Payment</th><th class="num-col">Items</th><th>Status</th><th class="num-col">Total</th></tr></thead>
            <tbody>
              ${curOrders.length ? curOrders.map((o) => `
                <tr>
                  <td><a href="order-details.html?order=${encodeURIComponent(o.id)}" style="color:var(--color-fern);font-weight:600;">${escapeHtml(o.id)}</a></td>
                  <td class="num-col">${escapeHtml(formatDate(o.createdAt))}</td>
                  <td>${escapeHtml(o.customer?.name || o.address?.name || 'Guest')}</td>
                  <td>${escapeHtml(o.channel || 'Website')}</td>
                  <td style="text-transform:uppercase;font-size:var(--text-xs);font-weight:600;">${escapeHtml(o.payment || 'cod')}</td>
                  <td class="num-col">${oItems(o)}</td>
                  <td><span class="status-pill status-pill--${escapeHtml(o.status || 'processing')}" style="text-transform:capitalize;">${escapeHtml(o.status || 'processing')}</span></td>
                  <td class="num-col"><strong>${escapeHtml(formatPrice(oTotal(o)))}</strong></td>
                </tr>
              `).join('') : '<tr><td colspan="8" style="text-align:center;padding:var(--space-6);" class="text-muted">No orders in this date range.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-orders.csv',
      headers: ['Order ID', 'Date', 'Customer', 'Channel', 'Payment', 'Items', 'Status', 'Total'],
      rows: curOrders.map((o) => [
        o.id, formatDate(o.createdAt), o.customer?.name || o.address?.name || 'Guest',
        o.channel || 'Website', (o.payment || 'cod').toUpperCase(), oItems(o), o.status || 'processing',
        (oTotal(o) / 100).toFixed(2),
      ]),
    };
  } else if (section === 'revenue') {
    chartTitle = 'Gross revenue over time';
    chartValueFn = (o) => oTotal(o) / 100;
    const payEntries = groupSum(curOrders, (o) => (o.payment || 'cod').toUpperCase(), oTotal);
    const chRevEntries = groupSum(curOrders, (o) => o.channel || 'Website', oTotal);
    const discRate = curRev > 0 ? ((curDisc / curRev) * 100).toFixed(1) : '0.0';
    kpisHtml = `
      ${kpiCard('Gross revenue', formatPrice(curRev), formatPrice(prevRev), calcDeltaHtml(curRev, prevRev, compareMode))}
      ${kpiCard('Net sales', formatPrice(curNet), formatPrice(prevNet), calcDeltaHtml(curNet, prevNet, compareMode))}
      ${kpiCard('Discounts', formatPrice(curDisc), `${discRate}% of gross`, calcDeltaHtml(curDisc, prevDisc, compareMode))}
      ${kpiCard('Shipping', formatPrice(curShip), formatPrice(prevShip), calcDeltaHtml(curShip, prevShip, compareMode))}
    `;
    tableHtml = `
      <div class="analytics-grid-2">
        ${renderBreakdownCard('Revenue by payment method', payEntries)}
        ${renderBreakdownCard('Revenue by channel', chRevEntries)}
      </div>
      <section class="admin-card">
        <div class="admin-card__head"><h2 class="admin-card__title">Revenue ledger</h2></div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead><tr><th>Order</th><th>Date</th><th class="num-col">Subtotal</th><th class="num-col">Discounts</th><th class="num-col">Shipping</th><th class="num-col">Est. tax</th><th class="num-col">Total</th></tr></thead>
            <tbody>
              ${curOrders.length ? curOrders.map((o) => `
                <tr>
                  <td><a href="order-details.html?order=${encodeURIComponent(o.id)}" style="color:var(--color-fern);font-weight:600;">${escapeHtml(o.id)}</a></td>
                  <td class="num-col">${escapeHtml(formatDate(o.createdAt))}</td>
                  <td class="num-col">${escapeHtml(formatPrice(oSubtotal(o)))}</td>
                  <td class="num-col">${escapeHtml(formatPrice(oDiscount(o)))}</td>
                  <td class="num-col">${escapeHtml(formatPrice(oShipping(o)))}</td>
                  <td class="num-col">${escapeHtml(formatPrice(oTax(o)))}</td>
                  <td class="num-col"><strong>${escapeHtml(formatPrice(oTotal(o)))}</strong></td>
                </tr>
              `).join('') : '<tr><td colspan="7" style="text-align:center;padding:var(--space-6);" class="text-muted">No revenue records in this date range.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-revenue.csv',
      headers: ['Order ID', 'Date', 'Subtotal', 'Discounts', 'Shipping', 'Tax', 'Total'],
      rows: curOrders.map((o) => [
        o.id, formatDate(o.createdAt), (oSubtotal(o) / 100).toFixed(2),
        (oDiscount(o) / 100).toFixed(2), (oShipping(o) / 100).toFixed(2),
        (oTax(o) / 100).toFixed(2), (oTotal(o) / 100).toFixed(2),
      ]),
    };
  } else if (section === 'coupons') {
    chartTitle = 'Discounts over time';
    chartValueFn = (o) => oDiscount(o) / 100;
    const curDiscounted = curOrders.filter((o) => oDiscount(o) > 0 || o.promoCode || o.coupon || o.promo);
    const prevDiscounted = prevOrders.filter((o) => oDiscount(o) > 0 || o.promoCode || o.coupon || o.promo);
    const usageMap = new Map();
    curDiscounted.forEach((o) => {
      const code = String(o.promoCode || o.coupon || o.promo || 'DISCOUNT').toUpperCase();
      const prev = usageMap.get(code) || { count: 0, saved: 0, rev: 0 };
      prev.count += 1;
      prev.saved += oDiscount(o);
      prev.rev += oTotal(o);
      usageMap.set(code, prev);
    });
    const allCodes = Array.from(new Set([...Object.keys(promos), ...usageMap.keys()]));
    const redemptionRate = curOrders.length > 0 ? ((curDiscounted.length / curOrders.length) * 100).toFixed(1) : '0.0';
    const discountRuleCount = getDiscountRules().filter((r) => r.active !== false).length;
    kpisHtml = `
      ${kpiCard('Discounted orders', String(curDiscounted.length), `${redemptionRate}% of orders`, calcDeltaHtml(curDiscounted.length, prevDiscounted.length, compareMode))}
      ${kpiCard('Total discounts', formatPrice(curDisc), formatPrice(prevDisc), calcDeltaHtml(curDisc, prevDisc, compareMode))}
      ${kpiCard('Active coupons & rules', String(Object.values(promos).filter((x) => x.active !== false).length + discountRuleCount), `${discountRuleCount} dynamic rules`, '')}
      ${kpiCard('Avg discount', formatPrice(curDiscounted.length ? Math.round(curDisc / curDiscounted.length) : 0), formatPrice(prevDiscounted.length ? Math.round(prevDisc / prevDiscounted.length) : 0), calcDeltaHtml(curDiscounted.length ? curDisc / curDiscounted.length : 0, prevDiscounted.length ? prevDisc / prevDiscounted.length : 0, compareMode))}
    `;
    tableHtml = `
      <section class="admin-card">
        <div class="admin-card__head"><h2 class="admin-card__title">Coupon performance</h2></div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead><tr><th>Code</th><th>Discount rule</th><th>Status</th><th class="num-col">Orders used</th><th class="num-col">Order revenue</th><th class="num-col">Total discounted</th></tr></thead>
            <tbody>
              ${allCodes.length ? allCodes.map((code) => {
                const p = promos[code];
                const u = usageMap.get(code) || { count: 0, saved: 0, rev: 0 };
                return `<tr><td><strong>${escapeHtml(code)}</strong></td><td>${escapeHtml(p?.label || (p ? `${p.value}% off` : 'Applied discount'))}</td><td><span class="status-pill ${p?.active === false ? 'status-pill--out' : 'status-pill--instock'}">${p?.active === false ? 'Paused' : 'Active'}</span></td><td class="num-col">${u.count}</td><td class="num-col">${escapeHtml(formatPrice(u.rev))}</td><td class="num-col"><strong>${escapeHtml(formatPrice(u.saved))}</strong></td></tr>`;
              }).join('') : '<tr><td colspan="6" style="text-align:center;padding:var(--space-6);" class="text-muted">No coupons configured yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-coupons.csv',
      headers: ['Code', 'Rule', 'Status', 'Orders Used', 'Order Revenue', 'Total Discounted'],
      rows: allCodes.map((code) => {
        const p = promos[code];
        const u = usageMap.get(code) || { count: 0, saved: 0, rev: 0 };
        return [code, p?.label || 'Applied discount', p?.active === false ? 'Paused' : 'Active', u.count, (u.rev / 100).toFixed(2), (u.saved / 100).toFixed(2)];
      }),
    };
  } else if (section === 'stock') {
    chartTitle = 'Units sold over time';
    chartValueFn = oItems;
    isMoneyChart = false;
    const periodDays = Math.max(1, Math.round((curEnd - curStart) / 86400000) + 1);
    const soldByProd = new Map();
    curOrders.forEach((o) => (o.items || []).forEach((it) => {
      const pid = it.productId || it.id;
      soldByProd.set(pid, (soldByProd.get(pid) || 0) + (Number(it.qty) || 1));
    }));
    const stockFilter = state.analyticsStockFilter || 'all';
    const allRows = products.map((p) => {
      const units = Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0);
      const sold = soldByProd.get(p.id) || 0;
      const dailyRate = sold / periodDays;
      const daysCover = dailyRate > 0 ? Math.round(units / dailyRate) : null;
      const value = units * (Number(p.price) || 0);
      const status = units <= 0 ? 'out' : units <= 10 ? 'low' : 'instock';
      return { p, units, sold, daysCover, value, status };
    }).sort((a, b) => a.units - b.units);
    const inCount = allRows.filter((r) => r.status === 'instock').length;
    const lowCount = allRows.filter((r) => r.status === 'low').length;
    const outCount = allRows.filter((r) => r.status === 'out').length;
    const totalVal = allRows.reduce((s, r) => s + r.value, 0);
    const rows = stockFilter === 'all' ? allRows : allRows.filter((r) => r.status === stockFilter);
    kpisHtml = `
      ${kpiCard('Inventory value', formatPrice(totalVal), `${allRows.length} total SKUs`, '')}
      ${kpiCard('In stock', String(inCount), 'healthy stock', '')}
      ${kpiCard('Low stock', String(lowCount), '≤ 10 units left', '')}
      ${kpiCard('Out of stock', String(outCount), 'needs restock', '')}
    `;
    tableHtml = `
      <section class="admin-card">
        <div class="admin-card__head" style="flex-wrap:wrap;gap:var(--space-2);">
          <h2 class="admin-card__title">Inventory status &amp; cover</h2>
          <div class="segmented" role="group" aria-label="Filter stock status">
            ${[
              { id: 'all', label: 'All', count: allRows.length },
              { id: 'out', label: 'Out', count: outCount },
              { id: 'low', label: 'Low', count: lowCount },
              { id: 'instock', label: 'In stock', count: inCount },
            ].map((b) => `<button type="button" class="segmented__btn ${stockFilter === b.id ? 'is-active' : ''}" data-js="an-stock-filter" data-val="${b.id}"><span>${b.label}</span><span class="segmented__count">${b.count}</span></button>`).join('')}
          </div>
        </div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead><tr><th>Product</th><th>Category</th><th class="num-col">Units</th><th class="num-col">Sold (${periodDays}d)</th><th class="num-col">Est. cover</th><th class="num-col">Stock value</th><th>Status</th><th style="text-align:end;">Action</th></tr></thead>
            <tbody>
              ${rows.map(({ p, units, sold, daysCover, value, status }) => `
                <tr>
                  <td><strong>${escapeHtml(p.name)}</strong></td>
                  <td style="text-transform:capitalize;">${escapeHtml(p.category || '—')}</td>
                  <td class="num-col">${units}</td>
                  <td class="num-col">${sold}</td>
                  <td class="num-col">${daysCover === null ? '—' : `${daysCover}d`}</td>
                  <td class="num-col">${escapeHtml(formatPrice(value))}</td>
                  <td><span class="status-pill status-pill--${status}">${status === 'out' ? 'Out of stock' : status === 'low' ? 'Low stock' : 'In stock'}</span></td>
                  <td style="text-align:end;"><a class="btn btn--secondary btn--sm" href="edit-product.html?id=${encodeURIComponent(p.dbId ?? p.id)}">Restock</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-stock.csv',
      headers: ['Product', 'Category', 'Units', 'Sold', 'Est Cover Days', 'Stock Value', 'Status'],
      rows: allRows.map(({ p, units, sold, daysCover, value, status }) => [
        p.name, p.category || '', units, sold, daysCover ?? '', (value / 100).toFixed(2), status,
      ]),
    };
  } else if (section === 'taxes') {
    chartTitle = 'Estimated tax collected';
    chartValueFn = (o) => oTax(o) / 100;
    const curTaxable = sumOrders(curOrders, oSubtotal);
    const prevTaxable = sumOrders(prevOrders, oSubtotal);
    const locEntries = groupSum(curOrders, (o) => [o.address?.city, o.address?.country].filter(Boolean).join(', ') || 'Unknown', oTax);
    kpisHtml = `
      ${kpiCard('Tax collected', formatPrice(curTax), formatPrice(prevTax), calcDeltaHtml(curTax, prevTax, compareMode))}
      ${kpiCard('Taxable sales', formatPrice(curTaxable), formatPrice(prevTaxable), calcDeltaHtml(curTaxable, prevTaxable, compareMode))}
      ${kpiCard('Effective tax rate', `${taxRate.toFixed(1)}%`, 'configured rate', '')}
      ${kpiCard('Avg tax / order', formatPrice(curOrders.length ? Math.round(curTax / curOrders.length) : 0), formatPrice(prevOrders.length ? Math.round(prevTax / prevOrders.length) : 0), calcDeltaHtml(curOrders.length ? curTax / curOrders.length : 0, prevOrders.length ? prevTax / prevOrders.length : 0, compareMode))}
    `;
    tableHtml = `
      ${renderBreakdownCard('Tax by location', locEntries, { emptyText: 'No taxable locations in this period.' })}
      <section class="admin-card">
        <div class="admin-card__head"><h2 class="admin-card__title">Tax breakdown by order</h2></div>
        <div class="table-scroll">
          <table class="admin-table">
            <thead><tr><th>Order</th><th>Date</th><th>Location</th><th class="num-col">Taxable subtotal</th><th class="num-col">Rate</th><th class="num-col">Tax amount</th></tr></thead>
            <tbody>
              ${curOrders.length ? curOrders.map((o) => `
                <tr>
                  <td><strong>${escapeHtml(o.id)}</strong></td>
                  <td class="num-col">${escapeHtml(formatDate(o.createdAt))}</td>
                  <td>${escapeHtml([o.address?.city, o.address?.country].filter(Boolean).join(', ') || '—')}</td>
                  <td class="num-col">${escapeHtml(formatPrice(oSubtotal(o)))}</td>
                  <td class="num-col">${taxRate.toFixed(1)}%</td>
                  <td class="num-col"><strong>${escapeHtml(formatPrice(oTax(o)))}</strong></td>
                </tr>
              `).join('') : '<tr><td colspan="6" style="text-align:center;padding:var(--space-6);" class="text-muted">No taxable orders in this date range.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-taxes.csv',
      headers: ['Order ID', 'Date', 'Location', 'Taxable Subtotal', 'Rate %', 'Tax Amount'],
      rows: curOrders.map((o) => [
        o.id, formatDate(o.createdAt), [o.address?.city, o.address?.country].filter(Boolean).join(', '),
        (oSubtotal(o) / 100).toFixed(2), taxRate.toFixed(1), (oTax(o) / 100).toFixed(2),
      ]),
    };
  } else {
    // Overview
    kpisHtml = `
      ${kpiCard('Gross revenue', formatPrice(curRev), formatPrice(prevRev), calcDeltaHtml(curRev, prevRev, compareMode))}
      ${kpiCard('Orders', String(curOrders.length), String(prevOrders.length), calcDeltaHtml(curOrders.length, prevOrders.length, compareMode))}
      ${kpiCard('Avg order value', formatPrice(curAov), formatPrice(prevAov), calcDeltaHtml(curAov, prevAov, compareMode))}
      ${kpiCard('Items sold', String(curItems), String(prevItems), calcDeltaHtml(curItems, prevItems, compareMode))}
    `;
    const prodStats = new Map();
    const catStats = new Map();
    curOrders.forEach((o) => (o.items || []).forEach((it) => {
      const pid = it.productId || it.id;
      const qty = Number(it.qty) || 1;
      const rev = (Number(it.price) || 0) * qty;
      const cur = prodStats.get(pid) || { qty: 0, rev: 0 };
      cur.qty += qty;
      cur.rev += rev;
      prodStats.set(pid, cur);
      const cat = prodMap.get(pid)?.category || 'uncategorized';
      catStats.set(cat, (catStats.get(cat) || 0) + rev);
    }));
    const topProds = Array.from(prodStats.entries()).sort((a, b) => b[1].rev - a[1].rev).slice(0, 6);
    const catEntries = Array.from(catStats.entries()).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    const chEntries = groupSum(curOrders, (o) => o.channel || 'Website', oTotal);
    tableHtml = `
      <div class="analytics-grid-2">
        ${renderBreakdownCard('Sales by category', catEntries)}
        ${renderBreakdownCard('Sales by channel', chEntries)}
      </div>
      <div class="analytics-grid-2">
        <section class="admin-card">
          <div class="admin-card__head"><h2 class="admin-card__title">Top products</h2><a class="btn btn--ghost btn--sm" href="analytics-products.html">View all</a></div>
          <div class="table-scroll">
            <table class="admin-table">
              <thead><tr><th>Product</th><th class="num-col">Qty</th><th class="num-col">Revenue</th></tr></thead>
              <tbody>
                ${topProds.length ? topProds.map(([pid, st]) => `<tr><td><strong>${escapeHtml(prodMap.get(pid)?.name || pid)}</strong></td><td class="num-col">${st.qty}</td><td class="num-col"><strong>${escapeHtml(formatPrice(st.rev))}</strong></td></tr>`).join('') : '<tr><td colspan="3" style="text-align:center;padding:var(--space-4);" class="text-muted">No sales in this range.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
        <section class="admin-card">
          <div class="admin-card__head"><h2 class="admin-card__title">Financial summary</h2><a class="btn btn--ghost btn--sm" href="analytics-revenue.html">View report</a></div>
          <div style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Gross revenue</span><strong>${escapeHtml(formatPrice(curRev))}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Discounts / Coupons</span><strong>${escapeHtml(formatPrice(curDisc))}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Shipping collected</span><strong>${escapeHtml(formatPrice(curShip))}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="admin-card__sub">Estimated taxes (${taxRate.toFixed(1)}%)</span><strong>${escapeHtml(formatPrice(curTax))}</strong></div>
            <div style="display:flex;justify-content:space-between;padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);"><span><strong>Net revenue</strong></span><strong>${escapeHtml(formatPrice(curNet))}</strong></div>
          </div>
        </section>
      </div>
    `;
    exportCsvData = {
      filename: 'wovenly-analytics-overview.csv',
      headers: ['Metric', 'Current Period', 'Previous Period'],
      rows: [
        ['Gross revenue', (curRev / 100).toFixed(2), (prevRev / 100).toFixed(2)],
        ['Net sales', (curNet / 100).toFixed(2), (prevNet / 100).toFixed(2)],
        ['Orders', curOrders.length, prevOrders.length],
        ['Avg order value', (curAov / 100).toFixed(2), (prevAov / 100).toFixed(2)],
        ['Items sold', curItems, prevItems],
        ['Discounts', (curDisc / 100).toFixed(2), (prevDisc / 100).toFixed(2)],
        ['Shipping', (curShip / 100).toFixed(2), (prevShip / 100).toFixed(2)],
        ['Taxes', (curTax / 100).toFixed(2), (prevTax / 100).toFixed(2)],
      ],
    };
  }

  // Overview renders 4 dedicated charts (Net Sales, Orders, Items Sold, Returns) with Line/Bar toggle
  const isOverviewSection = section === 'overview';
  if (!state.analyticsChartTypes) {
    state.analyticsChartTypes = { net_sales: 'line', orders: 'bar', items_sold: 'line', returns: 'bar', single: 'line' };
  }
  if (Array.isArray(state.analyticsExtraCharts)) {
    state.analyticsExtraCharts.forEach((c) => { try { c.destroy(); } catch {} });
  }
  state.analyticsExtraCharts = [];
  if (state.analyticsChart) {
    try { state.analyticsChart.destroy(); } catch {}
    state.analyticsChart = null;
  }

  const isReturnOrder = (o) => o.status === 'cancelled' || o.status === 'returned';
  const curReturnOrders = curOrders.filter(isReturnOrder);
  const prevReturnOrders = prevOrders.filter(isReturnOrder);
  const curReturnsVal = curReturnOrders.reduce((s, o) => s + oTotal(o), 0);
  const prevReturnsVal = prevReturnOrders.reduce((s, o) => s + oTotal(o), 0);

  const overviewCharts = [
    {
      key: 'net_sales',
      title: 'Net sales',
      isMoney: true,
      curTotal: curNet,
      prevTotal: prevNet,
      curText: formatPrice(curNet),
      prevText: formatPrice(prevNet),
      fn: (o) => Math.max(0, oTotal(o) - (Number(o.totals?.tax ?? o.tax) || 0) - (Number(o.totals?.shipping ?? o.shipping) || 0)) / 100,
    },
    {
      key: 'orders',
      title: 'Orders',
      isMoney: false,
      curTotal: curOrders.length,
      prevTotal: prevOrders.length,
      curText: String(curOrders.length),
      prevText: String(prevOrders.length),
      fn: () => 1,
    },
    {
      key: 'items_sold',
      title: 'Items sold',
      isMoney: false,
      curTotal: curItems,
      prevTotal: prevItems,
      curText: String(curItems),
      prevText: String(prevItems),
      fn: oItems,
    },
    {
      key: 'returns',
      title: 'Returns',
      isMoney: true,
      curTotal: curReturnsVal,
      prevTotal: prevReturnsVal,
      curText: formatPrice(curReturnsVal),
      prevText: formatPrice(prevReturnsVal),
      fn: (o) => (isReturnOrder(o) ? oTotal(o) / 100 : 0),
    },
  ];

  const renderChartCardHtml = (ch) => {
    const cType = state.analyticsChartTypes[ch.key] || 'line';
    const delta = calcDeltaHtml(ch.curTotal, ch.prevTotal, compareMode);
    return `
      <section class="admin-card analytics-chart-card">
        <div class="admin-card__head" style="flex-wrap:wrap;gap:var(--space-2);">
          <h2 class="admin-card__title">${escapeHtml(ch.title)}</h2>
          <div class="chart-type-toggle" role="group" aria-label="${escapeHtml(ch.title)} chart type">
            <button type="button" class="chart-type-toggle__btn ${cType === 'line' ? 'is-active' : ''}" data-js="analytics-chart-type" data-chart-key="${ch.key}" data-chart-type="line" title="Line chart" aria-label="Line chart"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></button>
            <button type="button" class="chart-type-toggle__btn ${cType === 'bar' ? 'is-active' : ''}" data-js="analytics-chart-type" data-chart-key="${ch.key}" data-chart-type="bar" title="Bar chart" aria-label="Bar chart"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/></svg></button>
          </div>
        </div>
        <div class="analytics-chart-wrap" data-js="analytics-chart-wrap-${ch.key}">
          <canvas data-js="analytics-canvas-${ch.key}"></canvas>
        </div>
        <div class="analytics-chart-foot">
          <div class="analytics-chart-totals">
            <div class="analytics-chart-stat">
              <span class="analytics-chart-stat__label"><span class="analytics-chart-stat__dot"></span>Current period</span>
              <span class="analytics-chart-stat__val">${escapeHtml(ch.curText)}</span>
            </div>
            ${compareMode !== 'none' ? `
              <div class="analytics-chart-stat">
                <span class="analytics-chart-stat__label"><span class="analytics-chart-stat__dot analytics-chart-stat__dot--prev"></span>Previous period</span>
                <span class="analytics-chart-stat__val analytics-chart-stat__val--prev">${escapeHtml(ch.prevText)}</span>
              </div>
            ` : ''}
          </div>
          ${delta}
        </div>
      </section>
    `;
  };

  const singleType = state.analyticsChartTypes.single || 'line';
  const curSingleSeries = bucketOrdersSeries(curOrders, curStart, curEnd, chartValueFn);
  const prevSingleSeries = prevStart && prevEnd ? bucketOrdersSeries(prevOrders, prevStart, prevEnd, chartValueFn) : { labels: [], values: [] };
  const curSingleSum = curSingleSeries.values.reduce((a, b) => a + b, 0);
  const prevSingleSum = prevSingleSeries.values.reduce((a, b) => a + b, 0);

  const chartsAreaHtml = isOverviewSection
    ? `<div class="analytics-charts-grid">${overviewCharts.map(renderChartCardHtml).join('')}</div>`
    : `
      <section class="admin-card analytics-chart-card">
        <div class="admin-card__head" style="flex-wrap:wrap;gap:var(--space-2);">
          <h2 class="admin-card__title">${escapeHtml(chartTitle)}</h2>
          <div class="chart-type-toggle" role="group" aria-label="Chart type">
            <button type="button" class="chart-type-toggle__btn ${singleType === 'line' ? 'is-active' : ''}" data-js="analytics-chart-type" data-chart-key="single" data-chart-type="line" title="Line chart" aria-label="Line chart"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></button>
            <button type="button" class="chart-type-toggle__btn ${singleType === 'bar' ? 'is-active' : ''}" data-js="analytics-chart-type" data-chart-key="single" data-chart-type="bar" title="Bar chart" aria-label="Bar chart"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/></svg></button>
          </div>
        </div>
        <div class="analytics-chart-wrap" data-js="analytics-chart-wrap">
          <canvas data-js="analytics-canvas"></canvas>
        </div>
        <div class="analytics-chart-foot">
          <div class="analytics-chart-totals">
            <div class="analytics-chart-stat">
              <span class="analytics-chart-stat__label"><span class="analytics-chart-stat__dot"></span>Current period</span>
              <span class="analytics-chart-stat__val">${escapeHtml(isMoneyChart ? formatPrice(Math.round(curSingleSum * 100)) : String(Math.round(curSingleSum * 10) / 10))}</span>
            </div>
            ${compareMode !== 'none' ? `
              <div class="analytics-chart-stat">
                <span class="analytics-chart-stat__label"><span class="analytics-chart-stat__dot analytics-chart-stat__dot--prev"></span>Previous period</span>
                <span class="analytics-chart-stat__val analytics-chart-stat__val--prev">${escapeHtml(isMoneyChart ? formatPrice(Math.round(prevSingleSum * 100)) : String(Math.round(prevSingleSum * 10) / 10))}</span>
              </div>
            ` : ''}
          </div>
          ${calcDeltaHtml(curSingleSum, prevSingleSum, compareMode)}
        </div>
      </section>
    `;

  root.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:var(--space-5);">
      ${filterBarHtml}
      <div class="kpi-grid">${kpisHtml}</div>
      ${chartsAreaHtml}
      ${tableHtml}
    </div>
  `;

  const renderOneChart = (canvasEl, wrapEl, curS, prevS, type, isMoney) => {
    if (canvasEl && typeof window.Chart === 'function') {
      const fern = getCssVar('--color-fern') || '#2E6B58';
      const fernTint = getCssVar('--color-fern-tint') || 'rgba(46,107,88,0.16)';
      const muted = getCssVar('--color-muted') || '#6B7280';
      const isBar = type === 'bar';
      const datasets = [
        {
          label: 'Current period',
          data: curS.values,
          borderColor: fern,
          backgroundColor: isBar ? fern : fernTint,
          borderWidth: isBar ? 0 : 2.5,
          borderRadius: isBar ? 4 : 0,
          fill: !isBar,
          tension: 0.35,
          pointRadius: 2.5,
        },
      ];
      if (compareMode !== 'none') {
        datasets.push({
          label: compareMode === 'previous_year' ? 'Previous year' : 'Previous period',
          data: prevS.values,
          borderColor: muted,
          backgroundColor: isBar ? 'rgba(152,164,184,0.35)' : 'transparent',
          borderWidth: isBar ? 0 : 2,
          borderDash: isBar ? [] : [5, 5],
          borderRadius: isBar ? 4 : 0,
          fill: false,
          tension: 0.35,
          pointRadius: 2,
        });
      }
      return new window.Chart(canvasEl, {
        type: isBar ? 'bar' : 'line',
        data: { labels: curS.labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { display: false } },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                color: muted,
                callback: (v) => (isMoney ? `$${v}` : String(v)),
              },
            },
            x: {
              ticks: { color: muted, maxRotation: 0, autoSkipPadding: 14 },
            },
          },
        },
      });
    } else if (wrapEl) {
      renderSvgAreaFallback(wrapEl, curS.labels, curS.values);
    }
    return null;
  };

  if (isOverviewSection) {
    overviewCharts.forEach((ch) => {
      const cEl = qs(`[data-js="analytics-canvas-${ch.key}"]`, root);
      const wEl = qs(`[data-js="analytics-chart-wrap-${ch.key}"]`, root);
      const cS = bucketOrdersSeries(curOrders, curStart, curEnd, ch.fn);
      const pS = prevStart && prevEnd ? bucketOrdersSeries(prevOrders, prevStart, prevEnd, ch.fn) : { labels: [], values: [] };
      const inst = renderOneChart(cEl, wEl, cS, pS, state.analyticsChartTypes[ch.key] || 'line', ch.isMoney);
      if (inst) state.analyticsExtraCharts.push(inst);
    });
  } else {
    const cEl = qs('[data-js="analytics-canvas"]', root);
    const wEl = qs('[data-js="analytics-chart-wrap"]', root);
    state.analyticsChart = renderOneChart(cEl, wEl, curSingleSeries, prevSingleSeries, singleType, isMoneyChart);
  }

  qs('[data-js="analytics-export-csv"]', root)?.addEventListener('click', () => {
    const csvEsc = (v) => {
      const s = String(v ?? '').replace(/\r?\n/g, ' ');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [exportCsvData.headers.map(csvEsc).join(',')];
    exportCsvData.rows.forEach((r) => lines.push(r.map(csvEsc).join(',')));
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportCsvData.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${exportCsvData.filename}.`);
  });

  qsa('[data-js="an-stock-filter"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.analyticsStockFilter = btn.dataset.val || 'all';
      renderActiveTab();
    });
  });

  if (!window.__wvAnalyticsLiveBound) {
    window.__wvAnalyticsLiveBound = true;
    window.addEventListener('storage', () => {
      if (state.tab === 'analytics' || state.tab.startsWith('analytics-')) {
        renderActiveTab();
      }
    });
  }

    qsa('[data-js="analytics-chart-type"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.chartKey;
      const t = btn.dataset.chartType === 'bar' ? 'bar' : 'line';
      state.analyticsChartTypes[key] = t;
      renderActiveTab();
    });
  });

  // Bind date filter & compare controls

  qs('[data-js="analytics-compare"]', root)?.addEventListener('change', (e) => {
    state.analyticsCompare = e.target.value || 'previous_period';
    renderActiveTab();
  });

  // Interactive dual-month side-by-side calendar date-range picker
  const calWrap = qs('[data-js="analytics-cal-wrap"]', root);
  const calToggle = qs('[data-js="analytics-cal-toggle"]', root);
  const calPop = qs('[data-js="analytics-cal-pop"]', root);
  if (calWrap && calToggle && calPop) {
    const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const fmtMdy = (iso) => {
      if (!iso) return 'MM/dd/yyyy';
      const [y, m, d] = iso.split('-');
      return `${m}/${d}/${y}`;
    };
    const addDays = (base, delta) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
      return toIso(d);
    };
    const today = new Date();
    const todayIso = toIso(today);

    let draftStart = toIso(curStart);
    let draftEnd = toIso(curEnd);
    let draftCompare = compareMode;
    let awaitingEnd = false;
    // Left pane starts at month before curEnd so curEnd shows on the right pane
    let leftView = new Date(curEnd.getFullYear(), curEnd.getMonth() - 1, 1);

    const buildPaneHtml = (view, side) => {
      const year = view.getFullYear();
      const month = view.getMonth();
      const monthLabel = view.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const firstDay = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const prevMonthDays = new Date(year, month, 0).getDate();

      const cells = [];
      for (let i = firstDay - 1; i >= 0; i--) {
        const d = new Date(year, month - 1, prevMonthDays - i);
        cells.push({ iso: toIso(d), num: d.getDate(), outside: true });
      }
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(year, month, day);
        cells.push({ iso: toIso(d), num: day, outside: false });
      }
      let nextDay = 1;
      while (cells.length < 42) {
        const d = new Date(year, month + 1, nextDay++);
        cells.push({ iso: toIso(d), num: d.getDate(), outside: true });
      }

      const prevBtn = side === 'left'
        ? '<button type="button" class="analytics-cal-nav" data-js="cal-prev" aria-label="Previous month">&lsaquo;</button>'
        : '<span style="width:28px;" aria-hidden="true"></span>';
      const nextBtn = side === 'right'
        ? '<button type="button" class="analytics-cal-nav" data-js="cal-next" aria-label="Next month">&rsaquo;</button>'
        : '<span style="width:28px;" aria-hidden="true"></span>';

      return `
        <div class="analytics-cal-pane">
          <div class="analytics-cal-head">
            ${prevBtn}
            <span class="analytics-cal-month">${escapeHtml(monthLabel)}</span>
            ${nextBtn}
          </div>
          <div class="analytics-cal-weekdays">
            <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
          </div>
          <div class="analytics-cal-grid">
            ${cells.map((c) => {
              const cls = ['analytics-cal-day'];
              if (c.outside) cls.push('is-outside');
              if (c.iso === todayIso) cls.push('is-today');
              if (draftStart && draftEnd && c.iso > draftStart && c.iso < draftEnd) cls.push('is-in-range');
              if (c.iso === draftStart) cls.push('is-start');
              if (c.iso === draftEnd) cls.push('is-end');
              return `<button type="button" class="${cls.join(' ')}" data-js="cal-day" data-iso="${c.iso}">${c.num}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    };

    const renderCalendar = () => {
      const rightView = new Date(leftView.getFullYear(), leftView.getMonth() + 1, 1);
      calPop.innerHTML = `
        <div class="analytics-cal-top">
          <div>
            <strong>${escapeHtml(fmtMdy(draftStart))}</strong>
            <span class="analytics-cal-top__sep">~</span>
            <strong>${escapeHtml(fmtMdy(draftEnd || draftStart))}</strong>
            ${awaitingEnd ? '<span class="analytics-cal-hint">Select end date</span>' : ''}
          </div>
          <label class="analytics-cal-compare">
            <span>Compare</span>
            <select data-js="cal-compare" aria-label="Compare period">
              <option value="previous_period" ${draftCompare === 'previous_period' ? 'selected' : ''}>Prev period</option>
              <option value="previous_year" ${draftCompare === 'previous_year' ? 'selected' : ''}>Prev year</option>
              <option value="none" ${draftCompare === 'none' ? 'selected' : ''}>None</option>
            </select>
          </label>
        </div>
        <div class="analytics-cal-panes">
          ${buildPaneHtml(leftView, 'left')}
          ${buildPaneHtml(rightView, 'right')}
        </div>
        <div class="analytics-cal-foot">
          <div class="analytics-cal-quick">
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="today">Today</button>
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="yesterday">Yesterday</button>
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="7d">Last 7 Days</button>
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="30d">30 Days</button>
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="90d">90 Days</button>
            <button type="button" class="analytics-cal-quick__btn" data-js="cal-quick" data-quick="year">This Year</button>
          </div>
          <button type="button" class="btn btn--primary btn--sm analytics-cal-ok" data-js="cal-apply" ${!draftStart || !draftEnd ? 'disabled' : ''}>OK</button>
        </div>
      `;
    };

    const closeCal = () => {
      calPop.hidden = true;
      calToggle.setAttribute('aria-expanded', 'false');
    };

    const openCal = () => {
      draftStart = toIso(curStart);
      draftCompare = compareMode;
      draftEnd = toIso(curEnd);
      awaitingEnd = false;
      leftView = new Date(curEnd.getFullYear(), curEnd.getMonth() - 1, 1);
      renderCalendar();
      calPop.hidden = false;
      calToggle.setAttribute('aria-expanded', 'true');
    };

    calToggle.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (calPop.hidden) openCal();
      else closeCal();
    });

    calPop.addEventListener('change', (ev) => {
      const cmp = ev.target.closest('[data-js="cal-compare"]');
      if (cmp) draftCompare = cmp.value || 'previous_period';
    });

    calPop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target.closest('[data-js="cal-prev"]')) {
        leftView = new Date(leftView.getFullYear(), leftView.getMonth() - 1, 1);
        renderCalendar();
        return;
      }
      if (ev.target.closest('[data-js="cal-next"]')) {
        leftView = new Date(leftView.getFullYear(), leftView.getMonth() + 1, 1);
        renderCalendar();
        return;
      }
      const qBtn = ev.target.closest('[data-js="cal-quick"]');
      if (qBtn) {
        const mode = qBtn.dataset.quick;
        if (mode === 'today') {
          draftStart = todayIso;
          draftEnd = todayIso;
        } else if (mode === 'yesterday') {
          const y = addDays(today, -1);
          draftStart = y;
          draftEnd = y;
        } else if (mode === '7d') {
          draftStart = addDays(today, -6);
          draftEnd = todayIso;
        } else if (mode === '30d') {
          draftStart = addDays(today, -29);
          draftEnd = todayIso;
        } else if (mode === '90d') {
          draftStart = addDays(today, -89);
          draftEnd = todayIso;
        } else if (mode === 'year') {
          draftStart = `${today.getFullYear()}-01-01`;
          draftEnd = todayIso;
        }
        awaitingEnd = false;
        const [ey, em] = draftEnd.split('-').map(Number);
        leftView = new Date(ey, em - 2, 1);
        renderCalendar();
        return;
      }
      const dayBtn = ev.target.closest('[data-js="cal-day"]');
      if (dayBtn) {
        const picked = dayBtn.dataset.iso;
        if (!awaitingEnd) {
          draftStart = picked;
          draftEnd = picked;
          awaitingEnd = true;
        } else {
          if (picked < draftStart) {
            draftEnd = draftStart;
            draftStart = picked;
          } else {
            draftEnd = picked;
          }
          awaitingEnd = false;
        }
        renderCalendar();
        return;
      }
      if (ev.target.closest('[data-js="cal-apply"]')) {
        if (!draftStart || !draftEnd) return;
        state.analyticsPreset = 'custom';
        state.analyticsFrom = draftStart;
        state.analyticsTo = draftEnd;
        state.analyticsCompare = draftCompare;
        closeCal();
        renderActiveTab();
      }
    });

    const onOutside = (ev) => {
      if (!calPop.hidden && !calWrap.contains(ev.target)) closeCal();
    };
    const onEsc = (ev) => {
      if (ev.key === 'Escape' && !calPop.hidden) closeCal();
    };
    document.addEventListener('click', onOutside);
    document.addEventListener('keydown', onEsc);
  }
}

/* ---------- Active tab renderer & global events ---------- */
const TAB_SEARCH_PLACEHOLDERS = {
  products: 'Search products...',
  categories: 'Search categories...',
  brands: 'Search brands...',
  tags: 'Search tags...',
  attributes: 'Search attributes...',
  reviews: 'Search reviews...',
  orders: 'Search orders...',
  customers: 'Search users...',
  users: 'Search users...',
  roles: 'Search roles...',
  gallery: 'Search media...',
  promos: 'Search coupons...',
  discounts: 'Search discount rules...',
};

function renderActiveTab() {
  const root = qs('[data-js="admin-content"]');
  if (!root) return;
  const meta = TAB_META[state.tab] || TAB_META.overview;
  const titleEl = qs('[data-js="admin-page-title"]');
  const subEl = qs('[data-js="admin-page-subtitle"]');
  if (titleEl) titleEl.textContent = meta.title;
  const _searchInp = qs('[data-js="admin-global-search"]');
  if (_searchInp) {
    const _ph = TAB_SEARCH_PLACEHOLDERS[state.tab] || '';
    const _wrap = _searchInp.closest('.admin-search') || _searchInp.parentElement;
    if (_ph) {
      if (_wrap) _wrap.hidden = false;
      _searchInp.placeholder = _ph;
      _searchInp.setAttribute('aria-label', _ph.replace(/\.\.\.$/, ''));
    } else if (_wrap) {
      _wrap.hidden = true;
    }
  }
  if (subEl) subEl.textContent = meta.subtitle;

  const productSubTabs = ['products', 'add-product', 'edit-product', 'categories', 'add-category', 'edit-category', 'brands', 'add-brand', 'edit-brand', 'tags', 'add-tag', 'edit-tag', 'attributes', 'reviews'];
  const isProductSection = productSubTabs.includes(state.tab);
  const usersSubTabs = ['customers', 'roles', 'view-user', 'add-user'];
  const analyticsSubTabs = ['analytics', 'analytics-products', 'analytics-orders', 'analytics-revenue', 'analytics-coupons', 'analytics-stock', 'analytics-taxes'];
  const isAnalyticsSection = analyticsSubTabs.includes(state.tab);
  const promosSubTabs = ['promos', 'add-coupon', 'edit-coupon', 'discounts', 'add-discount', 'edit-discount'];
  const isPromosSection = promosSubTabs.includes(state.tab);
  const isUsersSection = usersSubTabs.includes(state.tab);
  const settingsSubTabs = ['settings', 'settings-products', 'settings-shipping', 'settings-tax', 'settings-payments', 'settings-accounts', 'settings-emails', 'settings-integration', 'settings-visibility', 'settings-advanced'];
  const isSettingsSection = settingsSubTabs.includes(state.tab);

  const activeSubTab =
    state.tab === 'add-product' || state.tab === 'edit-product'
      ? 'products'
      : state.tab === 'add-category' || state.tab === 'edit-category'
        ? 'categories'
        : state.tab === 'add-brand' || state.tab === 'edit-brand'
          ? 'brands'
          : state.tab === 'add-tag' || state.tab === 'edit-tag'
            ? 'tags'
            : state.tab === 'view-user' || state.tab === 'add-user'
              ? 'customers'
              : state.tab;

  const navTab =
    state.tab === 'create-order' || state.tab === 'order-details'
      ? 'orders'
      : isProductSection
        ? 'products'
        : isUsersSection
          ? 'customers'
          : isPromosSection
            ? 'promos'
            : state.tab;

  qsa('.admin-nav__item:not(.admin-nav__item--parent)').forEach((btn) => {
    const active = btn.dataset.tab === navTab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const prodGroup = qs('[data-js="nav-group-products"]');
  const prodToggle = qs('[data-js="nav-toggle-products"]');
  if (prodGroup) {
    if (isProductSection) prodGroup.classList.add('is-open');
    prodToggle?.classList.toggle('is-active', isProductSection);
    prodToggle?.setAttribute('aria-expanded', prodGroup.classList.contains('is-open') ? 'true' : 'false');
  }
  const promosGroup = qs('[data-js="nav-group-promos"]');
  const promosToggle = qs('[data-js="nav-toggle-promos"]');
  if (promosGroup) {
    if (isPromosSection) promosGroup.classList.add('is-open');
    promosToggle?.classList.toggle('is-active', isPromosSection);
    promosToggle?.setAttribute('aria-expanded', promosGroup.classList.contains('is-open') ? 'true' : 'false');
  }
  const analyticsGroup = qs('[data-js="nav-group-analytics"]');
  const analyticsToggle = qs('[data-js="nav-toggle-analytics"]');
  if (analyticsGroup) {
    if (isAnalyticsSection) analyticsGroup.classList.add('is-open');
    analyticsToggle?.classList.toggle('is-active', isAnalyticsSection);
    analyticsToggle?.setAttribute('aria-expanded', analyticsGroup.classList.contains('is-open') ? 'true' : 'false');
  }
  const usersGroup = qs('[data-js="nav-group-users"]');
  const usersToggle = qs('[data-js="nav-toggle-users"]');
  if (usersGroup) {
    if (isUsersSection) usersGroup.classList.add('is-open');
    usersToggle?.classList.toggle('is-active', isUsersSection);
    usersToggle?.setAttribute('aria-expanded', usersGroup.classList.contains('is-open') ? 'true' : 'false');
  }
  const settingsGroup = qs('[data-js="nav-group-settings"]');
  const settingsToggle = qs('[data-js="nav-toggle-settings"]');
  if (settingsGroup) {
    if (isSettingsSection) settingsGroup.classList.add('is-open');
    settingsToggle?.classList.toggle('is-active', isSettingsSection);
    settingsToggle?.setAttribute('aria-expanded', settingsGroup.classList.contains('is-open') ? 'true' : 'false');
  }

  qsa('.admin-nav__subitem').forEach((link) => {
    const active = link.dataset.tab === ((isSettingsSection || isAnalyticsSection) ? state.tab : (isPromosSection ? (state.tab === 'add-discount' || state.tab === 'edit-discount' ? 'discounts' : (state.tab === 'add-coupon' || state.tab === 'edit-coupon' ? 'promos' : state.tab)) : activeSubTab));
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  if (state.tab !== 'overview') destroyCharts();

  if (state.tab === 'overview') renderOverview(root);
  else if (state.tab === 'products') renderProductsView(root);
  else if (state.tab === 'add-product') renderProductFormView(root, { isEdit: false });
  else if (state.tab === 'edit-product') renderProductFormView(root, { isEdit: true });
  else if (state.tab === 'categories') renderCategoriesView(root);
  else if (state.tab === 'add-category') renderCategoryFormView(root, { isEdit: false });
  else if (state.tab === 'edit-category') renderCategoryFormView(root, { isEdit: true });
  else if (state.tab === 'brands') renderBrandsView(root);
  else if (state.tab === 'add-brand') renderBrandFormView(root, { isEdit: false });
  else if (state.tab === 'edit-brand') renderBrandFormView(root, { isEdit: true });
  else if (state.tab === 'tags') renderTagsView(root);
  else if (state.tab === 'add-tag') renderTagFormView(root, { isEdit: false });
  else if (state.tab === 'edit-tag') renderTagFormView(root, { isEdit: true });
  else if (state.tab === 'attributes') renderAttributesView(root);
  else if (state.tab === 'reviews') renderReviewsView(root);
  else if (state.tab === 'orders') renderOrdersView(root);
  else if (state.tab === 'create-order') renderCreateOrderView(root);
  else if (state.tab === 'order-details') renderOrderDetailsView(root);
  else if (state.tab === 'customers') renderCustomersView(root);
  else if (state.tab === 'roles') renderRolesView(root);
  else if (state.tab === 'view-user') renderViewUserView(root);
  else if (state.tab === 'add-user') renderAddUserView(root);
  else if (state.tab === 'gallery') renderGalleryView(root);
  else if (state.tab === 'promos') renderPromosView(root);
  else if (state.tab === 'add-coupon') renderCouponFormView(root, { isEdit: false });
  else if (state.tab === 'edit-coupon') renderCouponFormView(root, { isEdit: true });
  else if (state.tab === 'discounts') renderDiscountsView(root);
  else if (state.tab === 'add-discount') renderDiscountFormView(root, { isEdit: false });
  else if (state.tab === 'edit-discount') renderDiscountFormView(root, { isEdit: true });
  else if (state.tab === 'analytics') renderAnalyticsView(root, 'overview');
  else if (state.tab.startsWith('analytics-')) renderAnalyticsView(root, state.tab.replace('analytics-', ''));
  else if (state.tab === 'settings') renderSettingsView(root, 'general');
  else if (state.tab.startsWith('settings-')) renderSettingsView(root, state.tab.replace('settings-', ''));

  syncSidebarCounts();
}

function initAdmin() {
  const sidebar = qs('[data-js="admin-sidebar"]');
  const backdrop = qs('[data-js="admin-backdrop"]');
  const closeMobileNav = () => {
    sidebar?.classList.remove('is-open');
    backdrop?.classList.remove('is-open');
  };

  initAdminThemeToggle();
  qs('[data-js="admin-menu-open"]')?.addEventListener('click', () => {
    sidebar?.classList.add('is-open');
    backdrop?.classList.add('is-open');
  });
  qs('[data-js="admin-menu-close"]')?.addEventListener('click', closeMobileNav);
  backdrop?.addEventListener('click', closeMobileNav);

  const searchInp = qs('[data-js="admin-global-search"]');
  if (searchInp) {
    if (state.search) searchInp.value = state.search;
    searchInp.addEventListener('input', () => {
      state.search = searchInp.value;
      state.productPage = 1;
      state.categoryPage = 1;
      state.brandPage = 1;
      state.tagPage = 1;
      state.attributePage = 1;
      state.reviewPage = 1;
      state.orderPage = 1;
      state.customerPage = 1;
      renderActiveTab();
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="nav-toggle-products"]')) {
      const grp = qs('[data-js="nav-group-products"]');
      const btn = qs('[data-js="nav-toggle-products"]');
      if (grp) {
        const nextOpen = grp.classList.toggle('is-open');
        btn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      }
      return;
    }

    if (e.target.closest('[data-js="nav-toggle-promos"]')) {
      const grp = qs('[data-js="nav-group-promos"]');
      const btn = qs('[data-js="nav-toggle-promos"]');
      if (grp) {
        const nextOpen = grp.classList.toggle('is-open');
        btn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      }
      return;
    }

    if (e.target.closest('[data-js="nav-toggle-analytics"]')) {
      const grp = qs('[data-js="nav-group-analytics"]');
      const btn = qs('[data-js="nav-toggle-analytics"]');
      if (grp) {
        const nextOpen = grp.classList.toggle('is-open');
        btn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      }
      return;
    }

    if (e.target.closest('[data-js="nav-toggle-users"]')) {
      const grp = qs('[data-js="nav-group-users"]');
      const btn = qs('[data-js="nav-toggle-users"]');
      if (grp) {
        const nextOpen = grp.classList.toggle('is-open');
        btn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      }
      return;
    }

    if (e.target.closest('[data-js="nav-toggle-settings"]')) {
      const grp = qs('[data-js="nav-group-settings"]');
      const btn = qs('[data-js="nav-toggle-settings"]');
      if (grp) {
        const nextOpen = grp.classList.toggle('is-open');
        btn?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      }
      return;
    }

    const sortBtn = e.target.closest('[data-js="sort-col"]');
    if (sortBtn) {
      const tbl = sortBtn.dataset.table;
      const key = sortBtn.dataset.key;
      if (tbl === 'products') {
        if (state.productSortKey === key) state.productSortDir = state.productSortDir === 'asc' ? 'desc' : 'asc';
        else { state.productSortKey = key; state.productSortDir = 'asc'; }
      } else if (tbl === 'orders') {
        if (state.orderSortKey === key) state.orderSortDir = state.orderSortDir === 'asc' ? 'desc' : 'asc';
        else { state.orderSortKey = key; state.orderSortDir = 'desc'; }
      } else if (tbl === 'customers') {
        if (state.customerSortKey === key) state.customerSortDir = state.customerSortDir === 'asc' ? 'desc' : 'asc';
        else { state.customerSortKey = key; state.customerSortDir = 'asc'; }
      }
      renderActiveTab();
      return;
    }

    // Shared table pagination buttons (Products, Categories, Brands, Tags, Attributes, Reviews, Users)
    const pgBtn = e.target.closest('[data-js="table-page"], [data-js="page-btn"]');
    if (pgBtn && !pgBtn.disabled) {
      const tbl = pgBtn.dataset.table;
      const page = Number(pgBtn.dataset.page || 1);
      if (tbl) {
        state[`${tbl}Page`] = Math.max(1, page);
        renderActiveTab();
      }
      return;
    }

    const chartBtn = e.target.closest('[data-js="chart-range"]');
    if (chartBtn) {
      state.chartRange = chartBtn.dataset.range || '30d';
      renderActiveTab();
      return;
    }

    const orderStatusBtn = e.target.closest('[data-js="filter-order-status"]');
    if (orderStatusBtn) {
      state.orderStatusFilter = orderStatusBtn.dataset.status || 'all';
      state.orderPage = 1;
      renderActiveTab();
      return;
    }

    // Products export CSV
    if (e.target.closest('[data-js="export-products"]')) {
      const list = getProductsList();
      const csvEsc = (v) => {
        const s = String(v ?? '').replace(/\r?\n/g, ' ');
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const headers = ['id', 'name', 'category', 'brand', 'price', 'compareAtPrice', 'stock', 'tags', 'status', 'description'];
      const rows = [headers.join(',')];
      for (const prod of list) {
        const totalStock = typeof prod.stock === 'object' && prod.stock
          ? Object.values(prod.stock).reduce((sum, n) => sum + (Number(n) || 0), 0)
          : Number(prod.stock) || 0;
        const priceDollars = ((Number(prod.price) || 0) / 100).toFixed(2);
        const cmpDollars = prod.compareAtPrice ? ((Number(prod.compareAtPrice) || 0) / 100).toFixed(2) : '';
        const tagsStr = Array.isArray(prod.tags) ? prod.tags.join('|') : String(prod.tags || '');
        const brandStr = Array.isArray(prod.brands) ? prod.brands.join('|') : String(prod.brand || '');
        const statusStr = prod.active === false ? 'draft' : (prod.status || 'active');
        rows.push([
          prod.id,
          prod.name,
          prod.category || '',
          brandStr,
          priceDollars,
          cmpDollars,
          totalStock,
          tagsStr,
          statusStr,
          (prod.description || '').replace(/<[^>]*>/g, ''),
        ].map(csvEsc).join(','));
      }
      const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wovenly-products.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Exported ${list.length} products as CSV.`);
      return;
    }

    // Products import CSV trigger
    if (e.target.closest('[data-js="import-products-csv"]')) {
      const inp = qs('[data-js="import-products-input"]');
      if (inp) {
        inp.value = '';
        inp.click();
      }
      return;
    }

    // Products row actions & bulk actions
    const delProdBtn = e.target.closest('[data-js="delete-product"]');
    if (delProdBtn) {
      const id = delProdBtn.dataset.productId;
      const target = getProductsList().find((p) => p.id === id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete product?',
        message: `Remove "${target.name}" from the storefront catalog?`,
        confirmLabel: 'Delete product',
        danger: true,
        onConfirm: () => {
          saveProductsList(getProductsList().filter((p) => p.id !== id));
          state.productSelected.delete(id);
          showToast(`Deleted "${target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    const dupProdBtn = e.target.closest('[data-js="duplicate-product"]');
    if (dupProdBtn) {
      const id = dupProdBtn.dataset.productId;
      const list = getProductsList();
      const orig = list.find((p) => p.id === id);
      if (!orig) return;
      const nextUniqueSku = (rawSku, takenSet) => {
        const base = String(rawSku || '').trim();
        if (!base) return '';
        const m = base.match(/^(.*?)(\d+)$/);
        if (m) {
          const prefix = m[1];
          const digits = m[2];
          const width = digits.length;
          let num = parseInt(digits, 10) + 1;
          let cand = `${prefix}${String(num).padStart(width, '0')}`;
          while (takenSet.has(cand.toLowerCase())) {
            num += 1;
            cand = `${prefix}${String(num).padStart(width, '0')}`;
          }
          return cand;
        }
        let n = 2;
        let cand = `${base}-${n}`;
        while (takenSet.has(cand.toLowerCase())) {
          n += 1;
          cand = `${base}-${n}`;
        }
        return cand;
      };
      const takenSlugs = new Set(list.map((p) => String(p.id || '').toLowerCase()));
      const takenSkus = new Set(list.map((p) => String(p.sku || p.inventory?.sku || '').trim().toLowerCase()).filter(Boolean));
      let copySlug = `${orig.id}-copy`;
      let copyN = 2;
      while (takenSlugs.has(copySlug.toLowerCase())) { copySlug = `${orig.id}-copy-${copyN}`; copyN++; }
      const copySku = nextUniqueSku(orig.sku || orig.inventory?.sku || '', takenSkus);
      const copy = {
        ...(typeof structuredClone === 'function' ? structuredClone(orig) : JSON.parse(JSON.stringify(orig))),
        id: copySlug,
        slug: copySlug,
        name: `${orig.name} (Copy)`,
        sku: copySku,
        inventory: { ...(orig.inventory || {}), sku: copySku },
        reviewCount: 0,
        rating: 0,
        status: 'draft',
        active: false,
      };
      delete copy.dbId;
      list.unshift(copy);
      saveProductsList(list);
      showToast(`Duplicated "${orig.name}".`);
      renderActiveTab();
      return;
    }

    if (e.target.closest('[data-js="prod-bulk-clear"]')) {
      state.productSelected.clear();
      renderActiveTab();
      return;
    }

    if (e.target.closest('[data-js="prod-bulk-cat-apply"]')) {
      const cat = qs('[data-js="prod-bulk-cat-select"]')?.value || '';
      if (!cat) { showToast('Choose a target category first.'); return; }
      const ids = new Set(state.productSelected);
      if (!ids.size) return;
      saveProductsList(getProductsList().map((p) => (ids.has(p.id) ? { ...p, category: cat, categories: [cat] } : p)));
      state.productSelected.clear();
      showToast(`Updated category for ${ids.size} product(s).`);
      renderActiveTab();
      return;
    }

    const prodBulkStockBtn = e.target.closest('[data-js="prod-bulk-stock"]');
    if (prodBulkStockBtn) {
      const mode = prodBulkStockBtn.dataset.mode;
      const ids = new Set(state.productSelected);
      if (!ids.size) return;
      saveProductsList(getProductsList().map((p) => {
        if (!ids.has(p.id)) return p;
        const nextStock = { ...(p.stock || {}) };
        Object.keys(nextStock).forEach((k) => {
          nextStock[k] = mode === 'out' ? 0 : Math.max(0, (Number(nextStock[k]) || 0) + 10);
        });
        if (!Object.keys(nextStock).length) nextStock['One size'] = mode === 'out' ? 0 : 10;
        return { ...p, stock: nextStock };
      }));
      state.productSelected.clear();
      showToast(mode === 'out' ? `Marked ${ids.size} product(s) out of stock.` : `Restocked ${ids.size} product(s) (+10 each size).`);
      renderActiveTab();
      return;
    }

    const prodBulkStatusBtn = e.target.closest('[data-js="prod-bulk-status"]');
    if (prodBulkStatusBtn) {
      const targetStatus = prodBulkStatusBtn.dataset.status === 'draft' ? 'draft' : 'active';
      const ids = new Set(state.productSelected);
      if (!ids.size) return;
      saveProductsList(getProductsList().map((p) => (ids.has(p.id) ? { ...p, status: targetStatus, active: targetStatus !== 'draft' } : p)));
      state.productSelected.clear();
      showToast(targetStatus === 'draft' ? `Moved ${ids.size} product(s) to draft.` : `Published ${ids.size} product(s).`);
      renderActiveTab();
      return;
    }

    if (e.target.closest('[data-js="prod-bulk-duplicate"]')) {
      const ids = Array.from(state.productSelected);
      if (!ids.length) return;
      const list = getProductsList();
      const stamp = Date.now().toString().slice(-4);
      let count = 0;
      ids.forEach((id, i) => {
        const orig = list.find((p) => p.id === id);
        if (!orig) return;
        const nextUniqueSku = (rawSku, takenSet) => {
        const base = String(rawSku || '').trim();
        if (!base) return '';
        const m = base.match(/^(.*?)(\d+)$/);
        if (m) {
          const prefix = m[1];
          const digits = m[2];
          const width = digits.length;
          let num = parseInt(digits, 10) + 1;
          let cand = `${prefix}${String(num).padStart(width, '0')}`;
          while (takenSet.has(cand.toLowerCase())) {
            num += 1;
            cand = `${prefix}${String(num).padStart(width, '0')}`;
          }
          return cand;
        }
        let n = 2;
        let cand = `${base}-${n}`;
        while (takenSet.has(cand.toLowerCase())) {
          n += 1;
          cand = `${base}-${n}`;
        }
        return cand;
      };
        const takenBulk = new Set(list.map((p) => String(p.id || '').toLowerCase()));
        const takenSkusBulk = new Set(list.map((p) => String(p.sku || p.inventory?.sku || '').trim().toLowerCase()).filter(Boolean));
        let copySlug = `${orig.id}-copy`;
        let copyN = 2;
        while (takenBulk.has(copySlug.toLowerCase())) { copySlug = `${orig.id}-copy-${copyN}`; copyN++; }
        const copySku = nextUniqueSku(orig.sku || orig.inventory?.sku || '', takenSkusBulk);
        const copy = {
          ...(typeof structuredClone === 'function' ? structuredClone(orig) : JSON.parse(JSON.stringify(orig))),
          id: copySlug,
          slug: copySlug,
          name: `${orig.name} (Copy)`,
          sku: copySku,
          inventory: { ...(orig.inventory || {}), sku: copySku },
          reviewCount: 0,
          rating: 0,
          status: 'draft',
          active: false,
        };
        delete copy.dbId;
        list.unshift(copy);
        count += 1;
      });
      saveProductsList(list);
      state.productSelected.clear();
      showToast(`Duplicated ${count} product(s).`);
      renderActiveTab();
      return;
    }

    if (e.target.closest('[data-js="prod-bulk-delete"]')) {
      const ids = new Set(state.productSelected);
      if (!ids.size) return;
      openConfirmModal({
        title: `Delete ${ids.size} ${ids.size === 1 ? 'product' : 'products'}?`,
        message: 'Removed products will no longer appear on the storefront.',
        confirmLabel: 'Delete selected',
        danger: true,
        onConfirm: () => {
          saveProductsList(getProductsList().filter((p) => !ids.has(p.id)));
          state.productSelected.clear();
          showToast(`Deleted ${ids.size} product(s).`);
          renderActiveTab();
        },
      });
      return;
    }

    // Categories bulk & row delete
    const catBulkVis = e.target.closest('[data-js="cat-bulk-vis"]');
    if (catBulkVis) {
      const vis = catBulkVis.dataset.vis || 'allow';
      const ids = new Set(state.categorySelected);
      saveCategoriesList(getCategoriesList().map((c) => (ids.has(c.id) ? { ...c, seo: { ...(c.seo || {}), visibility: vis } } : c)));
      state.categorySelected.clear();
      showToast(`Updated search visibility for ${ids.size} category(ies).`);
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="cat-bulk-clear"]')) { state.categorySelected.clear(); renderActiveTab(); return; }
    if (e.target.closest('[data-js="cat-bulk-delete"]')) {
      const ids = new Set(state.categorySelected);
      if (!ids.size) return;
      openConfirmModal({
        title: `Delete ${ids.size} ${ids.size === 1 ? 'category' : 'categories'}?`,
        message: 'Products using these categories remain in your catalog.',
        confirmLabel: 'Delete selected',
        danger: true,
        onConfirm: () => {
          saveCategoriesList(getCategoriesList().filter((c) => !ids.has(c.id)));
          state.categorySelected.clear();
          showToast(`Deleted ${ids.size} category(ies).`);
          renderActiveTab();
        },
      });
      return;
    }
    const delCatBtn = e.target.closest('[data-js="delete-category"]');
    if (delCatBtn) {
      const id = delCatBtn.dataset.id;
      const target = getCategoriesList().find((c) => c.id === id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete category?',
        message: `Remove "${target.name}" from categories?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveCategoriesList(getCategoriesList().filter((c) => c.id !== id));
          state.categorySelected.delete(id);
          showToast(`Deleted "${target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    // Brands bulk & row delete
    const brandBulkStatus = e.target.closest('[data-js="brand-bulk-status"]');
    if (brandBulkStatus) {
      const active = brandBulkStatus.dataset.active === 'true';
      const ids = new Set(state.brandSelected);
      saveBrandsList(getBrandsList().map((b) => (ids.has(b.id) ? { ...b, active } : b)));
      state.brandSelected.clear();
      showToast(`Updated ${ids.size} brand(s) to ${active ? 'Active' : 'Paused'}.`);
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="brand-bulk-clear"]')) { state.brandSelected.clear(); renderActiveTab(); return; }
    if (e.target.closest('[data-js="brand-bulk-delete"]')) {
      const ids = new Set(state.brandSelected);
      if (!ids.size) return;
      openConfirmModal({
        title: `Delete ${ids.size} ${ids.size === 1 ? 'brand' : 'brands'}?`,
        message: 'Selected brands will be removed.',
        confirmLabel: 'Delete selected',
        danger: true,
        onConfirm: () => {
          saveBrandsList(getBrandsList().filter((b) => !ids.has(b.id)));
          state.brandSelected.clear();
          showToast(`Deleted ${ids.size} brand(s).`);
          renderActiveTab();
        },
      });
      return;
    }
    const delBrandBtn = e.target.closest('[data-js="delete-brand"]');
    if (delBrandBtn) {
      const id = delBrandBtn.dataset.id;
      const target = getBrandsList().find((b) => b.id === id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete brand?',
        message: `Remove "${target.name}" from brands?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveBrandsList(getBrandsList().filter((b) => b.id !== id));
          state.brandSelected.delete(id);
          showToast(`Deleted "${target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    // Tags bulk & row delete
    const tagBulkVis = e.target.closest('[data-js="tag-bulk-vis"]');
    if (tagBulkVis) {
      const vis = tagBulkVis.dataset.vis || 'allow';
      const ids = new Set(state.tagSelected);
      saveTagsList(getTagsList().map((t) => (ids.has(t.id) ? { ...t, seo: { ...(t.seo || {}), visibility: vis } } : t)));
      state.tagSelected.clear();
      showToast(`Updated search visibility for ${ids.size} tag(s).`);
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="tag-bulk-clear"]')) { state.tagSelected.clear(); renderActiveTab(); return; }
    if (e.target.closest('[data-js="tag-bulk-delete"]')) {
      const ids = new Set(state.tagSelected);
      if (!ids.size) return;
      openConfirmModal({
        title: `Delete ${ids.size} ${ids.size === 1 ? 'tag' : 'tags'}?`,
        message: 'Selected tags will be removed.',
        confirmLabel: 'Delete selected',
        danger: true,
        onConfirm: () => {
          saveTagsList(getTagsList().filter((t) => !ids.has(t.id)));
          state.tagSelected.clear();
          showToast(`Deleted ${ids.size} tag(s).`);
          renderActiveTab();
        },
      });
      return;
    }
    const delTagBtn = e.target.closest('[data-js="delete-tag"]');
    if (delTagBtn) {
      const id = delTagBtn.dataset.id;
      const target = getTagsList().find((t) => t.id === id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete tag?',
        message: `Remove "${target.name}" from tags?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveTagsList(getTagsList().filter((t) => t.id !== id));
          state.tagSelected.delete(id);
          showToast(`Deleted "${target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    // Attributes actions
    if (e.target.closest('[data-js="open-add-attribute"]')) { openAttributeModal(); return; }
    const editAttrBtn = e.target.closest('[data-js="edit-attribute"]');
    if (editAttrBtn) { openAttributeModal(editAttrBtn.dataset.id); return; }
    const delAttrBtn = e.target.closest('[data-js="delete-attribute"]');
    if (delAttrBtn) {
      const id = delAttrBtn.dataset.id;
      const target = getAttributesList().find((a) => a.id === id);
      if (!target) return;
      openConfirmModal({
        title: 'Delete attribute?',
        message: `Remove "${target.name}" and all its terms?`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveAttributesList(getAttributesList().filter((a) => a.id !== id));
          showToast(`Deleted attribute "${target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }
    const remAttrValBtn = e.target.closest('[data-js="remove-attr-value"]');
    if (remAttrValBtn) {
      const attrId = remAttrValBtn.dataset.attrId;
      const valLabel = remAttrValBtn.dataset.label;
      saveAttributesList(getAttributesList().map((a) => (a.id === attrId ? { ...a, values: (a.values || []).filter((v) => v.label !== valLabel) } : a)));
      renderActiveTab();
      return;
    }

    // Gallery actions
    const galleryFilterBtn = e.target.closest('[data-js="gallery-filter"]');
    if (galleryFilterBtn) {
      state.galleryFilter = galleryFilterBtn.dataset.filter || 'all';
      state.galleryLimit = 15;
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-reset-filters"]')) {
      state.galleryFilter = 'all';
      state.galleryMonth = 'all';
      state.galleryAssign = 'all';
      state.search = '';
      if (searchInp) searchInp.value = '';
      state.galleryLimit = 15;
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-show-more"], [data-js="gallery-load-more"]')) {
      state.galleryLimit += 15;
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-toggle-bulk"]')) {
      state.gallerySelectMode = true;
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-bulk-cancel"]')) {
      state.gallerySelectMode = false;
      state.gallerySelected.clear();
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-bulk-select-visible"]')) {
      qsa('[data-js="preview-media"]').forEach((btn) => {
        if (btn.dataset.mediaId) state.gallerySelected.add(btn.dataset.mediaId);
      });
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-bulk-clear"]')) {
      state.gallerySelected.clear();
      renderActiveTab();
      return;
    }
    if (e.target.closest('[data-js="gallery-bulk-delete"]')) {
      const ids = Array.from(state.gallerySelected);
      if (!ids.length) return;
      openConfirmModal({
        title: `Delete ${ids.length} media ${ids.length === 1 ? 'item' : 'items'}?`,
        message: 'Selected files will be removed from your Gallery.',
        confirmLabel: 'Delete selected',
        danger: true,
        onConfirm: () => {
          const idSet = new Set(ids);
          saveCustomMedia(getCustomMedia().filter((m) => !idSet.has(m.id)));
          const deleted = getDeletedMediaIds();
          saveDeletedMediaIds([...deleted, ...ids]);
          state.gallerySelected.clear();
          state.gallerySelectMode = false;
          showToast(`Deleted ${ids.length} media item(s).`);
          renderActiveTab();
        },
      });
      return;
    }
    if (e.target.closest('[data-js="open-add-media"]')) {
      openAddMediaModal();
      return;
    }
    const mediaTile = e.target.closest('[data-js="preview-media"], [data-js="gallery-open-item"]');
    if (mediaTile) {
      const mid = mediaTile.dataset.mediaId;
      if (state.gallerySelectMode) {
        if (state.gallerySelected.has(mid)) state.gallerySelected.delete(mid);
        else state.gallerySelected.add(mid);
        renderActiveTab();
      } else {
        openMediaPreviewModal(mid);
      }
      return;
    }

    if (e.target.closest('[data-js="close-media-modal"]') || e.target.closest('[data-js="close-media-preview"]')) {
      closeMediaModals();
      return;
    }
    if (e.target.closest('[data-js="close-drawer"]')) {
      closeDrawers();
      return;
    }

    // Gallery detail modal actions (copy URL & delete single media)
    const copyMediaBtn = e.target.closest('[data-js="copy-media-src"]');
    if (copyMediaBtn) {
      copyText(copyMediaBtn.dataset.src || '', 'Media URL copied to clipboard.');
      return;
    }

    const delMediaBtn = e.target.closest('[data-js="delete-media"]');
    if (delMediaBtn) {
      const mid = delMediaBtn.dataset.mediaId;
      if (!mid) return;
      openConfirmModal({
        title: 'Delete media item?',
        message: 'Remove this file from your Gallery?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          saveCustomMedia(getCustomMedia().filter((m) => m.id !== mid));
          saveDeletedMediaIds([...getDeletedMediaIds(), mid]);
          closeMediaModals();
          showToast('Media item deleted.');
          renderActiveTab();
        },
      });
      return;
    }

    // Shipping settings actions
    if (e.target.closest('[data-js="open-add-shipping"]')) {
      openAddShippingWizard();
      return;
    }
    const editShipBtn = e.target.closest('[data-js="edit-shipping-method"]');
    if (editShipBtn) {
      openAddShippingWizard(editShipBtn.dataset.id);
      return;
    }
    const toggleShipBtn = e.target.closest('[data-js="toggle-shipping-method"]');
    if (toggleShipBtn) {
      const id = toggleShipBtn.dataset.id;
      const list = getConfiguredShippingMethods();
      const next = list.map((m) => (m.id === id ? { ...m, active: m.active === false } : m));
      const updated = next.find((m) => m.id === id);
      saveSettings({ ...getSettings(), shippingMethods: next });
      if (updated) {
        const isOn = updated.active !== false;
        toggleShipBtn.classList.toggle('is-on', isOn);
        toggleShipBtn.setAttribute('aria-checked', isOn ? 'true' : 'false');
        const label = toggleShipBtn.closest('.pay-switch-wrap')?.querySelector('.pay-switch-label');
        if (label) label.textContent = isOn ? 'Active' : 'Disabled';
        showToast(`${updated.label || updated.name} ${isOn ? 'enabled' : 'disabled'}.`);
      }
      return;
    }
    const delShipBtn = e.target.closest('[data-js="delete-shipping-method"]');
    if (delShipBtn) {
      const id = delShipBtn.dataset.id;
      const list = getConfiguredShippingMethods();
      const target = list.find((m) => m.id === id);
      if (!target) return;
      openConfirmModal({
        title: `Remove "${target.label || target.name}"?`,
        message: 'This shipping method will no longer appear at checkout.',
        confirmLabel: 'Remove',
        danger: true,
        onConfirm: () => {
          saveSettings({ ...getSettings(), shippingMethods: list.filter((m) => m.id !== id) });
          showToast(`Removed "${target.label || target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    // Payment settings actions
    if (e.target.closest('[data-js="open-add-payment"]')) {
      openAddPaymentWizard();
      return;
    }
    const editPayBtn = e.target.closest('[data-js="edit-payment-method"]');
    if (editPayBtn) {
      openAddPaymentWizard(editPayBtn.dataset.id);
      return;
    }
    const togglePayBtn = e.target.closest('[data-js="toggle-payment-method"]');
    if (togglePayBtn) {
      const id = togglePayBtn.dataset.id;
      const list = getConfiguredPaymentMethods();
      const next = list.map((m) => (m.id === id ? { ...m, active: m.active === false } : m));
      const updated = next.find((m) => m.id === id);
      saveSettings({ ...getSettings(), paymentMethods: next });
      if (updated) {
        const isOn = updated.active !== false;
        togglePayBtn.classList.toggle('is-on', isOn);
        togglePayBtn.setAttribute('aria-checked', isOn ? 'true' : 'false');
        const label = togglePayBtn.closest('.pay-switch-wrap')?.querySelector('.pay-switch-label');
        if (label) label.textContent = isOn ? 'Active' : 'Disabled';
        showToast(`${updated.label || updated.name} ${isOn ? 'enabled' : 'disabled'}.`);
      }
      return;
    }
    const delPayBtn = e.target.closest('[data-js="delete-payment-method"]');
    if (delPayBtn) {
      const id = delPayBtn.dataset.id;
      const list = getConfiguredPaymentMethods();
      const target = list.find((m) => m.id === id);
      if (!target) return;
      openConfirmModal({
        title: `Remove "${target.label || target.name}"?`,
        message: 'This payment method will no longer appear at checkout.',
        confirmLabel: 'Remove',
        danger: true,
        onConfirm: () => {
          saveSettings({ ...getSettings(), paymentMethods: list.filter((m) => m.id !== id) });
          showToast(`Removed "${target.label || target.name}".`);
          renderActiveTab();
        },
      });
      return;
    }

    // Advanced settings factory reset
    if (e.target.closest('[data-js="reset-all-admin"]')) {
      openConfirmModal({
        title: 'Reset admin data to defaults?',
        message: 'This clears custom products, orders, categories, brands, tags, media, users, roles, and settings stored locally.',
        confirmLabel: 'Reset everything',
        danger: true,
        onConfirm: () => {
          Object.values(ADMIN_KEYS).forEach((k) => {
            try { localStorage.removeItem(k); } catch { /* ignore */ }
          });
          showToast('Admin data reset to defaults.');
          setTimeout(() => window.location.reload(), 300);
        },
      });
      return;
    }

    // Promotions
    if (e.target.closest('[data-js="open-new-promo"]')) { window.location.href = 'add-coupon.html'; return; } if (false) {
      openCatalogModal({
        title: 'Create promo code',
        subtitle: 'Add a discount code synced to Cart and Checkout.',
        bodyHtml: `
          <form data-js="new-promo-form" style="display:flex;flex-direction:column;gap:var(--space-3);">
            <div class="editor-grid-2">
              <div class="field">
                <label class="field__label" for="promo-code">Code</label>
                <input id="promo-code" class="field__input" type="text" name="code" required placeholder="e.g. SUMMER15" style="text-transform:uppercase;">
              </div>
              <div class="field">
                <label class="field__label" for="promo-pct">Discount (%)</label>
                <input id="promo-pct" class="field__input" type="number" name="percent" min="1" max="90" required value="10">
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="promo-desc">Description</label>
              <input id="promo-desc" class="field__input" type="text" name="description" placeholder="10% off your next order">
            </div>
            <div style="display:flex;justify-content:flex-end;gap:var(--space-2);padding-block-start:var(--space-2);border-block-start:1px solid var(--color-stone);">
              <button type="button" class="btn btn--secondary btn--sm" data-js="close-catalog-modal">Cancel</button>
              <button type="submit" class="btn btn--primary btn--sm">Save promo</button>
            </div>
          </form>
        `,
        onMount: (body) => {
          qs('[data-js="new-promo-form"]', body)?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const fd = new FormData(ev.target);
            const code = String(fd.get('code') || '').trim().toUpperCase();
            if (!code) return;
            const promos = getPromosMap();
            promos[code] = {
              type: 'percent',
              value: Math.max(1, Math.min(90, Number(fd.get('percent') || 10))),
              label: String(fd.get('description') || `${fd.get('percent')}% off`).trim(),
              active: true,
            };
            savePromosMap(promos);
            closeCatalogModal();
            showToast(`Created promo "${code}".`);
            renderActiveTab();
          });
        },
      });
      return;
    }

    const togglePromoBtn = e.target.closest('[data-js="toggle-promo"]');
    if (togglePromoBtn) {
      const code = togglePromoBtn.dataset.code;
      const promos = getPromosMap();
      if (promos[code]) {
        const row = togglePromoBtn.closest('tr');
        const pill = row?.querySelector('.status-pill');
        togglePromoBtn.disabled = true;
        if (pill) {
          pill.outerHTML = '<span class="skeleton skeleton--price" style="height:24px;width:66px;border-radius:999px;" aria-hidden="true"></span>';
        }
        setTimeout(() => {
          promos[code].active = promos[code].active === false;
          savePromosMap(promos);
          showToast(`${code} ${promos[code].active ? 'enabled' : 'paused'}.`);
          renderActiveTab();
        }, 420);
      }
      return;
    }

    const delPromoBtn = e.target.closest('[data-js="delete-promo"]');
    if (delPromoBtn) {
      const code = delPromoBtn.dataset.code;
      const promos = getPromosMap();
      if (!promos[code]) return;
      openConfirmModal({
        title: `Delete promo "${code}"?`,
        message: 'Shoppers will no longer be able to apply this code at checkout.',
        confirmLabel: 'Delete code',
        danger: true,
        onConfirm: () => {
          delete promos[code];
          savePromosMap(promos);
          showToast(`Deleted "${code}".`);
          renderActiveTab();
        },
      });
    }
  });

  const parseProductsCsv = (text) => {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else if (ch === '\r') { /* ignore */ }
        else cell += ch;
      }
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  };

  document.addEventListener('change', (e) => {
    const csvInp = e.target.closest('[data-js="import-products-input"]');
    if (csvInp && csvInp.files?.[0]) {
      const file = csvInp.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseProductsCsv(String(reader.result || '').replace(/^\uFEFF/, ''));
          if (parsed.length < 2) {
            showToast('CSV file is empty or missing data rows.');
            return;
          }
          const headers = parsed[0].map((h) => h.trim().toLowerCase());
          const col = (r, name) => {
            const idx = headers.indexOf(name.toLowerCase());
            return idx >= 0 ? String(r[idx] ?? '').trim() : '';
          };
          const list = getProductsList();
          const byId = new Map(list.map((pr, idx) => [pr.id, idx]));
          let added = 0;
          let updated = 0;

          for (let i = 1; i < parsed.length; i++) {
            const r = parsed[i];
            const name = col(r, 'name');
            const rawId = col(r, 'id');
            if (!name && !rawId) continue;
            const id = rawId || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `prod-${Date.now()}-${i}`;
            const priceVal = parseFloat(col(r, 'price'));
            const cmpVal = parseFloat(col(r, 'compareAtPrice'));
            const stockVal = Math.max(0, parseInt(col(r, 'stock'), 10) || 0);
            const category = col(r, 'category') || 'shirts';
            const tags = col(r, 'tags') ? col(r, 'tags').split(/[|,]/).map((t) => t.trim()).filter(Boolean) : [];
            const brand = col(r, 'brand');
            const status = (col(r, 'status') || 'active').toLowerCase();
            const description = col(r, 'description');

            if (byId.has(id)) {
              const existing = list[byId.get(id)];
              const next = { ...existing };
              if (name) next.name = name;
              if (category) next.category = category;
              if (!Number.isNaN(priceVal)) next.price = Math.round(priceVal * 100);
              if (col(r, 'compareAtPrice') !== '' && !Number.isNaN(cmpVal)) next.compareAtPrice = Math.round(cmpVal * 100);
              if (col(r, 'stock') !== '') next.stock = { ...(typeof existing.stock === 'object' ? existing.stock : {}), M: stockVal };
              if (tags.length) next.tags = tags;
              if (brand) next.brand = brand;
              next.active = status !== 'draft' && status !== 'paused';
              if (description) next.description = description;
              list[byId.get(id)] = next;
              updated++;
            } else {
              list.unshift({
                id,
                name: name || id,
                slug: id,
                category,
                brand,
                price: !Number.isNaN(priceVal) ? Math.round(priceVal * 100) : 0,
                compareAtPrice: !Number.isNaN(cmpVal) && cmpVal > 0 ? Math.round(cmpVal * 100) : undefined,
                stock: { S: Math.floor(stockVal / 3), M: stockVal - 2 * Math.floor(stockVal / 3), L: Math.floor(stockVal / 3) },
                sizes: ['S', 'M', 'L'],
                colors: ['Natural'],
                images: ['shirt-white-front'],
                tags,
                description,
                active: status !== 'draft' && status !== 'paused',
                rating: 4.8,
                reviewCount: 0,
              });
              byId.set(id, 0);
              added++;
            }
          }
          saveProductsList(list);
          showToast(`CSV imported: ${added} added, ${updated} updated.`);
          renderActiveTab();
        } catch (err) {
          showToast('Could not parse CSV file. Please check the format.');
          console.error(err);
        }
      };
      reader.readAsText(file);
      return;
    }
    // Shared table page size
    const pgSize = e.target.closest('[data-js="table-page-size"], [data-js="page-size-select"]');
    if (pgSize) {
      const tbl = pgSize.dataset.table;
      if (tbl) {
        state[`${tbl}PageSize`] = Number(pgSize.value || 10);
        state[`${tbl}Page`] = 1;
        renderActiveTab();
      }
      return;
    }

    // Products filters & sort
    if (e.target.matches('[data-js="filter-prod-cat"], [data-js="filter-product-cat"]')) {
      state.productCategory = e.target.value || 'all';
      state.productPage = 1;
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="filter-prod-stock"], [data-js="filter-product-stock"]')) {
      state.productStockFilter = e.target.value || 'all';
      state.productPage = 1;
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="sort-prod"]')) {
      state.productSort = e.target.value || 'newest';
      state.productSortKey = e.target.value === 'price-asc' || e.target.value === 'price-desc' ? 'price' : e.target.value === 'name' ? 'name' : 'newest';
      state.productSortDir = e.target.value === 'price-asc' || e.target.value === 'name' ? 'asc' : 'desc';
      state.productPage = 1;
      renderActiveTab();
      return;
    }

    // Products bulk checkboxes
    if (e.target.matches('[data-js="prod-select-all"]')) {
      qsa('[data-js="prod-select-row"]').forEach((cb) => {
        if (e.target.checked) state.productSelected.add(cb.value);
        else state.productSelected.delete(cb.value);
      });
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="prod-select-row"]')) {
      if (e.target.checked) state.productSelected.add(e.target.value);
      else state.productSelected.delete(e.target.value);
      renderActiveTab();
      return;
    }

    // Categories, Brands, Tags row checkboxes
    if (e.target.matches('[data-js="cat-select-row"]')) {
      if (e.target.checked) state.categorySelected.add(e.target.value);
      else state.categorySelected.delete(e.target.value);
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="brand-select-row"]')) {
      if (e.target.checked) state.brandSelected.add(e.target.value);
      else state.brandSelected.delete(e.target.value);
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="tag-select-row"]')) {
      if (e.target.checked) state.tagSelected.add(e.target.value);
      else state.tagSelected.delete(e.target.value);
      renderActiveTab();
      return;
    }

    // Gallery dropdown filters
    if (e.target.matches('[data-js="gallery-filter-month"]')) {
      state.galleryMonth = e.target.value || 'all';
      state.galleryLimit = 15;
      renderActiveTab();
      return;
    }
    if (e.target.matches('[data-js="gallery-filter-assign"]')) {
      state.galleryAssign = e.target.value || 'all';
      state.galleryLimit = 15;
      renderActiveTab();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeCatalogModal();
    closeMediaModals();
    closeDrawers();
    closeMobileNav();
  });

  renderActiveTab();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAdmin);
} else {
  initAdmin();
}

// Auto-enhance all phone inputs in Admin with intl-tel-input country code selector
if (typeof document !== 'undefined') {
  const wvEnhancePhones = () => {
    try { initPhoneInputs(document.body); } catch {}
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wvEnhancePhones, { once: true });
  } else {
    wvEnhancePhones();
  }
  const wvPhoneObs = new MutationObserver(() => {
    if (document.querySelector('input[type="tel"]:not([data-iti-bound="1"]), input#set-phone:not([data-iti-bound="1"])')) {
      wvEnhancePhones();
    }
  });
  const startPhoneObs = () => wvPhoneObs.observe(document.body, { childList: true, subtree: true });
  if (document.body) startPhoneObs();
  else document.addEventListener('DOMContentLoaded', startPhoneObs, { once: true });
}

// Admin: Email / resend styled HTML invoice to customer
if (typeof document !== 'undefined') {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-js="order-details-email-invoice"]');
    if (!btn) return;
    const orderId = new URLSearchParams(window.location.search).get('id') || '';
    if (!orderId) {
      if (typeof showToast === 'function') showToast('Order ID not found.', 'error');
      return;
    }
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    if (!csrf) {
      if (typeof showToast === 'function') showToast('Invoice email requires the Laravel backend.', 'error');
      return;
    }
    const label = btn.querySelector('span');
    const prevText = label ? label.textContent : '';
    btn.disabled = true;
    if (label) label.textContent = 'Sending...';
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(orderId)}/invoice`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-CSRF-TOKEN': csrf,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (typeof showToast === 'function') showToast(data.error || data.message || 'Could not send invoice email.', 'error');
        return;
      }
      if (typeof showToast === 'function') showToast(data.message || 'Invoice emailed to customer.');
    } catch {
      if (typeof showToast === 'function') showToast('Network error while sending invoice email.', 'error');
    } finally {
      btn.disabled = false;
      if (label) label.textContent = prevText || 'Email invoice';
    }
  });
}

function mountVisualSizeGuideBuilder(container, initial = {}, { prefix = 'sg' } = {}) {
  if (!container) return { getData: () => ({ title: '', note: '', imageUrl: '', columns: [], rows: [] }) };
  let columns = Array.isArray(initial.columns) ? [...initial.columns] : [];
  let rows = Array.isArray(initial.rows) ? initial.rows.map((r) => (Array.isArray(r) ? [...r] : [])) : [];

  const presets = {
    tops: {
      columns: ['Size', 'Chest', 'Length', 'Shoulder'],
      rows: [
        ['S', '38"', '27"', '17.5"'],
        ['M', '40"', '28"', '18.5"'],
        ['L', '42"', '29"', '19.5"'],
        ['XL', '44"', '30"', '20.5"'],
      ],
    },
    bottoms: {
      columns: ['Size', 'Waist', 'Hip', 'Inseam'],
      rows: [
        ['S', '29-31"', '38-40"', '30"'],
        ['M', '32-34"', '41-43"', '31"'],
        ['L', '35-37"', '44-46"', '32"'],
        ['XL', '38-40"', '47-49"', '32"'],
      ],
    },
    shoes: {
      columns: ['EU', 'UK', 'US', 'CM'],
      rows: [
        ['40', '6', '7', '25.0'],
        ['41', '7', '8', '25.8'],
        ['42', '8', '9', '26.7'],
        ['43', '9', '10', '27.5'],
      ],
    },
  };

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <span class="field__label" style="margin:0;">Size chart table</span>
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
          <button type="button" class="btn btn--secondary btn--sm" data-js="sgb-preset" data-preset="tops">Shirts preset</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="sgb-preset" data-preset="bottoms">Trousers preset</button>
          <button type="button" class="btn btn--secondary btn--sm" data-js="sgb-preset" data-preset="shoes">Shoes preset</button>
          <button type="button" class="btn btn--ghost btn--sm" data-js="sgb-clear">Clear</button>
        </div>
      </div>
      <div style="overflow-x:auto;border:1px solid var(--color-stone);border-radius:14px;background:var(--color-paper);padding:10px;">
        <div data-js="sgb-grid"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn--secondary btn--sm" data-js="sgb-add-row">+ Add row</button>
        <button type="button" class="btn btn--secondary btn--sm" data-js="sgb-add-col">+ Add column</button>
      </div>
      <input type="hidden" name="${prefix}Columns" data-js="sgb-hidden-cols">
      <input type="hidden" name="${prefix}Rows" data-js="sgb-hidden-rows">
    </div>
  `;

  const gridEl = container.querySelector('[data-js="sgb-grid"]');
  const hiddenCols = container.querySelector('[data-js="sgb-hidden-cols"]');
  const hiddenRows = container.querySelector('[data-js="sgb-hidden-rows"]');

  const syncHidden = () => {
    if (hiddenCols) hiddenCols.value = columns.map((c) => String(c || '').trim()).filter(Boolean).join(', ');
    if (hiddenRows) {
      hiddenRows.value = rows
        .map((r) => r.map((v) => String(v || '').trim()).join(', '))
        .filter((line) => line.replace(/,/g, '').trim() !== '')
        .join('\n');
    }
  };

  const render = () => {
    if (!columns.length && !rows.length) {
      gridEl.innerHTML = '<div style="text-align:center;padding:18px 12px;font-size:var(--text-xs);color:var(--color-muted);">No table rows yet. Click a preset above or <strong>+ Add row</strong> to start.</div>';
      syncHidden();
      return;
    }
    const colCount = Math.max(columns.length, ...rows.map((r) => r.length), 1);
    while (columns.length < colCount) columns.push(`Col ${columns.length + 1}`);
    rows = rows.map((r) => {
      const copy = [...r];
      while (copy.length < colCount) copy.push('');
      return copy.slice(0, colCount);
    });

    gridEl.innerHTML = `
      <table style="width:100%;border-collapse:separate;border-spacing:6px;">
        <thead>
          <tr>
            ${columns.map((c, ci) => `
              <th style="min-width:96px;">
                <div style="display:flex;align-items:center;gap:4px;">
                  <input type="text" class="field__input" data-js="sgb-col" data-ci="${ci}" value="${escapeHtml(c)}" placeholder="Header" style="height:34px;font-size:var(--text-xs);font-weight:600;padding:0 8px;">
                  ${columns.length > 1 ? `<button type="button" data-js="sgb-del-col" data-ci="${ci}" title="Remove column" style="border:0;background:transparent;color:var(--color-muted);cursor:pointer;font-size:15px;padding:2px;">&times;</button>` : ''}
                </div>
              </th>
            `).join('')}
            <th style="width:32px;"></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, ri) => `
            <tr>
              ${r.map((val, ci) => `
                <td>
                  <input type="text" class="field__input" data-js="sgb-cell" data-ri="${ri}" data-ci="${ci}" value="${escapeHtml(val)}" placeholder="—" style="height:34px;font-size:var(--text-xs);padding:0 8px;background:var(--color-surface);">
                </td>
              `).join('')}
              <td style="text-align:center;">
                <button type="button" data-js="sgb-del-row" data-ri="${ri}" title="Remove row" style="border:0;background:transparent;color:var(--color-error);cursor:pointer;font-size:16px;padding:2px;">&times;</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    gridEl.querySelectorAll('[data-js="sgb-col"]').forEach((inp) => {
      inp.addEventListener('input', () => {
        columns[Number(inp.dataset.ci)] = inp.value;
        syncHidden();
      });
    });
    gridEl.querySelectorAll('[data-js="sgb-cell"]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const ri = Number(inp.dataset.ri);
        const ci = Number(inp.dataset.ci);
        if (!rows[ri]) rows[ri] = [];
        rows[ri][ci] = inp.value;
        syncHidden();
      });
    });
    gridEl.querySelectorAll('[data-js="sgb-del-row"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rows.splice(Number(btn.dataset.ri), 1);
        render();
      });
    });
    gridEl.querySelectorAll('[data-js="sgb-del-col"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.ci);
        columns.splice(ci, 1);
        rows = rows.map((r) => r.filter((_, idx) => idx !== ci));
        render();
      });
    });

    syncHidden();
  };

  container.querySelectorAll('[data-js="sgb-preset"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = presets[btn.dataset.preset];
      if (!p) return;
      columns = [...p.columns];
      rows = p.rows.map((r) => [...r]);
      render();
    });
  });
  container.querySelector('[data-js="sgb-clear"]')?.addEventListener('click', () => {
    columns = [];
    rows = [];
    render();
  });
  container.querySelector('[data-js="sgb-add-row"]')?.addEventListener('click', () => {
    if (!columns.length) columns = ['Size', 'Chest', 'Length'];
    rows.push(columns.map(() => ''));
    render();
  });
  container.querySelector('[data-js="sgb-add-col"]')?.addEventListener('click', () => {
    columns.push(`Col ${columns.length + 1}`);
    rows = rows.map((r) => [...r, '']);
    render();
  });

  render();
  const clear = () => { columns = []; rows = []; render(); };
  return { syncHidden, clear };
}

function bindGalleryImageField(input, previewEl, pickBtn, clearBtn, title = 'Choose image') {
  if (!input || !pickBtn) return;
  const paint = (url) => {
    const clean = String(url || '').trim();
    if (clearBtn) clearBtn.hidden = !clean;
    if (previewEl) {
      previewEl.innerHTML = clean
        ? `<img src="${escapeHtml(clean)}" alt="Preview" style="width:100%;height:100%;object-fit:cover;">`
        : iconSvg('image', 'icon--sm');
    }
  };
  pickBtn.addEventListener('click', () => {
    openProductMediaPicker({
      mode: 'single',
      allowVideo: false,
      title,
      selected: input.value ? [input.value] : [],
      onConfirm: (items) => {
        const picked = Array.isArray(items) ? items[0] : items;
        const url = picked?.mediaUrl || picked?.src || picked?.value || (typeof picked === 'string' ? picked : '');
        if (!url) return;
        input.value = url;
        paint(url);
      },
    });
  });
  clearBtn?.addEventListener('click', () => {
    input.value = '';
    paint('');
  });
}

function bindSizeGuideModeSwitch(root, { prefix = 'sg', initialImage = '', builder = null, imgInput = null, imgPreview = null, imgClear = null }) {
  const btns = Array.from(root.querySelectorAll(`[data-js="${prefix}-mode-btn"]`));
  const tableWrap = root.querySelector(`[data-js="${prefix}-table-wrap"]`);
  const imageWrap = root.querySelector(`[data-js="${prefix}-image-wrap"]`);
  if (!btns.length || !tableWrap || !imageWrap) return;

  const setMode = (mode, shouldReset = false) => {
    const isImage = mode === 'image';
    btns.forEach((b) => {
      const active = b.dataset.mode === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    tableWrap.hidden = isImage;
    tableWrap.style.display = isImage ? 'none' : 'flex';
    imageWrap.hidden = !isImage;
    imageWrap.style.display = isImage ? 'block' : 'none';

    if (shouldReset) {
      if (isImage) {
        builder?.clear?.();
        const noteInp = tableWrap.querySelector('input[type="text"]');
        if (noteInp) noteInp.value = '';
      } else {
        if (imgInput) imgInput.value = '';
        if (imgClear) imgClear.hidden = true;
        if (imgPreview) imgPreview.innerHTML = iconSvg('image', 'icon--sm');
      }
    }
  };

  btns.forEach((b) => {
    b.addEventListener('click', () => {
      const next = b.dataset.mode;
      const alreadyActive = b.classList.contains('is-active');
      if (!alreadyActive) setMode(next, true);
    });
  });

  setMode(initialImage ? 'image' : 'table', false);
}

// Save Global shipping defaults (including freeShippingBarEnabled toggle)
if (typeof document !== 'undefined') {
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-js="settings-section-form"][data-section="shipping"]');
    if (!form) return;
    e.preventDefault();
    const fd = new FormData(form);
    const cur = getSettings();
    const next = {
      ...cur,
      freeShippingCents: Math.max(0, Math.round((parseFloat(fd.get('freeShippingDollars')) || 0) * 100)),
      shipping: {
        ...(cur.shipping || {}),
        trackingPrefix: String(fd.get('trackingPrefix') || 'WV-').trim(),
        defaultCountry: String(fd.get('defaultCountry') || 'Bangladesh').trim(),
        freeShippingBarEnabled: Boolean(fd.get('freeShippingBarEnabled')),
        pdpDeliveryBoxEnabled: Boolean(fd.get('pdpDeliveryBoxEnabled')),
        pdpDeliveryHtml: String(fd.get('pdpDeliveryHtml') ?? '').trim(),
      },
    };
    saveSettings(next);
    showToast('Shipping defaults saved.');
  });
}
