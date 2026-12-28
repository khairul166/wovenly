/**
 * Wovenly — Bag page controller (cart.html).
 * Renders bag items, smooth free-shipping meter, save-for-later, promo codes (WELCOME10/LINEN15),
 * and an animated recalculation state on Order summary whenever quantity or promo changes.
 */

import { buildMessengerOrderUrl, buildWhatsAppOrderUrl, getSocialChannels } from '../channels.js';
import { PROMO_CODES } from '../config.js';
import { PRODUCTS, getProduct } from '../data/products.js';
import { flyToWishlist } from '../animations.js';
import {
  cartCount,
  cartLineKey,
  cartTotals,
  getCart,
  isWished,
  removeFromCart,
  toggleWishlist,
  updateQty,
} from '../store.js';
import { announce, escapeHtml, formatPrice, iconSvg, qs, renderProductCard, showToast } from '../ui.js';

let appliedPromo = (() => {
  try {
    const raw = window.localStorage.getItem('wv:promo');
    const code = raw ? String(JSON.parse(raw) || '').trim().toUpperCase() : '';
    return code && PROMO_CODES[code] ? code : '';
  } catch {
    return '';
  }
})();

function saveAppliedPromo(code) {
  appliedPromo = code;
  try { window.localStorage.setItem('wv:promo', JSON.stringify(code || '')); } catch {}
}
let summaryTimer = null;

function renderShippingText(totals) {
  return totals.remainingForFreeShipping > 0
    ? `You're ${formatPrice(totals.remainingForFreeShipping)} away from free standard shipping.`
    : 'You unlocked free standard shipping.';
}

function renderCartItemMarkup(item) {
  const p = getProduct(item.productId);
  if (!p) return '';
  const colorObj = p.colors.find((c) => c.key === item.color);
  const colorName = colorObj ? colorObj.name : item.color;
  const colorHex = colorObj?.hex || '';
  const key = cartLineKey(item);
  return `
    <li class="cart-row-slot" data-cart-slot="${escapeHtml(key)}">
      <div class="cart-row-slot__inner">
        <div class="cart-row">
          <img class="cart-row__thumb" src="assets/img/products/${escapeHtml(p.images[0])}-480.webp" alt="${escapeHtml(p.alt)}" width="112" height="140" loading="lazy" decoding="async">
          <div class="cart-row__body">
            <div class="cart-row__top">
              <div class="cart-row__details">
                <a class="cart-row__title" href="product.html?id=${encodeURIComponent(p.id)}">${escapeHtml(p.name)}</a>
                ${(() => {
                  let colorLabel = 'Color';
                  let sizeLabel = 'Size';
                  try {
                    const rawAttrs = window.localStorage.getItem('wv:admin:attributes');
                    if (rawAttrs) {
                      const attrs = JSON.parse(rawAttrs);
                      if (Array.isArray(attrs)) {
                        const cAttr = attrs.find((a) => (a.slug || a.id) === 'color' || a.type === 'swatch');
                        const sAttr = attrs.find((a) => (a.slug || a.id) === 'size');
                        if (cAttr?.name) colorLabel = cAttr.name;
                        if (sAttr?.name) sizeLabel = sAttr.name;
                      }
                    }
                  } catch {}
                  return `
                    <p class="cart-row__meta">${escapeHtml(sizeLabel)}: ${escapeHtml(item.size)}</p>
                    <p class="cart-row__meta cart-row__color">
                      <span>${escapeHtml(colorLabel)}:</span>
                      ${colorHex ? `<span class="swatch cart-row__swatch" title="${escapeHtml(colorName)}" style="--swatch-color:${escapeHtml(colorHex)}" aria-label="${escapeHtml(colorName)}"></span>` : `<span>${escapeHtml(colorName)}</span>`}
                    </p>
                  `;
                })()}
                <p class="cart-row__unit">Unit Price: ${escapeHtml(formatPrice(p.price))}</p>
              </div>
              <div class="cart-row__pricing">
                <span class="cart-row__total">Total: <strong>${escapeHtml(formatPrice(p.price * item.qty))}</strong></span>
              </div>
            </div>
            <div class="cart-row__bottom">
              <div class="qty-stepper" aria-label="Quantity for ${escapeHtml(p.name)}">
                <button type="button" class="qty-stepper__btn" data-js="cart-dec" data-key="${escapeHtml(key)}" data-qty="${item.qty}" aria-label="Decrease quantity">${iconSvg('minus', 'icon--sm')}</button>
                <span class="qty-stepper__value">${item.qty}</span>
                <button type="button" class="qty-stepper__btn" data-js="cart-inc" data-key="${escapeHtml(key)}" data-qty="${item.qty}" aria-label="Increase quantity">${iconSvg('plus', 'icon--sm')}</button>
              </div>
              <div class="cart-row__actions">
                <button type="button" class="btn btn--ghost btn--sm" data-js="save-later" data-key="${escapeHtml(key)}" data-product-id="${escapeHtml(p.id)}">Save for later</button>
                <button type="button" class="btn btn--ghost btn--sm" data-js="cart-remove" data-key="${escapeHtml(key)}">Remove</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  `;
}

