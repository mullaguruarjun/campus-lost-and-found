/**
 * ui.js — rendering helpers shared by every page.
 * Everything that interpolates user data goes through escapeHtml().
 */

export const CATEGORIES = [
  { value: 'electronics', label: 'Electronics', icon: '💻' },
  { value: 'keys', label: 'Keys', icon: '🔑' },
  { value: 'id-cards', label: 'ID cards', icon: '🪪' },
  { value: 'bags', label: 'Bags & backpacks', icon: '🎒' },
  { value: 'clothing', label: 'Clothing', icon: '🧥' },
  { value: 'books', label: 'Books & notes', icon: '📚' },
  { value: 'accessories', label: 'Accessories', icon: '🕶️' },
  { value: 'other', label: 'Other', icon: '📦' },
];

export const LOCATIONS = [
  { value: 'library', label: 'Central Library' },
  { value: 'lecture-hall', label: 'Lecture halls' },
  { value: 'canteen', label: 'Canteen & food court' },
  { value: 'sports-complex', label: 'Sports complex' },
  { value: 'hostel', label: 'Hostel blocks' },
  { value: 'labs', label: 'Computer labs' },
  { value: 'admin-block', label: 'Administrative block' },
  { value: 'transport', label: 'Bus bay & transport' },
  { value: 'parking', label: 'Parking areas' },
  { value: 'other', label: 'Elsewhere on campus' },
];

export const STATUS_LABELS = {
  active: 'Active',
  claimed: 'Claim pending',
  recovered: 'Returned',
  pending: 'In review',
  rejected: 'Hidden',
  expired: 'Expired',
};

const labelFrom = (list, value, fallback) =>
  (list.find((entry) => entry.value === value) || {}).label || fallback || value;

export const categoryLabel = (value) => labelFrom(CATEGORIES, value, 'Uncategorised');
export const locationLabel = (value) => labelFrom(LOCATIONS, value, 'Campus');
export const categoryIcon = (value) => (CATEGORIES.find((c) => c.value === value) || {}).icon || '📦';

/* ------------------------------------------------------------------ basics */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase();
}

/* ------------------------------------------------------------------- dates */
const dateFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return dateFmt.format(date);
}

export function relativeTime(value) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return formatDate(value);
}

export const todayISO = () => new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------------ badges */
export function typeBadge(type) {
  const label = type === 'lost' ? 'Lost' : 'Found';
  return `<span class="badge badge-${type === 'lost' ? 'lost' : 'found'}">${label}</span>`;
}

export function statusBadge(status) {
  return `<span class="badge badge-${escapeHtml(status)}">${escapeHtml(STATUS_LABELS[status] || status)}</span>`;
}

/* -------------------------------------------------------------- item cards */
export function thumbMarkup(item, { large = false } = {}) {
  if (item.image) {
    return `<img src="${escapeHtml(item.image)}" alt="" loading="lazy" />`;
  }
  return `<span class="placeholder" aria-hidden="true">${escapeHtml(
    large ? categoryLabel(item.category) : categoryIcon(item.category)
  )}</span>`;
}

export function itemCard(item) {
  const href = `/item.html?id=${encodeURIComponent(item._id)}`;
  const reporter = item.reporter?.name ? `Reported by ${escapeHtml(item.reporter.name.split(' ')[0])}` : '';

  return `
    <article class="item-card">
      <a class="item-link" href="${href}" aria-label="${escapeHtml(item.title)}">
        <div class="item-thumb">
          ${thumbMarkup(item)}
          <div class="thumb-badges">${typeBadge(item.type)}${
            item.status !== 'active' ? statusBadge(item.status) : ''
          }</div>
        </div>
      </a>
      <div class="item-body">
        <h3 class="item-title"><a class="item-link" href="${href}">${escapeHtml(item.title)}</a></h3>
        <p class="item-desc">${escapeHtml(item.description)}</p>
        <div class="item-meta">
          <span>${escapeHtml(categoryLabel(item.category))}</span>
          <span>📍 ${escapeHtml(locationLabel(item.location))}</span>
          <span>🗓 ${escapeHtml(formatDate(item.eventDate))}</span>
        </div>
      </div>
      <div class="item-foot">
        <span>${reporter || 'Campus member'}</span>
        <a class="btn btn-ghost btn-sm" href="${href}">View details →</a>
      </div>
    </article>`;
}

