import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/auth`;
const AVATAR_API = `${BASE_URL}/api/users/me/avatar`;

interface AuthValue {
  user: User | null;
  loginWithGoogle: (credential: string) => Promise<void>;
  logout: () => void;
  updateAvatar: (avatar: string | null) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

async function fetchMyAvatar(token: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(AVATAR_API, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return typeof data.avatar === 'string' ? data.avatar : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => localStorage.getItem('token') !== null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const controller = new AbortController();

    fetch(`${API}/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) localStorage.removeItem('token');
        if (res.ok) {
          const data = await res.json();
          const avatar = await fetchMyAvatar(token, controller.signal);
          if (!controller.signal.aborted) {
            setUser({ ...data.user, avatar: avatar ?? data.user?.avatar ?? null });
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const res = await fetch(`${API}/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    }).catch(() => {
      throw new Error('Unable to connect to the backend server');
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message ?? 'Login failed');

    localStorage.setItem('token', data.token);
    const avatar = await fetchMyAvatar(data.token);
    setUser({ ...data.user, avatar: avatar ?? data.user?.avatar ?? null });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
  }, []);

  const updateAvatar = useCallback((avatar: string | null) => {
    setUser((prev) => (prev ? { ...prev, avatar } : prev));
  }, []);

  const value = useMemo(
    () => ({ user, loginWithGoogle, logout, updateAvatar }),
    [user, loginWithGoogle, logout, updateAvatar]
  );

  if (loading) return <p>Loading...</p>;

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}