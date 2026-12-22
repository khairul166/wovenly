/**
 * Wovenly — Motion orchestration (all GSAP + ScrollTrigger code lives exclusively in this file).
 * Strictly GPU-composited (transform, opacity, clip-path); respects prefers-reduced-motion everywhere.
 */

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getGsap() {
  return typeof window !== 'undefined' && window.gsap ? window.gsap : null;
}

function getScrollTrigger() {
  const gsap = getGsap();
  const ST = typeof window !== 'undefined' && window.ScrollTrigger ? window.ScrollTrigger : null;
  if (gsap && ST) gsap.registerPlugin(ST);
  return gsap && ST ? { gsap, ScrollTrigger: ST } : null;
}

/**
 * #1 Home hero campaign slide choreography (<= 1.3s total).
 * Mask-reveals headline lines, uncurtains main portrait with subtle scale-settle, glides inset frame & marigold badge.
 */
export function heroIntro(rootEl = null) {
  const hero =
    rootEl ||
    document.querySelector('[data-js="hero"] .swiper-slide-active') ||
    document.querySelector('[data-js="hero"]');
  if (!hero) return;

  const gsap = getGsap();
  if (prefersReducedMotion() || !gsap) {
    hero.classList.add('is-revealed');
    return;
  }

  const lines = hero.querySelectorAll('[data-js="hero-line"]');
  const support = hero.querySelectorAll('[data-js="hero-support"]');
  const mainFrame = hero.querySelector('.hero-stage__frame--main');
  const mainImg = mainFrame?.querySelector('img');
  const insetFrame = hero.querySelector('.hero-stage__frame--inset');
  const badge = hero.querySelector('[data-js="hero-badge"]');

  const animated = [
    ...lines,
    ...support,
    ...(mainFrame ? [mainFrame] : []),
    ...(mainImg ? [mainImg] : []),
    ...(insetFrame ? [insetFrame] : []),
    ...(badge ? [badge] : []),
  ];

  gsap.killTweensOf(animated);
  animated.forEach((el) => {
    el.style.willChange = 'transform, opacity';
  });

  const tl = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: () => {
      animated.forEach((el) => {
        el.style.willChange = 'auto';
      });
      hero.classList.add('is-revealed');
    },
  });

  if (lines.length) {
    tl.fromTo(
      lines,
      { yPercent: 112, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.62, stagger: 0.09, clearProps: 'transform,opacity' }
    );
  }

  if (support.length) {
    tl.fromTo(
      support,
      { y: 18, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.46, stagger: 0.08, clearProps: 'transform,opacity' },
      '-=0.34'
    );
  }

  if (mainFrame) {
    tl.fromTo(
      mainFrame,
      { clipPath: 'inset(10% 0% 0% 0% round 28px)', opacity: 0, y: 20 },
      { clipPath: 'inset(0% 0% 0% 0% round 28px)', opacity: 1, y: 0, duration: 0.72, clearProps: 'clipPath,transform,opacity' },
      0.12
    );
  }

  if (mainImg) {
    tl.fromTo(
      mainImg,
      { scale: 1.09 },
      { scale: 1, duration: 0.85, ease: 'power2.out', clearProps: 'transform' },
      0.12
    );
  }

  if (insetFrame) {
    tl.fromTo(
      insetFrame,
      { y: 34, opacity: 0, scale: 0.94 },
      { y: 0, opacity: 1, scale: 1, duration: 0.62, clearProps: 'transform,opacity' },
      0.28
    );
  }

  if (badge) {
    tl.fromTo(
      badge,
      { scale: 0, rotation: -18, opacity: 0 },
      { scale: 1, rotation: -6, opacity: 1, duration: 0.48, ease: 'back.out(1.7)', clearProps: 'transform,opacity' },
      '-=0.22'
    );
  }
}

/**
 * Scroll-scrubbed subtle depth parallax on the hero collage frames (desktop pointer viewports).
 */
export function initHeroParallax() {
  const hero = document.querySelector('[data-js="hero"]');
  const libs = getScrollTrigger();
  if (!hero || !libs || prefersReducedMotion() || window.innerWidth < 1024) return;

  const { gsap } = libs;
  const mainFrames = hero.querySelectorAll('.hero-stage__frame--main');
  const insetFrames = hero.querySelectorAll('.hero-stage__frame--inset');

  if (mainFrames.length) {
    gsap.to(mainFrames, {
      y: -20,
      ease: 'none',
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: 0.6,
      },
    });
  }

  if (insetFrames.length) {
    gsap.to(insetFrames, {
      y: 28,
      ease: 'none',
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: 0.6,
      },
    });
  }
}