export function skeletonGrid(count = 6) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton skeleton-thumb"></div>
        <div class="skeleton-body">
          <div class="skeleton" style="height:16px;width:80%"></div>
          <div class="skeleton" style="height:12px;width:100%"></div>
          <div class="skeleton" style="height:12px;width:60%"></div>
        </div>
      </div>`
    )
    .join('');
}

/* ------------------------------------------------------------------ states */
export function emptyState({ icon = '🔍', title, message = '', action = '' }) {
  return `
    <div class="state">
      <span class="state-icon" aria-hidden="true">${icon}</span>
      <h3>${escapeHtml(title)}</h3>
      ${message ? `<p>${escapeHtml(message)}</p>` : ''}
      ${action}
    </div>`;
}

export function errorState({ title = 'That did not load', message = '', retryId = 'retryBtn' }) {
  return `
    <div class="state state-error" role="alert">
      <span class="state-icon" aria-hidden="true">⚠️</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message || 'The request failed. Check your connection and try again.')}</p>
      <button class="btn btn-primary" id="${retryId}" type="button">Try again</button>
    </div>`;
}

/* ------------------------------------------------------------------- toast */
function toastRegion() {
  let region = document.querySelector('.toast-region');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  return region;
}

export function toast({ type = 'info', title, message = '', timeout = 4200 } = {}) {
  const region = toastRegion();
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `
    <span aria-hidden="true">${type === 'success' ? '✓' : type === 'error' ? '!' : 'ℹ'}</span>
    <div><strong>${escapeHtml(title || '')}</strong>${message ? `<p>${escapeHtml(message)}</p>` : ''}</div>`;

  region.appendChild(el);

  const remove = () => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  };
  el.addEventListener('click', remove);
  setTimeout(remove, timeout);
  return el;
}

/* ------------------------------------------------------------------- modal */
export function openModal({ title, body = '', footer = '', onClose } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
      <div class="modal-head">
        <h3 id="modalTitle">${escapeHtml(title)}</h3>
        <button class="modal-close" type="button" aria-label="Close dialog">✕</button>
      </div>
      <div class="modal-body"></div>
      <div class="modal-foot"></div>
    </div>`;

  const bodyEl = backdrop.querySelector('.modal-body');
  const footEl = backdrop.querySelector('.modal-foot');

  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body) bodyEl.appendChild(body);

  if (typeof footer === 'string') footEl.innerHTML = footer;
  else if (footer) footEl.appendChild(footer);
  if (!footEl.childElementCount) footEl.remove();

  const previousFocus = document.activeElement;

  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (previousFocus && previousFocus.focus) previousFocus.focus();
    if (onClose) onClose();
  };

  function onKey(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') {
      const focusable = backdrop.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  backdrop.querySelector('.modal-close').addEventListener('click', close);
  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);

  document.body.appendChild(backdrop);
  const firstInput = backdrop.querySelector('input, textarea, select, button.btn-primary');
  if (firstInput) firstInput.focus();

  return { close, element: backdrop, body: bodyEl, footer: footEl };
}

export function confirmDialog({ title = 'Are you sure?', message = '', confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const modal = openModal({
      title,
      body: `<p class="muted" style="margin:0">${escapeHtml(message)}</p>`,
      footer: `
        <button class="btn btn-outline" type="button" data-cancel>Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm>${escapeHtml(
        confirmLabel
      )}</button>`,
      // Escape key or a backdrop click means "no".
      onClose: () => settle(false),
    });

    modal.footer.querySelector('[data-cancel]').addEventListener('click', () => {
      settle(false);
      modal.close();
    });
    modal.footer.querySelector('[data-confirm]').addEventListener('click', () => {
      settle(true);
      modal.close();
    });
  });
}

/* ------------------------------------------------------------------ forms */
export function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${escapeHtml(label || 'Working…')}`;
  } else {
    button.disabled = false;
    button.classList.remove('is-loading');
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}

/** Shows field-level errors from an ApiError and marks the inputs. */
export function showFieldErrors(form, error) {
  qsa('.error-text', form).forEach((el) => {
    el.textContent = '';
  });
  qsa('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));

  const map = error?.fieldErrors ? error.fieldErrors() : {};
  Object.entries(map).forEach(([field, message]) => {
    const holder = form.querySelector(`[data-error-for="${field}"]`);
    if (holder) holder.textContent = message;
    const input = form.querySelector(`[name="${field}"]`);
    if (input) input.setAttribute('aria-invalid', 'true');
  });

  const firstInvalid = form.querySelector('[aria-invalid="true"]');
  if (firstInvalid) firstInvalid.focus();
}

export function clearFieldErrors(form) {
  qsa('.error-text', form).forEach((el) => {
    el.textContent = '';
  });
  qsa('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
}

/** Fills a <select> from a list of {value,label}. */
export function fillSelect(select, list, { placeholder = 'All', selected = '' } = {}) {
  if (!select) return;
  const options = list
    .map(
      (entry) =>
        `<option value="${escapeHtml(entry.value)}" ${
          entry.value === selected ? 'selected' : ''
        }>${escapeHtml(entry.label)}</option>`
    )
    .join('');
  select.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>${options}`;
  select.value = selected || '';
}
