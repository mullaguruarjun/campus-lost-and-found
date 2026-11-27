/**
 * common.js — chrome shared by all eight pages: header, navigation, session
 * state, notification badge, footer and the login guard.
 */
import { api, session } from './api.js';
import { escapeHtml, initials, qs, qsa } from './ui.js';

const HEADER = `
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">LF</span>
        <span class="brand-text">
          <strong>Campus Lost &amp; Found</strong>
          <small>Sai University</small>
        </span>
      </a>

      <button class="nav-toggle" id="navToggle" type="button"
              aria-expanded="false" aria-controls="primaryNav" aria-label="Toggle navigation">☰</button>

      <nav class="nav" id="primaryNav" aria-label="Primary">
        <a class="nav-link" href="/" data-nav="home">Browse</a>
        <a class="nav-link" href="/report.html" data-nav="report">Report an item</a>
        <a class="nav-link" href="/dashboard.html" data-nav="dashboard" data-auth-only hidden>My dashboard</a>
        <a class="nav-link" href="/admin.html" data-nav="admin" data-admin-only hidden>Admin</a>
        <a class="nav-link" href="/#how-it-works">How it works</a>

        <a class="btn btn-ghost" href="/login.html" data-guest-only>Sign in</a>
        <a class="btn btn-primary" href="/register.html" data-guest-only>Create account</a>

        <button class="bell" id="bellBtn" type="button" data-auth-only hidden
                aria-label="Notifications" title="Notifications">
          🔔<span class="bell-count" id="bellCount" hidden>0</span>
        </button>

        <div class="profile" data-auth-only hidden>
          <button class="profile-btn" id="profileBtn" type="button" aria-expanded="false" aria-haspopup="true">
            <span class="avatar" id="avatar">?</span>
            <span id="profileName">Account</span>
            <span aria-hidden="true">▾</span>
          </button>
          <div class="menu" id="profileMenu" role="menu">
            <a href="/dashboard.html" role="menuitem">My dashboard</a>
            <a href="/dashboard.html#reports" role="menuitem">My reports</a>
            <a href="/dashboard.html#alerts" role="menuitem">Alerts</a>
            <a href="/admin.html" role="menuitem" data-admin-only hidden>Moderation console</a>
            <div class="menu-sep"></div>
            <button type="button" id="logoutBtn" role="menuitem">Sign out</button>
          </div>
        </div>
      </nav>
    </div>
  </header>`;

const FOOTER = `
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand" href="/" style="margin-bottom:12px">
            <span class="brand-mark" aria-hidden="true">LF</span>
            <span class="brand-text">
              <strong>Campus Lost &amp; Found</strong>
              <small>Sai University</small>
            </span>
          </a>
          <p style="max-width:34ch;margin:0">
            One searchable, verified register for everything lost and found on campus.
            Built for the School of Computing and Data Science.
          </p>
        </div>
        <div>
          <h4>Use the portal</h4>
          <ul>
            <li><a href="/">Browse listings</a></li>
            <li><a href="/report.html">Report a lost item</a></li>
            <li><a href="/report.html?type=found">Report a found item</a></li>
            <li><a href="/dashboard.html">My dashboard</a></li>
          </ul>
        </div>
        <div>
          <h4>Safety</h4>
          <ul>
            <li><a href="/#safety">Handover guidance</a></li>
            <li><a href="/#how-it-works">How claims work</a></li>
            <li><a href="/#safety">Anti-scam reminders</a></li>
            <li><a href="/admin.html">Moderation console</a></li>
          </ul>
        </div>
        <div>
          <h4>Campus contact</h4>
          <ul>
            <li>Security desk · +91 44 0000 1234</li>
            <li>lostfound@saiuniversity.edu.in</li>
            <li>Administrative block, ground floor</li>
            <li>Mon–Sat, 9:00–18:00</li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© <span id="year">2026</span> Campus Lost &amp; Found Portal · Web Technology project</span>
        <span>Built with Express, MongoDB and plain ES modules</span>
      </div>
    </div>
  </footer>`;

