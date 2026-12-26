/**
 * Wovenly — Account dashboard controller (account.html).
 * Protected demo route: redirects unauthenticated visitors to login.html?next=account.html.
 */

import { initBangladeshAddressSelector } from '../data/bd-locations.js';
import { bindFormValidation, fakeSubmit, initPasswordToggles } from '../forms.js';
import { getPhoneValue, initPhoneInput } from '../phone-input.js';
import { addToCart, getOrders, getUser, logout, updateUser, wishlistCount } from '../store.js';
import { closeOverlay, escapeHtml, formatPrice, iconSvg, openOverlay, qs, qsa, showToast } from '../ui.js';

const user = getUser();
if (!user) {
  window.location.replace('login.html?next=account.html');
}

let activeTab = 'overview';
let dbOrders = null;
const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

function getAccountOrders() {
  return Array.isArray(dbOrders) ? dbOrders : getOrders();
}

async function hydrateAccountFromDb() {
  if (!csrfToken) return;
  try {
    const [ordRes, addrRes] = await Promise.all([
      fetch('/api/v1/my-orders', { credentials: 'same-origin', headers: { Accept: 'application/json' } }),
      fetch('/api/v1/my-addresses', { credentials: 'same-origin', headers: { Accept: 'application/json' } }),
    ]);
    if (ordRes.ok) {
      const ordData = await ordRes.json();
      if (Array.isArray(ordData.orders)) dbOrders = ordData.orders;
    }
    if (addrRes.ok) {
      const addrData = await addrRes.json();
      if (Array.isArray(addrData.addresses)) {
        updateUser({ addresses: addrData.addresses });
      }
    }
    renderTabContent();
  } catch {
    // Keep existing cached state if offline
  }
}

