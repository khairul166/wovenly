# 03 – Brand & Logo

## 1. Brand snapshot (placeholder – replace per client)

| | |
|---|---|
| Working name | **Wovenly** |
| Tagline | "Everyday pieces, made to last." |
| Personality | Calm, honest, well-made, modern |
| Audience | Style-aware adults 22–40 who prefer fewer, better things |
| Tone of voice | Friendly and plain. Short sentences. Specific facts over hype. |

## 2. Logo

**Construction:** a rounded-square **mark** (a stitched "w" with one marigold dot) + a **wordmark** set in Bricolage Grotesque 600, lowercase, tracking `-0.02em`.

### Logo mark (`assets/img/brand/logo-mark.svg`)

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="Wovenly">
  <rect width="40" height="40" rx="11" fill="#2E6B58"/>
  <path d="M9 14l5.5 14L20 17l5.5 11L31 14" fill="none" stroke="#F7F7F5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="31" cy="9" r="3" fill="#E9A23B"/>
</svg>
```

### Full logo (`assets/img/brand/logo.svg`)
Mark + wordmark, horizontal, 8px gap between mark and text. Convert the wordmark text to outlines in the exported SVG so it doesn't depend on the font being loaded. In the header it may also be built as inline SVG mark + live text `wovenly` (font-display, 22px mobile / 26px desktop).

### Variants

| Variant | Mark background | "w" stroke | Wordmark | Use on |
|---|---|---|---|---|
| Primary | Fern | Paper | Ink | Paper / white backgrounds |
| Reversed | Paper | Fern | Paper | Ink or fern backgrounds (footer) |
| Mono ink | Ink | Paper | Ink | Print, one-color uses |
| Mark only | – | – | – | Favicon, app icon, avatars, loader |

### Rules
- **Clear space:** at least the height of the marigold dot ×2 (≈ 25% of mark height) on all sides.
- **Minimum size:** mark 20px; full logo 96px wide.
- Don't recolor, rotate, add shadows/outlines, stretch, or place on busy photos without a solid backing.
- Marigold dot stays the only marigold element in the logo; it may be dropped in mono versions.

## 3. Favicon & app icons

| File | Size | Notes |
|---|---|---|
| `favicon.svg` | scalable | The mark; add `@media (prefers-color-scheme: dark)` not needed – mark has own background |
| `favicon-32.png` | 32×32 | Fallback |
| `apple-touch-icon.png` | 180×180 | Mark with 20px padding on Fern |
| `icon-192.png`, `icon-512.png` | 192 / 512 | For `site.webmanifest` |
| `og-image.jpg` | 1200×630 | Logo + tagline + one product image, Ink or Paper background |

## 4. Where the brand lives in code (rebrand in 5 minutes)

1. `js/config.js` → `BRAND = { name, tagline, email, phone, address, social }`
2. `assets/img/brand/*` → replace logo, favicon, og-image
3. `css/style.css` tokens → change only the color tokens in `:root`
4. `<title>` and meta tags → search/replace "Wovenly"
5. `site.webmanifest` → name, short_name, theme_color

> Never hard-code the brand name in components; read it from `BRAND` in JS or keep it in one place in HTML head.

## 5. Imagery & graphic style

- Photography: soft natural light, neutral/plain backgrounds, generous negative space.
- Graphic accents: simple geometric shapes only when needed (circle, rounded rectangle) in fern-tint or marigold-tint. No patterns, no textures.
- Badges: "New" (ink on fern-tint), "Sale −20%" (ink on marigold), "Low stock" (error on error-tint).

## 6. Core brand messages (for placeholder copy)

- Free shipping over $75 · 30-day easy returns · Secure checkout
- Made with better materials: organic cotton, linen, recycled fibres
- Small batches, restocked often
