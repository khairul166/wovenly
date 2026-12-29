/**
 * Wovenly — Product detail page controller (product.html?id=slug).
 * Handles variant selection, custom lightbox + mobile Swiper gallery, size guide modal,
 * sticky mobile Add-to-Bag bar, reviews tabs, related products, and Product JSON-LD.
 */

import { CATEGORIES, PRODUCTS, TESTIMONIALS, getProduct } from '../data/products.js';
import { flyToBag, staggerCards } from '../animations.js';
import { openPhotoZoom } from '../layout.js';
import { buildMessengerOrderUrl, buildWhatsAppOrderUrl, getSocialChannels } from '../channels.js';
import { addRecentProduct, addToCart, cartCount, getUser, isWished } from '../store.js';
import {
  announce,
  escapeHtml,
  formatPrice,
  iconSvg,
  initAccordions,
  initTabs,
  openOverlay,
  qs,
  qsa,
  renderProductCard,
  renderRating,
  resolveSalePrice,
  showToast,
} from '../ui.js';

function stripHtml(raw) {
  const tmp = document.createElement('div');
  tmp.innerHTML = String(raw || '');
  return (tmp.textContent || '').replace(/\s+/g, ' ').trim();
}

function safeRichHtml(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (!/<[a-z][\s\S]*>/i.test(str)) return escapeHtml(str);
  const doc = new DOMParser().parseFromString(str, 'text/html');
  const allowed = new Set(['P', 'BR', 'H2', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'DIV', 'SPAN']);
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 1) {
        if (!allowed.has(child.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(child.tagName)) {
            child.remove();
            return;
          }
          const frag = document.createDocumentFragment();
          while (child.firstChild) frag.appendChild(child.firstChild);
          walk(frag);
          child.replaceWith(frag);
          return;
        }
        Array.from(child.attributes).forEach((attr) => {
          const n = attr.name.toLowerCase();
          if (n === 'href' && child.tagName === 'A') {
            if (/^(javascript|data):/i.test(attr.value.trim())) child.removeAttribute('href');
          } else if (n === 'style') {
            const align = attr.value.match(/text-align\s*:\s*(left|center|right|justify)/i);
            if (align) child.setAttribute('style', `text-align:${align[1].toLowerCase()}`);
            else child.removeAttribute('style');
          } else if (n !== 'rel' && n !== 'target') {
            child.removeAttribute(attr.name);
          }
        });
        walk(child);
      }
    });
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

function injectJsonLd(product) {
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: stripHtml(product.description),
    image: `https://wovenly.example/assets/img/products/${product.images[0]}-800.webp`,
    brand: { '@type': 'Brand', name: 'Wovenly' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: (product.price / 100).toFixed(2),
      availability: 'https://schema.org/InStock',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
    },
  });
  document.head.appendChild(script);
}

function renderNotFound() {
  const root = qs('[data-js="pdp-root"]');
  if (!root) return;
  document.title = 'Product not found – Wovenly';
  const shareUrl = window.location.href;
  const shareText = `${product.name} — ${formatPrice(product.price)} at Wovenly`;
  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const waShareHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const mailShareHref = `mailto:?subject=${encodeURIComponent(shareText)}&body=${encodeURIComponent(`${stripHtml(product.description)}\n\n${shareUrl}`)}`;
  const canNativeShare = typeof navigator.share === 'function';

  root.innerHTML = `
    <section class="section">
      <div class="container">
        <div class="empty-state">
          <div class="empty-state__icon">${iconSvg('search', 'icon--lg')}</div>
          <h1>We couldn't find that piece</h1>
          <p class="empty-state__text">It may have been archived or the link is incomplete. Browse our current small-batch collection instead.</p>
          <a class="btn btn--primary" href="shop.html">Browse all products</a>
        </div>
      </div>
    </section>
  `;
}

