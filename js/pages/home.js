/**
 * Wovenly — Flagship landing page controller (index.html).
 * Drives Hero Campaign Slider, Category showcase, New Arrivals Carousel,
 * Interactive Shop-the-Look Hotspot Slider, Best Sellers tabs, Testimonials & Lookbook Carousels.
 */

import { CATEGORIES, LOOKBOOK, TESTIMONIALS, getCategoryCounts, getProduct, queryProducts } from '../data/products.js';
import { heroIntro, initHeroParallax, initMagneticButtons, revealOnScroll, staggerCards } from '../animations.js';
import { openQuickView } from '../layout.js';
import { isWished } from '../store.js';
import { escapeHtml, formatPrice, iconSvg, initTabs, qs, qsa, renderProductCard } from '../ui.js';

const SHOP_THE_LOOK_SLIDES = [
  {
    id: 'look-1',
    title: 'The linen edit',
    story:
      'Spun from long-staple Normandy flax and washed in soft water, our midweight linen softens with every season without losing its clean drape.',
    image: 'assets/img/ui/editorial-linen-800.webp',
    srcset:
      'assets/img/ui/editorial-linen-480.webp 480w, assets/img/ui/editorial-linen-800.webp 800w, assets/img/ui/editorial-linen-1200.webp 1200w',
    alt: 'Model walking past a sunlit limestone wall wearing a fern-green chore jacket and cream trousers',
    ctaHref: 'shop.html?q=linen',
    ctaLabel: 'Shop the linen edit',
    hotspots: [
      { productId: 'fern-twill-chore-jacket', x: '48%', y: '38%', note: 'Outer layer' },
      { productId: 'relaxed-linen-shirt', x: '52%', y: '52%', note: 'Under layer' },
      { productId: 'double-pleated-trouser', x: '46%', y: '74%', note: 'Tailored bottom' },
    ],
  },
  {
    id: 'look-2',
    title: 'Morning studio uniform',
    story:
      'Relaxed European shirting paired with heavy unbleached organic duck canvas — built to travel lightly from studio desk to evening walk.',
    image: 'assets/img/hero/hero-accent-800.webp',
    srcset: 'assets/img/hero/hero-accent-480.webp 480w, assets/img/hero/hero-accent-800.webp 800w',
    alt: 'Flat lay of sage linen shirt, tortoiseshell frames, and heavy organic canvas tote on an oak table',
    ctaHref: 'shop.html?category=accessories',
    ctaLabel: 'Explore studio carry',
    hotspots: [
      { productId: 'heavy-canvas-everyday-tote', x: '34%', y: '44%', note: 'Daily carry' },
      { productId: 'relaxed-linen-shirt', x: '68%', y: '48%', note: 'Normandy flax' },
      { productId: 'studio-travel-organizer-set', x: '52%', y: '72%', note: 'Travel kit' },
    ],
  },
];

let heroSwiper = null;
let arrivalsSwiper = null;
let lookSwiper = null;
let testimonialsSwiper = null;
let lookbookSwiper = null;

function initHeroSlider() {
  const heroSection = qs('[data-js="hero"]');
  const swiperEl = qs('[data-js="hero-swiper"]');
  const chapters = qsa('[data-js="hero-chapter"]');
  const counterEl = qs('[data-js="hero-current"]');

  if (!swiperEl || typeof window.Swiper === 'undefined') {
    heroIntro();
    return;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const syncChapters = (index) => {
    chapters.forEach((btn, i) => {
      const active = i === index;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    });
    if (counterEl) {
      counterEl.textContent = String(index + 1).padStart(2, '0');
    }
  };

  heroSwiper = new window.Swiper(swiperEl, {
    slidesPerView: 1,
    effect: 'fade',
    fadeEffect: { crossFade: true },
    speed: reduced ? 0 : 650,
    loop: true,
    autoplay: reduced
      ? false
      : {
          delay: 6000,
          disableOnInteraction: false,
          pauseOnMouseEnter: true,
        },
    navigation: {
      prevEl: '[data-js="hero-prev"]',
      nextEl: '[data-js="hero-next"]',
    },
    on: {
      init(sw) {
        syncChapters(sw.realIndex);
        heroIntro(sw.slides[sw.activeIndex]);
      },
      slideChangeTransitionStart(sw) {
        syncChapters(sw.realIndex);
        heroIntro(sw.slides[sw.activeIndex]);
      },
    },
  });

  chapters.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      heroSwiper.slideToLoop(idx);
    });
  });

  if (heroSection) {
    heroSection.addEventListener('mouseenter', () => heroSection.classList.add('is-paused'));
    heroSection.addEventListener('mouseleave', () => heroSection.classList.remove('is-paused'));
  }
}

