/**
 * Wovenly — Reusable UI helpers: formatting, icons, toast, drawers, modals, tabs, accordions, product card.
 * All dynamic text is escaped before DOM insertion to prevent injection.
 */

import { ADMIN_KEYS, CURRENCY } from './config.js';

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD — US Dollar ($)' },
  { code: 'BDT', symbol: '৳', locale: 'en-BD', label: 'BDT — Bangladeshi Taka (৳)' },
  { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'EUR — Euro (€)' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP — British Pound (£)' },
  { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'INR — Indian Rupee (₹)' },
  { code: 'CAD', symbol: 'CA$', locale: 'en-CA', label: 'CAD — Canadian Dollar (CA$)' },
  { code: 'AUD', symbol: 'A$', locale: 'en-AU', label: 'AUD — Australian Dollar (A$)' },
  { code: 'AED', symbol: 'AED', locale: 'en-AE', label: 'AED — UAE Dirham (AED)' },
  { code: 'SAR', symbol: 'SAR', locale: 'en-SA', label: 'SAR — Saudi Riyal (SAR)' },
  { code: 'JPY', symbol: '¥', locale: 'ja-JP', label: 'JPY — Japanese Yen (¥)' },
];

function getActiveCurrency() {
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(ADMIN_KEYS.SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.currency?.code) {
          const match = SUPPORTED_CURRENCIES.find((c) => c.code === parsed.currency.code);
          return {
            code: parsed.currency.code,
            symbol: parsed.currency.symbol || match?.symbol || parsed.currency.code,
            locale: parsed.currency.locale || match?.locale || 'en-US',
            position: parsed.currency.position || 'left',
            thousandSep: parsed.currency.thousandSep ?? ',',
            decimalSep: parsed.currency.decimalSep ?? '.',
            decimals: Number.isInteger(parsed.currency.decimals) ? parsed.currency.decimals : 2,
          };
        }
      }
    }
  } catch {}
  return {
    code: CURRENCY.code,
    symbol: SUPPORTED_CURRENCIES.find((c) => c.code === CURRENCY.code)?.symbol || '$',
    locale: CURRENCY.locale,
    position: 'left',
    thousandSep: ',',
    decimalSep: '.',
    decimals: 2,
  };
}

export function formatMoneyCustom(amount, opts = {}) {
  const decimals = Math.max(0, Math.min(4, Number.isInteger(opts.decimals) ? opts.decimals : 2));
  const thousandSep = opts.thousandSep ?? ',';
  const decimalSep = opts.decimalSep ?? '.';
  const symbol = opts.symbol || '$';
  const position = opts.position || 'left';
  const num = Number(amount) || 0;
  const neg = num < 0;
  const fixed = Math.abs(num).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
  const core = decPart !== undefined ? `${formattedInt}${decimalSep}${decPart}` : formattedInt;
  let out;
  if (position === 'right') out = `${core}${symbol}`;
  else if (position === 'left_space') out = `${symbol} ${core}`;
  else if (position === 'right_space') out = `${core} ${symbol}`;
  else out = `${symbol}${core}`;
  return neg ? `-${out}` : out;
}

export function formatPrice(cents) {
  return formatMoneyCustom((cents || 0) / 100, getActiveCurrency());
}

/**
 * Respects product.saleSchedule ({ from, to }) / saleFrom / saleTo date+time.
 * Returns { price, comparePrice, savings, onSale } for the current moment.
 */
