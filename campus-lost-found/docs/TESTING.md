# Testing record

Two layers:

* **Automated:** `npm run test:smoke` — 14 assertions, no database required.
* **Manual:** the 18 cases below, run in Postman and the browser. Fill in the *Result* column and
  paste screenshots into the report.

Prerequisites: `npm install`, `.env` configured, `npm run seed`, `npm run dev`.

---

## A. Automated smoke test (no database)

```
npm run test:smoke
```

| # | Assertion | Expected |
| --- | --- | --- |
| 1 | `GET /api/health` | 200, `data.status = ok` |
| 2 | Health body | reports `status: ok` even when the DB is down |
| 3 | Helmet headers | `X-Content-Type-Options: nosniff` |
| 4 | Request id | `X-Request-Id` on every response |
| 5 | `GET /` | 200 and the home page HTML |
| 6 | `GET /api/items/meta` | 200, ≥6 categories |
| 7 | `GET /api/does-not-exist` | 404 `NOT_FOUND` |
| 8 | Invalid registration | 400 `VALIDATION_ERROR`, ≥3 field details |
| 9 | Empty login | 400 with 2 field details |
| 10 | Protected route, no token | 401 |
| 11 | Malformed item id | 400 |
| 12 | `GET /api/items` with DB down | 503 `DB_UNAVAILABLE` (never a hang) |
| 13 | Admin route, anonymous | 401 |
| 14 | Forged JWT | 401 `INVALID_TOKEN` |

---

## B. Functional cases (Postman + browser)

| # | Case | Steps | Expected result | Result |
| --- | --- | --- | --- | --- |
| 1 | Register a new account | `POST /auth/register` with a fresh email | 201, user + token, password not in the response | |
| 2 | Duplicate email | Repeat case 1 | 409 `EMAIL_TAKEN` | |
| 3 | Password too short | `password: "123"` | 400, detail on `password` | |
| 4 | Login success | `POST /auth/login` with seeded student | 200, token | |
| 5 | Login wrong password | Same email, wrong password | 401 `INVALID_CREDENTIALS`, generic message | |
| 6 | Profile | `GET /auth/me` with the token | 200, no `password` field | |
| 7 | Browse listings | `GET /items` | 200, only `active`/`claimed`/`recovered`, pagination present | |
| 8 | Keyword search | `GET /items?q=charger` | Only listings containing the word | |
| 9 | Filters + sort | `?type=found&category=electronics&sort=date-desc` | Filtered, newest event date first | |
| 10 | Create a report | `POST /items` multipart with a JPEG | 201, reference in `message`, photo path in `item.image` | |
| 11 | Reject a bad image | Upload a `.txt` as `image` | 400, "Only JPEG, PNG or WebP images are allowed." | |
| 12 | Oversized image | Upload a 3 MB JPEG | 400 `FILE_TOO_LARGE` | |
| 13 | Ownership guard | Student B patches student A's item | 403 `FORBIDDEN` | |
| 14 | Claim an item | `POST /items/:id/claims` as another student | 201, item becomes `claimed`, reporter gets a notification | |
| 15 | Double claim | Repeat case 14 | 409 `ALREADY_CLAIMED` | |
| 16 | Approve a claim | Owner `PATCH /claims/:id` `{action:"approve"}` | 200, other pending claims rejected, claimant notified | |
| 17 | Mark returned | `PATCH /items/:id/status` `{status:"recovered"}` | 200, listing leaves public results | |
| 18 | Admin guard | Student calls `GET /admin/stats` | 403; admin gets 200 with aggregation data | |

---

## C. Browser checks

| Check | How | Expected |
| --- | --- | --- |
| Loading state | Throttle to "Slow 3G" and reload `/` | Skeleton cards, never a stuck spinner |
| Empty state | Search `zzzz` | "Nothing here yet" with a clear-filters action |
| Error state | Stop the server, then reload `/` | Error card with **Try again**; API failure is visible |
| Database down | Use a wrong `MONGO_URI` | `/api/health` shows `db: disconnected`, listings show a readable 503 message |
| Inline validation | Submit an empty report form | Field errors under each input, first invalid field focused |
| Live matching | Type "Dell charger" in the report form | Right-hand panel lists the matching found report |
| Responsive | 375 px, 768 px, 1440 px | No horizontal scroll, nav collapses to a menu at ≤768 px |
| Keyboard only | Tab through the home page | Visible focus ring on every control; tabs move with arrow keys in the dashboard |
| Session expiry | Delete the token in devtools, then click a dashboard action | Redirected to sign-in, no broken page |
| Image preview | Choose a photo in the report form | Preview appears, **Remove photo** clears it |

---

## D. Security spot checks

```bash
# 1. No operator injection
curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":{"$gt":""},"password":"x"}'        # -> 400 validation, never a login

# 2. Private fields never leak
curl -s http://localhost:5000/api/items | grep -i privateDetails   # -> no output

# 3. Rate limit
for i in $(seq 1 25); do curl -s -o /dev/null -w "%{http_code} " \
  -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"email":"a@b.co","password":"x"}'; done
# -> 400 … then 429 after 20 attempts
```
