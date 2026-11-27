/**
 * dashboard.js — four tabs, one round of parallel requests, real actions.
 *   My reports · Claims I sent · Claims received · Alerts
 */
import { api } from './api.js';
import { greeting, mountChrome, refreshBell, requireAuth, userName } from './common.js';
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
  qsa,
  relativeTime,
  setBusy,
  statusBadge,
  toast,
  typeBadge,
} from './ui.js';

mountChrome();
if (!requireAuth()) throw new Error('redirecting to sign in');

const el = {
  greeting: qs('#greeting'),
  reports: qs('#reportsPanel'),
  myClaims: qs('#myClaimsPanel'),
  claims: qs('#claimsPanel'),
  alerts: qs('#alertsPanel'),
  countReports: qs('#countReports'),
  countMyClaims: qs('#countMyClaims'),
  countClaims: qs('#countClaims'),
  countAlerts: qs('#countAlerts'),
  statOpen: qs('#statOpen'),
  statIncoming: qs('#statIncoming'),
  statRecovered: qs('#statRecovered'),
  statAlerts: qs('#statAlerts'),
};

const data = { items: [], counts: {}, incoming: [], mine: [], notifications: [], unread: 0 };

el.greeting.textContent = `${greeting()}, ${userName()}`;

/* -------------------------------------------------------------------- tabs */
const TABS = ['reports', 'my-claims', 'claims', 'alerts'];

function showTab(name) {
  const target = TABS.includes(name) ? name : 'reports';
  qsa('.tab').forEach((tab) => {
    const active = tab.dataset.tab === target;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  TABS.forEach((tabName) => {
    const panel = qs(`#panel-${tabName}`);
    if (panel) panel.hidden = tabName !== target;
  });
  if (window.location.hash.slice(1) !== target) {
    window.history.replaceState(null, '', `#${target}`);
  }
}

qsa('.tab').forEach((tab) => {
  tab.addEventListener('click', () => showTab(tab.dataset.tab));
  tab.addEventListener('keydown', (event) => {
    const index = TABS.indexOf(tab.dataset.tab);
    if (event.key === 'ArrowRight') showTab(TABS[(index + 1) % TABS.length]);
    if (event.key === 'ArrowLeft') showTab(TABS[(index - 1 + TABS.length) % TABS.length]);
  });
});

/* ------------------------------------------------------------------- load */
async function loadAll() {
  el.reports.innerHTML = '<div class="progress-line" style="margin: 12px 0"></div>';
  try {
    const [mine, sent, received, alerts] = await Promise.all([
      api.myItems(),
      api.myClaims(),
      api.receivedClaims(),
      api.notifications(20),
    ]);

    data.items = mine.data.items;
    data.counts = mine.data.counts;
    data.mine = sent.data.claims;
    data.incoming = received.data.claims;
    data.notifications = alerts.data.notifications;
    data.unread = alerts.data.unread;

    renderStats(mine.data);
    renderReports();
    renderMyClaims();
    renderClaims();
    renderAlerts();
    refreshBell();
  } catch (error) {
    el.reports.innerHTML = errorState({ title: 'Your dashboard could not load', message: error.message });
    const retry = qs('#retryBtn');
    if (retry) retry.addEventListener('click', loadAll);
  }
}

function renderStats(payload) {
  el.statOpen.textContent = payload.counts.active + payload.counts.claimed;
  el.statIncoming.textContent = payload.incomingClaims;
  el.statRecovered.textContent = payload.counts.recovered;
  el.statAlerts.textContent = data.unread;
  el.countReports.textContent = payload.counts.total;
  el.countMyClaims.textContent = data.mine.length;
  el.countClaims.textContent = data.incoming.length;
  el.countAlerts.textContent = data.unread;
}

/* -------------------------------------------------------------- my reports */
function renderReports() {
  if (!data.items.length) {
    el.reports.innerHTML = emptyState({
      icon: '📝',
      title: 'You have not reported anything yet',
      message: 'Report a lost item and every finder on campus can reach you.',
      action: `
        <div class="row" style="justify-content:center">
          <a class="btn btn-primary" href="/report.html?type=lost">Report a lost item</a>
          <a class="btn btn-outline" href="/report.html?type=found">Report a found item</a>
        </div>`,
    });
    return;
  }

  el.reports.innerHTML = `
    <div class="card card-flat" style="padding: 8px 24px">
      ${data.items
        .map(
          (item) => `
        <div class="list-row">
          <div class="row-main">
            <div class="row" style="gap: 8px; margin-bottom: 4px">
              ${typeBadge(item.type)}
              ${statusBadge(item.status)}
              <span class="hint">${escapeHtml(relativeTime(item.createdAt))}</span>
            </div>
            <h4><a href="/item.html?id=${encodeURIComponent(item._id)}">${escapeHtml(item.title)}</a></h4>
            <p class="hint" style="margin: 0">
              ${escapeHtml(categoryLabel(item.category))} ·
              ${escapeHtml(locationLabel(item.location))} ·
              ${escapeHtml(formatDate(item.eventDate))}
            </p>
          </div>
          <div class="row-actions">
            <a class="btn btn-ghost btn-sm" href="/item.html?id=${encodeURIComponent(item._id)}">View</a>
            ${
              item.status !== 'recovered'
                ? `<button class="btn btn-sm btn-success" type="button" data-recover="${item._id}">Returned</button>`
                : ''
            }
            <a class="btn btn-sm btn-outline" href="/report.html?id=${encodeURIComponent(item._id)}">Edit</a>
            <button class="btn btn-sm btn-danger" type="button" data-delete="${item._id}">Delete</button>
          </div>
        </div>`
        )
        .join('')}
    </div>`;

  qsa('[data-recover]', el.reports).forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Mark as returned?',
        message: 'Pending claims will be declined and the listing leaves the public results.',
        confirmLabel: 'Mark returned',
      });
      if (!ok) return;
      setBusy(button, true, 'Saving…');
      try {
        await api.setStatus(button.dataset.recover, 'recovered');
        toast({ type: 'success', title: 'Marked as returned' });
        loadAll();
      } catch (error) {
        setBusy(button, false);
        toast({ type: 'error', title: 'Could not update', message: error.message });
      }
    });
  });

  qsa('[data-delete]', el.reports).forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete this report?',
        message: 'The listing, its claims and notifications are removed permanently.',
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
      setBusy(button, true, 'Deleting…');
      try {
        await api.deleteItem(button.dataset.delete);
        toast({ type: 'success', title: 'Report deleted' });
        loadAll();
      } catch (error) {
        setBusy(button, false);
        toast({ type: 'error', title: 'Could not delete', message: error.message });
      }
    });
  });
}

