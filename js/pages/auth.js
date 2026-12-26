/**
 * Wovenly — Auth pages controller (login.html, register.html, forgot-password.html).
 * DEMO ONLY – passwords are never persisted; replace with real authentication API in production.
 */

import { bindFormValidation, fakeSubmit, getPasswordStrength, initPasswordToggles } from '../forms.js';
import { login } from '../store.js';
import { escapeHtml, iconSvg, qs, showToast } from '../ui.js';

function getNextUrl() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get('next');
  return next && !next.startsWith('http') ? next : 'account.html';
}

function initLogin() {
  const form = qs('[data-js="login-form"]');
  if (!form) return;

  initPasswordToggles(form);

  bindFormValidation(form, async () => {
    const email = (qs('#login-email', form)?.value || '').trim();
    const password = qs('#login-password', form)?.value || '';
    const alertEl = qs('[data-js="login-alert"]', form);
    const submitBtn = qs('button[type="submit"]', form);

    if (alertEl) alertEl.hidden = true;
    await fakeSubmit(submitBtn, 650);

    if (alertEl) { alertEl.hidden = true; alertEl.innerHTML = ''; }
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ login: email, password, remember: Boolean(form.querySelector('input[type="checkbox"]')?.checked) }),
      });
      if (res.status === 404) {
        if (password.length < 8) {
          if (alertEl) {
            alertEl.hidden = false;
            alertEl.innerHTML = `${iconSvg('alert-circle', 'icon--sm')}<span>Email or password is incorrect.</span>`;
          }
          return;
        }
        const nameFromEmail = email.split('@')[0].replace(/[._-]+/g, ' ');
        const displayName = nameFromEmail.charAt(0).toUpperCase() + nameFromEmail.slice(1);
        login({ email, name: displayName });
        showToast(`Welcome back, ${displayName}.`);
        window.location.href = getNextUrl();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (alertEl) {
          alertEl.hidden = false;
          alertEl.innerHTML = `${iconSvg('alert-circle', 'icon--sm')}<span>${escapeHtml(data.error || data.message || 'Invalid email/username or password.')}</span>`;
        }
        return;
      }
      login({
        name: data.user?.name || email,
        username: data.user?.username || '',
        email: data.user?.email || email,
      });
      showToast(`Welcome back, ${data.user?.name || email}.`);
      window.location.href = data.redirect || getNextUrl();
    } catch {
      if (alertEl) {
        alertEl.hidden = false;
        alertEl.innerHTML = `${iconSvg('alert-circle', 'icon--sm')}<span>Network error while signing in. Please try again.</span>`;
      }
    }
  });

  qs('[data-js="social-auth"]')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    showToast(`${btn.dataset.provider} sign-in is UI-only in this template.`);
  });
}

function initRegister() {
  const form = qs('[data-js="register-form"]');
  if (!form) return;

  initPasswordToggles(form);

  const pwInput = qs('#reg-password', form);
  const bars = form.querySelectorAll('[data-js="pw-bar"]');
  const labelEl = qs('[data-js="pw-label"]', form);

  pwInput?.addEventListener('input', () => {
    const { score, label, rules } = getPasswordStrength(pwInput.value);
    const cls = score === 1 ? 'is-weak' : score === 2 ? 'is-fair' : score === 3 ? 'is-strong' : '';
    bars.forEach((b, i) => {
      b.className = 'pw-meter__bar';
      if (i < score && cls) b.classList.add(cls);
    });
    if (labelEl) labelEl.textContent = label ? `Strength: ${label}` : '';
    qs('[data-rule="length"]', form)?.classList.toggle('is-met', rules.length);
    qs('[data-rule="upper"]', form)?.classList.toggle('is-met', rules.upper);
    qs('[data-rule="number"]', form)?.classList.toggle('is-met', rules.number);
  });

  bindFormValidation(form, async () => {
    const name = (qs('#reg-name', form)?.value || '').trim();
    const username = (qs('#reg-username', form)?.value || '').trim();
    const email = (qs('#reg-email', form)?.value || '').trim();
    const password = (qs('#reg-password', form)?.value || '').trim();
    const submitBtn = qs('button[type="submit"]', form);
    const origHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = 'Creating account...';
    }

    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name, username, email, password }),
      });
      if (res.status === 404) {
        // Static preview fallback (no Laravel backend)
        await fakeSubmit(submitBtn, 400);
        login({ name, username, email });
        showToast(`Account created for ${name}.`);
        window.location.href = getNextUrl();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || data.message || 'Could not create account.');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origHtml; }
        return;
      }
      login({ name: data.user?.name || name, username: data.user?.username || username, email: data.user?.email || email });
      showToast('Account created! Please verify your email.');
      window.location.href = data.redirect || '/email/verify';
    } catch {
      showToast('Network error while creating account.');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origHtml; }
    }
  });
}

function initForgot() {
  const form = qs('[data-js="forgot-form"]');
  if (!form) return;

  bindFormValidation(form, async () => {
    const email = (qs('#forgot-email', form)?.value || '').trim();
    const submitBtn = qs('button[type="submit"]', form);
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

    if (csrf) {
      const origHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }
      try {
        const res = await fetch('/api/v1/auth/forgot-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': csrf,
          },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          showToast(data.error || data.message || 'Could not send reset link.', 'error');
          if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origHtml; }
          return;
        }
      } catch {
        showToast('Network error while sending reset link.', 'error');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origHtml; }
        return;
      }
    } else {
      await fakeSubmit(submitBtn, 650);
    }

    const card = form.closest('.auth-card');
    if (card) {
      card.innerHTML = `
        <div class="empty-state" style="padding-block:var(--space-3);">
          <div class="empty-state__icon">${iconSvg('mail', 'icon--lg')}</div>
          <h1>Check your inbox</h1>
          <p class="empty-state__text">If an account exists for <strong>${email}</strong>, we sent a password reset link.</p>
          <a class="btn btn--primary btn--full" href="login.html">Back to sign in</a>
        </div>
      `;
    }
  });
}

initLogin();
initRegister();
initForgot();