function renderSummaryRowsMarkup(totals, { loading = false } = {}) {
  const valCls = 'summary-card__value';
  const skelSm = '<span class="skeleton skeleton--price" aria-hidden="true"></span>';
  const skelLg = '<span class="skeleton skeleton--price skeleton--price-lg" aria-hidden="true"></span>';

  return `
    <div class="summary-card__row">
      <span class="text-muted">Subtotal</span>
      <span class="${valCls}">${loading ? skelSm : escapeHtml(formatPrice(totals.subtotal))}</span>
    </div>
    ${
      totals.discount > 0
        ? `<div class="summary-card__row">
            <span class="text-muted" style="display:inline-flex;align-items:center;gap:6px;">
              <span>Discount (${escapeHtml(appliedPromo || (totals.appliedRules?.[0]?.title || 'Auto'))})</span>
              ${appliedPromo ? `<button type="button" data-js="cart-remove-promo" aria-label="Remove coupon ${escapeHtml(appliedPromo)}" title="Remove coupon" style="border:0;background:var(--color-stone);color:var(--color-ink);width:18px;height:18px;border-radius:999px;display:inline-grid;place-items:center;font-size:12px;line-height:1;cursor:pointer;padding:0;">&times;</button>` : ''}
            </span>
            <span class="${valCls}">${loading ? skelSm : `&minus;${escapeHtml(formatPrice(totals.discount))}`}</span>
          </div>`
        : ''
    }
    <div class="summary-card__row">
      <span class="text-muted">Estimated shipping</span>
      <span class="${valCls}">${loading ? skelSm : totals.shipping === 0 ? 'Free' : escapeHtml(formatPrice(totals.shipping))}</span>
    </div>
    <div class="summary-card__row">
      <span class="text-muted">Estimated tax</span>
      <span class="${valCls}">${loading ? skelSm : escapeHtml(formatPrice(totals.tax))}</span>
    </div>
    <div class="summary-card__row summary-card__row--total">
      <span>Total</span>
      <span class="${valCls}">${loading ? skelLg : escapeHtml(formatPrice(totals.total))}</span>
    </div>
  `;
}

