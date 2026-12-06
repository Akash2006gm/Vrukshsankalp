import { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [org, setOrg] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest('/auth/me')
      .then((res) => {
        setOrg(res.organization);
        setUser(res.user || null);
      })
      .catch(() => {
        setStoredToken(null);
        setOrg(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    setOrg(res.organization);
    setUser(res.user || null);
    return res;
  }

  async function register(payload) {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    setOrg(res.organization);
    setUser(res.user || null);
    return res;
  }

  function logout() {
    setStoredToken(null);
    setOrg(null);
    setUser(null);
  }

  const role = user?.role || (org ? 'coordinator' : null);
  const isCoordinator = role === 'coordinator' || role === 'admin';
  const isCaretaker = role === 'caretaker';

  return (
    <AuthContext.Provider value={{ org, user, role, isCoordinator, isCaretaker, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
