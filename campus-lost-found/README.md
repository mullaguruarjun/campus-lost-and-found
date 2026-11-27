# Campus Lost &amp; Found Portal

A complete, working lost-and-found platform for a university campus: students report what they
lost or found, the portal matches the two sides, claims are verified privately, and moderators
close the loop. Built for the **Web Technology and Internet Programming** course, School of
Computing and Data Science, Sai University.

**Stack:** HTML5 · CSS3 · vanilla JavaScript (ES modules) · Node.js · Express · MongoDB (Mongoose) ·
JWT · bcrypt · Multer · Postman

No frontend framework, no bundler, no build step. `npm install`, `npm start`, done.

---

## 1. What it does

| Area | What is implemented |
| --- | --- |
| **Discovery** | Keyword search (debounced), type / category / location / sort filters, quick-category chips, URL-synced filter state, pagination, skeleton + empty + error states |
| **Reporting** | Validated lost/found form, category & campus-zone pickers, public description with live character counter, **private proof field** (never public), photo upload with preview (JPEG/PNG/WebP, 2 MB), contact preference, accuracy confirmation |
| **Matching** | Custom scoring engine compares every new report with opposite-type listings — keyword overlap, category, location and date proximity — then notifies both reporters |
| **Claims** | Protected claim request with private proof, owner approve/decline with a note, one-winner rule, withdraw, automatic status changes |
| **Dashboard** | Four tabs: my reports, claims I sent, claims received, alerts. Edit, mark returned, delete, approve, decline, withdraw, mark alerts read |
| **Moderation** | Live MongoDB aggregation statistics, bar charts, report queue with approve/hide/delete + reason, claim queue, account list with role switching |
| **Security** | JWT auth, bcrypt (cost 12), role guard, ownership checks on every mutation, rate-limited auth, helmet CSP, `$`/`.` key sanitisation, file-type & size limits, private field projection |
| **Accessibility** | Semantic landmarks, labelled inputs, `aria-pressed` chips, `aria-selected` tabs, `aria-live` results, visible focus rings, `prefers-reduced-motion`, skip links |

---

## 2. Run it locally

```bash
# 1. install (11 packages, no build step)
npm install

# 2. environment
cp .env.example .env      # then edit .env

# 3. demo data (12 listings, 5 accounts, 1 claim, 3 alerts)
npm run seed

# 4. start
npm run dev               # nodemon, http://localhost:5000
# or
npm start
```

`.env` needs two real values:

```ini
PORT=5000
MONGO_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/campus_lost_found
JWT_SECRET=<a long random string>
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> MongoDB Atlas: create a cluster, a database user, and add your current IP under
> **Network Access**. Local MongoDB works too: `mongodb://127.0.0.1:27017/campus_lost_found`.

### Demo accounts (created by `npm run seed`)

| Role | Email | Password |
| --- | --- | --- |
| Admin / moderator | `admin@saiuniversity.edu.in` | `Admin@1234` |
| Student | `arjun.mullaguru@saiuniversity.edu.in` | `Student@123` |
| Student | `priya.raman@saiuniversity.edu.in` | `Student@123` |
| Student | `rohit.verma@saiuniversity.edu.in` | `Student@123` |
| Student | `ananya.iyer@saiuniversity.edu.in` | `Student@123` |

### Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Production start |
| `npm run dev` | nodemon auto-restart |
| `npm run seed` | Insert demo data (skips if listings exist) |
| `npm run seed:reset` | Wipe items/claims/notifications, then reseed |
| `npm run test:smoke` | 14 assertions over the real app — **no database needed** |

---

## 3. Project structure

