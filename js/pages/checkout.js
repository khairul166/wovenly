/**
 * Wovenly — Checkout & Order Confirmation controller (checkout.html, order-confirmation.html).
 * DEMO ONLY – never sends or stores card numbers; simulates order placement into wv:orders.
 */

import { buildMessengerOrderUrl, buildWhatsAppOrderUrl, getSocialChannels } from '../channels.js';
import { ADMIN_KEYS, PROMO_CODES, SHIPPING_METHODS } from '../config.js';
import { initBangladeshAddressSelector } from '../data/bd-locations.js';
import { getPhoneValue, initPhoneInput } from '../phone-input.js';
import { getProduct } from '../data/products.js';
import { drawCheck } from '../animations.js';
import {
  bindFormValidation,
  fakeSubmit,
  formatCardExpiry,
  formatCardNumber,
  getPasswordStrength,
  initPasswordToggles,
} from '../forms.js';
import { cartTotals, getCart, getOrderNote, getOrders, getUser, login, placeOrder, setOrderNote } from '../store.js';
import { announce, escapeHtml, formatPrice, iconSvg, qs } from '../ui.js';

const FALLBACK_PAYMENT_METHODS = [
  {
    id: 'default-cod',
    methodKey: 'cod',
    name: 'Cash on Delivery',
    label: 'Cash on delivery',
    badge: 'COD',
    account: { instructions: 'Pay when your parcel arrives', extraFee: '0.00' },
    enabled: true,
    requiresApi: false,
  },
  {
    id: 'default-card',
    methodKey: 'card',
    name: 'Credit or debit card',
    label: 'Credit or debit card',
    badge: 'CD',
    account: { environment: 'sandbox', instructions: 'Demo mode — no real charge is made' },
    enabled: true,
    requiresApi: true,
  },
];

function getCheckoutPaymentMethods() {
  try {
    const raw = window.localStorage.getItem(ADMIN_KEYS.SETTINGS);
    const settings = raw ? JSON.parse(raw) : null;
    if (settings && Array.isArray(settings.paymentMethods) && settings.paymentMethods.length > 0) {
      // Only return public display info (never expose API credentials on storefront)
      return {
        configured: true,
        methods: settings.paymentMethods
          .filter((m) => m && m.enabled !== false)
          .map((m) => ({
            id: m.id,
            methodKey: m.methodKey || 'custom',
            name: m.name || m.label || 'Payment',
            label: m.label || m.name || 'Payment',
            badge: m.badge || 'PAY',
            requiresApi: Boolean(m.requiresApi),
            account: {
              merchantAccount: m.account?.merchantAccount || '',
              accountType: m.account?.accountType || '',
              environment: m.account?.environment || 'sandbox',
              bankName: m.account?.bankName || '',
              branchRouting: m.account?.branchRouting || '',
              extraFee: m.account?.extraFee || '0.00',
              instructions: m.account?.instructions || '',
            },
          })),
      };
    }
  } catch {
    // Fall back to defaults below if localStorage is unavailable or malformed
  }
  return { configured: false, methods: FALLBACK_PAYMENT_METHODS };
}

const PENDING_PAYMENT_KEY = 'wv:pending_payment';
const FAILED_PAYMENT_KEY = 'wv:last_failed_payment';

function isRedirectGateway(m) {
  if (!m) return false;
  return Boolean(m.requiresApi) || ['bkash', 'nagad', 'sslcommerz', 'card'].includes(m.methodKey);
}

function getPaymentSubtext(m) {
  if (m.account?.instructions) return m.account.instructions;
  if (m.methodKey === 'cod') return 'Pay when your parcel arrives';
  if (isRedirectGateway(m)) {
    const mode = m.account?.environment === 'live' ? '' : ' · Sandbox';
    return `You will be redirected to ${m.label} to complete payment${mode}`;
  }
  if (m.methodKey === 'bank') return m.account?.bankName ? `Bank transfer · ${m.account.bankName}` : 'Manual bank transfer verification';
  return 'Configured payment method';
}

function getCheckoutShippingMethods() {
  try {
    const raw = window.localStorage.getItem(ADMIN_KEYS.SETTINGS);
    const settings = raw ? JSON.parse(raw) : null;
    if (settings && Array.isArray(settings.shippingMethods) && settings.shippingMethods.length > 0) {
      // Only return public display info (never expose courier API credentials on storefront)
      return {
        configured: true,
        freeShippingCents: settings.freeShippingCents ?? 7500,
        methods: settings.shippingMethods
          .filter((m) => m && m.enabled !== false)
          .map((m) => ({
            id: m.id,
            label: m.label || m.name || 'Shipping',
            eta: m.eta || m.config?.eta || '',
            priceCents: Number(m.priceCents) || 0,
            freeOverThreshold: Boolean(m.freeOverThreshold),
          })),
      };
    }
    return {
      configured: false,
      freeShippingCents: settings?.freeShippingCents ?? 7500,
      methods: SHIPPING_METHODS,
    };
  } catch {
    return { configured: false, freeShippingCents: 7500, methods: SHIPPING_METHODS };
  }
}

