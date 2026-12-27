"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  setCsrfToken,
  setUnauthorizedHandler,
} from "@/lib/api-client";
import * as authService from "@/services/auth.service";
import type { AuthUser } from "@/types/domain";

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthUser }
  | { status: "unauthenticated"; reason: "none" | "expired" | "signed_out" }
  /** The API could not be reached; do not bounce the user to /login. */
  | { status: "error"; message: string };

interface AuthContextValue {
  state: AuthState;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  retry: () => void;
  /** UX only: the backend remains the security boundary. */
  can: (permission: string) => boolean;
  canAny: (...permissions: string[]) => boolean;
  hasRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  // Restore the session on every full page load / refresh.
  useEffect(() => {
    const controller = new AbortController();
    authService
      .getSession(controller.signal)
      .then(({ user, csrf_token }) => {
        setCsrfToken(csrf_token);
        setState({ status: "authenticated", user });
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError && caught.status === 401) {
          setCsrfToken(null);
          setState({ status: "unauthenticated", reason: "none" });
          return;
        }
        setState({
          status: "error",
          message:
            caught instanceof ApiError
              ? caught.message
              : "Unable to reach the server.",
        });
      });
    return () => controller.abort();
  }, [attempt]);

  // Any API call that answers 401 later (expired session) drops the session
  // once. Only an authenticated state is changed, so this cannot loop.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCsrfToken(null);
      setState((current) =>
        current.status === "authenticated"
          ? { status: "unauthenticated", reason: "expired" }
          : current,
      );
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user, csrf_token } = await authService.login(email, password);
    setCsrfToken(csrf_token);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      // Whatever the server said, this browser no longer holds a session.
      setCsrfToken(null);
      setState({ status: "unauthenticated", reason: "signed_out" });
    }
  }, []);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const user = state.status === "authenticated" ? state.user : null;
    const granted = new Set(user?.permissions ?? []);
    return {
      state,
      user,
      login,
      logout,
      retry,
      can: (permission) => granted.has(permission),
      canAny: (...permissions) => permissions.some((p) => granted.has(p)),
      hasRole: (role) => user?.roles.includes(role) ?? false,
    };
  }, [state, login, logout, retry]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>.");
  return context;
}

/** For authenticated screens: the user is guaranteed to exist. */
export function useCurrentUser(): AuthUser {
  const { user } = useAuth();
  if (!user) throw new Error("useCurrentUser needs an authenticated session.");
  return user;
}
