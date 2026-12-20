import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { PublicUser, UserRole } from '../types';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface AuthContextValue {
  user: PublicUser | null;
  isAuthenticating: boolean;
  login: (email: string, password: string) => Promise<void>;
  switchRole: (role: UserRole) => Promise<void>;
  logout: () => void;
  toasts: ToastMessage[];
  notify: (tone: ToastMessage['tone'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataVersion, setDataVersion] = useState(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (tone: ToastMessage['tone'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    []
  );

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setIsAuthenticating(true);
    try {
      const data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAuthToken(data.token);
      setUser(data.user);
      setDataVersion((v) => v + 1);
    } finally {
      setIsAuthenticating(false);
    }
  }, []);

  const switchRole = useCallback(
    async (role: UserRole) => {
      setIsAuthenticating(true);
      try {
        const data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/demo-switch', {
          method: 'POST',
          body: { role },
        });
        setAuthToken(data.token);
        setUser(data.user);
        setDataVersion((v) => v + 1);
        notify('info', `Switched to ${data.user.name}`, `Active role: ${role.charAt(0).toUpperCase()}${role.slice(1)}`);
      } finally {
        setIsAuthenticating(false);
      }
    },
    [notify]
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticating,
        login,
        switchRole,
        logout,
        toasts,
        notify,
        dismissToast,
        dataVersion,
        bumpDataVersion,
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
