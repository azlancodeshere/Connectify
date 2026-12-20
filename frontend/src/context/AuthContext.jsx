import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, userStore } from '../api';

const AuthContext = createContext(null);

const FEED_CACHE_KEY = 'connectify_feed_cache_v1';

/**
 * Auth provider with instant hydration:
 * When both a token and cached user exist in localStorage, we render the app
 * immediately (no blocking spinner) and validate the session in the background
 * in parallel with the initial feed request.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => userStore.get());
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get() && !userStore.get()));

  useEffect(() => {
    let active = true;
    if (!tokenStore.get()) {
      setLoading(false);
      return undefined;
    }

    api
      .me()
      .then(({ user: fresh }) => {
        if (!active) return;
        setUser(fresh);
        userStore.set(fresh);
      })
      .catch((err) => {
        if (!active) return;
        // Only sign out when the server explicitly rejects the token (401/404).
        if (err.status === 401 || err.status === 404) {
          tokenStore.clear();
          userStore.clear();
          try {
            localStorage.removeItem(FEED_CACHE_KEY);
          } catch {
            // ignore storage errors
          }
          setUser(null);
        }
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  /**
   * Persists a fresh session (token + user) to localStorage and state.
   * Shared by signup and login so both flows stay identical.
   * @param {{ token: string, user: object }} data - Response from signup/login.
   */
  const persistSession = useCallback((data) => {
    tokenStore.set(data.token);
    userStore.set(data.user);
    setUser(data.user);
  }, []);

  /**
   * Creates a new account and logs the user in immediately.
   * @param {{ username: string, email: string, password: string }} values
   * @returns {Promise<object>} The created user.
   */
  const signup = useCallback(
    async (values) => {
      const data = await api.signup(values);
      persistSession(data);
      return data.user;
    },
    [persistSession]
  );

  /**
   * Logs in with email + password and persists the session.
   * @param {{ email: string, password: string }} values
   * @returns {Promise<object>} The authenticated user.
   */
  const login = useCallback(
    async (values) => {
      const data = await api.login(values);
      persistSession(data);
      return data.user;
    },
    [persistSession]
  );

  /** Clears the token, cached user, and feed cache, then signs out locally. */
  const logout = useCallback(() => {
    tokenStore.clear();
    userStore.clear();
    try {
      localStorage.removeItem(FEED_CACHE_KEY);
    } catch {
      // ignore storage errors
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signup, login, logout, isAuthenticated: Boolean(user) }),
    [user, loading, signup, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Access the auth session anywhere in the tree.
 * @returns {{ user: object|null, loading: boolean, signup: Function, login: Function, logout: Function, isAuthenticated: boolean }}
 * @throws {Error} When used outside <AuthProvider>.
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
