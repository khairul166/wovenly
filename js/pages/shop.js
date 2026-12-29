/**
 * Wovenly — Shop listing controller (shop.html).
 * Two-way URLSearchParams filtering, sorting, desktop sidebar + mobile bottom-sheet filters,
 * progressive "Show more" pagination, and live wishlist sync.
 */

import { CATEGORIES, PRODUCTS, getCategoryCounts } from '../data/products.js';
import { staggerCards } from '../animations.js';
import { isWished } from '../store.js';
import { closeOverlay, escapeHtml, iconSvg, openOverlay, qs, qsa, renderProductCard } from '../ui.js';

const PAGE_SIZE = 12;

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'One size'];
const ALL_COLORS = [
  { key: 'sage', name: 'Sage', hex: '#9DB5A5' },
  { key: 'ivory', name: 'Ivory', hex: '#F3EFE7' },
  { key: 'sand', name: 'Sand', hex: '#D8CBB8' },
  { key: 'stone', name: 'Stone', hex: '#CFCBC0' },
  { key: 'oatmeal', name: 'Oatmeal', hex: '#E6DFD3' },
  { key: 'olive', name: 'Olive', hex: '#6F735E' },
  { key: 'fern', name: 'Fern', hex: '#2E6B58' },
  { key: 'ink', name: 'Ink', hex: '#1A2238' },
];

const state = {
  category: 'all',
  tag: '',
  q: '',
  sort: 'featured',
  size: '',
  color: '',
  min: '',
  max: '',
  rating: 0,
  limit: PAGE_SIZE,
};

function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  state.category = params.get('category') || 'all';
  state.tag = params.get('tag') || '';
  state.q = params.get('q') || '';
  state.sort = params.get('sort') || 'featured';
  state.size = params.get('size') || '';
  state.color = params.get('color') || '';
  state.min = params.get('min') || '';
  state.max = params.get('max') || '';
  state.rating = Number(params.get('rating') || 0);
}

