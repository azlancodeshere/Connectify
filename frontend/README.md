# Connectify — Frontend (React + Vite)

Responsive, TaskPlanet-inspired social feed UI built with **React (Vite)** and **pure custom CSS** (no TailwindCSS).

## Setup

```bash
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm run dev               # http://localhost:5173
npm run build             # production build → dist/
npm run preview           # preview production build
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | Backend API base URL (no trailing slash). Set to your Render URL before building on Vercel/Netlify. |

## Structure

```text
src/
├── api/index.js            # Fetch wrapper + localStorage token/user helpers
├── context/
│   ├── AuthContext.jsx     # Auth state, signup/login/logout, session validation
│   └── ThemeContext.jsx    # Light / Dark mode toggle (persisted)
├── components/
│   ├── Layout.jsx          # Sticky topbar, 3-col desktop shell, mobile bottom nav
│   ├── CreatePost.jsx      # Text, file upload/drag-drop, or image URL composer
│   ├── PostCard.jsx        # Optimistic likes, likes modal, comments, share, lightbox
│   ├── AuthShowcase.jsx    # Split-screen brand preview panel for Login/Signup
│   ├── Icons.jsx           # Lightweight Lucide-style SVG icons
│   ├── Modal.jsx           # Accessible modal (likes list, confirm delete, lightbox)
│   ├── Toast.jsx           # Toast notification provider & stack
│   └── PostSkeleton.jsx    # Loading skeleton card
├── pages/
│   ├── Login.jsx
│   ├── Signup.jsx
│   └── Feed.jsx            # Tabs, debounced search, pagination, live stats
└── index.css               # Design tokens, dark mode, responsive layout
```

## Deployment Note

Includes [vercel.json](vercel.json) SPA rewrite rules so refreshing `/login` or `/signup` on Vercel works cleanly without 404 errors.
