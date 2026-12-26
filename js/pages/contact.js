/**
 * Wovenly — Contact page controller (contact.html).
 * Validates inquiry form with simulated submit and lazy-loads map embed only on click.
 */

import { bindFormValidation, fakeSubmit } from '../forms.js';
import { iconSvg, qs, showToast } from '../ui.js';

const form = qs('[data-js="contact-form"]');
if (form) {
  bindFormValidation(form, async () => {
    const submitBtn = qs('button[type="submit"]', form);
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

    if (csrf) {
      const fd = new FormData(form);
      const payload = {
        name: String(fd.get('name') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        topic: String(fd.get('topic') || fd.get('subject') || 'General').trim(),
        message: String(fd.get('message') || '').trim(),
      };
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add('is-loading');
      }
      try {
        const res = await fetch('/api/v1/contact', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': csrf,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          const firstErr = data.errors ? Object.values(data.errors).flat()[0] : null;
          showToast(firstErr || data.error || 'Could not send your message.', 'error');
          if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('is-loading'); }
          return;
        }
      } catch {
        showToast('Network error while sending your message.', 'error');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('is-loading'); }
        return;
      }
    } else {
      await fakeSubmit(submitBtn, 750);
    }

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
