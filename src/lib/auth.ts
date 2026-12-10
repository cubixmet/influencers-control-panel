/** Authenticated staff session stored in localStorage. */
export const SESSION_KEY = "ic_admin_session";
const MFA_TOKEN_KEY = "ic_admin_mfa_token";
const MFA_EMAIL_KEY = "ic_admin_mfa_email";

export interface StaffSession {
  id?: string;
  name: string;
  email: string;
  role: string;
  mfa: boolean;
}

export function getSession(): StaffSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
}

export function setSession(s: StaffSession) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

export function setPendingMfa(mfaToken: string, email: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(MFA_TOKEN_KEY, mfaToken);
  window.sessionStorage.setItem(MFA_EMAIL_KEY, email);
}

export function getPendingMfa(): { mfaToken: string; email: string } | null {
  if (typeof window === "undefined") return null;
  const mfaToken = window.sessionStorage.getItem(MFA_TOKEN_KEY);
  if (!mfaToken) return null;
  return {
    mfaToken,
    email: window.sessionStorage.getItem(MFA_EMAIL_KEY) || "",
  };
}

export function clearPendingMfa() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(MFA_TOKEN_KEY);
  window.sessionStorage.removeItem(MFA_EMAIL_KEY);
}

export const PUBLIC_PATHS = ["/login", "/mfa/verify", "/invite/accept"];
