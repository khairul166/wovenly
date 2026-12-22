/**
 * Wovenly — Form validation, accessible error messaging, and simulated submit helper.
 * Validates on blur, then live on input once an error has appeared; focuses first invalid field on submit.
 */

import { iconSvg, qs, qsa } from './ui.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getErrorContainer(input) {
  const id = input.getAttribute('aria-describedby');
  if (id) {
    const existing = document.getElementById(id);
    if (existing) return existing;
  }
  const field = input.closest('.field') || input.parentElement;
  return qs('[data-js="field-error"]', field);
}

export function validateField(input, { shake = false } = {}) {
  if (!input || input.disabled) return true;
  const value = input.value.trim();
  let error = '';

  if (input.type === 'checkbox') {
    if (input.hasAttribute('required') && !input.checked) {
      error = input.dataset.errorRequired || 'Confirm this box to continue.';
    }
  } else if (input.hasAttribute('required') && !value) {
    error = input.dataset.errorRequired || 'Enter a value to continue.';
  } else if (input.type === 'email' && value && !EMAIL_RE.test(value)) {
    error = 'Enter a valid email, like name@example.com.';
  } else if (input.minLength > 0 && value && value.length < input.minLength) {
    error = `Use at least ${input.minLength} characters.`;
  } else if (input.dataset.match) {
    const other = document.getElementById(input.dataset.match);
    if (other && value !== other.value.trim()) {
      error = 'Passwords do not match.';
    }
  }

  const errorEl = getErrorContainer(input);
  if (error) {
    input.setAttribute('aria-invalid', 'true');
    input.dataset.hadError = '1';
    if (errorEl) {
      errorEl.hidden = false;
      errorEl.innerHTML = `${iconSvg('alert-circle', 'icon--sm')}<span>${error}</span>`;
    }
    if (shake) {
      input.classList.remove('is-shaking');
      void input.offsetWidth;
      input.classList.add('is-shaking');
      input.addEventListener('animationend', () => input.classList.remove('is-shaking'), { once: true });
    }
    return false;
  }

  input.removeAttribute('aria-invalid');
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = '';
  }
  return true;
}

export function validateForm(form) {
  const inputs = qsa('input, select, textarea', form).filter(
    (el) => el.type !== 'hidden' && el.type !== 'submit' && el.type !== 'button'
  );
  let firstInvalid = null;

  for (const input of inputs) {
    const ok = validateField(input, { shake: true });
    if (!ok && !firstInvalid) {
      firstInvalid = input;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

export function bindFormValidation(form, onValidSubmit) {
  if (!form || form.dataset.validationBound) return;
  form.dataset.validationBound = '1';
  form.setAttribute('novalidate', '');

  form.addEventListener(
    'blur',
    (e) => {
      if (e.target.matches('input, select, textarea')) {
        validateField(e.target);
      }
    },
    true
  );

  form.addEventListener('input', (e) => {
    if (e.target.matches('input, select, textarea') && e.target.dataset.hadError === '1') {
      validateField(e.target);
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateForm(form)) return;
    if (typeof onValidSubmit === 'function') {
      await onValidSubmit(form);
    }
  });
}

export function fakeSubmit(button, delayMs = 700) {
  return new Promise((resolve) => {
    if (!button) {
      setTimeout(resolve, delayMs);
      return;
    }
    const width = button.getBoundingClientRect().width;
    button.style.minWidth = `${Math.ceil(width)}px`;
    button.classList.add('is-loading');
    button.setAttribute('aria-busy', 'true');
    button.disabled = true;

    const spinner = document.createElement('span');
    spinner.className = 'btn__spinner';
    spinner.setAttribute('aria-hidden', 'true');
    button.appendChild(spinner);

    setTimeout(() => {
      spinner.remove();
      button.classList.remove('is-loading');
      button.removeAttribute('aria-busy');
      button.disabled = false;
      button.style.minWidth = '';
      resolve();
    }, delayMs);
  });
}

export function formatCardNumber(value) {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
}

export function formatCardExpiry(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits;
}

export function getPasswordStrength(pw) {
  const rules = {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    number: /\d/.test(pw),
  };
  const score = Object.values(rules).filter(Boolean).length;
  const label = score === 0 ? '' : score === 1 ? 'Weak' : score === 2 ? 'Fair' : 'Strong';
  return { score, label, rules };
}

export function initPasswordToggles(root = document) {
  qsa('[data-js="toggle-password"]', root).forEach((btn) => {
    if (btn.dataset.pwBound) return;
    btn.dataset.pwBound = '1';
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('aria-controls'));
      if (!target) return;
      const showing = target.type === 'text';
      target.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', String(!showing));
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      btn.innerHTML = iconSvg(showing ? 'eye' : 'eye-off', 'icon--sm');
    });
  });
}