/**
 * Choreographed scroll reveals across ALL 18 pages & every section using live IntersectionObserver + WAAPI/GSAP.
 * Uses MutationObserver so dynamically rendered pages (PDP, Cart, Checkout, Account tabs, FAQ, Wishlist)
 * animate automatically, and NEVER pre-hides elements at opacity: 0 so nothing can ever get stuck invisible.
 */
const animatedEls = new WeakSet();
const observedEls = new WeakSet();
let siteObserver = null;

const SECTION_TARGETS = [
  '.page-header__inner',
  '.trust-bar__item',
  '.section-header',
  '.bestsellers__header',
  '[data-js="category-tile"]',
  '.look-editorial__stage',
  '.look-panel',
  '.craft-card',
  '.testimonial-card',
  '.lookbook-tile',
  '.home-newsletter__copy',
  '.home-newsletter .newsletter-form',
  '.filters-panel',
  '.shop-toolbar',
  '.pdp-gallery',
  '.pdp-panel',
  '.reviews-summary',
  '.review-card',
  '.cart-shipping-banner',
  '.cart-row',
  '.summary-card',
  '.stepper',
  '.checkout-card',
  '.confirm-wrap > *',
  '.auth-split__media',
  '.auth-card',
  '.account-nav',
  '.account-panel',
  '.stat-tile',
  '.order-card',
  '.address-card',
  '.about-hero > *',
  '.number-card',
  '.team-card',
  '.contact-card',
  '.contact-map',
  '.faq-controls',
  '.faq-help-card',
  '.accordion__item',
  '.policy-toc',
  '.policy-section',
  '.track-lookup',
  '.track-card',
  '.error-wrap > *',
  '.empty-state',
  '.site-footer__top',
  '.site-footer__main > *',
].join(', ');

function playEntrance(el, delayMs = 0) {
  if (!el || animatedEls.has(el) || prefersReducedMotion()) return;
  animatedEls.add(el);

  const gsap = getGsap();
  if (gsap) {
    gsap.fromTo(
      el,
      { y: 22, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.54,
        delay: delayMs / 1000,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      }
    );
    return;
  }

  if (typeof el.animate === 'function') {
    el.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 22px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 520,
        delay: delayMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards',
      }
    );
  }
}

function registerAnimatedNodes(root = document) {
  if (!siteObserver || prefersReducedMotion()) return;
  const nodes = root.querySelectorAll ? root.querySelectorAll(SECTION_TARGETS) : [];
  let immediateIdx = 0;

  nodes.forEach((el) => {
    if (animatedEls.has(el) || observedEls.has(el)) return;
    // Skip elements inside Hero (handled by heroIntro), hidden overlays, or live-updated containers
    if (el.closest('[data-js="hero"], [data-no-reveal], .modal:not(.is-open), .drawer:not(.is-open)')) return;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) {
      playEntrance(el, Math.min(immediateIdx * 55, 330));
      immediateIdx += 1;
    } else {
      observedEls.add(el);
      siteObserver.observe(el);
    }
  });
}

export function initSiteMotion() {
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;

  if (!siteObserver) {
    siteObserver = new IntersectionObserver(
      (entries) => {
        let batchIdx = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          siteObserver.unobserve(el);
          playEntrance(el, Math.min(batchIdx * 55, 330));
          batchIdx += 1;
        });
      },
      { threshold: 0.05, rootMargin: '0px 0px -16px 0px' }
    );
  }

  registerAnimatedNodes(document);

  // Automatically animate dynamically rendered sections (PDP, Cart, Checkout, Account tabs, FAQ)
  const main = document.getElementById('main');
  if (main && typeof MutationObserver !== 'undefined' && !main.dataset.motionObserved) {
    main.dataset.motionObserved = '1';
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        registerAnimatedNodes(main);
      });
    });
    mo.observe(main, { childList: true, subtree: true });
  }
}

export function revealOnScroll() {
  initSiteMotion();
}

export function initLightReveals() {
  initSiteMotion();
}

/**
 * Razor-thin fern reading/scroll progress hairline pinned beneath the sticky header.
 */
export function initScrollProgress() {
  const header = document.querySelector('[data-js="site-header"]');
  if (!header || prefersReducedMotion()) return;

  let bar = header.querySelector('[data-js="scroll-progress"]');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'scroll-progress';
    bar.dataset.js = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    header.appendChild(bar);
  }

  let ticking = false;
  const update = () => {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = `scaleX(${progress})`;
  };

  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true }
  );
  update();
}

/**
 * Subtle pointer-only magnetic pull (±5px max) on featured buttons & slider controls.
 */
