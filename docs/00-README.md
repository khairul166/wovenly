# Wovenly – E-commerce Template: Project Rules

> **Read this file first, every time.** Then read only the file(s) relevant to the task you are doing.
> If a request conflicts with these files, these files win. If something is not covered, ask before inventing.

**Working brand name:** Wovenly (placeholder – easy to swap, see `03-brand-and-logo.md`)
**Default niche:** Fashion / lifestyle (apparel, accessories). Structure works for any product store.
**Goal:** A fast, elegant, fully responsive, multi-page e-commerce front-end template with tasteful animation.

---

## 1. File index

| File | What it controls |
|---|---|
| `00-README.md` | Rules, locked decisions, how to work (this file) |
| `01-project-structure.md` | Folders, file names, HTML boilerplate, CSS/JS architecture |
| `02-design-system.md` | Colors, typography, spacing, radius, shadows, breakpoints, layout, copy voice |
| `03-brand-and-logo.md` | Brand name, logo (SVG), favicon, usage, how to rebrand |
| `04-components.md` | Every reusable UI component and its states |
| `05-pages-spec.md` | Every page: sections, order, content, interactions |
| `06-animation-and-js.md` | Libraries, motion rules, JS modules, cart/wishlist data model |
| `07-performance-a11y-seo.md` | Speed budgets, accessibility, SEO, image/font rules |
| `08-build-checklist.md` | Build order (phases) and Definition of Done |

---

## 2. Locked decisions (do not change without asking)

| Area | Decision |
|---|---|
| Stack | Static multi-page site: **HTML + CSS + vanilla JS (ES modules)**. No framework, no jQuery, no Bootstrap, no build step. |
| JS libraries | **GSAP 3.12.5** (+ ScrollTrigger) for animation, **Swiper 11.1.14** for sliders. Nothing else. |
| Icons | Inline SVG sprite (`assets/icons/sprite.svg`), Lucide-style 1.75px stroke. No icon font. |
| Fonts | **Bricolage Grotesque** (headings) + **Instrument Sans** (body). Self-hosted WOFF2. |
| Colors | Paper `#F7F7F5`, Ink `#1A2238`, Fern `#2E6B58`, Marigold `#E9A23B` + neutrals (see `02`). |
| Persistence | `localStorage` only (cart, wishlist, mock user). Prefix `wv:`. |
| Data | Products live in `js/data/products.js`. No backend. |
| Currency | Set once in `js/config.js` (default `$`). Never hard-code currency in HTML. |
| Mobile-first | Write base CSS for mobile, enhance with `min-width` media queries. |
| Language | English UI copy, sentence case. Layout must not break with longer text (e.g. Bengali). |

> Run the site through a local server (XAMPP `htdocs` or VS Code Live Server). ES modules do not work when opening files with `file://`.

---

## 3. Golden rules

1. **Tokens only.** Never write a raw hex, px font-size, or random spacing in a component. Use the CSS variables from `02-design-system.md`.
2. **One source of truth.** Header, footer, and cart drawer are rendered by `js/layout.js` – never copy-paste them into pages.
3. **Components before pages.** Build/reuse a component from `04` before writing page-specific CSS.
4. **Mobile first, then 768 → 1024 → 1280.** Test at 360px width before anything else.
5. **Motion budget.** Only the animations listed in `06`. No extra "fade-up on every section".
6. **No layout shift.** Every `<img>` has `width` and `height`; header/footer reserve their height.
7. **Accessible by default.** Visible focus, keyboard navigable, labels on every input, `prefers-reduced-motion` respected.
8. **Performance budgets are hard limits** (see `07`). If a change breaks a budget, simplify the change.
9. **Naming is fixed** (see `01`). BEM-style classes, kebab-case files.
10. **One memorable thing.** The landing hero is the single bold moment; everything else stays calm and disciplined.
11. **Real-looking content.** No "Lorem ipsum" in visible UI; use realistic product names, prices, and short, specific copy.
12. **Finish a page fully** (all breakpoints, states, a11y) before starting the next.

---

## 4. Scope

**In scope (v1):** Home, Shop (listing), Product detail, Cart, Checkout, Order confirmation, Wishlist, Account (dashboard, orders, addresses, profile, security), Sign in, Sign up, Forgot password, About, Contact, FAQ, Shipping & returns, Privacy, Terms, 404.

**Out of scope (v1):** Real backend/payments, CMS, blog, multi-language switcher, dark mode, reviews submission, admin panel. Keep the code ready for them (clean data layer) but don't build them.

---

