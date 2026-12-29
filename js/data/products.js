/**
 * Wovenly — Product catalog, categories, testimonials, and query helpers.
 * All prices are stored in integer cents; images reference file stems in /assets/img/products/.
 * Optional product video(s): add `video: 'assets/video/file.mp4'` or
 * `videos: [{ src: 'assets/video/file.mp4', poster: 'assets/img/products/stem-800.webp', label: 'Fit demo' }]`.
 */

export const CATEGORIES = [
  {
    id: 'shirts',
    name: 'Shirts',
    description: 'Breathable European linen and organic cotton shirting.',
    image: 'shirts',
    alt: 'Relaxed ivory organic linen shirt worn casually',
  },
  {
    id: 'trousers',
    name: 'Trousers',
    description: 'Tailored pleats and relaxed wide-leg silhouettes.',
    image: 'trousers',
    alt: 'Tailored double-pleated deep ink trousers with leather loafers',
  },
  {
    id: 'outerwear',
    name: 'Outerwear',
    description: 'Structured cotton twill chore jackets and light layers.',
    image: 'outerwear',
    alt: 'Deep fern-green brushed cotton twill chore jacket',
  },
  {
    id: 'accessories',
    name: 'Accessories',
    description: 'Heavy canvas totes, fine merino scarves, and leather staples.',
    image: 'accessories',
    alt: 'Heavy natural ecru canvas tote bag and oatmeal merino wool scarf',
  },
];