function initProductPage() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const product = getProduct(id);

  if (!product) {
    renderNotFound();
    return;
  }

  addRecentProduct(product.id);
  const seoTitle = String(product.seo?.metaTitle || '').trim();
  const seoDesc = String(product.seo?.metaDescription || '').trim();
  const seoKeywords = String(product.seo?.metaKeywords || '').trim();
  document.title = seoTitle || `${product.name} – Wovenly`;
  qs('meta[name="description"]')?.setAttribute('content', seoDesc || stripHtml(product.shortDescription || product.description).slice(0, 160));
  if (seoKeywords) {
    let kwMeta = qs('meta[name="keywords"]');
    if (!kwMeta) {
      kwMeta = document.createElement('meta');
      kwMeta.setAttribute('name', 'keywords');
      document.head.appendChild(kwMeta);
    }
    kwMeta.setAttribute('content', seoKeywords);
  }
  injectJsonLd(product);

  const catObj = CATEGORIES.find((c) => c.id === product.category);
  const wished = isWished(product.id);
  let selectedColor = product.colors[0]?.key || 'default';
  let selectedSize = product.sizes.includes('M') ? 'M' : product.sizes[0];
  let qty = 1;
  let activeImageIdx = 0;
  const rawVideos = Array.isArray(product.videos)
    ? product.videos.filter(Boolean)
    : product.video
      ? [product.video]
      : [];
  const isDirectImg = (ref) => /^(https?:|data:|blob:|\/|assets\/)/i.test(String(ref || ''));
  const imgUrl = (ref, size = 800) => (isDirectImg(ref) ? String(ref) : `assets/img/products/${ref}-${size}.webp`);
  const defaultPoster = imgUrl(product.images[0], 800);
  const allVideos = rawVideos
    .map((entry, i) => {
      if (typeof entry === 'string') {
        return { src: entry, poster: defaultPoster, label: `Product video ${i + 1}` };
      }
      if (entry && typeof entry.src === 'string' && entry.src.trim()) {
        return {
          src: entry.src,
          poster: entry.poster || defaultPoster,
          label: entry.label || `Product video ${i + 1}`,
        };
      }
      return null;
    })
    .filter(Boolean);

  const renderThumbsHtml = () => {
    const imgThumbs = product.images
      .map(
        (stem, idx) => `
          <div class="pdp-thumb-slot">
            <button type="button" class="pdp-thumb ${idx === activeImageIdx ? 'is-active' : ''}" data-js="pdp-thumb" data-idx="${idx}" aria-label="View image ${idx + 1}">
              <img src="${escapeHtml(imgUrl(stem, 480))}" alt="" width="88" height="110" loading="lazy" decoding="async">
            </button>
          </div>
        `
      )
      .join('');

    const vidThumbs = allVideos
      .map((vid, vIdx) => {
        const slideIdx = product.images.length + vIdx;
        return `
          <div class="pdp-thumb-slot">
            <button type="button" class="pdp-thumb ${slideIdx === activeImageIdx ? 'is-active' : ''}" data-js="pdp-thumb" data-idx="${slideIdx}" aria-label="Play video: ${escapeHtml(vid.label)}">
              <video src="${escapeHtml(vid.src)}" poster="${escapeHtml(vid.poster)}" muted playsinline preload="metadata" aria-hidden="true"></video>
              <span class="pdp-thumb__play" aria-hidden="true">
                <span class="pdp-thumb__play-circle">${iconSvg('play', 'icon--sm')}</span>
              </span>
            </button>
          </div>
        `;
      })
      .join('');

    return `${imgThumbs}${vidThumbs}`;
  };

  const renderSlidesHtml = () => {
    const imgSlides = product.images
      .map(
        (stem, idx) => `
          <div class="swiper-slide">
            <button type="button" class="pdp-main-btn" data-js="open-lightbox" data-idx="${idx}" aria-label="Open full-size image ${idx + 1}">
              <img
                src="${escapeHtml(imgUrl(stem, 800))}"
                ${isDirectImg(stem) ? '' : `srcset="assets/img/products/${escapeHtml(stem)}-480.webp 480w, assets/img/products/${escapeHtml(stem)}-800.webp 800w" sizes="(min-width:1024px) 48vw, 94vw"`}
                alt="${escapeHtml(product.alt)}${idx > 0 ? ' — close-up detail' : ''}"
                width="800"
                height="1000"
                ${idx === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}
                decoding="async"
              >
            </button>
          </div>
        `
      )
      .join('');

    const vidSlides = allVideos
      .map(
        (vid) => `
          <div class="swiper-slide">
            <div class="pdp-video-slide">
              <span class="pdp-video-badge">${iconSvg('video', 'icon--sm')} Video</span>
              <video
                class="pdp-video-player"
                src="${escapeHtml(vid.src)}"
                poster="${escapeHtml(vid.poster)}"
                controls
                playsinline
                preload="metadata"
                aria-label="${escapeHtml(product.name)} — ${escapeHtml(vid.label)}"
              ></video>
            </div>
          </div>
        `
      )
      .join('');

    return `${imgSlides}${vidSlides}`;
  };

  const pricing = resolveSalePrice(product);
  const savings = pricing.savings;
  const findVariation = (colorKey, sizeVal) => {
    const vars = Array.isArray(product.variations) ? product.variations : [];
    if (!vars.length) return null;
    const colorObj = (product.colors || []).find((c) => c.key === colorKey);
    const colorName = String(colorObj?.name || colorKey || '').trim().toLowerCase();
    const sizeName = String(sizeVal || '').trim().toLowerCase();
    return (
      vars.find((v) => {
        const parts = String(v.label || '').split('/').map((s) => s.trim().toLowerCase());
        return parts.length >= 2
          ? parts[0] === colorName && parts[1] === sizeName
          : String(v.label || '').trim().toLowerCase() === sizeName;
      }) ||
      vars.find((v) => {
        const lbl = String(v.label || '').toLowerCase();
        return colorName && sizeName && lbl.includes(colorName) && lbl.includes(sizeName);
      }) ||
      null
    );
  };

  const stockForSize = (size, colorKey = selectedColor) => {
    const matched = findVariation(colorKey, size);
    if (matched && matched.stock !== '' && matched.stock != null) {
      return Number(matched.stock);
    }
    return product.stock?.[size] ?? 10;
  };

  const formatVarStockText = (st, size, colorKey = selectedColor) => {
    const matched = findVariation(colorKey, size);
    const lbl = matched?.label || `size ${size}`;
    if (st <= 0) return `Out of stock (${lbl})`;
    if (st <= 5) return `Only ${st} left in ${lbl}`;
    return `${st} in stock · ${lbl}`;
  };

  const sizeGuideCfg = (() => {
    const parseSg = (sg, requireEnabled = false) => {
      if (!sg) return null;
      if (requireEnabled && sg.enabled === false) return null;
      const columns = Array.isArray(sg.columns) ? sg.columns.filter(Boolean) : [];
      const rows = Array.isArray(sg.rows) ? sg.rows.filter((r) => Array.isArray(r) && r.some(Boolean)) : [];
      const imageUrl = String(sg.imageUrl || '').trim();
      if (!rows.length && !imageUrl) return null;
      return {
        title: String(sg.title || 'Size guide').trim() || 'Size guide',
        note: String(sg.note || '').trim(),
        columns,
        rows,
        imageUrl,
      };
    };

    // Priority 1: Per-product custom size guide
    const prodSg = parseSg(product.sizeGuide, false);
    if (prodSg) return prodSg;

    // Priority 2: Global default size guide (Settings -> Products)
    try {
      const raw = window.localStorage.getItem('wv:admin:settings');
      if (!raw) return null;
      return parseSg(JSON.parse(raw)?.products?.sizeGuide, true);
    } catch {
      return null;
    }
  })();

  const root = qs('[data-js="pdp-root"]');
  const shareUrl = window.location.href;
  const shareText = `${product.name} — ${formatPrice(product.price)} at Wovenly`;
  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const waShareHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const mailShareHref = `mailto:?subject=${encodeURIComponent(shareText)}&body=${encodeURIComponent(`${stripHtml(product.description)}\n\n${shareUrl}`)}`;
  const canNativeShare = typeof navigator.share === 'function';

  root.innerHTML = `
    <div class="container pdp-crumb">
      <nav aria-label="Breadcrumb">
        <ol class="breadcrumb">
          <li><a class="breadcrumb__link" href="index.html">Home</a></li>
          <li aria-hidden="true">${iconSvg('chevron-right', 'icon--sm')}</li>
          <li><a class="breadcrumb__link" href="shop.html?category=${encodeURIComponent(product.category)}">${escapeHtml(catObj ? catObj.name : product.category)}</a></li>
          <li aria-hidden="true">${iconSvg('chevron-right', 'icon--sm')}</li>
          <li><span class="breadcrumb__current">${escapeHtml(product.name)}</span></li>
        </ol>
      </nav>
    </div>

    <section class="section section--compact">
      <div class="container pdp-layout">
        <!-- Gallery -->
        <div class="pdp-gallery" data-js="pdp-gallery">
          <div class="pdp-thumbs" role="group" aria-label="${allVideos.length ? 'Product photos and videos' : 'Product views'}" data-js="pdp-thumbs">
            ${renderThumbsHtml()}
          </div>

          <div class="pdp-main-media">
            <div class="swiper pdp-gallery-swiper" data-js="pdp-gallery-swiper">
              <div class="swiper-wrapper" data-js="pdp-gallery-wrapper">
                ${renderSlidesHtml()}
              </div>
              <div class="swiper-pagination" data-js="pdp-gallery-dots"></div>
            </div>
            <div class="pdp-magnifier" data-js="pdp-magnifier" aria-hidden="true"></div>
          </div>
        </div>

        <!-- Sticky Purchase Panel -->
        <div class="pdp-panel">
          <div class="pdp-panel__header">
            ${(() => {
              let liveCats = [];
              try {
                const raw = window.localStorage.getItem('wv:admin:categories');
                if (raw) {
                  const parsed = JSON.parse(raw);
                  if (Array.isArray(parsed)) liveCats = parsed;
                }
              } catch {}
              const lookupName = (slug) => {
                const live = liveCats.find((c) => c.slug === slug || c.id === slug);
                if (live?.name) return live.name;
                const seeded = CATEGORIES.find((c) => c.id === slug || c.slug === slug);
                return seeded?.name || slug;
              };
              const slugs = Array.isArray(product.categories) && product.categories.length
                ? product.categories
                : (product.category ? [product.category] : []);
              if (!slugs.length) return '';
              return `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">${slugs
                .map(
                  (slug) => `<a href="shop.html?category=${encodeURIComponent(slug)}" style="display:inline-flex;align-items:center;padding:4px 12px;border-radius:var(--radius-pill);background:var(--color-fern-tint);color:var(--color-fern-dark);font-size:var(--text-xs);font-weight:600;text-decoration:none;letter-spacing:0.02em;">${escapeHtml(lookupName(slug))}</a>`
                )
                .join('')}</div>`;
            })()}
            <h1 class="pdp-panel__title">${escapeHtml(product.name)}</h1>
            ${product.advanced?.enableReviews === false ? '' : `<a href="#reviews-section" data-js="pdp-header-rating">${renderRating(product.reviewCount > 0 ? product.rating : 0, product.reviewCount || 0)}</a>`}
          </div>

          <div class="pdp-panel__price-row">
            <div class="price pdp-panel__price">
              <span class="price__current">${escapeHtml(formatPrice(pricing.price))}</span>
              ${pricing.comparePrice ? `<span class="price__old">${escapeHtml(formatPrice(pricing.comparePrice))}</span>` : ''}
            </div>
            ${savings > 0 ? `<span class="badge badge--sale">Save ${escapeHtml(formatPrice(savings))}</span>` : ''}
          </div>

          <div class="pdp-panel__desc">${safeRichHtml(product.shortDescription || product.description)}</div>

          ${(() => {
            const pType = String(product.productType || product.type || 'simple').toLowerCase();
            if (pType === 'affiliate' || pType === 'group' || pType === 'grouped') {
              return sizeGuideCfg
                ? `<div style="display:flex;justify-content:flex-start;"><button type="button" class="btn btn--ghost btn--sm" data-js="open-size-guide">${escapeHtml(sizeGuideCfg.title || 'Size guide')}</button></div>`
                : '';
            }
            const isVariable = pType === 'variable' || (Array.isArray(product.variations) && product.variations.length > 0);
            if (!isVariable) {
              const inv = product.inventory || {};
              const managed = Boolean(inv.manageStock);
              let noteText = 'In stock · Ships within 24 hours';
              let noteOk = true;
              if (managed) {
                const qtyVal = Number(inv.quantity ?? 0);
                const lowThr = Number(inv.lowStockThreshold ?? 5);
                if (qtyVal <= 0) {
                  if ((inv.backorders || 'no') === 'no') {
                    noteText = 'Out of stock';
                    noteOk = false;
                  } else {
                    noteText = 'Available on backorder';
                    noteOk = false;
                  }
                } else if (qtyVal <= lowThr) {
                  noteText = `Only ${qtyVal} left in stock`;
                  noteOk = false;
                } else {
                  noteText = `${qtyVal} in stock · Ships within 24 hours`;
                  noteOk = true;
                }
              } else {
                const st = inv.status || 'instock';
                if (st === 'outofstock') { noteText = 'Out of stock'; noteOk = false; }
                else if (st === 'onbackorder') { noteText = 'Available on backorder'; noteOk = false; }
                else { noteText = 'In stock · Ships within 24 hours'; noteOk = true; }
              }
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <p class="pdp-stock-note ${noteOk ? 'pdp-stock-note--ok' : ''}" data-js="pdp-stock-note" style="margin:0;">
                    ${escapeHtml(noteText)}
                  </p>
                  ${sizeGuideCfg ? `<button type="button" class="btn btn--ghost btn--sm" data-js="open-size-guide">${escapeHtml(sizeGuideCfg.title || 'Size guide')}</button>` : ''}
                </div>
              `;
            }
            return `
          <div class="pdp-option">
            <div class="pdp-option__head">
              <span>Color: <strong data-js="pdp-color-label">${escapeHtml(product.colors[0]?.name || '')}</strong></span>
            </div>
            <div class="quick-view__swatches">
              ${product.colors
                .map(
                  (c, i) => {
                    const hexMap = {
                      red: '#DC2626', brown: '#7C4A2D', navy: '#1A2238', blue: '#2563EB',
                      black: '#1A1A1A', white: '#FFFFFF', ivory: '#EFECE6', natural: '#E4E0D8',
                      stone: '#C9C5BC', charcoal: '#3A3F4B', gray: '#6B7280', grey: '#6B7280',
                      green: '#16A34A', fern: '#2E6B58', sage: '#9DB5A5', olive: '#5C6B52',
                      sand: '#D8C7AE', beige: '#E8DCC8', yellow: '#EAB308', orange: '#EA580C',
                      pink: '#EC4899', purple: '#9333EA', maroon: '#7F1D1D', teal: '#0D9488',
                    };
                    const rawHex = String(c.hex || '').trim();
                    const key = String(c.key || c.name || '').trim().toLowerCase();
                    const resolvedHex = (rawHex && rawHex.toUpperCase() !== '#2E6B58') || key === 'fern'
                      ? (rawHex || hexMap[key] || '#2E6B58')
                      : (hexMap[key] || rawHex || '#2E6B58');
                    return `
                <button type="button" class="swatch-btn ${i === 0 ? 'is-selected' : ''}" data-js="pdp-color" data-key="${escapeHtml(c.key)}" data-name="${escapeHtml(c.name)}" aria-label="${escapeHtml(c.name)}">
                  <span class="swatch-btn__fill" style="--swatch-color:${escapeHtml(resolvedHex)}"></span>
                </button>
              `;
                  }
                )
                .join('')}
            </div>
          </div>

          <div class="pdp-option">
            <div class="pdp-option__head">
              <span>Size: <strong data-js="pdp-size-label">${escapeHtml(selectedSize)}</strong></span>
              ${sizeGuideCfg ? `<button type="button" class="btn btn--ghost btn--sm" data-js="open-size-guide">Size guide</button>` : ''}
            </div>
            <div class="quick-view__sizes">
              ${product.sizes
                .map(
                  (s) => `
                <button type="button" class="size-chip ${s === selectedSize ? 'is-selected' : ''}" data-js="pdp-size" data-size="${escapeHtml(s)}">${escapeHtml(s)}</button>
              `
                )
                .join('')}
            </div>
            <p class="pdp-stock-note ${stockForSize(selectedSize, selectedColor) > 5 ? 'pdp-stock-note--ok' : ''}" data-js="pdp-stock-note">
              ${escapeHtml(formatVarStockText(stockForSize(selectedSize, selectedColor), selectedSize, selectedColor))}
            </p>
          </div>`;
          })()}

          ${(() => {
            const pType = String(product.productType || product.type || 'simple').toLowerCase();
            if (pType === 'affiliate') {
              const extUrl = String(product.external?.url || '').trim();
              const extLabel = String(product.external?.buttonText || '').trim() || 'Buy product';
              return `
                <div class="pdp-cta-row" data-js="pdp-main-cta">
                  <a class="btn btn--primary btn--lg btn--full" href="${escapeHtml(extUrl || '#')}" ${extUrl ? 'target="_blank" rel="noopener noreferrer"' : 'aria-disabled="true"'}>
                    <span>${escapeHtml(extLabel)}</span>
                  </a>
                  <button
                    type="button"
                    class="btn--icon pdp-wish-btn"
                    data-js="toggle-wishlist"
                    data-product-id="${escapeHtml(product.id)}"
                    aria-pressed="${String(wished)}"
                    aria-label="${wished ? 'Remove from wishlist' : 'Save to wishlist'}: ${escapeHtml(product.name)}"
                  >
                    ${iconSvg(wished ? 'heart-filled' : 'heart')}
                  </button>
                </div>
              `;
            }
            if (pType === 'group' || pType === 'grouped') {
              return '';
            }
            return `
          <div class="pdp-cta-row" data-js="pdp-main-cta">
            <div class="qty-stepper" aria-label="Quantity">
              <button type="button" class="qty-stepper__btn" data-js="pdp-dec" aria-label="Decrease quantity">${iconSvg('minus', 'icon--sm')}</button>
              <span class="qty-stepper__value" data-js="pdp-qty">1</span>
              <button type="button" class="qty-stepper__btn" data-js="pdp-inc" aria-label="Increase quantity">${iconSvg('plus', 'icon--sm')}</button>
            </div>

            <button type="button" class="btn btn--primary btn--lg btn--full" data-js="pdp-add">
              <span class="btn__label">Add to bag</span>
            </button>

            <button
              type="button"
              class="btn--icon pdp-wish-btn"
              data-js="toggle-wishlist"
              data-product-id="${escapeHtml(product.id)}"
              aria-pressed="${String(wished)}"
              aria-label="${wished ? 'Remove from wishlist' : 'Save to wishlist'}: ${escapeHtml(product.name)}"
            >
              ${iconSvg(wished ? 'heart-filled' : 'heart')}
            </button>
          </div>`;
          })()}

          ${(() => {
            const ch = getSocialChannels();
            if (!ch.whatsapp.enabled && !ch.messenger.enabled) return '';
            const payload = {
              items: [{ name: product.name, color: selectedColor, size: selectedSize, qty: 1, lineTotal: product.price }],
              total: product.price,
            };
            return `
              <div class="social-order-row" aria-label="Order via chat">
                ${ch.whatsapp.enabled ? `<a class="social-order-btn social-order-btn--wa" data-js="pdp-wa-order" href="${escapeHtml(buildWhatsAppOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>Order on WhatsApp</span></a>` : ''}
                ${ch.messenger.enabled ? `<a class="social-order-btn social-order-btn--msgr" data-js="pdp-msgr-order" href="${escapeHtml(buildMessengerOrderUrl(payload, ch))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2C6.48 2 2 6.14 2 11.24c0 2.9 1.45 5.49 3.72 7.18V22l3.42-1.88c.91.25 1.87.39 2.86.39 5.52 0 10-4.14 10-9.27C22 6.14 17.52 2 12 2z"/><path d="m7.5 13.5 3.1-3.3 2.4 2.3 3.5-3.5"/></svg><span>Order on Messenger</span></a>` : ''}
              </div>
            `;
          })()}

          <div class="pdp-share" aria-label="Share this product">
            <span class="pdp-share__label">
              ${iconSvg('share', 'icon--sm')}
              <span>Share</span>
            </span>
            <div class="pdp-share__actions">
              <button type="button" class="pdp-share__btn pdp-share__btn--pill" data-js="pdp-copy-link">
                <span>Copy link</span>
              </button>
              <a class="pdp-share__btn" href="${escapeHtml(fbShareHref)}" target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook">
                ${iconSvg('facebook', 'icon--sm')}
              </a>
              <a class="pdp-share__btn" href="${escapeHtml(waShareHref)}" target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp">
                ${iconSvg('message-circle', 'icon--sm')}
              </a>
              <a class="pdp-share__btn" href="${escapeHtml(mailShareHref)}" aria-label="Share via email">
                ${iconSvg('mail', 'icon--sm')}
              </a>
              ${
                canNativeShare
                  ? `<button type="button" class="pdp-share__btn pdp-share__btn--pill" data-js="pdp-native-share" aria-label="More share options">More</button>`
                  : ''
              }
            </div>
          </div>

          ${(() => {
            const gIds = Array.isArray(product.linkedProducts?.grouped) ? product.linkedProducts.grouped : [];
            const gItems = gIds.map((gid) => PRODUCTS.find((p) => p.id === gid)).filter(Boolean);
            if (!gItems.length) return '';
            return `
              <div class="pdp-delivery-box" style="margin-top:var(--space-3);" data-js="pdp-grouped-box">
                <p style="font-size:var(--text-xs);font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--color-muted);margin:0 0 var(--space-2);">Grouped products</p>
                <div style="display:flex;flex-direction:column;gap:var(--space-2);">
                  ${gItems.map((gp) => {
                    const thumb = gp.images?.[0] || '';
                    const gpColor = gp.colors?.[0]?.key || 'default';
                    const gpSize = gp.sizes?.[0] || 'One size';
                    return `
                      <div style="display:flex;align-items:center;gap:12px;padding:8px 10px;border:1px solid var(--color-stone);border-radius:12px;background:var(--color-surface);">
                        ${thumb ? `<a href="product.html?id=${encodeURIComponent(gp.id)}" style="flex:0 0 46px;width:46px;height:56px;border-radius:8px;overflow:hidden;display:block;background:var(--color-paper);"><img src="${escapeHtml(thumb)}" alt="${escapeHtml(gp.name)}" style="width:100%;height:100%;object-fit:cover;"></a>` : ''}
                        <div style="min-width:0;flex:1;">
                          <a href="product.html?id=${encodeURIComponent(gp.id)}" style="font-size:var(--text-sm);font-weight:600;color:var(--color-ink);text-decoration:none;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(gp.name)}</a>
                          <span style="font-size:var(--text-xs);color:var(--color-muted);">${escapeHtml(formatPrice(gp.price))}</span>
                        </div>
                        <button type="button" class="btn btn--secondary btn--sm" data-js="pdp-add-grouped" data-pid="${escapeHtml(gp.id)}" data-size="${escapeHtml(gpSize)}" data-color="${escapeHtml(gpColor)}">Add</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          })()}

          ${(() => {
            let storeSettings = {};
            try {
              storeSettings = JSON.parse(window.localStorage.getItem('wv:admin:settings') || '{}') || {};
            } catch {}
            const sh = storeSettings.shipping || {};
            if (sh.pdpDeliveryBoxEnabled === false) return '';
            const thresholdCents = Number(storeSettings.freeShippingCents ?? 0);
            const formattedThreshold = formatPrice(thresholdCents);
            const rawHtml = String(sh.pdpDeliveryHtml || '').trim();
            if (!rawHtml || !stripHtml(rawHtml)) return '';
            const allowedIcons = new Set([
              'truck', 'refresh', 'shield-check', 'package', 'lock', 'check',
              'credit-card', 'tag', 'leaf', 'heart', 'star', 'map-pin',
              'phone', 'mail', 'message-circle', 'bag', 'dollar',
              'alert-circle', 'external-link', 'scissors',
            ]);
            const processedHtml = safeRichHtml(rawHtml)
              .replaceAll('{threshold}', escapeHtml(formattedThreshold))
              .replace(/\{icon:([a-z0-9-]+)\}/gi, (match, name) => {
                const key = String(name).toLowerCase();
                if (!allowedIcons.has(key)) return '';
                return `<span class="pdp-inline-icon" style="display:inline-flex;align-items:center;vertical-align:-0.2em;margin-inline-end:6px;">${iconSvg(key, 'icon--sm')}</span>`;
              });
            return `<div class="pdp-delivery-box pdp-delivery-box--rich">${processedHtml}</div>`;
          })()}

          <!-- Details Accordions -->
          <div>
            ${(() => {
              const adv = product.advanced || {};
              const detailsCareText = String(adv.detailsCare || '').trim();
              const materialsText = String(adv.materialsOrigin || '').trim();
              const shipRetText = String(adv.shippingReturns || '').trim();
              const formatLines = (t) => escapeHtml(t).replace(/\r?\n/g, '<br>');

              const specHtml = (() => {
                const sh = product.shipping || {};
                let wUnit = 'g';
                let dUnit = 'cm';
                try {
                  const raw = window.localStorage.getItem('wv:admin:settings');
                  if (raw) {
                    const parsed = JSON.parse(raw);
                    wUnit = parsed?.products?.weightUnit || wUnit;
                    dUnit = parsed?.products?.dimensionsUnit || dUnit;
                  }
                } catch {}
                const rows = [];
                const skuVal = String(product.sku || product.inventory?.sku || '').trim();
                if (skuVal) rows.push(`<div><strong>SKU:</strong> ${escapeHtml(skuVal)}</div>`);
                const brandSlug = product.brand || (Array.isArray(product.brands) ? product.brands[0] : '') || '';
                if (brandSlug) {
                  let liveBrands = [];
                  try {
                    const raw = window.localStorage.getItem('wv:admin:brands');
                    if (raw) {
                      const parsed = JSON.parse(raw);
                      if (Array.isArray(parsed)) liveBrands = parsed;
                    }
                  } catch {}
                  const hit = liveBrands.find((b) => b.slug === brandSlug || b.id === brandSlug);
                  const brandName = hit?.name || String(brandSlug).replace(/-/g, ' ');
                  rows.push(`<div><strong>Brand:</strong> <a href="shop.html?brand=${encodeURIComponent(brandSlug)}" style="color:var(--color-ink);text-decoration:none;">${escapeHtml(brandName)}</a></div>`);
                }
                if (sh.weight !== '' && sh.weight != null) rows.push(`<div><strong>Weight:</strong> ${escapeHtml(String(sh.weight))} ${escapeHtml(wUnit)}</div>`);
                const dims = [sh.length, sh.width, sh.height].filter((v) => v !== '' && v != null);
                if (dims.length) rows.push(`<div><strong>Dimensions:</strong> ${escapeHtml(dims.join(' × '))} ${escapeHtml(dUnit)}</div>`);
                if (sh.shippingClass) rows.push(`<div><strong>Shipping class:</strong> ${escapeHtml(sh.shippingClass)}</div>`);
                if (!rows.length) return '';
                return `<div style="display:flex;flex-direction:column;gap:4px;${detailsCareText ? 'margin-block-start:var(--space-3);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);' : ''}font-size:var(--text-sm);color:var(--color-ink);">${rows.join('')}</div>`;
              })();

              const tagsHtml = (() => {
                const tags = Array.isArray(product.tags) ? product.tags.filter(Boolean) : [];
                if (!tags.length) return '';
                let liveTags = [];
                try {
                  const raw = window.localStorage.getItem('wv:admin:tags');
                  if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) liveTags = parsed;
                  }
                } catch {}
                const labelFor = (slug) => {
                  const hit = liveTags.find((t) => t.slug === slug || t.id === slug);
                  return hit?.name || String(slug).replace(/-/g, ' ');
                };
                return `<div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-block-start:var(--space-3);padding-block-start:var(--space-3);border-block-start:1px solid var(--color-stone);font-size:var(--text-xs);">
                  <strong style="font-size:var(--text-sm);color:var(--color-ink);margin-inline-end:2px;">Tags:</strong>
                  ${tags
                    .map(
                      (slug) => `<a href="shop.html?tag=${encodeURIComponent(slug)}" style="display:inline-flex;align-items:center;padding:3px 10px;border-radius:var(--radius-pill);background:var(--color-paper);border:1px solid var(--color-stone);color:var(--color-ink);text-decoration:none;font-weight:500;">#${escapeHtml(labelFor(slug))}</a>`
                    )
                    .join('')}
                </div>`;
              })();

              const hasDetails = Boolean(detailsCareText || specHtml || tagsHtml);
              return `
                ${hasDetails ? `
                  <div class="accordion__item">
                    <button type="button" class="accordion__trigger" data-js="accordion-trigger" aria-expanded="true" aria-controls="pdp-acc-details">
                      <span>Details &amp; care</span>
                      ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
                    </button>
                    <div id="pdp-acc-details" class="accordion__panel is-open">
                      <div class="accordion__body">
                        <div class="accordion__inner">
                          ${detailsCareText ? `<div class="pdp-details-rich text-muted">${formatLines(detailsCareText)}</div>` : ''}
                          ${specHtml}
                          ${tagsHtml}
                        </div>
                      </div>
                    </div>
                  </div>
                ` : ''}

                ${materialsText ? `
                  <div class="accordion__item">
                    <button type="button" class="accordion__trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="pdp-acc-materials">
                      <span>Materials &amp; origin</span>
                      ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
                    </button>
                    <div id="pdp-acc-materials" class="accordion__panel">
                      <div class="accordion__body">
                        <div class="accordion__inner text-muted">${formatLines(materialsText)}</div>
                      </div>
                    </div>
                  </div>
                ` : ''}

                ${shipRetText ? `
                  <div class="accordion__item">
                    <button type="button" class="accordion__trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="pdp-acc-shipping">
                      <span>Shipping &amp; returns</span>
                      ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
                    </button>
                    <div id="pdp-acc-shipping" class="accordion__panel">
                      <div class="accordion__body">
                        <div class="accordion__inner text-muted">${formatLines(shipRetText)}</div>
                      </div>
                    </div>
                  </div>
                ` : ''}
              `;
            })()}
          </div>
        </div>
      </div>
    </section>

    <!-- Description & Reviews Tabs -->
    <section id="reviews-section" class="section section--surface">
      <div class="container">
        <div class="tabs" role="tablist" aria-label="Product information" data-js="pdp-tabs">
          <button type="button" class="tabs__tab" role="tab" aria-selected="true" data-tab-value="description">Description</button>
          ${product.advanced?.enableReviews === false ? '' : `<button type="button" class="tabs__tab" role="tab" aria-selected="false" data-tab-value="reviews">Reviews (${product.reviewCount})</button>`}
          <span class="tabs__indicator" data-js="tab-indicator" aria-hidden="true"></span>
        </div>

        <div class="pdp-tabs-content" data-js="pdp-tab-panel-description">
          <div class="prose stack">
            <div>${safeRichHtml(product.description)}</div>
          </div>
        </div>

        <div class="pdp-tabs-content" data-js="pdp-tab-panel-reviews" hidden>
          <div class="reviews-layout">
            <div class="reviews-summary" data-js="pdp-reviews-summary">
              <span class="reviews-summary__score" data-js="pdp-reviews-avg">0.0</span>
              <div data-js="pdp-reviews-stars">${renderRating(0, 0)}</div>
              <div class="stack" style="gap:var(--space-2);" data-js="pdp-reviews-bars">
                ${[5, 4, 3, 2, 1]
                  .map(
                    (star) => `
                  <div class="rating-bar"><span>${star} star</span><div class="rating-bar__track"><div class="rating-bar__fill" style="width:0%"></div></div><span>0%</span></div>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="stack" style="gap:var(--space-5);">
              <div data-js="pdp-review-form-wrap"></div>
              <div class="reviews-list" data-js="pdp-reviews-list">
                <p class="text-muted">Loading reviews…</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Complete the look -->
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div class="section-header__copy">
            <h2>Complete the look</h2>
            <p class="text-muted">Pieces tailored to pair effortlessly with ${escapeHtml(product.name)}.</p>
          </div>
        </div>
        <div class="product-grid" data-js="complete-look"></div>
      </div>
    </section>

    <!-- You may also like -->
    <section class="section section--surface">
      <div class="container">
        <div class="section-header">
          <div class="section-header__copy">
            <h2>You may also like</h2>
          </div>
          <a class="section-header__link" href="shop.html?category=${encodeURIComponent(product.category)}">View more</a>
        </div>
        <div class="product-grid" data-js="related-products"></div>
      </div>
    </section>

    <!-- Sticky mobile bottom bar -->
    <div class="pdp-sticky-bar" data-js="pdp-sticky-bar" aria-hidden="true">
      <div>
        <p style="font-weight:600;font-size:var(--text-sm);">${escapeHtml(product.name)}</p>
        <p class="price__current">${escapeHtml(formatPrice(product.price))}</p>
      </div>
      <button type="button" class="btn btn--primary" data-js="pdp-add">Add to bag</button>
    </div>

    ${sizeGuideCfg ? `
    <!-- Dynamic Size guide modal (loaded from Admin -> Settings -> Products) -->
    <div id="size-guide-modal" class="modal" data-js="size-guide-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(sizeGuideCfg.title)}" aria-hidden="true">
      <div class="modal__dialog" style="max-width:640px;padding:var(--space-6);">
        <button type="button" class="btn--icon modal__close" data-js="close-overlay" aria-label="Close size guide">${iconSvg('close')}</button>
        <div class="stack">
          <h2>${escapeHtml(sizeGuideCfg.title)}</h2>
          ${sizeGuideCfg.note ? `<p class="text-muted">${escapeHtml(sizeGuideCfg.note)}</p>` : ''}
          ${sizeGuideCfg.imageUrl ? `<img src="${escapeHtml(sizeGuideCfg.imageUrl)}" alt="${escapeHtml(sizeGuideCfg.title)}" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--color-stone);">` : ''}
          ${sizeGuideCfg.rows.length ? `
          <div style="overflow-x:auto;">
            <table class="size-table">
              ${sizeGuideCfg.columns.length ? `<thead><tr>${sizeGuideCfg.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>` : ''}
              <tbody>
                ${sizeGuideCfg.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>` : ''}
        </div>
      </div>
    </div>` : ''}
  `;

  initAccordions(root);

  const pauseAllVideos = () => {
    qsa('video.pdp-video-player', root).forEach((v) => {
      if (!v.paused) v.pause();
    });
  };

  // Gallery Swiper synced with desktop/mobile thumbnails
  let gallerySwiper = null;
  if (typeof window.Swiper !== 'undefined') {
    gallerySwiper = new window.Swiper(qs('[data-js="pdp-gallery-swiper"]', root), {
      slidesPerView: 1,
      pagination: { el: '[data-js="pdp-gallery-dots"]', clickable: true },
      on: {
        slideChange(sw) {
          activeImageIdx = sw.activeIndex;
          qsa('[data-js="pdp-thumb"]', root).forEach((t) => {
            t.classList.toggle('is-active', Number(t.dataset.idx) === activeImageIdx);
          });
          pauseAllVideos();
          if (activeImageIdx >= product.images.length) {
            qs('[data-js="pdp-magnifier"]', root)?.classList.remove('is-active');
          }
        },
      },
    });
  }

  // Tabs
  initTabs(qs('[data-js="pdp-tabs"]', root), (val) => {
    const descPanel = qs('[data-js="pdp-tab-panel-description"]', root);
    const revPanel = qs('[data-js="pdp-tab-panel-reviews"]', root);
    if (descPanel) descPanel.hidden = val !== 'description';
    if (revPanel) revPanel.hidden = product.advanced?.enableReviews === false || val !== 'reviews';
  });

  // Real DB Reviews + Write-a-Review form (logged-in users) / Sign in prompt (guests)
  const renderReviewsState = (data) => {
    const count = Number(data?.count || 0);
    const avg = Number(data?.average || 0);
    const breakdown = data?.breakdown || {};
    const list = Array.isArray(data?.reviews) ? data.reviews : [];

    const tabBtn = qsa('[data-js="pdp-tabs"] [role="tab"]', root).find((b) => b.dataset.value === 'reviews' || b.textContent.trim().startsWith('Reviews'));
    if (tabBtn) tabBtn.textContent = `Reviews (${count})`;

    const avgEl = qs('[data-js="pdp-reviews-avg"]', root);
    if (avgEl) avgEl.textContent = avg.toFixed(1);
    const starsEl = qs('[data-js="pdp-reviews-stars"]', root);
    if (starsEl) starsEl.innerHTML = renderRating(avg, count);
    const headerRatingEl = qs('[data-js="pdp-header-rating"]', root);
    if (headerRatingEl) headerRatingEl.innerHTML = renderRating(avg, count);
    const barsEl = qs('[data-js="pdp-reviews-bars"]', root);
    if (barsEl) {
      barsEl.innerHTML = [5, 4, 3, 2, 1]
        .map((star) => {
          const pct = Number(breakdown[String(star)] || 0);
          return `<div class="rating-bar"><span>${star} star</span><div class="rating-bar__track"><div class="rating-bar__fill" style="width:${pct}%"></div></div><span>${pct}%</span></div>`;
        })
        .join('');
    }
    const listEl = qs('[data-js="pdp-reviews-list"]', root);
    if (listEl) {
      listEl.innerHTML = list.length
        ? list
            .map(
              (r) => `
            <article class="review-card">
              <div class="review-card__top">
                <strong>${escapeHtml(r.author)}</strong>
                <span class="text-muted" style="font-size:var(--text-xs);">${r.verified ? 'Verified customer' : 'Customer'}${r.createdAt ? ` &middot; ${escapeHtml(new Date(r.createdAt).toLocaleDateString())}` : ''}</span>
              </div>
              ${renderRating(Number(r.rating || 5), 1).replace('(1)', '')}
              ${r.title ? `<p style="font-weight:600;font-size:var(--text-sm);margin:0;">${escapeHtml(r.title)}</p>` : ''}
              <p class="text-muted" style="margin:0;">${escapeHtml(r.comment || '')}</p>
            </article>
          `
            )
            .join('')
        : `<div class="review-card" style="text-align:center;"><p class="text-muted" style="margin:0;">No reviews yet. Be the first to review ${escapeHtml(product.name)}.</p></div>`;
    }
  };

  const formWrap = qs('[data-js="pdp-review-form-wrap"]', root);
  const currentUser = getUser();
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  if (formWrap) {
    if (!currentUser) {
      const nextUrl = encodeURIComponent(`product.html?id=${product.id}`);
      formWrap.innerHTML = `
        <div class="review-card" style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);flex-wrap:wrap;">
          <p class="text-muted" style="margin:0;font-size:var(--text-sm);">Sign in to add a review for this product.</p>
          <a class="btn btn--secondary btn--sm" href="login.html?next=${nextUrl}">Sign in</a>
        </div>
      `;
    } else {
      const displayName = String(currentUser.name || currentUser.email || 'You');
      const initials = displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('') || 'U';
      const ratingLabels = { 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good', 5: 'Excellent' };
      const starSvg = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.29l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>';

      formWrap.innerHTML = `
        <form class="review-composer" data-js="pdp-review-form">
          <div class="review-composer__head">
            <div class="review-composer__author">
              <span class="review-composer__avatar" aria-hidden="true">${escapeHtml(initials)}</span>
              <div>
                <h3 class="review-composer__title">Write a review</h3>
                <p class="review-composer__meta">Posting publicly as ${escapeHtml(displayName)}</p>
              </div>
            </div>
            <span class="review-rating-pill" data-js="rev-rating-label">5 / 5 · Excellent</span>
          </div>

          <div class="review-composer__rating-row">
            <span class="field__label" style="margin:0;">Your rating</span>
            <input type="hidden" name="rating" value="5" data-js="rev-rating-input">
            <div class="review-stars-picker" role="radiogroup" aria-label="Select star rating" data-js="rev-stars-picker">
              ${[1, 2, 3, 4, 5]
                .map(
                  (n) => `
                <button type="button" class="review-star-btn is-active" data-star="${n}" role="radio" aria-checked="${n === 5}" aria-label="${n} ${n === 1 ? 'star' : 'stars'} — ${ratingLabels[n]}">${starSvg}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="rev-title">Headline <span class="text-muted" style="font-weight:400;">(optional)</span></label>
            <input id="rev-title" class="field__input" type="text" name="title" maxlength="120" placeholder="e.g. Effortless drape and great stitching">
          </div>

          <div class="field">
            <label class="field__label" for="rev-comment">Your review</label>
            <textarea id="rev-comment" class="field__input field__input--textarea" name="comment" rows="3" required minlength="3" maxlength="2000" placeholder="Share how it fits, feels, and wears in real life..."></textarea>
          </div>

          <div class="review-composer__foot">
            <span class="review-composer__hint" data-js="rev-char-count">0 / 2000 characters</span>
            <button type="submit" class="btn btn--primary" style="min-width:160px;"><span class="btn__label">Submit review</span></button>
          </div>
        </form>
      `;

      const revForm = qs('[data-js="pdp-review-form"]', formWrap);
      const ratingInput = qs('[data-js="rev-rating-input"]', revForm);
      const ratingLabel = qs('[data-js="rev-rating-label"]', revForm);
      const starBtns = qsa('[data-star]', revForm);
      const commentEl = qs('#rev-comment', revForm);
      const charEl = qs('[data-js="rev-char-count"]', revForm);

      const paintStars = (val, hovered = 0) => {
        const display = hovered || val;
        starBtns.forEach((b) => {
          const n = Number(b.dataset.star);
          b.classList.toggle('is-active', !hovered && n <= val);
          b.classList.toggle('is-hovered', Boolean(hovered) && n <= hovered);
          b.setAttribute('aria-checked', String(n === val));
        });
        if (ratingLabel) ratingLabel.textContent = `${display} / 5 · ${ratingLabels[display] || ''}`;
      };

      starBtns.forEach((b) => {
        b.addEventListener('mouseenter', () => paintStars(Number(ratingInput.value || 5), Number(b.dataset.star)));
        b.addEventListener('click', () => {
          ratingInput.value = b.dataset.star;
          paintStars(Number(b.dataset.star), 0);
        });
      });
      qs('[data-js="rev-stars-picker"]', revForm)?.addEventListener('mouseleave', () => {
        paintStars(Number(ratingInput.value || 5), 0);
      });
      commentEl?.addEventListener('input', () => {
        if (charEl) charEl.textContent = `${commentEl.value.length} / 2000 characters`;
      });

      revForm?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (!csrfToken) {
          showToast('Submitting reviews requires the Laravel backend.', 'error');
          return;
        }
        const fd = new FormData(revForm);
        const btn = qs('button[type="submit"]', revForm);
        if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
        try {
          const res = await fetch(`/api/v1/products/${encodeURIComponent(product.id)}/reviews`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-CSRF-TOKEN': csrfToken,
            },
            body: JSON.stringify({
              rating: Number(fd.get('rating') || 5),
              title: String(fd.get('title') || '').trim(),
              comment: String(fd.get('comment') || '').trim(),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            const firstErr = data.errors ? Object.values(data.errors).flat()[0] : null;
            showToast(firstErr || data.error || 'Could not submit review.', 'error');
            return;
          }
          revForm.reset();
          ratingInput.value = '5';
          paintStars(5, 0);
          if (charEl) charEl.textContent = '0 / 2000 characters';
          renderReviewsState(data);
          showToast('Thank you! Your review has been posted.');
        } catch {
          showToast('Network error while submitting review.', 'error');
        } finally {
          if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
        }
      });
    }
  }

  if (csrfToken) {
    fetch(`/api/v1/products/${encodeURIComponent(product.id)}/reviews`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok) renderReviewsState(data);
        else renderReviewsState({ count: 0, average: 0, breakdown: {}, reviews: [] });
      })
      .catch(() => renderReviewsState({ count: 0, average: 0, breakdown: {}, reviews: [] }));
  } else {
    renderReviewsState({ count: 0, average: 0, breakdown: {}, reviews: [] });
  }

  // Grouped products quick-add buttons
  qsa('[data-js="pdp-add-grouped"]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.pid;
      const gp = PRODUCTS.find((p) => p.id === pid);
      if (!gp) return;
      addToCart({ productId: gp.id, size: btn.dataset.size || gp.sizes?.[0] || 'One size', color: btn.dataset.color || gp.colors?.[0]?.key || 'default', qty: 1 });
      showToast(`Added ${gp.name} to your bag.`);
    });
  });

  // Complete the look (admin upsells first, then other categories) & Related (same category)
  const upsellIds = Array.isArray(product.linkedProducts?.upsells) ? product.linkedProducts.upsells : [];
  const upsellItems = upsellIds.map((uid) => PRODUCTS.find((p) => p.id === uid && p.id !== product.id)).filter(Boolean);
  const complementary = upsellItems.length
    ? upsellItems.slice(0, 4)
    : PRODUCTS.filter((p) => p.category !== product.category).slice(0, 4);
  const completeGrid = qs('[data-js="complete-look"]', root);
  completeGrid.innerHTML = complementary
    .map((p) => renderProductCard(p, { wishlisted: isWished(p.id) }))
    .join('');
  staggerCards(completeGrid);

  const related = PRODUCTS.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4);
  const relatedGrid = qs('[data-js="related-products"]', root);
  relatedGrid.innerHTML = related
    .map((p) => renderProductCard(p, { wishlisted: isWished(p.id) }))
    .join('');
  staggerCards(relatedGrid);

  // Sticky mobile bar via IntersectionObserver
  const mainCta = qs('[data-js="pdp-main-cta"]', root);
  const stickyBar = qs('[data-js="pdp-sticky-bar"]', root);
  if (mainCta && stickyBar && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      const hiddenAbove = !entries[0].isIntersecting;
      stickyBar.classList.toggle('is-visible', hiddenAbove);
      stickyBar.setAttribute('aria-hidden', String(!hiddenAbove));
    });
    io.observe(mainCta);
  }

  const mainMedia = qs('.pdp-main-media', root);
  const lensEl = qs('[data-js="pdp-magnifier"]', root);
  const LENS_SIZE = 176;
  const LENS_RADIUS = LENS_SIZE / 2;
  const LENS_ZOOM = 2.4;

  const hideLens = () => {
    lensEl?.classList.remove('is-active');
  };

  if (mainMedia && lensEl) {
    const updateLens = (e) => {
      if (e.pointerType !== 'mouse') return;
      if (activeImageIdx >= product.images.length) {
        hideLens();
        return;
      }
      const rect = mainMedia.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      const stem = product.images[activeImageIdx] || product.images[0];
      const imgUrlStr = `url("${imgUrl(stem, 800)}")`;
      if (lensEl.style.backgroundImage !== imgUrlStr) {
        lensEl.style.backgroundImage = imgUrlStr;
      }
      lensEl.style.setProperty('--lens-x', `${(x - LENS_RADIUS).toFixed(1)}px`);
      lensEl.style.setProperty('--lens-y', `${(y - LENS_RADIUS).toFixed(1)}px`);
      lensEl.style.backgroundSize = `${(rect.width * LENS_ZOOM).toFixed(1)}px ${(rect.height * LENS_ZOOM).toFixed(1)}px`;
      lensEl.style.backgroundPosition = `${(LENS_RADIUS - x * LENS_ZOOM).toFixed(1)}px ${(LENS_RADIUS - y * LENS_ZOOM).toFixed(1)}px`;
      lensEl.classList.add('is-active');
    };

    mainMedia.addEventListener('pointerenter', updateLens);
    mainMedia.addEventListener('pointermove', updateLens);
    mainMedia.addEventListener('pointerleave', hideLens);
  }

  const syncPdpImage = (idx) => {
    const totalSlides = product.images.length + allVideos.length;
    activeImageIdx = ((idx % totalSlides) + totalSlides) % totalSlides;
    gallerySwiper?.slideTo(activeImageIdx);
    qsa('[data-js="pdp-thumb"]', root).forEach((t) => {
      t.classList.toggle('is-active', Number(t.dataset.idx) === activeImageIdx);
    });
    if (activeImageIdx < product.images.length) {
      if (lensEl) {
        const stem = product.images[activeImageIdx] || product.images[0];
        lensEl.style.backgroundImage = `url("${imgUrl(stem, 800)}")`;
      }
    } else {
      hideLens();
    }
  };

  root.addEventListener('click', (e) => {
    const thumb = e.target.closest('[data-js="pdp-thumb"]');
    if (thumb) {
      syncPdpImage(Number(thumb.dataset.idx));
      return;
    }

    const lbOpen = e.target.closest('[data-js="open-lightbox"]');
    if (lbOpen) {
      hideLens();
      openPhotoZoom({
        images: product.images,
        index: Number(lbOpen.dataset.idx),
        alt: product.alt,
        triggerEl: lbOpen,
        onChange: syncPdpImage,
      });
      return;
    }

    const copyBtn = e.target.closest('[data-js="pdp-copy-link"]');
    if (copyBtn) {
      const url = window.location.href;
      const markCopied = () => {
        copyBtn.classList.add('is-copied');
        copyBtn.innerHTML = `${iconSvg('check', 'icon--sm')}<span>Copied</span>`;
        announce('Product link copied to clipboard.');
        showToast('Product link copied.');
        setTimeout(() => {
          copyBtn.classList.remove('is-copied');
          copyBtn.innerHTML = '<span>Copy link</span>';
        }, 1800);
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).then(markCopied).catch(() => {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          markCopied();
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        markCopied();
      }
      return;
    }

    const nativeShareBtn = e.target.closest('[data-js="pdp-native-share"]');
    if (nativeShareBtn && typeof navigator.share === 'function') {
      navigator
        .share({
          title: product.name,
          text: `${product.name} — ${formatPrice(product.price)} at Wovenly`,
          url: window.location.href,
        })
        .catch(() => {});
      return;
    }

    const sizeGuideBtn = e.target.closest('[data-js="open-size-guide"]');
    if (sizeGuideBtn) {
      openOverlay(qs('[data-js="size-guide-modal"]', root), sizeGuideBtn);
      return;
    }

    const colorBtn = e.target.closest('[data-js="pdp-color"]');
    if (colorBtn) {
      selectedColor = colorBtn.dataset.key;
      qsa('[data-js="pdp-color"]', root).forEach((b) => b.classList.toggle('is-selected', b === colorBtn));
      qs('[data-js="pdp-color-label"]', root).textContent = colorBtn.dataset.name;
      const st = stockForSize(selectedSize, selectedColor);
      const note = qs('[data-js="pdp-stock-note"]', root);
      if (note) {
        note.textContent = formatVarStockText(st, selectedSize, selectedColor);
        note.classList.toggle('pdp-stock-note--ok', st > 5);
      }
      return;
    }

    const sizeBtn = e.target.closest('[data-js="pdp-size"]');
    if (sizeBtn) {
      selectedSize = sizeBtn.dataset.size;
      qsa('[data-js="pdp-size"]', root).forEach((b) => b.classList.toggle('is-selected', b === sizeBtn));
      qs('[data-js="pdp-size-label"]', root).textContent = selectedSize;
      const st = stockForSize(selectedSize, selectedColor);
      const note = qs('[data-js="pdp-stock-note"]', root);
      if (note) {
        note.textContent = formatVarStockText(st, selectedSize, selectedColor);
        note.classList.toggle('pdp-stock-note--ok', st > 5);
      }
      return;
    }

    if (e.target.closest('[data-js="pdp-dec"]')) {
      qty = Math.max(1, qty - 1);
      qs('[data-js="pdp-qty"]', root).textContent = String(qty);
      return;
    }

    const getMaxAllowedQty = () => {
      const inv = product.inventory || {};
      const pType = String(product.productType || product.type || 'simple').toLowerCase();
      const isVar = pType === 'variable' || (Array.isArray(product.variations) && product.variations.length > 0);
      if (inv.soldIndividually) return 1;
      if (!isVar) {
        if (inv.manageStock) {
          const back = inv.backorders || 'no';
          if (back === 'yes' || back === 'notify') return 99;
          return Math.max(0, Number(inv.quantity ?? 0));
        }
        return inv.status === 'outofstock' ? 0 : 99;
      }
      const back = inv.backorders || 'no';
      if (back === 'yes' || back === 'notify') return 99;
      return Math.max(0, stockForSize(selectedSize));
    };

    if (e.target.closest('[data-js="pdp-inc"]')) {
      const maxQty = getMaxAllowedQty();
      const inv = product.inventory || {};
      if (maxQty <= 0) {
        showToast('This product is currently out of stock.');
        return;
      }
      if (qty >= maxQty) {
        showToast(inv.soldIndividually ? 'Limited to 1 item per order.' : `Only ${maxQty} left in stock.`);
        return;
      }
      qty += 1;
      qs('[data-js="pdp-qty"]', root).textContent = String(qty);
      if (inv.manageStock && inv.backorders === 'notify' && qty > Number(inv.quantity ?? 0)) {
        const note = qs('[data-js="pdp-stock-note"]', root);
        if (note) {
          note.textContent = `Available on backorder (${qty - Number(inv.quantity ?? 0)} backordered)`;
          note.classList.remove('pdp-stock-note--ok');
        }
      }
      return;
    }

    const addBtn = e.target.closest('[data-js="pdp-add"]');
    if (addBtn && addBtn.dataset.busy !== '1') {
      const maxQty = getMaxAllowedQty();
      if (maxQty <= 0) {
        showToast('This product is currently out of stock.');
        return;
      }
      if (qty > maxQty) {
        qty = maxQty;
        const qEl = qs('[data-js="pdp-qty"]', root);
        if (qEl) qEl.textContent = String(qty);
        showToast(`Quantity adjusted to available stock (${maxQty}).`);
        return;
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const originalHtml = addBtn.innerHTML;
      addBtn.dataset.busy = '1';

      const finishPdpAdd = () => {
        addToCart({ productId: product.id, size: selectedSize, color: selectedColor, qty });
        flyToBag(addBtn, `assets/img/products/${product.images[0]}-480.webp`);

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
        finishPdpAdd();
      } else {
        addBtn.classList.add('is-adding');
        addBtn.innerHTML = '<span class="add-mini-spinner" aria-hidden="true"></span><span>Adding</span>';
        setTimeout(finishPdpAdd, 240);
      }
    }
  });
}

initProductPage();
