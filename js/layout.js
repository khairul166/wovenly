/**
 * Wovenly — Shared site shell rendered on every page: header, footer, mobile menu,
 * search overlay, mini-bag drawer, quick-view modal, cookie notice, and back-to-top.
 */

import { ANNOUNCEMENT_MESSAGE, BRAND, POPULAR_SEARCHES } from './config.js';
import { CATEGORIES, PRODUCTS, getCategoryCounts, getProduct, queryProducts } from './data/products.js';
import { bumpBadge, flyToBag } from './animations.js';
import { bindFormValidation, fakeSubmit } from './forms.js';
import {
  addToCart,
  cartCount,
  cartLineKey,
  cartTotals,
  dismissAnnouncement,
  getCart,
  getConsent,
  isAnnouncementDismissed,
  removeFromCart,
  setConsent,
  updateQty,
  wishlistCount,
} from './store.js';
import {
  announce,
  closeOverlay,
  debounce,
  escapeHtml,
  formatPrice,
  iconSvg,
  initAccordions,
  loadDeferredMedia,
  openOverlay,
  qs,
  qsa,
  renderRating,
  showToast,
} from './ui.js';

function brandLockupMarkup(reversed = false) {
  const bg = reversed ? '#F7F7F5' : '#2E6B58';
  const stroke = reversed ? '#2E6B58' : '#F7F7F5';
  const mod = reversed ? 'brand brand--reversed' : 'brand';
  return `
    <a class="${mod}" href="index.html" aria-label="${escapeHtml(BRAND.name)} home">
      <svg class="brand__mark" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="${bg}"/>
        <path d="M9 14l5.5 14L20 17l5.5 11L31 14" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="31" cy="9" r="3" fill="#E9A23B"/>
      </svg>
      <span>${escapeHtml(BRAND.wordmark)}</span>
    </a>
  `;
}

function isCurrentPath(href) {
  const path = window.location.pathname;
  if (href === 'index.html') return path === '/' || path.endsWith('/index.html');
  return path.endsWith(`/${href}`) || path === href;
}

