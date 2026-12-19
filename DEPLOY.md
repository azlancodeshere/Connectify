# Deployment Guide — Connectify

Three moving pieces: **MongoDB Atlas** (data) → **Render** (backend API) → **Vercel** (React frontend).
Do them in this order.

---

## 1. Push the code to a public GitHub repo

The repository must contain `backend/` and `frontend/` as separate folders. `render.yaml`
and `PLAN.md` live at the root.

```bash
cd Connectify
git init
git add .
git commit -m "Initial Connectify full-stack app"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

⚠️ Verify no secret files are tracked:
```bash
git ls-files | grep -E '(^|/)\.env$'   # should print nothing
```
`backend/.env`, `frontend/.env`, `node_modules/` and `dist/` are all gitignored.

---

## 2. MongoDB Atlas (already done locally, confirm for production)

- Cluster: free **M0**, provider/region of your choice.
- **Database Access** → user + password with read/write access.
- **Network Access** → allow `0.0.0.0/0` (Render's IPs are dynamic).
- Connection string looks like:
  `mongodb+srv://user:pass@cluster.mongodb.net/connectify?retryWrites=true&w=majority`
- URL-encode special characters in the password (`@` → `%40`, `#` → `%23`).

---

## 3. Render (backend)

**Option A — Blueprint (recommended):**
1. Render dashboard → **New → Blueprint** → connect the GitHub repo.
2. Render reads the root `render.yaml` and creates `connectify-backend`.
3. Open the service → **Environment** → fill the three `sync: false` values:
   - `MONGO_URI` = your Atlas SRV string
   - `JWT_SECRET` = any long random string (e.g. `openssl rand -hex 32`)
   - `CLIENT_ORIGIN` = your Vercel URL (e.g. `https://connectify-xyz.vercel.app`)
4. Save → Render redeploys automatically.

**Option B — Manual Web Service:**
1. **New → Web Service** → connect repo.
2. Settings:
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add the same three environment variables under **Environment**.
4. Add `NODE_ENV=production` so dev-only packages aren't installed.

Verify: `https://<your-service>.onrender.com/api/health` → `{"success":true,...}`

> Render's free plan sleeps after inactivity; the first request after sleep can take ~30s.
> Upgrade to Starter if you need always-on.

---

## 4. Vercel (frontend)

1. **Add New → Project** → import the same GitHub repo.
2. **Root Directory:** `frontend` → Framework preset: **Vite**.
3. Environment variable **before the first build**:
   - `VITE_API_URL` = `https://<your-service>.onrender.com/api` (no trailing slash)
4. Deploy. If you change `VITE_API_URL` later, **redeploy** — Vite bakes it in at build time.

---

## 5. Common deployment errors

| Symptom | Cause | Fix |
|---------|-------|-----|
| `secretOrPrivateKey must have a value` | Missing `JWT_SECRET` | Add it in Render → Environment, then redeploy |
| `MongoParseError` / connection refused | Wrong `MONGO_URI` or IP not allowed | Check Atlas Network Access = `0.0.0.0/0`; password URL-encoded |
| Build downloads a huge MongoDB binary | `mongodb-memory-server` dev dep installed | Keep `NODE_ENV=production` in Render env |
| `404` on API from frontend | Wrong `VITE_API_URL` or missing `/api` | Set it to `https://<service>.onrender.com/api`, redeploy Vercel |
| CORS blocked in browser | `CLIENT_ORIGIN` doesn't match Vercel URL | Set exact Vercel origin (no trailing slash), redeploy backend |
| `/api/health` 503 | Free service waking up | Wait ~30s and retry |

---

## 6. Submission

Public GitHub repo + live frontend URL + live backend URL → Round 1 form before **21 Dec 2026**.
