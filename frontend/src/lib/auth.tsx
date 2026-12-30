import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  api,
  clearTokens,
  getAccessToken,
  registerLogoutHandler,
  setTokens,
} from "./api";
import type { AuthResponse, Role, User } from "./types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function defaultRouteFor(user: User): string {
  if (user.must_change_password) return "/change-password";
  switch (user.role) {
    case "STUDENT":
      return "/student";
    case "WARDEN":
      return "/warden";
    case "CHIEF_WARDEN":
      return "/chief";
    case "GUARD":
      return "/guard";
    case "STAFF":
      return "/staff";
  }
}

export function roleLabel(role: Role): string {
  switch (role) {
    case "STUDENT":
      return "Student";
    case "WARDEN":
      return "Warden";
    case "CHIEF_WARDEN":
      return "Chief Warden";
    case "GUARD":
      return "Gate Guard";
    case "STAFF":
      return "Facility Staff";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAccessToken()));
  const qc = useQueryClient();

  const forceLogout = useCallback(() => {
    clearTokens();
    setUser(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    registerLogoutHandler(forceLogout);
  }, [forceLogout]);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await api.get<User>("/auth/me", undefined, true);
      setUser(me);
      return me;
    } catch {
      forceLogout();
      return null;
    } finally {
      setLoading(false);
    }
  }, [forceLogout]);

  useEffect(() => {
    if (getAccessToken()) {
      void refreshUser();
    } else {
      setLoading(false);
    }
  }, [refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.post<AuthResponse>(
      "/auth/login",
      { username, password },
      { auth: false },
    );
    setTokens(res.access_token, res.refresh_token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getAccessToken()) {
        await api.post("/auth/logout", undefined, { silent: true });
      }
    } catch {
      // Clear local session regardless of server response
    } finally {
      forceLogout();
    }
  }, [forceLogout]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await api.post("/auth/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      await refreshUser();
    },
    [refreshUser],
  );

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshUser, changePassword }),
    [user, loading, login, logout, refreshUser, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