export function renderHeader() {
  const slot = qs('#site-header');
  if (!slot) return;

  if (document.body.classList.contains('page-checkout')) {
    slot.innerHTML = `
      <header class="site-header" data-js="site-header">
        <div class="container site-header__bar">
          <div>${brandLockupMarkup(false)}</div>
          <p class="cluster text-muted" style="justify-self:center;font-size:var(--text-sm);" aria-label="Secure checkout">
            ${iconSvg('lock', 'icon--sm')}
            <span class="checkout-header__secure-text">Secure checkout</span>
          </p>
          <div class="site-header__actions">
            <a class="btn btn--ghost btn--sm" href="cart.html">Back to bag</a>
          </div>
        </div>
      </header>
    `;
    return;
  }

  const showAnnouncement = !isAnnouncementDismissed();
  const bagQty = cartCount();
  const wishQty = wishlistCount();
  const catCounts = getCategoryCounts();

  const megaPreviewData = {
    all: {
      title: 'All wardrobe staples',
      sub: `${PRODUCTS.filter((p) => p.status !== 'draft' && p.active !== false).length} small-batch pieces`,
      img: 'assets/img/hero/hero-main-480.webp',
      href: 'shop.html',
    },
    shirts: {
      title: 'European linen & oxford shirts',
      sub: `${catCounts.shirts || 0} breathable silhouettes`,
      img: 'assets/img/categories/shirts-480.webp',
      href: 'shop.html?category=shirts',
    },
    trousers: {
      title: 'Tailored & wide-leg trousers',
      sub: `${catCounts.trousers || 0} relaxed fits`,
      img: 'assets/img/categories/trousers-480.webp',
      href: 'shop.html?category=trousers',
    },
    outerwear: {
      title: 'Chore jackets & light coats',
      sub: `${catCounts.outerwear || 0} three-season layers`,
      img: 'assets/img/categories/outerwear-480.webp',
      href: 'shop.html?category=outerwear',
    },
    accessories: {
      title: 'Canvas totes & merino wraps',
      sub: `${catCounts.accessories || 0} daily carry staples`,
      img: 'assets/img/categories/accessories-480.webp',
      href: 'shop.html?category=accessories',
    },
  };

  slot.innerHTML = `
    ${
      showAnnouncement
        ? `
      <div class="announcement" data-js="announcement">
        <div class="container announcement__inner">
          <p class="announcement__text">
            <span class="announcement__dot" aria-hidden="true"></span>
            <span>${escapeHtml(ANNOUNCEMENT_MESSAGE)}</span>
          </p>
          <button type="button" class="announcement__close" data-js="dismiss-announcement" aria-label="Dismiss announcement">
            ${iconSvg('close', 'icon--sm')}
          </button>
        </div>
      </div>
    `
        : ''
    }
    <div class="mega-menu-backdrop" data-js="mega-backdrop"></div>
    <header class="site-header" data-js="site-header">
      <div class="container site-header__bar">
        <div class="site-header__left">
          <button type="button" class="btn--icon site-header__menu-btn" data-js="open-menu" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-menu-drawer">
            ${iconSvg('menu', 'icon--lg')}
          </button>
          <div class="site-header__brand-desktop">${brandLockupMarkup(false)}</div>
        </div>

        <div class="site-header__brand-mobile">${brandLockupMarkup(false)}</div>

        <nav class="site-header__nav" aria-label="Primary">
          <ul class="nav-list">
            <li class="nav-item nav-item--mega" data-js="shop-dropdown-item">
              <a class="nav-link" href="shop.html" data-js="shop-dropdown-trigger" aria-haspopup="true" aria-expanded="false" ${isCurrentPath('shop.html') ? 'aria-current="page"' : ''}>
                <span>Shop</span>
                ${iconSvg('chevron-down', 'icon--sm nav-link__chevron')}
              </a>
              <div class="mega-menu" data-js="shop-dropdown-panel" aria-label="Shop categories">
                <div class="container mega-menu__inner">
                  <div>
                    <p class="mega-menu__title">Categories</p>
                    <ul class="mega-menu__list">
                      <li>
                        <a class="mega-menu__cat-link is-active" href="shop.html" data-js="mega-cat" data-cat="all">
                          <span>All pieces</span>
                          <span class="mega-menu__cat-count">${PRODUCTS.filter((p) => p.status !== 'draft' && p.active !== false).length}</span>
                        </a>
                      </li>
                      ${CATEGORIES.map(
                        (c) => `
                        <li>
                          <a class="mega-menu__cat-link" href="shop.html?category=${encodeURIComponent(c.id)}" data-js="mega-cat" data-cat="${escapeHtml(c.id)}">
                            <span>${escapeHtml(c.name)}</span>
                            <span class="mega-menu__cat-count">${catCounts[c.id] || 0}</span>
                          </a>
                        </li>
                      `
                      ).join('')}
                    </ul>
                  </div>

                  <div>
                    <p class="mega-menu__title">Curated edits</p>
                    <ul class="mega-menu__list">
                      <li><a class="mega-menu__link" href="shop.html?tag=new">New arrivals <span class="badge badge--new">New</span></a></li>
                      <li><a class="mega-menu__link" href="shop.html?tag=bestseller">Best sellers</a></li>
                      <li><a class="mega-menu__link" href="shop.html?q=linen">The linen edit</a></li>
                      <li><a class="mega-menu__link" href="shop.html?sort=price-asc">Seasonal offers <span class="badge badge--sale">Sale</span></a></li>
                      <li><a class="mega-menu__link" href="index.html#shop-the-look">Shop the look</a></li>
                    </ul>
                  </div>

                  <div>
                    <p class="mega-menu__title">Natural fibres</p>
                    <ul class="mega-menu__list">
                      <li><a class="mega-menu__link" href="shop.html?q=linen">Normandy flax linen</a></li>
                      <li><a class="mega-menu__link" href="shop.html?q=cotton">GOTS organic cotton</a></li>
                      <li><a class="mega-menu__link" href="shop.html?q=merino">RWS extra-fine merino</a></li>
                      <li><a class="mega-menu__link" href="shop.html?q=canvas">18 oz unbleached canvas</a></li>
                      <li><a class="mega-menu__link" href="about.html#materials">Traceability &amp; mills</a></li>
                    </ul>
                  </div>

                  <a class="mega-menu__feature" href="${megaPreviewData.all.href}" data-js="mega-preview-link">
                    <div class="mega-menu__feature-media">
                      <img class="mega-menu__feature-img" data-js="mega-preview-img" src="${megaPreviewData.all.img}" alt="Selected category preview" width="240" height="300" loading="lazy" decoding="async">
                    </div>
                    <div class="mega-menu__feature-meta">
                      <span class="mega-menu__feature-caption" data-js="mega-preview-title">${escapeHtml(megaPreviewData.all.title)}</span>
                      <span class="mega-menu__feature-sub" data-js="mega-preview-sub">${escapeHtml(megaPreviewData.all.sub)}</span>
                    </div>
                  </a>

                  <a class="mega-menu__feature mega-menu__feature--tinted" href="shop.html?q=linen">
                    <div class="mega-menu__feature-media">
                      <img class="mega-menu__feature-img" src="assets/img/ui/editorial-linen-480.webp" alt="The linen edit campaign" width="240" height="300" loading="lazy" decoding="async">
                    </div>
                    <div class="mega-menu__feature-meta">
                      <span class="mega-menu__feature-caption">The linen edit</span>
                      <span class="mega-menu__feature-sub">Explore the seasonal story</span>
                    </div>
                  </a>
                </div>
                <div class="mega-menu__bar">
                  <div class="container mega-menu__bar-inner">
                    <span>Free shipping over $75 &middot; 30-day easy returns &middot; Code WELCOME10 for 10% off</span>
                    <div class="mega-menu__bar-links">
                      <a class="mega-menu__bar-link" href="track-order.html">Track order</a>
                      <a class="mega-menu__bar-link" href="shipping-returns.html">Shipping guide</a>
                      <a class="mega-menu__bar-link" href="faq.html">Sizing &amp; FAQ</a>
                    </div>
                  </div>
                </div>
              </div>
            </li>
            <li class="nav-item">
              <a class="nav-link" href="shop.html?tag=new">New in</a>
            </li>
            <li class="nav-item">
              <a class="nav-link" href="index.html#shop-the-look">Lookbook</a>
            </li>
            <li class="nav-item">
              <a class="nav-link" href="about.html" ${isCurrentPath('about.html') ? 'aria-current="page"' : ''}>About</a>
            </li>
            <li class="nav-item">
              <a class="nav-link" href="contact.html" ${isCurrentPath('contact.html') ? 'aria-current="page"' : ''}>Contact</a>
            </li>
          </ul>
        </nav>

        <div class="site-header__actions">
          <button type="button" class="btn--icon" data-js="open-search" aria-label="Search products">
            ${iconSvg('search', 'icon--lg')}
          </button>
          <a class="btn--icon site-header__account-desktop" href="account.html" aria-label="Your account">
            ${iconSvg('user', 'icon--lg')}
          </a>
          <a class="btn--icon" href="wishlist.html" aria-label="Wishlist">
            ${iconSvg('heart', 'icon--lg')}
            <span class="count-badge ${wishQty === 0 ? 'is-empty' : ''}" data-js="wishlist-count">${wishQty}</span>
          </a>
          <button type="button" class="btn--icon" data-js="open-bag" aria-label="Open shopping bag" aria-controls="mini-bag-drawer">
            ${iconSvg('bag', 'icon--lg')}
            <span class="count-badge ${bagQty === 0 ? 'is-empty' : ''}" data-js="bag-count">${bagQty}</span>
          </button>
        </div>
      </div>
    </header>
  `;

  wireHeaderInteractions(slot, megaPreviewData);
}