export function initMagneticButtons() {
  if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const gsap = getGsap();
  document.querySelectorAll('[data-js="magnetic"]').forEach((el) => {
    if (el.dataset.magneticBound) return;
    el.dataset.magneticBound = '1';

    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 10;
      const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 8;
      if (gsap) {
        gsap.to(el, { x: dx, y: dy, duration: 0.25, ease: 'power2.out' });
      } else {
        el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
    });

    el.addEventListener('mouseleave', () => {
      if (gsap) {
        gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' });
      } else {
        el.style.transform = '';
      }
    });
  });
}

/**
 * Staggered entrance cascade for dynamically rendered product grids (tabs, filters, pagination).
 */
export function staggerCards(container) {
  if (!container || prefersReducedMotion()) return;
  const cards = container.querySelectorAll('.product-card');
  if (!cards.length) return;

  const gsap = getGsap();
  if (gsap) {
    gsap.fromTo(
      cards,
      { y: 18, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.42, stagger: 0.045, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
    return;
  }

  cards.forEach((card, i) => {
    card.style.setProperty('--stagger-idx', String(Math.min(i, 11)));
    card.classList.remove('is-card-entering');
    void card.offsetWidth;
    card.classList.add('is-card-entering');
  });
}

/**
 * Tactile WAAPI arc flying a miniature product parcel from a button into a target header icon.
 */
function flyParcelTo(sourceEl, targetEl, imgSrc = '') {
  if (!sourceEl || !targetEl || prefersReducedMotion() || typeof Element.prototype.animate !== 'function') return;

  const from = sourceEl.getBoundingClientRect();
  const to = targetEl.getBoundingClientRect();
  if (!from.width || !to.width) return;

  const startX = from.left + from.width / 2 - 14;
  const startY = from.top + from.height / 2 - 14;
  const endX = to.left + to.width / 2 - 14;
  const endY = to.top + to.height / 2 - 14;
  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - 72;

  const parcel = document.createElement('div');
  parcel.className = 'fly-parcel';
  parcel.setAttribute('aria-hidden', 'true');
  if (imgSrc) {
    const img = document.createElement('img');
    img.src = imgSrc;
    img.alt = '';
    parcel.appendChild(img);
  }
  document.body.appendChild(parcel);

  const anim = parcel.animate(
    [
      { transform: `translate3d(${startX}px, ${startY}px, 0) scale(1.25)`, opacity: 1 },
      { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.95)`, opacity: 0.95, offset: 0.5 },
      { transform: `translate3d(${endX}px, ${endY}px, 0) scale(0.35)`, opacity: 0.2 },
    ],
    { duration: 540, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
  );

  anim.onfinish = () => parcel.remove();
}

export function flyToBag(sourceEl, imgSrc = '') {
  flyParcelTo(sourceEl, document.querySelector('[data-js="open-bag"]'), imgSrc);
}

export function flyToWishlist(sourceEl, imgSrc = '') {
  flyParcelTo(sourceEl, document.querySelector('a[href="wishlist.html"]'), imgSrc);
}

/**
 * #3 About page stat count-up (once, 1s, driven by live IntersectionObserver).
 */
export function countUp(selector = '[data-js="stat-number"]') {
  const gsap = getGsap();
  if (!gsap || prefersReducedMotion() || !('IntersectionObserver' in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        io.unobserve(el);
        const target = Number(el.dataset.target || el.textContent.replace(/[^0-9.]/g, ''));
        const suffix = el.dataset.suffix || '';
        if (!Number.isFinite(target)) return;
        const obj = { val: 0 };
        gsap.to(obj, {
          val: target,
          duration: 1.05,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = `${Math.round(obj.val)}${suffix}`;
          },
        });
      });
    },
    { threshold: 0.25 }
  );

  document.querySelectorAll(selector).forEach((el) => io.observe(el));
}

/**
 * #4 Bag / wishlist count badge bump.
 */
export function bumpBadge(el) {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove('is-bumping');
  void el.offsetWidth;
  el.classList.add('is-bumping');
  el.addEventListener('animationend', () => el.classList.remove('is-bumping'), { once: true });
}

/**
 * #5 Wishlist heart pop.
 */
export function popHeart(el) {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove('is-popping');
  void el.offsetWidth;
  el.classList.add('is-popping');
  el.addEventListener('animationend', () => el.classList.remove('is-popping'), { once: true });
}

/**
 * #12 Order confirmation checkmark draw.
 */
export function drawCheck(pathEl) {
  if (!pathEl || prefersReducedMotion()) return;
  const len = pathEl.getTotalLength();
  pathEl.style.strokeDasharray = `${len}`;
  pathEl.style.strokeDashoffset = `${len}`;
  requestAnimationFrame(() => {
    pathEl.style.transition = 'stroke-dashoffset 600ms var(--ease-out)';
    pathEl.style.strokeDashoffset = '0';
  });
}
