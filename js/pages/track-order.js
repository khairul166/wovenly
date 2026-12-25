/**
 * Wovenly — Order Tracking page controller (track-order.html).
 * Looks up real local orders from wv:orders plus a built-in demo shipment (WV-100245),
 * syncs ?order= URL parameter, renders milestone timeline & courier scan log.
 */

import { getProduct } from '../data/products.js';
import { bindFormValidation, fakeSubmit } from '../forms.js';
import { getOrders } from '../store.js';
import { escapeHtml, formatPrice, iconSvg, qs, showToast } from '../ui.js';

const DEMO_ORDER = {
  id: 'WV-100245',
  createdAt: '2026-12-06T14:20:00Z',
  status: 'in_transit',
  carrier: 'UPS Carbon Neutral',
  trackingNumber: '1Z999WV1002458821',
  eta: 'Thu, Dec 10 · by 6:00 PM',
  shipping: {
    name: 'Alex Rivera',
    email: 'alex@wovenly.example',
    street: '214 NW Flanders St',
    city: 'Portland',
    area: 'OR',
    postal: '97209',
    country: 'United States',
    method: 'Standard shipping',
  },
  items: [
    { productId: 'relaxed-linen-shirt', name: 'Relaxed linen shirt', color: 'sage', size: 'M', qty: 1, price: 6800 },
    { productId: 'heavy-canvas-everyday-tote', name: 'Heavy canvas everyday tote', color: 'oatmeal', size: 'One size', qty: 1, price: 5400 },
  ],
  totals: { subtotal: 12200, discount: 0, shipping: 0, tax: 976, total: 13176 },
  events: [
    { title: 'Arrived at regional sorting facility', location: 'Seattle, WA', time: 'Dec 8, 2026 · 08:42 AM' },
    { title: 'Departed Wovenly studio carrier hub', location: 'Portland, OR', time: 'Dec 7, 2026 · 05:15 PM' },
    { title: 'Packed in recycled paper parcel', location: 'Wovenly Studio, Portland', time: 'Dec 7, 2026 · 11:05 AM' },
    { title: 'Order confirmed & payment authorized', location: 'Online store', time: 'Dec 6, 2026 · 02:20 PM' },
  ],
};

function buildOrderView(order) {
  if (order.id === DEMO_ORDER.id && order.events) return order;

  const created = new Date(order.createdAt || Date.now());
  const updated = new Date(order.updatedAt || order.createdAt || Date.now());
  const etaDate = new Date(created.getTime() + 4 * 24 * 60 * 60 * 1000);
  const formattedCreated = created.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const formattedUpdated = updated.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const formattedEta = etaDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const status = String(order.status || 'processing').toLowerCase();
  const methodLabel = order.shippingMethod || order.shipping?.method || 'Standard Delivery';
  const isPickup = /pickup/i.test(methodLabel);
  const realTracking = String(order.trackingRef || '').trim();
  const dest = [order.shipping?.city, order.shipping?.area, order.shipping?.country].filter(Boolean).join(', ') || 'Destination address';

  const events = [];
  if (status === 'cancelled') {
    events.push({ title: 'Order cancelled', location: 'Store admin update', time: formattedUpdated });
    events.push({ title: 'Order confirmed & received', location: 'Online store', time: formattedCreated });
  } else {
    if (status === 'delivered') {
      events.push({ title: 'Delivered to customer', location: dest, time: formattedUpdated });
    }
    if (status === 'shipped' || status === 'in_transit' || status === 'delivered') {
      events.push({
        title: `Handed over to ${methodLabel}${realTracking ? ` (${realTracking})` : ''}`,
        location: dest,
        time: formattedUpdated,
      });
    }
    if (status === 'packed' || status === 'shipped' || status === 'in_transit' || status === 'delivered') {
      events.push({
        title: 'Packed with care & quality checked',
        location: 'Fulfillment center',
        time: status === 'packed' ? `${formattedUpdated} · In progress` : formattedCreated,
      });
    } else {
      events.push({
        title: 'Preparing order for dispatch',
        location: 'Fulfillment center',
        time: `${formattedCreated} · In progress`,
      });
    }
    events.push({ title: 'Order confirmed & received', location: 'Online store', time: formattedCreated });
  }

  let etaText = `${formattedEta} · estimated`;
  if (isPickup) etaText = 'Ready within 24 hours';
  else if (status === 'delivered') etaText = `Delivered ${formattedUpdated}`;
  else if (status === 'cancelled') etaText = 'Cancelled';

  return {
    ...order,
    status,
    carrier: methodLabel,
    trackingNumber: realTracking || 'Pending dispatch',
    eta: etaText,
    events,
  };
}