function renderCategories() {
  const container = qs('[data-js="category-grid"]');
  if (!container) return;

  const counts = getCategoryCounts();
  container.innerHTML = CATEGORIES.map((cat) => {
    const count = counts[cat.id] || 0;
    return `
      <a class="category-tile" href="shop.html?category=${encodeURIComponent(cat.id)}" data-js="category-tile">
        <div class="category-tile__media">
          <img
            class="category-tile__img"
            src="assets/img/categories/${escapeHtml(cat.image)}-480.webp"
            srcset="assets/img/categories/${escapeHtml(cat.image)}-480.webp 480w, assets/img/categories/${escapeHtml(cat.image)}-800.webp 800w"
            sizes="(min-width:1024px) 24vw, (min-width:768px) 46vw, 76vw"
            alt="${escapeHtml(cat.alt)}"
            width="480"
            height="600"
            loading="lazy"
            decoding="async"
          >
        </div>
        <div class="category-tile__footer">
          <div class="category-tile__copy">
            <h3 class="category-tile__name">${escapeHtml(cat.name)}</h3>
            <span class="category-tile__count">${count} pieces</span>
          </div>
          <span class="category-tile__arrow" aria-hidden="true">${iconSvg('arrow-right', 'icon--sm')}</span>
        </div>
      </a>
    `;
  }).join('');
}

function renderNewArrivals() {
  const wrapper = qs('[data-js="arrivals-wrapper"]');
  if (!wrapper) return;

  const items = queryProducts({ tag: 'new', sort: 'newest', limit: 8 });
  wrapper.innerHTML = items
    .map(
      (product) =>
        `<div class="swiper-slide">${renderProductCard(product, { wishlisted: isWished(product.id) })}</div>`
    )
    .join('');
}

function initArrivalsSwiper() {
  const el = qs('[data-js="arrivals-swiper"]');
  if (!el || typeof window.Swiper === 'undefined' || arrivalsSwiper) return;

  arrivalsSwiper = new window.Swiper(el, {
    slidesPerView: 1.35,
    spaceBetween: 14,
    grabCursor: true,
    navigation: {
      prevEl: '[data-js="arrivals-prev"]',
      nextEl: '[data-js="arrivals-next"]',
    },
    scrollbar: {
      el: '[data-js="arrivals-scrollbar"]',
      draggable: true,
    },
    breakpoints: {
      640: { slidesPerView: 2.2, spaceBetween: 18 },
      768: { slidesPerView: 3, spaceBetween: 20 },
      1024: { slidesPerView: 4, spaceBetween: 24 },
    },
  });
}

/* Interactive Shop-the-Look Editorial Slider + Hotspots */
let currentLookSlide = -1;

function pulseLookSelection(slideIndex, productId, { animate = true } = {}) {
  const itemsEl = qs('[data-js="look-items"]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (itemsEl) {
    qsa('.look-item', itemsEl).forEach((card) => {
      const match = card.dataset.lookProduct === productId;
      card.classList.remove('is-pulsing');
      card.classList.toggle('is-highlighted', match);
      if (match && animate && !reduced) {
        void card.offsetWidth;
        card.classList.add('is-pulsing');
      }
    });
  }

  qsa('[data-js="look-hotspot"]').forEach((pin) => {
    const isCurrentSlide = Number(pin.dataset.slideIndex) === slideIndex;
    const match = isCurrentSlide && pin.dataset.productId === productId;
    pin.classList.remove('is-pinging');
    pin.classList.toggle('is-active', match);
    if (match && animate && !reduced) {
      void pin.offsetWidth;
      pin.classList.add('is-pinging');
    }
  });
}

