/**
 * report.js — create (and edit) a report.
 * Interactive pieces: lost/found toggle, live match preview, character counters,
 * image preview, inline server validation, edit mode.
 */
import { api } from './api.js';
import { mountChrome, requireAuth } from './common.js';
import {
  CATEGORIES,
  LOCATIONS,
  categoryLabel,
  clearFieldErrors,
  debounce,
  escapeHtml,
  fillSelect,
  formatDate,
  locationLabel,
  qs,
  qsa,
  setBusy,
  showFieldErrors,
  toast,
  todayISO,
} from './ui.js';

mountChrome();
if (!requireAuth()) throw new Error('redirecting to sign in');

const form = qs('#reportForm');
const editId = new URLSearchParams(window.location.search).get('id');
const isEdit = Boolean(editId);

let selectedFile = null;

/* ------------------------------------------------------------------ setup */
fillSelect(qs('#category'), CATEGORIES, { placeholder: 'Choose a category' });
fillSelect(qs('#location'), LOCATIONS, { placeholder: 'Choose a location' });
qs('#eventDate').max = todayISO();

const initialType = new URLSearchParams(window.location.search).get('type');

function setType(type) {
  qs('#type').value = type;
  qsa('#typeToggle button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.value === type));
  });
  const lost = type === 'lost';
  qs('#pageTitle').textContent = isEdit
    ? 'Edit your report'
    : lost
    ? 'Report a lost item'
    : 'Report a found item';
  qs('#pageSubtitle').textContent = lost
    ? 'Describe what you lost. A precise title helps the matcher link it to a found report automatically.'
    : 'Describe what you found — but leave out the one detail that proves ownership, so the real owner can identify it.';
  qs('#dateLabel').innerHTML = `${lost ? 'Date it was lost' : 'Date it was found'} <span class="req" aria-hidden="true">*</span>`;
  qs('#submitBtn').textContent = isEdit ? 'Save changes' : lost ? 'Publish lost report' : 'Publish found report';
  qs('#pageEyebrow').textContent = isEdit ? 'Editing' : lost ? 'New report · lost' : 'New report · found';
  qs('#title').placeholder = lost ? 'Black Dell laptop charger' : 'Dell charger found in the library';
  if (!isEdit) refreshMatches();
}

qsa('#typeToggle button').forEach((button) => {
  button.addEventListener('click', () => setType(button.dataset.value));
});

/* --------------------------------------------------------------- counters */
function wireCounter(inputId, counterId, max) {
  const input = qs(inputId);
  const counter = qs(counterId);
  const update = () => {
    counter.textContent = `${input.value.length}/${max}`;
    counter.classList.toggle('is-over', input.value.length > max);
  };
  input.addEventListener('input', update);
  update();
}

wireCounter('#title', '#titleCounter', 90);
wireCounter('#description', '#descCounter', 1000);

/* ---------------------------------------------------------- image preview */
qs('#image').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  const preview = qs('#imagePreview');
  const image = qs('#previewImg');

  if (!file) {
    preview.hidden = true;
    selectedFile = null;
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showFieldErrors(form, { fieldErrors: () => ({ image: 'That image is larger than 2 MB.' }) });
    event.target.value = '';
    preview.hidden = true;
    return;
  }

  selectedFile = file;
  image.src = URL.createObjectURL(file);
  preview.hidden = false;
});

qs('#removeImage').addEventListener('click', () => {
  qs('#image').value = '';
  qs('#imagePreview').hidden = true;
  selectedFile = null;
});

/* ---------------------------------------------------------- live matching */
const refreshMatches = debounce(async () => {
  const title = qs('#title').value.trim();
  const panel = qs('#matchPanel');
  const count = qs('#matchCount');
  const type = qs('#type').value;

  if (title.length < 3) {
    panel.innerHTML = `<p class="muted text-small" style="margin:0">Start typing a title and we will look for a report that already matches.</p>`;
    count.textContent = '—';
    return;
  }

  panel.innerHTML = `<div class="progress-line" style="margin: 12px 0"></div>`;

  try {
    const { data } = await api.listItems({
      q: title,
      type: type === 'lost' ? 'found' : 'lost',
      status: 'active',
      limit: 4,
    });

    count.textContent = `${data.pagination.total} found`;

    if (!data.items.length) {
      panel.innerHTML = `<p class="muted text-small" style="margin:0">No existing ${type === 'lost' ? 'found' : 'lost'} report matches “${escapeHtml(
        title
      )}” yet. Publish it — we will alert you when one appears.</p>`;
      return;
    }

    panel.innerHTML = data.items
      .map(
        (item) => `
        <div class="match-row">
          <div class="match-thumb">${item.image ? `<img src="${escapeHtml(item.image)}" alt="" />` : escapeHtml(item.title[0] || '?')}</div>
          <div class="match-body">
            <h4><a href="/item.html?id=${encodeURIComponent(item._id)}" target="_blank" rel="noopener">${escapeHtml(
          item.title
        )}</a></h4>
            <p class="hint" style="margin:0">
              ${escapeHtml(categoryLabel(item.category))} · ${escapeHtml(locationLabel(item.location))} · ${escapeHtml(
          formatDate(item.eventDate)
        )}
            </p>
          </div>
        </div>`
      )
      .join('');
  } catch (error) {
    panel.innerHTML = `<p class="hint" style="margin:0">Could not check for matches right now.</p>`;
    count.textContent = '—';
  }
}, 600);

