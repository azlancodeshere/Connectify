# Connectify — Mini Social Post App

A modern, full-stack social feed built for the **3W Full Stack Internship Assignment (Task 1)**,
inspired by the Social page of the **TaskPlanet** app.

Users can sign up, log in, publish text and/or image posts (file upload, drag-and-drop, or image URL),
browse a searchable & filterable public feed, like and comment with **instant optimistic UI updates**,
view **every username who liked a post**, switch between **Light & Dark mode**, and paginate smoothly.

**Stack:** React.js (Vite) · Node.js + Express · MongoDB (Mongoose) · JWT · bcrypt · **Pure Custom CSS**
*(❌ No TailwindCSS · Exactly **2** MongoDB collections: `users` and `posts`)*

---

## ✨ Key Features

- **Account Creation & Auth** — Signup & login with email/password, show/hide password toggle, bcrypt hashing, JWT auth, protected routes, split-panel brand showcase.
- **Create Post Composer** — Text, image upload (drag-and-drop supported, up to 4 MB), external image URL, or both together; character counter; `Ctrl/Cmd + Enter` shortcut.
- **TaskPlanet-Inspired Social UI** — Clean 3-column desktop layout, mobile **bottom navigation bar with floating `+` create button**, segmented tabs (`All Posts` · `Popular` · `My Posts` · `Liked by Me`), shimmering skeleton loaders, custom modals & toast notifications, Light & Dark theme toggle.
- **Instant Likes & Saved Usernames** — Optimistic like toggle with animated heart pop; atomic MongoDB `$pull`/`$addToSet` prevents duplicates; click **"Liked by …"** on any post to view a modal listing every username who liked it.
- **Comments** — Expandable comment threads with colored avatars, timestamps, instant posting, and delete button for your own comments (or any comment on your own post).
- **Search, Filters & Pagination** — Live debounced search across post text and usernames, server-side pagination (`page` & `limit`) with `"Load more posts"` and count summary, plus real-time community & personal stats.
- **Extras** — Share/copy post link, full-screen image lightbox modal, custom delete confirmation dialog.

---

## 📁 Repository Layout

```text
Connectify/
├── .github/workflows/      # CI checks + Render keep-alive ping
├── render.yaml             # One-click Render blueprint for backend
├── start-local.sh          # Zero-config local runner (Atlas or in-memory MongoDB)
├── backend/                # Node.js + Express + MongoDB REST API
│   ├── controllers/        #   authController.js, postController.js
│   ├── db/                 #   db.js (Mongoose connection)
│   ├── middleware/         #   auth.js (JWT protect + optionalAuth)
│   ├── models/             #   User.js (`users`), Post.js (`posts`)
│   ├── routes/             #   auth.js, posts.js
│   ├── server.js           #   Express app, CORS, error handler
│   ├── local-preview.js    #   In-memory MongoDB dev helper
│   └── .env.example
└── frontend/               # React (Vite) SPA — Pure CSS (no Tailwind)
    ├── vercel.json         #   SPA rewrite config for Vercel
    ├── index.html          #   Google Fonts (Plus Jakarta Sans, Inter) & favicon
    ├── src/
    │   ├── api/            #   Centralised fetch wrapper
    │   ├── context/        #   AuthContext, ThemeContext
    │   ├── components/     #   Layout, CreatePost, PostCard, AuthShowcase,
    │   │                   #   Icons, Modal, Toast, PostSkeleton
    │   ├── pages/          #   Login, Signup, Feed
    │   └── index.css       #   Design system tokens, dark mode & responsive styles
    └── .env.example
```

---

## ⚡ Quick Start

### Option 1: One command (recommended)
```bash
./start-local.sh
```
- Uses your MongoDB Atlas URI if configured in `backend/.env`.
- Otherwise falls back automatically to a temporary in-memory MongoDB.
- Frontend: `http://localhost:5173/` · Backend: `http://localhost:5000/api/health`

### Option 2: Manual setup
```bash
# Backend
cd backend
npm install
cp .env.example .env      # Fill MONGO_URI & JWT_SECRET
npm run dev               # http://localhost:5000 (or: npm run dev:local)

# Frontend (in another terminal)
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm run dev               # http://localhost:5173
```

---

## 🔌 API Overview

All responses follow `{ success, message?, data }`.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/health` | – | Health check |
| POST | `/api/auth/signup` | – | Create account, returns JWT + user |
| POST | `/api/auth/login` | – | Login, returns JWT + user |
| GET | `/api/auth/me` | Required | Current authenticated user |
| GET | `/api/posts?page=1&limit=10&filter=all&sort=latest&search=` | Optional | Paginated feed + community/user stats |
| GET | `/api/posts/:id` | – | Single post by ID |
| GET | `/api/posts/:id/image` | – | Stream a post's image (browser-cacheable) |
| POST | `/api/posts` | Required | Create post (text, image, or both) |
| POST | `/api/posts/:id/like` | Required | Atomically toggle like |
| POST | `/api/posts/:id/comment` | Required | Add embedded comment |
| DELETE | `/api/posts/:id/comment/:commentId` | Required | Delete own comment (or post owner) |
| DELETE | `/api/posts/:id` | Required | Delete own post |

---

## 🌐 Deployment

| Layer | Platform | Config included |
|-------|----------|-----------------|
| Database | MongoDB Atlas | M0 free tier (`MONGO_URI`) |
| Backend | Render | [render.yaml](render.yaml) |
| Frontend | Vercel | [frontend/vercel.json](frontend/vercel.json) |

### Live deployment

| Layer | URL |
|-------|-----|
| Frontend (Vercel) | https://connectify-feed.vercel.app |
| Backend (Render) | https://connectify-l4mn.onrender.com |
| API health check | https://connectify-l4mn.onrender.com/api/health |
| GitHub repository | https://github.com/azlancodeshere/Connectify |

Deploy in order: **MongoDB Atlas → Render (`render.yaml` blueprint) → Vercel (`frontend/vercel.json`)**.
Set `CLIENT_ORIGIN` on Render to the Vercel URL so the browser is allowed to call the API.

---

## 📤 Submission Checklist

- [ ] Push to a **public** GitHub repository with separate `frontend/` and `backend/` folders.
- [ ] Deploy MongoDB Atlas → Render backend → Vercel frontend.
- [ ] Submit repo link + live URLs via the Round 1 Task Submission Form before **21 Dec 2026**.
