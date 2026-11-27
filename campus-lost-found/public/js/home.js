/**
 * home.js — browse page.
 * The URL is the state: every filter change rewrites the query string, so a
 * filtered view can be shared or reloaded and the API is the only data source.
 */
import { api } from './api.js';
import { mountChrome } from './common.js';
import {
  CATEGORIES,
  LOCATIONS,
  categoryLabel,
  debounce,
  emptyState,
  errorState,
  escapeHtml,
  fillSelect,
  itemCard,
  locationLabel,
  qs,
  qsa,
  skeletonGrid,
} from './ui.js';

const state = { q: '', type: '', category: '', location: '', sort: 'newest', page: 1 };

const el = {
  form: qs('#searchForm'),
  q: qs('#q'),
  clear: qs('#searchClear'),
  type: qs('#typeFilter'),
  category: qs('#categoryFilter'),
  location: qs('#locationFilter'),
  sort: qs('#sortFilter'),
  chips: qs('#quickChips'),
  reset: qs('#resetFilters'),
  grid: qs('#resultsGrid'),
  count: qs('#resultsCount'),
  title: qs('#resultsTitle'),
  pagination: qs('#pagination'),
  activeFilters: qs('#activeFilters'),
};

/* --------------------------------------------------------------- URL state */
function readUrl() {
  const params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  state.type = params.get('type') || '';
  state.category = params.get('category') || '';
  state.location = params.get('location') || '';
  state.sort = params.get('sort') || 'newest';
  state.page = Math.max(1, Number(params.get('page')) || 1);
}

function writeUrl() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.type) params.set('type', state.type);
  if (state.category) params.set('category', state.category);
  if (state.location) params.set('location', state.location);
  if (state.sort !== 'newest') params.set('sort', state.sort);
  if (state.page > 1) params.set('page', String(state.page));

  const query = params.toString();
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
}

function syncForm() {
  el.q.value = state.q;
  el.type.value = state.type;
  el.category.value = state.category;
  el.location.value = state.location;
  el.sort.value = state.sort;
  el.clear.classList.toggle('is-visible', Boolean(state.q));
  renderChips();
}

/* ------------------------------------------------------------------- chips */
function renderChips() {
  el.chips.innerHTML = CATEGORIES.slice(0, 6)
    .map(
      (category) => `
      <button class="chip" type="button" data-category="${category.value}"
              aria-pressed="${state.category === category.value}">
        ${escapeHtml(category.label)}
      </button>`
    )
    .join('');

  qsa('.chip', el.chips).forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.category;
      state.category = state.category === value ? '' : value;
      state.page = 1;
      el.category.value = state.category;
      renderChips();
      writeUrl();
      load();
    });
  });
}

/* ---------------------------------------------------------------- rendering */
function resultsHeading(total) {
  if (state.q) return `Results for “${state.q}”`;
  if (state.type === 'lost') return 'Lost items';
  if (state.type === 'found') return 'Found items';
  if (state.category) return categoryLabel(state.category);
  if (state.location) return locationLabel(state.location);
  return 'Recently reported';
}

function renderActiveFilters() {
  const parts = [];
  if (state.q) parts.push(['q', `Search: ${state.q}`]);
  if (state.type) parts.push(['type', state.type === 'lost' ? 'Lost' : 'Found']);
  if (state.category) parts.push(['category', categoryLabel(state.category)]);
  if (state.location) parts.push(['location', locationLabel(state.location)]);

  el.activeFilters.innerHTML = parts.length
    ? parts
        .map(
          ([key, label]) => `
        <button class="chip" type="button" data-clear="${key}" aria-label="Remove filter ${escapeHtml(label)}">
          ${escapeHtml(label)} <span aria-hidden="true">✕</span>
        </button>`
        )
        .join('')
    : '';

  qsa('[data-clear]', el.activeFilters).forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.clear;
      state[key] = '';
      state.page = 1;
      if (key === 'q') el.q.value = '';
      syncForm();
      writeUrl();
      load();
    });
  });
}

