import { apiClient } from "./api-client";
import {
  clearPendingMfa,
  clearSession,
  getSession,
  setPendingMfa,
  setSession,
  type StaffSession,
} from "./auth";

export interface LoginPlayLoad {
  email: string;
  password: string;
}

export interface AuthUserPayload {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  is_staff: boolean;
  profile_id: string | null;
  mfa_enabled?: boolean;
  display_name?: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
  user?: AuthUserPayload;
  mfa_required?: false;
}

export interface MfaChallengeResponse {
  mfa_required: true;
  mfa_token: string;
  detail?: string;
  user?: AuthUserPayload;
}

export type LoginResult = AuthTokens | MfaChallengeResponse;

function clearLocalTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  clearSession();
  clearPendingMfa();
}

interface JwtClaims {
  email?: string;
  name?: string;
  username?: string;
  role?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  user_id?: string | number;
  exp?: number;
}

function parseJwtPayload(token: string): JwtClaims | null {
  try {
    const tokenPart = token.split(".")[1];
    if (!tokenPart) return null;
    const base64 = tokenPart.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64)) as JwtClaims;
  } catch {
    return null;
  }
}

function hasStaffClaims(payload: JwtClaims | null, user?: AuthUserPayload): boolean {
  const tokenStaff = Boolean(
    payload &&
    (payload.is_staff ||
      payload.is_superuser ||
      payload.role === "STAFF" ||
      payload.role === "SUPER_ADMIN"),
  );
  const userStaff = Boolean(
    user && (user.is_staff || user.role === "STAFF" || user.role === "SUPER_ADMIN"),
  );
  return tokenStaff || userStaff;
}

function persistAuthenticatedSession(
  access: string,
  refresh: string,
  user?: AuthUserPayload,
  fallbackEmail = "",
  mfaVerified = false,
): StaffSession {
  const payload = parseJwtPayload(access);
  if (!payload || !hasStaffClaims(payload, user)) {
    clearLocalTokens();
    throw new Error(
      "Access forbidden: Influencer and creator accounts cannot access the administration control panel. Please sign in via the Creator Hub.",
    );
  }

  const userEmail = String(payload.email || user?.email || fallbackEmail || "");
  const fullName = user ? `${user.first_name || ""} ${user.last_name || ""}`.trim() : "";
  const userName = String(
    payload.name ||
      payload.username ||
      user?.display_name ||
      fullName ||
      userEmail.split("@")[0] ||
      "Staff",
  );
  const userRole = payload.is_superuser
    ? "Super Admin"
    : String(payload.role || user?.role || "STAFF");

  localStorage.setItem("access_token", access);
  localStorage.setItem("refresh_token", refresh);

  const resolvedId = user?.id
    ? String(user.id)
    : payload.user_id
      ? String(payload.user_id)
      : undefined;
  const session: StaffSession = {
    ...(resolvedId ? { id: resolvedId } : {}),
    name: userName,
    email: userEmail,
    role: userRole,
    mfa: mfaVerified || Boolean(user?.mfa_enabled),
  };
  setSession(session);
  return session;
}

export const authService = {
  async Login(credentials: LoginPlayLoad): Promise<LoginResult> {
    const response = await apiClient.post<LoginResult>(
      "/auth/token/",
      {
        ...credentials,
        portal: "admin",
      },
      {
        headers: {
          "X-Target-Portal": "admin",
        },
      },
    );

    const data = response.data;

    if ("mfa_required" in data && data.mfa_required) {
      if (!data.mfa_token) {
        throw new Error("MFA challenge token was not provided by the server.");
      }
      if (data.user && !hasStaffClaims(null, data.user)) {
        clearLocalTokens();
        throw new Error(
          "Access forbidden: Influencer and creator accounts cannot access the administration control panel.",
        );
      }
      clearLocalTokens();
      setPendingMfa(data.mfa_token, data.user?.email || credentials.email);
      return data;
    }

    const tokens = data as AuthTokens;
    persistAuthenticatedSession(
      tokens.access,
      tokens.refresh,
      tokens.user,
      credentials.email,
      Boolean(tokens.user?.mfa_enabled),
    );
    clearPendingMfa();
    return tokens;
  },

  async verifyMfa(mfa_token: string, code: string): Promise<AuthTokens> {
    const response = await apiClient.post<AuthTokens>("/auth/mfa/verify/", {
      mfa_token,
      code,
    });
    const tokens = response.data;
    persistAuthenticatedSession(tokens.access, tokens.refresh, tokens.user, "", true);
    clearPendingMfa();
    return tokens;
  },

  async fetchCurrentUser(): Promise<StaffSession | null> {
    const res = await apiClient.get<AuthUserPayload>("/auth/me/");
    const u = res.data;
    if (!u || !hasStaffClaims(null, u)) {
      return null;
    }
    const existing = getSession();
    const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim();
    const session: StaffSession = {
      id: String(u.id),
      name: u.display_name || fullName || u.email.split("@")[0] || "Staff",
      email: u.email,
      role: u.role === "SUPER_ADMIN" ? "Super Admin" : u.role || "STAFF",
      mfa: Boolean(u.mfa_enabled ?? existing?.mfa ?? false),
    };
    setSession(session);
    return session;
  },

  async LogOut(options?: { skipApi?: boolean }) {
    if (typeof window === "undefined") return;

    const access = localStorage.getItem("access_token");
    const refresh = localStorage.getItem("refresh_token");

    if (!options?.skipApi && access && refresh) {
      try {
        await apiClient.post("/auth/logout/", { refresh });
      } catch {
        // Best-effort token blacklisting; still clear local session
      }
    }

    clearLocalTokens();
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  },

  isAuthenticated(): boolean {
    if (typeof window === "undefined") return false;
    const token = localStorage.getItem("access_token");
    if (!token) return false;

    const payload = parseJwtPayload(token);
    if (!payload) {
      clearLocalTokens();
      return false;
    }

    if (payload.exp && payload.exp * 1000 < Date.now()) {
      clearLocalTokens();
      return false;
    }

    if (!hasStaffClaims(payload)) {
      clearLocalTokens();
      return false;
    }

    return true;
  },
};
