/**
 * page.js — header/footer only pages (404).
 * It also reports the health endpoint in the console, which is the quickest way
 * to see whether the API and the database are up while demoing.
 */
import { api } from './api.js';
import { mountChrome } from './common.js';

mountChrome();

api
  .health()
  .then(({ data }) => console.info(`[portal] API ${data.status} · database ${data.db}`))
  .catch(() => console.warn('[portal] API unreachable'));
