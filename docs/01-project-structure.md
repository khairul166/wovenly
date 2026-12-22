# 01 – Project Structure

## 1. Folder tree

```
wovenly/
├── index.html                 # Landing page
├── shop.html                  # Product listing
├── product.html               # Product detail (?id=slug)
├── cart.html
├── checkout.html
├── order-confirmation.html
├── wishlist.html
├── account.html               # Dashboard, orders, addresses, profile, security (tabs)
├── login.html
├── register.html
├── forgot-password.html
├── about.html
├── contact.html
├── faq.html
├── shipping-returns.html
├── privacy.html
├── terms.html
├── 404.html
├── robots.txt
├── sitemap.xml
├── site.webmanifest
├── css/
│   ├── style.css              # Shared: tokens, reset, typography, layout, components
│   └── pages/
│       ├── home.css
│       ├── shop.css
│       ├── product.css
│       ├── cart.css
│       ├── checkout.css
│       ├── account.css
│       ├── auth.css           # login, register, forgot-password
│       ├── content.css        # about, faq, contact, legal pages
│       └── error.css
├── js/
│   ├── config.js              # Brand name, currency, free-shipping threshold, tax, etc.
│   ├── main.js                # Entry point loaded on every page
│   ├── layout.js              # Renders header, footer, mini-cart drawer, search overlay
│   ├── store.js               # Cart + wishlist + user state (localStorage) + events
│   ├── ui.js                  # Toast, modal, drawer, accordion, tabs helpers
│   ├── animations.js          # All GSAP code lives here only
│   ├── forms.js               # Validation helpers
│   ├── data/
│   │   └── products.js        # Product + category data
│   └── pages/
│       ├── home.js
│       ├── shop.js
│       ├── product.js
│       ├── cart.js
│       ├── checkout.js
│       ├── wishlist.js
│       ├── account.js
│       └── auth.js
├── assets/
│   ├── fonts/                 # WOFF2 only
│   ├── icons/sprite.svg
│   ├── img/
│   │   ├── brand/             # logo.svg, logo-mark.svg, og-image.jpg, favicons
│   │   ├── hero/
│   │   ├── products/          # slug-1.webp, slug-2.webp ...
│   │   ├── categories/
│   │   └── ui/                # about, banners, empty states
│   └── vendor/
│       ├── gsap.min.js
│       ├── ScrollTrigger.min.js
│       ├── swiper-bundle.min.js
│       └── swiper-bundle.min.css
└── docs/                      # These instruction files
```

Each page loads **only**: `css/style.css`, its own `css/pages/*.css`, `js/main.js` (module) and its own `js/pages/*.js` (module).
Vendor scripts load only on pages that need them (GSAP on home/about; Swiper on home/product).

## 2. Naming rules

| Thing | Rule | Example |
|---|---|---|
| Files & folders | kebab-case, lowercase | `order-confirmation.html` |
| CSS classes | BEM: `block__element--modifier` | `product-card__price--sale` |
| CSS variables | `--category-name` | `--color-ink`, `--space-4` |
| JS files | kebab-case | `store.js` |
| JS variables/functions | camelCase | `addToCart()` |
| JS constants | UPPER_SNAKE_CASE | `STORAGE_KEYS` |
| Data attributes (JS hooks) | `data-js-*` (never style them) | `data-js="add-to-cart"` |
| State classes | `is-*` / `has-*` | `is-open`, `is-active`, `has-error` |
| Images | `slug-view.webp` | `linen-shirt-sage-front.webp` |
| IDs | only for form label links, anchors, ARIA | `id="email"` |

Rule: **style with classes, hook JS with `data-js`, never mix.**

## 3. HTML page boilerplate (every page)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page title – Wovenly</title>
  <meta name="description" content="150-160 chars, specific to the page.">
  <link rel="canonical" href="https://example.com/page.html">

  <!-- Social -->
  <meta property="og:title" content="Page title – Wovenly">
  <meta property="og:description" content="Same as description">
  <meta property="og:image" content="/assets/img/brand/og-image.jpg">
  <meta name="theme-color" content="#F7F7F5">

  <!-- Icons / manifest -->
  <link rel="icon" href="/assets/img/brand/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/img/brand/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">

  <!-- Fonts (preload only the 2 above-the-fold files) -->
  <link rel="preload" href="/assets/fonts/bricolage-grotesque-var.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/instrument-sans-var.woff2" as="font" type="font/woff2" crossorigin>

  <link rel="stylesheet" href="/css/style.css">
  <link rel="stylesheet" href="/css/pages/home.css">
</head>
<body class="page-home">
  <a class="skip-link" href="#main">Skip to content</a>

  <div id="site-header"></div>        <!-- rendered by layout.js, min-height reserved in CSS -->
  <main id="main"> ... </main>
  <div id="site-footer"></div>        <!-- rendered by layout.js -->

  <noscript>Please enable JavaScript to use the cart and checkout.</noscript>
  <script type="module" src="/js/main.js"></script>
  <script type="module" src="/js/pages/home.js"></script>
</body>
</html>
```

Use **root-relative paths** (`/css/...`) when served from the site root. If the template is placed in a sub-folder (e.g. XAMPP `htdocs/wovenly/`), set `<base href="/wovenly/">` once in `layout`-level docs and keep paths relative (`css/style.css`). Pick one approach in the first commit and never mix.

Each page's `<body>` gets a class `page-<name>` for page-specific overrides.

## 4. CSS architecture (`css/style.css`)

Single shared file, organized in this fixed order with section comments:

1. `@font-face`
2. Design tokens (`:root`)
3. Reset / base
4. Typography
5. Layout (container, grid, section spacing, utilities)
6. Components (alphabetical: accordion, badge, breadcrumb, button, card, drawer, footer, form, header, modal, pagination, price, rating, tabs, toast…)
7. Utilities (`.visually-hidden`, `.stack`, `.cluster`, `.text-muted`)
8. Motion & `prefers-reduced-motion`

Rules:
- **Specificity stays flat:** one class per selector; max 2 levels of nesting; no `!important`, no IDs, no element-qualified classes (`div.card`).
- Spacing between page sections comes from **one** rule: `.section { padding-block: var(--section-space); }`. Never add margin to a section's first/last child to fake it.
- Use CSS logical properties (`margin-inline`, `padding-block`) where practical.
- Use `clamp()` for fluid type and spacing, container queries optional for cards.
- Page CSS only adds layout and page-unique parts; it never redefines a component.

## 5. JavaScript architecture

- ES modules, `defer` behavior by default (`type="module"`).
- `main.js` runs on every page: init layout, init store, wire global UI (search, mini cart, wishlist hearts).
- `pages/*.js` only contain that page's logic and import from shared modules.
- **All GSAP code lives in `animations.js`** and is exported as small functions (`heroIntro()`, `bumpCartBadge()`).
- No inline `onclick`. Use event delegation on `data-js` hooks.
- No global variables; no `var`; strict equality; small pure functions.
- Money is stored as **integer cents** and formatted by one helper `formatPrice(cents)`.

## 6. Version control

- Branch per page/feature: `feat/shop-page`.
- Commit format: `type(scope): message` – e.g. `feat(cart): add quantity stepper`.
- Commit order follows `08-build-checklist.md`.
