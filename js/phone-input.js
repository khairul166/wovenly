/**
 * Wovenly — International phone input helper powered by intl-tel-input (v24.6.0).
 * Adds searchable country selector + dial code prefix before phone inputs and
 * automatically supplies the full E.164 international number to FormData.
 */

const ITI_VERSION = '24.6.0';
const ITI_CSS_URL = `https://cdn.jsdelivr.net/npm/intl-tel-input@${ITI_VERSION}/build/css/intlTelInput.css`;
const ITI_JS_URL = `https://cdn.jsdelivr.net/npm/intl-tel-input@${ITI_VERSION}/build/js/intlTelInput.min.js`;
const ITI_UTILS_URL = `https://cdn.jsdelivr.net/npm/intl-tel-input@${ITI_VERSION}/build/js/utils.js`;

const instances = new WeakMap();
let loadPromise = null;

function injectThemeStyles() {
  if (document.getElementById('wv-iti-theme')) return;
  const style = document.createElement('style');
  style.id = 'wv-iti-theme';
  style.textContent = `
    .iti { width: 100%; display: block; }
    .iti__selected-country {
      border-radius: var(--radius-pill, 999px) 0 0 var(--radius-pill, 999px);
      padding-inline-start: 12px;
      padding-inline-end: 8px;
      color: var(--color-ink, inherit);
    }
    .iti__selected-country-primary:hover,
    .iti__selected-country:hover {
      background-color: color-mix(in srgb, var(--color-ink, #111) 6%, transparent);
    }
    .iti__selected-dial-code {
      font-size: 0.9em;
      font-weight: 500;
      color: var(--color-ink, inherit);
    }
    .iti__arrow {
      border-top-color: var(--color-ink-muted, currentColor);
    }
    .iti__arrow--up {
      border-bottom-color: var(--color-ink-muted, currentColor);
    }
    .iti__dropdown-content {
      background-color: var(--color-surface, #fff);
      color: var(--color-ink, #111);
      border: 1px solid var(--color-stone, rgba(0, 0, 0, 0.14));
      border-radius: 14px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
      overflow: hidden;
      z-index: 1200;
    }
    .iti__search-input {
      background-color: var(--color-bg, transparent);
      color: var(--color-ink, #111);
      border-bottom: 1px solid var(--color-stone, rgba(0, 0, 0, 0.12));
      padding: 10px 12px;
      font-size: 0.9rem;
    }
    .iti__country.iti__highlight {
      background-color: color-mix(in srgb, var(--color-accent, #1f6f54) 16%, transparent);
    }
    .iti__dial-code {
      color: var(--color-ink-muted, #666);
    }
    :root[data-theme="dark"] .iti__dropdown-content {
      background-color: var(--color-surface, #171c24);
      color: var(--color-ink, #f1f5f9);
      border-color: var(--color-stone, rgba(255, 255, 255, 0.14));
    }
    :root[data-theme="dark"] .iti__search-input {
      background-color: var(--color-bg, #0f141a);
      color: var(--color-ink, #f1f5f9);
      border-bottom-color: rgba(255, 255, 255, 0.12);
    }
    :root[data-theme="dark"] .iti__dial-code {
      color: rgba(241, 245, 249, 0.65);
    }
  `;
  document.head.appendChild(style);
}

function loadItiLibrary() {
  if (window.intlTelInput) {
    injectThemeStyles();
    return Promise.resolve(window.intlTelInput);
  }
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve) => {
    injectThemeStyles();

    if (!document.querySelector(`link[href="${ITI_CSS_URL}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = ITI_CSS_URL;
      document.head.appendChild(link);
    }

    const existing = document.querySelector(`script[src="${ITI_JS_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.intlTelInput || null), { once: true });
      existing.addEventListener('error', () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = ITI_JS_URL;
    script.async = true;
    script.onload = () => resolve(window.intlTelInput || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return loadPromise;
}

/**
 * Returns the full international phone number (e.g. +8801712345678), or
 * gracefully falls back to the trimmed raw value.
 */
export function getPhoneValue(input) {
  if (!input) return '';
  const raw = String(input.value || '').trim();
  if (!raw) return '';

  const iti = instances.get(input);
  if (!iti) return raw;

  try {
    const full = iti.getNumber();
    if (full && full.startsWith('+')) return full;
    const country = iti.getSelectedCountryData?.();
    if (country?.dialCode && !raw.startsWith('+')) {
      const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
      return digits ? `+${country.dialCode}${digits}` : '';
    }
  } catch {
    // Fallback to raw value
  }
  return raw;
}

/**
 * Enhance a single phone input with country code flag dropdown.
 */
export async function initPhoneInput(input, options = {}) {
  if (!input || input.dataset.itiBound === '1') return null;
  input.dataset.itiBound = '1';

  const intlTelInput = await loadItiLibrary();
  if (!intlTelInput || !document.body.contains(input)) {
    input.dataset.itiBound = '';
    return null;
  }

  const existingVal = String(input.value || '').trim();
  const iti = intlTelInput(input, {
    initialCountry: options.initialCountry || 'bd',
    preferredCountries: ['bd', 'us', 'gb', 'in', 'ca', 'au'],
    separateDialCode: true,
    countrySearch: true,
    nationalMode: true,
    utilsScript: ITI_UTILS_URL,
    ...options,
  });

  instances.set(input, iti);

  // If the field already had a full international number (e.g. +88017...), parse it properly
  if (existingVal.startsWith('+')) {
    try {
      iti.setNumber(existingVal);
    } catch {
      input.value = existingVal;
    }
  }

  // Hook into the enclosing form's `formdata` event so `new FormData(form)`
  // automatically receives the full international number with country code.
  const form = input.form;
  if (form && input.name) {
    const fieldName = input.name;
    form.addEventListener('formdata', (e) => {
      const full = getPhoneValue(input);
      if (e.formData.has(fieldName)) {
        e.formData.set(fieldName, full);
      }
    });
  }

  return iti;
}

/**
 * Enhance all phone inputs inside a root element.
 */
export async function initPhoneInputs(root = document, selector = 'input[type="tel"], input#set-phone') {
  const inputs = Array.from(root.querySelectorAll(selector));
  await Promise.all(inputs.map((el) => initPhoneInput(el)));
}
