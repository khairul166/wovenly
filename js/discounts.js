import { ADMIN_KEYS } from './config.js';

function readRulesRaw() {
  try {
    const raw = window.localStorage.getItem(ADMIN_KEYS.DISCOUNTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getActiveDiscountRules(nowDate = new Date()) {
  const today = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  return readRulesRaw()
    .filter((r) => {
      if (!r || r.active === false) return false;
      if (r.startDate && today < r.startDate) return false;
      if (r.endDate && today > r.endDate) return false;
      return true;
    })
    .sort((a, b) => (Number(a.priority) || 10) - (Number(b.priority) || 10));
}

export function productMatchesFilter(product, rule) {
  if (!product || !rule) return false;
  const fType = rule.filterType || (rule.targetCategory && rule.targetCategory !== 'all' ? 'categories' : 'all');
  if (fType === 'all') return true;

  if (fType === 'categories') {
    const targetCats = Array.isArray(rule.categories) && rule.categories.length
      ? rule.categories
      : (rule.targetCategory && rule.targetCategory !== 'all' ? [rule.targetCategory] : []);
    if (!targetCats.length) return true;
    const pCats = Array.isArray(product.categories) && product.categories.length
      ? product.categories
      : (product.category ? [product.category] : []);
    return pCats.some((c) => targetCats.includes(c));
  }

  if (fType === 'brands') {
    const targetBrands = Array.isArray(rule.brands) ? rule.brands : [];
    if (!targetBrands.length) return true;
    const pBrands = Array.isArray(product.brands) && product.brands.length
      ? product.brands
      : (product.brand ? [product.brand] : []);
    return pBrands.some((b) => targetBrands.includes(b));
  }

  if (fType === 'products') {
    const targetIds = Array.isArray(rule.products) ? rule.products : [];
    if (!targetIds.length) return true;
    return targetIds.includes(product.id);
  }

  if (fType === 'tags') {
    const targetTags = (Array.isArray(rule.tags) ? rule.tags : []).map((t) => String(t).toLowerCase());
    if (!targetTags.length) return true;
    const pTags = (Array.isArray(product.tags) ? product.tags : []).map((t) => String(t).toLowerCase());
    return pTags.some((t) => targetTags.includes(t));
  }

  return true;
}

export function computeCartDiscounts(cartItems, productsMap, subtotalCents = 0) {
  const rules = getActiveDiscountRules();
  if (!rules.length || !Array.isArray(cartItems) || !cartItems.length) {
    return { totalDiscountCents: 0, appliedRules: [] };
  }

  const totalQty = cartItems.reduce((s, it) => s + (Number(it.qty) || 1), 0);
  const appliedRules = [];
  let totalDiscountCents = 0;

  for (const rule of rules) {
    const ruleType = rule.ruleType || 'product';
    let amountCents = 0;
    const matchingLines = cartItems
      .map((it) => {
        const product = productsMap.get(it.productId);
        if (!product || !productMatchesFilter(product, rule)) return null;
        return { it, product, qty: Number(it.qty) || 1, unitPrice: Number(product.price) || 0 };
      })
      .filter(Boolean);

    if (ruleType === 'product') {
      if (!matchingLines.length) continue;
      const dType = rule.type || 'percent';
      const val = Number(rule.value) || 0;
      if (val <= 0) continue;
      matchingLines.forEach(({ qty, unitPrice }) => {
        if (dType === 'percent') amountCents += Math.round(unitPrice * qty * (val / 100));
        else if (dType === 'fixed') amountCents += Math.min(unitPrice * qty, Math.round(val * 100) * qty);
        else if (dType === 'fixed_price') {
          const target = Math.round(val * 100);
          if (target < unitPrice) amountCents += (unitPrice - target) * qty;
        }
      });
    } else if (ruleType === 'bulk') {
      const tiers = Array.isArray(rule.tiers) ? rule.tiers : [];
      if (!tiers.length || !matchingLines.length) continue;
      const matchingQty = matchingLines.reduce((s, l) => s + l.qty, 0);
      const tier = tiers.find((t) => {
        const min = Number(t.minQty) || 1;
        const max = t.maxQty === '' || t.maxQty == null ? Infinity : Number(t.maxQty);
        return matchingQty >= min && matchingQty <= max;
      });
      if (!tier) continue;
      const val = Number(tier.value) || 0;
      if (val <= 0) continue;
      matchingLines.forEach(({ qty, unitPrice }) => {
        if ((tier.type || 'percent') === 'percent') amountCents += Math.round(unitPrice * qty * (val / 100));
        else amountCents += Math.min(unitPrice * qty, Math.round(val * 100) * qty);
      });
    } else if (ruleType === 'cart') {
      const minSub = Math.round((Number(rule.minSubtotal) || 0) * 100);
      const minQty = Number(rule.minQty) || 0;
      if (minSub > 0 && subtotalCents < minSub) continue;
      if (minQty > 0 && totalQty < minQty) continue;
      const val = Number(rule.value) || 0;
      if (val <= 0) continue;
      const remaining = Math.max(0, subtotalCents - totalDiscountCents);
      if ((rule.type || 'percent') === 'percent') amountCents = Math.round(remaining * (val / 100));
      else amountCents = Math.min(remaining, Math.round(val * 100));
    } else if (ruleType === 'bogo') {
      const buyQty = Math.max(1, Number(rule.buyQty) || 1);
      const getQty = Math.max(1, Number(rule.getQty) || 1);
      const discPct = Math.max(1, Math.min(100, Number(rule.discountPercent) || 100));
      if (!matchingLines.length) continue;
      const unitPrices = [];
      matchingLines.forEach(({ qty, unitPrice }) => {
        for (let i = 0; i < qty; i++) unitPrices.push(unitPrice);
      });
      unitPrices.sort((a, b) => a - b); // discount cheapest qualifying items
      const groupSize = buyQty + getQty;
      const freeCount = Math.floor(unitPrices.length / groupSize) * getQty;
      for (let i = 0; i < freeCount; i++) {
        amountCents += Math.round(unitPrices[i] * (discPct / 100));
      }
    } else if (ruleType === 'bundle') {
      const bundleQty = Math.max(2, Number(rule.bundleQty) || 2);
      const bundlePriceCents = Math.round((Number(rule.bundlePrice) || 0) * 100);
      if (!matchingLines.length || bundlePriceCents <= 0) continue;
      const unitPrices = [];
      matchingLines.forEach(({ qty, unitPrice }) => {
        for (let i = 0; i < qty; i++) unitPrices.push(unitPrice);
      });
      unitPrices.sort((a, b) => b - a);
      const sets = Math.floor(unitPrices.length / bundleQty);
      for (let s = 0; s < sets; s++) {
        const setUnits = unitPrices.slice(s * bundleQty, (s + 1) * bundleQty);
        const normalSum = setUnits.reduce((a, b) => a + b, 0);
        if (bundlePriceCents < normalSum) amountCents += normalSum - bundlePriceCents;
      }
    }

    if (amountCents > 0) {
      const capped = Math.min(amountCents, Math.max(0, subtotalCents - totalDiscountCents));
      if (capped > 0) {
        totalDiscountCents += capped;
        appliedRules.push({
          ruleId: rule.id,
          title: rule.title || 'Discount',
          type: ruleType,
          amountCents: capped,
        });
        if (rule.exclusive) break;
      }
    }
  }

  return { totalDiscountCents, appliedRules };
}
