# API reference

Base URL: `http://localhost:5000/api`
Auth: `Authorization: Bearer <jwt>` (the token returned by register or login)
Content type: `application/json`, except `POST /items` which is `multipart/form-data`.

Every response:

```json
{ "success": true,  "data": { ... } }
{ "success": false, "error": { "code": "...", "message": "...", "details": [] }, "requestId": "..." }
```

| Status | When |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 400 | Validation error / malformed id |
| 401 | Missing, expired or forged token; wrong credentials |
| 403 | Signed in but not allowed (not owner, not admin) |
| 404 | Missing resource |
| 409 | Conflict (duplicate email, already claimed, invalid transition) |
| 429 | Rate limited (auth endpoints) |
| 500 | Unexpected server error |
| 503 | Database not connected |

---

## Health

### `GET /health`
No auth. Always answers, even with the database down.

```json
{ "success": true,
  "data": { "status": "ok", "db": "connected", "uptime": 412, "timestamp": "2026-11-15T09:12:00.000Z", "version": "1.0.0" } }
```

---

## Auth

### `POST /auth/register`
Body: `{ "name", "email", "password", "studentId"? }` — name 2–60, valid email, password 8–72.

`201`
```json
{ "success": true,
  "data": { "user": { "_id": "...", "name": "Arjun", "email": "...", "role": "student", "studentId": "", "createdAt": "..." },
            "token": "eyJhbGci…" },
  "message": "Account created. Welcome aboard." }
```

Errors: `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN`, `429 RATE_LIMITED`.

### `POST /auth/login`
Body: `{ "email", "password" }` → `200` with `{ user, token }`.
Errors: `400`, `401 INVALID_CREDENTIALS`, `403` (deactivated), `429`.

### `GET /auth/me`
Auth. `200 { "data": { "user": {…} } }`

### `PATCH /auth/me`
Auth. Body: any of `name`, `studentId`, `phone`, `password` (+ `currentPassword` when changing it).
`200 { "data": { "user": {…} }, "message": "Profile updated." }`

### `POST /auth/logout`
Auth. Acknowledges; the client drops the token. `200`

---

## Items

### `GET /items`
Public. Query parameters:

| Param | Values | Default |
| --- | --- | --- |
| `q` | free text (max 6 words, AND-matched) | — |
| `type` | `lost` \| `found` | both |
| `category` | see `/items/meta` | — |
| `location` | see `/items/meta` | — |
| `status` | `active` \| `claimed` \| `recovered` \| `all` | `active` |
| `from`, `to` | `YYYY-MM-DD` (event date range) | — |
| `sort` | `newest` \| `oldest` \| `date-desc` \| `date-asc` \| `title` | `newest` |
| `page`, `limit` | `limit` max 50 | 1, 12 |

```json
{ "success": true,
  "data": {
    "items": [ { "_id": "...", "type": "found", "title": "Dell 65W charger",
                 "description": "...", "category": "electronics", "location": "library",
                 "eventDate": "2026-11-14T00:00:00.000Z", "image": "/uploads/1731…jpg",
                 "status": "active", "contactPreference": "in-app", "views": 12,
                 "createdAt": "...", "reporter": { "_id": "...", "name": "Priya Raman" } } ],
    "pagination": { "page": 1, "limit": 12, "total": 24, "pages": 2 },
    "appliedFilters": { "q": "charger" }
  } }
```

### `GET /items/meta`
Public. `{ "data": { "categories": [{ "value": "electronics", "label": "Electronics" }], "locations": [...], "statuses": [...] } }`

### `GET /items/user/mine`
Auth. Returns your reports plus counts:

```json
{ "data": { "items": [ … ],
            "counts": { "total": 3, "active": 2, "claimed": 1, "recovered": 0, "pending": 0, "rejected": 0 },
            "incomingClaims": 1 } }
```

### `GET /items/:id`
Optional auth (adds `isOwner`, `canClaim`, `myClaim`). `404` when the item is not public and you are
not its owner or an admin.

```json
{ "data": { "item": { … },
            "matches": [ { "score": 78, "sharedKeywords": ["charger", "dell"],
                           "item": { "_id": "...", "title": "…" } } ],
            "isOwner": false, "canClaim": true, "claimCount": 0, "myClaim": null } }
```

### `POST /items`
Auth. `multipart/form-data` fields:
`type`, `title`, `description`, `category`, `location`, `eventDate`, `privateDetails?`,
`contactPreference?`, `accuracyConfirmed=true`, `image?` (file).

`201`
```json
{ "data": { "item": { … }, "matches": [ … ] },
  "message": "Report published. Reference A1B2C3." }
```

Errors: `400 VALIDATION_ERROR` (per-field `details`), `400 FILE_TOO_LARGE`, `401`.