```
campus-lost-found/
├── server.js                  entry point: env → DB → listen
├── package.json               10 runtime + 1 dev dependency
├── .env.example               PORT, MONGO_URI, JWT_SECRET, CLIENT_ORIGIN
├── .gitignore                 node_modules, .env, uploaded photos
├── START_HERE.txt             five-minute setup walkthrough
│
├── src/                       ── SERVER ONLY ──
│   ├── app.js                 express assembly: helmet, cors, sanitize, routes, errors
│   ├── config/db.js           mongoose.connect with a 10 s selection timeout
│   ├── models/
│   │   ├── User.js            schema + bcrypt pre-save hook + comparePassword()
│   │   ├── Item.js            listing schema + CATEGORIES / LOCATIONS / STATUSES
│   │   ├── Claim.js           claim schema + unique {item, claimant} index
│   │   └── Notification.js    match / claim / decision / status alerts
│   ├── controllers/
│   │   ├── authController.js        register, login, me, updateMe, logout
│   │   ├── itemController.js        search/filter/sort/paginate, CRUD, status lifecycle
│   │   ├── claimController.js       submit, mine, received, decide, withdraw
│   │   ├── adminController.js       stats, queues, moderation, roles
│   │   └── notificationController.js list, mark read, mark all read
│   ├── routes/                auth · items · claims · notifications · admin · health
│   ├── middleware/
│   │   ├── auth.js            protect(), optionalAuth(), adminOnly()
│   │   ├── validate.js        register / login / item / claim / decision validators
│   │   ├── upload.js          multer disk storage, MIME allow-list, 2 MB cap
│   │   ├── sanitize.js        strips $ and . keys from body, query and params
│   │   ├── requireDb.js       503 with a readable message when MongoDB is down
│   │   └── errorHandler.js    notFound() + one JSON error shape
│   ├── utils/
│   │   ├── ApiError.js        class ApiError extends Error { statusCode, code, details }
│   │   ├── asyncHandler.js    wraps async handlers → next(err)
│   │   ├── token.js           signToken(user)
│   │   └── findMatches.js     the scoring engine (pure, unit-testable)
│   └── seed.js                12 listings, 5 accounts, 1 claim, 3 notifications
│
├── public/                    ── BROWSER ──
│   ├── index.html             hero, search, filters, grid, pagination, safety
│   ├── login.html  register.html
│   ├── report.html            create / edit + live match panel
│   ├── item.html              detail + claim modal + owner controls
│   ├── dashboard.html         4 tabs
│   ├── admin.html             stats, charts, 3 moderation tables
│   ├── 404.html
│   ├── css/styles.css         design tokens → layout → components → responsive
│   ├── js/
│   │   ├── api.js             token storage + fetch wrapper + error normalising
│   │   ├── ui.js              escapeHtml, dates, itemCard, toast, modal, states
│   │   ├── common.js          header/footer, session state, guards
│   │   ├── home.js            filters ⇄ URL ⇄ API, pagination
│   │   ├── auth-page.js       sign-in + sign-up
│   │   ├── report.js          FormData submit, edit mode, live matches
│   │   ├── item.js            detail render + claim flow
│   │   ├── dashboard.js       tabs, decisions, alerts
│   │   ├── admin.js           stat cards, bar charts, moderation
│   │   └── page.js            header-only pages
│   └── uploads/               user photos (git-ignored except .gitkeep)
│
├── postman/                   collection (30 requests) + environment
├── docs/                      API.md · TESTING.md · DEPLOYMENT.md
└── scripts/smoke-test.js      boots the app, 14 assertions, no DB
```

---

## 4. API surface

