# 08 – Build Checklist

Follow the phases **in order**. Don't start a phase until the previous one passes its checkpoint. Tick items as you go.

---

## Phase 0 – Setup
- [x] Create folder tree from `01-project-structure.md`
- [x] Add fonts (WOFF2), icon sprite, vendor libs (pinned versions)
- [x] Create `config.js` with brand, currency, shipping, tax, promo codes
- [x] Add logo, favicon set, og-image (see `03`)
- [x] Confirm local server runs (XAMPP / Live Server)

**Checkpoint:** an empty page loads with correct fonts, no console errors.

## Phase 1 – Foundation (`css/style.css`)
- [x] `@font-face`, all tokens (`02` §11 + type scale + spacing)
- [x] Reset, base typography, container, grid, utilities, skip link, focus styles
- [x] Reduced-motion rules
- [x] Buttons, forms, badges, price, rating

**Checkpoint:** a throwaway `styleguide.html` (not shipped) shows every token and base component correctly at 360 and 1280.

## Phase 2 – Core data & shell
- [x] `products.js` with 24 products + helpers
- [x] `store.js` (cart, wishlist, user, events) with unit-style console tests
- [x] `layout.js` header, footer, mini-bag, search overlay, mobile menu
- [x] `ui.js` toast, modal, drawer, accordion, tabs, `renderProductCard()`

**Checkpoint:** header/footer render on a blank page; add to bag from console updates badge and persists after reload.

## Phase 3 – Shopping flow (highest value first)
1. [x] `shop.html` + filters/sort/URL sync
2. [x] `product.html` (gallery, variants, add to bag, sticky mobile bar)
3. [x] `cart.html`
4. [x] `checkout.html`
5. [x] `order-confirmation.html`
6. [x] `wishlist.html`

**Checkpoint:** a user can browse → filter → open a product → add to bag → check out → see confirmation, on mobile and desktop, with no errors.

## Phase 4 – Account & auth
- [x] `register.html`, `login.html`, `forgot-password.html`
- [x] `account.html` (overview, orders, addresses, profile, security)
- [x] Route protection + `next` redirect

**Checkpoint:** register → log in → see orders after checkout → log out.

## Phase 5 – Brand & content pages
- [x] `index.html` (hero last – after all its components exist)
- [x] `about.html`, `contact.html`, `faq.html`
- [x] `shipping-returns.html`, `privacy.html`, `terms.html`, `404.html`

## Phase 6 – Motion polish
- [x] Implement only the 14 items in `06` §3 (hero sequence, scroll reveals, bag/heart feedback, drawers, etc.)
- [x] Verify with reduced motion on
- [x] Remove any animation not on the list

## Phase 7 – Quality pass
- [ ] Lighthouse mobile ≥ 90 on all pages; budgets in `07` met
- [ ] axe: 0 critical/serious; keyboard-only walkthrough passes
- [ ] Cross-browser/device matrix in `07` §8
- [ ] HTML validated, no console errors/warnings, no broken links/images
- [ ] SEO: titles, descriptions, JSON-LD, sitemap, robots
- [ ] Final design review: spacing consistency, one bold moment only, copy tone check (`02` §9)

## Phase 8 – Handover
- [x] `README.md` in project root: how to run, how to rebrand, how to add a product, how to add a page
- [x] Remove unused CSS/JS/images; confirm file sizes
- [ ] Tag release `v1.0.0`

---

## Definition of Done – every page

- [x] Matches the section order and content in `05-pages-spec.md` (for `index.html`)
- [x] Uses tokens only (no raw hex, random px, or one-off fonts)
- [x] Reuses components; no duplicate component CSS
- [ ] Looks right at 360 / 768 / 1024 / 1280 (no horizontal scroll, no overlap) *(pending live browser visual check)*
- [x] All states done: hover, focus-visible, active, disabled, loading, empty, error
- [x] One `<h1>`, correct heading order, landmarks, alt text, labels
- [x] Unique title + meta description + canonical + OG tags
- [x] Every `<img>` has `width`/`height`; LCP image prioritized, others lazy
- [x] Animations limited to the approved list; reduced motion respected
- [ ] No console errors; passes Lighthouse targets *(asset/bundle size budgets verified; live Lighthouse pending)*
- [x] Copy follows voice rules (sentence case, specific, no filler)
- [x] Deviations (if any) logged in `00-README.md` Decision log

## Definition of Done – whole project

- [x] All pages in scope exist and are linked from nav/footer where appropriate
- [x] Complete flow works: browse → bag → checkout → confirmation → account order history
- [x] Rebranding checklist in `03` §4 works in under 5 minutes
- [ ] Performance, accessibility, and cross-browser checks signed off *(automated file/link/budget audits passed; live browser Lighthouse/axe pass pending)*