### `PATCH /items/:id`
Owner or admin. Editable: `title`, `description`, `category`, `location`, `eventDate`,
`contactPreference`, `privateDetails`.
Errors: `403`, `404`, `409 LOCKED` (report already closed).

### `PATCH /items/:id/status`
Owner or admin. Body: `{ "status": "active" | "claimed" | "recovered" | "expired" | "rejected" | "pending" }`

Allowed transitions:

| From | To |
| --- | --- |
| `pending` | `active`, `rejected` |
| `active` | `claimed`, `recovered`, `expired`, `rejected` |
| `claimed` | `recovered`, `active`, `expired` |
| `recovered` | `active` |
| `rejected` | `active` |
| `expired` | `active` |

Errors: `409 INVALID_TRANSITION`, `409 NO_CHANGE`, `403`.

### `DELETE /items/:id`
Owner or admin. Deletes the listing, its claims and its notifications. `200`

---

## Claims

### `POST /items/:id/claims`
Auth. Body: `{ "message": "20–600 chars", "proof"?: "≤300 chars" }`

`201 { "data": { "claim": {…} }, "message": "Claim sent. The reporter will review it." }`

Errors: `409 OWN_ITEM`, `409 NOT_OPEN`, `409 ALREADY_CLAIMED`, `400`.

### `GET /claims/mine`
Auth. Claims you sent, with the listing summary. `{ "data": { "claims": [ … ] } }`

### `GET /claims/received`
Auth. Claims on your reports (includes claimant name and email).

### `GET /claims/:id`
Auth — item owner, claimant or admin. Adds `proof` for the owner/admin and `canDecide`.

### `PATCH /claims/:id`
Auth — item owner or admin. Body: `{ "action": "approve" | "reject", "note"?: "≤300" }`

Approving rejects every other pending claim on that item and notifies all claimants.
Errors: `409 ALREADY_DECIDED`, `403`.

### `DELETE /claims/:id`
Auth — claimant or admin. Body none. Withdrawing returns the listing to `active` if nothing else is
pending. Errors: `409 NOT_WITHDRAWABLE`.

---

## Notifications

### `GET /notifications?limit=20`
Auth. `{ "data": { "notifications": [ { "_id", "type", "title", "message", "read", "createdAt", "item": {…} } ], "unread": 3 } }`

### `PATCH /notifications/:id/read`
Auth. Marks one read, returns the new `unread` count.

### `PATCH /notifications/read-all`
Auth. `{ "data": { "updated": 3, "unread": 0 } }`

---

## Admin

All admin routes need `protect` + `adminOnly`: `401` without a token, `403` for a student.

### `GET /admin/stats`
```json
{ "data": {
    "totals": { "items": 12, "users": 5, "claims": 4, "recovered": 2, "recoveryRate": 17 },
    "byStatus":   [ { "status": "active", "count": 9 } ],
    "byType":     [ { "type": "lost", "count": 5 } ],
    "byCategory": [ { "category": "electronics", "label": "Electronics", "count": 3 } ],
    "byLocation": [ { "location": "library", "label": "Central Library", "count": 4 } ],
    "claims":     [ { "status": "pending", "count": 1 } ],
    "recentItems": [ … ] } }
```

### `GET /admin/items?status=&type=&q=&page=&limit=`
Every report in any status, with reporter email.

### `PATCH /admin/items/:id`
Body: `{ "status": "active" | "rejected" | "expired" | "pending", "reason"?: "≤300" }`
The reporter is notified with the reason.

### `DELETE /admin/items/:id`
Hard delete with claims and notifications.

### `GET /admin/claims?status=`
Claim queue with listing and claimant details.

### `GET /admin/users`
`{ "data": { "users": [ { "_id", "name", "email", "role", "studentId", "reports", "createdAt" } ] } }`

### `PATCH /admin/users/:id/role`
Body: `{ "role": "student" | "admin" }`. Errors: `409 SELF_ROLE`.

---

## Curl walkthrough

```bash
# register
curl -s -X POST http://localhost:5000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test User","email":"test@saiuniversity.edu.in","password":"Student@123"}'

TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@saiuniversity.edu.in","password":"Student@123"}' | jq -r .data.token)

# browse
curl -s 'http://localhost:5000/api/items?type=found&q=charger' | jq '.data.pagination'

# report (multipart, with a photo)
curl -s -X POST http://localhost:5000/api/items \
  -H "Authorization: Bearer $TOKEN" \
  -F type=lost -F title='Black Dell charger' \
  -F description='Left in the library reading room on Friday evening, white sticker on the brick.' \
  -F category=electronics -F location=library -F eventDate=2026-11-13 \
  -F accuracyConfirmed=true -F image=@photo.jpg | jq '.data.item._id'

# claim
curl -s -X POST http://localhost:5000/api/items/<ITEM_ID>/claims \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"message":"That is mine, it has a blue rubber band near the plug.","proof":"Blue band"}' | jq
```
