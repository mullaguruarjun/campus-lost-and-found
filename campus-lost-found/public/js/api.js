/**
 * api.js — the only file that knows how to talk to the backend.
 * Token storage, one fetch wrapper, one error shape. Everything else in the
 * frontend imports from here.
 */

const TOKEN_KEY = 'clf.token';
const USER_KEY = 'clf.user';

export class ApiError extends Error {
  constructor({ code = 'ERROR', message = 'Something went wrong.', details = [], status = 0 }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }

  /** Turns [{field, message}] into { field: message } for inline form errors. */
  fieldErrors() {
    return this.details.reduce((acc, entry) => {
      if (entry && entry.field) acc[entry.field] = entry.message;
      return acc;
    }, {});
  }
}

/* ------------------------------------------------------------------ session */
export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },
  get user() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (error) {
      return null;
    }
  },
  get isSignedIn() {
    return Boolean(localStorage.getItem(TOKEN_KEY));
  },
  save({ token, user }) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    window.dispatchEvent(new CustomEvent('clf:session'));
  },
  updateUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    window.dispatchEvent(new CustomEvent('clf:session'));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new CustomEvent('clf:session'));
  },
};

/* ------------------------------------------------------------------ request */
export async function request(path, { method = 'GET', body, form = false, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  const token = session.token;

  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (form) {
    payload = body; // FormData: the browser sets the multipart boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payload });
  } catch (error) {
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
      status: 0,
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    // A stale or expired token should not trap the user on a broken page.
    if (response.status === 401 && token) session.clear();

    throw new ApiError({
      code: data?.error?.code || 'HTTP_ERROR',
      message: data?.error?.message || `Request failed (${response.status}).`,
      details: data?.error?.details || [],
      status: response.status,
    });
  }

  return data;
}

/* --------------------------------------------------------------- endpoints */
const qs = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const string = search.toString();
  return string ? `?${string}` : '';
};

export const api = {
  /* auth */
  register: (body) => request('/auth/register', { method: 'POST', body, auth: false }),
  login: (body) => request('/auth/login', { method: 'POST', body, auth: false }),
  me: () => request('/auth/me'),
  updateMe: (body) => request('/auth/me', { method: 'PATCH', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  /* items */
  meta: () => request('/items/meta', { auth: false }),
  listItems: (params) => request(`/items${qs(params)}`, { auth: false }),
  getItem: (id) => request(`/items/${id}`),
  myItems: () => request('/items/user/mine'),
  createItem: (formData) => request('/items', { method: 'POST', body: formData, form: true }),
  updateItem: (id, body) => request(`/items/${id}`, { method: 'PATCH', body }),
  setStatus: (id, status) => request(`/items/${id}/status`, { method: 'PATCH', body: { status } }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),

  /* claims */
  createClaim: (itemId, body) => request(`/items/${itemId}/claims`, { method: 'POST', body }),
  myClaims: () => request('/claims/mine'),
  receivedClaims: () => request('/claims/received'),
  getClaim: (id) => request(`/claims/${id}`),
  decideClaim: (id, action, note = '') => request(`/claims/${id}`, { method: 'PATCH', body: { action, note } }),
  withdrawClaim: (id) => request(`/claims/${id}`, { method: 'DELETE' }),

  /* notifications */
  notifications: (limit = 20) => request(`/notifications?limit=${limit}`),
  markRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request('/notifications/read-all', { method: 'PATCH' }),

  /* admin */
  adminStats: () => request('/admin/stats'),
  adminItems: (params) => request(`/admin/items${qs(params)}`),
  moderateItem: (id, status, reason) => request(`/admin/items/${id}`, { method: 'PATCH', body: { status, reason } }),
  adminDeleteItem: (id) => request(`/admin/items/${id}`, { method: 'DELETE' }),
  adminClaims: (params) => request(`/admin/claims${qs(params)}`),
  adminUsers: () => request('/admin/users'),
  setUserRole: (id, role) => request(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),

  /* health */
  health: () => request('/health', { auth: false }),
};
