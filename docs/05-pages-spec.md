# 05 – Pages Spec

Each page = header + `<main>` sections in the order below + footer. Components referenced are from `04-components.md`. Every page needs: unique `<title>` + meta description, breadcrumb (except home), responsive behavior at 360 / 768 / 1024 / 1280, and all states (empty, error, loading) where relevant.

---

## 1. Home – `index.html`

**Job:** make the brand feel worth exploring in 5 seconds, then route people to products.

### Sections (in order)
1. **Hero (the one bold moment)** – Left-aligned oversized headline in `--text-hero` ("Everyday pieces, made to last."), one-line support text, two buttons (Shop new in / Explore collections). Right side: a **collage of 3 product/lifestyle images** (different aspect ratios, `--radius-lg`, slightly overlapping) with a small marigold circle badge ("New season"). Entrance is the single orchestrated GSAP sequence (see `06`).
2. **Trust bar** (4 items).
3. **Shop by category** – 4–6 category tiles (image + name + item count). Horizontal scroll on mobile, grid on desktop.
4. **New arrivals** – 8 product cards (grid; Swiper on mobile only). Heading + "View all" link.
5. **Editorial split banner** – large image + short story + CTA (e.g. "The linen edit"), image/text swap sides on desktop. Marigold-tint or fern-tint background.
6. **Best sellers** – tabs by category (All / Shirts / Trousers / Accessories) filtering 8 cards (no page reload).
7. **Brand values** – 3 columns: material, craft, delivery promise (icon + title + 1 sentence). Not numbered.
8. **Testimonials** – Swiper, 1 on mobile / 3 on desktop, quote + name + product bought + 5 stars.
9. **Instagram/lookbook strip** – 6 square images, link to social.
10. **Newsletter** – ink band, headline + email form.

```
Desktop hero wireframe
┌──────────────────────────────────────────────┐
│ Everyday pieces,        ┌────┐ ┌─────────┐   │
│ made to last.           │ img│ │  img    │   │
│ short sentence          │    │ │         │   │
│ [Shop new in] [Explore] └────┘ └──┬──────┘   │
│                      (New season)│ img │      │
└──────────────────────────────────────────────┘
```

## 2. Shop – `shop.html`

- Page header: breadcrumb, title (category name or "All products"), result count, short description.
- Toolbar: Filters button (mobile), active filter chips, Sort select, grid/list density toggle (2 / 3-4 columns on mobile/desktop optional).
- Layout: sidebar filters (desktop) + product grid.
- URL params drive state: `?category=shirts&sort=price-asc&size=m&min=20&max=100&page=1` (use `URLSearchParams`, `history.replaceState`).
- "Show more" loads next 12. Empty state "No products match your filters" with "Clear filters".
- Category banner (optional) with short copy on top when a category is selected.
- Search results reuse this page: `?q=linen` with heading `Results for "linen"`.

## 3. Product detail – `product.html?id=<slug>`

- Breadcrumb → gallery (left, 7 cols) + purchase panel (right, 5 cols, sticky on desktop).
- Purchase panel: title (h1), rating link to reviews, price, short description, color swatches, size chips (+ "Size guide" modal), qty stepper, **Add to bag** (primary) + wishlist heart, delivery estimate, stock note ("Only 3 left" if ≤ 5).
- Below panel: accordion – Details & care, Materials, Shipping & returns.
- Sticky **mobile bottom bar** with price + Add to bag, appears once main button leaves viewport.
- Tabs/sections: Description, Reviews (static sample list + rating breakdown bars), Questions (optional).
- "Complete the look" (3–4 cards) and "You may also like" (Swiper on mobile, 4-up grid desktop).
- Handles invalid/missing id with the 404-style empty state.
- Product JSON-LD structured data injected from the product data.

## 4. Bag – `cart.html`

- Title "Your bag (n)". Two columns on desktop: item list (left) + sticky order summary (right).
- Item row: image, name, variant, price, qty stepper, "Save for later" (moves to wishlist), remove.
- Free-shipping progress bar, promo code field (accepts `WELCOME10` = 10% in demo), delivery estimate selector (optional).
- Empty state with button + 4 recommended products.
- Primary: **Checkout**. Secondary link: Continue shopping.

## 5. Checkout – `checkout.html`

