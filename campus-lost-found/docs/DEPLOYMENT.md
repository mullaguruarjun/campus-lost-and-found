# Deployment

Two free-tier services are enough: **MongoDB Atlas** for the database and **Render** for the app.
The same steps work on Railway or Fly.io.

---

## 1. MongoDB Atlas

1. Sign in at <https://cloud.mongodb.com> → **Create** a free M0 cluster.
2. **Database Access** → *Add New Database User* → username + a strong password
   (avoid `@ : / ?` — they must be URL-encoded).
3. **Network Access** → *Add IP Address* → `0.0.0.0/0` (allow from anywhere) while testing.
   Tighten this later to your host's egress IPs.
4. **Clusters → Connect → Drivers** → copy the connection string:

```
mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/campus_lost_found?retryWrites=true&w=majority
```

> The database is created on the first write. Adding `/campus_lost_found` before the `?` names it
> explicitly.

---

## 2. Push to GitHub

```bash
git init
git add .
git commit -m "Campus Lost & Found Portal: complete application"
git branch -M main
git remote add origin https://github.com/<you>/campus-lost-found.git
git push -u origin main
```

`.gitignore` already excludes `node_modules/`, `.env` and uploaded photos. **Check that `.env` is
not in the commit:**

```bash
git ls-files | grep -i env      # only .env.example should appear
```

---

## 3. Deploy on Render

1. <https://render.com> → **New → Web Service** → connect the repository.
2. Settings:

| Field | Value |
| --- | --- |
| Environment | Node |
| Build command | `npm install` |
| Start command | `npm start` |
| Instance | Free |

3. **Environment variables** (Environment tab):

| Key | Value |
| --- | --- |
| `MONGO_URI` | the Atlas string from step 1 |
| `JWT_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `NODE_ENV` | `production` |
| `CLIENT_ORIGIN` | your Render URL, e.g. `https://campus-lost-found.onrender.com` |
| `PORT` | leave unset — Render injects it |

4. Deploy. The first build takes 2–4 minutes.
5. Open `https://<your-app>.onrender.com/api/health` → `{"status":"ok","db":"connected"}`.

### Seed the deployed database

Render's shell is on paid plans. Instead, seed from your laptop against the same Atlas cluster:

```bash
# locally, with .env pointing at the Atlas cluster
npm run seed
```

---

## 4. Photo uploads on a free host

Render's filesystem is ephemeral: files in `public/uploads` disappear on redeploy or restart. For a
course submission that is acceptable (upload a photo during the demo and it works). For a permanent
deployment, switch `src/middleware/upload.js` to a cloud driver:

* **Cloudinary** — `npm i multer-storage-cloudinary cloudinary`, then store `result.secure_url` in
  `item.image`.
* **S3 / Cloudflare R2** — `npm i multer-s3 @aws-sdk/client-s3`, same idea.

The rest of the app only ever sees a URL string in `item.image`, so nothing else changes.

---

## 5. Post-deploy checklist

- [ ] `/api/health` returns `db: connected`
- [ ] Home page lists seeded items
- [ ] Register + sign in works over HTTPS
- [ ] A report with a photo publishes and the image renders
- [ ] Claim → approve → mark returned completes
- [ ] Admin console loads statistics
- [ ] `.env` is not in the repository
- [ ] README contains the live URL
- [ ] At least six commits with meaningful messages

---

## 6. Rollback

Render keeps every deploy: **Deploys → … → Rollback** to the previous successful build. The database
is untouched by an app rollback — restore data with `mongodump` / `mongorestore` if needed:

```bash
mongodump  --uri "$MONGO_URI" --out ./backup
mongorestore --uri "$MONGO_URI" ./backup
```
