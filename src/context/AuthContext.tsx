import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  canteenApi,
  getBackendMode,
  onFallbackNotice,
  onUnauthorized,
  setAuthToken,
  setBackendMode,
} from '../services/api';
import { demoStore } from '../services/demoStore';
import { AuthUser, BackendMode, UserRole } from '../types/canteen';

const SESSION_USER_KEY = 'campusbite_auth_user';

function loadSessionUser(): AuthUser | null {
  if (typeof sessionStorage === 'undefined') return null;
  const raw = sessionStorage.getItem(SESSION_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function saveSessionUser(user: AuthUser | null) {
  if (typeof sessionStorage === 'undefined') return;
  if (user) sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
  else sessionStorage.removeItem(SESSION_USER_KEY);
}

interface AuthContextValue {
  user: AuthUser | null;
  mode: BackendMode;
  fallbackNotice: string | null;
  dismissFallbackNotice: () => void;
  switchMode: (next: BackendMode) => void;
  login: (role: UserRole, identifier: string, password: string) => Promise<AuthUser>;
  registerStudent: (payload: {
    enrollmentNumber: string;
    fullName: string;
    mobileNumber: string;
    email: string;
    department?: string;
    semester?: number;
    password: string;
  }) => Promise<AuthUser>;
  logout: () => void;
  resetDemoData: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(loadSessionUser);
  const [mode, setMode] = useState<BackendMode>(getBackendMode());
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  useEffect(() => {
    onFallbackNotice((reason) => {
      setMode('DEMO_MODE');
      setFallbackNotice(reason);
    });
    onUnauthorized(() => {
      setAuthToken(null);
      saveSessionUser(null);
      setUser(null);
    });
    return () => {
      onFallbackNotice(null);
      onUnauthorized(null);
    };
  }, []);

  const switchMode = useCallback((next: BackendMode) => {
    setBackendMode(next);
    setMode(next);
    setAuthToken(null);
    saveSessionUser(null);
    setUser(null);
    setFallbackNotice(null);
  }, []);

  const login = useCallback(async (role: UserRole, identifier: string, password: string) => {
    const res = await canteenApi.login(role, identifier, password);
    setAuthToken(res.token);
    saveSessionUser(res.user);
    setUser(res.user);
    setMode(getBackendMode());
    return res.user;
  }, []);

  const registerStudent = useCallback(
    async (payload: {
      enrollmentNumber: string;
      fullName: string;
      mobileNumber: string;
      email: string;
      department?: string;
      semester?: number;
      password: string;
    }) => {
      const res = await canteenApi.registerStudent(payload);
      setAuthToken(res.token);
      saveSessionUser(res.user);
      setUser(res.user);
      setMode(getBackendMode());
      return res.user;
    },
    []
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    saveSessionUser(null);
    setUser(null);
  }, []);

  const resetDemoData = useCallback(() => {
    demoStore.resetDemoData();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        mode,
        fallbackNotice,
        dismissFallbackNotice: () => setFallbackNotice(null),
        switchMode,
        login,
        registerStudent,
        logout,
        resetDemoData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