['#title', '#description'].forEach((selector) => {
  qs(selector).addEventListener('input', refreshMatches);
});

/* ------------------------------------------------------------- edit mode */
async function loadForEdit() {
  try {
    const { data } = await api.getItem(editId);
    if (!data.isOwner) {
      toast({ type: 'error', title: 'You cannot edit this report' });
      window.location.replace(`/item.html?id=${encodeURIComponent(editId)}`);
      return;
    }

    const item = data.item;
    setType(item.type);
    qs('#title').value = item.title;
    qs('#category').value = item.category;
    qs('#location').value = item.location;
    qs('#eventDate').value = new Date(item.eventDate).toISOString().slice(0, 10);
    qs('#description').value = item.description;
    qs('#contactPreference').value = item.contactPreference || 'in-app';
    qs('#accuracyConfirmed').checked = true;
    qs('#titleCounter').textContent = `${item.title.length}/90`;
    qs('#descCounter').textContent = `${item.description.length}/1000`;
    qs('#cancelLink').href = `/item.html?id=${encodeURIComponent(editId)}`;
    qs('#image').closest('.field').hidden = true;
    qs('#matchCount').textContent = '—';
    qs('#matchPanel').innerHTML = `<p class="hint" style="margin:0">Matches are recalculated when the report is saved.</p>`;
  } catch (error) {
    toast({ type: 'error', title: 'Could not load the report', message: error.message });
    window.location.replace('/dashboard.html');
  }
}

if (isEdit) loadForEdit();
else setType(initialType === 'found' ? 'found' : 'lost');

/* ----------------------------------------------------------------- submit */
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const formError = qs('#formError');
  formError.textContent = '';

  const payload = {
    type: qs('#type').value,
    title: qs('#title').value.trim(),
    category: qs('#category').value,
    location: qs('#location').value,
    eventDate: qs('#eventDate').value,
    description: qs('#description').value.trim(),
    privateDetails: qs('#privateDetails').value.trim(),
    contactPreference: qs('#contactPreference').value,
    accuracyConfirmed: qs('#accuracyConfirmed').checked ? 'true' : 'false',
  };

  // Fast local feedback before the round trip.
  const local = {};
  if (payload.title.length < 3) local.title = 'Give the item a title of at least 3 characters.';
  if (!payload.category) local.category = 'Choose a category.';
  if (!payload.location) local.location = 'Choose a campus location.';
  if (!payload.eventDate) local.eventDate = 'Choose the date.';
  if (payload.description.length < 20) local.description = 'Write at least 20 characters.';
  if (!qs('#accuracyConfirmed').checked) local.accuracyConfirmed = 'Please confirm the report is accurate.';

  if (Object.keys(local).length) {
    showFieldErrors(form, { fieldErrors: () => local });
    toast({ type: 'error', title: 'Check the highlighted fields' });
    return;
  }

  const button = qs('#submitBtn');
  setBusy(button, true, isEdit ? 'Saving…' : 'Publishing…');

  try {
    if (isEdit) {
      const { data } = await api.updateItem(editId, payload);
      toast({ type: 'success', title: 'Report updated', message: 'Your changes are live.' });
      window.location.assign(`/item.html?id=${encodeURIComponent(data.item._id)}`);
      return;
    }

    const body = new FormData();
    Object.entries(payload).forEach(([key, value]) => body.append(key, value));
    if (selectedFile) body.append('image', selectedFile);

    const { data, message } = await api.createItem(body);
    const reference = String(data.item._id).slice(-6).toUpperCase();
    toast({
      type: 'success',
      title: 'Report published',
      message: message || `Reference ${reference}.`,
      timeout: 5000,
    });

    if (data.matches?.length) {
      toast({
        type: 'info',
        title: `${data.matches.length} possible match${data.matches.length === 1 ? '' : 'es'} found`,
        message: 'They are listed on your report page.',
        timeout: 6000,
      });
    }

    window.location.assign(`/item.html?id=${encodeURIComponent(data.item._id)}`);
  } catch (error) {
    setBusy(button, false);
    const fields = error.fieldErrors ? error.fieldErrors() : {};
    if (Object.keys(fields).length) showFieldErrors(form, error);
    else formError.textContent = error.message;
    toast({ type: 'error', title: 'Could not publish', message: error.message });
  }
});