function updateOrderSummary({ animate = false, preserveError = false } = {}) {
  const card = qs('[data-js="cart-summary-card"]');
  const rowsEl = qs('[data-js="cart-summary-rows"]');
  const checkoutBtn = qs('[data-js="cart-checkout-btn"]');
  const promoFeedback = qs('[data-js="promo-feedback"]');
  if (!card || !rowsEl) return;

  const totals = cartTotals({ promo: appliedPromo });
  if (checkoutBtn) {
    checkoutBtn.href = `checkout.html${appliedPromo ? `?promo=${encodeURIComponent(appliedPromo)}` : ''}`;
  }
  if (promoFeedback && !preserveError) {
    promoFeedback.classList.remove('promo-feedback--error');
    promoFeedback.textContent =
      appliedPromo && PROMO_CODES[appliedPromo] ? `${PROMO_CODES[appliedPromo].label} applied.` : '';
  }

  clearTimeout(summaryTimer);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate || reduced) {
    card.classList.remove('is-updating');
    card.removeAttribute('aria-busy');
    rowsEl.innerHTML = renderSummaryRowsMarkup(totals);
    return;
  }

  // Show shimmer skeleton & updating indicator while recalculating totals
  card.classList.add('is-updating');
  card.setAttribute('aria-busy', 'true');
  rowsEl.innerHTML = renderSummaryRowsMarkup(totals, { loading: true });

  summaryTimer = setTimeout(() => {
    const freshTotals = cartTotals({ promo: appliedPromo });
    card.classList.remove('is-updating');
    card.removeAttribute('aria-busy');
    rowsEl.innerHTML = renderSummaryRowsMarkup(freshTotals);
    announce(`Order summary updated. New total ${formatPrice(freshTotals.total)}.`);
  }, 420);
}

function renderCrossSellsSection(cartItems) {
  const inBag = new Set(cartItems.map((it) => it.productId));
  const crossIds = [];
  for (const it of cartItems) {
    const p = getProduct(it.productId);
    const list = Array.isArray(p?.linkedProducts?.crossSells) ? p.linkedProducts.crossSells : [];
    for (const cid of list) {
      if (cid && !inBag.has(cid) && !crossIds.includes(cid)) {
        crossIds.push(cid);
      }
    }
  }
  const products = crossIds
    .map((cid) => PRODUCTS.find((p) => p.id === cid || p.slug === cid))
    .filter(Boolean)
    .slice(0, 4);

  if (!products.length) return '<div data-js="cart-cross-sells"></div>';

  return `
    <section class="section" data-js="cart-cross-sells" style="padding-bottom:0;">
      <div class="section-header">
        <div class="section-header__copy">
          <h2>You may also need</h2>
          <p class="text-muted">Hand-picked pairings for the pieces in your bag.</p>
        </div>
      </div>
      <div class="product-grid">
        ${products.map((p) => renderProductCard(p, { wishlisted: isWished(p.id) })).join('')}
      </div>
    </section>
  `;
}