function animateLookCanvasPins(slideIndex) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvases = qsa('.look-canvas');
  canvases.forEach((canvas, idx) => {
    canvas.classList.remove('is-animating-pins');
    canvas.classList.toggle('is-revealed', idx === slideIndex);
    if (idx === slideIndex && !reduced) {
      void canvas.offsetWidth;
      canvas.classList.add('is-animating-pins');
    }
  });
}

function renderLookPanel(slideIndex, activeProductId = null, { animateSlide = false } = {}) {
  const slide = SHOP_THE_LOOK_SLIDES[slideIndex] || SHOP_THE_LOOK_SLIDES[0];
  const chosenId = activeProductId || slide.hotspots[0]?.productId;

  // Same slide: smoothly highlight matching pin & card in place without rebuilding DOM
  if (slideIndex === currentLookSlide && !animateSlide) {
    pulseLookSelection(slideIndex, chosenId, { animate: true });
    return;
  }

  currentLookSlide = slideIndex;
  const titleEl = qs('[data-js="look-title"]');
  const textEl = qs('[data-js="look-text"]');
  const introEl = qs('.look-panel__intro');
  const itemsEl = qs('[data-js="look-items"]');
  const ctaEl = qs('[data-js="look-cta"]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (titleEl) titleEl.textContent = slide.title;
  if (textEl) textEl.textContent = slide.story;
  if (ctaEl) {
    ctaEl.href = slide.ctaHref;
    ctaEl.textContent = slide.ctaLabel;
  }

  if (introEl && animateSlide && !reduced) {
    introEl.classList.remove('is-entering');
    void introEl.offsetWidth;
    introEl.classList.add('is-entering');
  }

  if (itemsEl) {
    itemsEl.setAttribute('data-no-reveal', '1');
    itemsEl.innerHTML = slide.hotspots
      .map((spot, idx) => {
        const product = getProduct(spot.productId);
        if (!product) return '';
        const highlighted = product.id === chosenId;
        const enterCls = animateSlide && !reduced ? ' is-entering' : '';
        return `
          <article class="look-item${highlighted ? ' is-highlighted' : ''}${enterCls}" style="--item-idx:${idx}" data-look-product="${escapeHtml(product.id)}">
            <img
              class="look-item__thumb"
              src="assets/img/products/${escapeHtml(product.images[0])}-480.webp"
              alt="${escapeHtml(product.alt)}"
              width="72"
              height="90"
              loading="lazy"
              decoding="async"
            >
            <div class="look-item__info">
              <a class="look-item__name" href="product.html?id=${encodeURIComponent(product.id)}">${escapeHtml(product.name)}</a>
              <p class="look-item__meta">${escapeHtml(spot.note)} &middot; <strong>${escapeHtml(formatPrice(product.price))}</strong></p>
            </div>
            <div class="look-item__actions">
              <button type="button" class="btn btn--secondary btn--sm" data-js="open-quick-view" data-product-id="${escapeHtml(product.id)}">Quick view</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  pulseLookSelection(slideIndex, chosenId, { animate: false });
  if (animateSlide) animateLookCanvasPins(slideIndex);
}

function renderShopTheLook() {
  const wrapper = qs('[data-js="look-wrapper"]');
  if (!wrapper) return;

  wrapper.innerHTML = SHOP_THE_LOOK_SLIDES.map(
    (slide, idx) => `
      <div class="swiper-slide">
        <div class="look-canvas">
          <img
            class="look-canvas__img"
            src="${escapeHtml(slide.image)}"
            srcset="${escapeHtml(slide.srcset)}"
            sizes="(min-width:1024px) 54vw, 94vw"
            alt="${escapeHtml(slide.alt)}"
            width="800"
            height="600"
            decoding="async"
          >
          ${slide.hotspots
            .map((spot, hIdx) => {
              const prod = getProduct(spot.productId);
              const label = prod ? `Highlight ${prod.name}` : 'Highlight piece';
              return `
                <button
                  type="button"
                  class="hotspot ${hIdx === 0 ? 'is-active' : ''}"
                  style="--x:${spot.x};--y:${spot.y};--spot-idx:${hIdx}"
                  data-js="look-hotspot"
                  data-slide-index="${idx}"
                  data-product-id="${escapeHtml(spot.productId)}"
                  aria-label="${escapeHtml(label)}"
                ></button>
              `;
            })
            .join('')}
        </div>
      </div>
    `
  ).join('');

  wrapper.addEventListener('click', (e) => {
    const pin = e.target.closest('[data-js="look-hotspot"]');
    if (!pin) return;
    renderLookPanel(Number(pin.dataset.slideIndex), pin.dataset.productId);
  });

  const itemsEl = qs('[data-js="look-items"]');
  if (itemsEl) {
    itemsEl.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      const card = e.target.closest('[data-look-product]');
      if (!card) return;
      renderLookPanel(currentLookSlide >= 0 ? currentLookSlide : 0, card.dataset.lookProduct);
    });

    itemsEl.addEventListener('pointerenter', (e) => {
      const card = e.target.closest('[data-look-product]');
      if (!card || card.classList.contains('is-highlighted')) return;
      pulseLookSelection(currentLookSlide >= 0 ? currentLookSlide : 0, card.dataset.lookProduct, { animate: false });
    }, true);
  }

  renderLookPanel(0);

  // Trigger pin pop-in and staggered card cascade the first time the section scrolls into view
  observeOnce('#shop-the-look', () => {
    renderLookPanel(currentLookSlide >= 0 ? currentLookSlide : 0, null, { animateSlide: true });
  });
}

function initLookSwiper() {
  const el = qs('[data-js="look-swiper"]');
  if (!el || typeof window.Swiper === 'undefined' || lookSwiper) return;

  lookSwiper = new window.Swiper(el, {
    slidesPerView: 1,
    speed: 500,
    navigation: {
      prevEl: '[data-js="look-prev"]',
      nextEl: '[data-js="look-next"]',
    },
    on: {
      slideChange(sw) {
        renderLookPanel(sw.activeIndex, null, { animateSlide: true });
      },
    },
  });
}

function renderBestSellers(category = 'all', animate = false) {
  const grid = qs('[data-js="bestsellers-grid"]');
  if (!grid) return;

  const items =
    category === 'all'
      ? queryProducts({ tag: 'bestseller', limit: 8 })
      : queryProducts({ category, limit: 8 });

  grid.innerHTML = items
    .map((product) => renderProductCard(product, { wishlisted: isWished(product.id) }))
    .join('');

  if (animate) staggerCards(grid);
}

function initBestSellerTabs() {
  const tablist = qs('[data-js="bestsellers-tabs"]');
  if (!tablist) return;
  initTabs(tablist, (value) => {
    renderBestSellers(value || 'all', true);
  });
}

function renderTestimonials() {
  const wrapper = qs('[data-js="testimonials-wrapper"]');
  if (!wrapper) return;

  const starsHtml = Array.from({ length: 5 })
    .map(() => iconSvg('star-filled', 'icon--sm'))
    .join('');

  wrapper.innerHTML = TESTIMONIALS.map((t) => {
    const product = getProduct(t.productId);
    const thumb = product ? `assets/img/products/${product.images[0]}-480.webp` : '';
    return `
      <div class="swiper-slide">
        <article class="testimonial-card">
          <div class="rating" aria-label="Rated ${t.rating} out of 5">
            <span class="rating__stars" aria-hidden="true">${starsHtml}</span>
          </div>
          <blockquote class="testimonial-card__quote">&ldquo;${escapeHtml(t.quote)}&rdquo;</blockquote>
          <div class="testimonial-card__footer">
            ${thumb ? `<img class="testimonial-card__thumb" src="${escapeHtml(thumb)}" alt="" width="48" height="60" loading="lazy" decoding="async">` : ''}
            <div class="testimonial-card__meta">
              <p class="testimonial-card__author">${escapeHtml(t.author)} &middot; <span class="text-muted">${escapeHtml(t.location)}</span></p>
              <a class="testimonial-card__product" href="product.html?id=${encodeURIComponent(t.productId)}">${escapeHtml(t.productName)}</a>
            </div>
          </div>
        </article>
      </div>
    `;
  }).join('');
}

function initTestimonialsSwiper() {
  const el = qs('[data-js="testimonials-swiper"]');
  if (!el || typeof window.Swiper === 'undefined' || testimonialsSwiper) return;

  testimonialsSwiper = new window.Swiper(el, {
    slidesPerView: 1.08,
    spaceBetween: 16,
    grabCursor: true,
    navigation: {
      prevEl: '[data-js="testimonials-prev"]',
      nextEl: '[data-js="testimonials-next"]',
    },
    breakpoints: {
      768: { slidesPerView: 2, spaceBetween: 20 },
      1024: { slidesPerView: 3, spaceBetween: 24 },
    },
  });
}

function renderLookbook() {
  const wrapper = qs('[data-js="lookbook-wrapper"]');
  if (!wrapper) return;

  wrapper.innerHTML = LOOKBOOK.map((item) => {
    const idMatch = item.href.split('id=')[1] || '';
    const product = getProduct(idMatch);
    const label = product ? product.name : 'Shop this piece';
    return `
      <div class="swiper-slide">
        <button type="button" class="lookbook-tile" data-js="lookbook-item" data-product-id="${escapeHtml(idMatch)}" aria-label="Quick view ${escapeHtml(label)}">
          <img
            class="lookbook-tile__img"
            src="assets/img/ui/${escapeHtml(item.image)}-480.webp"
            srcset="assets/img/ui/${escapeHtml(item.image)}-480.webp 480w, assets/img/ui/${escapeHtml(item.image)}-800.webp 800w"
            sizes="(min-width:1024px) 22vw, (min-width:768px) 34vw, 56vw"
            alt="${escapeHtml(item.alt)}"
            width="480"
            height="480"
            loading="lazy"
            decoding="async"
          >
          <span class="lookbook-tile__tag">
            <span>${escapeHtml(label)}</span>
            ${iconSvg('arrow-right', 'icon--sm')}
          </span>
        </button>
      </div>
    `;
  }).join('');

  wrapper.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-js="lookbook-item"]');
    if (!btn) return;
    openQuickView(btn.dataset.productId, btn);
  });
}

function initLookbookSwiper() {
  const el = qs('[data-js="lookbook-swiper"]');
  if (!el || typeof window.Swiper === 'undefined' || lookbookSwiper) return;

  lookbookSwiper = new window.Swiper(el, {
    slidesPerView: 1.85,
    spaceBetween: 14,
    grabCursor: true,
    navigation: {
      prevEl: '[data-js="lookbook-prev"]',
      nextEl: '[data-js="lookbook-next"]',
    },
    breakpoints: {
      640: { slidesPerView: 2.6, spaceBetween: 16 },
      768: { slidesPerView: 3.4, spaceBetween: 18 },
      1024: { slidesPerView: 4.5, spaceBetween: 20 },
      1280: { slidesPerView: 5.2, spaceBetween: 20 },
    },
  });
}

function observeOnce(selector, callback) {
  const el = qs(selector);
  if (!el) return;
  if (!('IntersectionObserver' in window)) {
    callback();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        callback();
      }
    },
    { rootMargin: '220px 0px' }
  );
  io.observe(el);
}

function initHome() {
  initHeroSlider();
  renderCategories();
  renderNewArrivals();
  renderShopTheLook();
  renderBestSellers('all', false);
  initBestSellerTabs();
  renderTestimonials();
  renderLookbook();

  // Lazily initialize below-the-fold Swipers when approaching viewport (images use native loading="lazy")
  observeOnce('[data-js="arrivals-swiper"]', initArrivalsSwiper);
  observeOnce('[data-js="look-swiper"]', initLookSwiper);
  observeOnce('[data-js="testimonials-swiper"]', initTestimonialsSwiper);
  observeOnce('[data-js="lookbook-swiper"]', initLookbookSwiper);

  initHeroParallax();
  initMagneticButtons();
  revealOnScroll();
}

initHome();
