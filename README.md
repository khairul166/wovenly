# Wovenly – Static Multi-Page E-Commerce Template

A fast, accessible, responsive multi-page fashion & lifestyle storefront built with pure **HTML, CSS, and vanilla JavaScript (ES modules)** — zero framework, zero build step.

## 1. How to run locally

ES modules (`<script type="module">`) and external SVG sprites (`assets/icons/sprite.svg`) require an HTTP server (do not open via `file://`).

- **VS Code Live Server:** Right-click `index.html` → *Open with Live Server*.
- **XAMPP:** Copy the folder into `htdocs/wovenly/` and visit `http://localhost/wovenly/`.
- **Node / Python one-liner:**
  ```bash
  npx serve .
  # or
  python -m http.server 4173
  ```

## 2. How to rebrand in 5 minutes

1. Edit `js/config.js` → update `BRAND`, `CURRENCY`, `FREE_SHIPPING_CENTS`, `TAX_RATE`, `SHIPPING_METHODS`, and `PROMO_CODES`.
2. Replace `assets/img/brand/*` (`logo.svg`, `logo-mark.svg`, `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `og-image.jpg`).
3. Edit the `:root` color tokens in `css/style.css` (`--color-paper`, `--color-ink`, `--color-fern`, `--color-marigold`).
4. Search and replace `Wovenly` in `<title>` and `<meta>` tags across the `.html` pages.
5. Update `site.webmanifest` (`name`, `short_name`, `theme_color`).

## 3. How to add a product

1. Place 4:5 WebP images (`<slug>-front-480.webp`, `<slug>-front-800.webp`, and optional `<slug>-detail-480.webp` / `-800.webp`) in `assets/img/products/`.
2. Add an entry to `PRODUCTS` in `js/data/products.js` with integer `price` (in cents), `category`, `colors`, `sizes`, `stock`, `images`, and `details`.
3. Every product grid, search overlay suggestion, mini-bag item, and product detail page (`product.html?id=<slug>`) updates automatically.

## 4. How to add a page

1. Copy the HTML boilerplate from `docs/01-project-structure.md` (keeping relative paths `css/style.css`, `js/main.js`, `#site-header`, `#main`, `#site-footer`).
2. Add a unique `page-<name>` class on `<body>` and link a page-specific stylesheet under `css/pages/` only for page-unique layout rules.
3. Add any page navigation links inside `js/layout.js` (single source of truth for header, mega menu, mobile drawer, and footer).

## 5. Pages included (19)

`index.html`, `shop.html`, `product.html`, `cart.html`, `checkout.html`, `order-confirmation.html`, `track-order.html`, `wishlist.html`, `account.html`, `login.html`, `register.html`, `forgot-password.html`, `about.html`, `contact.html`, `faq.html`, `shipping-returns.html`, `privacy.html`, `terms.html`, `404.html`.