function initCheckout() {
  const root = qs('[data-js="checkout-root"]');
  if (!root) return;

  const items = getCart();
  if (!items.length) {
    root.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">${iconSvg('bag', 'icon--lg')}</div>
        <h1>Your bag is empty</h1>
        <p class="empty-state__text">Add at least one piece to your bag before checking out.</p>
        <a class="btn btn--primary" href="shop.html">Explore the collection</a>
      </div>
    `;
    return;
  }

  const params = new URLSearchParams(window.location.search);
  let promo = (() => {
    const raw = (params.get('promo') || (() => {
      try { return String(JSON.parse(window.localStorage.getItem('wv:promo') || '""') || ''); } catch { return ''; }
    })()).trim().toUpperCase();
    return raw && PROMO_CODES[raw] ? raw : '';
  })();
  const saveCheckoutPromo = (code) => {
    promo = code;
    try { window.localStorage.setItem('wv:promo', JSON.stringify(code || '')); } catch {}
  };
  const user = getUser();
  const defAddr = user?.addresses?.find((a) => a.isDefault) || user?.addresses?.[0];
  const initialNote = getOrderNote();
  const paymentState = getCheckoutPaymentMethods();
  const paymentMethods = paymentState.methods;
  const noActivePayments = paymentState.configured && paymentMethods.length === 0;
  const shippingState = getCheckoutShippingMethods();
  const shippingMethods = shippingState.methods;
  const noActiveShipping = shippingState.configured && shippingMethods.length === 0;
  let selectedShipping = shippingMethods[0]?.id || 'standard';
  let selectedPayment = paymentMethods[0]?.id || '';
  let summaryTimer = null;

  const computeTotals = (shipId = selectedShipping) => {
    const base = cartTotals({ promo, shippingMethod: 'pickup' });
    const method = shippingMethods.find((m) => m.id === shipId) || shippingMethods[0];
    const discountedSubtotal = Math.max(0, base.subtotal - base.discount);
    let shipping = 0;
    if (discountedSubtotal > 0 && method) {
      const qualifiesFree = method.freeOverThreshold && discountedSubtotal >= shippingState.freeShippingCents;
      shipping = qualifiesFree ? 0 : (Number(method.priceCents) || 0);
    }
    return {
      ...base,
      shipping,
      total: discountedSubtotal + shipping + base.tax,
    };
  };

  const getSelectedPaymentObj = () => paymentMethods.find((m) => m.id === selectedPayment) || null;

  const renderTotalsMarkup = (totals, { loading = false } = {}) => {
    const skelSm = '<span class="skeleton skeleton--price" aria-hidden="true"></span>';
    const skelLg = '<span class="skeleton skeleton--price skeleton--price-lg" aria-hidden="true"></span>';
    return `
      <div class="summary-card__row">
        <span class="text-muted">Subtotal</span>
        <span class="summary-card__value">${loading ? skelSm : escapeHtml(formatPrice(totals.subtotal))}</span>
      </div>
      ${
        totals.discount > 0
          ? `<div class="summary-card__row">
              <span class="text-muted" style="display:inline-flex;align-items:center;gap:6px;">
                <span>Discount (${escapeHtml(promo || (totals.appliedRules?.[0]?.title || 'Auto'))})</span>
                ${promo ? `<button type="button" data-js="chk-remove-promo" aria-label="Remove coupon ${escapeHtml(promo)}" title="Remove coupon" style="border:0;background:var(--color-stone);color:var(--color-ink);width:18px;height:18px;border-radius:999px;display:inline-grid;place-items:center;font-size:12px;line-height:1;cursor:pointer;padding:0;">&times;</button>` : ''}
              </span>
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

  const renderSummaryRows = ({ animate = false } = {}) => {
    const card = qs('[data-js="checkout-summary-card"]', root);
    const wrap = qs('[data-js="checkout-totals"]', root);
    const submitBtn = qs('[data-js="place-order-btn"]', root);
    if (!wrap) return;

    const totals = computeTotals(selectedShipping);
    clearTimeout(summaryTimer);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isBlocked = noActivePayments || noActiveShipping;
    if (!animate || reduced) {
      card?.classList.remove('is-updating');
      card?.removeAttribute('aria-busy');
      if (submitBtn) submitBtn.disabled = isBlocked;
      wrap.innerHTML = renderTotalsMarkup(totals);
      return;
    }

    card?.classList.add('is-updating');
    card?.setAttribute('aria-busy', 'true');
    if (submitBtn) submitBtn.disabled = true;
    wrap.innerHTML = renderTotalsMarkup(totals, { loading: true });

    summaryTimer = setTimeout(() => {
      const fresh = computeTotals(selectedShipping);
      card?.classList.remove('is-updating');
      card?.removeAttribute('aria-busy');
      if (submitBtn) submitBtn.disabled = isBlocked;
      wrap.innerHTML = renderTotalsMarkup(fresh);
      announce(`Order summary updated. New total ${formatPrice(fresh.total)}.`);
    }, 420);
  };

  root.innerHTML = `
    <h1 class="visually-hidden">Checkout</h1>

    <ol class="stepper" aria-label="Checkout steps">
      <li class="stepper__item is-current"><span class="stepper__num">1</span><span>Details</span></li>
      <li aria-hidden="true">${iconSvg('chevron-right', 'icon--sm')}</li>
      <li class="stepper__item is-current"><span class="stepper__num">2</span><span>Shipping</span></li>
      <li aria-hidden="true">${iconSvg('chevron-right', 'icon--sm')}</li>
      <li class="stepper__item is-current"><span class="stepper__num">3</span><span>Payment</span></li>
    </ol>

    <form class="checkout-layout" data-js="checkout-form">
      <div class="checkout-steps stack">
        <!-- 1. Details -->
        <section class="checkout-card" aria-labelledby="chk-details-heading">
          <div class="checkout-card__head">
            <h2 id="chk-details-heading">1. Contact &amp; delivery details</h2>
            ${user ? `<span class="text-muted" style="font-size:var(--text-sm);">Signed in as ${escapeHtml(user.name)}</span>` : '<a class="btn btn--ghost btn--sm" href="login.html?next=checkout.html">Have an account? Sign in</a>'}
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label class="field__label" for="chk-email">Email address</label>
              <input id="chk-email" class="field__input" type="email" name="email" autocomplete="email" required value="${escapeHtml(user?.email || '')}" data-error-required="Enter an email for your receipt." aria-describedby="chk-email-err">
              <p id="chk-email-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
            <div class="field">
              <label class="field__label" for="chk-phone">Phone</label>
              <input id="chk-phone" class="field__input" type="tel" name="phone" autocomplete="tel" required value="${escapeHtml(user?.phone || '')}" placeholder="+1 555 234 5678" data-error-required="Enter a phone number for delivery updates." aria-describedby="chk-phone-err">
              <p id="chk-phone-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="chk-name">Full name</label>
            <input id="chk-name" class="field__input" type="text" name="name" autocomplete="name" required value="${escapeHtml(defAddr?.name || user?.name || '')}" data-error-required="Enter the recipient's full name." aria-describedby="chk-name-err">
            <p id="chk-name-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
          </div>

          <div class="field">
            <label class="field__label" for="chk-street">Street address / House &amp; Road</label>
            <input id="chk-street" class="field__input" type="text" name="street" autocomplete="street-address" required value="${escapeHtml(defAddr?.line1 || '')}" placeholder="House 14, Road 9/A" data-error-required="Enter your street address." aria-describedby="chk-street-err">
            <p id="chk-street-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label class="field__label" for="chk-country">Country</label>
              <select id="chk-country" class="field__input field__select" name="country" autocomplete="country-name" required data-error-required="Select your country." aria-describedby="chk-country-err"></select>
              <p id="chk-country-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
            <div class="field" data-js="chk-division-wrap">
              <label class="field__label" for="chk-division">Division</label>
              <select id="chk-division" class="field__input field__select" name="division" required data-error-required="Select your division." aria-describedby="chk-division-err"></select>
              <p id="chk-division-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
          </div>

          <!-- Bangladesh cascading dropdowns -->
          <div class="stack" style="gap:var(--space-4);" data-js="chk-bd-fields">
            <div class="form-grid-2">
              <div class="field">
                <label class="field__label" for="chk-district">District (State / District)</label>
                <select id="chk-district" class="field__input field__select" name="area" required data-error-required="Select your district." aria-describedby="chk-district-err"></select>
                <p id="chk-district-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>
              <div class="field">
                <label class="field__label" for="chk-city">City / Area (Upazila / Thana)</label>
                <select id="chk-city" class="field__input field__select" name="city" required data-error-required="Select your city or area." aria-describedby="chk-city-err"></select>
                <p id="chk-city-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>
            </div>

            <div class="field">
              <label class="field__label" for="chk-postal">Postal code</label>
              <select id="chk-postal" class="field__input field__select" name="postal" required data-error-required="Select your postal code." aria-describedby="chk-postal-err"></select>
              <p id="chk-postal-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
          </div>

          <!-- International free-text fallback when Country != Bangladesh -->
          <div class="stack" style="gap:var(--space-4);" data-js="chk-intl-fields" hidden>
            <div class="form-grid-2">
              <div class="field">
                <label class="field__label" for="chk-intl-city">City</label>
                <input id="chk-intl-city" class="field__input" type="text" name="city" autocomplete="address-level2" required disabled value="${escapeHtml(defAddr?.country !== 'Bangladesh' ? defAddr?.city || '' : '')}" data-error-required="Enter your city." aria-describedby="chk-intl-city-err">
                <p id="chk-intl-city-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>
              <div class="field">
                <label class="field__label" for="chk-intl-area">State / Province</label>
                <input id="chk-intl-area" class="field__input" type="text" name="area" autocomplete="address-level1" required disabled value="${escapeHtml(defAddr?.country !== 'Bangladesh' ? defAddr?.area || '' : '')}" data-error-required="Enter your state or province." aria-describedby="chk-intl-area-err">
                <p id="chk-intl-area-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>
            </div>
            <div class="field">
              <label class="field__label" for="chk-intl-postal">Postal code</label>
              <input id="chk-intl-postal" class="field__input" type="text" name="postal" autocomplete="postal-code" required disabled value="${escapeHtml(defAddr?.country !== 'Bangladesh' ? defAddr?.postal || '' : '')}" data-error-required="Enter your postal code." aria-describedby="chk-intl-postal-err">
              <p id="chk-intl-postal-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
            </div>
          </div>

          <div class="field">
            <div class="cluster" style="justify-content:space-between;">
              <label class="field__label" for="chk-order-note">Order note (optional)</label>
              <span class="text-muted" style="font-size:var(--text-xs);font-variant-numeric:tabular-nums;" data-js="chk-note-counter">${initialNote.length} / 250</span>
            </div>
            <textarea id="chk-order-note" class="field__input field__input--textarea" style="min-height:92px;" name="note" maxlength="250" placeholder="Delivery instructions, nearby landmark, preferred call time, or gift note...">${escapeHtml(initialNote)}</textarea>
          </div>

          <label class="checkbox">
            <input id="chk-billing-same" class="checkbox__input" type="checkbox" name="billingSame" checked data-js="billing-same-toggle">
            <span>Billing address is the same as shipping address</span>
          </label>

          ${
            !user
              ? `
            <div class="stack" style="gap:var(--space-3);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);">
              <label class="checkbox">
                <input id="chk-create-account" class="checkbox__input" type="checkbox" name="createAccount" data-js="create-account-toggle">
                <span>Create an account for faster checkout and order tracking</span>
              </label>

              <div class="card-fields-collapse" data-js="guest-account-fields" aria-hidden="true">
                <div class="card-fields-collapse__inner">
                  <div class="card-fields">
                    <p class="text-muted" style="font-size:var(--text-xs);">We'll save your contact info and delivery address above to your new account.</p>
                    <div class="field">
                      <label class="field__label" for="chk-acct-pw">Create password</label>
                      <div class="field__password-wrap">
                        <input id="chk-acct-pw" class="field__input" type="password" name="accountPassword" autocomplete="new-password" minlength="8" required disabled data-error-required="Create a password with at least 8 characters." aria-describedby="chk-acct-pw-err">
                        <button type="button" class="field__password-toggle" data-js="toggle-password" aria-controls="chk-acct-pw" aria-pressed="false" aria-label="Show password">
                          ${iconSvg('eye', 'icon--sm')}
                        </button>
                      </div>
                      <div class="pw-meter">
                        <div class="pw-meter__bars" aria-hidden="true">
                          <span class="pw-meter__bar" data-js="pw-bar"></span>
                          <span class="pw-meter__bar" data-js="pw-bar"></span>
                          <span class="pw-meter__bar" data-js="pw-bar"></span>
                        </div>
                        <span class="text-muted" style="font-size:var(--text-xs);" data-js="pw-label"></span>
                        <ul class="pw-rules">
                          <li class="pw-rules__item" data-rule="length">8+ characters</li>
                          <li class="pw-rules__item" data-rule="upper">1 uppercase</li>
                          <li class="pw-rules__item" data-rule="number">1 number</li>
                        </ul>
                      </div>
                      <p id="chk-acct-pw-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                    </div>

                    <div class="field">
                      <label class="field__label" for="chk-acct-confirm">Confirm password</label>
                      <input id="chk-acct-confirm" class="field__input" type="password" name="accountPasswordConfirm" autocomplete="new-password" required disabled data-match="chk-acct-pw" data-error-required="Repeat your password to confirm." aria-describedby="chk-acct-confirm-err">
                      <p id="chk-acct-confirm-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `
              : ''
          }
        </section>

        <!-- Separate Billing address section (visible when billing checkbox is unchecked) -->
        <div class="card-fields-collapse billing-section-collapse" data-js="billing-fields" data-no-reveal="1" aria-hidden="true">
          <div class="card-fields-collapse__inner">
            <section class="checkout-card" aria-labelledby="chk-billing-heading">
              <h2 id="chk-billing-heading">Billing address</h2>

              <div class="field">
                <label class="field__label" for="bill-name">Full name</label>
                <input id="bill-name" class="field__input" type="text" name="billName" autocomplete="billing name" required disabled data-error-required="Enter the billing name." aria-describedby="bill-name-err">
                <p id="bill-name-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>

              <div class="field">
                <label class="field__label" for="bill-street">Street address / House &amp; Road</label>
                <input id="bill-street" class="field__input" type="text" name="billStreet" autocomplete="billing street-address" required disabled placeholder="House 14, Road 9/A" data-error-required="Enter the billing street address." aria-describedby="bill-street-err">
                <p id="bill-street-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label class="field__label" for="bill-country">Country</label>
                  <select id="bill-country" class="field__input field__select" name="billCountry" required disabled data-error-required="Select billing country." aria-describedby="bill-country-err"></select>
                  <p id="bill-country-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                </div>
                <div class="field" data-js="bill-division-wrap">
                  <label class="field__label" for="bill-division">Division</label>
                  <select id="bill-division" class="field__input field__select" name="billDivision" required disabled data-error-required="Select billing division." aria-describedby="bill-division-err"></select>
                  <p id="bill-division-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                </div>
              </div>

              <div class="stack" style="gap:var(--space-4);" data-js="bill-bd-fields">
                <div class="form-grid-2">
                  <div class="field">
                    <label class="field__label" for="bill-district">District</label>
                    <select id="bill-district" class="field__input field__select" name="billArea" required disabled data-error-required="Select billing district." aria-describedby="bill-district-err"></select>
                    <p id="bill-district-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                  </div>
                  <div class="field">
                    <label class="field__label" for="bill-city">City / Area</label>
                    <select id="bill-city" class="field__input field__select" name="billCity" required disabled data-error-required="Select billing city or area." aria-describedby="bill-city-err"></select>
                    <p id="bill-city-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                  </div>
                </div>
                <div class="field">
                  <label class="field__label" for="bill-postal">Postal code</label>
                  <select id="bill-postal" class="field__input field__select" name="billPostal" required disabled data-error-required="Select billing postal code." aria-describedby="bill-postal-err"></select>
                  <p id="bill-postal-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                </div>
              </div>

              <div class="stack" style="gap:var(--space-4);" data-js="bill-intl-fields" hidden>
                <div class="form-grid-2">
                  <div class="field">
                    <label class="field__label" for="bill-intl-city">City</label>
                    <input id="bill-intl-city" class="field__input" type="text" name="billCity" required disabled data-error-required="Enter billing city." aria-describedby="bill-intl-city-err">
                    <p id="bill-intl-city-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                  </div>
                  <div class="field">
                    <label class="field__label" for="bill-intl-area">State / Province</label>
                    <input id="bill-intl-area" class="field__input" type="text" name="billArea" required disabled data-error-required="Enter billing state or province." aria-describedby="bill-intl-area-err">
                    <p id="bill-intl-area-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                  </div>
                </div>
                <div class="field">
                  <label class="field__label" for="bill-intl-postal">Postal code</label>
                  <input id="bill-intl-postal" class="field__input" type="text" name="billPostal" required disabled data-error-required="Enter billing postal code." aria-describedby="bill-intl-postal-err">
                  <p id="bill-intl-postal-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
                </div>
              </div>
            </section>
          </div>
        </div>

        <!-- 2. Shipping method (Synced live from Admin → Settings → Shipping) -->
        <section class="checkout-card" aria-labelledby="chk-shipping-heading">
          <h2 id="chk-shipping-heading">2. Shipping method</h2>
          ${
            noActiveShipping
              ? `<div class="pay-info-note">No active shipping methods are currently enabled. Please enable one in <strong>Admin &rarr; Settings &rarr; Shipping</strong>.</div>`
              : `<div class="stack" style="gap:var(--space-3);">
                  ${shippingMethods
                    .map((m, idx) => {
                      const totals = computeTotals(m.id);
                      const labelPrice = totals.shipping === 0 ? 'Free' : formatPrice(totals.shipping);
                      return `
                        <label class="radio-card">
                          <input class="radio-card__input" type="radio" name="shippingMethod" value="${escapeHtml(m.id)}" ${idx === 0 ? 'checked' : ''} data-js="shipping-radio">
                          <span class="radio-card__body">
                            <span class="radio-card__title">${escapeHtml(m.label)}</span>
                            <span class="radio-card__meta">${escapeHtml(m.eta)}</span>
                          </span>
                          <span class="radio-card__price">${escapeHtml(labelPrice)}</span>
                        </label>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>

        <!-- 3. Payment (Synced live from Admin → Settings → Payments; gateways redirect to hosted payment page) -->
        <section class="checkout-card" aria-labelledby="chk-payment-heading">
          <h2 id="chk-payment-heading">3. Payment</h2>
          ${
            noActivePayments
              ? `<div class="pay-info-note">No active payment methods are currently enabled. Please enable one in <strong>Admin &rarr; Settings &rarr; Payments</strong>.</div>`
              : `<div class="stack" style="gap:var(--space-3);">
                  ${paymentMethods
                    .map((m, idx) => {
                      const checked = idx === 0;
                      const isCard = m.methodKey === 'card';
                      const isBank = m.methodKey === 'bank';
                      const extraFee = Number(m.account?.extraFee || 0);
                      return `
                        <label class="radio-card">
                          <input class="radio-card__input" type="radio" name="paymentMethod" value="${escapeHtml(m.id)}" ${checked ? 'checked' : ''} data-js="payment-radio" data-method-key="${escapeHtml(m.methodKey)}">
                          <span class="radio-card__body">
                            <span class="radio-card__title">${escapeHtml(m.label)}</span>
                            <span class="radio-card__meta">${escapeHtml(getPaymentSubtext(m))}${extraFee > 0 ? ` · +${escapeHtml(formatPrice(Math.round(extraFee * 100)))} fee` : ''}</span>
                          </span>
                          ${isCard ? iconSvg('credit-card') : `<span class="pay-method-badge" aria-hidden="true">${escapeHtml(m.badge)}</span>`}
                        </label>

                        ${
                          isBank && (m.account?.bankName || m.account?.merchantAccount || m.account?.branchRouting)
                            ? `<div class="card-fields-collapse ${checked ? 'is-open' : ''}" data-js="pay-panel" data-panel-for="${escapeHtml(m.id)}" aria-hidden="${checked ? 'false' : 'true'}">
                                <div class="card-fields-collapse__inner">
                                  <div class="card-fields">
                                    <div class="pay-info-note">
                                      ${m.account?.bankName ? `<div><strong>Bank:</strong> ${escapeHtml(m.account.bankName)}</div>` : ''}
                                      ${m.account?.merchantAccount ? `<div><strong>Account number:</strong> ${escapeHtml(m.account.merchantAccount)}</div>` : ''}
                                      ${m.account?.branchRouting ? `<div><strong>Branch &amp; routing:</strong> ${escapeHtml(m.account.branchRouting)}</div>` : ''}
                                      ${m.account?.instructions ? `<div style="margin-block-start:4px;">${escapeHtml(m.account.instructions)}</div>` : ''}
                                    </div>
                                  </div>
                                </div>
                              </div>`
                            : ''
                        }
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>
      </div>

      <!-- 4. Order Summary -->
      <aside class="checkout-summary-wrap stack" aria-label="Order summary">
        <div class="summary-card" data-js="checkout-summary-card">
          <h2>Order summary (${items.reduce((s, i) => s + i.qty, 0)})</h2>
          <ul class="checkout-summary-items">
            ${items
              .map((item) => {
                const p = getProduct(item.productId);
                if (!p) return '';
                return `
                  <li class="checkout-summary-item">
                    <img class="checkout-summary-item__thumb" src="assets/img/products/${escapeHtml(p.images[0])}-480.webp" alt="" width="56" height="70" loading="lazy" decoding="async">
                    <div>
                      <p style="font-weight:500;">${escapeHtml(p.name)}</p>
                      <p class="text-muted" style="font-size:var(--text-xs);">${escapeHtml(item.color)} &middot; ${escapeHtml(item.size)} &times; ${item.qty}</p>
                    </div>
                    <span class="summary-card__value">${escapeHtml(formatPrice(p.price * item.qty))}</span>
                  </li>
                `;
              })
              .join('')}
          </ul>
          <div class="stack" style="gap:var(--space-2);margin-top:var(--space-3);">
            <label class="field__label" for="chk-promo" style="margin:0;">Promo code</label>
            <div class="summary-card__promo">
              <input id="chk-promo" class="field__input" type="text" placeholder="Enter code" value="${escapeHtml(promo)}">
              <button type="button" class="btn btn--secondary btn--sm" data-js="chk-apply-promo">Apply</button>
            </div>
            <p class="promo-feedback" data-js="chk-promo-feedback">${promo && PROMO_CODES[promo] ? `${escapeHtml(PROMO_CODES[promo].label)} applied.` : ''}</p>
          </div>
          <div class="summary-card__rows" data-js="checkout-totals" aria-live="polite"></div>
          <div class="summary-card__trust">
            <span class="summary-card__trust-item">${iconSvg('shield-check', 'icon--sm')} Secure checkout</span>
            <span class="summary-card__trust-item">${iconSvg('refresh', 'icon--sm')} 30-day returns</span>
          </div>
        </div>

        <!-- 5. Place Order & Policies -->
        <div class="checkout-submit stack">
          <button type="submit" class="btn btn--primary btn--lg btn--full" data-js="place-order-btn" ${noActivePayments ? 'disabled' : ''}>
            <span class="btn__label">Place order</span>
          </button>

          ${(() => {
            const ch = getSocialChannels();
            if (!ch.whatsapp.enabled && !ch.messenger.enabled) return '';
            const curTotals = cartTotals({ shippingMethod, promoCode });
            const payload = {
              items: getCart().map((it) => {
                const pr = getProduct(it.productId);
                return { name: pr?.name || it.productId, color: it.color, size: it.size, qty: it.qty, lineTotal: (pr?.price || 0) * it.qty };
              }),
              subtotal: curTotals.subtotal,
              discount: curTotals.discount,
              total: curTotals.total,
            };
            return `
              <div class="social-order-row" aria-label="Order via chat">
                ${ch.whatsapp.enabled ? `<a class="social-order-btn social-order-btn--wa" href="${escapeHtml(buildWhatsAppOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>Order via WhatsApp</span></a>` : ''}
                ${ch.messenger.enabled ? `<a class="social-order-btn social-order-btn--msgr" href="${escapeHtml(buildMessengerOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2C6.48 2 2 6.14 2 11.24c0 2.9 1.45 5.49 3.72 7.18V22l3.42-1.88c.91.25 1.87.39 2.86.39 5.52 0 10-4.14 10-9.27C22 6.14 17.52 2 12 2z"/><path d="m7.5 13.5 3.1-3.3 2.4 2.3 3.5-3.5"/></svg><span>Order via Messenger</span></a>` : ''}
              </div>
            `;
          })()}

          <div class="checkout-policies">
            <a href="shipping-returns.html">Shipping &amp; returns</a>
            <a href="privacy.html">Privacy policy</a>
            <a href="terms.html">Terms of service</a>
          </div>
        </div>
      </aside>
    </form>
  `;

  renderSummaryRows();

  // Promo code Apply / Remove inside Checkout Order Summary
  root.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-js="chk-remove-promo"]')) {
      saveCheckoutPromo('');
      const inp = qs('#chk-promo', root);
      const fb = qs('[data-js="chk-promo-feedback"]', root);
      if (inp) {
        inp.value = '';
        inp.classList.remove('is-invalid-promo');
      }
      if (fb) {
        fb.textContent = '';
        fb.classList.remove('promo-feedback--error');
      }
      renderSummaryRows({ animate: true });
      return;
    }

    if (ev.target.closest('[data-js="chk-apply-promo"]')) {
      const inp = qs('#chk-promo', root);
      const fb = qs('[data-js="chk-promo-feedback"]', root);
      const code = (inp?.value || '').trim().toUpperCase();
      if (!code) {
        saveCheckoutPromo('');
        inp?.classList.remove('is-invalid-promo');
        if (fb) { fb.textContent = ''; fb.classList.remove('promo-feedback--error'); }
        renderSummaryRows({ animate: true });
        return;
      }
      if (!PROMO_CODES[code]) {
        inp?.classList.add('is-invalid-promo');
        if (fb) {
          fb.textContent = `'${code}' Code is Invalid or expired`;
          fb.classList.add('promo-feedback--error');
        }
        renderSummaryRows({ animate: true });
        return;
      }
      inp?.classList.remove('is-invalid-promo');
      saveCheckoutPromo(code);
      if (fb) {
        fb.textContent = `${PROMO_CODES[code].label} applied.`;
        fb.classList.remove('promo-feedback--error');
      }
      renderSummaryRows({ animate: true });
    }
  });

  // Initialize official Bangladesh cascading dropdowns (Country -> Division -> District -> City/Thana -> Postal code)
  initPhoneInput(qs('#chk-phone', root));
  initBangladeshAddressSelector({
    countryEl: qs('#chk-country', root),
    divisionWrap: qs('[data-js="chk-division-wrap"]', root),
    divisionEl: qs('#chk-division', root),
    districtEl: qs('#chk-district', root),
    cityEl: qs('#chk-city', root),
    postalEl: qs('#chk-postal', root),
    intlCityEl: qs('#chk-intl-city', root),
    intlDistrictEl: qs('#chk-intl-area', root),
    intlPostalEl: qs('#chk-intl-postal', root),
    bdFieldsWrap: qs('[data-js="chk-bd-fields"]', root),
    intlFieldsWrap: qs('[data-js="chk-intl-fields"]', root),
    initial: {
      country: defAddr?.country || 'Bangladesh',
      division: defAddr?.division || '',
      area: defAddr?.area || '',
      city: defAddr?.city || '',
      postal: defAddr?.postal || '',
    },
  });

  // Format card inputs & guest password helpers (UI only)
  initPasswordToggles(root);

  const pwInput = qs('#chk-acct-pw', root);
  if (pwInput) {
    const bars = root.querySelectorAll('[data-js="pw-bar"]');
    const labelEl = qs('[data-js="pw-label"]', root);
    pwInput.addEventListener('input', () => {
      const { score, label, rules } = getPasswordStrength(pwInput.value);
      const cls = score === 1 ? 'is-weak' : score === 2 ? 'is-fair' : score === 3 ? 'is-strong' : '';
      bars.forEach((b, i) => {
        b.className = 'pw-meter__bar';
        if (i < score && cls) b.classList.add(cls);
      });
      if (labelEl) labelEl.textContent = label ? `Strength: ${label}` : '';
      qs('[data-rule="length"]', root)?.classList.toggle('is-met', rules.length);
      qs('[data-rule="upper"]', root)?.classList.toggle('is-met', rules.upper);
      qs('[data-rule="number"]', root)?.classList.toggle('is-met', rules.number);
    });
  }

  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-js="cc-num"]')) {
      e.target.value = formatCardNumber(e.target.value);
    } else if (e.target.matches('[data-js="cc-exp"]')) {
      e.target.value = formatCardExpiry(e.target.value);
    }
  });
  qs('#chk-order-note', root)?.addEventListener('input', (e) => {
    const val = e.target.value.slice(0, 250);
    setOrderNote(val);
    const counter = qs('[data-js="chk-note-counter"]', root);
    if (counter) counter.textContent = `${val.length} / 250`;
  });

  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-js="billing-same-toggle"]')) {
      const box = qs('[data-js="billing-fields"]', root);
      const showBilling = !e.target.checked;
      if (!box) return;

      box.classList.toggle('is-open', showBilling);
      box.setAttribute('aria-hidden', String(!showBilling));

      if (showBilling) {
        qs('#bill-name', box).disabled = false;
        qs('#bill-street', box).disabled = false;
        qs('#bill-country', box).disabled = false;
        if (!box.dataset.bdInit) {
          box.dataset.bdInit = '1';
          initBangladeshAddressSelector({
            countryEl: qs('#bill-country', box),
            divisionWrap: qs('[data-js="bill-division-wrap"]', box),
            divisionEl: qs('#bill-division', box),
            districtEl: qs('#bill-district', box),
            cityEl: qs('#bill-city', box),
            postalEl: qs('#bill-postal', box),
            intlCityEl: qs('#bill-intl-city', box),
            intlDistrictEl: qs('#bill-intl-area', box),
            intlPostalEl: qs('#bill-intl-postal', box),
            bdFieldsWrap: qs('[data-js="bill-bd-fields"]', box),
            intlFieldsWrap: qs('[data-js="bill-intl-fields"]', box),
            initial: { country: 'Bangladesh', division: 'Dhaka', area: 'Dhaka' },
          });
        } else {
          qs('#bill-country', box).dispatchEvent(new Event('change'));
        }
      } else {
        box.querySelectorAll('input, select').forEach((inp) => {
          inp.disabled = true;
          inp.removeAttribute('aria-invalid');
          delete inp.dataset.hadError;
        });
        box.querySelectorAll('[data-js="field-error"]').forEach((err) => {
          err.hidden = true;
          err.textContent = '';
        });
      }
      return;
    }

    if (e.target.matches('[data-js="create-account-toggle"]')) {
      const box = qs('[data-js="guest-account-fields"]', root);
      const open = e.target.checked;
      if (box) {
        box.classList.toggle('is-open', open);
        box.setAttribute('aria-hidden', String(!open));
        box.querySelectorAll('input').forEach((inp) => {
          inp.disabled = !open;
          if (!open) {
            inp.value = '';
            inp.removeAttribute('aria-invalid');
            delete inp.dataset.hadError;
          }
        });
        if (!open) {
          box.querySelectorAll('[data-js="field-error"]').forEach((err) => {
            err.hidden = true;
            err.textContent = '';
          });
        }
      }
      return;
    }

    if (e.target.matches('[data-js="shipping-radio"]')) {
      selectedShipping = e.target.value;
      renderSummaryRows({ animate: true });
    } else if (e.target.matches('[data-js="payment-radio"]')) {
      selectedPayment = e.target.value;
      root.querySelectorAll('[data-js="pay-panel"]').forEach((panel) => {
        const isOpen = panel.dataset.panelFor === selectedPayment;
        panel.classList.toggle('is-open', isOpen);
        panel.setAttribute('aria-hidden', String(!isOpen));
        panel.querySelectorAll('input').forEach((inp) => {
          inp.disabled = !isOpen;
          if (!isOpen) {
            inp.removeAttribute('aria-invalid');
            delete inp.dataset.hadError;
          }
        });
        if (!isOpen) {
          panel.querySelectorAll('[data-js="field-error"]').forEach((err) => {
            err.hidden = true;
            err.textContent = '';
          });
        }
      });
    }
  });

  const form = qs('[data-js="checkout-form"]', root);
  bindFormValidation(form, async () => {
    const btn = qs('[data-js="place-order-btn"]', form);
    await fakeSubmit(btn, 800);

    const data = new FormData(form);
    const totals = computeTotals(selectedShipping);
    const methodObj = shippingMethods.find((m) => m.id === selectedShipping) || shippingMethods[0] || { label: 'Standard shipping' };

    const shippingInfo = {
      name: String(data.get('name') || ''),
      email: String(data.get('email') || ''),
      phone: getPhoneValue(qs('#chk-phone', form)) || String(data.get('phone') || ''),
      street: String(data.get('street') || ''),
      division: String(data.get('division') || ''),
      city: String(data.get('city') || ''),
      area: String(data.get('area') || ''),
      postal: String(data.get('postal') || ''),
      country: String(data.get('country') || ''),
      method: methodObj.label,
    };

    const wantsAccount = !user && Boolean(qs('[data-js="create-account-toggle"]', form)?.checked);
    const accountPassword = wantsAccount ? String(data.get('accountPassword') || '') : '';
    if (wantsAccount) {
      login({
        name: shippingInfo.name,
        email: shippingInfo.email,
        phone: shippingInfo.phone,
        addresses: [
          {
            id: `addr_${Date.now()}`,
            label: 'Home',
            name: shippingInfo.name,
            line1: shippingInfo.street,
            division: shippingInfo.division,
            city: shippingInfo.city,
            area: shippingInfo.area,
            postal: shippingInfo.postal,
            country: shippingInfo.country,
            isDefault: true,
          },
        ],
      });
    }

    const billingSame = Boolean(qs('[data-js="billing-same-toggle"]', form)?.checked);
    const billingInfo = billingSame
      ? { sameAsShipping: true }
      : {
          sameAsShipping: false,
          name: String(data.get('billName') || ''),
          street: String(data.get('billStreet') || ''),
          division: String(data.get('billDivision') || ''),
          city: String(data.get('billCity') || ''),
          area: String(data.get('billArea') || ''),
          postal: String(data.get('billPostal') || ''),
          country: String(data.get('billCountry') || ''),
        };

    const payObj = getSelectedPaymentObj();
    const orderItems = getCart().map((item) => {
      const p = getProduct(item.productId);
      return { ...item, name: p?.name || item.productId, price: p?.price || 0 };
    });
    const orderNote = String(data.get('note') || '').trim();

    // Online payment gateways redirect to the hosted merchant payment page.
    // Bag is kept intact until the gateway confirms payment success!
    if (isRedirectGateway(payObj)) {
      const pendingPayload = {
        ref: `WV-${Math.floor(100000 + Math.random() * 900000)}`,
        createdAt: new Date().toISOString(),
        methodId: payObj.id,
        methodKey: payObj.methodKey,
        methodLabel: payObj.label || payObj.name,
        badge: payObj.badge || 'PAY',
        environment: payObj.account?.environment || 'sandbox',
        merchantAccount: payObj.account?.merchantAccount || '',
        items: orderItems,
        totals,
        shipping: shippingInfo,
        billing: billingInfo,
        note: orderNote,
        returnSuccessUrl: 'order-confirmation.html',
        returnFailUrl: 'order-failed.html',
      };
      try {
        window.sessionStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify(pendingPayload));
      } catch {
        // Fallback if sessionStorage unavailable
      }
      window.location.href = `payment-gateway.html?method=${encodeURIComponent(payObj.methodKey)}`;
      return;
    }

    // Manual methods (COD / Bank Transfer) confirm immediately
    placeOrder({
      items: orderItems,
      totals,
      shipping: shippingInfo,
      billing: billingInfo,
      paymentMethod: payObj?.label || payObj?.name || 'Cash on delivery',
      note: orderNote,
      ...(accountPassword ? { createAccount: { password: accountPassword } } : {}),
    });

    window.location.href = 'order-confirmation.html';
  });
}

