/**
 * item.js — listing detail, suggested matches, claim flow and owner controls.
 */
import { api, session } from './api.js';
import { mountChrome } from './common.js';
import {
  categoryLabel,
  confirmDialog,
  emptyState,
  errorState,
  escapeHtml,
  formatDate,
  locationLabel,
  openModal,
  qs,
  relativeTime,
  setBusy,
  showFieldErrors,
  statusBadge,
  STATUS_LABELS,
  toast,
  typeBadge,
} from './ui.js';

mountChrome();

const root = qs('#itemRoot');
const id = new URLSearchParams(window.location.search).get('id');

if (!id) {
  root.innerHTML = emptyState({
    icon: '🔗',
    title: 'No listing selected',
    message: 'Open a listing from the browse page to see its details.',
    action: '<a class="btn btn-primary" href="/">Browse listings</a>',
  });
  root.setAttribute('aria-busy', 'false');
} else {
  load();
}

/* -------------------------------------------------------------------- load */
async function load() {
  root.setAttribute('aria-busy', 'true');
  try {
    const { data } = await api.getItem(id);
    render(data);
    document.title = `${data.item.title} · Campus Lost & Found`;
    qs('#crumb').textContent = data.item.title;
    root.setAttribute('aria-busy', 'false');
  } catch (error) {
    root.setAttribute('aria-busy', 'false');
    root.innerHTML = errorState({
      title: error.status === 404 ? 'That listing is not available' : 'Could not load the listing',
      message:
        error.status === 404
          ? 'It may have been removed, or it is not public yet. Head back to the browse page.'
          : error.message,
    });
    const retry = qs('#retryBtn');
    if (retry) retry.addEventListener('click', load);
  }
}

/* ------------------------------------------------------------------ render */
function render({ item, matches, isOwner, canClaim, claimCount, myClaim }) {
  const signedIn = session.isSignedIn;

  root.innerHTML = `
    <div class="detail-grid">
      <div>
        <div class="detail-media">
          ${item.image ? `<img src="${escapeHtml(item.image)}" alt="Photo of ${escapeHtml(item.title)}" />` : `<span class="placeholder">${escapeHtml(categoryLabel(item.category))}</span>`}
        </div>

        <div class="row" style="margin-bottom: 10px">
          ${typeBadge(item.type)}
          ${statusBadge(item.status)}
          <span class="badge badge-soft">${escapeHtml(categoryLabel(item.category))}</span>
          ${item.status === 'recovered' ? '<span class="badge badge-recovered">Returned to owner</span>' : ''}
        </div>

        <h1 class="detail-title">${escapeHtml(item.title)}</h1>
        <p class="muted text-small">
          Reference ${escapeHtml(String(item._id).slice(-6).toUpperCase())} ·
          reported ${escapeHtml(relativeTime(item.createdAt))} · ${item.views || 0} views
        </p>

        <dl class="meta-list">
          <div><dt>${item.type === 'lost' ? 'Date lost' : 'Date found'}</dt><dd>${escapeHtml(formatDate(item.eventDate))}</dd></div>
          <div><dt>Campus location</dt><dd>${escapeHtml(locationLabel(item.location))}</dd></div>
          <div><dt>Category</dt><dd>${escapeHtml(categoryLabel(item.category))}</dd></div>
          <div><dt>Status</dt><dd>${escapeHtml(STATUS_LABELS[item.status] || item.status)}</dd></div>
        </dl>

        <h2 style="font-size: 1.1rem; margin-bottom: 10px">Description</h2>
        <p class="prose">${escapeHtml(item.description)}</p>

        <section id="matchesSection" style="margin-top: 32px">
          <div class="section-head" style="margin-bottom: 12px">
            <div>
              <h2 style="font-size: 1.1rem; margin-bottom: 2px">Possible matches</h2>
              <p class="hint" style="margin: 0">Scored on shared keywords, category, location and date.</p>
            </div>
          </div>
          ${
            matches && matches.length
              ? matches
                  .map(
                    (match) => `
              <div class="match-row">
                <div class="match-thumb">${
                  match.item.image
                    ? `<img src="${escapeHtml(match.item.image)}" alt="" />`
                    : escapeHtml(match.item.title[0] || '?')
                }</div>
                <div class="match-body">
                  <h4><a href="/item.html?id=${encodeURIComponent(match.item._id)}">${escapeHtml(match.item.title)}</a></h4>
                  <p class="hint" style="margin: 0">
                    ${escapeHtml(categoryLabel(match.item.category))} ·
                    ${escapeHtml(locationLabel(match.item.location))} ·
                    ${escapeHtml(formatDate(match.item.eventDate))}
                  </p>
                </div>
                <span class="score-pill">${match.score}% match</span>
              </div>`
                  )
                  .join('')
              : `<div class="state" style="padding: 28px">
                   <p class="muted text-small" style="margin: 0">
                     No ${item.type === 'lost' ? 'found' : 'lost'} report looks like this one yet. You will be alerted if one appears.
                   </p>
                 </div>`
          }
        </section>
      </div>

      <!-- ------------------------------------------------------- sidebar -->
      <aside>
        <div class="card side-card">
          <h3 style="margin-bottom: 12px">${
            isOwner ? 'Your report' : item.type === 'lost' ? 'Found this item?' : 'Is this yours?'
          }</h3>

          <div class="reporter-chip">
            <span class="avatar" aria-hidden="true">${escapeHtml(
              (item.reporter?.name || 'C U').slice(0, 1).toUpperCase()
            )}</span>
            <div>
              <div style="font-weight: 600; font-size: 0.9rem">${escapeHtml(
                item.reporter?.name || 'Campus member'
              )}</div>
              <div class="hint">Reported ${escapeHtml(relativeTime(item.createdAt))}</div>
            </div>
          </div>

          <div style="border-top: 1px solid var(--line); margin: 14px 0"></div>

          ${renderActions({ item, isOwner, canClaim, signedIn, myClaim, claimCount })}

          <div class="demo-hint" style="background: var(--surface-2); border-color: var(--line); color: var(--ink-2)">
            <strong style="color: var(--ink)">Safe handover</strong><br />
            Meet at the library lobby, canteen or security desk. Never pay a return fee and never
            share your room number.
          </div>
        </div>
      </aside>
    </div>`;

  wireActions({ item, isOwner, canClaim, signedIn, myClaim });
}