function writeUrlState() {
  const params = new URLSearchParams();
  if (state.category && state.category !== 'all') params.set('category', state.category);
  if (state.tag) params.set('tag', state.tag);
  if (state.q) params.set('q', state.q);
  if (state.sort && state.sort !== 'featured') params.set('sort', state.sort);
  if (state.size) params.set('size', state.size);
  if (state.color) params.set('color', state.color);
  if (state.min) params.set('min', state.min);
  if (state.max) params.set('max', state.max);
  if (state.rating) params.set('rating', String(state.rating));
  const query = params.toString();
  const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

function filterProducts() {
  let list = PRODUCTS.filter((p) => p.status !== 'draft' && p.active !== false);

  if (state.category && state.category !== 'all') {
    list = list.filter((p) => p.category === state.category);
  }
  if (state.tag) {
    list = list.filter((p) => p.tags.includes(state.tag));
  }
  if (state.q.trim()) {
    const term = state.q.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.details.some((d) => d.toLowerCase().includes(term)) ||
        p.tags.some((t) => t.toLowerCase().includes(term))
    );
  }
  if (state.size) {
    list = list.filter((p) => p.sizes.includes(state.size));
  }
  if (state.color) {
    list = list.filter((p) => p.colors.some((c) => c.key === state.color));
  }
  if (state.min !== '' && Number.isFinite(Number(state.min))) {
    list = list.filter((p) => p.price >= Number(state.min) * 100);
  }
  if (state.max !== '' && Number.isFinite(Number(state.max))) {
    list = list.filter((p) => p.price <= Number(state.max) * 100);
  }
  if (state.rating > 0) {
    list = list.filter((p) => p.rating >= state.rating);
  }

  if (state.sort === 'newest') {
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else if (state.sort === 'price-asc') {
    list.sort((a, b) => a.price - b.price);
  } else if (state.sort === 'price-desc') {
    list.sort((a, b) => b.price - a.price);
  } else if (state.sort === 'rating') {
    list.sort((a, b) => b.rating - a.rating);
  } else {
    list.sort((a, b) => {
      const ma = Number(a.advanced?.menuOrder ?? 0);
      const mb = Number(b.advanced?.menuOrder ?? 0);
      if (ma !== mb) return ma - mb;
      return Number(b.dbId ?? 0) - Number(a.dbId ?? 0);
    });
  }

  return list;
}

function renderFilterMarkup(prefix) {
  const counts = getCategoryCounts();
  return `
    <div class="filter-group">
      <p class="filter-group__title">Category</p>
      <div class="filter-list">
        <button type="button" class="filter-cat-btn ${state.category === 'all' ? 'is-active' : ''}" data-js="filter-cat" data-val="all">
          <span>All products</span>
          <span>${PRODUCTS.length}</span>
        </button>
        ${CATEGORIES.map(
          (c) => `
          <button type="button" class="filter-cat-btn ${state.category === c.id ? 'is-active' : ''}" data-js="filter-cat" data-val="${escapeHtml(c.id)}">
            <span>${escapeHtml(c.name)}</span>
            <span>${counts[c.id] || 0}</span>
          </button>
        `
        ).join('')}
      </div>
    </div>

    <div class="filter-group">
      <p class="filter-group__title">Price ($)</p>
      <div class="filter-price-row">
        <div class="field">
          <label class="visually-hidden" for="${prefix}-min">Minimum price</label>
          <input id="${prefix}-min" class="field__input" type="number" min="0" max="500" placeholder="Min" value="${escapeHtml(state.min)}" data-js="filter-min">
        </div>
        <div class="field">
          <label class="visually-hidden" for="${prefix}-max">Maximum price</label>
          <input id="${prefix}-max" class="field__input" type="number" min="0" max="500" placeholder="Max" value="${escapeHtml(state.max)}" data-js="filter-max">
        </div>
      </div>
    </div>

    <div class="filter-group">
      <p class="filter-group__title">Size</p>
      <div class="filter-chips">
        ${ALL_SIZES.map(
          (s) => `
          <button type="button" class="size-chip ${state.size === s ? 'is-selected' : ''}" data-js="filter-size" data-val="${escapeHtml(s)}">${escapeHtml(s)}</button>
        `
        ).join('')}
      </div>
    </div>

    <div class="filter-group">
      <p class="filter-group__title">Color</p>
      <div class="filter-swatches">
        ${ALL_COLORS.map(
          (c) => `
          <button type="button" class="swatch-btn ${state.color === c.key ? 'is-selected' : ''}" data-js="filter-color" data-val="${escapeHtml(c.key)}" title="${escapeHtml(c.name)}" aria-label="Filter by ${escapeHtml(c.name)}">
            <span class="swatch-btn__fill" style="--swatch-color:${escapeHtml(c.hex)}"></span>
          </button>
        `
        ).join('')}
      </div>
    </div>

    <div class="filter-group">
      <p class="filter-group__title">Minimum rating</p>
      <div class="filter-chips">
        <button type="button" class="chip ${state.rating === 4.7 ? 'is-active' : ''}" data-js="filter-rating" data-val="4.7">4.7+ stars</button>
        <button type="button" class="chip ${state.rating === 4.8 ? 'is-active' : ''}" data-js="filter-rating" data-val="4.8">4.8+ stars</button>
      </div>
    </div>
  `;
}

function renderFilters() {
  const desktop = qs('[data-js="filters-desktop"]');
  const mobile = qs('[data-js="filters-mobile"]');
  if (desktop) desktop.innerHTML = renderFilterMarkup('desk');
  if (mobile) mobile.innerHTML = renderFilterMarkup('mob');
}

function renderActiveChips() {
  const wrap = qs('[data-js="active-filters"]');
  if (!wrap) return;

  const chips = [];
  if (state.category !== 'all') {
    const cat = CATEGORIES.find((c) => c.id === state.category);
    chips.push({ key: 'category', label: cat ? cat.name : state.category });
  }
  if (state.tag) chips.push({ key: 'tag', label: state.tag === 'new' ? 'New arrivals' : 'Best sellers' });
  if (state.q) chips.push({ key: 'q', label: `Search: "${state.q}"` });
  if (state.size) chips.push({ key: 'size', label: `Size: ${state.size}` });
  if (state.color) chips.push({ key: 'color', label: `Color: ${state.color}` });
  if (state.min || state.max) chips.push({ key: 'price', label: `Price: $${state.min || '0'}–$${state.max || '∞'}` });
  if (state.rating) chips.push({ key: 'rating', label: `${state.rating}+ stars` });

  if (!chips.length) {
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  wrap.hidden = false;
  wrap.innerHTML = `
    ${chips
      .map(
        (c) => `
      <button type="button" class="chip is-active" data-js="remove-filter" data-key="${escapeHtml(c.key)}" aria-label="Remove ${escapeHtml(c.label)} filter">
        <span>${escapeHtml(c.label)}</span>
        <span aria-hidden="true">&times;</span>
      </button>
    `
      )
      .join('')}
    <button type="button" class="btn btn--ghost btn--sm" data-js="clear-filters">Clear all</button>
  `;
}

function renderHeaderCopy(totalCount) {
  const titleEl = qs('[data-js="shop-title"]');
  const leadEl = qs('[data-js="shop-lead"]');
  const crumbEl = qs('[data-js="shop-crumb-current"]');
  const countEl = qs('[data-js="shop-count"]');
  const applyBtn = qs('[data-js="mobile-apply-filters"]');

  const catObj = CATEGORIES.find((c) => c.id === state.category);
  let title = 'All products';
  let lead = 'Small-batch shirts, tailored trousers, outerwear, and everyday carry woven from natural fibres.';

  if (state.q.trim()) {
    title = `Results for "${state.q.trim()}"`;
    lead = 'Filtered from our current small-batch collection.';
  } else if (state.tag === 'new') {
    title = 'New arrivals';
    lead = 'Freshly arrived pieces from our workshops in Portugal and Northern Italy.';
  } else if (state.tag === 'bestseller') {
    title = 'Best sellers';
    lead = 'The everyday pieces customers wear on repeat.';
  } else if (catObj) {
    title = catObj.name;
    lead = catObj.description;
  }

  if (titleEl) titleEl.textContent = title;
  if (leadEl) leadEl.textContent = lead;
  if (crumbEl) crumbEl.textContent = title;
  if (countEl) countEl.textContent = `${totalCount} ${totalCount === 1 ? 'piece' : 'pieces'}`;
  if (applyBtn) applyBtn.textContent = `Show ${totalCount} results`;
}

function render() {
  writeUrlState();
  renderFilters();
  renderActiveChips();

  const matches = filterProducts();
  renderHeaderCopy(matches.length);

  const grid = qs('[data-js="shop-grid"]');
  const paginationWrap = qs('[data-js="shop-pagination"]');
  const sortSelect = qs('[data-js="shop-sort"]');
  if (sortSelect) sortSelect.value = state.sort;

  if (!matches.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state__icon">${iconSvg('search', 'icon--lg')}</div>
        <h2>No products match your filters</h2>
        <p class="empty-state__text">Try clearing a filter or searching with a broader term.</p>
        <button type="button" class="btn btn--primary" data-js="clear-filters">Clear filters</button>
      </div>
    `;
    if (paginationWrap) paginationWrap.hidden = true;
    return;
  }

  const visible = matches.slice(0, state.limit);
  grid.innerHTML = visible.map((p) => renderProductCard(p, { wishlisted: isWished(p.id) })).join('');
  staggerCards(grid);

  if (paginationWrap) {
    paginationWrap.hidden = false;
    const pct = Math.min(1, visible.length / matches.length);
    qs('[data-js="shop-showing"]').textContent = `Showing ${visible.length} of ${matches.length}`;
    qs('[data-js="shop-progress"]').style.transform = `scaleX(${pct})`;
    const moreBtn = qs('[data-js="show-more"]');
    if (moreBtn) moreBtn.hidden = visible.length >= matches.length;
  }
}

function clearAllFilters() {
  state.category = 'all';
  state.tag = '';
  state.q = '';
  state.size = '';
  state.color = '';
  state.min = '';
  state.max = '';
  state.rating = 0;
  state.limit = PAGE_SIZE;
  render();
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const catBtn = e.target.closest('[data-js="filter-cat"]');
    if (catBtn) {
      state.category = catBtn.dataset.val;
      state.tag = '';
      state.limit = PAGE_SIZE;
      render();
      return;
    }

    const sizeBtn = e.target.closest('[data-js="filter-size"]');
    if (sizeBtn) {
      state.size = state.size === sizeBtn.dataset.val ? '' : sizeBtn.dataset.val;
      state.limit = PAGE_SIZE;
      render();
      return;
    }

    const colorBtn = e.target.closest('[data-js="filter-color"]');
    if (colorBtn) {
      state.color = state.color === colorBtn.dataset.val ? '' : colorBtn.dataset.val;
      state.limit = PAGE_SIZE;
      render();
      return;
    }

    const ratingBtn = e.target.closest('[data-js="filter-rating"]');
    if (ratingBtn) {
      const val = Number(ratingBtn.dataset.val);
      state.rating = state.rating === val ? 0 : val;
      state.limit = PAGE_SIZE;
      render();
      return;
    }

    const remChip = e.target.closest('[data-js="remove-filter"]');
    if (remChip) {
      const k = remChip.dataset.key;
      if (k === 'category') state.category = 'all';
      else if (k === 'price') {
        state.min = '';
        state.max = '';
      } else if (k === 'rating') state.rating = 0;
      else state[k] = '';
      state.limit = PAGE_SIZE;
      render();
      return;
    }

    if (e.target.closest('[data-js="clear-filters"]')) {
      clearAllFilters();
      return;
    }

    if (e.target.closest('[data-js="show-more"]')) {
      state.limit += PAGE_SIZE;
      render();
      return;
    }

    const openFiltersBtn = e.target.closest('[data-js="open-filters"]');
    if (openFiltersBtn) {
      openOverlay(qs('[data-js="filters-drawer"]'), openFiltersBtn);
      return;
    }

    if (e.target.closest('[data-js="mobile-apply-filters"]')) {
      closeOverlay(true);
      return;
    }

    const densityBtn = e.target.closest('[data-js="density-btn"]');
    if (densityBtn) {
      const cols = densityBtn.dataset.cols;
      qsa('[data-js="density-btn"]').forEach((b) => b.classList.toggle('is-active', b === densityBtn));
      qs('[data-js="shop-grid"]')?.classList.toggle('is-dense', cols === '4');
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-js="shop-sort"]')) {
      state.sort = e.target.value;
      render();
    } else if (e.target.matches('[data-js="filter-min"]')) {
      state.min = e.target.value;
      state.limit = PAGE_SIZE;
      render();
    } else if (e.target.matches('[data-js="filter-max"]')) {
      state.max = e.target.value;
      state.limit = PAGE_SIZE;
      render();
    }
  });
}

readUrlState();
bindEvents();
render();