function initOrderConfirmation() {
  const root = qs('[data-js="confirm-root"]');
  if (!root) return;

  const orders = getOrders();
  const order = orders[0];
  if (!order) {
    window.location.replace('index.html');
    return;
  }

  root.innerHTML = `
    <div class="confirm-wrap">
      <div class="confirm-icon" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path data-js="confirm-check-path" d="m5 12.5 4.5 4.5L19 7.5"/>
        </svg>
      </div>
      <h1>Thanks, ${escapeHtml(order.shipping?.name || 'friend')}. Your order is confirmed.</h1>
      <p class="text-muted">Order <strong>${escapeHtml(order.id)}</strong> has been received. A confirmation note was sent to ${escapeHtml(order.shipping?.email || 'your email')}.</p>

      <div class="confirm-card">
        <div class="confirm-meta-grid">
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Shipping address</p>
            <p style="font-size:var(--text-sm);font-weight:500;">${escapeHtml(order.shipping?.name || '')}</p>
            <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(order.shipping?.street || '')}, ${escapeHtml(order.shipping?.city || '')} ${escapeHtml(order.shipping?.area || '')} ${escapeHtml(order.shipping?.postal || '')}</p>
          </div>
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Method &amp; payment</p>
            <p style="font-size:var(--text-sm);font-weight:500;">${escapeHtml(order.shipping?.method || 'Standard shipping')}</p>
            <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(order.paymentMethod || 'Card')}</p>
          </div>
          ${
            order.billing && !order.billing.sameAsShipping
              ? `<div>
                  <p class="text-muted" style="font-size:var(--text-xs);">Billing address</p>
                  <p style="font-size:var(--text-sm);font-weight:500;">${escapeHtml(order.billing.name || '')}</p>
                  <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(order.billing.street || '')}, ${escapeHtml(order.billing.city || '')} ${escapeHtml(order.billing.area || '')} ${escapeHtml(order.billing.postal || '')}</p>
                </div>`
              : ''
          }
        </div>

        ${
          order.note
            ? `<div style="padding:var(--space-3) var(--space-4);border-radius:var(--radius-sm);background-color:var(--color-paper);border:1px solid var(--color-stone);">
                <p class="text-muted" style="font-size:var(--text-xs);">Order note</p>
                <p style="font-size:var(--text-sm);">${escapeHtml(order.note)}</p>
              </div>`
            : ''
        }

        <ul class="checkout-summary-items">
          ${(order.items || [])
            .map((item) => {
              const p = getProduct(item.productId);
              const thumb = p ? `assets/img/products/${p.images[0]}-480.webp` : '';
              return `
                <li class="checkout-summary-item">
                  ${thumb ? `<img class="checkout-summary-item__thumb" src="${escapeHtml(thumb)}" alt="" width="56" height="70" loading="lazy" decoding="async">` : ''}
                  <div>
                    <p style="font-weight:500;">${escapeHtml(item.name || p?.name || '')}</p>
                    <p class="text-muted" style="font-size:var(--text-xs);">${escapeHtml(item.color)} &middot; ${escapeHtml(item.size)} &times; ${item.qty}</p>
                  </div>
                  <span class="summary-card__value">${escapeHtml(formatPrice((item.price || p?.price || 0) * item.qty))}</span>
                </li>
              `;
            })
            .join('')}
        </ul>

        <div class="summary-card__rows">
          <div class="summary-card__row">
            <span class="text-muted">Subtotal</span>
            <span class="summary-card__value">${escapeHtml(formatPrice(order.totals?.subtotal || 0))}</span>
          </div>
          <div class="summary-card__row">
            <span class="text-muted">Shipping</span>
            <span class="summary-card__value">${(order.totals?.shipping || 0) === 0 ? 'Free' : escapeHtml(formatPrice(order.totals?.shipping || 0))}</span>
          </div>
          <div class="summary-card__row summary-card__row--total">
            <span>Total paid</span>
            <span class="summary-card__value">${escapeHtml(formatPrice(order.totals?.total || 0))}</span>
          </div>
        </div>
      </div>

      <div class="cluster">
        <a class="btn btn--primary btn--lg" href="track-order.html?order=${encodeURIComponent(order.id)}">Track this order</a>
        <a class="btn btn--secondary btn--lg" href="shop.html">Continue shopping</a>
        <a class="btn btn--ghost" href="account.html">View my orders</a>
      </div>
    </div>
  `;

  drawCheck(qs('[data-js="confirm-check-path"]', root));
}

