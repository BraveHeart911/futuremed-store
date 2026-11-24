import { apiBase } from "@/lib/l";

export const CSRF_KEY = "fmc_admin_csrf";
export const ADMIN_SESSION_KEY = ["admin-auth-session"] as const;

export type AdminSession = { authenticated: boolean; setupRequired: boolean; csrfToken?: string };

export class AdminAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function fetchAdminSession(): Promise<AdminSession> {
  const res = await fetch(`${apiBase}/api/admin-auth/session`, { credentials: "include", headers: { Accept: "application/json" } });
  if (!res.ok) throw new AdminAuthError(res.status, `session ${res.status}`);
  const data = (await res.json()) as AdminSession;
  return { authenticated: !!data.authenticated, setupRequired: !!data.setupRequired, csrfToken: data.csrfToken };
}

export async function adminLogin(email: string, password: string): Promise<AdminSession> {
  const res = await fetch(`${apiBase}/api/admin-auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new AdminAuthError(res.status, `login ${res.status}`);
  const data = (await res.json()) as { authenticated: true; csrfToken: string };
  return { authenticated: true, setupRequired: false, csrfToken: data.csrfToken };
}

export async function adminLogout(): Promise<void> {
  const token = sessionStorage.getItem(CSRF_KEY) ?? "";
  try {
    await fetch(`${apiBase}/api/admin-auth/logout`, { method: "POST", credentials: "include", headers: { "x-csrf-token": token } });
  } finally {
    sessionStorage.removeItem(CSRF_KEY);
  }
}

export function storeCsrf(token?: string) {
  if (token) sessionStorage.setItem(CSRF_KEY, token);
}

/** Admin-scoped query keys start with /api/admin or the dashboard stats endpoint. */
export function isAdminQueryKey(key: readonly unknown[]): boolean {
  const k = String(key[0] ?? "");
  return k.startsWith("/api/admin") || k.includes("dashboard");
}

/** Direct admin fetch for endpoints without generated hooks. Sends cookies and the CSRF header for writes. */
export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json", ...(init.headers as Record<string, string> | undefined) };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["x-csrf-token"] = sessionStorage.getItem(CSRF_KEY) ?? "";
  }
  const res = await fetch(`${apiBase}${path}`, { ...init, method, headers, credentials: "include" });
  if (!res.ok) throw new AdminAuthError(res.status, `${method} ${path} ${res.status}`);
  return (await res.json()) as T;
}