function getStepIndex(status) {
  if (status === 'delivered') return 3;
  if (status === 'out_for_delivery' || status === 'in_transit' || status === 'shipped') return 2;
  if (status === 'packed') return 1;
  if (status === 'cancelled') return -1;
  return 0;
}

function statusBadgeLabel(status) {
  if (status === 'delivered') return { text: 'Delivered', cls: 'badge--new' };
  if (status === 'in_transit' || status === 'shipped') return { text: 'Shipped', cls: 'badge--sale' };
  if (status === 'packed') return { text: 'Packed', cls: 'badge--new' };
  if (status === 'cancelled') return { text: 'Cancelled', cls: 'badge--sale' };
  return { text: 'Processing', cls: 'badge--new' };
}

function findOrder(orderId, email = '') {
  const cleanId = orderId.trim().toUpperCase();
  const cleanEmail = email.trim().toLowerCase();
  const saved = getOrders();
  const all = [...saved, DEMO_ORDER];

  const found = all.find((o) => o.id.toUpperCase() === cleanId);
  if (!found) return null;
  if (cleanEmail && found.shipping?.email && found.shipping.email.toLowerCase() !== cleanEmail) {
    return null;
  }
  return buildOrderView(found);
}

function renderQuickChips() {
  const wrap = qs('[data-js="track-quick-chips"]');
  if (!wrap) return;

  const recent = getOrders().slice(0, 3);
  const chips = [
    ...recent.map((o) => ({ id: o.id, label: `Your order ${o.id}` })),
    { id: DEMO_ORDER.id, label: `Demo order ${DEMO_ORDER.id}` },
  ];

  wrap.innerHTML = chips
    .map(
      (c) =>
        `<button type="button" class="chip" data-js="quick-order" data-order-id="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
    )
    .join('');
}

function renderOrderResult(order, searchedId) {
  const resultEl = qs('[data-js="track-result"]');
  if (!resultEl) return;

  if (!order) {
    resultEl.hidden = false;
    resultEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state__icon">${iconSvg('search', 'icon--lg')}</div>
        <h2>We couldn't find order ${escapeHtml(searchedId)}</h2>
        <p class="empty-state__text">Double-check the order number from your confirmation email (for example, WV-100245) or check your email spelling.</p>
        <button type="button" class="btn btn--primary" data-js="quick-order" data-order-id="${DEMO_ORDER.id}">Load demo order ${DEMO_ORDER.id}</button>
      </div>
    `;
    return;
  }

  const currentIdx = getStepIndex(order.status);
  const badge = statusBadgeLabel(order.status);

  const milestones = [
    { title: 'Order confirmed', sub: 'Received at studio' },
    { title: 'Packed with care', sub: 'Quality checked' },
    { title: 'In transit', sub: order.carrier },
    { title: 'Delivered', sub: order.shipping?.city ? `To ${order.shipping.city}` : 'At your door' },
  ];

  resultEl.hidden = false;
  resultEl.innerHTML = `
    <div class="stack">
      <section class="track-card" aria-labelledby="track-status-heading">
        <div class="track-card__head">
          <div>
            <p class="text-muted" style="font-size:var(--text-xs);">Order number</p>
            <h2 id="track-status-heading">${escapeHtml(order.id)}</h2>
          </div>
          <span class="badge ${badge.cls}">${escapeHtml(badge.text)}</span>
        </div>

        <div class="track-eta">
          <div>
            <p class="track-eta__label">Estimated arrival</p>
            <p class="track-eta__date">${escapeHtml(order.eta)}</p>
          </div>
          <div class="track-carrier">
            <span class="text-muted">${escapeHtml(order.carrier)}:</span>
            <span class="track-carrier__code">${escapeHtml(order.trackingNumber)}</span>
            <button type="button" class="btn btn--secondary btn--sm" data-js="copy-tracking" data-code="${escapeHtml(order.trackingNumber)}">Copy</button>
          </div>
        </div>

        <ol class="track-steps" aria-label="Shipment milestones">
          ${milestones
            .map((step, i) => {
              const isDone = i < currentIdx || (i === 3 && currentIdx === 3);
              const isCurrent = i === currentIdx && currentIdx < 3;
              const cls = isDone ? 'is-done' : isCurrent ? 'is-current' : '';
              return `
                <li class="track-step ${cls}">
                  <span class="track-step__dot" aria-hidden="true">${isDone ? iconSvg('check', 'icon--sm') : i + 1}</span>
                  <div>
                    <p class="track-step__title">${escapeHtml(step.title)}</p>
                    <p class="track-step__sub">${escapeHtml(step.sub)}</p>
                  </div>
                </li>
              `;
            })
            .join('')}
        </ol>
      </section>

      <section class="track-card" aria-labelledby="track-activity-heading">
        <h2 id="track-activity-heading">Shipment activity</h2>
        <ol class="track-log">
          ${(order.events || [])
            .map(
              (ev) => `
            <li class="track-log__item">
              <p class="track-log__title">${escapeHtml(ev.title)}</p>
              <p class="track-log__meta">${escapeHtml(ev.location)} &middot; ${escapeHtml(ev.time)}</p>
            </li>
          `
            )
            .join('')}
        </ol>
      </section>
    </div>

    <aside class="summary-card" aria-label="Tracked order summary">
      <h2>Items in this parcel</h2>

      <ul class="track-items">
        ${(order.items || [])
          .map((item) => {
            const p = getProduct(item.productId);
            const thumb = p ? `assets/img/products/${p.images[0]}-480.webp` : '';
            return `
              <li class="track-item">
                ${thumb ? `<img class="track-item__thumb" src="${escapeHtml(thumb)}" alt="" width="56" height="70" loading="lazy" decoding="async">` : ''}
                <div>
                  <a href="product.html?id=${encodeURIComponent(item.productId)}" style="font-weight:500;">${escapeHtml(item.name || p?.name || item.productId)}</a>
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
          <span class="text-muted">Delivering to</span>
          <span style="text-align:end;font-size:var(--text-xs);">${escapeHtml(order.shipping?.name || '')}<br>${escapeHtml(order.shipping?.city || '')} ${escapeHtml(order.shipping?.area || '')}</span>
        </div>
        <div class="summary-card__row">
          <span class="text-muted">Method</span>
          <span class="summary-card__value">${escapeHtml(order.shipping?.method || 'Standard shipping')}</span>
        </div>
        <div class="summary-card__row summary-card__row--total">
          <span>Order total</span>
          <span class="summary-card__value">${escapeHtml(formatPrice(order.totals?.total || 0))}</span>
        </div>
      </div>

      ${
        order.note
          ? `<div style="padding:var(--space-3);border-radius:var(--radius-sm);background-color:var(--color-paper);border:1px solid var(--color-stone);">
              <p class="text-muted" style="font-size:var(--text-xs);">Order note</p>
              <p style="font-size:var(--text-sm);">${escapeHtml(order.note)}</p>
            </div>`
          : ''
      }

      <div class="track-help">
        <a class="btn btn--secondary btn--sm btn--full" href="contact.html">Need help with this order?</a>
        <a class="btn btn--ghost btn--sm" href="shipping-returns.html" style="align-self:center;">Shipping &amp; 30-day returns</a>
      </div>
    </aside>
  `;
}

async function runLookup(orderId, email = '') {
  const cleanId = orderId.trim().toUpperCase();
  const url = `${window.location.pathname}?order=${encodeURIComponent(cleanId)}`;
  window.history.replaceState(null, '', url);

  // Always check live Laravel DB first so status updates show instantly in any browser
  if (cleanId) {
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(cleanId)}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (res.ok) {
        const liveOrder = await res.json();
        renderOrderResult(buildOrderView(liveOrder), cleanId);
        return;
      }
    } catch {}
  }

  const found = findOrder(cleanId, email);
  renderOrderResult(found, cleanId);
}

function initTrackOrder() {
  renderQuickChips();

  const form = qs('[data-js="track-form"]');
  const orderInput = qs('#track-order-id');
  const emailInput = qs('#track-email');

  if (form) {
    bindFormValidation(form, async () => {
      const btn = qs('button[type="submit"]', form);
      await fakeSubmit(btn, 550);
      runLookup(orderInput?.value || '', emailInput?.value || '');
      qs('[data-js="track-result"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.addEventListener('click', async (e) => {
    const quick = e.target.closest('[data-js="quick-order"]');
    if (quick) {
      const id = quick.dataset.orderId || DEMO_ORDER.id;
      if (orderInput) orderInput.value = id;
      if (emailInput) emailInput.value = '';
      runLookup(id);
      qs('[data-js="track-result"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const copyBtn = e.target.closest('[data-js="copy-tracking"]');
    if (copyBtn) {
      const code = copyBtn.dataset.code || '';
      try {
        await navigator.clipboard.writeText(code);
        showToast('Tracking number copied.');
      } catch {
        showToast(`Tracking number: ${code}`);
      }
    }
  });

  // Auto-load if ?order= is in URL
  const params = new URLSearchParams(window.location.search);
  const initialOrder = params.get('order');
  if (initialOrder && orderInput) {
    orderInput.value = initialOrder;
    runLookup(initialOrder);
  }
}

initTrackOrder();