/* ------------------------------------------------------------------- chrome */
export function mountChrome() {
  const headerHost = document.querySelector('[data-header]');
  if (headerHost) headerHost.innerHTML = HEADER;

  const footerHost = document.querySelector('[data-footer]');
  if (footerHost) footerHost.innerHTML = FOOTER;

  const year = qs('#year');
  if (year) year.textContent = new Date().getFullYear();

  wireNav();
  reflectSession();
  highlightActiveNav();

  window.addEventListener('clf:session', () => {
    reflectSession();
    highlightActiveNav();
  });

  // Cross-tab sign-in / sign-out.
  window.addEventListener('storage', (event) => {
    if (event.key === 'clf.token') reflectSession();
  });
}

function wireNav() {
  const toggle = qs('#navToggle');
  const nav = qs('#primaryNav');

  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '✕' : '☰';
    });
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '☰';
      }
    });
  }

  const profileBtn = qs('#profileBtn');
  const menu = qs('#profileMenu');
  if (profileBtn && menu) {
    profileBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const open = menu.classList.toggle('is-open');
      profileBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', (event) => {
      if (!menu.contains(event.target) && event.target !== profileBtn) {
        menu.classList.remove('is-open');
        profileBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  const bell = qs('#bellBtn');
  if (bell) {
    bell.addEventListener('click', () => {
      window.location.href = '/dashboard.html#alerts';
    });
  }

  const logoutBtn = qs('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await api.logout();
      } catch (error) {
        /* the token is dropped either way */
      }
      session.clear();
      window.location.href = '/';
    });
  }
}

export function reflectSession() {
  const signedIn = session.isSignedIn;
  const user = session.user;

  qsa('[data-auth-only]').forEach((el) => {
    el.hidden = !signedIn;
  });
  qsa('[data-guest-only]').forEach((el) => {
    el.hidden = signedIn;
  });
  qsa('[data-admin-only]').forEach((el) => {
    el.hidden = !(signedIn && user && user.role === 'admin');
  });

  const avatar = qs('#avatar');
  const name = qs('#profileName');
  const displayName = (user && user.name) || 'Account';
  if (avatar && signedIn) avatar.textContent = initials(displayName);
  if (name && signedIn) name.textContent = displayName.split(' ')[0];

  if (signedIn) refreshBell();
}

export async function refreshBell() {
  const count = qs('#bellCount');
  if (!count || !session.isSignedIn) return;
  try {
    const { data } = await api.notifications(1);
    const unread = data.unread || 0;
    count.textContent = unread > 9 ? '9+' : String(unread);
    count.hidden = unread === 0;
  } catch (error) {
    count.hidden = true;
  }
}

function highlightActiveNav() {
  const path = window.location.pathname.replace(/\/$/, '') || '/index.html';
  qsa('[data-nav]').forEach((link) => {
    const target = link.getAttribute('href').replace(/\/$/, '');
    const isHome = (target === '/' || target === '/index.html') && (path === '/' || path === '/index.html');
    const match = isHome || (target !== '/' && path.startsWith(target.replace('.html', '')));
    link.classList.toggle('is-active', Boolean(match));
    if (match) link.setAttribute('aria-current', 'page');
  });
}

/* -------------------------------------------------------------------- guards */
/** Sends the visitor to sign-in and brings them back afterwards. */
export function requireAuth() {
  if (session.isSignedIn) return true;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(`/login.html?next=${next}`);
  return false;
}

/** Admin console is closed to students, client-side and server-side. */
export function requireAdmin() {
  if (!session.isSignedIn) return requireAuth();
  if (session.user?.role !== 'admin') {
    window.location.replace('/dashboard.html?denied=admin');
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------- helpers */
export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function userName() {
  return session.user?.name || 'there';
}

/** Reads a query-string value. */
export function param(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export { escapeHtml };
