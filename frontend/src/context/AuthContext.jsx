import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, userStore } from '../api';

const AuthContext = createContext(null);





export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => userStore.get());
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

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
      .catch(() => {
        if (!active) return;
        tokenStore.clear();
        userStore.clear();
        setUser(null);
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const persistSession = useCallback((data) => {
    tokenStore.set(data.token);
    userStore.set(data.user);
    setUser(data.user);
  }, []);

  const signup = useCallback(
    async (values) => {
      const data = await api.signup(values);
      persistSession(data);
      return data.user;
    },
    [persistSession]
  );

  const login = useCallback(
    async (values) => {
      const data = await api.login(values);
      persistSession(data);
      return data.user;
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    userStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signup, login, logout, isAuthenticated: Boolean(user) }),
    [user, loading, signup, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