function wireHeaderInteractions(slot, megaPreviewData = {}) {
  const headerEl = qs('[data-js="site-header"]', slot);
  const megaBackdrop = qs('[data-js="mega-backdrop"]', slot);
  const megaPanel = qs('[data-js="shop-dropdown-panel"]', slot);

  const syncMegaTop = () => {
    if (!headerEl || !megaPanel) return;
    const rect = headerEl.getBoundingClientRect();
    megaPanel.style.setProperty('--mega-top', `${Math.round(rect.bottom)}px`);
  };

  const dismissBtn = qs('[data-js="dismiss-announcement"]', slot);
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      dismissAnnouncement();
      qs('[data-js="announcement"]', slot)?.remove();
      syncMegaTop();
    });
  }

  const dropdownItem = qs('[data-js="shop-dropdown-item"]', slot);
  const dropdownTrigger = qs('[data-js="shop-dropdown-trigger"]', slot);
  if (dropdownItem && dropdownTrigger) {
    let closeTimer = null;
    const setOpen = (open) => {
      clearTimeout(closeTimer);
      if (open) {
        syncMegaTop();
        loadDeferredMedia(megaPanel);
      }
      dropdownItem.classList.toggle('is-open', open);
      dropdownTrigger.setAttribute('aria-expanded', String(open));
      if (megaBackdrop) megaBackdrop.classList.toggle('is-open', open);
    };

    dropdownItem.addEventListener('mouseenter', () => setOpen(true));
    dropdownItem.addEventListener('mouseleave', () => {
      closeTimer = setTimeout(() => setOpen(false), 140);
    });
    dropdownItem.addEventListener('focusin', () => setOpen(true));
    dropdownItem.addEventListener('focusout', (e) => {
      if (!dropdownItem.contains(e.relatedTarget)) setOpen(false);
    });
    dropdownItem.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        dropdownTrigger.focus();
      } else if (e.key === 'ArrowDown' && document.activeElement === dropdownTrigger) {
        e.preventDefault();
        setOpen(true);
        qs('[data-js="mega-cat"]', dropdownItem)?.focus();
      }
    });
    megaBackdrop?.addEventListener('click', () => setOpen(false));

    // Live hover/focus preview swap inside Mega Menu
    const previewLink = qs('[data-js="mega-preview-link"]', dropdownItem);
    const previewImg = qs('[data-js="mega-preview-img"]', dropdownItem);
    const previewTitle = qs('[data-js="mega-preview-title"]', dropdownItem);
    const previewSub = qs('[data-js="mega-preview-sub"]', dropdownItem);
    const catLinks = qsa('[data-js="mega-cat"]', dropdownItem);

    const updatePreview = (catKey) => {
      const info = megaPreviewData[catKey];
      if (!info) return;
      catLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.cat === catKey));
      if (previewLink) previewLink.href = info.href;
      if (previewImg) previewImg.src = info.img;
      if (previewTitle) previewTitle.textContent = info.title;
      if (previewSub) previewSub.textContent = info.sub;
    };

    catLinks.forEach((link) => {
      link.addEventListener('mouseenter', () => updatePreview(link.dataset.cat));
      link.addEventListener('focus', () => updatePreview(link.dataset.cat));
    });
  }

  // Sticky header scroll shadow via passive listener + rAF
  if (headerEl) {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        headerEl.classList.toggle('is-scrolled', window.scrollY > 8);
        if (dropdownItem?.classList.contains('is-open')) syncMegaTop();
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
}

export function renderFooter() {
  const slot = qs('#site-footer');
  if (!slot) return;

  const year = new Date().getFullYear();

  slot.innerHTML = `
    <footer class="site-footer">
      <div class="container">
        <div class="site-footer__top">
          <div class="site-footer__newsletter-copy">
            <h2 class="site-footer__newsletter-title">Quiet notes, new releases</h2>
            <p class="site-footer__newsletter-text">Seasonal dispatches and early access to small-batch restocks. No clutter.</p>
          </div>
          <form class="newsletter-form" data-js="newsletter-form" data-theme="dark">
            <div class="newsletter-form__row">
              <div class="field newsletter-form__field">
                <label class="visually-hidden" for="footer-newsletter-email">Email address</label>
                <input
                  id="footer-newsletter-email"
                  class="field__input field__input--dark"
                  type="email"
                  name="email"
                  autocomplete="email"
                  placeholder="name@example.com"
                  required
                  data-error-required="Enter your email address."
                  aria-describedby="footer-newsletter-error"
                >
                <p id="footer-newsletter-error" class="field__error field__error--dark" data-js="field-error" aria-live="polite" hidden></p>
              </div>
              <button type="submit" class="btn btn--primary">
                <span class="btn__label">Subscribe</span>
              </button>
            </div>
          </form>
        </div>

        <div class="site-footer__main">
          <div class="site-footer__brand">
            ${brandLockupMarkup(true)}
            <p class="site-footer__blurb">${escapeHtml(BRAND.blurb)}</p>
          </div>

          <div>
            <button type="button" class="site-footer__accordion-trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="footer-col-shop">
              <span>Shop</span>
              ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
            </button>
            <div id="footer-col-shop" class="accordion__panel site-footer__col-panel">
              <div class="accordion__body">
                <ul class="site-footer__links">
                  <li><a class="site-footer__link" href="shop.html?tag=new">New arrivals</a></li>
                  <li><a class="site-footer__link" href="shop.html?category=shirts">Shirts</a></li>
                  <li><a class="site-footer__link" href="shop.html?category=trousers">Trousers</a></li>
                  <li><a class="site-footer__link" href="shop.html?category=outerwear">Outerwear</a></li>
                  <li><a class="site-footer__link" href="shop.html?category=accessories">Accessories</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div>
            <button type="button" class="site-footer__accordion-trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="footer-col-help">
              <span>Help</span>
              ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
            </button>
            <div id="footer-col-help" class="accordion__panel site-footer__col-panel">
              <div class="accordion__body">
                <ul class="site-footer__links">
                  <li><a class="site-footer__link" href="shipping-returns.html">Shipping &amp; returns</a></li>
                  <li><a class="site-footer__link" href="faq.html">FAQ</a></li>
                  <li><a class="site-footer__link" href="contact.html">Contact us</a></li>
                  <li><a class="site-footer__link" href="track-order.html">Track an order</a></li>
                  <li><a class="site-footer__link" href="wishlist.html">Saved wishlist</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div>
            <button type="button" class="site-footer__accordion-trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="footer-col-company">
              <span>Company</span>
              ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
            </button>
            <div id="footer-col-company" class="accordion__panel site-footer__col-panel">
              <div class="accordion__body">
                <ul class="site-footer__links">
                  <li><a class="site-footer__link" href="about.html">About ${escapeHtml(BRAND.name)}</a></li>
                  <li><a class="site-footer__link" href="about.html#materials">Materials &amp; craft</a></li>
                  <li><a class="site-footer__link" href="privacy.html">Privacy policy</a></li>
                  <li><a class="site-footer__link" href="terms.html">Terms of service</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div class="site-footer__contact">
            <p class="site-footer__col-title">Studio &amp; support</p>
            <a class="site-footer__contact-item" href="mailto:${escapeHtml(BRAND.email)}">
              ${iconSvg('mail', 'icon--sm')}
              <span>${escapeHtml(BRAND.email)}</span>
            </a>
            <a class="site-footer__contact-item" href="tel:${escapeHtml(BRAND.phone.replace(/[^+\d]/g, ''))}">
              ${iconSvg('phone', 'icon--sm')}
              <span>${escapeHtml(BRAND.phone)}</span>
            </a>
            <p class="site-footer__contact-item">
              ${iconSvg('map-pin', 'icon--sm')}
              <span>${escapeHtml(BRAND.address)}</span>
            </p>
            <div class="site-footer__social">
              <a class="site-footer__social-link" href="${escapeHtml(BRAND.social.instagram)}" target="_blank" rel="noopener noreferrer" aria-label="Instagram">${iconSvg('instagram')}</a>
              <a class="site-footer__social-link" href="${escapeHtml(BRAND.social.facebook)}" target="_blank" rel="noopener noreferrer" aria-label="Facebook">${iconSvg('facebook')}</a>
              <a class="site-footer__social-link" href="${escapeHtml(BRAND.social.youtube)}" target="_blank" rel="noopener noreferrer" aria-label="YouTube">${iconSvg('youtube')}</a>
              <a class="site-footer__social-link" href="${escapeHtml(BRAND.social.tiktok)}" target="_blank" rel="noopener noreferrer" aria-label="TikTok">${iconSvg('tiktok')}</a>
            </div>
          </div>
        </div>

        <div class="site-footer__bottom">
          <p>&copy; ${year} ${escapeHtml(BRAND.name)}. All rights reserved.</p>
          <div class="site-footer__payments" aria-label="Accepted payment methods">
            <span class="payment-pill">Visa</span>
            <span class="payment-pill">Mastercard</span>
            <span class="payment-pill">Amex</span>
            <span class="payment-pill">Apple Pay</span>
          </div>
          <div class="site-footer__legal">
            <a href="privacy.html">Privacy</a>
            <a href="terms.html">Terms</a>
          </div>
        </div>
      </div>
    </footer>
  `;

  initAccordions(slot);
}