export function resolveSalePrice(product) {
  const rawPrice = Number(product?.price || 0);
  const rawCompare = product?.comparePrice ? Number(product.comparePrice) : 0;
  if (!(rawCompare > rawPrice)) {
    return { price: rawPrice, comparePrice: null, savings: 0, onSale: false };
  }
  const fromStr = String(product?.saleSchedule?.from || product?.saleFrom || '').trim();
  const toStr = String(product?.saleSchedule?.to || product?.saleTo || '').trim();
  const now = Date.now();
  if (fromStr) {
    const start = new Date(fromStr.length === 10 ? `${fromStr}T00:00:00` : fromStr).getTime();
    if (!Number.isNaN(start) && now < start) {
      return { price: rawCompare, comparePrice: null, savings: 0, onSale: false };
    }
  }
  if (toStr) {
    const end = new Date(toStr.length === 10 ? `${toStr}T23:59:59` : toStr).getTime();
    if (!Number.isNaN(end) && now > end) {
      return { price: rawCompare, comparePrice: null, savings: 0, onSale: false };
    }
  }
  return { price: rawPrice, comparePrice: rawCompare, savings: rawCompare - rawPrice, onSale: true };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function debounce(fn, wait = 150) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function getSpriteBase() {
  return /\/admin(\/|$)/.test(window.location.pathname) || document.body?.dataset?.adminPage ? '../' : '';
}

export function iconSvg(name, extraClass = '') {
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="${getSpriteBase()}assets/icons/sprite.svg#${escapeHtml(name)}"></use></svg>`;
}

export function announce(message) {
  let region = qs('[data-js="live-region"]');
  if (!region) {
    region = document.createElement('div');
    region.className = 'visually-hidden';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.dataset.js = 'live-region';
    document.body.appendChild(region);
  }
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}

/* Toast notifications (max 2 visible, 4s auto-dismiss) */
function getToastRegion() {
  let region = qs('[data-js="toast-region"]');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.dataset.js = 'toast-region';
    document.body.appendChild(region);
  }
  return region;
}

export function showToast(message, { actionLabel, onAction } = {}) {
  const region = getToastRegion();
  while (region.children.length >= 2) {
    region.firstElementChild.remove();
  }

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast__action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      onAction();
      toast.remove();
    });
    toast.appendChild(btn);
  }

  region.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

/* Overlay focus trap, scroll lock & background inert */
let activeOverlay = null;
let returnFocusEl = null;
let keydownHandler = null;

function getFocusable(container) {
  return qsa(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    container
  ).filter((el) => el.offsetParent !== null);
}

function setBackgroundInert(isInert) {
  const targets = [qs('#site-header'), qs('#main'), qs('#site-footer')];
  for (const el of targets) {
    if (!el) continue;
    if (isInert && activeOverlay && el.contains(activeOverlay)) continue;
    el.inert = isInert;
  }
}

export function lockScroll(locked) {
  document.body.classList.toggle('is-scroll-locked', locked);
}

export function openOverlay(overlayEl, triggerEl) {
  if (!overlayEl) return;
  if (activeOverlay && activeOverlay !== overlayEl) {
    closeOverlay(false);
  }

  const backdrop = qs('[data-js="backdrop"]');
  activeOverlay = overlayEl;
  returnFocusEl = triggerEl || document.activeElement;

  overlayEl.classList.add('is-open');
  overlayEl.setAttribute('aria-hidden', 'false');
  if (backdrop) backdrop.classList.add('is-open');
  lockScroll(true);
  setBackgroundInert(true);

  const focusables = getFocusable(overlayEl);
  if (focusables[0]) {
    requestAnimationFrame(() => focusables[0].focus());
  }

  keydownHandler = (e) => {
    if (e.key === 'Escape') {
      if (overlayEl.dataset.closeOnly !== 'true') {
        closeOverlay(true);
      }
      return;
    }
    if (e.key !== 'Tab') return;
    const list = getFocusable(overlayEl);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', keydownHandler);
}

export function closeOverlay(restoreFocus = true) {
  if (!activeOverlay) return;
  const backdrop = qs('[data-js="backdrop"]');
  activeOverlay.classList.remove('is-open');
  activeOverlay.setAttribute('aria-hidden', 'true');
  if (backdrop) backdrop.classList.remove('is-open');

  lockScroll(false);
  setBackgroundInert(false);

  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler);
    keydownHandler = null;
  }

  const target = returnFocusEl;
  activeOverlay = null;
  returnFocusEl = null;
  if (restoreFocus && target && typeof target.focus === 'function') {
    target.focus();
  }
}

/* Accordions */
export function initAccordions(root = document) {
  qsa('[data-js="accordion-trigger"]', root).forEach((trigger) => {
    if (trigger.dataset.accordionBound) return;
    trigger.dataset.accordionBound = '1';
    trigger.addEventListener('click', () => {
      const panelId = trigger.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (!panel) return;
      const expanded = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', String(!expanded));
      panel.classList.toggle('is-open', !expanded);
    });
  });
}

/* Tabs with sliding underline & keyboard navigation */
export function initTabs(tablistEl, onChange) {
  if (!tablistEl) return;
  const tabs = qsa('[role="tab"]', tablistEl);
  const indicator = qs('[data-js="tab-indicator"]', tablistEl);

  function positionIndicator(tab) {
    if (!indicator || !tab) return;
    indicator.style.width = `${tab.offsetWidth}px`;
    indicator.style.transform = `translateX(${tab.offsetLeft}px)`;
  }

  function activate(tab, shouldNotify = true) {
    tabs.forEach((t) => {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
    });
    positionIndicator(tab);
    if (shouldNotify && typeof onChange === 'function') {
      onChange(tab.dataset.tabValue, tab);
    }
  }

  tablistEl.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    activate(tab, true);
  });

  tablistEl.addEventListener('keydown', (e) => {
    const currentIdx = tabs.indexOf(document.activeElement);
    if (currentIdx === -1) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabs.length;
    if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') nextIdx = 0;
    if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      tabs[nextIdx].focus();
      activate(tabs[nextIdx], true);
    }
  });

  const active = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
  if (active) {
    requestAnimationFrame(() => positionIndicator(active));
    window.addEventListener('resize', debounce(() => {
      const current = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
      positionIndicator(current);
    }, 100));
  }
}

/* Rating markup */
export function renderRating(rating, count) {
  const rounded = Math.round(rating);
  let stars = '';
  for (let i = 1; i <= 5; i += 1) {
    stars += i <= rounded
      ? iconSvg('star-filled', 'icon--sm')
      : iconSvg('star', 'icon--sm rating__star--empty');
  }
  const label = `Rated ${rating} out of 5 from ${count} reviews`;
  return `
    <div class="rating" aria-label="${escapeHtml(label)}">
      <span class="rating__stars" aria-hidden="true">${stars}</span>
      <span class="rating__text">${escapeHtml(rating.toFixed(1))} (${escapeHtml(count)})</span>
    </div>
  `;
}

/* Shared product card renderer */
function getLowestStock(stock = {}) {
  const vals = Object.values(stock).filter((v) => typeof v === 'number');
  return vals.length ? Math.min(...vals) : 10;
}

export function renderProductCard(product, { wishlisted = false } = {}) {
  const [front, alt] = product.images;
  const _pricing = resolveSalePrice(product);
  const discountPct = _pricing.comparePrice
    ? Math.round(((_pricing.comparePrice - _pricing.price) / _pricing.comparePrice) * 100)
    : 0;
  const lowStock = getLowestStock(product.stock) <= 3;

  const badges = [];
  if (discountPct > 0) {
    badges.push(`<span class="badge badge--sale">Sale &minus;${discountPct}%</span>`);
  } else if (product.tags.includes('new')) {
    badges.push('<span class="badge badge--new">New</span>');
  } else if (lowStock) {
    badges.push('<span class="badge badge--low">Low stock</span>');
  }

  const defaultColor = product.colors[0] || { key: 'default', name: 'Default' };
  const defaultSize = product.sizes.includes('M') ? 'M' : product.sizes[0];

  const visibleSwatches = product.colors.slice(0, 5);
  const extraColors = product.colors.length - visibleSwatches.length;

  const swatchesHtml = visibleSwatches
    .map(
      (c, i) => `
        <button
          type="button"
          class="product-card__swatch ${i === 0 ? 'is-selected' : ''}"
          data-js="card-color"
          data-color-key="${escapeHtml(c.key)}"
          data-color-name="${escapeHtml(c.name)}"
          aria-pressed="${i === 0 ? 'true' : 'false'}"
          aria-label="Select color ${escapeHtml(c.name)}"
          title="${escapeHtml(c.name)}"
        >
          <span class="swatch" style="--swatch-color:${escapeHtml(c.hex)}" aria-hidden="true"></span>
        </button>
      `
    )
    .join('');

  const sizesHtml = product.sizes
    .map(
      (s) => `
        <button
          type="button"
          class="product-card__size ${s === defaultSize ? 'is-selected' : ''}"
          data-js="card-size"
          data-size="${escapeHtml(s)}"
          aria-pressed="${s === defaultSize ? 'true' : 'false'}"
          aria-label="Select size ${escapeHtml(s)}"
        >${escapeHtml(s)}</button>
      `
    )
    .join('');

  const isDirect = (ref) => /^(https?:|data:|blob:|\/|assets\/)/i.test(String(ref || ''));
  const cardImgSrc = (ref, size) => (isDirect(ref) ? String(ref) : `assets/img/products/${escapeHtml(ref)}-${size}.webp`);
  const altImgHtml = alt
    ? `<img class="product-card__img product-card__img--alt" src="${cardImgSrc(alt, 480)}" ${isDirect(alt) ? '' : `srcset="assets/img/products/${escapeHtml(alt)}-480.webp 480w, assets/img/products/${escapeHtml(alt)}-800.webp 800w" sizes="(min-width:1024px) 24vw, (min-width:768px) 32vw, 48vw"`} alt="" width="480" height="600" loading="lazy" decoding="async">`
    : '';

  return `
    <article
      class="product-card"
      data-product-id="${escapeHtml(product.id)}"
      data-selected-color="${escapeHtml(defaultColor.key)}"
      data-selected-size="${escapeHtml(defaultSize)}"
    >
      <div class="product-card__media">
        <img
          class="product-card__img"
          src="${cardImgSrc(front, 480)}"
          ${isDirect(front) ? '' : `srcset="assets/img/products/${escapeHtml(front)}-480.webp 480w, assets/img/products/${escapeHtml(front)}-800.webp 800w" sizes="(min-width:1024px) 24vw, (min-width:768px) 32vw, 48vw"`}
          alt="${escapeHtml(product.alt)}"
          width="480"
          height="600"
          loading="lazy"
          decoding="async"
        >
        ${altImgHtml}
        ${badges.length ? `<div class="product-card__badges">${badges.join('')}</div>` : ''}
        <div class="product-card__actions">
          <button
            type="button"
            class="product-card__wish"
            data-js="toggle-wishlist"
            data-product-id="${escapeHtml(product.id)}"
            aria-pressed="${String(wishlisted)}"
            aria-label="${wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}: ${escapeHtml(product.name)}"
          >
            ${iconSvg(wishlisted ? 'heart-filled' : 'heart')}
          </button>
          <button
            type="button"
            class="product-card__qv-btn"
            data-js="open-quick-view"
            data-product-id="${escapeHtml(product.id)}"
            aria-label="Quick view ${escapeHtml(product.name)}"
          >
            ${iconSvg('eye', 'icon--sm')}
          </button>
        </div>
        <button
          type="button"
          class="product-card__quick-add"
          data-js="quick-add"
          data-product-id="${escapeHtml(product.id)}"
          aria-label="Quick add ${escapeHtml(product.name)} to bag"
        >
          ${iconSvg('plus', 'icon--sm')}
          <span class="product-card__quick-label">Add to bag</span>
        </button>
      </div>
      <div class="product-card__body">
        <h3 class="product-card__title">
          <a class="product-card__link" href="product.html?id=${encodeURIComponent(product.id)}">${escapeHtml(product.name)}</a>
        </h3>
        <div class="price">
          <span class="price__current">${escapeHtml(formatPrice(_pricing.price))}</span>
          ${_pricing.comparePrice ? `<span class="price__old">${escapeHtml(formatPrice(_pricing.comparePrice))}</span>` : ''}
        </div>
        <div class="product-card__swatches" role="group" aria-label="Colors for ${escapeHtml(product.name)}">
          ${swatchesHtml}
          ${extraColors > 0 ? `<span class="product-card__more-colors">+${extraColors}</span>` : ''}
        </div>
        <div class="product-card__sizes" role="group" aria-label="Sizes for ${escapeHtml(product.name)}">
          ${sizesHtml}
        </div>
      </div>
    </article>
  `;
}

export function renderProductSkeletons(count = 4) {
  return Array.from({ length: count })
    .map(
      () => `
        <div class="product-card" aria-hidden="true">
          <div class="skeleton skeleton--media"></div>
          <div class="product-card__body">
            <div class="skeleton skeleton--line"></div>
            <div class="skeleton skeleton--short"></div>
          </div>
        </div>
      `
    )
    .join('');
}

/**
 * Progressive lazy-image helper: guarantees every lazy image has decoding="async"
 * and supports optional [data-lazy-src] upgrades without ever hiding images at opacity 0.
 */
export function hydrateLazyImages(root = document) {
  qsa('img[loading="lazy"]', root).forEach((img) => {
    if (!img.hasAttribute('decoding')) img.setAttribute('decoding', 'async');
  });
}

export function loadDeferredMedia(root) {
  if (!root) return;
  qsa('img[data-lazy-src]', root).forEach((img) => {
    if (img.dataset.lazySrcset) {
      img.srcset = img.dataset.lazySrcset;
      delete img.dataset.lazySrcset;
    }
    img.src = img.dataset.lazySrc;
    delete img.dataset.lazySrc;
  });
}

export function initLazyMedia() {
  hydrateLazyImages(document);
}
