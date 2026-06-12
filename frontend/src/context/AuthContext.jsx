import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken as storeToken, getToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSession() {
      if (!getToken()) {
        setLoading(false);
        return;
      }

      try {
        const response = await api('/auth/me');
        setUser(response.user);
      } catch (_) {
        storeToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, []);

  async function login(identifier, password) {
    const response = await api('/auth/login', {
      method: 'POST',
      body: { identifier, password }
    });
    storeToken(response.token);
    setUser(response.user);
    return response.user;
  }

  function logout() {
    storeToken(null);
    setUser(null);
  }

  const value = useMemo(() => ({ user, loading, login, logout, isAdmin: user?.role_name === 'Administrador' }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
