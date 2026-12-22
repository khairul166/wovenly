/**
 * Wovenly — Global entry point loaded on every page.
 * Renders shared layout, binds delegated cart/wishlist/overlay controls, and syncs live state.
 */

import { AUTO_OPEN_BAG } from './config.js';
import { getProduct } from './data/products.js';
import { flyToBag, initLightReveals, initMagneticButtons, initScrollProgress, popHeart } from './animations.js';
import {
  initBackToTop,
  initCookieNotice,
  initNewsletterForms,
  openQuickView,
  renderFooter,
  renderHeader,
  renderMiniBag,
  renderOverlays,
  syncHeaderCounts,
} from './layout.js';
import { addToCart, cartCount, isWished, toggleWishlist } from './store.js';
import { announce, closeOverlay, iconSvg, initLazyMedia, openOverlay, qs, qsa, showToast } from './ui.js';

function syncWishlistButtons() {
  qsa('[data-js="toggle-wishlist"]').forEach((btn) => {
    const id = btn.dataset.productId;
    const wished = isWished(id);
    const product = getProduct(id);
    btn.setAttribute('aria-pressed', String(wished));
    if (product) {
      btn.setAttribute('aria-label', `${wished ? 'Remove from wishlist' : 'Save to wishlist'}: ${product.name}`);
    }
    btn.innerHTML = iconSvg(wished ? 'heart-filled' : 'heart');
  });
}

const CHECK_DRAW_SVG =
  '<svg class="add-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

function handleQuickAdd(btn) {
  if (btn.dataset.busy === '1') return;
  const productId = btn.dataset.productId;
  const product = getProduct(productId);
  if (!product) return;

  if (product.sizes.length > 1 && btn.dataset.quickView === 'true') {
    openQuickView(productId, btn);
    return;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const originalHtml = btn.innerHTML;
  btn.dataset.busy = '1';

  const card = btn.closest('.product-card');
  const selectedSize = card?.dataset.selectedSize || (product.sizes.includes('M') ? 'M' : product.sizes[0]);
  const selectedColor = card?.dataset.selectedColor || product.colors[0]?.key;

  const commitAdd = () => {
    addToCart({ productId, size: selectedSize, color: selectedColor });
    flyToBag(btn, `assets/img/products/${product.images[0]}-480.webp`);

    btn.classList.remove('is-adding');
    btn.classList.add('is-added');
    btn.innerHTML = `${CHECK_DRAW_SVG}<span class="product-card__quick-label">Added</span>`;

    const total = cartCount();
    announce(`Added ${product.name} to bag. ${total} ${total === 1 ? 'item' : 'items'} in bag.`);

    if (AUTO_OPEN_BAG) {
      openOverlay(qs('[data-js="mini-bag-drawer"]'), btn);
    }

    setTimeout(() => {
      btn.classList.remove('is-added');
      btn.innerHTML = originalHtml;
      delete btn.dataset.busy;
    }, 1150);
  };

  if (reduced) {
    commitAdd();
    return;
  }

  btn.classList.add('is-adding');
  btn.innerHTML = '<span class="add-mini-spinner" aria-hidden="true"></span><span class="product-card__quick-label">Adding</span>';
  setTimeout(commitAdd, 240);
}

function bindGlobalDelegation() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="close-overlay"]')) {
      closeOverlay(true);
      return;
    }

    if (
      e.target.classList?.contains('modal') &&
      e.target.classList.contains('is-open') &&
      e.target.dataset.closeOnly !== 'true'
    ) {
      closeOverlay(true);
      return;
    }

    const openMenuBtn = e.target.closest('[data-js="open-menu"]');
    if (openMenuBtn) {
      openOverlay(qs('[data-js="mobile-menu-drawer"]'), openMenuBtn);
      return;
    }

    const openSearchBtn = e.target.closest('[data-js="open-search"]');
    if (openSearchBtn) {
      openOverlay(qs('[data-js="search-overlay"]'), openSearchBtn);
      return;
    }

    const openBagBtn = e.target.closest('[data-js="open-bag"]');
    if (openBagBtn) {
      openOverlay(qs('[data-js="mini-bag-drawer"]'), openBagBtn);
      return;
    }

    const wishBtn = e.target.closest('[data-js="toggle-wishlist"]');
    if (wishBtn) {
      e.preventDefault();
      const id = wishBtn.dataset.productId;
      const wished = toggleWishlist(id);
      const product = getProduct(id);
      popHeart(wishBtn);
      if (product) {
        const msg = wished ? `Saved ${product.name} to wishlist.` : `Removed ${product.name} from wishlist.`;
        announce(msg);
        showToast(msg);
      }
      return;
    }

    const cardColorBtn = e.target.closest('[data-js="card-color"]');
    if (cardColorBtn) {
      e.preventDefault();
      const card = cardColorBtn.closest('.product-card');
      if (card) {
        card.dataset.selectedColor = cardColorBtn.dataset.colorKey;
        qsa('[data-js="card-color"]', card).forEach((b) => {
          const active = b === cardColorBtn;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-pressed', String(active));
        });
      }
      return;
    }

    const cardSizeBtn = e.target.closest('[data-js="card-size"]');
    if (cardSizeBtn) {
      e.preventDefault();
      const card = cardSizeBtn.closest('.product-card');
      if (card) {
        card.dataset.selectedSize = cardSizeBtn.dataset.size;
        qsa('[data-js="card-size"]', card).forEach((b) => {
          const active = b === cardSizeBtn;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-pressed', String(active));
        });
      }
      return;
    }

    const quickAddBtn = e.target.closest('[data-js="quick-add"]');
    if (quickAddBtn) {
      e.preventDefault();
      handleQuickAdd(quickAddBtn);
      return;
    }

    const quickViewBtn = e.target.closest('[data-js="open-quick-view"]');
    if (quickViewBtn) {
      e.preventDefault();
      openQuickView(quickViewBtn.dataset.productId, quickViewBtn);
    }
  });

  document.addEventListener('cart:change', () => {
    renderMiniBag();
    syncHeaderCounts({ bumpBag: true });
  });

  document.addEventListener('wishlist:change', () => {
    syncWishlistButtons();
    syncHeaderCounts({ bumpWish: true });
  });
}

function init() {
  renderHeader();
  renderFooter();
  renderOverlays();
  initNewsletterForms(document);
  initBackToTop();
  initCookieNotice();
  initScrollProgress();
  initLightReveals();
  initMagneticButtons();
  initLazyMedia();
  bindGlobalDelegation();
}

init();
