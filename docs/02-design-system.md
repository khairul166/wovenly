# 02 – Design System

**Design idea:** calm, airy, editorial retail. Quiet cool-paper backgrounds and deep ink text let product photography lead. **Fern green** drives action, **Marigold** is a rare spark for sale and highlight moments. One bold moment (the landing hero); everything else is disciplined.

---

## 1. Colors

| Token | Hex | Use |
|---|---|---|
| `--color-paper` | `#F7F7F5` | Page background |
| `--color-surface` | `#FFFFFF` | Cards, inputs, drawers, header |
| `--color-stone` | `#E4E4DF` | Borders, dividers, skeleton base |
| `--color-ink` | `#1A2238` | Headings, body text, dark sections, footer |
| `--color-muted` | `#5B6275` | Secondary text, captions |
| `--color-fern` | `#2E6B58` | Primary buttons, links, focus accents, success-leaning actions |
| `--color-fern-dark` | `#235243` | Primary hover/pressed |
| `--color-fern-tint` | `#E3EEE9` | Soft backgrounds (selected states, info boxes) |
| `--color-marigold` | `#E9A23B` | Sale badge, promo bar highlight, rating stars |
| `--color-marigold-tint` | `#FBEFD9` | Promo backgrounds |
| `--color-error` | `#C8372D` | Errors, destructive |
| `--color-error-tint` | `#FBE9E7` | Error backgrounds |
| `--color-success` | `#2E6B58` | Same as fern (success = brand) |

**Verified contrast (WCAG AA or better):** ink on paper 14.7:1 · muted on paper 5.7:1 · fern on paper 5.8:1 · white on fern 6.2:1 · ink on marigold 7.3:1.

**Rules**
- Marigold is **never** used for text on light backgrounds (low contrast). Use it as a fill with ink text, or for stars/icons.
- Ratio target per screen: ~70% paper/surface, ~20% ink, ~8% fern, ~2% marigold.
- No gradients as decoration. No pure black `#000`; use ink.
- Dark sections (footer, one promo band) use ink background with paper text.

## 2. Typography

| Role | Font | Weights | Notes |
|---|---|---|---|
| Headings & logo | **Bricolage Grotesque** | 500, 600, 700 | Tight tracking `-0.02em` on large sizes |
| Body & UI | **Instrument Sans** | 400, 500, 600 | Default 16px |
| Bengali fallback (optional) | Hind Siliguri | 400, 600 | Add after Latin fonts in the stack |

```css
--font-display: "Bricolage Grotesque", "Hind Siliguri", system-ui, sans-serif;
--font-body: "Instrument Sans", "Hind Siliguri", system-ui, sans-serif;
```

Self-host variable WOFF2 files, `font-display: swap`, Latin subset only (plus Bengali subset if needed). Max **2 font files** preloaded.

### Type scale (fluid, mobile → desktop)

| Token | Size | Line-height | Use |
|---|---|---|---|
| `--text-xs` | 0.75rem (12px) | 1.4 | Legal, badges |
| `--text-sm` | 0.875rem (14px) | 1.5 | Captions, helper text, meta |
| `--text-base` | 1rem (16px) | 1.6 | Body |
| `--text-lg` | 1.125rem (18px) | 1.6 | Lead paragraphs |
| `--text-xl` | `clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem)` | 1.35 | Card titles, h4 |
| `--text-2xl` | `clamp(1.5rem, 1.2rem + 1.2vw, 2rem)` | 1.25 | h3 |
| `--text-3xl` | `clamp(1.875rem, 1.4rem + 2vw, 2.75rem)` | 1.15 | h2 |
| `--text-4xl` | `clamp(2.5rem, 1.6rem + 4vw, 4.5rem)` | 1.05 | h1 pages |
| `--text-hero` | `clamp(3rem, 1.5rem + 7vw, 7rem)` | 0.98 | Landing hero only |

**Rules**
- Body line length ≤ 70 characters (`max-width: 65ch`) for paragraphs.
- Sans-serif body line-height 1.6. Headings use their own tighter line-height above.
- **Sentence case everywhere** (buttons, nav, headings). No ALL CAPS labels, no tracked-out eyebrow labels above every heading.
- Don't highlight a single word in a headline with a different color/italic.
- Prices use tabular numerals: `font-variant-numeric: tabular-nums;`.
- Links in body text are underlined with `text-underline-offset: 0.2em`.

## 3. Spacing (4px base)

```
--space-1: 0.25rem;  --space-2: 0.5rem;   --space-3: 0.75rem;  --space-4: 1rem;
--space-5: 1.5rem;   --space-6: 2rem;     --space-7: 3rem;     --space-8: 4rem;
--space-9: 6rem;     --space-10: 8rem;
--section-space: clamp(3.5rem, 2rem + 6vw, 7rem);   /* vertical padding between sections */
--gutter: clamp(1rem, 0.5rem + 2vw, 2rem);          /* page side padding */
```

## 4. Radius (hierarchy, not one value for everything)

| Token | Value | Use |
|---|---|---|
| `--radius-xs` | 6px | Badges, tags |
| `--radius-sm` | 10px | Inputs, selects, small cards |
| `--radius-md` | 16px | Product images, cards, modals |
| `--radius-lg` | 28px | Hero image, large banners, drawers' top on mobile |
| `--radius-pill` | 999px | Buttons, chips, search field, qty stepper |

