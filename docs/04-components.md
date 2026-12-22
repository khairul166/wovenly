# 04 – Components

Build each component **once** in `css/style.css` (+ JS in `ui.js` / `layout.js` when interactive). Pages reuse them. All states listed must exist: default, hover, focus-visible, active, disabled (where relevant).

Focus style (global): `outline: 2px solid var(--color-fern); outline-offset: 3px;` – never remove outlines without replacement.

---

## 1. Header (`layout.js`)

- **Announcement bar** (optional, dismissible): ink background, paper text, 36px high, one short message ("Free shipping over $75").
- **Main bar**: sticky, white (`--color-surface`), height `--header-h`, bottom border stone. After 8px scroll: border → `--shadow-sm`.
- **Mobile (<1024):** hamburger (left) · logo (center) · search, wishlist, bag (right). Menu opens as a full-height left drawer with links, account link, and secondary links.
- **Desktop (≥1024):** logo (left) · nav (center: Shop, New in, Collections, About, Contact) · search, account, wishlist, bag icons (right).
- **Shop dropdown** (desktop): simple panel with 3 columns of category links + one featured image. Opens on hover/focus, closes on Escape/blur. No heavy mega menu.
- **Badges** on wishlist and bag icons: count bubble, fern background, paper text, 18px, bumps (scale) when count changes.
- **Search**: icon opens a top overlay with a large input, popular searches, and live product suggestions (max 5) filtered from `products.js`.

## 2. Footer (`layout.js`)

Ink background, paper text. Top row: newsletter signup (one-line email + button). Main: logo + short blurb, 3 link columns (Shop, Help, Company), contact info, social icons. Bottom: copyright, payment icons, links to Privacy/Terms. Mobile: link columns become accordions.

## 3. Buttons

| Variant | Style |
|---|---|
| `.btn--primary` | Fern bg, white text, pill, hover `fern-dark`, pressed `scale(.98)` |
| `.btn--secondary` | Transparent, 1.5px ink border, ink text; hover: ink bg + paper text |
| `.btn--ghost` | No border; underlined text link style |
| `.btn--danger` | Error text + border; hover error-tint bg |
| Sizes | `--sm` 36px, default 48px, `--lg` 56px; padding-inline 24px (default) |
| Loading | Spinner replaces label, width preserved, `aria-busy="true"` |
| Disabled | 45% opacity, `cursor: not-allowed`, no hover effect |

Icon-only buttons are 44×44, circular, with `aria-label`.

## 4. Product card (`.product-card`)

```
┌───────────────┐
│   image 4:5   │  ♡ wishlist (top-right, 40px circle, white)
│               │  [Sale −20%] badge (top-left)
│               │  Quick add bar (desktop hover / mobile always: small "+ " button bottom-right)
└───────────────┘
Product name (text-base, 500, 2 lines max)
Category or color count (text-sm, muted)
$48  ~~$60~~     (price: ink 600; old price muted + line-through)
● ● ● color swatches (max 4, +N)
```
- Border: 1px stone on image container only; card itself has no background/shadow.
- Hover (desktop, pointer devices only): image swaps to second photo (cross-fade 250ms). **No lift, no scale on whole card.**
- Whole card is one link (`<a>` on title, stretched via `::after`), heart and quick-add are separate buttons above it.
- Skeleton variant for loading: stone blocks with shimmer (disabled under reduced motion).

## 5. Price (`.price`)
Current price (600), old price (muted, strikethrough), optional savings text ("Save $12"). Always rendered via `formatPrice()`. Tabular numerals.

## 6. Badges / chips
- Badge: `--radius-xs`, 12px text, 600 weight, padding 4×8.
- Filter chip: pill, 1px stone border; selected = ink bg + paper text, with remove "×".

## 7. Rating
5 stars (marigold filled, stone empty), supports halves, followed by `4.6 (128)`. `aria-label="Rated 4.6 out of 5 from 128 reviews"`.

