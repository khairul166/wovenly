/**
 * Wovenly — Wishlist page controller (wishlist.html).
 * Renders saved pieces (or shared ?ids= list), move-all-to-bag, and shareable link copy.
 */

import { getProduct } from '../data/products.js';
import { staggerCards } from '../animations.js';
import { addToCart, getWishlist, isWished } from '../store.js';
import { announce, iconSvg, qs, renderProductCard, showToast } from '../ui.js';

function getDisplayedIds() {
  const params = new URLSearchParams(window.location.search);
  const shared = params.get('ids');
  if (shared) {
    return shared.split(',').filter((id) => Boolean(getProduct(id)));
  }
  return getWishlist();
}

function renderWishlist() {
  const grid = qs('[data-js="wishlist-grid"]');
  const countEl = qs('[data-js="wishlist-heading-count"]');
  const barEl = qs('[data-js="wishlist-bar"]');
  if (!grid) return;

  const ids = getDisplayedIds();
  const products = ids.map((id) => getProduct(id)).filter(Boolean);

  if (countEl) {
    countEl.textContent = `${products.length} ${products.length === 1 ? 'saved piece' : 'saved pieces'}`;
  }

  if (!products.length) {
    if (barEl) barEl.hidden = true;
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state__icon">${iconSvg('heart', 'icon--lg')}</div>
        <h2>Your wishlist is empty</h2>
        <p class="empty-state__text">Save pieces you love and find them here whenever you're ready.</p>
        <a class="btn btn--primary" href="shop.html">Explore the collection</a>
      </div>
    `;
    return;
  }

  if (barEl) barEl.hidden = false;
  grid.innerHTML = products.map((p) => renderProductCard(p, { wishlisted: isWished(p.id) })).join('');
  staggerCards(grid);
}

function bindEvents() {
  qs('[data-js="move-all-bag"]')?.addEventListener('click', () => {
    const ids = getDisplayedIds();
    if (!ids.length) return;
    ids.forEach((id) => {
      const p = getProduct(id);
      if (!p) return;
      const size = p.sizes.includes('M') ? 'M' : p.sizes[0];
      addToCart({ productId: p.id, size, color: p.colors[0]?.key });
    });
    const msg = `Added ${ids.length} ${ids.length === 1 ? 'piece' : 'pieces'} to your bag.`;
    announce(msg);
    showToast(msg);
  });

  qs('[data-js="share-wishlist"]')?.addEventListener('click', async () => {
    const ids = getDisplayedIds();
    const url = `${window.location.origin}${window.location.pathname}?ids=${encodeURIComponent(ids.join(','))}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Wishlist link copied to clipboard.');
    } catch {
      showToast('Copy the URL from your browser address bar to share.');
    }
  });

  document.addEventListener('wishlist:change', renderWishlist);
}

bindEvents();
renderWishlist();