## 5. How to start any task (copy/paste prompt for AI tools)

```
Follow the project rules in /docs (00-README.md first).
Task: <describe task, e.g. "Build shop.html">.
Read the relevant spec files before coding (05-pages-spec.md, 04-components.md, 02-design-system.md).
Use design tokens only, reuse existing components, respect the motion budget and performance budgets.
When done, tick the Definition of Done in 08-build-checklist.md and list any deviations.
```

---

## 6. Change control

- Deviation needed? Write it at the bottom of this file under **Decision log** with date and reason, then proceed.
- Never silently change colors, fonts, libraries, or folder structure.

### Decision log
- **2026-12-08:** Built Phases 0–2 plus `index.html` (landing page) ahead of Phase 3–4 inner pages per user task request ("Create a landing page"). Inner pages (`shop.html`, `product.html`, `cart.html`, `checkout.html`, etc.) remain queued for follow-up tasks.
- **2026-12-08:** Hid `.site-footer__top` on `.page-home` via `css/pages/home.css` so Home's Section 10 ink Newsletter band is not duplicated directly above the footer's newsletter row; all other pages keep the footer newsletter row.
- **2026-12-08:** Standardized on relative paths (`css/style.css`, `assets/...`, `js/...`, `../assets/fonts/...`) rather than root-relative leading-slash paths so the template works cleanly from site root, XAMPP subfolders (`htdocs/wovenly/`), and direct file previews.
- **2026-12-08:** Per user request for a richer flagship design ("use mega menu, sliders to the design"), upgraded the desktop Shop dropdown to a full-width interactive editorial mega menu with live category previews, and expanded Swiper 11.1.14 sliders on `index.html` to cover the Hero campaign showcase, New Arrivals carousel, Shop-the-Look hotspot banner, Testimonials, and Lookbook strip while keeping all locked tokens, fonts, libraries, and performance budgets intact.
- **2026-12-09:** Per user request ("add animations to make this site interesting"), expanded the motion system inside `js/animations.js` and `css/style.css` to include a scroll progress hairline, hero curtain reveals + scroll-scrubbed frame parallax, section/craft/lookbook ScrollTrigger choreography, pulsing Shop-the-Look hotspot rings, staggered filter/tab card cascades, subtle pointer-only magnetic CTAs, a WAAPI fly-to-bag parcel arc, and a pause-on-hover editorial craft marquee — all strictly GPU-composited (`transform`/`opacity`/`clip-path`) and disabled under `prefers-reduced-motion: reduce`.
- **2026-12-09:** Per user feedback ("heading texts are too big than body texts"), tightened the fluid heading tokens in `css/style.css` (`--text-2xl` max 24px, `--text-3xl` max 32px, `--text-4xl` max 44px, `--text-hero` max 76px) and scaled card/panel `<h2>` titles (`.checkout-card`, `.summary-card`, `.account-panel`, `.contact-card`, `.empty-state`) to `--text-2xl` so headings stay well-proportioned to 16px body text.
- **2026-12-09:** Per user request ("add animation to all pages all section"), added `initSiteMotion()` in `js/animations.js` (live `IntersectionObserver` + `MutationObserver` + WAAPI/GSAP entrances) so every section, card, and footer across all 18 pages animates smoothly on load and scroll without ever pre-hiding elements at `opacity: 0`.
- **2026-12-09:** Per user request ("Create a separate order tracking page"), added `track-order.html` + `css/pages/track-order.css` + `js/pages/track-order.js`, supporting real local `wv:orders` lookups plus a demo shipment (`WV-100245`), `?order=` URL sync, 4-step milestone timeline, and scan log, and linked it from the footer, Mega Menu, mobile menu, Order Confirmation, and Account orders.
- **2026-12-16:** Per user request, added a zero-dependency Bangladesh address dataset and cascading dropdown API (`js/data/bd-locations.js`) covering all 8 divisions, all 64 districts, major cities/thanas/upazilas, and 4-digit postcodes, integrated into `checkout.html` and `account.html` with graceful free-text fallback for non-Bangladesh countries.
- **2026-12-19:** Per user request ("create admin dashboard to manage this site. you can use modern js, css libs for it"), added `admin.html`, `css/pages/admin.css`, and `js/pages/admin.js` (using Chart.js 4.4.7 with SVG fallback) providing Overview analytics, full Products CRUD + Product Video Manager, Orders fulfillment + printable invoice + CSV export, Customers directory, Promotions CRUD, and Store Settings — all synced live to the storefront via `localStorage` (`wv:admin:*`).