Base path `/api`. Every response is JSON with `success` and either `data` or `error`.
Full request/response bodies: [`docs/API.md`](docs/API.md).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | — | Readiness probe, reports DB state |
| POST | `/auth/register` | — | Create account |
| POST | `/auth/login` | — | Authenticate, returns JWT |
| GET | `/auth/me` | user | Current profile |
| PATCH | `/auth/me` | user | Update name / roll no / password |
| POST | `/auth/logout` | user | Acknowledge sign-out |
| GET | `/items` | — | Search, filter, sort, paginate |
| GET | `/items/meta` | — | Categories, locations, statuses |
| GET | `/items/:id` | optional | Detail + matches + `canClaim` |
| GET | `/items/user/mine` | user | My reports + counts |
| POST | `/items` | user | Create report (multipart) |
| PATCH | `/items/:id` | owner/admin | Edit permitted fields |
| PATCH | `/items/:id/status` | owner/admin | Lifecycle transition |
| DELETE | `/items/:id` | owner/admin | Delete report + children |
| POST | `/items/:id/claims` | user | Send a claim |
| GET | `/claims/mine` | user | Claims I sent |
| GET | `/claims/received` | user | Claims on my reports |
| GET | `/claims/:id` | owner/claimant/admin | Claim + private proof |
| PATCH | `/claims/:id` | owner/admin | Approve / decline |
| DELETE | `/claims/:id` | claimant/admin | Withdraw |
| GET | `/notifications` | user | Alerts + unread count |
| PATCH | `/notifications/:id/read` | user | Mark one read |
| PATCH | `/notifications/read-all` | user | Mark all read |
| GET | `/admin/stats` | admin | Aggregation statistics |
| GET | `/admin/items` | admin | Every report, any status |
| PATCH | `/admin/items/:id` | admin | Approve / hide / expire + reason |
| DELETE | `/admin/items/:id` | admin | Hard delete |
| GET | `/admin/claims` | admin | Claim queue |
| GET | `/admin/users` | admin | Accounts + report counts |
| PATCH | `/admin/users/:id/role` | admin | Promote / demote |

**Error shape**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "details": [{ "field": "title", "message": "Title must be at least 3 characters." }]
  },
  "requestId": "1f0c…"
}
```

---

## 5. Status lifecycle

```
pending ──► active ──► claimed ──► recovered
              │           │
              └──► rejected ◄─┘        expired ◄── active
```

`src/controllers/itemController.js` holds the `TRANSITIONS` map. Owners may only make the moves in
that map; admins may override. Marking an item `recovered` declines its pending claims and notifies
the claimants.

---

## 6. Security notes

1. **One door to the data.** The browser never touches MongoDB; every rule lives in a controller.
2. **Ownership on every mutation.** Edit, delete, status and claim decisions compare
   `req.user._id` with the record's owner, server-side.
3. **Private fields are opt-in.** `privateDetails`, `proof`, `phone` and `password` are declared
   `select: false` — they only exist when a controller explicitly asks for them.
4. **No account enumeration.** Unknown email and wrong password return the same 401 message.
5. **Rate limiting** on `/api/auth/*` (20 attempts / 15 min / IP).
6. **Injection guards.** `sanitize.js` removes `$`-prefixed and dotted keys before any query is
   built; every value that reaches a `RegExp` is escaped.
7. **Uploads.** MIME allow-list, 2 MB cap, one file, server-generated filenames — the client's
   filename is never used.
8. **Headers.** Helmet sets CSP, `X-Content-Type-Options`, `X-Frame-Options` and friends.

Never commit `.env`. If a secret leaks, rotate `JWT_SECRET` — every existing token becomes invalid.

---

## 7. Testing

* `npm run test:smoke` — 14 assertions with no database: health, security headers, static serving,
  metadata, 404 shape, validation before DB, auth guards, malformed id, the 503 database-down path.
* `docs/TESTING.md` — 18 manual test cases with expected results (Postman + browser).
* `postman/` — 30 requests in 5 folders, including the 400 / 401 / 403 security cases.

---

## 8. AI-use disclosure

Generative AI was used as a coding assistant while building this project: drafting boilerplate,
reviewing the data model, and suggesting copy for the interface. All architectural decisions, the
data model, the API contract and the final code were reviewed and are understood by the author, who
can explain and modify every file. The design record is in the accompanying
*System design, code structure and completion plan* document.

---

## 9. Licence

MIT — free to reuse for coursework with attribution.