export function renderOverlays() {
  if (qs('[data-js="overlays-root"]')) return;

  const root = document.createElement('div');
  root.dataset.js = 'overlays-root';
  root.innerHTML = `
    <div class="backdrop" data-js="backdrop"></div>

    <!-- Mobile navigation drawer -->
    <aside id="mobile-menu-drawer" class="drawer drawer--left" data-js="mobile-menu-drawer" role="dialog" aria-modal="true" aria-label="Site navigation" aria-hidden="true">
      <div class="drawer__header">
        <span class="drawer__title">Menu</span>
        <button type="button" class="btn--icon" data-js="close-overlay" aria-label="Close navigation menu">
          ${iconSvg('close')}
        </button>
      </div>
      <div class="drawer__body">
        <nav aria-label="Mobile navigation">
          <ul class="mobile-nav__list">
            <li><a class="mobile-nav__link" href="shop.html"><span>Shop all</span>${iconSvg('chevron-right', 'icon--sm')}</a></li>
            <li><a class="mobile-nav__link" href="shop.html?tag=new"><span>New in</span>${iconSvg('chevron-right', 'icon--sm')}</a></li>
            <li><a class="mobile-nav__link" href="index.html#categories" data-js="close-overlay"><span>Collections</span>${iconSvg('chevron-right', 'icon--sm')}</a></li>
            <li><a class="mobile-nav__link" href="about.html"><span>About</span>${iconSvg('chevron-right', 'icon--sm')}</a></li>
            <li><a class="mobile-nav__link" href="contact.html"><span>Contact</span>${iconSvg('chevron-right', 'icon--sm')}</a></li>
          </ul>
        </nav>
        <div class="mobile-nav__secondary">
          <a class="mobile-nav__sub-link" href="account.html">${iconSvg('user')}<span>Account</span></a>
          <a class="mobile-nav__sub-link" href="wishlist.html">${iconSvg('heart')}<span>Saved wishlist</span></a>
          <a class="mobile-nav__sub-link" href="track-order.html">${iconSvg('map-pin')}<span>Track an order</span></a>
          <a class="mobile-nav__sub-link" href="shipping-returns.html">${iconSvg('truck')}<span>Shipping &amp; returns</span></a>
          <a class="mobile-nav__sub-link" href="faq.html">${iconSvg('message-circle')}<span>Help &amp; FAQ</span></a>
        </div>
      </div>
    </aside>

    <!-- Search overlay -->
    <section id="search-overlay" class="search-overlay" data-js="search-overlay" role="dialog" aria-modal="true" aria-label="Search products" aria-hidden="true">
      <div class="container">
        <form class="search-overlay__bar" data-js="search-form" action="shop.html" method="get">
          <div class="search-overlay__field">
            <span class="search-overlay__icon">${iconSvg('search')}</span>
            <label class="visually-hidden" for="site-search-input">Search products</label>
            <input id="site-search-input" class="search-overlay__input" type="search" name="q" placeholder="Search shirts, trousers, linen, totes..." autocomplete="off" data-js="search-input">
          </div>
          <button type="button" class="btn--icon" data-js="close-overlay" aria-label="Close search">
            ${iconSvg('close')}
          </button>
        </form>
        <div class="search-overlay__section" data-js="search-popular">
          <p class="search-overlay__heading">Popular searches</p>
          <div class="search-overlay__chips">
            ${POPULAR_SEARCHES.map((term) => `<button type="button" class="chip" data-js="popular-search" data-term="${escapeHtml(term)}">${escapeHtml(term)}</button>`).join('')}
          </div>
        </div>
        <div class="search-overlay__section" data-js="search-results-wrap" hidden>
          <p class="search-overlay__heading" data-js="search-results-heading">Suggestions</p>
          <div class="search-overlay__results" data-js="search-results"></div>
        </div>
      </div>
    </section>

    <!-- Mini-bag drawer -->
    <aside id="mini-bag-drawer" class="drawer drawer--right" data-js="mini-bag-drawer" role="dialog" aria-modal="true" aria-label="Your bag" aria-hidden="true">
      <div class="drawer__header">
        <h2 class="drawer__title" data-js="mini-bag-title">Your bag (0)</h2>
        <button type="button" class="btn--icon" data-js="close-overlay" aria-label="Close bag">
          ${iconSvg('close')}
        </button>
      </div>
      <div class="shipping-meter" data-js="shipping-meter">
        <p class="shipping-meter__text" data-js="shipping-meter-text"></p>
        <div class="shipping-meter__track">
          <div class="shipping-meter__fill" data-js="shipping-meter-fill"></div>
        </div>
      </div>
      <div class="drawer__body" data-js="mini-bag-body"></div>
      <div class="drawer__footer" data-js="mini-bag-footer" hidden>
        <div class="mini-bag__subtotal">
          <span>Subtotal</span>
          <span class="mini-bag__subtotal-value" data-js="mini-bag-subtotal">$0.00</span>
        </div>
        <p class="mini-bag__note">Shipping and taxes calculated at checkout.</p>
        <a class="btn btn--primary btn--full" href="checkout.html">Checkout</a>
        <a class="btn btn--secondary btn--full" href="cart.html">View bag</a>
      </div>
    </aside>

    <!-- Quick view modal -->
    <div id="quick-view-modal" class="modal" data-js="quick-view-modal" data-close-only="true" role="dialog" aria-modal="true" aria-label="Quick view" aria-hidden="true">
      <div class="modal__dialog">
        <button type="button" class="btn--icon modal__close" data-js="close-overlay" aria-label="Close quick view">
          ${iconSvg('close')}
        </button>
        <div data-js="quick-view-content"></div>
      </div>
    </div>

    <!-- Full-screen dark photo zoom lightbox -->
    <div id="photo-zoom-lightbox" class="photo-zoom" data-js="photo-zoom" role="dialog" aria-modal="true" aria-label="Product photo zoom" aria-hidden="true">
      <button type="button" class="photo-zoom__close" data-js="pz-close" aria-label="Close photo zoom">
        ${iconSvg('close')}
      </button>
      <button type="button" class="photo-zoom__nav photo-zoom__nav--prev" data-js="pz-prev" aria-label="Previous photo">
        ${iconSvg('chevron-left')}
      </button>
      <figure class="photo-zoom__figure">
        <div class="photo-zoom__frame" data-js="pz-frame">
          <img class="photo-zoom__img" data-js="pz-img" src="assets/img/products/linen-shirt-sage-front-800.webp" alt="" width="800" height="1000" decoding="async">
        </div>
        <figcaption class="photo-zoom__caption" data-js="pz-caption">1 of 1</figcaption>
      </figure>
      <button type="button" class="photo-zoom__nav photo-zoom__nav--next" data-js="pz-next" aria-label="Next photo">
        ${iconSvg('chevron-right')}
      </button>
    </div>
  `;

  document.body.appendChild(root);
  wireOverlays(root);
  renderMiniBag();
}

