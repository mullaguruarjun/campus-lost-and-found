/**
 * admin.js — moderation console.
 * Stat cards and bar charts come from /api/admin/stats (MongoDB aggregation);
 * the three tables are the report queue, claim queue and account list.
 */
import { api } from './api.js';
import { mountChrome, requireAdmin } from './common.js';
import {
  categoryLabel,
  confirmDialog,
  debounce,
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
  STATUS_LABELS,
  toast,
  typeBadge,
} from './ui.js';

mountChrome();
if (!requireAdmin()) throw new Error('redirecting');

const el = {
  items: qs('#itemsTable'),
  claims: qs('#claimsTable'),
  users: qs('#usersTable'),
  status: qs('#adminStatus'),
  search: qs('#adminSearch'),
  itemsCount: qs('#adminItemsCount'),
};

const filters = { status: 'all', q: '' };

/* -------------------------------------------------------------------- tabs */
const TABS = ['items', 'claims', 'users'];
function showTab(name) {
  const target = TABS.includes(name) ? name : 'items';
  qsa('.tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.tab === target)));
  TABS.forEach((tabName) => {
    qs(`#panel-${tabName}`).hidden = tabName !== target;
  });
  window.history.replaceState(null, '', `#${target}`);
}

qsa('.tab').forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));

/* ------------------------------------------------------------------- stats */
function barList(container, rows, { label = (row) => row.label, value = (row) => row.count } = {}) {
  if (!rows.length) {
    container.innerHTML = '<p class="hint" style="margin:0">No data yet.</p>';
    return;
  }
  const max = Math.max(...rows.map(value), 1);
  container.innerHTML = rows
    .map(
      (row) => `
      <div class="bar-row">
        <span title="${escapeHtml(label(row))}">${escapeHtml(label(row))}</span>
        <div class="bar-track"><div class="bar-fill" style="width: ${Math.round((value(row) / max) * 100)}%"></div></div>
        <span class="bar-value">${value(row)}</span>
      </div>`
    )
    .join('');
}

async function loadStats() {
  try {
    const { data } = await api.adminStats();
    qs('#statItems').textContent = data.totals.items;
    qs('#statUsers').textContent = data.totals.users;
    qs('#statClaims').textContent = data.totals.claims;
    qs('#statRate').textContent = `${data.totals.recoveryRate}%`;
    qs('#statRateFoot').textContent = `${data.totals.recovered} of ${data.totals.items} listings returned`;

    const active = data.byStatus.find((row) => row.status === 'active');
    qs('#statItemsFoot').textContent = active ? `${active.count} active right now` : 'all statuses';

    barList(qs('#categoryBars'), data.byCategory);
    barList(qs('#locationBars'), data.byLocation);
    barList(qs('#statusBars'), data.byStatus, {
      label: (row) => STATUS_LABELS[row.status] || row.status,
    });
  } catch (error) {
    toast({ type: 'error', title: 'Statistics could not load', message: error.message });
  }
}