export const PRODUCTS = [
  {
    id: 'relaxed-linen-shirt',
    name: 'Relaxed linen shirt',
    category: 'shirts',
    tags: ['new', 'bestseller'],
    price: 6800,
    comparePrice: 8400,
    colors: [
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
      { name: 'Ivory', key: 'ivory', hex: '#EFECE6' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 8, S: 12, M: 14, L: 3, XL: 6 },
    images: ['linen-shirt-sage-front', 'linen-shirt-sage-detail'],
    alt: 'Sage green relaxed European linen shirt',
    rating: 4.8,
    reviewCount: 142,
    description: 'Woven from 100% Normandy flax linen and garment-washed for an easy, lived-in drape.',
    details: ['100% European linen (165 gsm)', 'Natural mother-of-pearl buttons', 'Machine wash cold, line dry'],
    createdAt: '2026-11-18',
  },
  {
    id: 'organic-oxford-shirt',
    name: 'Organic cotton oxford shirt',
    category: 'shirts',
    tags: ['new', 'bestseller'],
    price: 6200,
    colors: [
      { name: 'Ivory', key: 'ivory', hex: '#F3EFE7' },
      { name: 'Sand', key: 'sand', hex: '#D8CBB8' },
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 6, S: 10, M: 11, L: 9, XL: 5 },
    images: ['oxford-shirt-ivory-front', 'oxford-shirt-ivory-detail'],
    alt: 'Ivory organic cotton oxford button-down shirt',
    rating: 4.7,
    reviewCount: 98,
    description: 'Midweight organic cotton oxford with a soft unlined collar that holds its shape all day.',
    details: ['100% GOTS-certified organic cotton', 'Single chest pocket', 'Box pleat back yoke'],
    createdAt: '2026-11-15',
  },
  {
    id: 'fern-twill-chore-jacket',
    name: 'Brushed twill chore jacket',
    category: 'outerwear',
    tags: ['new', 'bestseller'],
    price: 12800,
    colors: [
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
      { name: 'Sand', key: 'sand', hex: '#D4C7B4' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 5, M: 9, L: 4, XL: 6 },
    images: ['chore-jacket-fern-front', 'chore-jacket-fern-detail'],
    alt: 'Deep fern-green organic cotton twill chore jacket',
    rating: 4.9,
    reviewCount: 116,
    description: 'Cut from sturdy 10 oz organic cotton twill with three deep patch pockets and corozo nut buttons.',
    details: ['100% organic cotton twill', 'Unlined for three-season layering', 'Reinforced bar-tack pockets'],
    createdAt: '2026-11-20',
  },
  {
    id: 'double-pleated-trouser',
    name: 'Double-pleated tailored trouser',
    category: 'trousers',
    tags: ['new', 'bestseller'],
    price: 9600,
    comparePrice: 12000,
    colors: [
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
      { name: 'Olive', key: 'olive', hex: '#6F735E' },
      { name: 'Stone', key: 'stone', hex: '#CFCBC0' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 4, S: 8, M: 10, L: 7, XL: 3 },
    images: ['pleated-trouser-ink-front', 'pleated-trouser-ink-detail'],
    alt: 'Deep navy-ink double-pleated wide tailored trousers',
    rating: 4.8,
    reviewCount: 134,
    description: 'Fluid linen-wool blend with crisp double front pleats and a relaxed tapered leg.',
    details: ['62% European linen, 38% virgin wool', 'Concealed hook-and-bar waist', 'Buttoned rear welt pockets'],
    createdAt: '2026-11-17',
  },
  {
    id: 'heavy-canvas-everyday-tote',
    name: 'Heavy canvas everyday tote',
    category: 'accessories',
    tags: ['new', 'bestseller'],
    price: 5400,
    colors: [
      { name: 'Oatmeal', key: 'oatmeal', hex: '#E6DFD3' },
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
    ],
    sizes: ['One size'],
    stock: { 'One size': 18 },
    images: ['canvas-tote-oat-front', 'canvas-tote-oat-detail'],
    alt: 'Structured oatmeal organic canvas tote bag with tan leather handles',
    rating: 4.9,
    reviewCount: 204,
    description: '18 oz organic cotton duck canvas with vegetable-tanned leather straps and a padded 15-inch sleeve.',
    details: ['18 oz unbleached organic canvas', 'Vegetable-tanned harness leather handles', 'Interior zip pocket + key clip'],
    createdAt: '2026-11-19',
  },
  {
    id: 'fine-merino-knit-polo',
    name: 'Fine merino knit polo',
    category: 'shirts',
    tags: ['new', 'bestseller'],
    price: 8800,
    colors: [
      { name: 'Stone', key: 'stone', hex: '#D8D1C5' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 3, S: 7, M: 11, L: 8, XL: 4 },
    images: ['merino-polo-stone-front', 'merino-polo-stone-detail'],
    alt: 'Warm stone-beige fine-gauge merino wool knit polo shirt',
    rating: 4.7,
    reviewCount: 87,
    description: 'Breathable 14-gauge extra-fine merino wool knit with an open johnny collar and soft ribbed trim.',
    details: ['100% RWS-certified extra-fine merino', 'Naturally odor resistant', 'Hand wash cold or dry clean'],
    createdAt: '2026-11-14',
  },
  {
    id: 'sand-linen-camp-shirt',
    name: 'Sand linen camp shirt',
    category: 'shirts',
    tags: ['new'],
    price: 5800,
    colors: [
      { name: 'Sand', key: 'sand', hex: '#DDD1BD' },
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
      { name: 'Ivory', key: 'ivory', hex: '#F3EFE7' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 9, S: 11, M: 12, L: 9, XL: 6 },
    images: ['camp-shirt-sand-front', 'camp-shirt-sand-detail'],
    alt: 'Short-sleeve sand-beige linen camp collar shirt',
    rating: 4.6,
    reviewCount: 64,
    description: 'Relaxed short-sleeve shirt with a flat camp collar and straight hem designed to wear untucked.',
    details: ['100% washed European linen', 'Straight hem with side vents', 'Pre-shrunk fabric'],
    createdAt: '2026-11-16',
  },
  {
    id: 'olive-twill-wide-trouser',
    name: 'Cotton twill wide trouser',
    category: 'trousers',
    tags: ['new', 'bestseller'],
    price: 8400,
    colors: [
      { name: 'Olive', key: 'olive', hex: '#6F735E' },
      { name: 'Stone', key: 'stone', hex: '#CFCBC0' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 2, S: 4, M: 4, L: 3, XL: 2 },
    images: ['wide-trouser-olive-front', 'wide-trouser-olive-detail'],
    alt: 'Muted olive-moss cotton twill wide-leg trousers',
    rating: 4.8,
    reviewCount: 112,
    description: 'High-rise wide-leg trousers in brushed organic cotton twill with deep slant pockets.',
    details: ['100% organic cotton twill', 'Full-length straight wide cut', 'Garment dyed for soft tone'],
    createdAt: '2026-11-12',
  },
  {
    id: 'oatmeal-merino-scarf',
    name: 'Brushed merino wool scarf',
    category: 'accessories',
    tags: ['bestseller'],
    price: 4600,
    comparePrice: 5800,
    colors: [
      { name: 'Oatmeal', key: 'oatmeal', hex: '#E3DACB' },
      { name: 'Stone', key: 'stone', hex: '#C7C1B5' },
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
    ],
    sizes: ['One size'],
    stock: { 'One size': 14 },
    images: ['merino-scarf-oat-front', 'merino-scarf-oat-detail'],
    alt: 'Oatmeal brushed merino wool scarf styled with neutral canvas tote',
    rating: 4.9,
    reviewCount: 91,
    description: 'Generously proportioned scarf woven from warm, lofted merino wool with subtle fringed edges.',
    details: ['100% RWS merino wool', '200 cm × 45 cm', 'Woven in a family mill in Biella'],
    createdAt: '2026-10-28',
  },
  {
    id: 'courtyard-linen-overshirt',
    name: 'Heavy linen overshirt',
    category: 'outerwear',
    tags: ['bestseller'],
    price: 11400,
    colors: [
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
      { name: 'Sand', key: 'sand', hex: '#D4C7B4' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 7, M: 10, L: 8, XL: 5 },
    images: ['linen-overshirt-fern-front', 'linen-overshirt-fern-detail'],
    alt: 'Fern-green heavyweight linen overshirt worn outdoors by limestone wall',
    rating: 4.8,
    reviewCount: 73,
    description: 'Heavyweight 260 gsm herringbone linen that bridges shirt and light jacket.',
    details: ['100% Belgian herringbone linen', 'Twin chest patch pockets', 'Internal locker loop'],
    createdAt: '2026-10-22',
  },
  {
    id: 'slub-poplin-cuff-shirt',
    name: 'Textured slub linen shirt',
    category: 'shirts',
    tags: ['bestseller'],
    price: 7200,
    colors: [
      { name: 'Ecru', key: 'ecru', hex: '#ECE6DA' },
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 5, S: 9, M: 10, L: 6, XL: 4 },
    images: ['poplin-shirt-ecru-front', 'poplin-shirt-ecru-detail'],
    alt: 'Textured ecru slub linen shirt cuff detail in morning sunlight',
    rating: 4.7,
    reviewCount: 68,
    description: 'Loosely spun slub-linen weave with rounded barrel cuffs and French seams throughout.',
    details: ['100% organic slub linen', 'Single-needle French seams', 'Corozo buttons'],
    createdAt: '2026-10-19',
  },
  {
    id: 'studio-travel-organizer-set',
    name: 'Canvas tote & eyewear case set',
    category: 'accessories',
    tags: ['bestseller'],
    price: 7800,
    comparePrice: 9200,
    colors: [
      { name: 'Oatmeal', key: 'oatmeal', hex: '#E6DFD3' },
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
    ],
    sizes: ['One size'],
    stock: { 'One size': 4 },
    images: ['weekend-set-sage-front', 'weekend-set-sage-detail'],
    alt: 'Minimalist weekend set with canvas tote, sage linen, and eyewear case',
    rating: 4.9,
    reviewCount: 54,
    description: 'Our daily canvas carry paired with a structured leather-trimmed sleeve for frames and cables.',
    details: ['18 oz organic cotton canvas', 'Recycled brass hardware', 'Gift-ready cotton dust bag'],
    createdAt: '2026-10-25',
  },
  {
    id: 'draped-studio-linen-shirt',
    name: 'Longline studio linen shirt',
    category: 'shirts',
    tags: ['bestseller'],
    price: 7600,
    colors: [
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
      { name: 'Ivory', key: 'ivory', hex: '#F3EFE7' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
      { name: 'Sand', key: 'sand', hex: '#DDD1BD' },
      { name: 'Stone', key: 'stone', hex: '#CFCBC0' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 6, S: 10, M: 14, L: 8, XL: 5 },
    images: ['resort-shirt-sage-front', 'resort-shirt-sage-detail'],
    alt: 'Sage green longline studio linen shirt paired with cream trousers',
    rating: 4.8,
    reviewCount: 109,
    description: 'Slightly elongated hem with dropped shoulders and deep side splits for effortless layering.',
    details: ['100% European flax linen', 'Dropped shoulder silhouette', 'Side hem gussets'],
    createdAt: '2026-10-15',
  },
  {
    id: 'ink-garment-dyed-linen-shirt',
    name: 'Garment-dyed ink linen shirt',
    category: 'shirts',
    tags: [],
    price: 6800,
    colors: [
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
      { name: 'Sage', key: 'sage', hex: '#9DB5A5' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 4, S: 8, M: 10, L: 7, XL: 5 },
    images: ['linen-shirt-ink-front', 'linen-shirt-ink-detail'],
    alt: 'Deep ink garment-dyed relaxed linen shirt',
    rating: 4.6,
    reviewCount: 47,
    description: 'Deep matte ink dye gives this midweight linen shirt rich color depth that softens with every wash.',
    details: ['100% European linen', 'Low-impact garment dye', 'Relaxed regular fit'],
    createdAt: '2026-10-08',
  },
  {
    id: 'sand-cotton-chore-jacket',
    name: 'Unbleached twill chore jacket',
    category: 'outerwear',
    tags: [],
    price: 12400,
    comparePrice: 14800,
    colors: [
      { name: 'Sand', key: 'sand', hex: '#D4C7B4' },
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 6, M: 8, L: 6, XL: 4 },
    images: ['chore-jacket-sand-front', 'chore-jacket-sand-detail'],
    alt: 'Warm sand unbleached organic cotton twill chore jacket',
    rating: 4.7,
    reviewCount: 58,
    description: 'Raw undyed organic cotton twill with subtle natural flecks and structured workwear pockets.',
    details: ['100% undyed organic cotton', 'Interior chest pocket', 'Double-stitched seams'],
    createdAt: '2026-10-04',
  },
  {
    id: 'stone-relaxed-chino-trouser',
    name: 'Relaxed stone twill trouser',
    category: 'trousers',
    tags: ['bestseller'],
    price: 8200,
    colors: [
      { name: 'Stone', key: 'stone', hex: '#D6D0C4' },
      { name: 'Olive', key: 'olive', hex: '#6F735E' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 5, S: 9, M: 11, L: 8, XL: 5 },
    images: ['wide-trouser-stone-front', 'wide-trouser-stone-detail'],
    alt: 'Stone-colored relaxed organic cotton twill trousers',
    rating: 4.7,
    reviewCount: 83,
    description: 'Everyday wide-straight chino in peached organic twill with clean flat front.',
    details: ['98% organic cotton, 2% elastane', 'Internal drawstring option', 'YKK brass zip fly'],
    createdAt: '2026-10-02',
  },
  {
    id: 'drawstring-linen-trouser',
    name: 'Drawstring linen lounge trouser',
    category: 'trousers',
    tags: [],
    price: 7400,
    colors: [
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
      { name: 'Stone', key: 'stone', hex: '#D6D0C4' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 7, S: 12, M: 15, L: 9, XL: 6 },
    images: ['pleated-trouser-ink-detail', 'pleated-trouser-ink-front'],
    alt: 'Relaxed deep ink drawstring linen trousers',
    rating: 4.6,
    reviewCount: 62,
    description: 'Tailored enough for the studio, comfortable enough for long flights, with an internal cotton drawcord.',
    details: ['100% breathable European linen', 'Elasticated back waist', 'Deep side pockets'],
    createdAt: '2026-09-25',
  },
  {
    id: 'tailored-wool-blend-trouser',
    name: 'Straight-leg wool-linen trouser',
    category: 'trousers',
    tags: [],
    price: 10400,
    colors: [
      { name: 'Olive', key: 'olive', hex: '#6F735E' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: { XS: 3, S: 6, M: 9, L: 5, XL: 3 },
    images: ['wide-trouser-olive-detail', 'wide-trouser-olive-front'],
    alt: 'Tailored straight-leg olive wool-linen trousers',
    rating: 4.8,
    reviewCount: 41,
    description: 'Year-round suiting fabric with crisp pressed creases and generous movement through the thigh.',
    details: ['55% virgin wool, 45% linen', 'Half-lined to the knee', 'Dry clean recommended'],
    createdAt: '2026-09-20',
  },
  {
    id: 'everyday-cropped-trouser',
    name: 'Cropped studio twill trouser',
    category: 'trousers',
    tags: [],
    price: 7800,
    comparePrice: 9400,
    colors: [
      { name: 'Stone', key: 'stone', hex: '#D6D0C4' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
    stock: { XS: 4, S: 8, M: 7, L: 4 },
    images: ['wide-trouser-stone-detail', 'wide-trouser-stone-front'],
    alt: 'Ankle-length cropped stone organic cotton twill trousers',
    rating: 4.5,
    reviewCount: 38,
    description: 'Ankle-skimming silhouette cut from breathable organic cotton twill for easy pairing with loafers.',
    details: ['100% organic cotton', 'Ankle-crop 27-inch inseam', 'Corozo button closure'],
    createdAt: '2026-09-14',
  },
  {
    id: 'lightweight-cotton-mac',
    name: 'Water-repellent cotton mac',
    category: 'outerwear',
    tags: ['bestseller'],
    price: 16800,
    colors: [
      { name: 'Sand', key: 'sand', hex: '#D4C7B4' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 4, M: 7, L: 5, XL: 3 },
    images: ['chore-jacket-sand-detail', 'chore-jacket-sand-front'],
    alt: 'Minimalist sand-colored water-repellent organic cotton mac coat',
    rating: 4.9,
    reviewCount: 67,
    description: 'Tightly woven organic cotton gabardine finished with a PFC-free water-repellent coating.',
    details: ['100% organic cotton gabardine', 'PFC-free water-repellent finish', 'Concealed button placket'],
    createdAt: '2026-09-28',
  },
  {
    id: 'quilted-liner-vest',
    name: 'Recycled-fill studio overshirt',
    category: 'outerwear',
    tags: [],
    price: 11800,
    colors: [
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 5, M: 8, L: 6, XL: 4 },
    images: ['chore-jacket-fern-detail', 'chore-jacket-fern-front'],
    alt: 'Deep fern-green midweight utility overshirt jacket',
    rating: 4.7,
    reviewCount: 44,
    description: 'Lightly insulated utility layer engineered to wear solo in autumn or beneath a wool coat in winter.',
    details: ['Organic cotton shell', '100% recycled polyester fill', 'Snap-front closure'],
    createdAt: '2026-09-18',
  },
  {
    id: 'relaxed-workwear-jacket',
    name: 'Garment-washed canvas jacket',
    category: 'outerwear',
    tags: [],
    price: 13600,
    colors: [
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
      { name: 'Sand', key: 'sand', hex: '#D4C7B4' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    stock: { S: 6, M: 9, L: 7, XL: 3 },
    images: ['linen-overshirt-fern-detail', 'linen-overshirt-fern-front'],
    alt: 'Garment-washed fern-green canvas workwear jacket',
    rating: 4.8,
    reviewCount: 52,
    description: 'Soft-washed 11 oz organic canvas cut in a boxy, easy silhouette with buttoned cuffs.',
    details: ['100% organic cotton canvas', 'Enzyme-washed for softness', 'Three exterior pockets'],
    createdAt: '2026-09-10',
  },
  {
    id: 'structured-weekender-bag',
    name: 'Overnight canvas weekender',
    category: 'accessories',
    tags: ['bestseller'],
    price: 9200,
    colors: [
      { name: 'Oatmeal', key: 'oatmeal', hex: '#E6DFD3' },
      { name: 'Ink', key: 'ink', hex: '#1A2238' },
    ],
    sizes: ['One size'],
    stock: { 'One size': 11 },
    images: ['canvas-tote-oat-detail', 'canvas-tote-oat-front'],
    alt: 'Large oatmeal organic cotton canvas overnight weekender bag',
    rating: 4.9,
    reviewCount: 79,
    description: 'Carry-on sized canvas bag with reinforced base, removable shoulder strap, and wide brass zip.',
    details: ['20 oz organic cotton duck canvas', '38L carry-on capacity', 'Solid brass YKK zip'],
    createdAt: '2026-09-24',
  },
  {
    id: 'merino-ribbed-beanie',
    name: 'Ribbed extra-fine merino wrap',
    category: 'accessories',
    tags: [],
    price: 3800,
    colors: [
      { name: 'Oatmeal', key: 'oatmeal', hex: '#E3DACB' },
      { name: 'Stone', key: 'stone', hex: '#D6D0C4' },
      { name: 'Fern', key: 'fern', hex: '#2E6B58' },
    ],
    sizes: ['One size'],
    stock: { 'One size': 19 },
    images: ['merino-scarf-oat-detail', 'merino-scarf-oat-front'],
    alt: 'Oatmeal ribbed extra-fine merino wool wrap',
    rating: 4.8,
    reviewCount: 63,
    description: 'Soft itch-free extra-fine merino knit that folds neatly into a coat pocket or everyday tote.',
    details: ['100% RWS extra-fine merino', 'Zero-waste whole-garment knit', 'Hand wash cold'],
    createdAt: '2026-09-05',
  },
];

export const TESTIMONIALS = [
  {
    id: 't1',
    quote: 'The relaxed linen shirt has held its drape through a full summer of travel and washing. Easily the piece I reach for most.',
    author: 'Hannah Lindqvist',
    location: 'Seattle, WA',
    productName: 'Relaxed linen shirt',
    productId: 'relaxed-linen-shirt',
    rating: 5,
  },
  {
    id: 't2',
    quote: 'Finally found pleated trousers that sit cleanly at the waist without pulling. The ink wool-linen blend feels calm and substantial.',
    author: 'Marcus Delgado',
    location: 'Austin, TX',
    productName: 'Double-pleated tailored trouser',
    productId: 'double-pleated-trouser',
    rating: 5,
  },
  {
    id: 't3',
    quote: 'I carry my laptop, notebook, and sweater in the heavy canvas tote every day. The leather handles have already developed a great patina.',
    author: 'Priya Ramanathan',
    location: 'Boston, MA',
    productName: 'Heavy canvas everyday tote',
    productId: 'heavy-canvas-everyday-tote',
    rating: 5,
  },
  {
    id: 't4',
    quote: 'The brushed twill chore jacket in fern green is the exact weight I wanted for spring and autumn. Deep pockets and tidy stitching inside.',
    author: 'Daniel Okafor',
    location: 'Chicago, IL',
    productName: 'Brushed twill chore jacket',
    productId: 'fern-twill-chore-jacket',
    rating: 5,
  },
  {
    id: 't5',
    quote: 'Ordered the fine merino polo on a Tuesday and wore it to dinner Thursday night. Soft against the skin with zero bulk under a jacket.',
    author: 'Claire Beaumont',
    location: 'Denver, CO',
    productName: 'Fine merino knit polo',
    productId: 'fine-merino-knit-polo',
    rating: 5,
  },
];

export const LOOKBOOK = [
  { image: 'lookbook-1', alt: 'Sage European linen shirt paired with cream wide-leg trousers in morning light', href: 'product.html?id=relaxed-linen-shirt' },
  { image: 'lookbook-2', alt: 'Fern-green cotton chore jacket worn outdoors beside a pale limestone wall', href: 'product.html?id=fern-twill-chore-jacket' },
  { image: 'lookbook-3', alt: 'Flat lay of sage linen shirt, frames, and organic canvas tote on an oak table', href: 'product.html?id=studio-travel-organizer-set' },
  { image: 'lookbook-4', alt: 'Close-up detail of hands buttoning a textured oatmeal slub-linen cuff', href: 'product.html?id=slub-poplin-cuff-shirt' },
  { image: 'lookbook-5', alt: 'Tailored deep-ink pleated trousers and minimalist loafers in studio light', href: 'product.html?id=double-pleated-trouser' },
  { image: 'lookbook-6', alt: 'Heavy ecru canvas tote bag styled beside a brushed oatmeal merino scarf', href: 'product.html?id=heavy-canvas-everyday-tote' },
];

export const DEFAULT_PRODUCTS = PRODUCTS.map((p) => ({
  ...p,
  colors: p.colors.map((c) => ({ ...c })),
  sizes: [...p.sizes],
  stock: { ...p.stock },
  images: [...p.images],
  tags: [...p.tags],
  details: [...p.details],
  ...(p.videos ? { videos: p.videos.map((v) => (typeof v === 'string' ? v : { ...v })) } : {}),
}));

// Apply live Admin Dashboard catalog overrides stored in localStorage (wv:admin:products)
try {
  const rawAdminProducts = window.localStorage.getItem('wv:admin:products');
  if (rawAdminProducts) {
    const parsed = JSON.parse(rawAdminProducts);
    if (Array.isArray(parsed) && parsed.length) {
      PRODUCTS.splice(0, PRODUCTS.length, ...parsed);
    }
  }
} catch {
  // Ignore storage errors and keep seeded catalog
}

export function getProduct(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

export function getCategoryCounts() {
  const counts = {};
  for (const product of PRODUCTS) {
    if (product.status === 'draft' || product.active === false) continue;
    counts[product.category] = (counts[product.category] || 0) + 1;
  }
  return counts;
}

export function queryProducts(filters = {}) {
  const { category, tag, q, sort = 'featured', limit } = filters;
  let list = PRODUCTS.filter((p) => p.status !== 'draft' && p.active !== false);

  if (category && category !== 'all') {
    list = list.filter((p) => p.category === category);
  }
  if (tag) {
    list = list.filter((p) => p.tags.includes(tag));
  }
  if (q && q.trim()) {
    const term = q.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.tags.some((t) => t.toLowerCase().includes(term))
    );
  }

  if (sort === 'newest') {
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else if (sort === 'price-asc') {
    list.sort((a, b) => a.price - b.price);
  } else if (sort === 'price-desc') {
    list.sort((a, b) => b.price - a.price);
  } else if (sort === 'rating') {
    list.sort((a, b) => b.rating - a.rating);
  } else {
    list.sort((a, b) => {
      const ma = Number(a.advanced?.menuOrder ?? 0);
      const mb = Number(b.advanced?.menuOrder ?? 0);
      if (ma !== mb) return ma - mb;
      return Number(b.dbId ?? 0) - Number(a.dbId ?? 0);
    });
  }

  return typeof limit === 'number' ? list.slice(0, limit) : list;
}
