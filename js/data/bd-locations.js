/**
 * Wovenly — Official Bangladesh Address & Postcode Cascading Dropdown API.
 * Backed by official Bangladesh Post Office data (8 Divisions, 64 Districts, 1,349 Post Offices)
 * stored locally in js/data/bd-postcodes.json and cached in memory after first fetch.
 */

export const COUNTRIES = [
  'Bangladesh',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Other',
];

let locationCache = null;
let loadPromise = null;

export async function loadBangladeshLocations() {
  if (locationCache) return locationCache;
  if (!loadPromise) {
    loadPromise = fetch('js/data/bd-postcodes.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        locationCache = data;
        return data;
      })
      .catch(() => {
        loadPromise = null;
        return {};
      });
  }
  return loadPromise;
}

export function getDivisions(data = locationCache || {}) {
  return Object.keys(data);
}

export function getDistricts(division, data = locationCache || {}) {
  return division && data[division] ? Object.keys(data[division]) : [];
}

export function getAreas(division, district, data = locationCache || {}) {
  return division && district && data[division]?.[district] ? Object.keys(data[division][district]) : [];
}

export function getPostcodes(division, district, area, data = locationCache || {}) {
  const list = division && district && area ? data[division]?.[district]?.[area] : null;
  return Array.isArray(list) ? list.map(([postcode, postOffice]) => ({ postcode, postOffice })) : [];
}

export function findLocationByDistrict(districtName, data = locationCache || {}) {
  if (!districtName) return null;
  const target = districtName.trim().toLowerCase();
  for (const division of getDivisions(data)) {
    for (const district of getDistricts(division, data)) {
      if (district.toLowerCase() === target) {
        return { division, district };
      }
    }
  }
  return null;
}

function populateSelect(selectEl, items, placeholder, selectedValue = '') {
  if (!selectEl) return;
  selectEl.innerHTML = '';
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = placeholder;
  selectEl.appendChild(ph);

  for (const item of items) {
    const opt = document.createElement('option');
    if (typeof item === 'string') {
      opt.value = item;
      opt.textContent = item;
    } else {
      opt.value = item.value;
      opt.textContent = item.label;
    }
    if (opt.value === selectedValue) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

/**
 * Plug-and-play cascading selector:
 * Country -> Division -> District -> City / Thana / Upazila -> Official Postal Code (with Post Office name).
 */
export async function initBangladeshAddressSelector({
  countryEl,
  divisionWrap,
  divisionEl,
  districtEl,
  cityEl,
  postalEl,
  intlDistrictEl,
  intlCityEl,
  intlPostalEl,
  bdFieldsWrap,
  intlFieldsWrap,
  initial = {},
}) {
  if (!countryEl) return;

  populateSelect(countryEl, COUNTRIES, 'Select country', initial.country || 'Bangladesh');
  if (divisionEl) populateSelect(divisionEl, [], 'Loading divisions...');
  if (districtEl) {
    populateSelect(districtEl, [], 'Select division first');
    districtEl.disabled = true;
  }
  if (cityEl) {
    populateSelect(cityEl, [], 'Select district first');
    cityEl.disabled = true;
  }
  if (postalEl && postalEl.tagName === 'SELECT') {
    populateSelect(postalEl, [], 'Select city / area first');
    postalEl.disabled = true;
  }

  const data = await loadBangladeshLocations();

  const inferred = findLocationByDistrict(initial.area || initial.district, data);
  const initDivision = initial.division && data[initial.division] ? initial.division : inferred?.division || 'Dhaka';
  const initDistrict = inferred?.district || (initDivision === 'Dhaka' && data.Dhaka?.Dhaka ? 'Dhaka' : '');
  const initCity = initial.city || '';
  const initPostal = initial.postal || '';

  function syncPostcodes(division, district, area, preferredPostal = '') {
    if (!postalEl) return;
    const entries = getPostcodes(division, district, area, data);

    if (postalEl.tagName === 'SELECT') {
      if (!area || !entries.length) {
        populateSelect(postalEl, [], area ? 'No postal codes found' : 'Select city / area first', '');
        postalEl.disabled = true;
        return;
      }

      const items = entries.map(({ postcode, postOffice }) => ({
        value: postcode,
        label: postOffice && postOffice !== area ? `${postcode} — ${postOffice}` : postcode,
      }));
      const matchCode = entries.some((e) => e.postcode === preferredPostal)
        ? preferredPostal
        : entries[0].postcode;

      populateSelect(postalEl, items, 'Select postal code', matchCode);
      postalEl.disabled = false;
    } else {
      postalEl.value = entries[0]?.postcode || preferredPostal || '';
    }
  }

  function syncAreas(division, district, preferredCity = '', preferredPostal = '') {
    const areas = getAreas(division, district, data);
    const validCity = areas.includes(preferredCity) ? preferredCity : '';
    populateSelect(cityEl, areas, district ? 'Select city / thana / upazila' : 'Select district first', validCity);
    if (cityEl) cityEl.disabled = !district;
    syncPostcodes(division, district, validCity, preferredPostal);
  }

  function syncDistricts(division, preferredDistrict = '', preferredCity = '', preferredPostal = '') {
    const districts = getDistricts(division, data);
    const validDistrict = districts.includes(preferredDistrict) ? preferredDistrict : '';
    populateSelect(districtEl, districts, division ? 'Select district' : 'Select division first', validDistrict);
    if (districtEl) districtEl.disabled = !division;
    syncAreas(division, validDistrict, preferredCity, preferredPostal);
  }

  function syncCountryMode(isInitial = false) {
    const isBD = countryEl.value === 'Bangladesh';

    if (bdFieldsWrap) bdFieldsWrap.hidden = !isBD;
    if (intlFieldsWrap) intlFieldsWrap.hidden = isBD;
    if (divisionWrap) divisionWrap.hidden = !isBD;

    [divisionEl, districtEl, cityEl].forEach((el) => {
      if (el) el.disabled = !isBD;
    });
    [intlDistrictEl, intlCityEl, intlPostalEl].forEach((el) => {
      if (el) el.disabled = isBD;
    });

    if (isBD) {
      populateSelect(divisionEl, getDivisions(data), 'Select division', isInitial ? initDivision : '');
      syncDistricts(
        divisionEl?.value || '',
        isInitial ? initDistrict : '',
        isInitial ? initCity : '',
        isInitial ? initPostal : ''
      );
    } else if (postalEl && postalEl.tagName === 'SELECT') {
      populateSelect(postalEl, [], 'Select city / area first', '');
      postalEl.disabled = true;
    }
  }

  countryEl.addEventListener('change', () => syncCountryMode(false));

  divisionEl?.addEventListener('change', () => {
    syncDistricts(divisionEl.value);
  });

  districtEl?.addEventListener('change', () => {
    syncAreas(divisionEl?.value || '', districtEl.value);
  });

  cityEl?.addEventListener('change', () => {
    syncPostcodes(divisionEl?.value || '', districtEl?.value || '', cityEl.value);
  });

  syncCountryMode(true);
}
