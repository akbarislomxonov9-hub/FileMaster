import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { AuthUser } from '../../types';

interface BackendUserPayload {
  id: string;
  email: string;
  username: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'active' | 'suspended';
  profile?: { displayName?: string };
  telegram?: AuthUser['telegram'];
}

function mapBackendUser(u: BackendUserPayload): AuthUser {
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    name: u.profile?.displayName || u.username,
    role: u.role,
    status: u.status,
    plan: 'free',
    isDemoSession: false,
    telegram: u.telegram || null,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  authToken: string | null;
  loginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  login: (params: { email: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  register: (params: {
    email: string;
    username: string;
    password: string;
    language?: 'uz' | 'ru' | 'en';
  }) => Promise<{ ok: boolean; error?: string }>;
  refreshUser: () => Promise<void>;
  signInDemo: (params: { name: string; email: string }) => void;
  signOut: () => Promise<void>;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Tokens remain strictly in JS memory (never written to localStorage/sessionStorage)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    },
    [authToken]
  );

  const login = useCallback(async ({ email, password }: { email: string; password: string }) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { token?: string; user?: BackendUserPayload; error?: string };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'Login failed' };
      }
      setAuthToken(data.token);
      setUser(mapBackendUser(data.user));
      setLoginModalOpen(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error' };
    }
  }, []);

  const register = useCallback(
    async ({
      email,
      username,
      password,
      language,
    }: {
      email: string;
      username: string;
      password: string;
      language?: 'uz' | 'ru' | 'en';
    }) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, username, password, language }),
        });
        const data = (await res.json()) as { token?: string; user?: BackendUserPayload; error?: string };
        if (!res.ok || !data.token || !data.user) {
          return { ok: false, error: data.error || 'Registration failed' };
        }
        setAuthToken(data.token);
        setUser(mapBackendUser(data.user));
        setLoginModalOpen(false);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error' };
      }
    },
    []
  );

  const refreshUser = useCallback(async () => {
    if (!authToken) return;
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { user: BackendUserPayload };
      setUser(mapBackendUser(data.user));
    }
  }, [authToken]);

  const signInDemo = ({ name, email }: { name: string; email: string }) => {
    setUser({
      name: name.trim() || 'Guest',
      email: email.trim() || 'guest@filemaster.local',
      plan: 'free',
      isDemoSession: true,
    });
    setLoginModalOpen(false);
  };

  const signOut = useCallback(async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => undefined);
    }
    setAuthToken(null);
    setUser(null);
  }, [authToken]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authToken,
        loginModalOpen,
        setLoginModalOpen,
        login,
        register,
        refreshUser,
        signInDemo,
        signOut,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