function renderTabContent() {
  const currentUser = getUser();
  const panel = qs('[data-js="account-panel"]');
  if (!panel || !currentUser) return;

  const orders = getAccountOrders();
  const saved = wishlistCount();

  qsa('[data-js="account-tab"]').forEach((btn) => {
    const active = btn.dataset.tab === activeTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  if (activeTab === 'overview') {
    const latest = orders[0];
    panel.innerHTML = `
      <div>
        <h2>Hello, ${escapeHtml(currentUser.name)}</h2>
        <p class="text-muted">Manage your recent orders, saved addresses, and account details.</p>
      </div>
      <div class="account-stats">
        <div class="stat-tile">
          <span class="text-muted" style="font-size:var(--text-xs);">Orders placed</span>
          <span class="stat-tile__val">${orders.length}</span>
        </div>
        <div class="stat-tile">
          <span class="text-muted" style="font-size:var(--text-xs);">Saved wishlist</span>
          <span class="stat-tile__val">${saved}</span>
        </div>
        <div class="stat-tile">
          <span class="text-muted" style="font-size:var(--text-xs);">Saved addresses</span>
          <span class="stat-tile__val">${(currentUser.addresses || []).length}</span>
        </div>
      </div>
      ${
        latest
          ? `<div class="order-card">
              <div class="order-card__head">
                <div>
                  <strong>Latest order ${escapeHtml(latest.id)}</strong>
                  <p class="text-muted" style="font-size:var(--text-xs);">${new Date(latest.createdAt).toLocaleDateString()}</p>
                </div>
                <span class="badge badge--new">${escapeHtml(latest.status)}</span>
              </div>
              <p class="text-muted" style="font-size:var(--text-sm);">${(latest.items || []).length} piece(s) &middot; Total ${escapeHtml(formatPrice(latest.totals?.total || 0))}</p>
            </div>`
          : `<p class="text-muted">You haven't placed an order yet. <a href="shop.html" style="text-decoration:underline;color:var(--color-fern);">Explore the collection</a>.</p>`
      }
    `;
    return;
  }

  if (activeTab === 'orders') {
    if (!orders.length) {
      panel.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon">${iconSvg('bag', 'icon--lg')}</div>
          <h2>No orders yet</h2>
          <p class="empty-state__text">When you place an order, you'll be able to track status and reorder here.</p>
          <a class="btn btn--primary" href="shop.html">Shop new in</a>
        </div>
      `;
      return;
    }

    panel.innerHTML = `
      <h2>Order history</h2>
      <div class="stack">
        ${orders
          .map(
            (o) => `
          <article class="order-card">
            <div class="order-card__head">
              <div>
                <strong>${escapeHtml(o.id)}</strong>
                <p class="text-muted" style="font-size:var(--text-xs);">${new Date(o.createdAt).toLocaleDateString()} &middot; ${escapeHtml(o.shipping?.method || 'Standard')}</p>
              </div>
              <div class="cluster">
                <span class="badge badge--new">${escapeHtml(o.status)}</span>
                <span class="price__current">${escapeHtml(formatPrice(o.totals?.total || 0))}</span>
              </div>
            </div>
            <ul class="stack" style="gap:var(--space-2);font-size:var(--text-sm);">
              ${(o.items || [])
                .map(
                  (it) =>
                    `<li class="cluster" style="justify-content:space-between;"><span>${escapeHtml(it.name || it.productId)} (${escapeHtml(it.size)}, &times;${it.qty})</span><span>${escapeHtml(formatPrice((it.price || 0) * it.qty))}</span></li>`
                )
                .join('')}
            </ul>
            ${
              o.note
                ? `<p class="text-muted" style="font-size:var(--text-xs);"><strong>Order note:</strong> ${escapeHtml(o.note)}</p>`
                : ''
            }
            <div class="cluster">
              <a class="btn btn--secondary btn--sm" href="track-order.html?order=${encodeURIComponent(o.id)}">Track parcel</a>
              <button type="button" class="btn btn--ghost btn--sm" data-js="buy-again" data-order-id="${escapeHtml(o.id)}">Buy again</button>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;
    return;
  }

  if (activeTab === 'addresses') {
    const list = currentUser.addresses || [];
    panel.innerHTML = `
      <div class="cluster" style="justify-content:space-between;">
        <h2>Saved addresses</h2>
        <button type="button" class="btn btn--primary btn--sm" data-js="open-add-address">Add address</button>
      </div>
      <div class="address-grid">
        ${list
          .map(
            (a) => `
          <article class="address-card">
            <div class="cluster" style="justify-content:space-between;">
              <strong>${escapeHtml(a.label || 'Address')}</strong>
              ${a.isDefault ? '<span class="badge badge--new">Default</span>' : ''}
            </div>
            <p style="font-size:var(--text-sm);">${escapeHtml(a.name)}</p>
            <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(a.line1)}, ${escapeHtml(a.city)} ${escapeHtml(a.area)} ${escapeHtml(a.postal)}</p>
            <p class="text-muted" style="font-size:var(--text-sm);">${escapeHtml(a.country)}</p>
            <div class="address-card__actions">
              ${!a.isDefault ? `<button type="button" class="btn btn--ghost btn--sm" data-js="set-default-addr" data-id="${escapeHtml(a.id)}">Set default</button>` : ''}
              <button type="button" class="btn btn--ghost btn--sm" data-js="delete-addr" data-id="${escapeHtml(a.id)}">Remove</button>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;
    return;
  }

  if (activeTab === 'profile') {
    panel.innerHTML = `
      <h2>Profile details</h2>
      <form class="stack" data-js="profile-form">
        <div class="form-grid-2">
          <div class="field">
            <label class="field__label" for="prof-name">Full name</label>
            <input id="prof-name" class="field__input" type="text" name="name" required value="${escapeHtml(currentUser.name || '')}" aria-describedby="prof-name-err">
            <p id="prof-name-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
          </div>
          <div class="field">
            <label class="field__label" for="prof-email">Email</label>
            <input id="prof-email" class="field__input" type="email" name="email" required value="${escapeHtml(currentUser.email || '')}" aria-describedby="prof-email-err">
            <p id="prof-email-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label class="field__label" for="prof-phone">Phone (optional)</label>
            <input id="prof-phone" class="field__input" type="tel" name="phone" value="${escapeHtml(currentUser.phone || '')}">
          </div>
          <div class="field">
            <label class="field__label" for="prof-bday">Birthday (optional)</label>
            <input id="prof-bday" class="field__input" type="date" name="birthday" value="${escapeHtml(currentUser.birthday || '')}">
          </div>
        </div>
        <div>
          <button type="submit" class="btn btn--primary"><span class="btn__label">Save changes</span></button>
        </div>
      </form>
    `;
    const form = qs('[data-js="profile-form"]', panel);
    const phoneInput = qs('#prof-phone', form);
    initPhoneInput(phoneInput);
    bindFormValidation(form, async () => {
      const btn = qs('button[type="submit"]', form);
      const fd = new FormData(form);
      const payload = {
        name: String(fd.get('name') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        phone: getPhoneValue(phoneInput) || String(fd.get('phone') || '').trim(),
        birthday: String(fd.get('birthday') || ''),
      };
      const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');

      if (csrf) {
        btn.disabled = true;
        btn.classList.add('is-loading');
        try {
          const res = await fetch('/api/v1/auth/profile', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-CSRF-TOKEN': csrf,
            },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            const firstErr = data.errors ? Object.values(data.errors).flat()[0] : null;
            showToast(firstErr || data.error || data.message || 'Could not save profile.', 'error');
            return;
          }
          updateUser({
            name: data.user?.name ?? payload.name,
            email: data.user?.email ?? payload.email,
            phone: data.user?.phone ?? payload.phone,
            birthday: payload.birthday,
          });
          showToast('Profile saved.');
        } catch {
          showToast('Network error while saving profile.', 'error');
        } finally {
          btn.disabled = false;
          btn.classList.remove('is-loading');
        }
        return;
      }

      await fakeSubmit(btn, 550);
      updateUser(payload);
      showToast('Profile saved.');
    });
    return;
  }

  if (activeTab === 'security') {
    panel.innerHTML = `
      <h2>Security</h2>
      <form class="stack" data-js="security-form" style="max-width:440px;">
        <div class="field">
          <label class="field__label" for="sec-current">Current password</label>
          <input id="sec-current" class="field__input" type="password" autocomplete="current-password" minlength="8" required aria-describedby="sec-cur-err">
          <p id="sec-cur-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
        </div>
        <div class="field">
          <label class="field__label" for="sec-new">New password</label>
          <div class="field__password-wrap">
            <input id="sec-new" class="field__input" type="password" autocomplete="new-password" minlength="8" required aria-describedby="sec-new-err">
            <button type="button" class="field__password-toggle" data-js="toggle-password" aria-controls="sec-new" aria-pressed="false" aria-label="Show password">${iconSvg('eye', 'icon--sm')}</button>
          </div>
          <p id="sec-new-err" class="field__error" data-js="field-error" aria-live="polite" hidden></p>
        </div>
        <div>
          <button type="submit" class="btn btn--primary"><span class="btn__label">Update password</span></button>
        </div>
      </form>
      <div style="padding-block-start:var(--space-4);border-block-start:1px solid var(--color-stone);">
        <button type="button" class="btn btn--danger btn--sm" data-js="signout-all">Sign out of all devices</button>
      </div>
    `;
    initPasswordToggles(panel);
    const form = qs('[data-js="security-form"]', panel);
    bindFormValidation(form, async () => {
      const btn = qs('button[type="submit"]', form);
      const currentPassword = qs('#sec-current', form)?.value || '';
      const newPassword = qs('#sec-new', form)?.value || '';

      if (csrfToken) {
        btn.disabled = true;
        btn.classList.add('is-loading');
        try {
          const res = await fetch('/api/v1/auth/password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-CSRF-TOKEN': csrfToken,
            },
            body: JSON.stringify({ current_password: currentPassword, password: newPassword }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            const firstErr = data.errors ? Object.values(data.errors).flat()[0] : null;
            showToast(firstErr || data.error || data.message || 'Could not update password.', 'error');
            return;
          }
          form.reset();
          showToast(data.message || 'Password updated.');
        } catch {
          showToast('Network error while updating password.', 'error');
        } finally {
          btn.disabled = false;
          btn.classList.remove('is-loading');
        }
        return;
      }

      await fakeSubmit(btn, 600);
      form.reset();
      showToast('Password updated (demo).');
    });
  }
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-js="account-tab"]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      renderTabContent();
      return;
    }

    if (e.target.closest('[data-js="account-logout"]')) {
      logout();
      showToast('You signed out.');
      window.location.href = 'index.html';
      return;
    }

    const buyAgain = e.target.closest('[data-js="buy-again"]');
    if (buyAgain) {
      const order = getAccountOrders().find((o) => o.id === buyAgain.dataset.orderId);
      if (order) {
        (order.items || []).forEach((it) =>
          addToCart({ productId: it.productId, size: it.size, color: it.color, qty: it.qty })
        );
        showToast('Order pieces added back to your bag.');
      }
      return;
    }

    const openAddr = e.target.closest('[data-js="open-add-address"]');
    if (openAddr) {
      openOverlay(qs('[data-js="address-modal"]'), openAddr);
      return;
    }

    const delAddr = e.target.closest('[data-js="delete-addr"]');
    if (delAddr) {
      const id = delAddr.dataset.id;
      if (csrfToken) {
        fetch(`/api/v1/my-addresses/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrfToken },
        })
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.addresses)) updateUser({ addresses: d.addresses });
            renderTabContent();
            showToast('Address removed.');
          })
          .catch(() => showToast('Could not remove address.', 'error'));
        return;
      }
      const cur = getUser();
      updateUser({ addresses: (cur.addresses || []).filter((a) => a.id !== id) });
      renderTabContent();
      showToast('Address removed.');
      return;
    }

    const defAddr = e.target.closest('[data-js="set-default-addr"]');
    if (defAddr) {
      const id = defAddr.dataset.id;
      if (csrfToken) {
        fetch(`/api/v1/my-addresses/${encodeURIComponent(id)}/default`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrfToken },
        })
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.addresses)) updateUser({ addresses: d.addresses });
            renderTabContent();
            showToast('Default address updated.');
          })
          .catch(() => showToast('Could not update default address.', 'error'));
        return;
      }
      const cur = getUser();
      updateUser({
        addresses: (cur.addresses || []).map((a) => ({ ...a, isDefault: a.id === id })),
      });
      renderTabContent();
      showToast('Default address updated.');
      return;
    }

    if (e.target.closest('[data-js="signout-all"]')) {
      if (csrfToken) {
        fetch('/api/v1/auth/logout-all', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrfToken },
        })
          .then(() => showToast('Signed out of all other devices.'))
          .catch(() => showToast('Could not sign out other devices.', 'error'));
        return;
      }
      logout();
      window.location.href = 'login.html';
    }
  });

  const addrForm = qs('[data-js="address-form"]');
  if (addrForm) {
    const addrCountry = qs('#addr-country', addrForm);

    initBangladeshAddressSelector({
      countryEl: addrCountry,
      divisionWrap: qs('[data-js="addr-division-wrap"]', addrForm),
      divisionEl: qs('#addr-division', addrForm),
      districtEl: qs('#addr-area', addrForm),
      cityEl: qs('#addr-city', addrForm),
      postalEl: qs('#addr-postal', addrForm),
      intlCityEl: qs('#addr-intl-city', addrForm),
      intlDistrictEl: qs('#addr-intl-area', addrForm),
      intlPostalEl: qs('#addr-intl-postal', addrForm),
      bdFieldsWrap: qs('[data-js="addr-bd-fields"]', addrForm),
      intlFieldsWrap: qs('[data-js="addr-intl-fields"]', addrForm),
      initial: { country: 'Bangladesh', division: 'Dhaka', area: 'Dhaka' },
    });

    bindFormValidation(addrForm, async () => {
      const fd = new FormData(addrForm);
      const cur = getUser();
      const nextAddr = {
        label: String(fd.get('label') || 'Home'),
        name: String(fd.get('name') || cur.name),
        line1: String(fd.get('line1') || ''),
        division: String(fd.get('division') || ''),
        city: String(fd.get('city') || ''),
        area: String(fd.get('area') || ''),
        postal: String(fd.get('postal') || ''),
        country: String(fd.get('country') || 'Bangladesh'),
        isDefault: (cur.addresses || []).length === 0,
      };

      if (csrfToken) {
        try {
          const res = await fetch('/api/v1/my-addresses', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-CSRF-TOKEN': csrfToken,
            },
            body: JSON.stringify(nextAddr),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            const firstErr = data.errors ? Object.values(data.errors).flat()[0] : null;
            showToast(firstErr || data.error || 'Could not save address.', 'error');
            return;
          }
          if (Array.isArray(data.addresses)) updateUser({ addresses: data.addresses });
        } catch {
          showToast('Network error while saving address.', 'error');
          return;
        }
      } else {
        updateUser({ addresses: [...(cur.addresses || []), { id: `addr_${Date.now()}`, ...nextAddr }] });
      }

      addrForm.reset();
      addrCountry.value = 'Bangladesh';
      addrCountry.dispatchEvent(new Event('change'));
      closeOverlay(true);
      renderTabContent();
      showToast('Address added.');
    });
  }
}

if (user) {
  bindEvents();
  renderTabContent();
  hydrateAccountFromDb();
}
