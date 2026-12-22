import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import type { RegisterResponse, WorkspaceSession } from '../types/auth';

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  organizationName: string;
}

interface LoginPayload {
  email: string;
  password: string;
}

interface AuthContextValue {
  session: WorkspaceSession | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<RegisterResponse>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setSession: (session: WorkspaceSession | null) => void;
  updateOrganization: (organization: WorkspaceSession['organization']) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<WorkspaceSession>('/auth/me')
      .then((res) => setSession(res.data))
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(payload: LoginPayload): Promise<void> {
    const res = await api.post<WorkspaceSession>('/auth/login', payload);
    setSession(res.data);
  }

  async function register(payload: RegisterPayload): Promise<RegisterResponse> {
    const res = await api.post<RegisterResponse>('/auth/register', payload);
    return res.data;
  }

  async function logout(): Promise<void> {
    await api.post('/auth/logout');
    setSession(null);
  }

  function updateOrganization(organization: WorkspaceSession['organization']): void {
    setSession((prev) => (prev ? { ...prev, organization } : prev));
  }

  async function refreshSession(): Promise<void> {
    const res = await api.get<WorkspaceSession>('/auth/me');
    setSession(res.data);
  }

  return (
    <AuthContext.Provider value={{ session, loading, login, register, logout, refreshSession, setSession, updateOrganization }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
