"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "@/lib/api";
import type { LoginChallengeResponse, User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginChallengeResponse>;
  verifyLoginOtp: (challengeToken: string, otp: string, email?: string) => Promise<User>;
  resendLoginOtp: (challengeToken: string) => Promise<LoginChallengeResponse>;
  signup: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    default_address: string;
    city: string;
  }) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await api.getMe();
      setUser(profile);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    return api.login({ email, password });
  }, []);

  const verifyLoginOtp = useCallback(async (challengeToken: string, otp: string, email?: string) => {
    const res = await api.verifyLoginOtp({ challenge_token: challengeToken, otp, email });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const resendLoginOtp = useCallback(async (challengeToken: string) => {
    return api.resendLoginOtp({ challenge_token: challengeToken });
  }, []);

  const signup = useCallback(
    async (payload: {
      full_name: string;
      email: string;
      phone: string;
      password: string;
      default_address: string;
      city: string;
    }) => {
      const res = await api.signup(payload);
      setStoredToken(res.access_token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, verifyLoginOtp, resendLoginOtp, signup, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
