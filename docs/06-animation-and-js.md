# 06 – Animation & JavaScript

## 1. Libraries (locked)

| Library | Version | Used for | Loaded on |
|---|---|---|---|
| GSAP (core) | 3.12.5 | Hero sequence, number/badge effects, drawer/modal easing helpers | home, about |
| GSAP ScrollTrigger | 3.12.5 | The two scroll-driven moments listed below | home, about |
| Swiper | 11.1.14 | Sliders (mobile product rows, testimonials, product gallery on mobile) | home, product |

Self-host in `assets/vendor/`, pin exact versions, load with `defer`. Everything else is **vanilla JS + CSS**. Simple UI motion (hover, drawers, accordions, toasts) is done with **CSS transitions**, not GSAP.

## 2. Motion principles

- Motion explains a change (opened, added, saved, removed) or draws attention **once**. It is never decoration.
- Easing: `--ease-out` for entrances, `--ease-in-out` for position changes. Durations: fast 150ms (hover), base 250ms (UI), slow 500ms (hero/entrances). Nothing over 900ms except the hero sequence (≤ 1.4s total).
- Animate only `transform` and `opacity` (and `grid-template-rows` for accordions). Never animate `width/height/top/left/box-shadow`.
- `prefers-reduced-motion: reduce` → disable GSAP timelines (render final state), remove transforms/shimmer, keep instant state changes.
- Use `will-change` only during the animation and remove it afterwards.

## 3. The motion budget (the only animations allowed)

| # | Where | Trigger | What happens |
|---|---|---|---|
| 1 | **Home hero (signature moment)** | Page load | Headline lines rise in with a mask reveal (stagger 80ms), then the 3 collage images slide/scale in from slightly offset positions with stagger 120ms, then the marigold badge pops (scale 0→1, slight rotation). ≤ 1.4s total, plays once. |
| 2 | Home – category tiles | Scroll into view (once) | Tiles stagger in (opacity + 24px translateY). **This and #3 are the only scroll reveals on the site.** |
| 3 | About – numbers | Scroll into view (once) | Count-up of the 3 stats (1s). |
| 4 | Add to bag | Click | Button label changes to "Added" with check; bag icon badge bumps (scale 1→1.25→1, 300ms); toast appears; mini-bag drawer does **not** auto-open unless user setting `autoOpenBag` is true. |
| 5 | Wishlist heart | Click | Heart fills with a quick scale pop (1→1.3→1, 250ms), count badge bumps. |
| 6 | Drawers / modals / search overlay | Open/close | Drawer slides from edge (320ms ease-out), backdrop fades (200ms). Modal fades + scale from .98. |
| 7 | Accordion / tabs | Toggle | Height via grid rows (250ms), chevron rotates. Tab underline slides to active tab (250ms). |
| 8 | Product card (desktop, pointer only) | Hover | Second image cross-fade (250ms). Quick-add bar slides up (200ms). |
| 9 | Header | Scroll | Gains shadow after 8px; on scroll-down (>200px) it may hide, on scroll-up shows (transform, 250ms). Optional, off by default. |
| 10 | Page-to-page | Navigation | Native CSS cross-document view transition `@view-transition { navigation: auto; }` with a 200ms fade only. Skipped if unsupported. |
| 11 | Form feedback | Validation | Error message fades in; invalid field gets a single 6px horizontal shake (200ms) on submit only. |
| 12 | Order confirmation | Load | Check icon draws (stroke-dashoffset, 600ms) once. |
| 13 | Skeleton loaders | While loading | Subtle shimmer (1.4s loop); removed when content ready. |
| 14 | Free-shipping progress | Cart change | Bar width transitions via `transform: scaleX()` (300ms). |

Anything not on this list needs an entry in the Decision log in `00-README.md` first.

## 4. JS modules & responsibilities