/* ------------------------------------------------------------ claims I sent */
function renderMyClaims() {
  if (!data.mine.length) {
    el.myClaims.innerHTML = emptyState({
      icon: '📨',
      title: 'No claims sent yet',
      message: 'Found a listing that looks like yours? Open it and send a claim with a private proof detail.',
      action: '<a class="btn btn-primary" href="/">Browse listings</a>',
    });
    return;
  }

  const badgeFor = (status) => statusBadge(status === 'pending' ? 'claimed' : status === 'approved' ? 'recovered' : 'rejected');

  el.myClaims.innerHTML = `
    <div class="card card-flat" style="padding: 8px 24px">
      ${data.mine
        .map(
          (claim) => `
        <div class="list-row">
          <div class="row-main">
            <div class="row" style="gap: 8px; margin-bottom: 4px">
              ${badgeFor(claim.status)}
              <span class="hint">${escapeHtml(relativeTime(claim.createdAt))}</span>
            </div>
            <h4><a href="/item.html?id=${encodeURIComponent(claim.item?._id || '')}">${escapeHtml(
            claim.item?.title || 'Listing removed'
          )}</a></h4>
            <p class="hint" style="margin: 0; max-width: 70ch">${escapeHtml(claim.message)}</p>
            ${claim.decisionNote ? `<p class="hint" style="margin: 4px 0 0">Reporter note: ${escapeHtml(claim.decisionNote)}</p>` : ''}
          </div>
          <div class="row-actions">
            ${
              claim.status === 'pending'
                ? `<button class="btn btn-sm btn-outline" type="button" data-withdraw="${claim._id}">Withdraw</button>`
                : ''
            }
          </div>
        </div>`
        )
        .join('')}
    </div>`;

  qsa('[data-withdraw]', el.myClaims).forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Withdraw this claim?',
        message: 'The reporter will no longer see it. You can send a new claim later.',
        confirmLabel: 'Withdraw',
      });
      if (!ok) return;
      setBusy(button, true, 'Withdrawing…');
      try {
        await api.withdrawClaim(button.dataset.withdraw);
        toast({ type: 'success', title: 'Claim withdrawn' });
        loadAll();
      } catch (error) {
        setBusy(button, false);
        toast({ type: 'error', title: 'Could not withdraw', message: error.message });
      }
    });
  });
}

/* -------------------------------------------------------- claims received */
function renderClaims() {
  if (!data.incoming.length) {
    el.claims.innerHTML = emptyState({
      icon: '🔔',
      title: 'No claims on your reports',
      message: 'When someone claims an item you reported, it appears here for your decision.',
    });
    return;
  }

  el.claims.innerHTML = `
    <div class="card card-flat" style="padding: 8px 24px">
      ${data.incoming
        .map(
          (claim) => `
        <div class="list-row">
          <div class="row-main">
            <div class="row" style="gap: 8px; margin-bottom: 4px">
              ${statusBadge(claim.status === 'pending' ? 'claimed' : claim.status === 'approved' ? 'recovered' : 'rejected')}
              <span class="hint">${escapeHtml(relativeTime(claim.createdAt))}</span>
            </div>
            <h4>${escapeHtml(claim.claimant?.name || 'A student')} · <a href="/item.html?id=${encodeURIComponent(
            claim.item?._id || ''
          )}">${escapeHtml(claim.item?.title || 'Listing')}</a></h4>
            <p class="hint" style="margin: 0; max-width: 70ch">${escapeHtml(claim.message)}</p>
          </div>
          <div class="row-actions">
            ${
              claim.status === 'pending'
                ? `<button class="btn btn-sm btn-success" type="button" data-approve="${claim._id}">Approve</button>
                   <button class="btn btn-sm btn-danger" type="button" data-reject="${claim._id}">Decline</button>`
                : ''
            }
          </div>
        </div>`
        )
        .join('')}
    </div>`;

  qsa('[data-approve]', el.claims).forEach((button) => {
    button.addEventListener('click', () => decide(button.dataset.approve, 'approve', button));
  });
  qsa('[data-reject]', el.claims).forEach((button) => {
    button.addEventListener('click', () => decide(button.dataset.reject, 'reject', button));
  });
}

