/**
 * Wovenly — Contact page controller (contact.html).
 * Validates inquiry form with simulated submit and lazy-loads map embed only on click.
 */

import { bindFormValidation, fakeSubmit } from '../forms.js';
import { iconSvg, qs } from '../ui.js';

const form = qs('[data-js="contact-form"]');
if (form) {
  bindFormValidation(form, async () => {
    const submitBtn = qs('button[type="submit"]', form);
    await fakeSubmit(submitBtn, 750);
    form.innerHTML = `
      <div class="empty-state" style="padding-block:var(--space-4);">
        <div class="empty-state__icon">${iconSvg('check', 'icon--lg')}</div>
        <h2>Message sent</h2>
        <p class="empty-state__text">Thanks for reaching out. Our studio team typically replies within one business day.</p>
        <a class="btn btn--secondary" href="shop.html">Continue browsing</a>
      </div>
    `;
  });
}

const mapBtn = qs('[data-js="load-map"]');
if (mapBtn) {
  mapBtn.addEventListener('click', () => {
    const box = qs('[data-js="contact-map"]');
    if (!box) return;
    box.innerHTML = `
      <p style="font-weight:600;font-size:var(--text-sm);">Wovenly Studio &middot; 42 Mercer Walk, Portland, OR 97209</p>
      <p class="text-muted" style="font-size:var(--text-sm);">Open daily 9:00 AM – 7:00 PM EST for studio pickup and sizing appointments.</p>
      <a class="btn btn--secondary btn--sm" href="https://maps.google.com/?q=Portland,OR+97209" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
    `;
  });
}
