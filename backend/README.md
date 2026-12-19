# Connectify — Backend (Node.js + Express + MongoDB)

REST API for the Connectify mini social post application. Uses **strictly two MongoDB collections**: `users` and `posts`.

## Structure

```text
controllers/   # authController.js, postController.js
db/            # db.js (MongoDB connection helper)
middleware/    # auth.js (JWT protect + optionalAuth)
models/        # User.js (`users`), Post.js (`posts`)
routes/        # auth.js, posts.js
server.js      # Express app, CORS, JSON limits, error handler
local-preview.js # Zero-config in-memory MongoDB runner
```

## Setup

```bash
npm install
cp .env.example .env      # set MONGO_URI, JWT_SECRET, CLIENT_ORIGIN
npm run dev               # watch mode → http://localhost:5000 (needs MONGO_URI)
npm run dev:local         # zero-config preview with in-memory MongoDB
npm start                 # production (used by Render)
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `PORT` | Server port (Render uses `10000`; local default `5000`) |
| `MONGO_URI` | MongoDB Atlas SRV connection string |
| `JWT_SECRET` | Long random secret for signing JWTs |
| `JWT_EXPIRES_IN` | Optional token expiry (default `7d`) |
| `CLIENT_ORIGIN` | Comma-separated allowed CORS origins (trailing slashes handled) |

## Endpoints (`/api`)

| Method | Path | Auth | Body / Query |
|--------|------|------|--------------|
| GET | `/health` | – | – |
| POST | `/auth/signup` | – | `{ username, email, password }` |
| POST | `/auth/login` | – | `{ email, password }` |
| GET | `/auth/me` | Required | – |
| GET | `/posts` | Optional | `?page=1&limit=10&filter=all\|mine\|liked&sort=latest\|popular&search=` |
| GET | `/posts/:id` | – | – |
| POST | `/posts` | Required | `{ text?, image? }` (at least one required) |
| POST | `/posts/:id/like` | Required | Atomically toggles user's username in `likes` |
| POST | `/posts/:id/comment` | Required | `{ text }` |
| DELETE | `/posts/:id/comment/:commentId` | Required | Comment author or post owner |
| DELETE | `/posts/:id` | Required | Post author only |

## Notes

- Passwords are hashed with bcrypt (10 rounds) and hidden via `select: false` + `toJSON`.
- Invalid MongoDB ObjectIds return clean `400` responses instead of `500`.
- Images accept validated `data:image/*;base64,...` strings (~4 MB max) or `http(s)://` URLs.
- Community & personal feed stats are computed directly from the `posts` collection.
