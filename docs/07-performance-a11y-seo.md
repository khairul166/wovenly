# 07 – Performance, Accessibility & SEO

## 1. Performance budgets (hard limits)

Measured with Lighthouse (mobile, throttled) on a local server build.

| Metric | Target |
|---|---|
| Lighthouse Performance | ≥ 90 on every page |
| LCP | < 2.5 s |
| CLS | < 0.05 |
| INP / TBT | < 200 ms / < 200 ms |
| HTML per page | < 30 KB (gzip) |
| CSS (shared + page) | < 45 KB gzip total |
| JS per page (all scripts, gzip) | < 150 KB (home/product with GSAP + Swiper); < 40 KB on pages without them |
| Fonts | ≤ 2 families, ≤ 4 WOFF2 files, ≤ 120 KB total |
| Hero image (LCP) | ≤ 120 KB, WebP/AVIF |
| Product thumb | ≤ 40 KB at 480w |

If a feature breaks a budget, simplify the feature, don't raise the budget.

## 2. Images

- Formats: WebP (AVIF optional). Never ship PNG/JPG photos.
- Always set `width` and `height` attributes (or `aspect-ratio`) to prevent layout shift.
- `srcset` + `sizes` for product and hero images (480 / 800 / 1200).
- **LCP image** (hero): `fetchpriority="high"`, no `loading="lazy"`, preloaded.
- All other images: `loading="lazy"` and `decoding="async"`.
- Meaningful `alt` text (what the product is: "Sage green relaxed linen shirt, front view"); decorative images `alt=""`.
- Use `<picture>` only when art direction differs per breakpoint.
- Keep source originals out of the deployed folder.

## 3. Fonts

- Self-hosted WOFF2 variable fonts, `font-display: swap`, Latin subset (+ Bengali subset only if needed).
- Preload the two above-the-fold files only.
- Use `size-adjust` / fallback metrics override on the fallback font to reduce shift when fonts swap.

## 4. CSS & JS loading

- CSS in `<head>`, no `@import`. Inline a small critical CSS block (header, hero, tokens) on the home page if LCP > 2.5s.
- Unused CSS removed from page files; no component defined twice.
- Scripts: `type="module"` (deferred). GSAP/Swiper only on pages that use them; initialize Swiper lazily when its section is near the viewport (`IntersectionObserver`).
- Never block rendering with third-party scripts. No analytics/pixels in the template (add later with `async`).
- Use passive listeners for scroll/touch; throttle scroll handlers with `requestAnimationFrame`.
- Prefer `IntersectionObserver` over scroll events.
- Add cache-friendly filenames when deploying (`style.css?v=1.0.0` or hashed) and set long cache headers on `/assets`.

## 5. Accessibility (WCAG 2.2 AA)

**Structure**
- One `<h1>` per page, heading levels never skipped. Landmarks: `header`, `nav`, `main`, `footer`; label multiple `nav`s (`aria-label="Primary"`).
- Skip link as first focusable element.
- `lang="en"` on `<html>` (change on a Bengali page).

**Keyboard & focus**
- Everything usable with keyboard; logical tab order; visible `:focus-visible` ring (fern, 2px, offset 3px).
- Drawers/modals/search: focus trapped, Esc closes, focus returns to trigger, background `inert`.
- Dropdown nav works with Tab, Enter, Esc, arrow keys.

**Semantics**
- Buttons are `<button>`, links are `<a>`. Icon-only controls have `aria-label`.
- Toggle states: `aria-expanded`, `aria-pressed` (wishlist), `aria-current="page"`, `aria-selected` (tabs).
- Live updates: toast `role="status"`; form errors `aria-live="polite"`; cart count change announced via visually hidden live region ("Added Relaxed linen shirt to bag. 3 items in bag.").
- Forms: every input has a visible `<label>`; `autocomplete` attributes (`email`, `name`, `tel`, `street-address`, `postal-code`, `cc-number`, `cc-exp`, `cc-csc`, `new-password`, `current-password`); correct `type` and `inputmode`.

**Visual**
- Contrast ≥ 4.5:1 text, ≥ 3:1 UI components (palette in `02` is pre-checked; re-check any new pairing).
- Never rely on color alone (sale = badge + strikethrough; error = icon + text).
- Text can be zoomed to 200% and reflow at 320px without horizontal scroll.
- Touch targets ≥ 44px; spacing between adjacent targets ≥ 8px.
- Respect `prefers-reduced-motion` and `prefers-contrast` where reasonable.

**Testing:** keyboard-only walkthrough of home → product → add to bag → checkout; screen reader spot-check (NVDA or VoiceOver) on product and checkout; axe DevTools shows 0 critical/serious issues.

## 6. SEO (technical, per page)

- Unique `<title>` (≤ 60 chars) and meta description (150–160 chars).
- Canonical URL, Open Graph + Twitter card tags, `og-image.jpg`.
- Semantic HTML, descriptive link text, breadcrumb markup.
- **Structured data (JSON-LD):** `Organization` + `WebSite` (with SearchAction) on home; `Product` (with `offers`, `aggregateRating`) on product pages; `BreadcrumbList` on inner pages; `FAQPage` on FAQ.
- `robots.txt` (disallow `/cart`, `/checkout`, `/account`, `/order-confirmation`; add `<meta name="robots" content="noindex">` on them too).
- `sitemap.xml` with all public pages.
- Clean URLs when deployed (server rewrite `/shop`, `/product/<slug>`); keep `?id=` working in template mode.
- 404 page returns proper status on deployment.

## 7. Security & privacy basics (front-end)

- No secrets in JS. Mark all mock auth/payment code `DEMO ONLY`.
- Never store card numbers or passwords in `localStorage`.
- External links to social use `rel="noopener noreferrer"`.
- Escape any dynamic text inserted into the DOM.
- Note for production: HTTPS, CSP header, real backend validation, PCI-compliant payment provider (hosted fields / redirect).

## 8. Cross-browser / device matrix (test before "done")

- Chrome, Edge, Firefox, Safari (macOS + iOS), Samsung Internet.
- Widths: 360, 390, 768, 1024, 1280, 1536+; portrait and landscape on phone.
- Throttle: Fast 3G + 4× CPU slowdown spot check for home and shop.