## 8. Forms
- Label above input (14px, 500). Input: 48px high, `--radius-sm`, 1px stone border, white bg, 16px text (prevents iOS zoom).
- Focus: border fern + 3px fern-tint ring.
- Error: border error, message below with icon in `--color-error`, `aria-describedby` linked, `aria-invalid="true"`.
- Success (valid): subtle check icon (optional, on blur).
- Required: marked in label text "(optional)" for optional fields instead of asterisks.
- Components: text, email, password (show/hide toggle), tel, textarea, select (custom styled native), checkbox, radio (card-style for shipping/payment), switch, qty stepper (pill: − 1 +), size selector (square chips), color swatches (circles with ring on selected), promo code field (input + button), file upload (avatar, optional).

## 9. Mini-bag drawer (`layout.js` + `store.js`)
Right drawer, 420px max (full width < 480px), `--shadow-lg`. Header "Your bag (3)", free-shipping progress bar (fern fill; message "You're $22 away from free shipping"), item list (thumb 72×90, name, variant, qty stepper, remove, price), subtotal, buttons "Checkout" (primary) and "View bag" (secondary). Empty state with "Continue shopping". Focus trapped, Esc closes, background scroll locked, returns focus to trigger.

## 10. Quick view modal
Centered modal (max 960px): image gallery left, name/price/size/color/qty/Add to bag right, link "View full details". Full-screen sheet on mobile. Focus trap + Esc.

## 11. Toast
Bottom-center (mobile) / bottom-right (desktop), ink bg, paper text, 4s auto-dismiss, `role="status"`, optional "Undo"/"View bag" action. Max 2 visible.

## 12. Breadcrumb
`Home / Shop / Shirts`, 14px muted, current page ink, separators are chevrons. Included on shop, product, account, content pages.

## 13. Pagination / load more
Shop uses a **"Show more" button** (progressive) with count "Showing 12 of 48" and a thin progress bar. Numbered pagination only if a page is requested.

## 14. Accordion (FAQ, filters, footer mobile, product details)
Button header with chevron that rotates 180° (250ms), content height animates via `grid-template-rows: 0fr → 1fr`. Native `<details>` fallback. One-open-at-a-time optional via data attribute.

## 15. Tabs (account, product info)
Underline tabs, active = ink text + 2px fern underline. Keyboard: arrow keys, `role="tablist"`. On mobile, tabs become a horizontal scroll row.

## 16. Filters & sorting (shop)
- Desktop: left sidebar 260px (Category, Price range slider with two inputs, Size chips, Color swatches, Availability, Rating). Sticky.
- Mobile: "Filters" button opens bottom sheet drawer with "Show 24 results" apply button and "Clear all".
- Sort select top-right: Featured, Newest, Price low–high, Price high–low, Best rated.
- Active filters shown as removable chips above the grid.

## 17. Image gallery (product)
Desktop: vertical thumbnails left + large image, click to open lightbox (simple custom, no library) with arrow/Esc navigation. Mobile: Swiper with pagination dots, pinch-zoom allowed.

## 18. Order summary (cart/checkout)
Sticky card on desktop: item list (collapsible on mobile), subtotal, shipping, tax, discount, **total** (large). Includes promo code field and trust row (secure checkout, returns).

## 19. Stepper (checkout only)
Real sequence, so numbering is justified: `1 Details → 2 Shipping → 3 Payment`. Completed steps show check, current is filled fern, upcoming stone.

## 20. Empty / error / success states
Centered, max 420px: simple line icon in fern-tint circle, heading, one sentence, one primary button. Used for empty bag, empty wishlist, no results, 404, order confirmation.

## 21. Skeletons & loading
Skeleton cards while `products.js` data renders (even if instant, keep structure to avoid shift). Button spinners for submits. No full-page spinners.

## 22. Newsletter signup
Single email field + "Subscribe" button; inline success message replaces form ("You're in. Check your inbox to confirm."). Validation per forms rules.

## 23. Trust bar
4 items in a row (2×2 on mobile): Free shipping over $75 · 30-day returns · Secure payment · Support 7 days. Icon + one line each.

## 24. Cookie notice (optional)
Small bottom-left card, 2 buttons "Accept" / "Decline". Stores choice in `wv:consent`.
