import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { adminApi } from '../api/admin';
import { ApiError, clearSession, loadSession, saveSession, setUnauthorizedHandler, type Session } from '../api/client';
import type { AdminUser } from '../types';

type AuthStatus = 'checking' | 'authenticated' | 'anonymous';

interface AuthValue {
  status: AuthStatus;
  admin: AdminUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [status, setStatus] = useState<AuthStatus>(() => (loadSession() ? 'checking' : 'anonymous'));

  const logout = useCallback(() => {
    clearSession();
    setSession(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Validate a stored session once on load.
  useEffect(() => {
    if (status !== 'checking') return;
    let cancelled = false;
    adminApi
      .me()
      .then((admin) => {
        if (cancelled) return;
        const stored = loadSession();
        if (!stored) return;
        const next = { ...stored, admin };
        saveSession(next);
        setSession(next);
        setStatus('authenticated');
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) logout();
        else setStatus('authenticated'); // server unreachable: keep session, pages show errors
      });
    return () => {
      cancelled = true;
    };
  }, [status, logout]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await adminApi.login(email, password);
    const next: Session = { accessToken: result.accessToken, admin: result.admin };
    saveSession(next);
    setSession(next);
    setStatus('authenticated');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      admin: session?.admin ?? null,
      token: session?.accessToken ?? null,
      login,
      logout,
    }),
    [status, session, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
