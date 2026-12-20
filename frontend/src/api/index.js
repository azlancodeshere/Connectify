






// Central API base URL — VITE_API_URL is baked in at build time by Vercel.
const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const TOKEN_KEY = 'connectify_token';
const USER_KEY = 'connectify_user';

/** localStorage key for the cached first-page feed — shared by Feed and logout. */
export const FEED_CACHE_KEY = 'connectify_feed_cache_v1';

/** Resolves backend-relative image URLs (e.g. /posts/:id/image) against VITE_API_URL. */
export function resolveImageUrl(src) {
  if (!src) return '';
  if (/^(https?:\/\/|data:)/i.test(src)) return src;
  return `${BASE_URL}${src.startsWith('/') ? '' : '/'}${src}`;
}

/** localStorage wrapper for the JWT (read/write/clear with safe defaults). */
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** localStorage wrapper for the cached user profile (tolerates corrupt JSON). */
export const userStore = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
      return null;
    }
  },
  set: (user) => localStorage.setItem(USER_KEY, JSON.stringify(user)),
  clear: () => localStorage.removeItem(USER_KEY),
};

/**
 * Shared fetch wrapper: builds the request, attaches the JWT when required,
 * parses the `{ success, data }` envelope, and throws a readable Error on failure.
 * @param {string} path - API path relative to BASE_URL (e.g. "/auth/login").
 * @param {{ method?: string, body?: any, auth?: boolean, optionalAuth?: boolean }} [options]
 *   - auth: attach token and require it
 *   - optionalAuth: attach token when present (public endpoints)
 * @returns {Promise<any>} The `data` field of the JSON response.
 * @throws {Error} With `.status` set to the HTTP status on API errors.
 */
async function request(path, { method = 'GET', body, auth = false, optionalAuth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth || optionalAuth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('Unexpected response from the server.');
  }

  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return payload.data;
}

/**
 * Typed API surface — one method per backend endpoint.
 * Every method resolves to the response's `data` payload or throws an Error.
 */
export const api = {
  
  signup: (data) => request('/auth/signup', { method: 'POST', body: data }),
  login: (data) => request('/auth/login', { method: 'POST', body: data }),
  me: () => request('/auth/me', { auth: true }),

  
  getFeed: ({ page = 1, limit = 6, filter = 'all', sort = 'latest', search = '' } = {}) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      filter,
      sort,
    });
    if (search.trim()) params.set('search', search.trim());
    return request(`/posts?${params.toString()}`, { optionalAuth: true });
  },
  getPost: (id) => request(`/posts/${id}`),
  createPost: (data) => request('/posts', { method: 'POST', body: data, auth: true }),
  toggleLike: (id) => request(`/posts/${id}/like`, { method: 'POST', auth: true }),
  deletePost: (id) => request(`/posts/${id}`, { method: 'DELETE', auth: true }),
  addComment: (id, text) =>
    request(`/posts/${id}/comment`, { method: 'POST', body: { text }, auth: true }),
  deleteComment: (postId, commentId) =>
    request(`/posts/${postId}/comment/${commentId}`, { method: 'DELETE', auth: true }),
};