function initPaymentGateway() {
  const root = qs('[data-js="gateway-root"]');
  if (!root) return;

  let pending = null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_PAYMENT_KEY);
    pending = raw ? JSON.parse(raw) : null;
  } catch {
    pending = null;
  }

  if (!pending) {
    root.innerHTML = `
      <div class="gateway-card" style="text-align:center;">
        <h1>No pending payment</h1>
        <p class="text-muted">Start from checkout and select a payment gateway to proceed.</p>
        <a class="btn btn--primary btn--full" href="checkout.html">Return to checkout</a>
      </div>
    `;
    return;
  }

  const isLive = pending.environment === 'live';
  document.title = `${pending.methodLabel} – Secure Payment`;

  root.innerHTML = `
    <div class="gateway-card">
      <div class="gateway-header">
        <div class="gateway-brand">
          <span class="gateway-badge" aria-hidden="true">${escapeHtml(pending.badge || 'PAY')}</span>
          <div>
            <h1 style="font-size:var(--text-xl);line-height:1.2;">${escapeHtml(pending.methodLabel)}</h1>
            <p class="text-muted" style="font-size:var(--text-xs);">Hosted merchant payment page</p>
          </div>
        </div>
        <span class="gateway-pill ${isLive ? 'gateway-pill--live' : ''}">${isLive ? 'Live' : 'Sandbox'}</span>
      </div>

      <div class="gateway-amount-box">
        <span class="text-muted" style="font-size:var(--text-xs);text-transform:uppercase;letter-spacing:0.06em;">Amount payable</span>
        <span class="gateway-amount-box__value">${escapeHtml(formatPrice(pending.totals?.total || 0))}</span>
      </div>

      <div class="gateway-meta">
        <div class="gateway-meta__row">
          <span class="text-muted">Merchant</span>
          <span>Wovenly</span>
        </div>
        ${
          pending.merchantAccount
            ? `<div class="gateway-meta__row">
                <span class="text-muted">Merchant account</span>
                <span>${escapeHtml(pending.merchantAccount)}</span>
              </div>`
            : ''
        }
        <div class="gateway-meta__row">
          <span class="text-muted">Order reference</span>
          <span>${escapeHtml(pending.ref)}</span>
        </div>
        <div class="gateway-meta__row">
          <span class="text-muted">Customer</span>
          <span>${escapeHtml(pending.shipping?.name || pending.shipping?.email || 'Guest')}</span>
        </div>
      </div>

      <div class="pay-info-note">
        <strong>Hosted gateway simulation:</strong> In production, ${escapeHtml(pending.methodLabel)} collects the payment here and sends the verified result back via API callback to redirect you automatically.
      </div>

      <div class="gateway-actions">
        <button type="button" class="btn btn--primary btn--lg btn--full" data-js="gw-simulate-success">
          <span class="btn__label">Simulate successful payment</span>
        </button>
        <button type="button" class="btn btn--fail-outline btn--lg btn--full" data-js="gw-simulate-fail">
          <span class="btn__label">Simulate failed / declined payment</span>
        </button>
        <button type="button" class="btn btn--ghost" data-js="gw-cancel" style="align-self:center;">
          Cancel &amp; return to checkout
        </button>
      </div>
    </div>
  `;

  qs('[data-js="gw-simulate-success"]', root)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    await fakeSubmit(btn, 700);
    const trxId = `TXN-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    placeOrder({
      items: pending.items || [],
      totals: pending.totals,
      shipping: pending.shipping,
      billing: pending.billing,
      paymentMethod: `${pending.methodLabel} (${trxId})`,
      note: pending.note || '',
    });
    try {
      window.sessionStorage.removeItem(PENDING_PAYMENT_KEY);
      window.sessionStorage.removeItem(FAILED_PAYMENT_KEY);
    } catch { /* ignore */ }
    window.location.href = pending.returnSuccessUrl || 'order-confirmation.html';
  });

  const redirectFailed = (reason, message) => {
    try {
      window.sessionStorage.setItem(
        FAILED_PAYMENT_KEY,
        JSON.stringify({
          ref: pending.ref,
          methodLabel: pending.methodLabel,
          total: pending.totals?.total || 0,
          environment: pending.environment,
          reason,
          message,
          timestamp: new Date().toISOString(),
        })
      );
      window.sessionStorage.removeItem(PENDING_PAYMENT_KEY);
    } catch { /* ignore */ }
    window.location.href = `${pending.returnFailUrl || 'order-failed.html'}?reason=${encodeURIComponent(reason)}`;
  };

  qs('[data-js="gw-simulate-fail"]', root)?.addEventListener('click', async (e) => {
    await fakeSubmit(e.currentTarget, 550);
    redirectFailed('declined', `Payment via ${pending.methodLabel} was declined or could not be verified by the gateway.`);
  });

  qs('[data-js="gw-cancel"]', root)?.addEventListener('click', () => {
    redirectFailed('cancelled', `You cancelled the ${pending.methodLabel} payment before completion.`);
  });
}

function initOrderFailed() {
  const root = qs('[data-js="order-failed-root"]');
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const queryReason = params.get('reason') || '';
  let info = null;
  try {
    const raw = window.sessionStorage.getItem(FAILED_PAYMENT_KEY);
    info = raw ? JSON.parse(raw) : null;
  } catch {
    info = null;
  }

  const reasonKey = queryReason || info?.reason || 'declined';
  const defaultMessages = {
    declined: 'The payment gateway did not confirm this transaction. No money was charged and your bag is still saved.',
    cancelled: 'You cancelled the payment before it was completed. Your items are still in your bag whenever you are ready.',
    timeout: 'The payment session timed out waiting for confirmation from the provider. Please try again.',
  };
  const message = info?.message || defaultMessages[reasonKey] || defaultMessages.declined;
  const formattedTime = info?.timestamp
    ? new Date(info.timestamp).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

  root.innerHTML = `
    <div class="confirm-wrap">
      <div class="confirm-icon confirm-icon--error" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6 6 18"/>
          <path d="m6 6 12 12"/>
        </svg>
      </div>
      <h1>Payment unsuccessful</h1>
      <p class="text-muted">Your order was not placed. No payment has been captured and your bag items are safely kept.</p>

      <div class="confirm-card">
        <div class="pay-fail-banner">${escapeHtml(message)}</div>

        <div class="confirm-meta-grid">
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Payment status</p>
            <p style="margin-block-start:4px;"><span class="gateway-pill gateway-pill--error">${reasonKey === 'cancelled' ? 'Cancelled' : reasonKey === 'timeout' ? 'Timed out' : 'Failed'}</span></p>
          </div>
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Attempted method</p>
            <p style="font-size:var(--text-sm);font-weight:600;">${escapeHtml(info?.methodLabel || 'Online payment')}</p>
          </div>
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Reference</p>
            <p style="font-size:var(--text-sm);font-weight:500;">${escapeHtml(info?.ref || '—')}</p>
          </div>
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Attempted amount</p>
            <p style="font-size:var(--text-sm);font-weight:600;">${info?.total ? escapeHtml(formatPrice(info.total)) : '—'}</p>
          </div>
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Date &amp; time</p>
            <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(formattedTime)}</p>
          </div>
        </div>
      </div>

      <div class="cluster">
        <a class="btn btn--primary btn--lg" href="checkout.html">Try payment again</a>
        <a class="btn btn--secondary btn--lg" href="cart.html">Review bag</a>
        <a class="btn btn--ghost" href="contact.html">Contact support</a>
      </div>
    </div>
  `;
}

if (document.body.classList.contains('page-checkout')) {
  initCheckout();
} else if (document.body.classList.contains('page-payment-gateway')) {
  initPaymentGateway();
} else if (document.body.classList.contains('page-order-confirmation')) {
  initOrderConfirmation();
} else if (document.body.classList.contains('page-order-failed')) {
  initOrderFailed();
}
