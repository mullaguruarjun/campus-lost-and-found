/**
 * auth-page.js — sign-in and sign-up in one module.
 * Client-side checks give instant feedback; the server validates everything again.
 */
import { api, session } from './api.js';
import { mountChrome } from './common.js';
import {
  clearFieldErrors,
  qs,
  qsa,
  setBusy,
  showFieldErrors,
  toast,
} from './ui.js';

mountChrome();

const nextUrl = () => {
  const next = new URLSearchParams(window.location.search).get('next');
  // Only allow same-origin paths.
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  return '/dashboard.html';
};

/* password visibility toggles */
qsa('[data-toggle-pw]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.togglePw);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
});

/* one-click demo credentials */
qsa('[data-fill]').forEach((button) => {
  button.addEventListener('click', () => {
    const student = button.dataset.fill === 'student';
    qs('#email').value = student
      ? 'arjun.mullaguru@saiuniversity.edu.in'
      : 'admin@saiuniversity.edu.in';
    qs('#password').value = student ? 'Student@123' : 'Admin@1234';
    qs('#submitBtn').focus();
  });
});

/* ---------------------------------------------------------------- sign in */
const loginForm = qs('#loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(loginForm);
    const formError = qs('#formError');
    formError.textContent = '';

    const email = qs('#email').value.trim();
    const password = qs('#password').value;

    if (!email) {
      showFieldErrors(loginForm, { fieldErrors: () => ({ email: 'Enter your campus email.' }) });
      return;
    }
    if (!password) {
      showFieldErrors(loginForm, { fieldErrors: () => ({ password: 'Enter your password.' }) });
      return;
    }

    const button = qs('#submitBtn');
    setBusy(button, true, 'Signing in…');

    try {
      const { data, message } = await api.login({ email, password });
      session.save(data);
      toast({ type: 'success', title: message || 'Signed in', message: `Welcome back, ${data.user.name}.` });
      window.location.assign(nextUrl());
    } catch (error) {
      setBusy(button, false);
      const fields = error.fieldErrors ? error.fieldErrors() : {};
      if (Object.keys(fields).length) {
        showFieldErrors(loginForm, error);
      } else {
        formError.textContent = error.message;
      }
      toast({ type: 'error', title: 'Could not sign in', message: error.message });
    }
  });
}

/* --------------------------------------------------------------- sign up */
const registerForm = qs('#registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(registerForm);
    const formError = qs('#formError');
    formError.textContent = '';

    const name = qs('#name').value.trim();
    const email = qs('#email').value.trim();
    const studentId = qs('#studentId').value.trim();
    const password = qs('#password').value;
    const confirmPassword = qs('#confirmPassword').value;
    const terms = qs('#terms').checked;

    const local = {};
    if (name.length < 2) local.name = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) local.email = 'Enter a valid email address.';
    if (password.length < 8) local.password = 'Use at least 8 characters.';
    if (password !== confirmPassword) local.confirmPassword = 'Passwords do not match.';
    if (!terms) local.terms = 'Please confirm the privacy rule.';

    if (Object.keys(local).length) {
      showFieldErrors(registerForm, { fieldErrors: () => local });
      return;
    }

    const button = qs('#submitBtn');
    setBusy(button, true, 'Creating account…');

    try {
      const { data, message } = await api.register({ name, email, password, studentId });
      session.save(data);
      toast({ type: 'success', title: message || 'Account created', message: 'Welcome to the portal.' });
      window.location.assign('/dashboard.html');
    } catch (error) {
      setBusy(button, false);
      const fields = error.fieldErrors ? error.fieldErrors() : {};
      if (Object.keys(fields).length) showFieldErrors(registerForm, error);
      else formError.textContent = error.message;
      toast({ type: 'error', title: 'Could not create the account', message: error.message });
    }
  });
}

/* Already signed in? Skip the form. */
if (session.isSignedIn && (loginForm || registerForm)) {
  toast({ type: 'info', title: 'You are already signed in', message: 'Taking you to your dashboard…' });
  setTimeout(() => window.location.assign('/dashboard.html'), 1200);
}