function renderCartPage({ animateSummary = false } = {}) {
  const root = qs('[data-js="cart-root"]');
  const titleEl = qs('[data-js="cart-title"]');
  if (!root) return;

  const items = getCart();
  const count = cartCount();
  if (titleEl) titleEl.textContent = `Your bag (${count})`;

  if (!items.length) {
    clearTimeout(summaryTimer);
    const rec = PRODUCTS.filter((p) => p.tags.includes('bestseller')).slice(0, 4);
    root.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">${iconSvg('bag', 'icon--lg')}</div>
        <h2>Your bag is empty</h2>
        <p class="empty-state__text">Add everyday linen, organic cotton, or canvas staples to start your order.</p>
        <a class="btn btn--primary" href="shop.html">Continue shopping</a>
      </div>
      <div class="section">
        <div class="section-header">
          <div class="section-header__copy">
            <h2>Recommended pieces</h2>
          </div>
          <a class="section-header__link" href="shop.html">View all</a>
        </div>
        <div class="product-grid">
          ${rec.map((p) => renderProductCard(p, { wishlisted: isWished(p.id) })).join('')}
        </div>
      </div>
    `;
    return;
  }

  const totals = cartTotals({ promo: appliedPromo });
  const existingList = qs('[data-js="cart-list"]', root);

  // In-place update keeps layout steady, avoids slide-in replay, and triggers summary shimmer cleanly
  if (existingList) {
    existingList.setAttribute('data-no-reveal', '1');
    existingList.innerHTML = items.map(renderCartItemMarkup).join('');
    const shipText = qs('[data-js="cart-shipping-text"]', root);
    const shipFill = qs('[data-js="cart-shipping-fill"]', root);
    if (shipText) shipText.textContent = renderShippingText(totals);
    if (shipFill) shipFill.style.transform = `scaleX(${totals.freeShippingProgress})`;
    updateOrderSummary({ animate: animateSummary });
    const crossEl = qs('[data-js="cart-cross-sells"]', root);
    if (crossEl) crossEl.outerHTML = renderCrossSellsSection(items);
    return;
  }

  root.innerHTML = `
    <div class="cart-layout">
      <div>
        ${(() => {
          let freeBarEnabled = true;
          try {
            const rawSet = window.localStorage.getItem('wv:admin:settings');
            if (rawSet && JSON.parse(rawSet)?.shipping?.freeShippingBarEnabled === false) {
              freeBarEnabled = false;
            }
          } catch {}
          if (!freeBarEnabled) return '';
          return `
            <div class="cart-shipping-banner">
              <p class="shipping-meter__text" data-js="cart-shipping-text">${escapeHtml(renderShippingText(totals))}</p>
              <div class="shipping-meter__track">
                <div class="shipping-meter__fill" data-js="cart-shipping-fill" style="transform:scaleX(${totals.freeShippingProgress})"></div>
              </div>
            </div>
          `;
        })()}

        <ul class="cart-list" data-js="cart-list">
          ${items.map(renderCartItemMarkup).join('')}
        </ul>
      </div>

      <aside class="cart-summary-wrap" aria-label="Order summary">
        <div class="summary-card" data-js="cart-summary-card">
          <h2>Order summary</h2>

          <form class="stack" style="gap:var(--space-2);" data-js="promo-form">
            <label class="field__label" for="cart-promo">Promo code</label>
            <div class="summary-card__promo">
              <input id="cart-promo" class="field__input" type="text" name="promo" placeholder="Enter code" value="${escapeHtml(appliedPromo)}">
              <button type="submit" class="btn btn--secondary btn--sm">Apply</button>
            </div>
            <p class="promo-feedback" data-js="promo-feedback">${appliedPromo && PROMO_CODES[appliedPromo] ? `${PROMO_CODES[appliedPromo].label} applied.` : ''}</p>
          </form>

          <div class="summary-card__rows" data-js="cart-summary-rows" aria-live="polite">
            ${renderSummaryRowsMarkup(totals)}
          </div>

          <a class="btn btn--primary btn--lg btn--full" data-js="cart-checkout-btn" href="checkout.html${appliedPromo ? `?promo=${encodeURIComponent(appliedPromo)}` : ''}">Checkout</a>
          ${(() => {
            const ch = getSocialChannels();
            if (!ch.whatsapp.enabled && !ch.messenger.enabled) return '';
            const payload = {
              items: getCart().map((it) => {
                const pr = getProduct(it.productId);
                return { name: pr?.name || it.productId, color: it.color, size: it.size, qty: it.qty, lineTotal: (pr?.price || 0) * it.qty };
              }),
              subtotal: totals.subtotal,
              discount: totals.discount,
              total: totals.total,
            };
            return `
              <div class="social-order-row" aria-label="Order via chat">
                ${ch.whatsapp.enabled ? `<a class="social-order-btn social-order-btn--wa" href="${escapeHtml(buildWhatsAppOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>WhatsApp</span></a>` : ''}
                ${ch.messenger.enabled ? `<a class="social-order-btn social-order-btn--msgr" href="${escapeHtml(buildMessengerOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2C6.48 2 2 6.14 2 11.24c0 2.9 1.45 5.49 3.72 7.18V22l3.42-1.88c.91.25 1.87.39 2.86.39 5.52 0 10-4.14 10-9.27C22 6.14 17.52 2 12 2z"/><path d="m7.5 13.5 3.1-3.3 2.4 2.3 3.5-3.5"/></svg><span>Messenger</span></a>` : ''}
              </div>
            `;
          })()}
          <a class="btn btn--secondary btn--full" href="shop.html">Continue shopping</a>

          <div class="summary-card__trust">
            <span class="summary-card__trust-item">${iconSvg('shield-check', 'icon--sm')} Secure checkout</span>
            <span class="summary-card__trust-item">${iconSvg('refresh', 'icon--sm')} 30-day returns</span>
          </div>
        </div>
      </aside>
    </div>
    ${renderCrossSellsSection(items)}
  `;
}

function animateExitRow(triggerEl, mode, onComplete) {
  const slot = triggerEl?.closest('.cart-row-slot');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!slot || reduced) {
    onComplete();
    return;
  }
  if (slot.dataset.removing === '1') return;
  slot.dataset.removing = '1';

  const cls = mode === 'save' ? 'is-saving' : 'is-removing';
  const collapseDelay = mode === 'save' ? 180 : 140;
  const finishDelay = mode === 'save' ? 440 : 400;

  slot.classList.add(cls);
  setTimeout(() => {
    slot.classList.add('is-collapsing');
  }, collapseDelay);
  setTimeout(onComplete, finishDelay);
}

function bindEvents() {
  const root = qs('[data-js="cart-root"]');
  if (!root) return;

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="cart-remove-promo"]')) {
      saveAppliedPromo('');
      const inp = qs('#cart-promo', root);
      if (inp) {
        inp.value = '';
        inp.classList.remove('is-invalid-promo');
      }
      updateOrderSummary({ animate: true });
      return;
    }
    const dec = e.target.closest('[data-js="cart-dec"]');
    if (dec) {
      const nextQty = Number(dec.dataset.qty) - 1;
      if (nextQty <= 0) {
        animateExitRow(dec, 'remove', () => removeFromCart(dec.dataset.key));
      } else {
        updateQty(dec.dataset.key, nextQty);
      }
      return;
    }

    const inc = e.target.closest('[data-js="cart-inc"]');
    if (inc) {
      updateQty(inc.dataset.key, Number(inc.dataset.qty) + 1);
      return;
    }

    const rem = e.target.closest('[data-js="cart-remove"]');
    if (rem) {
      animateExitRow(rem, 'remove', () => {
        removeFromCart(rem.dataset.key);
        showToast('Removed item from your bag.');
      });
      return;
    }

    const save = e.target.closest('[data-js="save-later"]');
    if (save) {
      const p = getProduct(save.dataset.productId);
      const thumb = p ? `assets/img/products/${p.images[0]}-480.webp` : '';
      save.innerHTML = `${iconSvg('heart-filled', 'icon--sm')}<span>Saved</span>`;
      flyToWishlist(save, thumb);
      animateExitRow(save, 'save', () => {
        if (!isWished(save.dataset.productId)) {
          toggleWishlist(save.dataset.productId);
        }
        removeFromCart(save.dataset.key);
        showToast('Moved item to your wishlist.');
      });
    }
  });

  root.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-js="promo-form"]');
    if (!form) return;
    e.preventDefault();
    const code = (qs('#cart-promo', form)?.value || '').trim().toUpperCase();
    const feedback = qs('[data-js="promo-feedback"]', form);
    if (!code) {
      saveAppliedPromo('');
      updateOrderSummary({ animate: true });
      return;
    }
    if (!PROMO_CODES[code]) {
      const inp = qs('#cart-promo', form);
      inp?.classList.add('is-invalid-promo');
      if (feedback) {
        feedback.textContent = `'${code}' Code is Invalid or expired`;
        feedback.classList.add('promo-feedback--error');
      }
      updateOrderSummary({ animate: true, preserveError: true });
      return;
    }
    qs('#cart-promo', form)?.classList.remove('is-invalid-promo');
    feedback?.classList.remove('promo-feedback--error');
    saveAppliedPromo(code);
    updateOrderSummary({ animate: true });
  });

  document.addEventListener('cart:change', () => renderCartPage({ animateSummary: true }));
}

bindEvents();
renderCartPage({ animateSummary: false });
