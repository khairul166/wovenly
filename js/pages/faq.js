/**
 * Wovenly — FAQ page controller (faq.html).
 * Live search + category tab filtering over 16 realistic customer questions.
 */

import { escapeHtml, iconSvg, initAccordions, initTabs, qs } from '../ui.js';

const FAQS = [
  { cat: 'orders', q: 'Can I edit or cancel my order after placing it?', a: 'Orders can be adjusted or cancelled within 2 hours of checkout by emailing hello@wovenly.example with your order number.' },
  { cat: 'orders', q: 'How do I know if a sold-out piece will be restocked?', a: 'We sew in small batches and restock core linen shirts, pleated trousers, and canvas totes every 4–6 weeks.' },
  { cat: 'orders', q: 'Do you offer gift receipts or plastic-free gift wrap?', a: 'Every order ships in recyclable kraft paper with no printed prices on the packing slip when requested at checkout.' },
  { cat: 'shipping', q: 'How much does shipping cost?', a: 'Standard shipping is $8.00 and free on orders over $75. Express 1–2 day shipping is $18.00, and Studio Pickup is free.' },
  { cat: 'shipping', q: 'How quickly do orders leave your studio?', a: 'Orders placed before 2:00 PM EST Monday through Friday ship the same business day. Weekend orders dispatch Monday morning.' },
  { cat: 'shipping', q: 'Do you ship internationally?', a: 'Yes, we ship duties-calculated to Canada, the UK, EU, Australia, and Japan in 5–9 business days.' },
  { cat: 'shipping', q: 'How do I track my parcel?', a: 'A tracking link arrives by email as soon as your parcel leaves our studio, and is also available in your Account order history.' },
  { cat: 'returns', q: 'What is your return and exchange window?', a: 'Unworn pieces with original tags can be returned or exchanged within 30 days of delivery for a full refund or free size swap.' },
  { cat: 'returns', q: 'Are return shipping labels free?', a: 'Exchanges and store-credit returns are free within the US. Standard refund returns use a prepaid $6 label deducted from your refund.' },
  { cat: 'returns', q: 'How long do refunds take to appear?', a: 'Once your return arrives at our studio, we inspect and process refunds within 2 business days; banks take 3–5 days to post.' },
  { cat: 'payments', q: 'Which payment methods do you accept?', a: 'We accept Visa, Mastercard, American Express, Apple Pay, and Cash on Delivery in eligible pickup zones.' },
  { cat: 'payments', q: 'Can I use a promo code on sale items?', a: 'One promo code (such as WELCOME10 for 10% off) applies per order and can be combined with free standard shipping over $75.' },
  { cat: 'payments', q: 'Is sales tax included in displayed prices?', a: 'Displayed prices exclude sales tax; applicable local tax is calculated transparently in your bag and at checkout.' },
  { cat: 'account', q: 'Do I need an account to place an order?', a: 'No, guest checkout is always available. Creating an account lets you save addresses and reorder past sizes in one click.' },
  { cat: 'account', q: 'How do I reset my password?', a: 'Visit the Forgot password page, enter your account email, and follow the reset link sent to your inbox.' },
  { cat: 'account', q: 'How should I care for European linen and merino?', a: 'Machine wash linen cold on a gentle cycle and line dry to preserve its drape. Hand wash extra-fine merino cold and dry flat.' },
];

let activeCat = 'all';
let searchTerm = '';

function renderFaqs() {
  const listEl = qs('[data-js="faq-list"]');
  if (!listEl) return;

  const term = searchTerm.trim().toLowerCase();
  const filtered = FAQS.filter((item) => {
    const matchCat = activeCat === 'all' || item.cat === activeCat;
    const matchText = !term || item.q.toLowerCase().includes(term) || item.a.toLowerCase().includes(term);
    return matchCat && matchText;
  });

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">${iconSvg('search', 'icon--lg')}</div>
        <h2>No matching questions</h2>
        <p class="empty-state__text">Try another keyword or reach out directly to our support team.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered
    .map(
      (item, idx) => `
      <div class="accordion__item">
        <button type="button" class="accordion__trigger" data-js="accordion-trigger" aria-expanded="false" aria-controls="faq-panel-${idx}">
          <span>${escapeHtml(item.q)}</span>
          ${iconSvg('chevron-down', 'icon--sm accordion__icon')}
        </button>
        <div id="faq-panel-${idx}" class="accordion__panel">
          <div class="accordion__body">
            <div class="accordion__inner text-muted">${escapeHtml(item.a)}</div>
          </div>
        </div>
      </div>
    `
    )
    .join('');

  initAccordions(listEl);
}

const tablist = qs('[data-js="faq-tabs"]');
if (tablist) {
  initTabs(tablist, (val) => {
    activeCat = val || 'all';
    renderFaqs();
  });
}

qs('[data-js="faq-search"]')?.addEventListener('input', (e) => {
  searchTerm = e.target.value;
  renderFaqs();
});

renderFaqs();