| Module | Exports / role |
|---|---|
| `config.js` | `BRAND`, `CURRENCY`, `FREE_SHIPPING_CENTS`, `TAX_RATE`, `SHIPPING_METHODS`, `PROMO_CODES` |
| `store.js` | State + persistence + events (see §5) |
| `layout.js` | `renderHeader()`, `renderFooter()`, `renderMiniBag()`, search overlay, sets `aria-current` |
| `ui.js` | `showToast()`, `openDrawer()`, `openModal()`, `trapFocus()`, `initAccordions()`, `initTabs()`, `lockScroll()` |
| `animations.js` | `heroIntro()`, `revealOnScroll()`, `countUp()`, `bumpBadge()`, `popHeart()`, `drawCheck()` – each returns early when reduced motion is on or GSAP is absent |
| `forms.js` | `validateField()`, `validateForm()`, input masks (card, phone), password strength, `fakeSubmit()` |
| `data/products.js` | `PRODUCTS`, `CATEGORIES`, `getProduct(id)`, `queryProducts(filters)` |
| `pages/*.js` | Page-only logic |
| helpers (in `ui.js`) | `formatPrice(cents)`, `debounce()`, `qs()/qsa()`, `renderProductCard(product)` |

## 5. State & data model (`store.js`)

**localStorage keys:** `wv:cart`, `wv:wishlist`, `wv:user`, `wv:orders`, `wv:consent`, `wv:recent` (recently viewed ids).

```js
// Cart item (prices are NOT stored; always looked up from PRODUCTS)
{ productId: "linen-shirt", size: "M", color: "sage", qty: 2 }

// Wishlist
["linen-shirt", "wide-trouser"]

// User (mock)
{ id, name, email, phone, addresses: [{ id, label, name, line1, city, area, postal, country, isDefault }] }

// Order (mock)
{ id: "WV-100245", createdAt, items: [...], totals: { subtotal, shipping, tax, discount, total },
  shipping: {...}, paymentMethod: "cod", status: "processing" }
```

**Public API:** `getCart()`, `addToCart(item)`, `updateQty(key, qty)`, `removeFromCart(key)`, `clearCart()`, `cartCount()`, `cartTotals({promo, shippingMethod})`, `toggleWishlist(id)`, `isWished(id)`, `getUser()`, `login()`, `logout()`, `placeOrder()`.

**Events:** `store.js` dispatches `document.dispatchEvent(new CustomEvent('cart:change'))` and `'wishlist:change'` after every mutation. Header badges and mini-bag listen to these. Wrap every `localStorage` call in try/catch; fall back to in-memory state.

**Money:** integers in cents everywhere. `formatPrice(4800)` → `$48.00` (use `Intl.NumberFormat` with currency from config).

**Product schema (`products.js`):**
```js
{
  id: "linen-shirt",           // slug, used in ?id=
  name: "Relaxed linen shirt",
  category: "shirts",
  tags: ["new", "bestseller"],
  price: 4800, comparePrice: 6000,      // comparePrice optional
  colors: [{ name: "Sage", key: "sage", hex: "#9DB5A5" }],
  sizes: ["XS","S","M","L","XL"],
  stock: { M: 12, L: 3 },
  images: ["linen-shirt-sage-front", "linen-shirt-sage-back"],  // file stems → .webp
  rating: 4.6, reviewCount: 128,
  description: "...", details: ["100% European linen", "Machine wash cold"],
  createdAt: "2026-10-01"
}
```
Seed **24 products** across 4 categories (Shirts, Trousers, Outerwear, Accessories) with varied sale/new/low-stock cases.

## 6. Behavior rules

- **Cart line key** = `${productId}|${size}|${color}`; same key increases qty; max qty per line = stock or 10.
- **Totals:** subtotal → discount (promo) → shipping (free over threshold) → tax (`TAX_RATE` on discounted subtotal) → total. Single function `cartTotals()` used by bag, mini-bag, and checkout.
- **Shop filtering/sorting** is a pure function `queryProducts(params)`; URL ↔ UI sync both ways.
- **Search suggestions:** debounce 150ms, match name/category/tags, max 5.
- **Auth is mock:** passwords are never stored; log in accepts any valid email + password ≥ 8 chars after sign-up. Clearly mark in code with `// DEMO ONLY – replace with real API`.
- **Forms:** validate on blur, then on input after the first error; on submit focus the first invalid field; announce errors with `aria-live="polite"`.
- **Event delegation** on containers; no per-item listeners in loops.
- **Error handling:** missing product, empty cart on checkout, malformed storage → friendly state, never a blank screen or console crash.
- **No `innerHTML` with user-provided strings** (escape or use `textContent`) – even in a demo.

## 7. Code quality

- ESLint-friendly: `const`/`let`, arrow functions, template literals, early returns.
- Each function does one thing; > 40 lines → split.
- Comments explain **why**, not what. Every module starts with a 2-line purpose comment.