function renderActions({ item, isOwner, canClaim, signedIn, myClaim, claimCount }) {
  if (isOwner) {
    return `
      <p class="hint" style="margin-bottom: 12px">
        ${claimCount ? `${claimCount} claim${claimCount === 1 ? '' : 's'} received on this report.` : 'No claims yet.'}
      </p>
      <div class="stack">
        <a class="btn btn-primary btn-block" href="/dashboard.html#claims">Review claims</a>
        ${
          item.status !== 'recovered'
            ? `<button class="btn btn-success btn-block" type="button" id="markRecovered">Mark as returned</button>`
            : ''
        }
        <a class="btn btn-outline btn-block" href="/report.html?id=${encodeURIComponent(item._id)}">Edit report</a>
        <button class="btn btn-danger btn-block" type="button" id="deleteItem">Delete report</button>
      </div>`;
  }

  if (myClaim) {
    const label =
      myClaim.status === 'approved'
        ? 'Your claim was approved — arrange the handover.'
        : myClaim.status === 'rejected'
        ? 'Your claim was declined.'
        : myClaim.status === 'withdrawn'
        ? 'You withdrew your claim.'
        : 'Your claim is waiting for the reporter.';
    return `
      <p class="text-small" style="margin-bottom: 10px">${escapeHtml(label)}</p>
      ${statusBadge(myClaim.status === 'pending' ? 'claimed' : 'active')}
      <a class="btn btn-outline btn-block" style="margin-top: 14px" href="/dashboard.html#my-claims">Track this claim</a>`;
  }

  if (!signedIn) {
    return `
      <a class="btn btn-primary btn-block" href="/login.html?next=${encodeURIComponent(
        `/item.html?id=${item._id}`
      )}">Sign in to claim</a>
      <p class="hint" style="margin-top: 10px">A campus account keeps claims traceable for everyone.</p>`;
  }

  if (!canClaim) {
    return `<p class="hint" style="margin: 0">This report is closed and no longer accepts claims.</p>`;
  }

  return `<button class="btn btn-primary btn-block" type="button" id="claimBtn">${
    item.type === 'lost' ? 'I found this item' : 'This is mine — claim it'
  }</button>`;
}