function renderPagination(pagination) {
  const { page, pages } = pagination;
  if (!pages || pages <= 1) {
    el.pagination.innerHTML = '';
    return;
  }

  const windowStart = Math.max(1, page - 2);
  const windowEnd = Math.min(pages, windowStart + 4);
  const numbers = [];
  for (let index = windowStart; index <= windowEnd; index += 1) numbers.push(index);

  el.pagination.innerHTML = `
    <button class="page-btn" type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">←</button>
    ${numbers
      .map(
        (number) =>
          `<button class="page-btn" type="button" data-page="${number}" aria-current="${
            number === page
          }" aria-label="Page ${number}">${number}</button>`
      )
      .join('')}
    <button class="page-btn" type="button" data-page="${page + 1}" ${
    page === pages ? 'disabled' : ''
  } aria-label="Next page">→</button>
    <span class="page-info">Page ${page} of ${pages}</span>`;

  qsa('[data-page]', el.pagination).forEach((button) => {
    button.addEventListener('click', () => {
      const next = Number(button.dataset.page);
      if (!next || next === state.page) return;
      state.page = next;
      writeUrl();
      load();
      document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* -------------------------------------------------------------------- fetch */
async function load() {
  el.grid.setAttribute('aria-busy', 'true');
  el.grid.innerHTML = skeletonGrid(6);
  el.count.textContent = 'Loading listings…';
  el.pagination.innerHTML = '';

  try {
    const { data } = await api.listItems({
      q: state.q,
      type: state.type,
      category: state.category,
      location: state.location,
      sort: state.sort,
      page: state.page,
      limit: 12,
    });

    const { items, pagination } = data;

    el.grid.setAttribute('aria-busy', 'false');
    el.title.textContent = resultsHeading(pagination.total);
    el.count.textContent = pagination.total
      ? `${pagination.total} listing${pagination.total === 1 ? '' : 's'} found`
      : 'No listings match this search';
    renderActiveFilters();

    if (!items.length) {
      el.grid.innerHTML = emptyState({
        icon: '🗂️',
        title: 'Nothing here yet',
        message: state.q
          ? `No active listing matches “${state.q}”. Try a shorter word, or clear the filters.`
          : 'No listings match these filters. Try widening the search — or report the item so finders can reach you.',
        action: `
          <div class="row" style="justify-content:center">
            <button class="btn btn-outline" type="button" id="emptyReset">Clear filters</button>
            <a class="btn btn-primary" href="/report.html?type=${
              state.type === 'found' ? 'lost' : 'found'
            }">Report an item</a>
          </div>`,
      });
      const resetBtn = qs('#emptyReset');
      if (resetBtn) resetBtn.addEventListener('click', resetAll);
      return;
    }

    el.grid.innerHTML = items.map(itemCard).join('');
    renderPagination(pagination);
  } catch (error) {
    el.grid.setAttribute('aria-busy', 'false');
    el.grid.innerHTML = errorState({
      title: 'Listings could not load',
      message: error.message,
    });
    el.count.textContent = 'Could not load listings';
    const retry = qs('#retryBtn');
    if (retry) retry.addEventListener('click', load);
  }
}

/* -------------------------------------------------------------------- stats */
async function loadStats() {
  const setStat = (id, value) => {
    const node = qs(id);
    if (node) node.textContent = value;
  };

  try {
    const [active, returned, found] = await Promise.all([
      api.listItems({ status: 'active', limit: 1 }),
      api.listItems({ status: 'recovered', limit: 1 }),
      api.listItems({ type: 'found', limit: 1 }),
    ]);
    setStat('#statActive', active.data.pagination.total);
    setStat('#statReturned', returned.data.pagination.total);
    setStat('#statFound', found.data.pagination.total);
  } catch (error) {
    setStat('#statActive', '—');
    setStat('#statReturned', '—');
    setStat('#statFound', '—');
  }
}

/* ------------------------------------------------------------------- events */
function resetAll() {
  Object.assign(state, { q: '', type: '', category: '', location: '', sort: 'newest', page: 1 });
  syncForm();
  writeUrl();
  load();
}

function bindEvents() {
  const runSearch = debounce(() => {
    state.q = el.q.value.trim();
    state.page = 1;
    el.clear.classList.toggle('is-visible', Boolean(state.q));
    writeUrl();
    load();
  }, 350);

  el.q.addEventListener('input', runSearch);
  el.clear.addEventListener('click', () => {
    el.q.value = '';
    state.q = '';
    state.page = 1;
    el.clear.classList.remove('is-visible');
    writeUrl();
    load();
    el.q.focus();
  });

  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    state.q = el.q.value.trim();
    state.page = 1;
    writeUrl();
    load();
  });

  ['type', 'category', 'location', 'sort'].forEach((key) => {
    el[key].addEventListener('change', () => {
      state[key] = el[key].value;
      state.page = 1;
      if (key === 'category') renderChips();
      writeUrl();
      load();
    });
  });

  el.reset.addEventListener('click', resetAll);
}

/* --------------------------------------------------------------------- boot */
mountChrome();
fillSelect(el.category, CATEGORIES, { placeholder: 'All categories' });
fillSelect(el.location, LOCATIONS, { placeholder: 'All locations' });
readUrl();
syncForm();
bindEvents();
load();
loadStats();

// Re-run the search when the browser restores a page from cache.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    readUrl();
    syncForm();
    load();
  }
});