/* ------------------------------------------------------------------- items */
async function loadItems() {
  el.items.innerHTML = '<div class="progress-line" style="margin: 12px 0"></div>';
  try {
    const { data } = await api.adminItems({ status: filters.status, q: filters.q, limit: 50 });
    el.itemsCount.textContent = `${data.pagination.total} report${data.pagination.total === 1 ? '' : 's'}`;
    qs('#countItems').textContent = data.pagination.total;

    if (!data.items.length) {
      el.items.innerHTML = emptyState({ icon: '📭', title: 'No reports match this filter' });
      return;
    }

    el.items.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Report</th><th>Type</th><th>Status</th><th>Reporter</th><th>Reported</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${data.items
              .map(
                (item) => `
              <tr>
                <td>
                  <strong><a href="/item.html?id=${encodeURIComponent(item._id)}">${escapeHtml(item.title)}</a></strong>
                  <div class="hint">${escapeHtml(categoryLabel(item.category))} · ${escapeHtml(locationLabel(item.location))}</div>
                </td>
                <td>${typeBadge(item.type)}</td>
                <td>${statusBadge(item.status)}</td>
                <td>
                  ${escapeHtml(item.reporter?.name || '—')}
                  <div class="hint">${escapeHtml(item.reporter?.email || '')}</div>
                </td>
                <td>${escapeHtml(formatDate(item.createdAt))}</td>
                <td>
                  <div class="row" style="gap: 6px; flex-wrap: nowrap">
                    <button class="btn btn-sm btn-success" type="button"
                            data-moderate="${item._id}" data-status="active">Approve</button>
                    <button class="btn btn-sm btn-outline" type="button"
                            data-moderate="${item._id}" data-status="rejected">Hide</button>
                    <button class="btn btn-sm btn-danger" type="button" data-remove="${item._id}">Delete</button>
                  </div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;

    wireItemActions(data.items);
  } catch (error) {
    el.items.innerHTML = errorState({ title: 'Reports could not load', message: error.message });
    const retry = qs('#retryBtn');
    if (retry) retry.addEventListener('click', loadItems);
  }
}

function wireItemActions(items) {
  qsa('[data-moderate]', el.items).forEach((button) => {
    button.addEventListener('click', () => {
      const item = items.find((entry) => entry._id === button.dataset.moderate);
      moderate(item, button.dataset.status, button);
    });
  });

  qsa('[data-remove]', el.items).forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete this report?',
        message: 'The listing, its claims and notifications are removed permanently.',
        confirmLabel: 'Delete permanently',
        danger: true,
      });
      if (!ok) return;
      setBusy(button, true, 'Deleting…');
      try {
        await api.adminDeleteItem(button.dataset.remove);
        toast({ type: 'success', title: 'Report deleted' });
        loadAll();
      } catch (error) {
        setBusy(button, false);
        toast({ type: 'error', title: 'Could not delete', message: error.message });
      }
    });
  });
}

function moderate(item, status, trigger) {
  const modal = openModal({
    title: status === 'rejected' ? 'Hide this report' : 'Approve this report',
    body: `
      <p class="text-small muted" style="margin-top: 0">
        <strong>${escapeHtml(item?.title || '')}</strong><br />
        The reporter receives a notification with your reason, which is also kept for the audit trail.
      </p>
      <div class="field" style="margin-bottom: 0">
        <label for="reason">Reason <span class="hint">(${status === 'rejected' ? 'recommended' : 'optional'})</span></label>
        <textarea class="textarea" id="reason" maxlength="300" style="min-height: 84px"
          placeholder="${status === 'rejected' ? 'Duplicate listing, private contact details, prohibited item…' : 'Looks good.'}"></textarea>
      </div>`,
    footer: `
      <button class="btn btn-outline" type="button" data-cancel>Cancel</button>
      <button class="btn ${status === 'rejected' ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm>
        ${status === 'rejected' ? 'Hide report' : 'Approve report'}
      </button>`,
  });

  modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);
  const confirmBtn = modal.footer.querySelector('[data-confirm]');

  confirmBtn.addEventListener('click', async () => {
    setBusy(confirmBtn, true, 'Saving…');
    try {
      const reason = qs('#reason', modal.body).value.trim();
      const { message } = await api.moderateItem(item._id, status, reason);
      modal.close();
      toast({ type: 'success', title: message });
      loadAll();
    } catch (error) {
      setBusy(confirmBtn, false);
      toast({ type: 'error', title: 'Could not moderate', message: error.message });
    }
  });
}

/* ------------------------------------------------------------------ claims */
async function loadClaims() {
  try {
    const { data } = await api.adminClaims({ status: 'all' });
    qs('#countClaimsTab').textContent = data.claims.length;

    if (!data.claims.length) {
      el.claims.innerHTML = emptyState({ icon: '📭', title: 'No claims filed yet' });
      return;
    }

    el.claims.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Claim</th><th>Listing</th><th>Claimant</th><th>Status</th><th>Filed</th></tr>
          </thead>
          <tbody>
            ${data.claims
              .map(
                (claim) => `
              <tr>
                <td style="max-width: 380px">
                  <span class="hint" style="display:block; white-space: normal">${escapeHtml(claim.message)}</span>
                </td>
                <td><a href="/item.html?id=${encodeURIComponent(claim.item?._id || '')}">${escapeHtml(
                  claim.item?.title || 'Listing removed'
                )}</a></td>
                <td>
                  ${escapeHtml(claim.claimant?.name || '—')}
                  <div class="hint">${escapeHtml(claim.claimant?.email || '')}</div>
                </td>
                <td>${statusBadge(
                  claim.status === 'pending' ? 'claimed' : claim.status === 'approved' ? 'recovered' : 'rejected'
                )}</td>
                <td>${escapeHtml(relativeTime(claim.createdAt))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
  } catch (error) {
    el.claims.innerHTML = errorState({ title: 'Claims could not load', message: error.message });
  }
}

/* ------------------------------------------------------------------- users */
async function loadUsers() {
  try {
    const { data } = await api.adminUsers();
    qs('#countUsersTab').textContent = data.users.length;

    el.users.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Roll number</th><th>Reports</th><th>Role</th><th>Joined</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${data.users
              .map(
                (user) => `
              <tr>
                <td><strong>${escapeHtml(user.name)}</strong></td>
                <td>${escapeHtml(user.email)}</td>
                <td>${escapeHtml(user.studentId || '—')}</td>
                <td>${user.reports}</td>
                <td><span class="badge badge-soft">${escapeHtml(user.role)}</span></td>
                <td>${escapeHtml(formatDate(user.createdAt))}</td>
                <td>
                  <button class="btn btn-sm btn-outline" type="button"
                          data-role="${user._id}" data-next="${user.role === 'admin' ? 'student' : 'admin'}">
                    Make ${user.role === 'admin' ? 'student' : 'admin'}
                  </button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;

    qsa('[data-role]', el.users).forEach((button) => {
      button.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: `Change role to ${button.dataset.next}?`,
          message: 'Admin accounts can moderate every listing and account on the portal.',
          confirmLabel: 'Change role',
        });
        if (!ok) return;
        setBusy(button, true, 'Saving…');
        try {
          const { message } = await api.setUserRole(button.dataset.role, button.dataset.next);
          toast({ type: 'success', title: message });
          loadUsers();
        } catch (error) {
          setBusy(button, false);
          toast({ type: 'error', title: 'Could not change the role', message: error.message });
        }
      });
    });
  } catch (error) {
    el.users.innerHTML = errorState({ title: 'Accounts could not load', message: error.message });
  }
}

/* -------------------------------------------------------------------- boot */
function loadAll() {
  loadStats();
  loadItems();
  loadClaims();
  loadUsers();
}

el.status.addEventListener('change', () => {
  filters.status = el.status.value;
  loadItems();
});

el.search.addEventListener(
  'input',
  debounce(() => {
    filters.q = el.search.value.trim();
    loadItems();
  }, 350)
);

qs('#refreshBtn').addEventListener('click', () => {
  toast({ type: 'info', title: 'Refreshing live data…' });
  loadAll();
});

const hash = window.location.hash.slice(1);
showTab(TABS.includes(hash) ? hash : 'items');
loadAll();
