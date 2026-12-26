import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface AdminContextValue {
  adminToken: string | null;
  adminRole: string | null;
  passcodeModalOpen: boolean;
  setPasscodeModalOpen: (open: boolean) => void;
  setAdminSession: (token: string | null, role: string | null) => void;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  lockAdmin: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  // Held strictly in JS memory (never persisted in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<string | null>(null);
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);

  const setAdminSession = useCallback((token: string | null, role: string | null) => {
    setAdminToken(token);
    setAdminRole(role);
  }, []);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (adminToken) headers.set('X-Admin-Token', adminToken);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    },
    [adminToken]
  );

  const lockAdmin = useCallback(async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { 'X-Admin-Token': adminToken },
      }).catch(() => undefined);
    }
    setAdminToken(null);
    setAdminRole(null);
  }, [adminToken]);

  return (
    <AdminContext.Provider
      value={{
        adminToken,
        adminRole,
        passcodeModalOpen,
        setPasscodeModalOpen,
        setAdminSession,
        adminFetch,
        lockAdmin,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
