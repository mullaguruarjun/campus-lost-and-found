/**
 * scripts/smoke-test.js — 12 assertions that need no database.
 *
 *   npm run test:smoke
 *
 * It boots the real Express app on an ephemeral port, fires real HTTP requests
 * and checks the contract (status codes, JSON shape, security headers, and that
 * the database-down path answers 503 instead of hanging).
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'smoke-test-secret';

const http = require('http');
const app = require('../src/app');

let passed = 0;
let failed = 0;
const results = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    results.push(`  PASS  ${name}`);
  } else {
    failed += 1;
    results.push(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function request(server, method, path, { body, headers = {} } = {}) {
  const { port } = server.address();
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch (error) {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    // 1. Health probe works without a database.
    const health = await request(server, 'GET', '/api/health');
    check('GET /api/health returns 200', health.status === 200, `got ${health.status}`);
    check('health body reports status ok', health.json?.data?.status === 'ok');

    // 2. Security headers from helmet.
    check(
      'helmet sets X-Content-Type-Options: nosniff',
      health.headers['x-content-type-options'] === 'nosniff'
    );
    check('every response carries X-Request-Id', Boolean(health.headers['x-request-id']));

    // 3. Static frontend is served.
    const home = await request(server, 'GET', '/');
    check('GET / serves the home page', home.status === 200 && /Campus Lost/i.test(home.body));

    // 4. Metadata endpoint (no database needed).
    const meta = await request(server, 'GET', '/api/items/meta');
    check(
      'GET /api/items/meta returns categories',
      meta.status === 200 && Array.isArray(meta.json?.data?.categories) && meta.json.data.categories.length >= 6
    );

    // 5. Unknown API route -> 404 with the standard error shape.
    const missing = await request(server, 'GET', '/api/does-not-exist');
    check(
      'unknown API route returns 404 NOT_FOUND',
      missing.status === 404 && missing.json?.error?.code === 'NOT_FOUND'
    );

    // 6. Validation runs before the database is touched.
    const badRegister = await request(server, 'POST', '/api/auth/register', {
      body: { name: 'A', email: 'not-an-email', password: '123' },
    });
    check(
      'invalid registration returns 400 with field details',
      badRegister.status === 400 &&
        badRegister.json?.error?.code === 'VALIDATION_ERROR' &&
        badRegister.json.error.details.length >= 3
    );

    // 7. Login validation.
    const badLogin = await request(server, 'POST', '/api/auth/login', { body: {} });
    check(
      'empty login returns 400',
      badLogin.status === 400 && badLogin.json?.error?.details.length === 2
    );

    // 8. Protected route without a token.
    const noToken = await request(server, 'GET', '/api/items/user/mine');
    check('protected route without a token returns 401', noToken.status === 401);

    // 9. Malformed id is rejected before any query.
    const badId = await request(server, 'GET', '/api/items/not-an-object-id');
    check('malformed item id returns 400 INVALID_ID path', badId.status === 400);

    // 10. Database-down path: 503, never a hang.
    const dbDown = await request(server, 'GET', '/api/items');
    check(
      'listing endpoint returns 503 when MongoDB is down',
      dbDown.status === 503 && dbDown.json?.error?.code === 'DB_UNAVAILABLE',
      `got ${dbDown.status}`
    );

    // 11. Admin routes are closed to anonymous callers.
    const adminAnon = await request(server, 'GET', '/api/admin/stats');
    check('admin route without a token returns 401', adminAnon.status === 401);

    // 12. A forged token is refused.
    const forged = await request(server, 'GET', '/api/auth/me', {
      headers: { Authorization: 'Bearer not.a.real.token' },
    });
    check('forged JWT returns 401 INVALID_TOKEN', forged.status === 401 && forged.json?.error?.code === 'INVALID_TOKEN');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('\n  Smoke test — Campus Lost & Found\n');
  console.log(results.join('\n'));
  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((error) => {
  console.error('[smoke] crashed:', error);
  process.exit(1);
});