function wireOverlays(root) {
  qs('[data-js="backdrop"]', root)?.addEventListener('click', () => {
    if (qs('[data-close-only="true"].is-open')) return;
    closeOverlay(true);
  });
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="close-overlay"]')) {
      closeOverlay(true);
    }
  });

  // Live search suggestions (debounced 150ms, max 5)
  const searchInput = qs('[data-js="search-input"]', root);
  const popularWrap = qs('[data-js="search-popular"]', root);
  const resultsWrap = qs('[data-js="search-results-wrap"]', root);
  const resultsEl = qs('[data-js="search-results"]', root);
  const resultsHeading = qs('[data-js="search-results-heading"]', root);

  const runSearch = debounce((term) => {
    const clean = term.trim();
    if (!clean) {
      popularWrap.hidden = false;
      resultsWrap.hidden = true;
      resultsEl.innerHTML = '';
      return;
    }

    const matches = queryProducts({ q: clean, limit: 5 });
    popularWrap.hidden = true;
    resultsWrap.hidden = false;

    if (!matches.length) {
      resultsHeading.textContent = `No matches for "${clean}"`;
      resultsEl.innerHTML = '<p class="text-muted">Try searching for linen, trousers, chore jacket, or tote.</p>';
      return;
    }

    resultsHeading.textContent = `Suggestions (${matches.length})`;
    resultsEl.innerHTML = matches
      .map(
        (p) => `
        <a class="search-result" href="product.html?id=${encodeURIComponent(p.id)}">
          <img class="search-result__thumb" src="assets/img/products/${escapeHtml(p.images[0])}-480.webp" alt="" width="48" height="60" loading="lazy" decoding="async">
          <div class="search-result__info">
            <p class="search-result__name">${escapeHtml(p.name)}</p>
            <p class="search-result__cat">${escapeHtml(p.category)}</p>
          </div>
          <span class="price__current">${escapeHtml(formatPrice(p.price))}</span>
        </a>
      `
      )
      .join('');
  }, 150);

  if (searchInput) {
    searchInput.addEventListener('input', (e) => runSearch(e.target.value));
  }

  root.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-js="popular-search"]');
    if (!chip || !searchInput) return;
    searchInput.value = chip.dataset.term || '';
    searchInput.focus();
    runSearch(searchInput.value);
  });

  // Mini-bag qty / remove delegation
  const bagBody = qs('[data-js="mini-bag-body"]', root);
  if (bagBody) {
    bagBody.addEventListener('click', (e) => {
      const dec = e.target.closest('[data-js="bag-dec"]');
      const inc = e.target.closest('[data-js="bag-inc"]');
      const rem = e.target.closest('[data-js="bag-remove"]');

      const showBagShimmer = (btn, action) => {
        const row = btn.closest('.mini-bag__item');
        const linePrice = row?.querySelector('.price__current');
        if (linePrice) linePrice.innerHTML = '<span class="skeleton skeleton--price" aria-hidden="true"></span>';
        const totalEl = document.querySelector('[data-js="mini-bag-subtotal"]');
        if (totalEl) totalEl.innerHTML = '<span class="skeleton skeleton--price skeleton--price-lg" aria-hidden="true"></span>';
        if (row) row.style.pointerEvents = 'none';
        setTimeout(action, 420);
      };

      if (dec) {
        showBagShimmer(dec, () => updateQty(dec.dataset.key, Number(dec.dataset.qty) - 1));
      } else if (inc) {
        showBagShimmer(inc, () => updateQty(inc.dataset.key, Number(inc.dataset.qty) + 1));
      } else if (rem) {
        showBagShimmer(rem, () => removeFromCart(rem.dataset.key));
        showToast('Removed item from your bag.');
      }
    });
  }
}