- Minimal header (logo + "Secure checkout" lock + back to bag) – no full navigation to reduce exits.
- Stepper: Details → Shipping → Payment, shown as an accordion-style single page on mobile and a 2-column layout (form left, summary right) on desktop.
  1. **Details**: email, "Have an account? Sign in", name, phone, address (country, city, area/district, street, postal code).
  2. **Shipping method** (card-style radios): Standard (3–5 days), Express (1–2 days), Pickup – with price and ETA.
  3. **Payment** (card-style radios): Card (number, expiry, CVC – UI only, formatted with simple input masks), Cash on delivery, optional mobile wallet. Billing same-as-shipping checkbox.
- Order summary with items and totals (updates with shipping choice).
- Inline validation per field; focus moves to first error on submit.
- "Place order" button with loading state → saves order to `wv:orders` → redirects to confirmation.
- Trust row + links to policies.

## 6. Order confirmation – `order-confirmation.html`

Centered: check icon (the one allowed small checkmark draw animation), "Thanks, {name}. Your order is confirmed.", order number, email notice, summary card (items, address, shipping, payment), buttons "Continue shopping" and "View my orders". Redirects to home if no recent order.

## 7. Wishlist – `wishlist.html`

Grid of product cards with filled hearts, "Add to bag" on each (opens size picker if variant needed), "Remove", "Move all to bag", share-wishlist copy-link button (copies URL with ids). Empty state. Syncs count in header live.

## 8. Account – `account.html`

Tabs/sidebar (sidebar desktop, scroll tabs mobile): 
- **Overview**: greeting, recent order, quick links, saved items count.
- **Orders**: list with status chips (Processing, Shipped, Delivered), order details expand, "Buy again".
- **Addresses**: cards with default badge, add/edit modal, delete confirm.
- **Profile**: name, email, phone, birthday, avatar (optional).
- **Security**: change password, sign out all devices (UI only).
- **Wishlist shortcut** and **Log out**.
Protected: if no `wv:user`, redirect to `login.html?next=account.html`. Data is mock only.

## 9. Sign in – `login.html`

Split layout on desktop (image left 50%, form right), form only on mobile. Fields: email, password (show/hide), "Remember me", "Forgot password?", **Sign in** button, divider, social buttons (UI only: Google, Facebook), link to register. Validation + friendly error "Email or password is incorrect."

## 10. Sign up – `register.html`

Same split layout. Fields: full name, email, password (strength meter + rules list), confirm password, terms checkbox, newsletter checkbox (optional). Button **Create account**. On success: mock user saved, toast, redirect to `next` or account.

## 11. Forgot password – `forgot-password.html`

Centered card: email field, "Send reset link", success state replaces form, "Back to sign in".

## 12. About – `about.html`

Hero (short statement + large image) · Our story (2 paragraphs, image) · Values (3 items) · Numbers (3 real-looking facts, e.g. "12 partner workshops") · Team grid (4–6, photo + name + role) · Materials & sustainability · CTA to shop. Keep text blocks ≤ 65ch.

## 13. Contact – `contact.html`

Two columns: form (name, email, topic select, order number optional, message, consent) + contact details card (email, phone, hours, address, social). Embedded map **placeholder** (static image or link, no heavy iframe on load; load iframe on click). Success message after submit (demo).

## 14. FAQ – `faq.html`

Search field filtering questions live, category tabs (Orders, Shipping, Returns, Payments, Account), accordion list (min. 15 questions with real answers), "Still need help?" contact card. Add FAQ JSON-LD.

## 15. Shipping & returns, Privacy, Terms – content pages

`container-narrow`, sticky table of contents on desktop, headings with anchors, last-updated date, readable typography (`65ch`). Content can be template text with realistic structure.

## 16. 404 – `404.html`

Centered: large "404" in display font (muted), "That page isn't here.", search field, 3 popular category links, button "Back to home". Static, minimal JS.

---

## Cross-page requirements

- Header/footer identical everywhere via `layout.js`; current page nav link gets `aria-current="page"`.
- Wishlist and bag counts update live on every page.
- All product lists render from `products.js` using one shared `renderProductCard()`.
- Forms never actually send data; they simulate success with a short fake delay (600–900 ms) and show real validation.
- Back-to-top button appears after 600px scroll (small, bottom-right, hidden on checkout).