function decide(claimId, action, trigger) {
  const modal = openModal({
    title: action === 'approve' ? 'Approve this claim' : 'Decline this claim',
    body: `
      <p class="text-small muted" style="margin-top: 0">
        ${
          action === 'approve'
            ? 'The claimant is notified and can arrange a handover. Every other pending claim on this item is declined.'
            : 'The claimant is notified. Adding a short reason keeps things fair.'
        }
      </p>
      <div class="field" style="margin-bottom: 0">
        <label for="note">Note to the claimant <span class="hint">(optional)</span></label>
        <textarea class="textarea" id="note" maxlength="300" style="min-height: 84px"
          placeholder="${action === 'approve' ? 'Where and when should you meet?' : 'Why is this not a match?'}"></textarea>
        <span class="error-text" data-error-for="note"></span>
      </div>`,
    footer: `
      <button class="btn btn-outline" type="button" data-cancel>Cancel</button>
      <button class="btn ${action === 'approve' ? 'btn-primary' : 'btn-danger'}" type="button" data-confirm>
        ${action === 'approve' ? 'Approve claim' : 'Decline claim'}
      </button>`,
  });

  modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);
  const confirmBtn = modal.footer.querySelector('[data-confirm]');

  confirmBtn.addEventListener('click', async () => {
    setBusy(confirmBtn, true, 'Saving…');
    try {
      const note = qs('#note', modal.body).value.trim();
      const { message } = await api.decideClaim(claimId, action, note);
      modal.close();
      toast({ type: 'success', title: message });
      loadAll();
    } catch (error) {
      setBusy(confirmBtn, false);
      toast({ type: 'error', title: 'Could not save the decision', message: error.message });
    }
  });
}

/* ------------------------------------------------------------------ alerts */
function renderAlerts() {
  if (!data.notifications.length) {
    el.alerts.innerHTML = emptyState({
      icon: '🔕',
      title: 'No alerts yet',
      message: 'Match alerts, claim requests and decisions all land here.',
    });
    return;
  }

  el.alerts.innerHTML = `
    <div class="row-between" style="margin-bottom: 12px">
      <p class="muted text-small" style="margin: 0">${data.unread} unread</p>
      <button class="btn btn-outline btn-sm" type="button" id="markAllRead" ${data.unread ? '' : 'disabled'}>
        Mark all as read
      </button>
    </div>
    <div class="card card-flat" style="padding: 8px 20px">
      ${data.notifications
        .map(
          (alert) => `
        <div class="alert-row ${alert.read ? 'is-read' : 'is-unread'}">
          <span class="alert-dot" aria-hidden="true"></span>
          <div style="flex: 1; min-width: 0">
            <div class="row" style="gap: 8px; margin-bottom: 2px">
              <strong style="font-size: 0.92rem">${escapeHtml(alert.title)}</strong>
              <span class="hint">${escapeHtml(relativeTime(alert.createdAt))}</span>
            </div>
            <p class="hint" style="margin: 0">${escapeHtml(alert.message)}</p>
            <div class="row" style="gap: 8px; margin-top: 6px">
              ${alert.item?._id ? `<a class="btn btn-ghost btn-sm" href="/item.html?id=${encodeURIComponent(alert.item._id)}">Open listing</a>` : ''}
              ${alert.read ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-read="${alert._id}">Mark read</button>`}
            </div>
          </div>
        </div>`
        )
        .join('')}
    </div>`;

  const markAll = qs('#markAllRead');
  if (markAll) {
    markAll.addEventListener('click', async () => {
      setBusy(markAll, true, 'Updating…');
      try {
        await api.markAllRead();
        toast({ type: 'success', title: 'All alerts marked as read' });
        loadAll();
      } catch (error) {
        setBusy(markAll, false);
        toast({ type: 'error', title: 'Could not update', message: error.message });
      }
    });
  }

  qsa('[data-read]', el.alerts).forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await api.markRead(button.dataset.read);
        loadAll();
      } catch (error) {
        toast({ type: 'error', title: 'Could not update', message: error.message });
      }
    });
  });
}

/* ------------------------------------------------------------------- boot */
const hash = window.location.hash.slice(1);
showTab(TABS.includes(hash) ? hash : 'reports');

if (new URLSearchParams(window.location.search).get('denied') === 'admin') {
  toast({ type: 'error', title: 'Admin console is restricted', message: 'Your account does not have moderator access.' });
}

window.addEventListener('hashchange', () => showTab(window.location.hash.slice(1)));
loadAll();
