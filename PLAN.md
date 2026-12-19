# Connectify — Work Plan & Architecture

> Mini Social Post Application built for the **3W Full Stack Internship Assignment — Task 1**.
> This document is the single source of truth for how the project is organised and how to take it
> from local development to production.

---

## 1. Objective

Build a small but production-quality social feed where users can:

1. Create an account and log in (email + password).
2. Publish a post containing **text**, an **image**, or **both** (either field alone is valid).
3. See a public feed of every post from every user.
4. Like and comment on any post, with the usernames of likers/commenters saved.
5. See like/comment counts update instantly in the UI.

The look and feel is inspired by the **Social** page of the TaskPlanet Android app: a clean,
card-based feed with avatars, an action bar (like / comment), and a simple composer.

---

## 2. Tech Stack (as required by the assignment)

| Layer      | Choice                                   | Notes |
|------------|------------------------------------------|-------|
| Frontend   | React.js (Vite) + React Router           | No TailwindCSS. Plain, modern CSS used. |
| Backend    | Node.js + Express                        | REST API, JWT auth, bcrypt hashing. |
| Database   | MongoDB (Mongoose)                        | **Exactly two collections**: `users`, `posts`. |
| Styling    | Custom CSS (clean, responsive)           | Allowed option from the assignment. |
| Hosting    | Frontend → Vercel, Backend → Render, DB → MongoDB Atlas | |

### Why plain CSS over MUI / React Bootstrap?
Zero extra runtime dependencies, full control over the TaskPlanet-like look, smaller bundle,
and faster iteration. It satisfies the "Basic CSS" styling option.

---

## 3. Data Model (two collections only)

### `users`
```js
{
  _id: ObjectId,
  username: String,   // unique, 3–30 chars
  email: String,      // unique, lowercase
  password: String,   // bcrypt hash (never returned to client)
  avatarColor: String,// stable color derived from username
  createdAt: Date
}
```

### `posts`
```js
{
  _id: ObjectId,
  author: ObjectId,        // ref users (kept for integrity)
  authorName: String,      // denormalised → fast feed, no $lookup
  text: String,            // optional
  image: String,           // optional: base64 data URL or http(s) URL
  likes: [String],         // usernames who liked (prevents double-liking)
  comments: [              // embedded, saves username + text
    { _id: ObjectId, user: String, text: String, createdAt: Date }
  ],
  createdAt: Date,
  updatedAt: Date
}
```

**Design decisions**
- Author name and liker/commenter **usernames are denormalised** into the post so the public
  feed is a single `find().sort().skip().limit()` query — efficient pagination, no joins.
- `likes` is an array of usernames → liking is idempotent (toggle) and double-likes are impossible.
- Comments are embedded because they are always read with the post and are bounded in size.
- Images are stored as **base64 data URLs** inside the post document. This keeps everything in
  two collections and avoids a third-party storage service or an ephemeral filesystem on Render.
  A client-side size cap (≤ ~4 MB) keeps documents well under MongoDB's 16 MB limit.

---

## 4. API Design

Base URL (local): `http://localhost:5000/api`

| Method | Endpoint              | Auth | Description |
|--------|-----------------------|------|-------------|
| GET    | `/health`             | No   | Health check for Render / monitoring |
| POST   | `/auth/signup`        | No   | Create account, returns JWT + user |
| POST   | `/auth/login`         | No   | Login, returns JWT + user |
| GET    | `/auth/me`            | Yes  | Current user from token |
| POST   | `/posts`              | Yes  | Create a post (text / image / both) |
| GET    | `/posts?page=1&limit=10` | No | Paginated public feed, newest first |
| POST   | `/posts/:id/like`     | Yes  | Toggle like; returns updated counts |
| POST   | `/posts/:id/comment`  | Yes  | Add a comment; returns updated post |
| DELETE | `/posts/:id`          | Yes  | Delete your own post (author only) |

All responses follow `{ success, message, data }` so the frontend can handle errors uniformly.

---

## 5. Auth Flow

1. **Signup** → validate → hash password (bcrypt, salt rounds 10) → save user → sign JWT.
2. **Login** → validate → compare password → sign JWT.
3. JWT stored in `localStorage` on the client; sent as `Authorization: Bearer <token>`.
4. `protect` middleware verifies token and attaches `req.user` to protected routes.
5. Password is never serialised to JSON (`select: false` + `toJSON` transform).