/* ----------------------------------------------------------------- actions */
function wireActions({ item, isOwner, canClaim, signedIn }) {
  const claimBtn = qs('#claimBtn');
  if (claimBtn) claimBtn.addEventListener('click', () => openClaimModal(item));

  const markRecovered = qs('#markRecovered');
  if (markRecovered) {
    markRecovered.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Mark this report as returned?',
        message: 'Pending claims will be declined and the listing will leave the public results.',
        confirmLabel: 'Yes, mark returned',
      });
      if (!ok) return;
      setBusy(markRecovered, true, 'Updating…');
      try {
        await api.setStatus(item._id, 'recovered');
        toast({ type: 'success', title: 'Marked as returned', message: 'Nice one — that is the loop closed.' });
        load();
      } catch (error) {
        setBusy(markRecovered, false);
        toast({ type: 'error', title: 'Could not update', message: error.message });
      }
    });
  }

  const deleteBtn = qs('#deleteItem');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete this report?',
        message: 'The listing, its claims and its notifications are removed. This cannot be undone.',
        confirmLabel: 'Delete permanently',
        danger: true,
      });
      if (!ok) return;
      setBusy(deleteBtn, true, 'Deleting…');
      try {
        await api.deleteItem(item._id);
        toast({ type: 'success', title: 'Report deleted' });
        window.location.assign('/dashboard.html#reports');
      } catch (error) {
        setBusy(deleteBtn, false);
        toast({ type: 'error', title: 'Could not delete', message: error.message });
      }
    });
  }
}

/* ------------------------------------------------------------- claim modal */
function openClaimModal(item) {
  const body = `
    <p class="text-small muted" style="margin-top: 0">
      The reporter sees your name and message. Your proof detail is only visible to them and to
      moderators.
    </p>
    <form id="claimForm" novalidate>
      <div class="field">
        <label for="message">Why is this your item? <span class="req" aria-hidden="true">*</span></label>
        <textarea class="textarea" id="message" name="message" maxlength="600"
          placeholder="Describe the item and when you lost it — enough detail that the reporter recognises you as the owner."></textarea>
        <span class="error-text" data-error-for="message"></span>
      </div>
      <div class="field" style="margin-bottom: 0">
        <label for="proof">Private proof <span class="hint">(optional)</span></label>
        <input class="input" id="proof" name="proof" maxlength="300"
               placeholder="Serial number, engraving, what is inside the bag…" />
        <span class="error-text" data-error-for="proof"></span>
      </div>
    </form>`;

  const modal = openModal({
    title: item.type === 'lost' ? 'Tell the finder about the item' : 'Send a claim request',
    body,
    footer: `
      <button class="btn btn-outline" type="button" data-cancel>Cancel</button>
      <button class="btn btn-primary" type="button" data-send>Send claim</button>`,
  });

  const form = qs('#claimForm', modal.body);
  const sendBtn = modal.footer.querySelector('[data-send]');

  modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

  sendBtn.addEventListener('click', async () => {
    const message = qs('#message', form).value.trim();
    const proof = qs('#proof', form).value.trim();

    if (message.length < 20) {
      showFieldErrors(form, { fieldErrors: () => ({ message: 'Write at least 20 characters.' }) });
      return;
    }

    setBusy(sendBtn, true, 'Sending…');
    try {
      const { message: apiMessage } = await api.createClaim(item._id, { message, proof });
      modal.close();
      toast({ type: 'success', title: 'Claim sent', message: apiMessage });
      load();
    } catch (error) {
      setBusy(sendBtn, false);
      const fields = error.fieldErrors ? error.fieldErrors() : {};
      if (Object.keys(fields).length) showFieldErrors(form, error);
      else toast({ type: 'error', title: 'Could not send the claim', message: error.message });
    }
  });
}