## 5. Shadows & borders

Only two shadows, tinted with ink (not grey):
```
--shadow-sm: 0 1px 2px rgb(26 34 56 / 0.06), 0 2px 8px rgb(26 34 56 / 0.04);
--shadow-lg: 0 12px 40px rgb(26 34 56 / 0.14);
```
`--shadow-sm` for sticky header on scroll and floating elements. `--shadow-lg` for drawers, modals, dropdowns. Cards on the page use **a 1px `--color-stone` border instead of a shadow**.

## 6. Layout

```
--container: 1240px;          /* max content width */
--container-narrow: 760px;    /* text pages, forms */
```

| Breakpoint | Min width | Columns (product grid) |
|---|---|---|
| base | 0 | 2 (tight, 12px gap) |
| `--bp-sm` | 480px | 2 |
| `--bp-md` | 768px | 3 |
| `--bp-lg` | 1024px | 4 (with filters sidebar: 3) |
| `--bp-xl` | 1280px | 4 |

- 12-column CSS Grid on desktop; use `grid-template-columns: repeat(auto-fill, minmax(…, 1fr))` where possible.
- **Alignment:** left-aligned by default (text, headings, hero). Center-align only: auth forms, empty states, order confirmation, 404.
- Header height: 64px mobile / 76px desktop. Sticky; adds `--shadow-sm` after scroll.
- Touch targets ≥ 44×44px.

## 7. Imagery

- Product images: aspect ratio **4:5** (portrait), `object-fit: cover`, radius `--radius-md`, background `--color-stone` while loading.
- Hero/banner images: 16:9 or 3:4 depending on layout; always provide `width`/`height`.
- Format: WebP (AVIF optional), sizes 480 / 800 / 1200 via `srcset`.
- Consistent photography style: soft daylight, neutral backgrounds, one hero model look. No stock-looking cut-outs mixed with lifestyle photos.
- Placeholder strategy while building: use `--color-stone` blocks with correct aspect ratio, then swap in WebP.

## 8. Iconography

- Lucide-style outline icons, **1.75px stroke**, round caps/joins, 20px (UI) or 24px (nav/header).
- Delivered via a single inline SVG sprite: `<svg class="icon"><use href="/assets/icons/sprite.svg#heart"></use></svg>`.
- Required icons: search, user, heart, heart-filled, bag, menu, close, chevron-down/left/right, plus, minus, trash, truck, refresh, shield-check, credit-card, star, star-filled, filter, grid, mail, phone, map-pin, check, eye, eye-off, arrow-right (used sparingly), instagram, facebook, youtube, tiktok.

## 9. Voice & copy rules

- Plain, specific, friendly. Sentence case. Active voice.
- Buttons say exactly what happens: "Add to bag", "Place order", "Save changes" (not "Submit").
- Keep the same word through the whole flow: **Bag** is used in the UI ("Add to bag", "Your bag") — pick it and never switch to "cart" in visible copy (file names may still say `cart`).
- Errors explain what happened and how to fix it, never apologize: "Enter a valid email, like name@example.com."
- Empty states invite action: "Your wishlist is empty. Save pieces you love and find them here." + button.
- No filler marketing, no exclamation marks in system messages, no emoji in UI.

## 10. Don't list (visual)

- No ALL-CAPS eyebrow above every heading; no `01 / 02 / 03` numbering unless it is a real sequence (checkout steps are).
- No `→` on every button; arrow only on 1–2 editorial links.
- No identical rounded card + grey shadow on everything.
- No gradient washes, glassmorphism, neon accents, or stock illustration packs.
- No carousels where a simple grid works. Sliders only where listed in `05`.
- No more than two font families, no more than 3 font weights per family on a page.

## 11. Token starter (`:root`)

```css
:root {
  /* color */
  --color-paper:#F7F7F5; --color-surface:#fff; --color-stone:#E4E4DF;
  --color-ink:#1A2238; --color-muted:#5B6275;
  --color-fern:#2E6B58; --color-fern-dark:#235243; --color-fern-tint:#E3EEE9;
  --color-marigold:#E9A23B; --color-marigold-tint:#FBEFD9;
  --color-error:#C8372D; --color-error-tint:#FBE9E7;

  /* type */
  --font-display:"Bricolage Grotesque","Hind Siliguri",system-ui,sans-serif;
  --font-body:"Instrument Sans","Hind Siliguri",system-ui,sans-serif;

  /* radius */
  --radius-xs:6px; --radius-sm:10px; --radius-md:16px; --radius-lg:28px; --radius-pill:999px;

  /* shadow */
  --shadow-sm:0 1px 2px rgb(26 34 56/.06),0 2px 8px rgb(26 34 56/.04);
  --shadow-lg:0 12px 40px rgb(26 34 56/.14);

  /* layout */
  --container:1240px; --container-narrow:760px;
  --header-h:64px;

  /* motion */
  --ease-out:cubic-bezier(.22,1,.36,1);
  --ease-in-out:cubic-bezier(.65,0,.35,1);
  --dur-fast:150ms; --dur-base:250ms; --dur-slow:500ms;
}
@media (min-width:1024px){ :root{ --header-h:76px; } }
```
(Type scale and spacing tokens from sections 2–3 go in the same block.)