---

## 6. Frontend Structure

```
frontend/src/
├── main.jsx               # React root + router
├── App.jsx                # Route definitions
├── index.css              # Global design system + component styles
├── api/index.js           # Single fetch wrapper (auth header, JSON, errors)
├── context/AuthContext.jsx# Auth state, login/signup/logout, persisted user
├── components/
│   ├── Layout.jsx         # Topbar + responsive shell
│   ├── ProtectedRoute.jsx # Redirects unauthenticated users
│   ├── CreatePost.jsx     # Composer with file→base64 conversion
│   └── PostCard.jsx       # Post UI + instant like/comment updates
└── pages/
    ├── Login.jsx
    ├── Signup.jsx
    └── Feed.jsx           # Feed, pagination ("Load more"), composer
```

**Instant updates:** after a like/comment succeeds, `PostCard` updates its local
`post` state directly from the API response (no full refetch / no page reload).

---

## 7. Step-by-Step Execution Plan

| # | Task | Status |
|---|------|--------|
| 1 | Scaffold backend: Express server, env config, Mongo connection | ✅ Done |
| 2 | Build `User` + `Post` Mongoose models | ✅ Done |
| 3 | Implement auth routes + JWT middleware | ✅ Done |
| 4 | Implement post routes (create, feed, like, comment, pagination) | ✅ Done |
| 5 | Scaffold frontend: Vite + React Router + design system CSS | ✅ Done |
| 6 | Build auth context, login & signup pages | ✅ Done |
| 7 | Build feed, composer, post card with instant like/comment | ✅ Done |
| 8 | Write READMEs, `.env.example`, `.gitignore`, root docs | ✅ Done |
| 9 | Deploy DB → Backend → Frontend and connect env vars | ⬜ You (see §9) |

---

## 8. Local Development

Fastest path — one command starts both servers with a temporary in-memory database:
```bash
./start-local.sh       # → http://localhost:5173/  (logs in /tmp/connectify-*.log)
```
It auto-detects `backend/.env`: with a real `MONGO_URI` it uses that database; without one it
uses a temporary in-memory MongoDB. For persistent data, copy `backend/.env.example` to
`backend/.env` and paste your MongoDB Atlas SRV URI — never commit that file (it is gitignored).

Or run them manually:

```bash
# Backend
cd backend
npm install
cp .env.example .env        # fill MONGO_URI + JWT_SECRET
npm run dev                 # http://localhost:5000 (needs MONGO_URI)
# OR: npm run dev:local      # zero-config, uses a temporary in-memory MongoDB

# Frontend (new terminal)
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

---

## 9. Deployment Checklist

### MongoDB Atlas
1. Create a free M0 cluster, database user, and allow access from `0.0.0.0/0`.
2. Copy the SRV connection string → use as `MONGO_URI`.

### Render (backend)
1. **New Web Service** → connect the GitHub repo → Root Directory: `backend`.
2. Build: `npm install` · Start: `npm start`.
3. Environment: `MONGO_URI`, `JWT_SECRET`, `PORT=10000`, `CLIENT_ORIGIN=<vercel-url>`.
4. Verify `GET /health` returns 200.

### Vercel (frontend)
1. **Add New Project** → import repo → Root Directory: `frontend`, Framework: Vite.
2. Environment: `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
3. Auto-deploy; open the provided URL.

> ⚠️ Set `VITE_API_URL` **before** the first production build, then redeploy so Vite bakes it in.

---

## 10. Quality / Bonus Items

- ✅ **Clean modern UI** — card-based feed, avatars, subtle shadows, consistent spacing.
- ✅ **Responsive** — sidebar collapses; feed is mobile-friendly via media queries.
- ✅ **Pagination** — `page`/`limit` on the API, "Load more" button in the UI.
- ✅ **Reusable code** — one API client, one auth context, composable components.
- ✅ **Comments & best practices** — documented routes, validation, error middleware,
  password hashing, protected routes, no secrets committed.

---

## 11. Submission

- [ ] Push to a **public** GitHub repository with separate `frontend/` and `backend/` folders.
- [ ] Fill the Round 1 Task Submission Form before **21 Dec 2026**.
- [ ] Include live frontend URL, backend URL, and repo link in the form.