export function renderMiniBag() {
  const titleEl = qs('[data-js="mini-bag-title"]');
  const bodyEl = qs('[data-js="mini-bag-body"]');
  const footerEl = qs('[data-js="mini-bag-footer"]');
  const subtotalEl = qs('[data-js="mini-bag-subtotal"]');
  const meterWrap = qs('[data-js="shipping-meter"]');
  const meterText = qs('[data-js="shipping-meter-text"]');
  const meterFill = qs('[data-js="shipping-meter-fill"]');

  if (!bodyEl) return;

  const items = getCart();
  const totalQty = cartCount();
  const totals = cartTotals();

  if (titleEl) titleEl.textContent = `Your bag (${totalQty})`;

  if (meterWrap && meterText && meterFill) {
    let freeBarEnabled = true;
    try {
      const rawSet = window.localStorage.getItem('wv:admin:settings');
      if (rawSet) {
        const parsed = JSON.parse(rawSet);
        if (parsed?.shipping?.freeShippingBarEnabled === false) freeBarEnabled = false;
      }
    } catch {}
    meterWrap.hidden = !freeBarEnabled || items.length === 0;
    if (freeBarEnabled) {
      if (totals.remainingForFreeShipping > 0) {
        meterText.textContent = `You're ${formatPrice(totals.remainingForFreeShipping)} away from free shipping.`;
      } else {
        meterText.textContent = 'You unlocked free standard shipping.';
      }
      meterFill.style.transform = `scaleX(${totals.freeShippingProgress})`;
    }
  }

  if (!items.length) {
    footerEl.hidden = true;
    bodyEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">${iconSvg('bag', 'icon--lg')}</div>
        <h3>Your bag is empty</h3>
        <p class="empty-state__text">Explore everyday linen, organic cotton, and tailored pieces made to last.</p>
        <a class="btn btn--primary" href="shop.html" data-js="close-overlay">Continue shopping</a>
      </div>
    `;
    return;
  }

  footerEl.hidden = false;
  subtotalEl.textContent = formatPrice(totals.subtotal);

  bodyEl.innerHTML = `
    <ul class="mini-bag__list">
      ${items
        .map((item) => {
          const p = getProduct(item.productId);
          if (!p) return '';
          const colorObj = (p.colors || []).find((c) => c.key === item.color);
          const colorName = colorObj ? colorObj.name : item.color;
          const colorHex = colorObj?.hex || '';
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
          const key = cartLineKey(item);
          return `
            <li class="mini-bag__item">
              <img class="mini-bag__thumb" src="assets/img/products/${escapeHtml(p.images[0])}-480.webp" alt="${escapeHtml(p.alt)}" width="72" height="90" loading="lazy" decoding="async">
              <div class="mini-bag__info">
                <div class="mini-bag__top">
                  <a class="mini-bag__name" href="product.html?id=${encodeURIComponent(p.id)}">${escapeHtml(p.name)}</a>
                  <button type="button" class="mini-bag__remove" data-js="bag-remove" data-key="${escapeHtml(key)}" aria-label="Remove ${escapeHtml(p.name)}">
                    ${iconSvg('trash', 'icon--sm')}
                  </button>
                </div>
                <p class="mini-bag__meta" style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
                  ${colorName ? `<span style="display:inline-flex;align-items:center;gap:5px;">${escapeHtml(colorLabel)}:${colorHex ? `<span title="${escapeHtml(colorName)}" style="display:inline-block;width:12px;height:12px;border-radius:999px;background:${escapeHtml(colorHex)};border:1px solid var(--color-stone);" aria-label="${escapeHtml(colorName)}"></span>` : ` <span>${escapeHtml(colorName)}</span>`}</span>` : ''}
                  ${colorName && item.size ? `<span aria-hidden="true">&middot;</span>` : ''}
                  ${item.size ? `<span>${escapeHtml(sizeLabel)}: ${escapeHtml(item.size)}</span>` : ''}
                </p>
                <div class="mini-bag__bottom">
                  <div class="qty-stepper" aria-label="Quantity for ${escapeHtml(p.name)}">
                    <button type="button" class="qty-stepper__btn" data-js="bag-dec" data-key="${escapeHtml(key)}" data-qty="${item.qty}" aria-label="Decrease quantity">${iconSvg('minus', 'icon--sm')}</button>
                    <span class="qty-stepper__value">${item.qty}</span>
                    <button type="button" class="qty-stepper__btn" data-js="bag-inc" data-key="${escapeHtml(key)}" data-qty="${item.qty}" aria-label="Increase quantity">${iconSvg('plus', 'icon--sm')}</button>
                  </div>
                  <span class="price__current">${escapeHtml(formatPrice(p.price * item.qty))}</span>
                </div>
              </div>
            </li>
          `;
        })
        .join('')}
    </ul>
  `;
}

export function openQuickView(productId, triggerEl) {
  const product = getProduct(productId);
  const modal = qs('[data-js="quick-view-modal"]');
  const content = qs('[data-js="quick-view-content"]');
  if (!product || !modal || !content) return;

  const sourceCard = triggerEl?.closest?.('.product-card');
  const cardColor = sourceCard?.dataset.selectedColor;
  const cardSize = sourceCard?.dataset.selectedSize;
  let selectedColor =
    (cardColor && product.colors.some((c) => c.key === cardColor) ? cardColor : product.colors[0]?.key) || 'default';
  let selectedSize =
    (cardSize && product.sizes.includes(cardSize)
      ? cardSize
      : product.sizes.includes('M')
        ? 'M'
        : product.sizes[0]) || product.sizes[0];
  const initialColorObj = product.colors.find((c) => c.key === selectedColor) || product.colors[0];
  let qty = 1;
  const images = product.images?.length ? product.images : [];
  let slideIdx = 0;

  content.innerHTML = `
    <div class="quick-view">
      <div class="quick-view__gallery">
        <div class="quick-view__media" data-js="qv-stage" tabindex="0" aria-roledescription="carousel" aria-label="${escapeHtml(product.name)} photos">
          <div class="quick-view__track" data-js="qv-track" style="--slide-idx:0">
            ${images
              .map(
                (stem, i) => `
              <div class="quick-view__slide">
                <img
                  src="assets/img/products/${escapeHtml(stem)}-800.webp"
                  alt="${escapeHtml(product.alt)}${i > 0 ? ` — view ${i + 1}` : ''}"
                  width="480"
                  height="600"
                  loading="${i === 0 ? 'eager' : 'lazy'}"
                  decoding="async"
                >
              </div>
            `
              )
              .join('')}
          </div>
          <button type="button" class="quick-view__zoom-btn" data-js="qv-zoom" aria-label="Zoom product photo">
            ${iconSvg('expand', 'icon--sm')}
          </button>
          ${
            images.length > 1
              ? `
            <span class="quick-view__counter" data-js="qv-counter">1 / ${images.length}</span>
            <button type="button" class="quick-view__nav quick-view__nav--prev" data-js="qv-prev" aria-label="Previous image">
              ${iconSvg('chevron-left', 'icon--sm')}
            </button>
            <button type="button" class="quick-view__nav quick-view__nav--next" data-js="qv-next" aria-label="Next image">
              ${iconSvg('chevron-right', 'icon--sm')}
            </button>
            <div class="quick-view__dots" role="tablist" aria-label="Product images">
              ${images
                .map(
                  (_, i) => `
                <button type="button" class="quick-view__dot ${i === 0 ? 'is-active' : ''}" data-js="qv-slide-to" data-idx="${i}" aria-label="View image ${i + 1}" aria-pressed="${i === 0 ? 'true' : 'false'}"></button>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>
        ${
          images.length > 1
            ? `
          <div class="quick-view__thumbs">
            ${images
              .map(
                (stem, i) => `
              <button type="button" class="quick-view__thumb ${i === 0 ? 'is-active' : ''}" data-js="qv-slide-to" data-idx="${i}" aria-label="Show image ${i + 1}">
                <img src="assets/img/products/${escapeHtml(stem)}-480.webp" alt="" width="72" height="90" loading="lazy" decoding="async">
              </button>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </div>
      <div class="quick-view__details">
        <div>
          <h3>${escapeHtml(product.name)}</h3>
          ${renderRating(product.rating, product.reviewCount)}
        </div>
        <div class="price">
          <span class="price__current">${escapeHtml(formatPrice(product.price))}</span>
          ${product.comparePrice ? `<span class="price__old">${escapeHtml(formatPrice(product.comparePrice))}</span>` : ''}
        </div>
        <p class="text-muted">${escapeHtml(product.description)}</p>

        <div class="quick-view__group">
          <span class="quick-view__label">Color: <strong data-js="qv-color-name">${escapeHtml(initialColorObj?.name || '')}</strong></span>
          <div class="quick-view__swatches">
            ${product.colors
              .map(
                (c) => `
              <button type="button" class="swatch-btn ${c.key === selectedColor ? 'is-selected' : ''}" data-js="qv-color" data-color-key="${escapeHtml(c.key)}" data-color-name="${escapeHtml(c.name)}" aria-label="${escapeHtml(c.name)}">
                <span class="swatch-btn__fill" style="--swatch-color:${escapeHtml(c.hex)}"></span>
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="quick-view__group">
          <span class="quick-view__label">Size</span>
          <div class="quick-view__sizes">
            ${product.sizes
              .map(
                (s) => `
              <button type="button" class="size-chip ${s === selectedSize ? 'is-selected' : ''}" data-js="qv-size" data-size="${escapeHtml(s)}">${escapeHtml(s)}</button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="quick-view__actions">
          <div class="qty-stepper" aria-label="Quantity">
            <button type="button" class="qty-stepper__btn" data-js="qv-dec" aria-label="Decrease quantity">${iconSvg('minus', 'icon--sm')}</button>
            <span class="qty-stepper__value" data-js="qv-qty">1</span>
            <button type="button" class="qty-stepper__btn" data-js="qv-inc" aria-label="Increase quantity">${iconSvg('plus', 'icon--sm')}</button>
          </div>
          <button type="button" class="btn btn--primary btn--full" data-js="qv-add">
            <span class="btn__label">Add to bag</span>
          </button>
        </div>
        <a class="btn btn--ghost" href="product.html?id=${encodeURIComponent(product.id)}">View full details</a>
      </div>
    </div>
  `;

  const goToSlide = (nextIdx) => {
    if (images.length <= 1) return;
    slideIdx = (nextIdx + images.length) % images.length;
    const track = qs('[data-js="qv-track"]', content);
    if (track) track.style.setProperty('--slide-idx', String(slideIdx));
    const counter = qs('[data-js="qv-counter"]', content);
    if (counter) counter.textContent = `${slideIdx + 1} / ${images.length}`;
    qsa('[data-js="qv-slide-to"]', content).forEach((el) => {
      const active = Number(el.dataset.idx) === slideIdx;
      el.classList.toggle('is-active', active);
      if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', String(active));
    });
  };

  const stageEl = qs('[data-js="qv-stage"]', content);
  if (stageEl && images.length > 1) {
    let startX = null;
    stageEl.addEventListener(
      'touchstart',
      (e) => {
        startX = e.touches[0]?.clientX ?? null;
      },
      { passive: true }
    );
    stageEl.addEventListener(
      'touchend',
      (e) => {
        if (startX === null) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? startX) - startX;
        startX = null;
        if (Math.abs(deltaX) > 36) {
          goToSlide(deltaX < 0 ? slideIdx + 1 : slideIdx - 1);
        }
      },
      { passive: true }
    );
    stageEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlide(slideIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlide(slideIdx - 1);
      }
    });
  }

  content.onclick = (e) => {
    if (e.target.closest('[data-js="qv-zoom"]') || e.target.closest('.quick-view__slide img')) {
      openPhotoZoom({
        images,
        index: slideIdx,
        alt: product.alt,
        triggerEl: e.target.closest('button') || stageEl,
        onChange: (nextIdx) => goToSlide(nextIdx),
      });
      return;
    }

    if (e.target.closest('[data-js="qv-prev"]')) {
      goToSlide(slideIdx - 1);
      return;
    }

    if (e.target.closest('[data-js="qv-next"]')) {
      goToSlide(slideIdx + 1);
      return;
    }

    const slideBtn = e.target.closest('[data-js="qv-slide-to"]');
    if (slideBtn) {
      goToSlide(Number(slideBtn.dataset.idx));
      return;
    }

    const colorBtn = e.target.closest('[data-js="qv-color"]');
    if (colorBtn) {
      selectedColor = colorBtn.dataset.colorKey;
      qsa('[data-js="qv-color"]', content).forEach((b) => b.classList.toggle('is-selected', b === colorBtn));
      const label = qs('[data-js="qv-color-name"]', content);
      if (label) label.textContent = colorBtn.dataset.colorName;
      return;
    }

    const sizeBtn = e.target.closest('[data-js="qv-size"]');
    if (sizeBtn) {
      selectedSize = sizeBtn.dataset.size;
      qsa('[data-js="qv-size"]', content).forEach((b) => b.classList.toggle('is-selected', b === sizeBtn));
      return;
    }

    if (e.target.closest('[data-js="qv-dec"]')) {
      qty = Math.max(1, qty - 1);
      qs('[data-js="qv-qty"]', content).textContent = String(qty);
      return;
    }

    if (e.target.closest('[data-js="qv-inc"]')) {
      qty = Math.min(10, qty + 1);
      qs('[data-js="qv-qty"]', content).textContent = String(qty);
      return;
    }

    const addBtn = e.target.closest('[data-js="qv-add"]');
    if (addBtn && addBtn.dataset.busy !== '1') {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const originalHtml = addBtn.innerHTML;
      addBtn.dataset.busy = '1';

      const finishQvAdd = () => {
        addToCart({ productId: product.id, size: selectedSize, color: selectedColor, qty });
        flyToBag(addBtn, `assets/img/products/${images[slideIdx] || product.images[0]}-480.webp`);

        addBtn.classList.remove('is-adding');
        addBtn.classList.add('is-added');
        addBtn.innerHTML =
          '<svg class="add-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>Added to bag</span>';

        const total = cartCount();
        announce(`Added ${product.name} to bag. ${total} ${total === 1 ? 'item' : 'items'} in bag.`);

        setTimeout(() => {
          addBtn.classList.remove('is-added');
          addBtn.innerHTML = originalHtml;
          delete addBtn.dataset.busy;
        }, 1200);
      };

      if (reduced) {
        finishQvAdd();
      } else {
        addBtn.classList.add('is-adding');
        addBtn.innerHTML = '<span class="add-mini-spinner" aria-hidden="true"></span><span>Adding</span>';
        setTimeout(finishQvAdd, 240);
      }
    }
  };

  openOverlay(modal, triggerEl);
}

let pzState = null;

export function openPhotoZoom({ images = [], index = 0, alt = '', triggerEl = null, onChange = null } = {}) {
  const el = qs('[data-js="photo-zoom"]');
  if (!el || !images.length) return;

  const imgEl = qs('[data-js="pz-img"]', el);
  const captionEl = qs('[data-js="pz-caption"]', el);
  const prevBtn = qs('[data-js="pz-prev"]', el);
  const nextBtn = qs('[data-js="pz-next"]', el);
  const closeBtn = qs('[data-js="pz-close"]', el);

  const state = {
    images,
    index: ((index % images.length) + images.length) % images.length,
    alt,
    triggerEl: triggerEl || document.activeElement,
    onChange,
    zoomed: false,
    hadScrollLock: document.body.classList.contains('is-scroll-locked'),
    touchStartX: null,
  };
  pzState = state;

  const resetZoom = () => {
    state.zoomed = false;
    imgEl.classList.remove('is-zoomed');
    imgEl.style.removeProperty('--zoom-x');
    imgEl.style.removeProperty('--zoom-y');
  };

  const renderSlide = (nextIdx, animate = false) => {
    state.index = ((nextIdx % state.images.length) + state.images.length) % state.images.length;
    resetZoom();
    const stem = state.images[state.index];
    const nextSrc = `assets/img/products/${stem}-800.webp`;
    const nextAlt = `${state.alt}${state.index > 0 ? ` — view ${state.index + 1}` : ''}`;

    const applySrc = () => {
      imgEl.src = nextSrc;
      imgEl.alt = nextAlt;
      if (captionEl) captionEl.textContent = `${state.index + 1} of ${state.images.length}`;
      imgEl.classList.remove('is-switching');
    };

    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      imgEl.classList.add('is-switching');
      setTimeout(applySrc, 110);
    } else {
      applySrc();
    }

    if (typeof state.onChange === 'function') {
      state.onChange(state.index);
    }
  };

  const closeZoom = () => {
    if (!pzState) return;
    resetZoom();
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    if (!state.hadScrollLock) {
      document.body.classList.remove('is-scroll-locked');
    }
    document.removeEventListener('keydown', onKeydown, true);
    const backEl = state.triggerEl;
    pzState = null;
    if (backEl && typeof backEl.focus === 'function') {
      backEl.focus();
    }
  };

  const onKeydown = (e) => {
    if (!pzState) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeZoom();
    } else if (e.key === 'ArrowRight' && state.images.length > 1) {
      e.preventDefault();
      renderSlide(state.index + 1, true);
    } else if (e.key === 'ArrowLeft' && state.images.length > 1) {
      e.preventDefault();
      renderSlide(state.index - 1, true);
    }
  };

  if (prevBtn) prevBtn.hidden = images.length <= 1;
  if (nextBtn) nextBtn.hidden = images.length <= 1;
  renderSlide(state.index, false);

  el.onclick = (e) => {
    if (e.target === el || e.target.closest('[data-js="pz-close"]')) {
      closeZoom();
      return;
    }
    if (e.target.closest('[data-js="pz-prev"]')) {
      renderSlide(state.index - 1, true);
      return;
    }
    if (e.target.closest('[data-js="pz-next"]')) {
      renderSlide(state.index + 1, true);
      return;
    }
    if (e.target === imgEl) {
      state.zoomed = !state.zoomed;
      imgEl.classList.toggle('is-zoomed', state.zoomed);
      if (state.zoomed) {
        const rect = imgEl.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        imgEl.style.setProperty('--zoom-x', `${x.toFixed(1)}%`);
        imgEl.style.setProperty('--zoom-y', `${y.toFixed(1)}%`);
      } else {
        resetZoom();
      }
    }
  };

  imgEl.onpointermove = (e) => {
    if (!state.zoomed) return;
    const rect = imgEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    imgEl.style.setProperty('--zoom-x', `${x.toFixed(1)}%`);
    imgEl.style.setProperty('--zoom-y', `${y.toFixed(1)}%`);
  };

  el.ontouchstart = (e) => {
    if (state.zoomed || state.images.length <= 1) return;
    state.touchStartX = e.touches[0]?.clientX ?? null;
  };
  el.ontouchend = (e) => {
    if (state.touchStartX === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? state.touchStartX) - state.touchStartX;
    state.touchStartX = null;
    if (Math.abs(dx) > 40) {
      renderSlide(dx < 0 ? state.index + 1 : state.index - 1, true);
    }
  };

  document.body.classList.add('is-scroll-locked');
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
  document.addEventListener('keydown', onKeydown, true);
  if (closeBtn) requestAnimationFrame(() => closeBtn.focus());
}

export function syncHeaderCounts({ bumpBag = false, bumpWish = false } = {}) {
  const bagBadge = qs('[data-js="bag-count"]');
  const wishBadge = qs('[data-js="wishlist-count"]');

  if (bagBadge) {
    const c = cartCount();
    bagBadge.textContent = String(c);
    bagBadge.classList.toggle('is-empty', c === 0);
    if (bumpBag && c > 0) bumpBadge(bagBadge);
  }

  if (wishBadge) {
    const w = wishlistCount();
    wishBadge.textContent = String(w);
    wishBadge.classList.toggle('is-empty', w === 0);
    if (bumpWish && w > 0) bumpBadge(wishBadge);
  }
}

export function initNewsletterForms(root = document) {
  qsa('[data-js="newsletter-form"]', root).forEach((form) => {
    bindFormValidation(form, async () => {
      const submitBtn = qs('button[type="submit"]', form);
      const emailInput = qs('input[type="email"]', form);
      const email = String(emailInput?.value || '').trim();
      const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

      let message = "You're in. Welcome to Wovenly.";
      if (csrf && email) {
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.classList.add('is-loading');
        }
        try {
          const res = await fetch('/api/v1/newsletter', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-CSRF-TOKEN': csrf,
            },
            body: JSON.stringify({ email, source: 'footer' }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('is-loading'); }
            return;
          }
          if (data.message) message = data.message;
        } catch {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('is-loading'); }
          return;
        }
      } else {
        await fakeSubmit(submitBtn, 650);
      }

      form.innerHTML = `
        <div class="newsletter-form__success" role="status">
          ${iconSvg('check', 'icon--sm')}
          <span>${message}</span>
        </div>
      `;
    });
  });
}

export function initBackToTop() {
  if (document.body.classList.contains('page-checkout')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'back-to-top';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = iconSvg('chevron-up');
  document.body.appendChild(btn);

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      btn.classList.toggle('is-visible', window.scrollY > 600);
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  btn.addEventListener('click', () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
}

export function initCookieNotice() {
  if (getConsent() !== null) return;
  const card = document.createElement('aside');
  card.className = 'cookie-notice';
  card.setAttribute('aria-label', 'Cookie preferences');
  card.innerHTML = `
    <p class="cookie-notice__text">We use essential storage to keep your bag and wishlist saved on this device.</p>
    <div class="cookie-notice__actions">
      <button type="button" class="btn btn--primary btn--sm" data-js="cookie-accept">Accept</button>
      <button type="button" class="btn btn--secondary btn--sm" data-js="cookie-decline">Decline</button>
    </div>
  `;
  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-js="cookie-accept"]')) {
      setConsent('accepted');
      card.remove();
    } else if (e.target.closest('[data-js="cookie-decline"]')) {
      setConsent('declined');
      card.remove();
    }
  });
  document.body.appendChild(card);
}
